---
title: Chapter 8 · Where do services live
track: Services
date: 2026-12-01
summary: A detailed comparison of Azure App Service, Azure Functions, Azure Container Apps and AKS. It is told through SwiftBite's mix of hosting choices at 6 million users, with costs, trade-offs, a decision tree and the final home of every service.
---

On the table: a bill that nobody can explain, and a phone that rang four times in one night. They look like two problems for two people. After this chapter, you can choose a home on Azure for each service, and say what it costs in money and in sleep.

## Learning objectives

After reading this page, you'll be able to:

- Compare App Service, Functions, Container Apps and AKS
- Choose a host from how a service is triggered and how busy it is
- Count the cost in both money and people
- Deploy a service to the platform you chose

## In short

SwiftBite now has about twelve services, hosted in a messy mix of ways. In this chapter you will learn:

- what **App Service**, **Azure Functions**, **Azure Container Apps** and **AKS** really are inside,
- what each one costs in money *and* in people, and
- how to choose the right home for each service.

The answer is almost never "Kubernetes for everything". It is also almost never "one service for everything".

> **Related tracks:** [Kubernetes and AKS: Ch 11 · When AKS beats Azure Container Apps, and when it doesn't](#k8s-aks-vs-aca);
> [Azure Services Field Guide: Ch 1 · Choosing and configuring Azure compute](#azs-compute).

## Words you need

| Word | Simple meaning |
|---|---|
| Compute | Where your code runs |
| Container | A sealed box with your app and all it needs |
| Image | The saved package that a container starts from |
| Registry | A store for container images |
| Instance / replica | One running copy of an app |
| Scaling | Adding or removing copies |
| Scale to zero | No copies run when there is no work |
| Cold start | The wait while a new copy starts |
| Cluster | A group of machines run together |
| Node | One machine in a cluster |
| Pod | The smallest unit that runs in Kubernetes |
| Managed service | Azure does part of the work for you |
| On-call | The person who answers alerts at night |

## The crisis

**Month 30. 6 million users. The monthly review.**

It is the first Monday of the month. Meera has the Azure bill on the big screen in the meeting room. Anita, Ritu and you sit around the table. Nobody is smiling. Ritu's phone lies face down on the table. She has had four alert calls since Saturday.

"Walk me through this," Meera says, scrolling. "Why do we have **seven** App Service plans?"

Ritu sighs. "Every team made their own. Partner Portal has one. Ordering has one. Promotions has *two*, because someone needed a test plan and never deleted it. Three of them run at 4% CPU all day."

"And this line? Functions on a Premium plan, running 24/7, for **Notifications**?"

"That was after the cold-start incident in month 22," Ritu says. "Someone changed plans in a panic and never looked at it again."

Meera keeps scrolling. Two storage accounts with no tags (labels). A virtual machine called `dev-test-temp-DONOTDELETE` that has been running for nine months. And a new cost line: **an AKS cluster** with three machines and almost nothing running on it.

"Vivek set that up," Anita says carefully. Vivek is a skilled engineer on the Delivery team. "He thinks we should move *everything* to Kubernetes. He says it's what real companies use."

The bill is not even the worst part. The worst part is the **on-call plan**. Last Saturday, Ritu was called four times:
- **01:12** Notifications Function stopped picking up messages (a host key had been rotated by hand).
- **02:40** Partner Portal ran out of memory on its very small plan.
- **03:05** a machine in Vivek's AKS cluster needed a security update, and the cluster sent alerts that nobody understood.
- **04:30** the Ordering container on App Service restarted, because a release had been only half done.

There are four ways of hosting, four ways of releasing, four dashboards and four sets of scaling settings.

"We don't have a hosting strategy," you say. "We have a hosting *accident*."

Meera closes the laptop. "Then give me a strategy. By Friday. One page. Where does each service live, and why?"

That's this chapter.

> **Aha!** Hosting choices are not only technical. Every new way of hosting is one more thing your team must **learn, release, watch, patch, secure and wake up for**. The cheapest platform on the bill can be the most expensive one in people.

## The concept in plain English

**Compute** is where your code runs. The options differ in how much Azure manages for you.

### Compute is just "where your code runs", with different amounts of help

All code needs a computer: CPU, memory, a network card, an operating system, and a runtime such as .NET. The question is simple: **how much of this do you want to manage yourself?**

Think of **places to stay in a new city**:

| Option | The analogy | What you manage | What Azure manages |
|---|---|---|---|
| **Virtual machines** | Buying an empty flat | Everything: operating system (OS), patches, runtime, scaling | The building itself |
| **AKS** | Owning a small block of flats | The house rules, the people who live there, upgrades, who lives where | The land, water and power, the main control system (control plane) |
| **Container Apps** | A serviced flat (cleaning included) | What you bring in (your container) and a few choices | Cleaning, security, water pipes, extra rooms when guests arrive |
| **App Service** | A hotel room | Your luggage (your code) | Nearly everything else |
| **Functions** | A taxi | Where you want to go (one function) | The car, the driver, the fuel. You pay only while you ride. |

Lower in the table, you get **less control** and also **less work**. Higher up, you get **more control** and **more work**.

"Then I take the taxi," says Anita. "It's the least work."

"To the office and back, every day, all year?" asks Vivek. "Look at the bill first."

He has a point. When the work is steady, paying for each ride can cost more. So the right answer depends on the job.

Hotel guests don't care who sleeps next door, but your code does. On App Service, apps on one plan share the same machines, like guests who share one bathroom.

**What you would check at 3 a.m. in each home (with Notifications as the example):**

| Home | When Notifications stops sending, you check... |
|---|---|
| Functions | The trigger's connection and the dead-letter queue |
| Container Apps | Replica count, scale rule and container logs |
| AKS | All of that, plus pods, nodes, the KEDA add-on and the cluster version |

> **Boundary check:** "less work" moves the work. It does not remove it. A managed platform still needs instances of the right size, health checks and alerts. You stop patching operating systems. You do not stop being on call.

### Five questions that decide where a service lives

Before you look at any product, ask these five questions about the service:

1. **What starts it?** Web requests all day? Messages on a queue? A file arriving in storage? A timer at 2 a.m.?
2. **What is its traffic pattern?** Steady, with peaks, or mostly zero with sudden bursts?
3. **How long does one piece of work take?** 50 milliseconds? 5 minutes? 3 hours?
4. **Does it need anything special?** GPUs, Windows, a helper process (sidecar), a special network setup, a certain OS package?
5. **Who will run it at 3 a.m.?** What does the team already know, and how many platform engineers do you have?

> **Aha!** "What is the most exciting technology" is not on the list. A service's **trigger (what starts it), traffic pattern and run time** choose its home much more often than its programming language.

**Two SwiftBite services, five answers each:**

| Question | Partner Portal | Rider GPS stream processor |
|---|---|---|
| Trigger | HTTP from restaurant staff | Rider pings from Event Hubs |
| Traffic shape | Steady, daytime | Very high at dinner, close to zero at 4 a.m. |
| Work per unit | Milliseconds per page | Milliseconds per ping, but thousands per second |
| Special needs | None | None |
| Who runs it | A team that knows App Service | The Delivery team, which knows containers well |

The language and runtime are the same, but the homes are very different. One goes to App Service. The other goes to Container Apps and scales on how far it is behind the stream.

> **Boundary check:** the five questions describe the service **today**. A change in trigger or traffic (a partner API launch, a new region) can change the answer. So ask them again when the service's job changes, not only when you first build it.

> **Mini-challenge:** a new menu translation service runs when a restaurant uploads a menu. Each translation takes two to six minutes through an AI translation API. About 50 menus arrive each day, mostly in the morning. Where should it live?

<details><summary>Answer</summary>

Not behind a synchronous web endpoint on App Service. Requests that last minutes hold connections and time out. Put the upload on a queue.

Then use a Container Apps job started by the queue (or a Durable Functions activity on Flex Consumption, after you check its time limits). The work starts from events, comes in bursts and is idle most of the day, so pay per use fits.

</details>

### Containers 101: the shipping container of software

Before we compare the four platforms, you need to understand containers, because three of the four can run them.

A **container image** is a sealed box with your app **and everything it needs to run**. It holds the .NET runtime, libraries, default settings and a very small part of an operating system. Like a real shipping container, it does not care which ship (server) carries it.

It runs the same on your laptop, in test and in production.

This solves the oldest excuse in software: *"but it works on my machine!"*

Here is a Dockerfile for SwiftBite's Ordering service that is good enough for production. It uses a **multi-stage build** (one step to build, another to run):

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
- **Multi-stage:** the large SDK image (developer tools) is used only to build. The final image holds only the runtime. So it is smaller and gives an attacker fewer things to misuse.
- **Non-root user:** if someone breaks into the app, they do not get root (full admin) on the container.
- **Port 8080:** modern .NET container images listen on 8080 by default, which works well with non-root users.

> **Try this yourself:** modern .NET can build a container **with no Dockerfile at all**: `dotnet publish --os linux --arch x64 /t:PublishContainer`. Try it on a sample API and compare the image size with the Dockerfile version. Then look at the "chiseled" .NET images. They are even smaller, because they remove the shell and package manager.

> **Boundary check:** the same image does not promise the same behaviour. Settings, secrets, CPU and memory limits and the network all come from outside the box. "Works in my container" is the new "works on my machine" when the test environment has different settings. For example, Ordering runs well on your laptop with 2 GB of memory (illustrative). In test it gets 512 MB, and it stops at once.

**Special cases:**

- **The wrong processor type.** An image built on an Arm laptop may not run on an x64 host. Build in the pipeline for the target platform, or publish an image for several processor types.
- **No shell for debugging.** Chiseled images have no shell, so running commands inside the container shows nothing. Use logs, traces and the platform's debug tools. Do not add a shell back.

### Where images live: Azure Container Registry

You send (push) images to **Azure Container Registry (ACR)**, Azure's private store for images.

| ACR feature | Why SwiftBite cares |
|---|---|
| **Tiers** (Basic, Standard, Premium) | Premium adds copies in other regions and private endpoints. These matter later for several regions (Ch 11) and security (Ch 10). |
| **ACR Tasks** | Builds images in the cloud (`az acr build`), so the build machine needs no Docker |
| **Managed identity pull** | Your apps download images with their own identity. No registry passwords anywhere. |
| **Vulnerability scanning** | Microsoft Defender for Containers checks images for known security holes |
| **Signing** | Sign images (for example with Notation) so that only trusted images run |
| **Retention / purge** | Removes old images so the registry does not grow forever |

> **Watch out!** The "admin user" on ACR is a shared user name and password. Keep it **off**. Use managed identities to download images. Use federated credentials (sign-in with no stored secret) from your pipeline to upload them. Chapter 10 explains why shared passwords are a security breach waiting to happen.

**Special cases:**

- **Tags move.** `ordering:latest` today is not `ordering:latest` tomorrow. Release a fixed version tag or a digest (a unique fingerprint), so that a rollback really brings back the old version.
- **The download that suddenly fails.** A new app's managed identity needs the `AcrPull` role. A registry behind a private endpoint must be reachable from the app's network. Both problems give an unhelpful "image pull error".

> **Boundary check:** scanning finds only **known** security holes in what is already inside the image. It does not find your own bugs. An image that was clean last month may not be clean today. Build again often, not only when code changes.

This is the path of an Ordering image, from source code to the platforms that run it. There is no password anywhere:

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

Hosting one app is one decision. Hosting many services is many decisions.

| Question | One monolith | Many microservices |
|---|---|---|
| How many things to host? | One app, maybe plus a background worker | Ten, twenty, a hundred, each with its own traffic shape |
| Scaling | Scale the whole app, even if only search is busy | Scale each service on its own measure |
| Best-fit platform | Usually one platform-as-a-service (App Service) | Often a **mix**, but a small mix chosen on purpose |
| Deployment | One pipeline, one target | Many pipelines. Doing things the same way matters even more. |
| Cost risk | Paying for one plan that is too big | Many small costs add up: idle resources, forgotten clusters |
| Ops risk | One thing to understand | Each new platform adds more to learn for on-call |
| Networking | Mostly in-process calls | Service-to-service traffic, discovery, internal ingress, private networking |
| Packaging | Zip deploy is fine | Containers become the common format |

For SwiftBite's monolith in Chapter 1, App Service was the clear and correct choice. Nobody needed to think hard. With twelve services, this thinking becomes the job.

**The everyday example:** one family car or a fleet of delivery vans. One car is easy: one insurance, one service date. A fleet is efficient only if someone manages it. Without that you get seven half-empty vans, like SwiftBite's seven App Service plans, three of them at 4% CPU.

> **Aha!** A monolith makes hosting **simple but wasteful** (everything scales together). Microservices make hosting **efficient but complex** (each part scales exactly, but you must manage many parts). Your platform choice should give back as much of that simple life as possible.

> **Boundary check:** "many services" does not mean "many platforms". The best point is usually two or three platforms used on purpose, so every on-call engineer understands them. For example, with four ways of hosting, Ritu needs four dashboards in one night.

## The Azure solution

Four homes, about twelve services, and Meera wants one page by Friday.

> [!TIP]
> Start with what triggers the service and how its traffic looks. Then think about your team's skills.

We go through the four platforms one by one, always in the same order:

- what it is and how it works inside,
- plans, scaling, networking, releases,
- seeing what happens (observability), cost, operations work,
- good and bad points, a SwiftBite example, and a small deploy command.

### 1. Azure App Service: the hotel room

**What it is.** A fully managed platform for **web apps and APIs**. You give it code (or a container). It gives you a running website with HTTPS, a domain, scaling, deployment slots (spare copies for safe releases) and built-in sign-in. It has existed since the early days of Azure and is very mature.

**How it works inside.** You create an **App Service plan**, which is a set of virtual machines that Azure manages for you. Each **app** you create runs on *all* the instances of its plan. Several apps can share one plan (and one bill).

A front layer handles TLS and shares requests across instances. Azure patches the OS and runtime for you.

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
| **Free / Shared** | Learning and demos | Shared machines, no scale-out (more instances), no SLA |
| **Basic** | Small apps with little traffic | Your own VMs but few features, no slots, no autoscale |
| **Standard** | Production apps | Autoscale, deployment slots, daily backups |
| **Premium v3** (and the newer **Premium v4** where available) | Serious production | Faster hardware, more instances, more slots, better scale; check which generation your region offers |
| **Isolated v2** (App Service Environment v3) | Strictly regulated or very large systems | Runs inside your own virtual network, only for you |

*(Tier names and limits change. Check the App Service price page before you design.)*

**Scaling model.** You scale **up** (bigger VMs) or **out** (more instances). Scale-out can be:

- manual,
- by rules (CPU above 70% for 10 minutes, add 2 instances),
- by schedule (add capacity at 6 p.m. for the dinner rush), or
- **automatic scaling**, where the platform adds instances based on HTTP traffic.

App Service **does not scale to zero**. At least one instance per plan always runs, and you always pay for it.

**A worked example (illustrative):** the Partner Portal runs two instances all day. Restaurants check their earnings at about 17:30, before dinner service. So a timed rule adds two instances at 17:00 and removes them at 19:00.

Rule-based scaling stays on as a backup for surprises. The result: known capacity for a known peak, and you never pay for four instances at 3 a.m.

**Networking.** Public by default. Add **VNet integration** so the app can call private resources. Add a **private endpoint** so the app itself can be reached only privately. Access restrictions work as a simple IP firewall.

**Deployment model.** Zip deploy, container deploy, GitHub Actions, Azure DevOps. The best feature is **deployment slots**. A slot is a staging copy of the app. You warm it up and **swap** it into production in seconds (Chapter 9 explains this in detail).

**Observability.** Works with Application Insights, streams logs, and has the "Diagnose and solve problems" page (really useful). Health checks remove bad instances from traffic.

**Cost model.** You pay for the **plan** (VM size × number of instances) every hour, busy or idle. Putting several small apps on one plan is cheap. Seven half-empty plans, like SwiftBite's, are not.

**Ops burden (operations work).** Low. You do not patch the OS or upgrade a cluster. You manage app settings, scaling rules and the plan size.

| Advantages | Disadvantages |
|---|---|
| Very simple and mature | No scale to zero. You always pay for at least one instance. |
| Deployment slots make blue-green (two copies, switch over) easy | Less flexible than containers for sidecars and custom runtimes |
| Built-in sign-in, custom domains, certificates | Apps on one plan share and compete for the same CPU and memory |
| Windows *and* Linux, code *or* containers | Not made for work started by events, such as queue processing |
| Great for teams new to the cloud | Services find each other only by URLs |

**When to choose it.** A web app or API with **steady traffic**, and a team that wants the least operations work. There is no need for scale-to-zero or complex container designs. It is also the easiest place for an old .NET Framework app (on Windows).

> **Boundary check:** App Service fits steady web work. It is the wrong home for queue consumers that should scale with the waiting work. Also, every app on a plan shares its CPU and memory, as the noisy-neighbour war story below shows.

**Special cases:**

- **Settings that move with the slot.** By default, app settings move with the code during a swap. Mark settings for one environment (like the staging database) as **slot settings**. If not, staging's values arrive in production.
- **Session data in memory.** Go from one instance to three and users move between instances. They lose anything held in memory. Keep session data in a shared store, or do not keep any.

**SwiftBite fit: the Partner Portal.** Restaurants sign in during the day to update menus and see their earnings. Traffic is steady and easy to predict, and pages are built on the server. The team already knows App Service, and slots give easy releases.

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

**What it is.** **Serverless, event-driven code** (you manage no servers, and events start the code). As in a taxi, you pay for the ride, not the car. But no taxi makes you wait while someone builds it. A function scaled to zero sometimes does.

You write small functions. Each one runs when a **trigger** fires. This can be an HTTP request, a Service Bus message, a new file (blob), an Event Grid event, a timer, or a Cosmos DB change. Azure runs the servers and scales them with the number of events.

**How it works inside.** A **Functions host** (a runtime process) watches the trigger sources. A **scale controller** looks at things like queue length or event rate and adds or removes instances. **Bindings** let you read and write other services by declaring them.

For .NET, the recommended model today is the **isolated worker model**, where your code runs in its own process, apart from the host.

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

Here is SwiftBite's Notifications function, started by Service Bus:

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

**Plans.** People often get confused here, so here is the whole family:

| Plan | How it scales | Scale to zero | Cold starts | Networking | Best for |
|---|---|---|---|---|---|
| **Flex Consumption** (GA, Linux only) | Fast scaling from events, each function scales on its own | Yes | Fewer, with optional "always ready" instances | VNet integration supported | The default choice for new serverless apps |
| **Consumption** (classic) | Event-driven | Yes | Yes | Limited | Existing apps. **Linux Consumption retires on 30 September 2028**; move Linux apps to Flex Consumption |
| **Premium** (Elastic Premium) | Scales from events, with instances warmed up early | No (a minimum number always runs) | Avoided by warmed-up instances | Full VNet support | Functions that need low delay, run long or use VNets a lot; Windows needs |
| **Dedicated** (an App Service plan) | Like App Service | No | No | Like App Service | You already pay for a plan with free capacity |
| **Container Apps hosting** | Based on KEDA, inside a Container Apps environment | Yes | Yes | The environment's network | Functions that live next to your services in containers |

*(Check the "Azure Functions hosting options" page for current limits, like execution time and memory per plan.)*

> **Why Functions for Notifications, and not a Container App?** The dinner rush brings many messages, and then it's quiet. The work is small: read one message, send one text. Functions brings the Service Bus trigger, so nobody writes a loop or builds an image. **I'd change when** the worker is busy all day or needs a cache in memory. Then it's more a service than a function. [Duel in detail](#why-container-apps/h-container-apps-or-functions)

**Scaling model.** Events drive it. A queue with 10,000 waiting messages gets many instances. An empty queue gets none (on plans that scale to zero).

The problem is the **cold start**. When an instance is created from nothing, the first request waits while the runtime loads. Flex Consumption's "always ready" instances and Premium's warmed-up instances reduce this.

**A worked example: the 18:55 burst.** 40,000 status messages arrive on the `order-events` topic in a minute.

- With zero instances, the scale controller sees the backlog and adds instances. Each new one has a cold start before it handles its first message.
- With a couple of always-ready instances, processing starts at once while more instances warm up.

Same code, and the same bill for most of the day. But the first minute is very different.

**Durable Functions: workflows in code.** Normal functions should be short and keep no state. But what about a process that waits? Durable Functions add **orchestrations**: code that can call activities, wait for events and sleep for days, with its state saved for you.

**In plain English:** a normal function forgets everything when it ends. A durable orchestration writes down where it got to after every step. So it can wait three minutes, or three days, and carry on as if it never stopped.

**The everyday example:** a recipe card with a pencil tick next to each finished step. If someone calls the cook away, the next cook starts at the last tick.

The classic patterns are:

| Pattern | What it does | SwiftBite example |
|---|---|---|
| Function chaining | Step A, then B, then C | Check menu upload → resize images → publish |
| Fan-out / fan-in | Run many in parallel, then join the results | Calculate prices again for 2,000 restaurants, then summarise |
| Async HTTP API | Start long work, check its status | Create a restaurant's yearly tax report |
| Monitor | Check something again and again until done | Watch a rider's arrival time until the order is delivered |
| **Human interaction** | Wait for a person, with a timeout | A restaurant must accept an order within 3 minutes, or it goes to another one |

Here is the last one, because it is the best-known Durable Functions pattern:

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

> **Watch out!** Orchestrator code is **replayed** (run again) many times to rebuild its state. It must be **deterministic** (same input gives same result):
>
> - no `DateTime.Now` (use `ctx.CurrentUtcDateTime`),
> - no random numbers,
> - no direct HTTP calls,
> - no `Guid.NewGuid()`.
>
> Do all of these inside activities.

**Special cases:**

- **Changing an orchestrator while instances are running.** Replay runs the **new** code with the **old** history, and it can fail. Let running instances finish first, or release the change under a new orchestrator name.
- **Very large fan-outs.** Starting 2,000 activities at once makes a long history, and every replay reads it. Split the work into batches, or use sub-orchestrations.

**Networking.** Flex Consumption and Premium support VNet integration and private endpoints. Classic Consumption is limited.

**Deployment model.** Zip deploy (or a container on Premium and Container Apps hosting), from GitHub Actions or Azure DevOps. Flex Consumption has no deployment slots, so you use other safe release methods (Ch 9).

**Observability.** Application Insights is the default. Every run shows as a request in your traces. So correlation (Ch 4) passes through triggers by itself.

**Cost model.** On Flex Consumption and Consumption, you pay mainly for each **run and the resources it uses** (memory × time), plus any always-ready instances. On Premium and Dedicated, you pay for instances, like App Service.

**Ops burden.** Very low for the code itself. The hidden work is **understanding triggers**: retries, poison messages, batch sizes, limits on work at once, and host settings.

**Special cases:**

- **Keys changed by hand.** Ritu's 01:12 alert came from a host key that someone changed by hand. Use identity-based connections for triggers, so there is no secret to change.
- **At-least-once delivery.** A Service Bus trigger can run twice for one message, after a timeout or a crash. So `SendAsync` must be idempotent.
- **Poison messages.** A message that always fails is retried up to the queue's delivery limit, then dead-lettered. Set an alert on the dead-letter count, or failures pile up without anyone seeing them.

| Advantages | Disadvantages |
|---|---|
| You pay almost nothing when idle | Cold starts on plans that scale to zero |
| Scales with events by itself | Some plans limit how long code can run. Long work belongs in Durable Functions or containers. |
| Triggers and bindings remove repeated code | Many small functions can become messy if not organised |
| Durable Functions give you workflows that keep state | Debugging on your own machine and trigger behaviour take time to learn |
| Very good for connecting Azure services | Less control over the runtime than with containers |

**When to choose it.** Work that is **started by events**, **short for each piece**, and **bursty or mostly idle**. Also connecting code: "when X happens in Azure, do Y".

**SwiftBite fit:** **Notifications** (peaks: dinner rush, then quiet) and **menu image processing** (a burst when a restaurant uploads 80 photos, then nothing). Also the **restaurant acceptance timer** as a Durable Functions orchestration.

> **Boundary check:** Functions are best when each piece of work is short and independent. Containers fit better for long jobs that use a lot of CPU, steady high traffic, and services that need sidecars or a custom runtime. With steady load, paying per run can cost more than reserved instances.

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

**What it is.** A **serverless container platform**. You give it container images. It runs them with HTTPS ingress (entry), scaling (also to zero), revisions (versions), service discovery and optional **Dapr**. You never see a Kubernetes cluster.

Inside, it *is* built on Kubernetes, **KEDA** (scaling from events) and **Envoy** (the proxy), but Azure runs all of that for you.

**How it works inside.**

- You create a **Container Apps environment**: a secure boundary with its own virtual network, logging and DNS.
- Inside it, you create **container apps**. Each app runs one or more **replicas** (copies).
- Every change to an app's template creates a new **revision**, a fixed copy that you can send traffic to.
- Apps in one environment find each other by **name**.

But in a serviced flat, the building's manager (Azure) decides how the water pipes work. If you need to change the pipes, such as with a custom operator or a certain service mesh, you have outgrown the flat.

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
| **Consumption workload profile** | Serverless: pay per use, scale to zero | Most services, above all ones with peaks |
| **Dedicated workload profiles** | Reserved VM capacity of a size you choose, inside the environment | Known heavy load, more CPU or memory, separation, special hardware |
| **Container Apps jobs** | Containers that run until they finish: started by hand, by schedule or by events | Batch work, nightly payments to restaurants, database moves, queue workers that empty the queue and stop |
| **GPU workload profiles** | Serverless or dedicated GPUs (check availability and status per region) | AI inference near your services |

**Scaling model.** Each app has **scale rules** run by KEDA. They can use:

- HTTP requests at the same time, TCP connections, CPU and memory, or
- **event sources** such as Service Bus queue length, Event Hubs lag, Kafka topics and many more.

You set the **min** and **max replicas**. With `min = 0`, the app scales to zero when idle, and has a cold start when traffic comes back.

> **Aha!** KEDA scaling on **queue length** is very powerful for microservices. Your Delivery processor does not scale on CPU (a late signal). It scales on "**how much work is waiting**", which is exactly what you care about.

**A worked example: the dispatcher's scale rule** (from the deploy below, `messageCount=20`, max 40 replicas). KEDA tries to have about 20 waiting messages for each replica:

| Messages waiting | Replicas KEDA asks for |
|---|---|
| 0 | 0 (scale to zero) |
| 90 | 5 |
| 600 | 30 |
| 2,000 | 40 (capped by max replicas) |

At 2,000 the limit holds. So the backlog empties more slowly, and 100 replicas do not start and overload the database. The maximum protects the system, not only the budget.

**Dapr: building blocks for distributed apps.** Container Apps can run **Dapr** (Distributed Application Runtime) as a managed sidecar. Dapr gives your service a local HTTP or gRPC API for common jobs in distributed systems. So your code is not tied to one broker or database:

| Dapr building block | What it does | SwiftBite use |
|---|---|---|
| **Service invocation** | Calls another service by name, with retries and mTLS | Ordering calls Catalog to check prices |
| **Pub/sub** | Publish and subscribe, with the broker hidden behind a component | `OrderPlaced` is published to Service Bus with no SDK in your code |
| **State management** | Key and value storage with a store you can change | Basket data in Redis or Cosmos DB |
| **Bindings** | Start from, or send to, outside systems | Timed (cron) triggers, sending SMS |
| **Secrets** | Read secrets from Key Vault through one API | Partner API keys |
| **Configuration** | Read settings and watch for changes | Feature switches from App Configuration |
| **Actors** | Small virtual objects with their own state, handling one call at a time | One actor for each active rider |
| **Workflow** | Durable workflows (sagas) | An alternative to Durable Functions for the order saga |

> **Watch out!** Dapr is optional. It adds a sidecar to each replica and new ideas to learn. Use it when its building blocks remove real code or real ties to other systems, not just because it is offered.

**Networking.** You can place an environment in **your own VNet**. Each app chooses one of these:

- **external ingress** (can be reached from outside the environment),
- **internal ingress** (only reachable inside the environment), or
- **no ingress** (background workers only).

Apps call each other at `http://<app-name>` inside the environment.

**Deployment model.** Push a new image or a settings change, and a new revision is created. In **single-revision mode**, traffic moves to the new revision when it is healthy. In **multiple-revision mode**, you set **traffic weights** (shares) between revisions. This is very good for canary releases (Chapter 9).

**Observability.** Container logs go to Log Analytics. For traces, add the Azure Monitor OpenTelemetry Distro inside the app (Ch 4). There is also a managed OpenTelemetry agent option for the whole environment.

**Cost model.** On the Consumption profile you pay for **vCPU-seconds and GiB-seconds while replicas run**, plus requests. Scale to zero means idle services cost almost nothing. On Dedicated profiles you pay for each node (machine) of the profile you chose, like reserved capacity.

**Ops burden.** Low to medium. No cluster upgrades, no node patching, no ingress controller to run. You do need container skills: images, registries, health checks (probes) and resource sizes.

**Special cases:**

- **Workers in multiple-revision mode.** Traffic weights control only HTTP ingress. Every active revision with replicas still takes messages from the queue. So an "old" revision of a worker keeps processing. Turn it off yourself.
- **Scale-in in the middle of a message.** When KEDA removes a replica, the message it is working on may be cut off. Handle the shutdown signal, finish or abandon the message cleanly, and let the broker deliver it again ([Messaging · Cold starts, pre-warming and graceful scale-in](#messaging-dapr-keda/h-cold-starts-pre-warming-and-graceful-scale-in)).
- **Checking delay.** KEDA checks the queue every so often. So after a quiet time, the first replica can take a little while to appear. Keep `min-replicas` above zero for workers that must answer quickly.

| Advantages | Disadvantages |
|---|---|
| Containers without running Kubernetes | Not full Kubernetes: no custom operators, no direct access to the cluster API |
| Scale to zero and event-based scaling with KEDA | Cold starts after scaling to zero |
| Revisions and traffic splitting built in | Fewer low-level networking and scheduling knobs than AKS |
| Built-in service discovery and optional Dapr | Fewer low-level network and placement settings than AKS |
| Jobs for batch work in the same environment | Some advanced features arrive later than on AKS. Teams still need to learn containers. |

**When to choose it.** Services and workers in containers, when you want **Kubernetes-like power without Kubernetes-like work**. For most teams that build microservices on Azure today, it is the **usual place to start**.

> **Boundary check:** Container Apps hides Kubernetes. So you cannot use Kubernetes when you need it: no custom operators, no direct cluster API, fewer placement and network settings. Also, one environment is one shared boundary. A problem at environment level affects every app in it.

**SwiftBite fit:** the main business services (**Catalog, Ordering, Payments, Customer Accounts, Promotions, Delivery**), plus the **nightly payouts job**.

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

**What it is.** **Managed Kubernetes.** Azure runs the Kubernetes **control plane** (the brain: API server, scheduler, etcd). You run the **worker nodes** (the machines that do the work), as virtual machine scale sets in **node pools** (groups of machines), plus everything you put on them. You get the full Kubernetes API and its tools: Helm, operators, service meshes, custom controllers, GitOps.

**In plain English:** Azure runs the brain. You run everything else, and you keep it all up to date. You get full control, and also the full list of work that comes with it.

**The everyday example:** if you own the building, you choose the people and the layout. But when the water heater breaks at 3 a.m., you are the one who must fix it. And no building needs a big upgrade every few months. Kubernetes does.

**How it works inside.**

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
| **Free tier** | No charge for the control plane, no uptime promise backed by money. For dev and test. |
| **Standard tier** | An uptime SLA for the control plane, larger clusters. For production. |
| **Premium tier** | Adds long-term support (LTS) for Kubernetes versions |
| **AKS Automatic** | A more managed mode with fixed choices: Azure picks sensible settings for nodes, scaling, security and networking. Check its current status and limits before you choose it |
| **Node pools** | Groups of VMs with one size and OS: system pools, user pools, spot pools (cheap, can be taken back) for work that can stop, GPU pools, Windows pools |

**Scaling model.** There are two layers:
1. **Pods:** the Horizontal Pod Autoscaler (HPA) adds pods based on CPU, memory or your own measures. The **KEDA add-on** scales on events.
2. **Nodes:** the **cluster autoscaler** (or node auto-provisioning) adds VMs when there is no room to place pods.

New nodes take minutes to add, not seconds. So you keep some spare room. For example, a node that you ask for at 18:55 comes too late for the orders of 18:55.

**Networking.** The most flexible of the four:

- Azure CNI (with **Overlay** mode to save IP addresses),
- network policies, private clusters,
- **Application Gateway for Containers** or other ingress controllers, and
- an **Istio-based service mesh add-on** for mTLS, moving traffic and detailed rules.

**Deployment model.** Kubernetes manifests (setup files), Helm charts or Kustomize, often through **GitOps** (Flux or Argo CD watch a Git repository and apply changes). Rolling updates are built in. Canaries use Argo Rollouts, Flagger or the service mesh (Ch 9).

**Observability.** Container insights, Azure Monitor managed service for Prometheus, Azure Managed Grafana, plus your OpenTelemetry traces into Application Insights.

**Cost model.** You pay for the control plane (by tier) + **every node, every hour**, whether pods use it or not. Packing pods well, choosing the right sizes and using spot pools matter a lot.

**Ops burden.** **High.** You are responsible for:

- Kubernetes version upgrades (every few months),
- node image upgrades and add-on versions,
- capacity planning, network design and policies,
- RBAC (permissions) inside the cluster, and
- the skills to debug it all at 3 a.m.

AKS Automatic and auto-upgrade channels reduce this work, but do not remove it.

**A worked example: one upgrade round (illustrative).** A new Kubernetes minor version arrives.

1. The platform engineer reads the notes about removed features.
2. They find two manifests that use a removed API and fix them.
3. They upgrade the test cluster and run quick tests for a week.
4. Then they upgrade production, one node pool at a time, in a planned maintenance time.

"I'd enjoy that week," says Vivek.

"I believe you," says Ritu. "And who does it when you're on holiday?"

This happens every few months, forever. This is the H in the total cost formula below ([Kubernetes · Ch 2 · The upgrade cadence](#k8s-control-plane/h-the-upgrade-cadence)).

**Special cases:**

- **Upgrades that remove everything at once.** Node upgrades move (drain) pods off the node. Without a PodDisruptionBudget, all three `eta-predictor` replicas can be removed together. Set one so that at least two stay up ([Kubernetes · PodDisruptionBudgets](#k8s-pod-lifecycle/h-poddisruptionbudgets-how-many-may-leave-at-once)).
- **Running out of IP addresses.** Classic Azure CNI gives every pod an IP from the VNet, so a growing cluster can use up the subnet. Overlay mode, as in the deploy below, avoids this.

| Advantages | Disadvantages |
|---|---|
| Full Kubernetes API and tools | Hard to learn, with real work all the time |
| The most control over networking, placement and sidecars | You pay for nodes even when idle (the cluster never truly scales to zero) |
| Runs anything: GPUs, Windows containers, stateful sets, custom operators | Upgrades are your job and can break things |
| Skills and manifests that work on other clouds too | Easy to build a "platform" that nobody else understands |
| Best for many services with its own platform team | Too much for a dozen simple APIs |

**When to choose it.** You need something the simpler platforms do not offer. Examples: custom operators, certain mesh features, complex placement, GPUs at large scale, or Windows and Linux containers together. **Or** you run a very large number of services. **And** you have (or will pay for) a **platform team** to own it.

"So it isn't a no for ever," says Vivek.

"No," you say. "Bring me the feature that we can't get anywhere else."

"GPUs at a large scale," says Vivek at once. He's right: that would be a good reason.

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

> **Mini-challenge:** Vivek's `eta-predictor` readiness check calls the ETA database to prove that the service is "really" ready. One evening the database is slow for 30 seconds. What happens to the three pods, and to callers?

<details><summary>Answer</summary>

All three checks fail at the same time. So Kubernetes marks every pod as not ready and removes them from the Service. Callers get connection errors, not slow answers.

A 30-second database problem becomes a full outage. A readiness check should test only what the pod itself controls (started, warmed up, not overloaded). The health of other systems belongs in measures and alerts, not in the check.

</details>

### The supporting cast

**Azure Container Instances (ACI).** Runs **one container (or a small group) when you need it**, billed per second, with no system to manage many containers. Good for a one-time data fix, a quick test, or extra capacity for a short time.

For work that repeats, **Container Apps jobs** are usually the better home. They live next to your other services and share their network and logs.

**Virtual machines.** Still useful for software that cannot go in a container, needs control of the operating system, or comes from a supplier as a VM image. Not a home for new microservices.

**Azure Spring Apps.** It is being **retired** (closed down). Do not start new work there. Spring Boot apps today usually move to Container Apps, App Service or AKS.

**Aspire (before called ".NET Aspire").** It does not host your app, but it is good to know. It describes your services and what they depend on in C#, for **local development**. It gives you a dashboard with traces and logs, and can help publish to Azure (often to Container Apps).

Think of it as the "practice stage" for your distributed app.

> **Boundary check:** ACI has no autoscaling, revisions or built-in service discovery. A "temporary" ACI container that stays for good becomes something nobody manages. If it runs more than once, move it to a Container Apps job.

### The giant comparison table

| Dimension | App Service | Functions | Container Apps | AKS |
|---|---|---|---|---|
| **Abstraction** | Web app platform | Event-driven functions | Serverless containers | Managed Kubernetes |
| **Unit you deploy** | Code or a container | Functions (code or container on some plans) | Container images | Container images + manifests |
| **Main trigger** | HTTP | Events, HTTP, timers | HTTP, TCP, events, schedules | Anything |
| **Scaling** | Rules, schedules, automatic HTTP scaling | Event-driven, per plan | KEDA rules: HTTP, queues, streams, custom | HPA + KEDA for pods, cluster autoscaler for nodes |
| **Scale to zero** | No | Yes (Flex Consumption, Consumption) | Yes (Consumption profile) | Pods yes with KEDA; nodes keep running |
| **Max scale** | Limited by plan tier | Limited by plan; check docs | Limited by app and environment settings; check docs | Limited by cluster and subscription limits |
| **Cold starts** | No | Yes on scale-to-zero plans; reduced with always-ready | Yes if min replicas = 0 | No if pods are running |
| **Long-running work** | Fine (background services, WebJobs) | Limited by plan; use Durable Functions | Fine; jobs for work that runs until done | Fine |
| **Workloads that keep data (stateful)** | Not made for it | Durable Functions keeps workflow state | Better to keep data outside; Dapr state store | StatefulSets and persistent volumes are possible |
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

> **Boundary check:** this table shows one moment in time. Plans, limits and previews change every few months. So if one cell decides your design, "check the current docs" before you commit.

Two rows of that table, **idle cost** and **ops effort**, decide most of the real bill. Here they are as a map. Where each one sits is a judgement, not a measurement:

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

Read it from top to bottom. AKS needs **two** yes answers: a real technical need *and* the people to run it.

**Testing the Rider GPS stream processor with the tree:**

- No special Kubernetes need, so skip AKS.
- Short work? Each GPS signal is short, but the stream never stops at dinner time.
- It is already in a container.

So it goes to **Container Apps**, and scales on Event Hubs lag.

**Special cases:**

- **Old .NET Framework.** It needs Windows. App Service on Windows is usually the easiest home, even though the tree would send a service in a container somewhere else.
- **"We need Kubernetes" with no "because".** The RETHINK box is real. Ask which exact feature they need. For example, "we want to scale on the queue" is KEDA. Most requests turn out to be revisions, KEDA or service discovery, and Container Apps already has these.

### Total cost of ownership: the bill you don't see

When Vivek says "AKS is cheaper because nodes cost less than App Service plans", he compares only **one line** of the bill. The full picture is:

**Total cost of ownership = cloud bill + people time + incident cost + opportunity cost**

| Cost | App Service / Functions | Container Apps | AKS |
|---|---|---|---|
| **Cloud bill** | Medium. Idle plans waste money. | Low for services with peaks, medium for steady ones | Can be the lowest per unit of compute *if* packed well. Often higher in practice because of idle nodes. |
| **People time** | Small | Small to medium | Large: upgrades, security patches, add-ons, capacity, debugging |
| **Incident cost** | Few platform incidents | Few platform incidents | More moving parts means more ways to break |
| **Opportunity cost** (work you do not do) | Engineers build features | Engineers build features | Some engineers become a platform team, not a product team |

Here is a simple way to compare:
- Let **C** be the monthly cloud cost of an option.
- Let **H** be the engineer hours each month spent running it (upgrades, on-call, tuning).
- Let **R** be your full cost for one engineer hour.
- Then **monthly TCO (total cost of ownership) ≈ C + H × R**.

For SwiftBite, Ritu estimated that a production-quality AKS setup would need about **two engineers' worth of time, all the time**. This includes upgrades, security, on-call and tools. AKS might save a little on compute, but H × R would be far bigger than that saving.

**The formula with illustrative numbers.** Let R = 100 cost units for each engineer hour.

| Option | C (cloud) | H (hours a month) | C + H × R |
|---|---|---|---|
| Container Apps for all domain services | 3,000 | 10 | 4,000 |
| AKS, well packed | 2,500 | about 300 (two engineers' worth) | 32,500 |

AKS wins on the cloud line and loses the total by a factor of eight. The numbers are made up, but in real reviews the result looks like this.

**The everyday example:** running your own generator instead of buying electricity from the grid. The fuel can be cheaper per unit. But someone must buy it, service the engine and get up at night when it stops.

> **Aha!** The cheapest compute is the compute your team **does not have to think about**. Pay Azure to do the routine work. Use your engineers for the things that only SwiftBite can build.

> **Watch out!** This changes at large scale. With hundreds of services, a mature platform team and special needs, a well-run AKS platform can be cheaper and better. The message is not "never AKS". It is "**AKS when you can justify the people, not only the nodes**".

### SwiftBite's final placement

You give Meera one page on Friday. Here it is.

| Service | Home | Why |
|---|---|---|
| **Partner Portal** | App Service (one Premium plan, shared with the Admin site) | Steady daytime web traffic. Slots give easy blue-green. The team already knows it. |
| **Admin back office** | App Service (same plan) | Internal, little traffic. Shares the plan at no extra cost. |
| **Catalog** | Container Apps, Consumption profile, min 2 replicas | An API that mostly reads. Scales on HTTP. Never a cold start for customers. |
| **Ordering** | Container Apps, Consumption profile, min 3 replicas | The main API. Revisions for canary releases (Ch 9). |
| **Payments** | Container Apps, **Dedicated** workload profile | Steady performance, and separation for the most sensitive service |
| **Customer Accounts** | Container Apps, Consumption profile | Standard API |
| **Promotions** | Container Apps, Consumption profile, min 0 off-peak | Peaks around campaigns. A rare cold start is fine. |
| **Delivery API + dispatcher** | Container Apps; dispatcher scales on queue length | Event-based work with KEDA. The worker has no ingress. |
| **Rider GPS stream processor** | Container Apps, scales on Event Hubs lag | A very large stream but a simple consumer. KEDA handles it. |
| **Notifications** | Functions, Flex Consumption | Started by events, in bursts. Pay per use. An always-ready instance for dinner time. |
| **Menu image processing** | Functions, Flex Consumption (Event Grid blob events) | Bursts when restaurants upload photos, then idle |
| **Restaurant acceptance timer** | Durable Functions | Waits for a person, with a timeout |
| **Nightly payouts** | Container Apps job (scheduled) | Runs until done, and uses the environment's network |
| **Vivek's AKS cluster** | **Removed, with an ADR** | No current need justifies the people cost |

> **Why a Container Apps job for the payouts, and not Functions?** The payouts have a start and an end, and a stop in the middle is bad. When Azure updates its platform, a running function gets only 10 minutes to finish. A job runs until it's done, with any tool in its image. **I'd change when** the payouts can be cut into small steps, one for each restaurant. Then Durable Functions is a good home. [Duel in detail](#why-functions/h-functions-or-a-container-apps-job)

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

You also write the **architecture decision record (ADR)** (a short note of a decision and why) for AKS. A "no" with no reasons gets argued again every quarter:

> **ADR-014: Do not run SwiftBite services on AKS (for now)**
> **Context:** a proposal to move all services to AKS. Current needs: stateless APIs, queue workers, a stream consumer, scheduled jobs.
> **Decision:** host domain services on Container Apps, event glue on Functions, portals on App Service. Decommission the trial AKS cluster.
> **Revisit when** any of these become true. We need custom Kubernetes operators. We need mesh features Container Apps can't provide. We run GPU inference at a scale Container Apps GPU profiles can't serve. We pass roughly 100 services. Or we fund a platform team of at least three engineers.
> **Consequences:** fewer platform skills to maintain. Some advanced traffic control is limited to what Container Apps revisions offer.

Vivek reads it twice. "Fair," he says. "But I am putting the GPU condition in my calendar." Good. This is exactly how an ADR should work.

**Special cases:**

- **One environment, one area of damage.** All main services share one Container Apps environment. A problem at environment level (a network change, a quota limit) hits all of them. If Payments needs more separation later, give it its own environment.
- **Minimums that cost money.** Catalog's min 2 and Ordering's min 3 are always billed. This is on purpose: customers never wait for a cold start on the main path.

> **Mini-challenge:** Promotions runs with min 0 off-peak. Marketing plans a push message at 20:00 that sends a voucher to a million customers. What happens to Promotions at 20:00:05, and what do you change?

<details><summary>Answer</summary>

Promotions probably has zero or one replica, and a very large number of requests arrives within seconds. The first requests wait for cold starts, and scaling out is slower than the peak. Raise `min-replicas` before the campaign (a change at deploy time, or a timed rule such as a KEDA cron scaler; check the current docs).

Also ask marketing to send the message over a few minutes.

</details>

### Migration paths between platforms

You will move services between homes over the years. Make this cheap:

| From → To | How hard | What makes it easier |
|---|---|---|
| App Service (code) → App Service (container) | Easy | Add a Dockerfile; same plan and slots |
| App Service → Container Apps | Easy to medium | Put it in a container. Move app settings to environment variables and Key Vault references. Create the health checks again. |
| Functions → Container Apps | Medium | Move trigger logic into a worker with KEDA scale rules, or host Functions on Container Apps |
| Container Apps → AKS | Medium | Same images. Write Kubernetes manifests. Set up scaling (KEDA works on both), ingress and identity again. |
| AKS → Container Apps | Medium | Remove things that only work in a cluster (CRDs, mesh settings) |
| VM → anything | Hard | Put it in a container first. Remove the dependence on local disk and on one machine. |

Here are the same moves as a map, with how hard each step is:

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
1. **Use containers early**, even on App Service. The image lets you move anywhere.
2. **Take settings from the environment** (environment variables, App Configuration, Key Vault references). Never put them inside the image.
3. **Health endpoints, structured logs and OpenTelemetry** in every service, so that monitoring moves with the code.

**A worked example (illustrative): Notifications from Functions to Container Apps.** Say the team later wants it next to the other services.

- Option one: host the same Functions app on Container Apps, keeping triggers and bindings. This takes a week.
- Option two: rewrite it as a normal worker that reads `order-events`, with a KEDA rule on the waiting messages of the subscription. This takes a sprint, but removes the Functions model that the team would otherwise need to keep learning.

"One week," says Anita. "That's easy."

"And then every new colleague still has to learn Functions," says Vivek. "The sprint pays for that once."

Both are right. So ask first how long the service will stay in its new home.

> **Boundary check:** images can move; platform features cannot. Deployment slots, built-in sign-in, revisions, Dapr components and Durable Functions all need to be built again in the new home. For example, the Partner Portal's slots don't move with it to Container Apps. There, the team would use revisions. List the ones you use before you estimate a move.

### Long-running Durable Functions: history and task hubs

A Durable Functions orchestration is a workflow that saves every step in a history. Two things about that history decide whether it stays healthy.

**Loops that never end.** An orchestration keeps no memory while it waits. Each time it wakes, it replays its whole history from the start to rebuild its variables. SwiftBite might run one that checks a restaurant's tablet every minute, for ever. After weeks, the history is huge, each wake-up is slow and memory climbs.

The fix is `ContinueAsNew`. It ends the current run and starts a fresh one with an empty history. You pass in only the small state you need, such as the last status and a failure count. The code shows the shape, so check the current docs for your language model.

```csharp
var state = context.GetInput<TabletState>() ?? new TabletState();
state = await context.CallActivityAsync<TabletState>("CheckTablet", state);
await context.CreateTimer(context.CurrentUtcDateTime.AddMinutes(1), CancellationToken.None);
context.ContinueAsNew(state);
```

To see that it works, chart how long each wake-up takes. It should stay flat from week to week.

**A separate task hub.** A task hub is the set of queues and tables, found by name, that one Durable app uses for its work. Two apps with the same storage account and hub name share it. Staging can then take production's messages, or block production from handling them. Orchestrations may stall, or run on the wrong code, and it looks random.

So give every slot and environment its own hub name. Read the name from an app setting, and mark that setting as a slot setting. Then a swap moves your code but leaves the name where it is. After a swap, check that production and staging each write to their own tables.

## Production war stories

The first story is SwiftBite's own month 22. The hurry after it is still a line on Meera's bill.

> **Production war story: the cold start at the dinner rush.** In month 22, SwiftBite's Notifications function had zero instances overnight. At 18:55 on a Friday, 40,000 "your order is on its way" messages arrived in a minute. The first instances took seconds to start, and the backlog grew. Customers got "your food has arrived" before "your order is confirmed".
>
> **Lesson:** when traffic rises at known times, keep a few **always-ready** instances (Flex Consumption) or a **minimum replica count** (Container Apps), at least in busy hours. Scale to zero is a way to save cost, not a rule you must follow.

> **Production war story: the noisy neighbour on a shared plan.** Promotions and Catalog once shared an App Service plan. A promotion campaign started a coupon calculation that used a lot of CPU. Catalog's response times became three times longer in the busiest hour.
>
> **Lesson:** apps on one plan share the same machines. Put services with **different load patterns or importance** on different plans, or move them to a platform that scales each one on its own.

> **Production war story: the cluster upgrade that nobody owned.** (Illustrative, and very common.) A company's AKS cluster fell behind on Kubernetes versions because "upgrades are scary". When its version lost support, they had to jump several versions in a hurry. A removed API broke half their manifests on a Sunday.
>
> **Lesson:** if you run AKS, treat **upgrades like a product with an owner and a calendar**: auto-upgrade channels, planned maintenance times, and test clusters that upgrade first.

## Interview corner

Whatever they ask, begin with the service: what starts it, and how busy is it? Then name a product.

1. **"How would you choose between App Service, Functions, Container Apps and AKS for a new microservice?"** Start from what triggers the service, its traffic pattern, run time and special needs. Then look at the team's skills.
   The usual answer: Functions for short event work, Container Apps for services and workers in containers, App Service for steady web apps. Use AKS only with a real need and a platform team. See [Interview · Senior](#services-interview-senior).
2. **"What is a cold start, and how do you reduce it?"** The delay when a new instance starts from nothing. Reduce it with always-ready or warmed-up instances, minimum replicas, smaller images and faster startup code. See [Interview · Junior and mid-level](#services-interview-junior).
3. **"Why might AKS cost more than Container Apps even when its nodes are cheaper?"** Idle nodes are always billed. The people cost of upgrades, security and on-call is large. Total cost of ownership = cloud bill + people time.
4. **"What does KEDA add over CPU-based autoscaling?"** It scales on the real waiting work (queue length, stream lag), not on a late resource signal. It can also scale to zero.
5. **"When would you use Durable Functions instead of a message-driven saga?"** Use it when the workflow is natural to write as code with waits and timeouts. It should belong mostly to one team, and you want the state handled for you. See [Interview · Principal and architect](#services-interview-principal) for the trade-offs.

## Check your understanding

1. Which three questions most often decide a service's home?

<details><summary>Answer</summary>

What triggers it, its traffic pattern, and how long one piece of work takes. Special needs and team skills come next.

</details>

2. Notifications runs on a scale-to-zero plan with no always-ready instances. What happens at 18:55 on Friday?

<details><summary>Answer</summary>

The backlog grows while instances have cold starts, and messages arrive in the wrong order, as in month 22. Keep always-ready instances, at least for the dinner peak.

</details>

3. A worker runs in Container Apps multiple-revision mode. You move all traffic to revision v42. Does v41 stop processing queue messages?

<details><summary>Answer</summary>

No. Traffic weights control HTTP ingress only. v41 keeps taking messages until you turn it off.

</details>

4. AKS nodes cost less than App Service plans of the same size. Why might AKS still cost more?

<details><summary>Answer</summary>

Idle nodes are always billed, and people time (upgrades, security, on-call) is large. TCO is C + H × R, not only C.

</details>

5. You must host an old .NET Framework web app this month. Which home?

<details><summary>Answer</summary>

App Service on Windows. It runs .NET Framework without a container, with slots and little operations work.

</details>

6. Why write an ADR for a "no"?

<details><summary>Answer</summary>

So that the decision is not argued again every quarter. Also, everyone knows what would change it (like a large GPU need or a paid platform team).

</details>

## Key takeaways

- **Compute is a range of "how much do you manage".** Hotel room (App Service), taxi (Functions), serviced flat (Container Apps), owning the building (AKS).
- Choose a home from the service's **trigger, traffic pattern, run time and special needs**, then the **team's skills**.
- On Azure, **Container Apps** is the sensible usual choice for microservices in containers. Use **Functions** for connecting events and for bursts, **App Service** for steady web apps, and **AKS** when you can justify both the need *and* the people.
- **Scale on the real signal** (queue length, stream lag) with KEDA, and keep minimum instances for known peaks.
- **Total cost of ownership** includes people. Count H × R, not only C.
- Keep services **easy to move**: use containers early, take settings from the environment, and add monitoring to everything.
- Write an **ADR** for big platform decisions, including the conditions that would change your mind.

## Next steps

- [Chapter 9 · Zero-downtime deployments](#services-deployments)
- [Chapter 11 · Scale, reliability and cost](#services-scale)
- [Chapter 7 · Gateways, APIs and service discovery](#services-gateways)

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
- Microsoft Learn: Task hubs — https://learn.microsoft.com/azure/durable-task/common/durable-task-hubs
