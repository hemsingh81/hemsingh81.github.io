---
title: Chapter 8 · Where do services live
track: Services
date: 2026-12-01
summary: A deep comparison of Azure App Service, Azure Functions, Azure Container Apps and AKS, told through SwiftBite's hosting zoo at 6 million users, with costs, trade-offs, a decision tree and the final placement of every service.
---

## In short

By now SwiftBite has a dozen services, and they live in a messy zoo of hosting choices. In this chapter you'll learn what **App Service**, **Azure Functions**, **Azure Container Apps** and **AKS** really are under the hood, what each one costs you in money *and* in people, and how to pick the right home for each service. Spoiler: the answer is almost never "Kubernetes for everything", and almost never "one service for everything" either.

> **Related tracks:** [Kubernetes and AKS: Ch 11 · When AKS beats Azure Container Apps, and when it doesn't](#k8s-aks-vs-aca); [Azure Services Field Guide: Ch 1 · Choosing and configuring Azure compute](#azs-compute).

## The crisis

**Month 30. 6 million users. The monthly review.**

It's the first Monday of the month, and Maya has the Azure bill open on the big screen in the meeting room. Lakshmi, Sanjana and you sit around the table. Nobody is smiling. Sanjana's phone is face down on the table, and she's had four pages since Saturday.

"Walk me through this," Maya says, scrolling. "Why do we have **seven** App Service plans?"

Sanjana sighs. "Every team created their own. Partner Portal has one. Ordering has one. Promotions has *two*, because someone needed a test plan and never deleted it. Three of them sit at 4% CPU all day."

"And this line? Functions on a Premium plan, running 24/7, for **Notifications**?"

"That was after the cold-start incident in month 22," Sanjana says. "Someone switched plans in a panic and never looked back."

Maya keeps scrolling. Two storage accounts with no tags. A virtual machine called `dev-test-temp-DONOTDELETE` that has been running for nine months. And a new cost line: **an AKS cluster**, three nodes, almost nothing running on it.

"Karthik set that up," Lakshmi says carefully. Karthik is a talented engineer on the Delivery team. "He thinks we should move *everything* to Kubernetes. He says it's what real companies use."

The bill isn't even the worst part. The worst part is the **on-call rota**. Last Saturday, Sanjana got paged four times:
- **01:12** Notifications Function stopped picking up messages (a host key had been rotated by hand).
- **02:40** Partner Portal ran out of memory on its tiny plan.
- **03:05** a node in Karthik's AKS cluster needed a security patch and the cluster sent alerts nobody understood.
- **04:30** the Ordering container on App Service restarted because a deployment had been half-applied.

Four different hosting models, four different ways of deploying, four different dashboards, four different scaling knobs.

"We don't have a hosting strategy," you say. "We have a hosting *accident*."

Maya closes the laptop. "Then give me a strategy. By Friday. One page. Where does each service live, and why?"

That's this chapter.

> **Aha!** Hosting choices are not just technical. Every new hosting model you add is another thing your team must **learn, deploy, monitor, patch, secure and be woken up by**. The cheapest platform on the invoice can be the most expensive one in people.

## The concept in plain English

### Compute is just "where your code runs", with different amounts of help

Every piece of code needs a computer: CPU, memory, a network card, an operating system, a runtime like .NET. The question is simply: **how much of that do you want to manage yourself?**

Think of it like **places to stay in a new city**:

| Option | The analogy | What you manage | What Azure manages |
|---|---|---|---|
| **Virtual machines** | Buying an empty flat | Everything: OS, patches, runtime, scaling | The physical building |
| **AKS** | Owning a small apartment building | The building's rules, the tenants, upgrades, who lives where | The land, utilities, the master control plane |
| **Container Apps** | A serviced apartment | What you bring in (your container) and a few preferences | Cleaning, security, plumbing, extra rooms when guests arrive |
| **App Service** | A hotel room | Your luggage (your code) | Nearly everything else |
| **Functions** | A taxi | Where you want to go (one function) | The car, the driver, the fuel, and it only charges while you ride |

Moving down the table, you get **less control** but also **less work**. Moving up, you get **more control** and **more work**. Neither direction is "better". The right answer depends on the job.

Where the analogy breaks: hotel guests don't care which room they get, but your code does care about its neighbours. On App Service, apps on one plan share the same machines, like guests sharing one bathroom.

**What you'd touch at 3 a.m., by home (Notifications as the example):**

| Home | When Notifications stops sending, you check... |
|---|---|
| Functions | The trigger's connection and the dead-letter queue |
| Container Apps | Replica count, scale rule and container logs |
| AKS | All of that, plus pods, nodes, the KEDA add-on and the cluster version |

> **Boundary check:** "less work" moves the work, it doesn't delete it. A managed platform still needs right-sized instances, health checks and alerts. You stop patching operating systems; you don't stop being on call.

### Five questions that decide where a service lives

Before you look at any product, ask these five questions about the service itself:

1. **What triggers it?** HTTP requests all day? Messages on a queue? A file landing in storage? A timer at 2 a.m.?
2. **What's its traffic shape?** Steady, spiky, or mostly zero with sudden bursts?
3. **How long does one unit of work take?** 50 milliseconds? 5 minutes? 3 hours?
4. **Does it need anything special?** GPUs, Windows, a sidecar, a custom network setup, a specific OS package?
5. **Who will run it at 3 a.m.?** What does the team already know, and how many platform engineers do you have?

> **Aha!** Notice that "what's the coolest technology" is not on the list. A service's **trigger, traffic shape and run time** pick its home far more often than its programming language.

**Two SwiftBite services, five answers each:**

| Question | Partner Portal | Rider GPS stream processor |
|---|---|---|
| Trigger | HTTP from restaurant staff | Rider pings from Event Hubs |
| Traffic shape | Steady, daytime | Huge at dinner, near zero at 4 a.m. |
| Work per unit | Milliseconds per page | Milliseconds per ping, but thousands per second |
| Special needs | None | None |
| Who runs it | A team that knows App Service | The Delivery team, comfortable with containers |

Same language, same runtime, very different homes: App Service for one, Container Apps scaling on stream lag for the other.

> **Boundary check:** the five questions describe the service **today**. A trigger or traffic shape that changes (a partner API launch, a new region) can change the answer, so re-ask them when the service's job changes, not just when it's born.

> **Mini-challenge:** a new menu-translation service runs when a restaurant uploads a menu. Each translation takes two to six minutes through an AI translation API; about 50 menus arrive a day, mostly in the morning. Where does it live?

<details><summary>Answer</summary>

Not behind a synchronous HTTP endpoint on App Service: minutes-long requests tie up connections and time out. Put the upload on a queue, then use a Container Apps job triggered by the queue (or a Durable Functions activity on Flex Consumption, checking its execution limits). It's event-triggered, bursty and idle most of the day, so pay per use fits.

</details>

### Containers 101: the shipping container of software

Before we compare the four platforms, you need to understand containers, because three of the four can run them.

A **container image** is a sealed box holding your app **plus everything it needs to run**: the .NET runtime, libraries, config defaults and a tiny slice of an operating system. Like a real shipping container, it doesn't care which ship (server) carries it. It runs the same on your laptop, in the test environment and in production.

That solves the oldest excuse in software: *"but it works on my machine!"*

Here's a production-grade Dockerfile for SwiftBite's Ordering service, using a **multi-stage build**:

```dockerfile
# Stage 1: build with the full SDK
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY ["Ordering.Api/Ordering.Api.csproj", "Ordering.Api/"]
RUN dotnet restore "Ordering.Api/Ordering.Api.csproj"
COPY . .
RUN dotnet publish "Ordering.Api/Ordering.Api.csproj" -c Release -o /app/publish /p:UseAppHost=false

# Stage 2: run on a small runtime-only image
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app
COPY --from=build /app/publish .
# Run as the built-in non-root user, never as root
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "Ordering.Api.dll"]
```

*(Shape only: check image tags against the .NET version you use.)*

Three things make this good:
- **Multi-stage:** the big SDK image is used only to build. The final image carries only the runtime, so it's smaller and has fewer things an attacker could abuse.
- **Non-root user:** if someone breaks into the app, they don't get root on the container.
- **Port 8080:** modern .NET container images listen on 8080 by default, which plays nicely with non-root users.

> **Try this yourself:** modern .NET can build a container **without a Dockerfile at all**: `dotnet publish --os linux --arch x64 /t:PublishContainer`. Try it on a sample API and compare the image size with the Dockerfile version. Then look at the "chiseled" .NET images, which are even smaller because they strip out the shell and package manager.

> **Boundary check:** the same image doesn't guarantee the same behaviour. Configuration, secrets, CPU and memory limits and the network all come from outside the box. "Works in my container" is the new "works on my machine" when the test environment's settings differ.

**Edge cases and exceptions:**

- **The wrong processor architecture.** An image built on an Arm laptop may not run on an x64 host. Build in the pipeline for the target platform, or publish a multi-architecture image.
- **No shell to debug with.** Chiseled images have no shell, so `exec`-ing into a container shows nothing. Rely on logs, traces and the platform's debug tooling rather than adding a shell back.

### Where images live: Azure Container Registry

You push images to **Azure Container Registry (ACR)**, Azure's private image library.

| ACR feature | Why SwiftBite cares |
|---|---|
| **Tiers** (Basic, Standard, Premium) | Premium adds geo-replication and private endpoints, which matter later for multi-region (Ch 11) and security (Ch 10) |
| **ACR Tasks** | Build images in the cloud (`az acr build`) without Docker on the build agent |
| **Managed identity pull** | Your apps pull images with their identity. No registry passwords anywhere |
| **Vulnerability scanning** | Microsoft Defender for Containers scans images for known vulnerabilities |
| **Signing** | Sign images (for example with Notation) so only trusted images run |
| **Retention / purge** | Clean out old images so the registry doesn't grow forever |

> **Watch out!** The "admin user" on ACR is a shared username and password. Leave it **off**. Use managed identities for pulls and federated credentials from your pipeline for pushes. Chapter 10 explains why shared passwords are a breach waiting to happen.

**Edge cases and exceptions:**

- **Tags move.** `ordering:latest` today isn't `ordering:latest` tomorrow. Deploy an immutable version tag or a digest, so a rollback really returns to the old bits.
- **The pull that suddenly fails.** A new app's managed identity needs the `AcrPull` role, and a registry behind a private endpoint must be reachable from the app's network. Both fail with an unhelpful "image pull error".

> **Boundary check:** vulnerability scanning finds **known** vulnerabilities in what's already in the image. It doesn't find your own bugs, and an image that was clean last month may not be clean today. Rebuild regularly, not only when code changes.

Here's the path an Ordering image takes from source code to the platforms that run it, with no password anywhere:

```mermaid
flowchart LR
  src["Ordering source code<br/>and Dockerfile"] --> build["Multi-stage build<br/>SDK image builds, runtime image ships"]
  build -->|"push with a federated credential"| acr["Azure Container Registry<br/>admin user off, old images purged"]
  def["Defender for Containers<br/>vulnerability scanning"] -.->|"scans images"| acr
  acr -->|"pull with managed identity"| app["App Service"]
  acr -->|"pull with managed identity"| aca["Container Apps"]
  acr -->|"pull with managed identity"| aks["AKS"]
```

Now, the four homes.

## Monolith vs microservices

Hosting looks very different depending on what you're hosting.

| Question | One monolith | Many microservices |
|---|---|---|
| How many things to host? | One app, maybe plus a background worker | Ten, twenty, a hundred, each with its own traffic shape |
| Scaling | Scale the whole app, even if only search is busy | Scale each service on its own signal |
| Best-fit platform | Usually one platform-as-a-service (App Service) | Often a **mix**, but a deliberate, small mix |
| Deployment | One pipeline, one target | Many pipelines; consistency matters more than ever |
| Cost risk | Over-provisioning one big plan | Death by a thousand small plans, idle resources, forgotten clusters |
| Ops risk | One thing to understand | Each new platform multiplies on-call knowledge |
| Networking | Mostly in-process calls | Service-to-service traffic, discovery, internal ingress, private networking |
| Packaging | Zip deploy is fine | Containers become the common currency |

For SwiftBite's monolith in Chapter 1, App Service was the obvious and correct choice. Nobody needed to think hard. With twelve services, the thinking becomes the job.

**The everyday analogy:** one family car versus a delivery fleet. One car is easy: one insurance policy, one service date. A fleet is efficient only if someone manages it; otherwise you get seven half-empty vans, like SwiftBite's seven App Service plans, three of them at 4% CPU.

> **Aha!** A monolith makes hosting **simple but wasteful** (scale everything together). Microservices make hosting **efficient but complex** (scale each part precisely, but now you must manage many parts). Your platform choice should buy back as much of that simplicity as possible.

> **Boundary check:** "many services" doesn't mean "many platforms". The sweet spot is usually two or three platforms used deliberately, so every engineer on call understands them.

## The Azure solution

Let's go through the four platforms one by one, in the same order every time: what it is, how it works under the hood, plans, scaling, networking, deployment, observability, cost, ops burden, pros and cons, a SwiftBite fit, and a minimal deploy.

### 1. Azure App Service: the hotel room

**What it is.** A fully managed platform for **web apps and APIs**. You give it code (or a container), it gives you a running website with HTTPS, a domain, scaling, deployment slots and built-in authentication. It has been around since the early days of Azure, and it's extremely mature.

**How it works under the hood.** You create an **App Service plan**, which is a set of virtual machines Azure manages for you. Each **app** you create runs on *all* the instances of its plan. Several apps can share one plan (and one bill). A front-end layer handles TLS and load-balances requests across instances. Azure patches the OS and runtime for you.

```mermaid
flowchart TB
  U["Users"] --> FE["App Service front ends<br/>TLS and load balancing"]
  subgraph PLAN["App Service plan: the VMs you pay for"]
    I1["Instance 1<br/>Partner Portal + Admin API"]
    I2["Instance 2<br/>Partner Portal + Admin API"]
    I3["Instance 3<br/>Partner Portal + Admin API"]
  end
  FE --> I1
  FE --> I2
  FE --> I3
```

**Plans and tiers.**

| Tier | What it's for | Notes |
|---|---|---|
| **Free / Shared** | Learning and demos | Shared infrastructure, no scale-out, no SLA |
| **Basic** | Small, low-traffic apps | Dedicated VMs but few features, no slots, no autoscale |
| **Standard** | Production apps | Autoscale, deployment slots, daily backups |
| **Premium v3** (and the newer **Premium v4** where available) | Serious production | Faster hardware, more instances, more slots, better scale; check which generation your region offers |
| **Isolated v2** (App Service Environment v3) | Highly regulated or very large workloads | Runs inside your own virtual network, single-tenant |

*(Tier names and limits change. Check the App Service pricing page before you design.)*

**Scaling model.** You scale **up** (bigger VMs) or **out** (more instances). Scale-out can be manual, rule-based (CPU above 70% for 10 minutes, add 2 instances), scheduled (add capacity at 6 p.m. for the dinner rush), or **automatic scaling**, where the platform adds instances based on HTTP traffic. App Service **doesn't scale to zero**: at least one instance per plan is always running and always billed.

**A worked example (illustrative):** the Partner Portal runs two instances all day. Restaurants check earnings at about 17:30 before service, so a scheduled rule adds two instances at 17:00 and removes them at 19:00. Rule-based scaling stays on as a safety net for surprises. The result: predictable capacity for a predictable peak, and a plan that never pays for four instances at 3 a.m.

**Networking.** Public by default. Add **VNet integration** so the app can call private resources, and a **private endpoint** so the app itself is only reachable privately. Access restrictions act as a simple IP firewall.

**Deployment model.** Zip deploy, container deploy, GitHub Actions, Azure DevOps. The killer feature is **deployment slots**: a staging copy of the app that you can warm up and **swap** into production in seconds (Chapter 9 goes deep).

**Observability.** Application Insights integration, log streaming, the "Diagnose and solve problems" blade (genuinely useful), and health checks that take bad instances out of rotation.

**Cost model.** You pay for the **plan** (VM size × number of instances) every hour, whether the apps are busy or idle. Packing several small apps onto one plan is cheap. Seven half-empty plans, like SwiftBite's, is not.

**Ops burden.** Low. No OS patching, no cluster upgrades. You manage app settings, scaling rules and the plan size.

| Advantages | Disadvantages |
|---|---|
| Extremely simple and mature | No scale to zero; you always pay for at least one instance |
| Deployment slots make blue-green easy | Less flexible than containers for sidecars and custom runtimes |
| Built-in auth, custom domains, certificates | Apps on one plan compete for the same CPU and memory |
| Windows *and* Linux, code *or* containers | Not built for event-driven work like queue processing |
| Great for teams new to the cloud | Service-to-service discovery is "just URLs" |

**When to choose it.** A web app or API with **steady traffic**, a team that wants the least operational work, and no need for scale-to-zero or complex container patterns. Also the easiest place to land a legacy .NET Framework app (on Windows).

> **Boundary check:** App Service fits steady HTTP work. It's the wrong home for queue consumers that should scale with a backlog, and every app on a plan shares its CPU and memory, as the noisy-neighbour war story below shows.

**Edge cases and exceptions:**

- **Settings that swap with the slot.** By default, app settings travel with the code during a swap. Mark environment-specific values (like the staging database) as **slot settings**, or staging's values arrive in production.
- **In-memory session state.** Scale out from one instance to three and users bounce between instances, losing anything held in memory. Keep session state in a shared store, or don't keep it.

**SwiftBite fit: the Partner Portal.** Restaurants log in during the day to update menus and see their earnings. Traffic is steady, predictable and server-rendered. The team already knows App Service, and slots give them painless deployments.

**Minimal deploy (Bicep).**

```bicep
param location string = resourceGroup().location

resource plan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: 'asp-partner-portal-prod'
  location: location
  sku: { name: 'P1v3', capacity: 2 }   // 2 instances, zone redundancy is configured separately
  kind: 'linux'
  properties: { reserved: true }      // required for Linux plans
}

resource app 'Microsoft.Web/sites@2023-12-01' = {
  name: 'swiftbite-partner-portal'
  location: location
  identity: { type: 'SystemAssigned' } // a managed identity, no passwords (Ch 10)
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    siteConfig: {
      linuxFxVersion: 'DOTNETCORE|10.0'
      healthCheckPath: '/health'
      minTlsVersion: '1.2'
    }
  }
}
```

*(Shape only: check API versions and SKU names for your region.)*

### 2. Azure Functions: the taxi

**What it is.** **Serverless, event-driven code.** (The taxi analogy holds: you pay for the ride, not the car. Where it breaks: a taxi never makes you wait while it's built, and a scaled-to-zero function sometimes does.) You write small functions; each one runs when a **trigger** fires: an HTTP request, a Service Bus message, a new blob, an Event Grid event, a timer, a Cosmos DB change. Azure handles the servers and scales them with the number of events.

**How it works under the hood.** A **Functions host** (a runtime process) watches the trigger sources. A **scale controller** looks at things like queue length or event rate and adds or removes instances. **Bindings** let you read and write other services declaratively. For .NET, the recommended model today is the **isolated worker model**, where your code runs in its own process, separate from the host.

```mermaid
flowchart TB
  SB["Service Bus topic<br/>order-events"] --> SC["Scale controller<br/>watches the backlog"]
  SC --> H1["Function instance 1"]
  SC --> H2["Function instance 2"]
  SC --> H3["Function instance N<br/>added when the backlog grows"]
  H1 --> OUT["Push, SMS and email providers"]
  H2 --> OUT
  H3 --> OUT
```

Here's SwiftBite's Notifications function, triggered by Service Bus:

```csharp
public class OrderNotifications(INotificationSender sender, ILogger<OrderNotifications> log)
{
    [Function("OrderStatusChanged")]
    public async Task Run(
        [ServiceBusTrigger("order-events", "notifications", Connection = "ServiceBus")]
        OrderStatusChanged evt)
    {
        log.LogInformation("Notifying customer for order {OrderId}, status {Status}",
            evt.OrderId, evt.Status);
        await sender.SendAsync(evt.CustomerId, evt.Status); // must be idempotent (Ch 5)
    }
}
```

*(Shape only: isolated worker model; with a managed identity, the "ServiceBus" connection setting holds the namespace, not a secret.)*

**Plans.** This is where people get confused, so here's the whole family:

| Plan | How it scales | Scale to zero | Cold starts | Networking | Best for |
|---|---|---|---|---|---|
| **Flex Consumption** (GA, Linux only) | Fast event-driven scale, per-function scaling | Yes | Reduced with optional "always ready" instances | VNet integration supported | The default choice for new serverless apps |
| **Consumption** (classic) | Event-driven | Yes | Yes | Limited | Existing apps. **Linux Consumption retires on 30 September 2028**; move Linux apps to Flex Consumption |
| **Premium** (Elastic Premium) | Event-driven with pre-warmed instances | No (minimum instances always on) | Avoided by pre-warmed instances | Full VNet support | Low-latency, long-running or VNet-heavy functions; Windows needs |
| **Dedicated** (an App Service plan) | Like App Service | No | No | Like App Service | You already pay for a plan with spare capacity |
| **Container Apps hosting** | KEDA-based, inside a Container Apps environment | Yes | Yes | The environment's network | Functions that live next to your containerised services |

*(Check the "Azure Functions hosting options" page for current limits, like execution time and memory per plan.)*

**Scaling model.** Event-driven. A queue with 10,000 waiting messages gets many instances; an empty queue gets none (on the scale-to-zero plans). The catch is the **cold start**: when an instance is created from nothing, the first request waits while the runtime loads. Flex Consumption's "always ready" instances and Premium's pre-warmed instances reduce this.

**A worked example: the 18:55 burst.** 40,000 status messages land on the `order-events` topic in a minute. With zero instances, the scale controller notices the backlog, adds instances, and each new one pays a cold start before handling its first message. With a couple of always-ready instances, processing begins immediately while extra instances warm up. Same code, same bill line most of the day, a very different first minute.

**Durable Functions: workflows in code.** Plain functions should be short and stateless. But what about a process that waits? Durable Functions add **orchestrations**: code that can call activities, wait for events and sleep for days, with its state saved automatically.

**In plain English:** a normal function forgets everything when it ends. A durable orchestration writes down where it got to after every step, so it can wait three minutes, or three days, and carry on as if it never stopped. **The everyday analogy:** a recipe card with a pencil tick beside each finished step; if the cook is called away, the next cook picks up at the last tick.

The classic patterns:

| Pattern | What it does | SwiftBite example |
|---|---|---|
| Function chaining | Step A, then B, then C | Validate menu upload → resize images → publish |
| Fan-out / fan-in | Run many in parallel, then combine | Recalculate prices for 2,000 restaurants, then summarise |
| Async HTTP API | Start long work, poll for status | Generate a restaurant's yearly tax report |
| Monitor | Check something repeatedly until done | Watch a rider's ETA until the order is delivered |
| **Human interaction** | Wait for a person, with a timeout | Restaurant must accept an order within 3 minutes, or it's re-routed |

Here's that last one, because it's the best-known Durable Functions pattern:

```csharp
[Function(nameof(RestaurantAcceptance))]
public static async Task<string> RestaurantAcceptance(
    [OrchestrationTrigger] TaskOrchestrationContext ctx)
{
    var order = ctx.GetInput<OrderPlaced>()!;
    await ctx.CallActivityAsync("NotifyRestaurant", order);

    using var cts = new CancellationTokenSource();
    var deadline = ctx.CurrentUtcDateTime.AddMinutes(3);
    var timeout = ctx.CreateTimer(deadline, cts.Token);
    var accepted = ctx.WaitForExternalEvent<bool>("RestaurantResponded");

    var winner = await Task.WhenAny(accepted, timeout);
    if (winner == accepted)
    {
        cts.Cancel(); // always cancel unused timers, on "no" as well as "yes"
        if (accepted.Result) return "Accepted";
    }
    await ctx.CallActivityAsync("RerouteOrder", order);
    return "Rerouted";
}
```

*(Shape only: check names against the Durable Functions isolated package you install. Durable Functions has several state backends, including Azure Storage and the newer managed Durable Task Scheduler; check the current recommendation.)*

> **Watch out!** Orchestrator code is **replayed** many times to rebuild state. It must be **deterministic**: no `DateTime.Now` (use `ctx.CurrentUtcDateTime`), no random numbers, no direct HTTP calls, no `Guid.NewGuid()`. Do all of that inside activities.

**Edge cases and exceptions:**

- **Changing an orchestrator while instances are in flight.** Replay runs the **new** code against the **old** history, and it can fail. Finish or drain running instances first, or deploy the change as a new orchestrator name.
- **Huge fan-outs.** Fanning out to 2,000 activities makes a long history, and every replay reads it. Batch the work, or use sub-orchestrations.

**Networking.** Flex Consumption and Premium support VNet integration and private endpoints; classic Consumption is limited.

**Deployment model.** Zip deploy (or a container on Premium and Container Apps hosting), from GitHub Actions or Azure DevOps. Flex Consumption has no deployment slots, so you rely on other safe-release methods (Ch 9).

**Observability.** Application Insights is the default. Every invocation is a request in your traces, so correlation (Ch 4) flows through triggers automatically.

**Cost model.** On Flex Consumption and Consumption, you pay mainly per **execution and resource use** (memory × time), plus any always-ready instances. On Premium and Dedicated, you pay for instances, like App Service.

**Ops burden.** Very low for the code itself. The hidden work is in **understanding triggers**: retries, poison messages, batch sizes, concurrency limits and host settings.

**Edge cases and exceptions:**

- **Hand-rotated keys.** Sanjana's 01:12 page came from a host key rotated by hand. Use identity-based connections for triggers, so there's no secret to rotate.
- **At-least-once delivery.** A Service Bus trigger can run twice for one message, after a timeout or a crash. That's why `SendAsync` must be idempotent.
- **Poison messages.** A message that always throws is retried up to the queue's delivery limit, then dead-lettered. Alert on the dead-letter count, or failures pile up unseen.

| Advantages | Disadvantages |
|---|---|
| Pay almost nothing when idle | Cold starts on scale-to-zero plans |
| Scales with events automatically | Execution time limits on some plans; long work belongs in Durable Functions or containers |
| Triggers and bindings remove boilerplate | Many small functions can sprawl if not organised |
| Durable Functions give you workflows with state | Local debugging and trigger behaviour have a learning curve |
| Perfect glue between Azure services | Less control over the runtime environment than containers |

**When to choose it.** Work that is **triggered by events**, **short per unit**, and **bursty or mostly idle**. Also glue code: "when X happens in Azure, do Y".

**SwiftBite fit:** **Notifications** (spiky: dinner rush, then quiet) and **menu image processing** (a burst when a restaurant uploads 80 photos, then nothing). And the **restaurant acceptance timer** as a Durable Functions orchestration.

> **Boundary check:** Functions shine when each unit of work is short and independent. Long CPU-heavy jobs, steady high-volume traffic and services needing sidecars or a custom runtime fit containers better, and steady load can make per-execution billing cost more than reserved instances.

**Minimal deploy (az CLI).**

```bash
az functionapp create \
  --resource-group rg-swiftbite-prod \
  --name func-swiftbite-notifications \
  --storage-account stswiftbitefunc \
  --flexconsumption-location westeurope \
  --runtime dotnet-isolated \
  --runtime-version 10.0 \
  --assign-identity '[system]'

func azure functionapp publish func-swiftbite-notifications
```

*(Shape only: check flags with `az functionapp create --help` for your CLI version.)*

### 3. Azure Container Apps: the serviced apartment

**What it is.** A **serverless container platform**. You give it container images; it runs them with HTTPS ingress, scaling (including to zero), revisions, service discovery and optional **Dapr**, without you ever seeing a Kubernetes cluster. Under the hood it *is* built on Kubernetes, **KEDA** (event-driven autoscaling) and **Envoy** (the proxy), but Azure runs all of that for you.

**How it works under the hood.** You create a **Container Apps environment**: a secure boundary with its own virtual network, logging and DNS. Inside it, you create **container apps**. Each app runs one or more **replicas**. Every change to an app's template creates a new **revision**, an immutable snapshot you can send traffic to. Apps in the same environment find each other by **name**.

Where the serviced-apartment analogy breaks: the building's management (Azure) decides how the plumbing works. If you need to rewire it, such as a custom operator or a specific mesh, you've outgrown the apartment.

```mermaid
flowchart TB
  IN["Ingress<br/>Envoy, managed by Azure"] --> ORD["ordering<br/>revisions v41 and v42"]
  subgraph ENV["Container Apps environment: one VNet, one log workspace, internal DNS"]
    ORD --> CAT["catalog<br/>internal ingress"]
    ORD --> PAY["payments<br/>Dedicated workload profile"]
    DEL["delivery<br/>scales on Event Hubs backlog"]
    JOB["payouts job<br/>runs nightly"]
  end
  K["KEDA scale rules<br/>HTTP, queue length, events"] -.-> ORD
  K -.-> DEL
```

**Hosting options.**

| Option | What it is | Best for |
|---|---|---|
| **Consumption workload profile** | Serverless: pay per use, scale to zero | Most services, especially spiky ones |
| **Dedicated workload profiles** | Reserved VM-based capacity of a chosen size inside the environment | Predictable heavy load, bigger CPU or memory, isolation, specialised hardware |
| **Container Apps jobs** | Containers that run to completion: manual, scheduled or event-driven | Batch work, nightly payouts, migrations, queue processors that drain and exit |
| **GPU workload profiles** | Serverless or dedicated GPUs (check availability and status per region) | AI inference near your services |

**Scaling model.** Each app has **scale rules** powered by KEDA: HTTP concurrency, TCP connections, CPU and memory, or **event sources** like Service Bus queue length, Event Hubs lag, Kafka topics and many more. You set **min** and **max replicas**. With `min = 0`, the app scales to zero when idle (and has a cold start when traffic returns).

> **Aha!** KEDA scaling on **queue length** is a superpower for microservices. Your Delivery processor doesn't scale on CPU (a lagging signal). It scales on "**how much work is waiting**", which is exactly what you care about.

**A worked example: the dispatcher's scale rule** (from the deploy below, `messageCount=20`, max 40 replicas). KEDA aims for about 20 waiting messages per replica:

| Messages waiting | Replicas KEDA asks for |
|---|---|
| 0 | 0 (scale to zero) |
| 90 | 5 |
| 600 | 30 |
| 2,000 | 40 (capped by max replicas) |

At 2,000 the cap holds, so the backlog drains more slowly rather than starting 100 replicas that would swamp the database. The maximum is a protection, not just a budget.

**Dapr: building blocks for distributed apps.** Container Apps can run **Dapr** (Distributed Application Runtime) as a managed sidecar. Dapr gives your service a local HTTP or gRPC API for common distributed-system jobs, so your code doesn't hard-wire a specific broker or database:

| Dapr building block | What it does | SwiftBite use |
|---|---|---|
| **Service invocation** | Call another service by name, with retries and mTLS | Ordering calls Catalog to check prices |
| **Pub/sub** | Publish and subscribe, broker hidden behind a component | `OrderPlaced` published to Service Bus without the SDK in your code |
| **State management** | Key/value state with a pluggable store | Basket state in Redis or Cosmos DB |
| **Bindings** | Trigger from or send to external systems | Cron triggers, sending SMS |
| **Secrets** | Read secrets from Key Vault through one API | Partner API keys |
| **Configuration** | Read and subscribe to config | Feature toggles from App Configuration |
| **Actors** | Virtual actors with single-threaded state | One actor per active rider |
| **Workflow** | Durable workflows (sagas) | An alternative to Durable Functions for the order saga |

> **Watch out!** Dapr is optional. It adds a sidecar per replica and its own concepts to learn. Use it when its building blocks remove real code or real coupling, not because it's on the menu.

**Networking.** An environment can be placed in **your own VNet**. Each app chooses **external ingress** (reachable from outside the environment), **internal ingress** (only reachable inside the environment) or **no ingress** (pure background workers). Apps call each other at `http://<app-name>` inside the environment.

**Deployment model.** Push a new image or config change → a new revision is created. In **single-revision mode**, traffic moves to the new revision once it's healthy. In **multiple-revision mode**, you control **traffic weights** between revisions, perfect for canary releases (Chapter 9).

**Observability.** Container logs go to Log Analytics. Add the Azure Monitor OpenTelemetry Distro inside the app for traces (Ch 4). There's also a managed OpenTelemetry agent option at the environment level.

**Cost model.** On the Consumption profile you pay for **vCPU-seconds and GiB-seconds while replicas run**, plus requests. Scale to zero means idle services cost close to nothing. On Dedicated profiles you pay per node of the profile you chose, like reserved capacity.

**Ops burden.** Low to medium. No cluster upgrades, no node patching, no ingress controller to run. You do need container skills: images, registries, health probes, resource sizing.

**Edge cases and exceptions:**

- **Workers in multiple-revision mode.** Traffic weights only steer HTTP ingress. Every active revision with replicas still pulls from the queue, so an "old" revision of a worker keeps processing messages. Deactivate it explicitly.
- **Scale-in mid-message.** When KEDA removes a replica, its in-flight message may be cut off. Handle the shutdown signal, finish or abandon the message cleanly, and let the broker redeliver ([Messaging · Cold starts, pre-warming and graceful scale-in](#messaging-dapr-keda/h-cold-starts-pre-warming-and-graceful-scale-in)).
- **Polling delay.** KEDA checks the queue on an interval, so the first replica can take a little while to appear after a quiet period. Keep `min-replicas` above zero for latency-sensitive workers.

| Advantages | Disadvantages |
|---|---|
| Containers without running Kubernetes | Not full Kubernetes: no custom operators, no direct cluster API access |
| Scale to zero and event-driven scaling with KEDA | Cold starts when scaled to zero |
| Revisions and traffic splitting built in | Fewer low-level networking and scheduling knobs than AKS |
| Built-in service discovery and optional Dapr | Some advanced features arrive later than on AKS |
| Jobs for batch work in the same environment | Teams still need to learn containers |

**When to choose it.** Containerised microservices and workers where you want **Kubernetes-like power without Kubernetes-like work**. For most teams building microservices on Azure today, it's the **default starting point**.

> **Boundary check:** Container Apps hides Kubernetes, so you can't reach for Kubernetes when you need it: no custom operators, no direct cluster API, fewer scheduling and network knobs. One environment is also one shared boundary; anything that breaks at the environment level affects every app in it.

**SwiftBite fit:** the domain services: **Catalog, Ordering, Payments, Customer Accounts, Promotions, Delivery**, plus the **nightly payouts job**.

**Minimal deploy (az CLI).**

```bash
# One environment for all domain services (in your own VNet in production, see Ch 10)
az containerapp env create \
  --name cae-swiftbite-prod \
  --resource-group rg-swiftbite-prod \
  --location westeurope

# The Delivery processor: no ingress, scales on Service Bus queue length, to zero when idle
az containerapp create \
  --name delivery-dispatcher \
  --resource-group rg-swiftbite-prod \
  --environment cae-swiftbite-prod \
  --image crswiftbite.azurecr.io/delivery-dispatcher:2.3.0 \
  --registry-server crswiftbite.azurecr.io \
  --registry-identity system \
  --min-replicas 0 --max-replicas 40 \
  --scale-rule-name orders-waiting \
  --scale-rule-type azure-servicebus \
  --scale-rule-metadata queueName=dispatch-requests namespace=sb-swiftbite-prod messageCount=20 \
  --scale-rule-identity system
```

*(Shape only: scale rules that authenticate with a managed identity are supported in current versions; check flags with `az containerapp create --help`.)*

### 4. Azure Kubernetes Service (AKS): owning the building

**What it is.** **Managed Kubernetes.** Azure runs the Kubernetes **control plane** (the brain: API server, scheduler, etcd). You run the **worker nodes** (the muscles), as virtual machine scale sets in **node pools**, and everything you deploy on them. You get the full Kubernetes API and ecosystem: Helm, operators, service meshes, custom controllers, GitOps.

**In plain English:** Azure runs the brain; you run everything else, including keeping it all up to date. You get total control, and the total to-do list that comes with it.

**The everyday analogy:** owning the building means you choose the tenants and the layout, but when the boiler breaks at 3 a.m., you're the one with the torch. Where the analogy breaks: buildings don't need a major upgrade every few months, and Kubernetes versions do.

**How it works under the hood.**

```mermaid
flowchart TB
  CP["Control plane<br/>managed by Azure"] --> SYS["System node pool<br/>CoreDNS, metrics, add-ons"]
  CP --> USR["User node pool<br/>your services"]
  CP --> GPU["GPU node pool<br/>ML inference, optional"]
  ING["Ingress<br/>App Gateway for Containers or NGINX"] --> USR
  USR --> PODS["Pods, Deployments, Services<br/>HPA and KEDA scaling"]
```

**Tiers and options.**

| Option | What it means |
|---|---|
| **Free tier** | Control plane at no charge, no financially backed uptime SLA; for dev and test |
| **Standard tier** | Uptime SLA for the control plane, larger cluster scale; for production |
| **Premium tier** | Adds long-term support (LTS) for Kubernetes versions |
| **AKS Automatic** | A more managed, opinionated mode: Azure picks sensible defaults for node management, scaling, security and networking. Check its current status and limits before you choose it |
| **Node pools** | Groups of VMs of one size and OS: system pools, user pools, spot pools for cheap interruptible work, GPU pools, Windows pools |

**Scaling model.** Two layers:
1. **Pods:** the Horizontal Pod Autoscaler (HPA) adds pods on CPU, memory or custom metrics; the **KEDA add-on** scales on events.
2. **Nodes:** the **cluster autoscaler** (or node auto-provisioning) adds VMs when pods can't be scheduled.

Nodes take minutes to add, not seconds. That's why you keep some headroom.

**Networking.** The most flexible of the four: Azure CNI (including **Overlay** mode to save IP addresses), network policies, private clusters, **Application Gateway for Containers** or other ingress controllers, and an **Istio-based service mesh add-on** for mTLS, traffic shifting and fine-grained policies.

**Deployment model.** Kubernetes manifests, Helm charts or Kustomize, often via **GitOps** (Flux or Argo CD watching a Git repo). Rolling updates are built in; canaries via Argo Rollouts, Flagger or the service mesh (Ch 9).

**Observability.** Container insights, Azure Monitor managed service for Prometheus, Azure Managed Grafana, plus your OpenTelemetry traces into Application Insights.

**Cost model.** Control plane (by tier) + **every node, every hour**, whether pods use it or not. Bin-packing, right-sizing and spot pools matter a lot.

**Ops burden.** **High.** You own Kubernetes version upgrades (every few months), node image upgrades, add-on versions, capacity planning, network design, policies, RBAC inside the cluster, and the skills to debug it all at 3 a.m. AKS Automatic and auto-upgrade channels reduce this, but don't remove it.

**A worked example: one upgrade cycle (illustrative).** A new Kubernetes minor version arrives. The platform engineer reads the deprecation notes, finds two manifests using a removed API, fixes them, upgrades the test cluster, runs the smoke tests for a week, then upgrades production node pool by node pool inside a maintenance window. Every few months, forever. That's the H in the TCO formula below ([Kubernetes · Ch 2 · The upgrade cadence](#k8s-control-plane/h-the-upgrade-cadence)).

**Edge cases and exceptions:**

- **Upgrades that evict everything at once.** Node upgrades drain pods. Without a PodDisruptionBudget, all three `eta-predictor` replicas can be evicted together. Set one so at least two stay up ([Kubernetes · PodDisruptionBudgets](#k8s-pod-lifecycle/h-poddisruptionbudgets-how-many-may-leave-at-once)).
- **Running out of IP addresses.** Classic Azure CNI gives every pod a VNet IP, and a growing cluster can exhaust the subnet. Overlay mode, as in the deploy below, avoids that.

| Advantages | Disadvantages |
|---|---|
| Full Kubernetes API and ecosystem | Steep learning curve and real ongoing operations |
| Maximum control over networking, scheduling, sidecars | You pay for nodes even when idle (no true scale to zero for the cluster) |
| Runs anything: GPUs, Windows containers, stateful sets, custom operators | Upgrades are your responsibility and can break things |
| Portable skills and manifests across clouds | Easy to build a "platform" nobody else understands |
| Best for large fleets with a dedicated platform team | Overkill for a dozen stateless APIs |

**When to choose it.** You need something the simpler platforms don't offer (custom operators, specific mesh features, complex scheduling, GPUs at scale, Windows containers alongside Linux), **or** you run a very large fleet, **and** you have (or will fund) a **platform team** to own it.

**Minimal deploy (az CLI + manifest).**

```bash
az aks create \
  --resource-group rg-swiftbite-prod \
  --name aks-swiftbite-prod \
  --tier standard \
  --node-count 3 \
  --enable-cluster-autoscaler --min-count 3 --max-count 12 \
  --network-plugin azure --network-plugin-mode overlay \
  --enable-oidc-issuer --enable-workload-identity \
  --attach-acr crswiftbite \
  --zones 1 2 3
```

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: eta-predictor
spec:
  replicas: 3
  selector: { matchLabels: { app: eta-predictor } }
  template:
    metadata: { labels: { app: eta-predictor } }
    spec:
      containers:
        - name: api
          image: crswiftbite.azurecr.io/eta-predictor:1.0.0
          ports: [{ containerPort: 8080 }]
          resources:
            requests: { cpu: "250m", memory: "256Mi" }
            limits:   { memory: "512Mi" }
          readinessProbe: { httpGet: { path: /health/ready, port: 8080 } }
          livenessProbe:  { httpGet: { path: /health/live,  port: 8080 } }
```

*(Shape only. AKS Automatic uses `--sku automatic`; check the docs for its current requirements.)*

> **Mini-challenge:** Karthik's `eta-predictor` readiness probe calls the ETA database to prove the service is "really" ready. One evening the database slows down for 30 seconds. What happens to the three pods, and to callers?

<details><summary>Answer</summary>

All three probes fail together, so Kubernetes marks every pod unready and removes them from the Service. Callers get connection errors instead of slow answers: a 30-second database wobble becomes a full outage. Readiness should check what the pod itself controls (started, warmed up, not overloaded), and dependency health belongs in metrics and alerts, not in the probe.

</details>

### The supporting cast

**Azure Container Instances (ACI).** Run **one container (or a small group) on demand**, billed per second, with no orchestration. Good for a one-off data fix, a quick test, or as burst capacity. For anything recurring, **Container Apps jobs** are usually the better home because they live next to your other services and share their networking and logging.

**Virtual machines.** Still valid for software that can't be containerised, needs OS-level control, or comes from a vendor as a VM image. Not a home for new microservices.

**Azure Spring Apps.** It's being **retired**; don't start new work there. Spring Boot apps today usually move to Container Apps, App Service or AKS.

**Aspire (formerly ".NET Aspire").** Not a host, but worth knowing: it describes your services and their dependencies in C# for **local development**, gives you a dashboard with traces and logs, and can help publish to Azure (often to Container Apps). Think of it as the "rehearsal stage" for your distributed app.

> **Boundary check:** ACI has no autoscaling, revisions or built-in service discovery, so a "temporary" ACI container that becomes permanent quietly turns into an unmanaged pet. If it runs more than once, move it to a Container Apps job.

### The giant comparison table

| Dimension | App Service | Functions | Container Apps | AKS |
|---|---|---|---|---|
| **Abstraction** | Web app platform | Event-driven functions | Serverless containers | Managed Kubernetes |
| **Unit you deploy** | Code or a container | Functions (code or container on some plans) | Container images | Container images + manifests |
| **Primary trigger** | HTTP | Events, HTTP, timers | HTTP, TCP, events, schedules | Anything |
| **Scaling** | Rules, schedules, automatic HTTP scaling | Event-driven, per plan | KEDA rules: HTTP, queues, streams, custom | HPA + KEDA for pods, cluster autoscaler for nodes |
| **Scale to zero** | No | Yes (Flex Consumption, Consumption) | Yes (Consumption profile) | Pods yes with KEDA; nodes keep running |
| **Max scale** | Limited by plan tier | Limited by plan; check docs | Limited by app and environment settings; check docs | Limited by cluster and subscription limits |
| **Cold starts** | No | Yes on scale-to-zero plans; reduced with always-ready | Yes if min replicas = 0 | No if pods are running |
| **Long-running work** | Fine (background services, WebJobs) | Limited per plan; use Durable Functions | Fine; jobs for run-to-completion | Fine |
| **Stateful workloads** | Not designed for it | Durable Functions for workflow state | Prefer external state; Dapr state store | StatefulSets and persistent volumes possible |
| **Service discovery** | URLs | URLs | Built in by app name | Kubernetes Services + DNS |
| **Dapr** | No | No (separate model) | Managed, one setting | Install the Dapr extension yourself |
| **Service mesh** | No | No | Not exposed (Envoy handles ingress) | Istio-based add-on or your own |
| **Traffic splitting** | Slots with routing % | No built-in | Revision traffic weights | Mesh, Argo Rollouts, Flagger |
| **Blue-green** | Deployment slots | Slots on some plans only | Revisions | Two Deployments + switch |
| **Networking control** | VNet integration, private endpoints | Flex/Premium: VNet; Consumption limited | Own VNet, internal/external ingress | Full: CNI, policies, private clusters |
| **GPU** | No | No | GPU workload profiles (check region and status) | GPU node pools |
| **Windows containers** | Yes | Windows code apps | No (Linux containers) | Yes (Windows node pools) |
| **Custom operators / CRDs** | No | No | No | Yes |
| **Cost model** | Per plan instance-hour | Per execution/resource use, or per instance on Premium | Per vCPU/memory-second on Consumption; per node on Dedicated | Per node-hour + control plane tier |
| **Idle cost** | At least one instance per plan | Near zero on scale-to-zero plans | Near zero with min 0 | Nodes always billed |
| **Ops effort** | Low | Low | Low to medium | High |
| **Team skills needed** | Web development | Event thinking, triggers | Containers | Containers + Kubernetes + platform engineering |
| **Typical use** | Web apps, APIs, portals | Glue, event processing, timers, workflows | Microservices, APIs, workers, jobs | Large fleets, special requirements, platform teams |

> **Boundary check:** this table is a snapshot. Plans, limits and previews move every few months, so treat any cell that decides your design as "check the current docs" before you commit.

Two rows of that table, **idle cost** and **ops effort**, decide most of the real bill. Here they are as a map; the placements are judgement calls, not measurements:

```mermaid
quadrantChart
  title Idle cost vs ops effort
  x-axis Low ops effort --> High ops effort
  y-axis Near-zero idle cost --> Always billed
  quadrant-1 Always billed and hands-on
  quadrant-2 Always billed but easy
  quadrant-3 Pay per use and easy
  quadrant-4 Pay per use but hands-on
  App Service: [0.2, 0.75]
  Functions: [0.15, 0.12]
  Container Apps: [0.4, 0.18]
  AKS: [0.85, 0.88]
```

### The decision tree

```mermaid
flowchart TB
  S["New service to host"] --> Q1{"Needs Kubernetes API,<br/>custom operators, Windows containers<br/>or deep mesh control?"}
  Q1 -- "Yes" --> Q1B{"Have a platform team<br/>to own the cluster?"}
  Q1B -- "Yes" --> AKS["AKS"]
  Q1B -- "No" --> RETHINK["Challenge the requirement first<br/>then consider AKS Automatic"]
  Q1 -- "No" --> Q2{"Short work triggered by events,<br/>timers or Azure services?"}
  Q2 -- "Yes" --> FN["Azure Functions<br/>Flex Consumption by default"]
  Q2 -- "No" --> Q3{"Already containerised,<br/>or many services and workers?"}
  Q3 -- "Yes" --> ACA["Azure Container Apps"]
  Q3 -- "No" --> Q4{"A web app or API<br/>with steady traffic?"}
  Q4 -- "Yes" --> APP["App Service"]
  Q4 -- "No" --> ACA
```

Read it top to bottom. Notice that AKS needs **two** yeses: a real technical need *and* the people to run it.

**Running the Rider GPS stream processor through it:** no special Kubernetes need, so skip AKS. Short work? Each ping is short, but the stream never stops at dinner time, and it's already containerised, so it lands on **Container Apps**, scaling on Event Hubs lag.

**Edge cases and exceptions:**

- **Legacy .NET Framework.** It needs Windows. App Service on Windows is usually the easiest landing place, even though the tree would send a containerised service elsewhere.
- **"We need Kubernetes" without a "because".** The RETHINK box is real. Ask which feature, exactly; most requests turn out to be revisions, KEDA or service discovery, which Container Apps already offers.

### Total cost of ownership: the bill you don't see

When Karthik says "AKS is cheaper because nodes cost less than App Service plans", he's comparing **one line** of the bill. The full picture is:

**Total cost of ownership = cloud bill + people time + incident cost + opportunity cost**

| Cost | App Service / Functions | Container Apps | AKS |
|---|---|---|---|
| **Cloud bill** | Medium; idle plans waste money | Low for spiky services, medium for steady ones | Can be lowest per unit of compute *if* well packed; often higher in practice due to idle nodes |
| **People time** | Small | Small to medium | Large: upgrades, security patches, add-ons, capacity, debugging |
| **Incident cost** | Few platform incidents | Few platform incidents | More moving parts means more ways to break |
| **Opportunity cost** | Engineers ship features | Engineers ship features | Some engineers become a platform team instead of a product team |

A simple way to compare:
- Let **C** be the monthly cloud cost of an option.
- Let **H** be the engineer-hours per month spent operating it (upgrades, on-call, tuning).
- Let **R** be your loaded cost per engineer-hour.
- Then **monthly TCO ≈ C + H × R**.

For SwiftBite, Sanjana estimated that a production-grade AKS setup would need about **two engineers' worth of ongoing time** once you count upgrades, security, on-call and tooling. Even if AKS saved a little on the compute line, H × R would swamp it.

**The formula with illustrative numbers.** Let R = 100 cost units per engineer-hour.

| Option | C (cloud) | H (hours a month) | C + H × R |
|---|---|---|---|
| Container Apps for all domain services | 3,000 | 10 | 4,000 |
| AKS, well packed | 2,500 | about 300 (two engineers' worth) | 32,500 |

AKS wins the cloud line and loses the total by a factor of eight. The numbers are made up; the shape of the result is what you'll see in real reviews.

**The everyday analogy:** running your own generator instead of buying electricity from the grid. The diesel can be cheaper per unit, but someone has to buy it, service the engine and get up when it stops.

> **Aha!** The cheapest compute is the compute your team **doesn't have to think about**. Pay Azure to do the boring work, and spend your engineers on the things only SwiftBite can build.

> **Watch out!** This flips at scale. With hundreds of services, a mature platform team and special requirements, a well-run AKS platform can be the cheaper and better option. The point isn't "never AKS". It's "**AKS when you can justify the people, not just the nodes**".

### SwiftBite's final placement

You present one page to Maya on Friday. Here it is.

| Service | Home | Why |
|---|---|---|
| **Partner Portal** | App Service (one Premium plan, shared with the Admin site) | Steady daytime web traffic; slots for easy blue-green; team already knows it |
| **Admin back office** | App Service (same plan) | Internal, low traffic; shares the plan for free |
| **Catalog** | Container Apps, Consumption profile, min 2 replicas | Read-heavy API; scale on HTTP; never cold for customers |
| **Ordering** | Container Apps, Consumption profile, min 3 replicas | Core API; revisions for canary releases (Ch 9) |
| **Payments** | Container Apps, **Dedicated** workload profile | Predictable performance, isolation for the most sensitive service |
| **Customer Accounts** | Container Apps, Consumption profile | Standard API |
| **Promotions** | Container Apps, Consumption profile, min 0 off-peak | Spiky around campaigns; fine with a rare cold start |
| **Delivery API + dispatcher** | Container Apps; dispatcher scales on queue length | Event-driven work with KEDA; no ingress for the worker |
| **Rider GPS stream processor** | Container Apps, scales on Event Hubs lag | High-volume stream, but a simple consumer; KEDA handles it |
| **Notifications** | Functions, Flex Consumption | Event-triggered, bursty; pay per use; always-ready instance for dinner time |
| **Menu image processing** | Functions, Flex Consumption (Event Grid blob events) | Bursts when restaurants upload photos, then idle |
| **Restaurant acceptance timer** | Durable Functions | Human-interaction pattern with a timeout |
| **Nightly payouts** | Container Apps job (scheduled) | Runs to completion, shares the environment's network |
| **Karthik's AKS cluster** | **Decommissioned, with an ADR** | No current need justifies the people cost |

```mermaid
flowchart TB
  FD["Front Door + API Management<br/>Ch 7"] --> PP["Partner Portal<br/>App Service"]
  FD --> ENV
  subgraph ENV["Container Apps environment in SwiftBite's VNet"]
    CAT["Catalog"]
    ORD["Ordering"]
    PAY["Payments<br/>Dedicated profile"]
    ACC["Customer Accounts"]
    PRO["Promotions"]
    DEL["Delivery + dispatcher"]
    GPS["GPS stream processor"]
    JOB["Payouts job"]
  end
  ORD --> SB["Service Bus<br/>Ch 6"]
  SB --> NOT["Notifications<br/>Functions Flex"]
  SB --> DEL
  EH["Event Hubs<br/>rider pings"] --> GPS
  BLOB["Blob uploads"] --> IMG["Image processing<br/>Functions Flex"]
```

You also write the **architecture decision record (ADR)** for AKS, because a "no" without reasons gets re-argued every quarter:

> **ADR-014: Do not run SwiftBite services on AKS (for now)**
> **Context:** a proposal to move all services to AKS. Current needs: stateless APIs, queue workers, a stream consumer, scheduled jobs.
> **Decision:** host domain services on Container Apps, event glue on Functions, portals on App Service. Decommission the trial AKS cluster.
> **Revisit when** any of these become true: we need custom Kubernetes operators; we need mesh features Container Apps can't provide; we run GPU inference at a scale Container Apps GPU profiles can't serve; we pass roughly 100 services; or we fund a platform team of at least three engineers.
> **Consequences:** fewer platform skills to maintain; some advanced traffic control is limited to what Container Apps revisions offer.

Karthik reads it twice. "Fair," he says. "But I'm writing the GPU trigger on my calendar." Good. That's exactly how an ADR should work.

**Edge cases and exceptions:**

- **One environment, one blast radius.** All domain services share one Container Apps environment. An environment-level problem (a networking change, a quota) hits all of them. If Payments needs stronger isolation later, give it its own environment.
- **Minimums that cost money.** Catalog's min 2 and Ordering's min 3 are always billed. That's deliberate: customers never wait for a cold start on the core path.

> **Mini-challenge:** Promotions runs with min 0 off-peak. Marketing plans a push notification at 20:00 sending a voucher to a million customers. What happens to Promotions at 20:00:05, and what do you change?

<details><summary>Answer</summary>

Promotions is probably at zero or one replica, and a wall of requests arrives within seconds. The first requests wait for cold starts, and scale-out lags the spike. Raise `min-replicas` ahead of the campaign (a deploy-time change, or a scheduled rule such as a KEDA cron scaler; check the current docs), and ask marketing to stagger the push over a few minutes.

</details>

### Migration paths between platforms

You will move services between homes over the years. Make that cheap:

| From → To | How hard | What makes it easier |
|---|---|---|
| App Service (code) → App Service (container) | Easy | Add a Dockerfile; same plan and slots |
| App Service → Container Apps | Easy to medium | Containerise; move app settings to env vars and Key Vault references; recreate health probes |
| Functions → Container Apps | Medium | Move trigger logic into a worker with KEDA scale rules, or host Functions on Container Apps |
| Container Apps → AKS | Medium | Same images; write Kubernetes manifests; recreate scaling (KEDA works on both), ingress and identity |
| AKS → Container Apps | Medium | Remove cluster-only dependencies (CRDs, mesh-specific config) |
| VM → anything | Hard | Containerise first; remove local disk and machine assumptions |

The same moves as a map, with how hard each step is:

```mermaid
flowchart LR
  vm["Virtual Machines"] -->|"hard, containerise first"| img["Container image<br/>the passport"]
  asc["App Service, code"] -->|"easy, add a Dockerfile"| asi["App Service, container"]
  asi -->|"easy to medium"| aca["Container Apps"]
  fn["Azure Functions"] -->|"medium, worker with KEDA rules"| aca
  aca -->|"medium, write manifests"| aks["AKS"]
  aks -->|"medium, drop CRDs and mesh config"| aca
  img --> asi
  img --> aca
  img --> aks
```

Three habits keep every move cheap:
1. **Containerise early**, even on App Service. The image is your passport.
2. **Configuration from the environment** (env vars, App Configuration, Key Vault references), never baked into the image.
3. **Health endpoints, structured logs and OpenTelemetry** in every service, so observability moves with the code.

**A worked example (illustrative): Notifications from Functions to Container Apps.** Suppose the team later wants it beside the other services. Option one: host the same Functions app on Container Apps, keeping triggers and bindings. Option two: rewrite it as a plain worker reading `order-events`, with a KEDA rule on the subscription's backlog. Option one is a week; option two is a sprint, but drops the Functions model the team must otherwise keep learning.

> **Boundary check:** images are portable; platform features aren't. Deployment slots, built-in authentication, revisions, Dapr components and Durable Functions all need rebuilding on the new home. List which ones you use before you estimate a move.

## Production war stories

> **Production war story: the cold start at the dinner rush.** In month 22, SwiftBite's Notifications function sat at zero overnight. At 18:55 on a Friday, 40,000 "your order is on its way" messages arrived in a minute. The first instances took seconds to start, and the backlog grew. Customers got "your food has arrived" before "your order is confirmed". **Lesson:** for traffic that rises at known times, keep a small number of **always-ready** instances (Flex Consumption) or a **minimum replica count** (Container Apps), at least during peak hours. Scale to zero is a cost tool, not a law.

> **Production war story: the noisy neighbour on a shared plan.** Promotions and Catalog once shared an App Service plan. A promotions campaign generated a CPU-heavy coupon recalculation, and Catalog's response times tripled during the busiest hour. **Lesson:** apps on one plan share the same machines. Put services with **different load patterns or importance** on different plans, or move them to a platform that scales each one on its own.

> **Production war story: the cluster upgrade nobody owned.** (Illustrative, and very common.) A company's AKS cluster fell behind on Kubernetes versions because "upgrades are scary". When the version left support, they had to jump several versions under pressure, and a deprecated API broke half their manifests on a Sunday. **Lesson:** if you run AKS, **upgrades are a product with an owner and a calendar**: auto-upgrade channels, maintenance windows, and test clusters that upgrade first.

## Interview corner

1. **"How would you choose between App Service, Functions, Container Apps and AKS for a new microservice?"** Start from the service's trigger, traffic shape, run time and special needs, then the team's skills. Default: Functions for short event-driven work, Container Apps for containerised services and workers, App Service for steady web apps, AKS only with a real need and a platform team. See [Interview · Senior](#services-interview-senior).
2. **"What is a cold start, and how do you reduce it?"** The delay when a new instance starts from nothing. Reduce it with always-ready or pre-warmed instances, minimum replicas, smaller images, and faster startup code. See [Interview · Junior and mid-level](#services-interview-junior).
3. **"Why might AKS cost more than Container Apps even when its nodes are cheaper?"** Idle nodes are always billed, and the people cost of upgrades, security and on-call is large. Total cost of ownership = cloud bill + people time.
4. **"What does KEDA add over CPU-based autoscaling?"** Scaling on the real backlog (queue length, stream lag) instead of a lagging resource signal, and scaling to zero.
5. **"When would you use Durable Functions instead of a message-driven saga?"** When the workflow is naturally expressed as code with waits and timeouts, lives mostly in one team's area, and you want state handled for you. See [Interview · Principal and architect](#services-interview-principal) for the trade-offs.

## Check your understanding

1. Which three questions most often decide a service's home?

<details><summary>Answer</summary>

Its trigger, its traffic shape and how long one unit of work takes. Special needs and team skills come next.

</details>

2. Notifications runs on a scale-to-zero plan with no always-ready instances. What happens at 18:55 on Friday?

<details><summary>Answer</summary>

The backlog grows while instances cold-start, and messages arrive out of order, as in month 22. Keep always-ready instances, at least for the dinner peak.

</details>

3. A worker runs in Container Apps multiple-revision mode. You shift all traffic to revision v42. Does v41 stop processing queue messages?

<details><summary>Answer</summary>

No. Traffic weights steer HTTP ingress only. v41 keeps pulling messages until you deactivate it.

</details>

4. AKS nodes cost less than the equivalent App Service plans. Why might AKS still cost more?

<details><summary>Answer</summary>

Idle nodes are always billed, and people time (upgrades, security, on-call) is large. TCO is C + H × R, not C.

</details>

5. You must host a legacy .NET Framework web app this month. Which home?

<details><summary>Answer</summary>

App Service on Windows: it runs .NET Framework without containerising, with slots and low ops effort.

</details>

6. Why write an ADR for a "no"?

<details><summary>Answer</summary>

So the decision isn't re-argued every quarter, and so everyone knows the conditions (like GPU scale or a funded platform team) that would change it.

</details>

## Key takeaways

- **Compute is a spectrum of "how much do you manage".** Hotel room (App Service), taxi (Functions), serviced apartment (Container Apps), owning the building (AKS).
- Pick a home from the service's **trigger, traffic shape, run time and special needs**, then the **team's skills**.
- **Container Apps** is the sensible default for containerised microservices on Azure; **Functions** for event glue and bursty work; **App Service** for steady web apps; **AKS** when you can justify both the need *and* the people.
- **Scale on the real signal** (queue length, stream lag) with KEDA, and keep minimum instances for known peaks.
- **Total cost of ownership** includes people. Count H × R, not just C.
- Keep services **portable**: containerise early, configure from the environment, and instrument everything.
- Write an **ADR** for big platform decisions, including the conditions that would change your mind.

## Sources

- Microsoft Learn: Choose an Azure compute service (Azure Architecture Center) — https://learn.microsoft.com/azure/architecture/guide/technology-choices/compute-decision-tree
- Microsoft Learn: Comparing Container Apps with other Azure container options — https://learn.microsoft.com/azure/container-apps/compare-options
- Microsoft Learn: Azure App Service overview — https://learn.microsoft.com/azure/app-service/overview
- Microsoft Learn: Azure Functions hosting options — https://learn.microsoft.com/azure/azure-functions/functions-scale
- Microsoft Learn: Flex Consumption plan — https://learn.microsoft.com/azure/azure-functions/flex-consumption-plan
- Microsoft Learn: Durable Functions overview — https://learn.microsoft.com/azure/azure-functions/durable/durable-functions-overview
- Microsoft Learn: Azure Container Apps overview, scaling, revisions, jobs and workload profiles — https://learn.microsoft.com/azure/container-apps/overview
- Microsoft Learn: Dapr integration with Azure Container Apps — https://learn.microsoft.com/azure/container-apps/dapr-overview
- Microsoft Learn: Azure Kubernetes Service (AKS) overview, pricing tiers and AKS Automatic — https://learn.microsoft.com/azure/aks/what-is-aks
- Microsoft Learn: Containerize a .NET app and .NET container images — https://learn.microsoft.com/dotnet/core/docker/introduction
- Microsoft Learn: Azure Container Registry documentation — https://learn.microsoft.com/azure/container-registry/
- Microsoft Learn: Azure Spring Apps retirement announcement — https://learn.microsoft.com/azure/spring-apps/
- Sam Newman, *Building Microservices*, 2nd edition (O'Reilly): deployment and hosting chapters.
- Azure Well-Architected Framework: cost optimization and operational excellence pillars — https://learn.microsoft.com/azure/well-architected/
