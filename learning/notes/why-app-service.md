---
title: Ch 1 · App Service, and why not a VM, Functions or Kubernetes
track: Why This Service?
date: 2026-12-25
summary: When Azure App Service is the right home for a web app or API, when it isn't, and the numbers that decide between it and a VM, Functions, Container Apps, AKS and WebJobs.
---

"I'd put the API on App Service." Many candidates say this sentence. The next question is harder: "Why not on Kubernetes? Why not on Functions?" After this page, you can answer with facts and numbers, and you can say when you'd change your mind.

## Learning objectives

After reading this page, you'll be able to:

- Choose between App Service and its five nearest rivals, with a reason for each
- Calculate how many instances you need for a sale, also when a zone fails
- Explain what a slot swap does, step by step
- Tell VNet integration and private endpoint apart in one sentence
- Design for 99.99% and say what this number covers
- Find the cause of a 500 error, a slow answer or a CPU of 95%

## In short

**Choose App Service** when you have a web app or an HTTP API that runs all day, and you don't want to look after servers.

**Don't choose it** when the work starts from messages, when you need the Kubernetes API, or when many small containers must each scale alone.

App Service is Microsoft's ready home for web apps. You bring code or a container. Azure brings the machines, patches, load balancer, certificates and release slots. You pay for the **plan**, which is a group of machines, per hour, also when nobody visits. So the service is a good deal for steady traffic and a poor deal for work that comes twice a day.

## The story

Monday at Mango Basket, the online grocery shop. Rohan has an interview in three weeks, and Kavita plays the interviewer.

"Where does our product API run?" asks Kavita.

"On App Service," says Rohan. "It's easy, and Azure manages it."

"Kubernetes on Azure is managed too. Why not that?"

"Because ... it's bigger?"

"Bigger isn't a reason. How many requests come on a Sunday evening?"

"1,200 a second."

"And in the festival sale?"

"6,000 a second, for 20 minutes."

Kavita writes the two numbers on the board. "One instance of our API handles 400 requests a second in the load test. The Standard tier stops at 10 instances. Is that enough?"

Rohan calculates. "10 times 400 is 4,000. No. It isn't enough."

"So your answer was App Service, and your sale has just failed."

"Then we need Kubernetes after all?"

"Maybe. Or maybe only another tier. That's the point: you didn't know which one, because you had no number." Kavita puts the pen down. "Next try. One API, 14 developers, two platform engineers, no night shift, 6,000 requests a second. Why App Service, and why not the other four?"

(The numbers are numbers of the story.)

## What it is

App Service is a **platform service** (PaaS): Azure runs the machine and the operating system, and you bring only the app. It hosts websites, REST APIs and backends for mobile apps, written in .NET, Java, Node.js, Python or PHP. It also runs your own container.

Think of a **serviced office**. The building has power, cleaning and a reception. You bring your team and start to work. A VM is an empty house: you may move every wall, but you also repair the roof.

The comparison stops fitting at one point. In an office, each company has its own rooms. In an App Service plan, all your apps share the same desks. If one app takes all the memory, the others suffer.

This picture shows what you pay for (the plan) and what lives in it:

```mermaid
flowchart TB
  U["Customers"] --> F["Front Door with WAF"]
  F --> L["Load balancer of App Service"]
  L --> P["App Service plan<br/>3 instances, you pay for these"]
  P --> A["App: product API<br/>slot production"]
  P --> S["Same app<br/>slot staging"]
  P --> W["WebJob<br/>small background work"]
  A --> R["Redis"]
  A --> Q["Azure SQL"]
  A --> B["Service Bus"]
```

- By default, **every app in the plan runs on every instance**. Slots and WebJobs use the same machines.
- The load balancer is built in. It works with HTTP, so it's a layer 7 load balancer: it understands requests, not only connections.

The parts you may be asked about are web apps, API apps, mobile backends and WebJobs. Today, web apps and API apps run on the same platform with the same features.

## Words you need

These words come up in almost every interview about App Service.

| Word | Simple meaning |
|---|---|
| App Service plan | The group of machines that your apps run on. You pay for it |
| Instance | One machine in the plan |
| Scale up | Take bigger machines |
| Scale out | Take more machines |
| Slot | A second live copy of the app with its own address, for testing a release |
| Swap | Production and staging change places |
| Always On | A setting that keeps the app loaded when nobody visits |
| ARR affinity | A cookie that sends a user to the same instance each time. Also called session affinity |
| VNet integration | Your app can call **into** your private network |
| Private endpoint | Your private network can call **into** your app |
| Zone | A separate group of data centres in one region |
| SNAT port | A number that Azure uses for one outgoing connection. There aren't many |
| WebJob | A background program that runs inside your App Service |
| Managed identity | An account for your app in Microsoft Entra ID, without a password |

## The parts and settings

As of December 2026, these are the limits that decide the tier. Limits change, so check them before you promise something.

| | Basic | Standard | Premium v2 to v4 | Isolated v2 |
|---|---|---|---|---|
| Most instances | 3 | 10 | 30 | 100 |
| Autoscale | no | yes | yes | yes |
| Automatic scaling (by HTTP traffic) | no | no | yes | no |
| Slots for each app | 0 | 5 | 20 | 20 |
| Zone redundancy | no | no | yes | yes |
| Use it for | small internal tools | small production apps | normal production | own private environment |

There are also Free and Shared tiers. They're for learning: no scale out, no Always On, no promise of uptime.

These are the settings that matter, with the choice for Mango Basket:

| Setting | What it does | For Mango Basket |
|---|---|---|
| Operating system | Windows or Linux, fixed for the plan | Linux, because the API is modern .NET |
| Tier and size | Features, CPU and memory | Premium v4, a small size, more of them |
| Number of instances | How many run at least | 3 on a normal day |
| Zone redundancy | Spreads instances over zones, needs at least 2 | On, because it has no extra price of its own |
| Autoscale | Adds instances by rules or by a timetable | CPU rule, plus a timetable for the sale |
| Always On | Without it, the app is unloaded after 20 minutes without requests | On |
| ARR affinity | Ties a user to one instance. It's on by default | Off, because the API keeps no state |
| Health check | Calls a path every minute | `/health`, removed after 5 failures |
| Slots | Release without a break | One slot, `staging` |
| Managed identity | Login to SQL and Key Vault without a password | On |
| Outbound network | VNet integration | A subnet of size /26 |
| Inbound network | Public, limited, or private endpoint | Private endpoint behind Front Door |

The commands for the plan, the app and the slot are short:

```bash
az appservice plan create -g rg-shop -n plan-shop --is-linux \
  --sku P1V4 --number-of-workers 3 --zone-redundant
az webapp create -g rg-shop -p plan-shop -n mango-products --runtime "DOTNETCORE:10.0"
az webapp config set -g rg-shop -n mango-products --always-on true
az webapp update -g rg-shop -n mango-products --client-affinity-enabled false
az webapp deployment slot create -g rg-shop -n mango-products --slot staging
```

## The screens you should know

In the portal, look at the plan, the scale-out page, the slots page and the networking page of one app.

<!-- shots:start -->

**App Service.** Form that creates an App Service plan, with tier and zone redundancy.

<img src="shots/app-service-create-plan.webp" width="1069" height="1332" loading="lazy" alt="App Service: Form that creates an App Service plan, with tier and zone redundancy.">

- **Operating System**: Linux or Windows, chosen once for the whole plan.
- **Pricing plan**: sets CPU, memory, price and which features work.
- **Zone redundancy**: copies instances across zones, needs at least two instances.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/app-service/media/configure-zone-redundancy/app-service-create-zr-plan.png">source</a>, 2025, made smaller. The portal changes over time.</p>

**App Service.** List of App Service plan sizes with CPU, memory and instance limits.

<img src="shots/app-service-plan-sizes.webp" width="1138" height="763" loading="lazy" alt="App Service: List of App Service plan sizes with CPU, memory and instance limits.">

- **Premium v3 P1mv3**: memory heavy size, 2 vCPU with 16 GB.
- **Scale (instances)**: highest instance count each size allows.
- **Legacy**: Standard sizes are old, pick Premium v3 for new apps.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/app-service/media/manage-scale-up/explore-pricing-plans.png">source</a>, 2025, made smaller. The portal changes over time.</p>

**App Service.** Scale out page with automatic scaling and its limits.

<img src="shots/app-service-autoscale.webp" width="1400" height="1056" loading="lazy" alt="App Service: Scale out page with automatic scaling and its limits.">

- **Automatic**: platform adds instances when HTTP traffic grows.
- **Always ready instances**: kept warm, so first requests are not slow.
- **Maximum scale limit**: caps cost and protects the database behind.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/app-service/media/manage-automatic-scaling/azure-portal-always-ready-instances.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**App Service.** Deployment slots page sending part of the traffic to staging.

<img src="shots/app-service-slot-traffic.webp" width="1049" height="411" loading="lazy" alt="App Service: Deployment slots page sending part of the traffic to staging.">

- **Traffic %**: share of users who go to each slot, for canary.
- **PRODUCTION**: the live slot that users reach by default.
- **Swap**: exchanges staging and production without stopping the app.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/app-service/media/web-sites-staged-publishing/route-traffic-to-slot.png">source</a>, 2025, made smaller. The portal changes over time.</p>

**App Service.** Swap panel that moves the staging slot into production.

<img src="shots/app-service-slot-swap.webp" width="586" height="742" loading="lazy" alt="App Service: Swap panel that moves the staging slot into production.">

- **Source**: the slot with the new version.
- **Target**: the production slot that receives the new version.
- **Old Value**: shows settings that change, check before you swap.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/app-service/media/web-sites-staged-publishing/swap-configure-source-target-slots.png">source</a>, 2025, made smaller. The portal changes over time.</p>

**App Service.** Networking page of a web app with inbound and outbound settings.

<img src="shots/app-service-networking.webp" width="1258" height="881" loading="lazy" alt="App Service: Networking page of a web app with inbound and outbound settings.">

- **Public network access**: Disabled means the internet cannot call the app.
- **Private endpoints**: private IP for inbound calls from your network.
- **Virtual network integration**: lets outbound calls reach private resources.
- **Hybrid connections**: reaches one on-premises host without a VPN.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/app-service/media/configure-vnet-integration-enable/integration-not-configured.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**App Service.** Health check settings of a web app.

<img src="shots/app-service-health-check.webp" width="1057" height="694" loading="lazy" alt="App Service: Health check settings of a web app.">

- **Path**: URL the platform calls to see if an instance works.
- **Load balancing threshold**: minutes before a failing instance is removed.
- **Health check**: unhealthy instances stop getting traffic and are replaced.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/app-service/media/app-service-monitor-instances-health-check/azure-portal-navigation-health-check.png">source</a>, 2025, made smaller. The portal changes over time.</p>

<!-- shots:end -->

## How many instances? Calculate it

Interviewers like this calculation, because it shows that you think before you choose. Take the festival sale: 6,000 requests a second, and 400 for each instance in the load test.

1. **Without any reserve:** 6,000 ÷ 400 = 15 instances.
2. **With reserve:** instances shouldn't work at 100%. At 70%, you need 6,000 ÷ 280 = 21.4, so 22.
3. **One zone fails:** with three zones, you lose a third. From 22 instances, about 14 or 15 stay. 14 × 400 = 5,600. That's too little.
4. **So take 24:** 16 stay, and 16 × 400 = 6,400. They work at 94%, and the sale goes on.

The Standard tier ends at 10 instances. Premium ends at 30. Now you have a **reason** for Premium, not a feeling.

On a Sunday evening, 1,200 ÷ 280 = 4.3, so 5 instances. With zones, take 6.

> **Mini-challenge:** next year's sale brings 12,000 requests a second. Can one Premium plan still do it?

<details><summary>Answer</summary>

12,000 ÷ 400 = 30 instances at 100% load. That's exactly the limit, without any reserve, so no. You have three ways. Make the instance bigger, and test again. Answer more from the cache at Front Door, so that fewer requests arrive. Or run two plans behind Front Door. First ask how many of the 12,000 requests are product pages that a cache can answer.

</details>

### Three ways to scale out

This table helps you to choose the way. Only one of them should be active on a plan.

| | Manual | Autoscale | Automatic scaling |
|---|---|---|---|
| Who decides | You | Your rules: CPU, memory, queue length, timetable | Azure, from HTTP traffic |
| Tier | Basic and up | Standard and up | Premium v2 to v4 |
| Warm instances in reserve | no | no | yes, 1 by default |
| Limit for each app | no | no | yes |
| Good for | tests | a sale with a known time | sudden traffic, no wish to write rules |

For a sale at 8 pm, don't wait for a CPU rule. A rule reacts after the load is there, and a new instance must still start. Raise the minimum with a timetable at 7.30 pm.

## What happens in a slot swap

A slot is a live app with its own address. A swap doesn't copy files. **It changes the routing after the new version is warm.** Follow the order from top to bottom:

```mermaid
sequenceDiagram
  participant P as Pipeline
  participant S as Slot staging
  participant R as Routing
  participant T as Slot production
  P->>S: Deploy version 2 and test it
  P->>S: Start swap, use production settings
  S->>S: Restart and warm up each instance
  Note over T: Version 1 still serves all users
  S-->>R: All instances answer
  R->>T: Change the routing, version 2 is live
  Note over S: Version 1 now waits in staging
  P->>R: If errors rise, swap again
```

- If an instance of the staging slot can't restart, Azure stops the swap. Production isn't touched.
- App settings move with the app, unless you mark them as **slot settings**. Mark the test database as a slot setting, or production will use it.
- Scale settings, custom domains, managed identities and VNet integration don't move.
- You can send a part of the users to a slot first, for example 10%. This is a canary release.

The swap can't undo a database change. If version 2 deleted a column, version 1 won't run again. The safe way is in [schema changes without downtime](#db-schema-migrations).

## Network: into the app, out of the app

This is a favourite trap: "We have VNet integration. So our app is private, right?" **No.** VNet integration is only for calls that leave the app.

The two arrows go in opposite directions:

```mermaid
flowchart LR
  E["Office or other app<br/>in the private network"] -->|"private endpoint, IN"| A["App Service"]
  A -->|"VNet integration, OUT"| N["Your private network"]
  N --> D["Azure SQL<br/>private endpoint"]
  I["Internet"] -.->|"switched off"| A
```

- **Private endpoint:** the app gets an address inside your network. Then switch off public access, because this doesn't happen by itself.
- **VNet integration:** each instance takes one address from a subnet. You can't change the size of this subnet later. Microsoft recommends twice your largest number of instances, and a /26 is enough for one normal plan.
- **Access restrictions:** a list of allowed addresses on the public door, up to 512 rules. It limits who may come in, but the door stays public.

Each slot needs its own private endpoint. Many teams forget the staging slot, and it stays open to the internet. For the DNS part, read [private endpoints and DNS](#az-private-endpoints-dns).

## Close the deployment site too, not only the app

Every App Service app has a second website beside the main one. It's the **SCM site**, also called **Kudu**. It's the tool for deployments, logs and a command line on the server. Whoever gets in there can change the code and run commands.

It goes wrong because the two sites have separate doors. Each has its own access restriction rules, and its own action for callers that match no rule. So a team can protect the booking page well and leave Kudu open to the internet. A private endpoint adds a private way in. It doesn't close the public way if public network access is still enabled.

The second weakness is **basic authentication** for publishing: a user name and password for deployments. They sit in the **publish profile**, a small file that people download and keep. If that file leaks, a stranger can deploy their own code.

Do these four things:

1. Disable public network access, if nobody needs it. If somebody does, allow only known addresses.
2. Set rules for the SCM site too, or tell it to use the rules of the main site. Deny what matches no rule.
3. Switch basic authentication off, for SCM and for FTP.
4. Deploy from the pipeline with its own Entra ID identity.

Then test it from outside your network. Both addresses should refuse you. Also try the old publish profile: it must fail. A policy that checks these settings on every app stops the next open door.

## Many small apps on a few shared plans

You pay for the machines of an App Service plan, not for each app in it. So many quiet apps with one plan each can mean many machines that mostly wait.

Before you change the platform, try a simpler step. Put several quiet apps into one or two shared plans.

1. **Measure each app.** Look at CPU and memory over a busy week, not one quiet day.
2. **Group apps that fit together.** Choose the same region and similar needs. Avoid two apps with busy peaks at the same hour.
3. **Keep test and critical apps apart.** An app that must not fail keeps its own plan.
4. **Move a few, then watch.** Check response times before you move more.

For illustration, twelve internal apps each have two instances: 24 machines. If they fit in one plan with three instances, you pay for three. The plan may need a larger size, so compare the total price.

The risk is noisy neighbours. All apps in a plan share CPU and memory, so one memory leak can hurt the others. Scaling also works for the plan as a whole, unless you turn on per-app scaling.

Kubernetes can pack apps tightly too. But a cluster needs nodes, upgrades and people who know it. For a dozen small web apps, that running cost can be bigger than the saving. Choose it when you need what it offers, not only to reduce a bill.

## Why this one, and not that one

First, all rivals in one table. These are facts from the Microsoft documentation, as of December 2026.

| | App Service | VM or scale set | Functions, Flex Consumption | Container Apps | AKS |
|---|---|---|---|---|---|
| You bring | Code or a container | Everything above the hardware | Small functions | Containers | Containers and cluster settings |
| Who patches the OS | Azure | You | Azure | Azure | Azure in AKS Automatic. In Standard, you plan the updates |
| Most copies | 30 in Premium | 1,000 VMs in a set | 1,000 per function group | 1,000 per revision | 5,000 nodes in a cluster |
| Scale to zero | No | Not by itself | Yes | Yes | Pods with KEDA, but system nodes stay |
| Scales from a queue by itself | Only with your own rules | Only with your own rules | Yes | Yes | With KEDA |
| Longest HTTP answer | 230 s Windows, 240 s Linux | You decide | 230 s | 240 s | Depends on your ingress |
| Release help | Slots | You build it | Rolling update (preview), no slots | Revisions with traffic in % | Rolling update, more with tools |
| You pay for | Instances per hour | VMs per hour and disks | Runs, and memory while running | CPU and memory per second | Nodes, and the cluster tier |

### App Service or a virtual machine?

**For the product API: App Service.** Nobody at Mango Basket wants to patch an operating system at night, and there is no night shift.

What decides:

- With a VM, you own the updates of the OS, the web server, the certificates and the scaling. With App Service, Azure does this.
- A VM lets you install anything: a driver, a Windows service, a special port. Normal App Service doesn't.
- App Service gives you slots, a load balancer and a health check on the first day. On VMs, you build them.

You pay for machines per hour in both cases. The VM can look cheaper on the bill. But the work of two platform engineers isn't on that bill. The risk of a VM is a forgotten patch. The risk of App Service is a limit that you can't move.

**I'd change my mind when** the software needs control of the OS, for example a product with its own installer and a licence tied to the machine. One case has changed: **Managed Instance on App Service** can run old Windows web apps that need COM parts, the registry or an MSI installer. It's generally available in some regions, for Windows only. So an old .NET Framework app no longer means "VM" at once.

### App Service or Azure Functions?

**For the product API: App Service. For the invoice PDFs: Functions.** The API answers people all day. The PDF work starts when an order is paid.

What decides:

- The API gets 300 requests a second, also on a quiet day. It never sleeps, so scale to zero saves nothing.
- Functions start from an event: a message, a file, a timer. The trigger code is there already. In App Service, you'd write the loop that reads the queue.
- After a pause, a function can have a **cold start**, the wait while a new copy starts. App Service with Always On has none on a running instance.

With App Service, you pay for the hours. With Functions, you pay for runs and for memory while they run. A good question is: *how many hours of the day does this code really work?* The full story is in [Azure Functions](#why-functions).

**I'd change my mind when** the API has long quiet times, for example a partner API with 200 calls a day. Then an HTTP function costs less and needs no plan.

### App Service or Container Apps?

**For one or two web apps: App Service. For eleven small services with their own speed: Container Apps.** This is the closest pair in the list.

What decides:

- **Scaling unit.** In App Service, all apps in a plan share the machines and normally scale together. In Container Apps, each app scales alone, from 0 up to 1,000 copies.
- **Signal.** Container Apps can scale from the length of a Service Bus queue, without your own code. App Service needs autoscale rules for this.
- **Release.** App Service swaps slots. Container Apps keeps old versions as revisions and splits the traffic between them.
- **Packing.** App Service takes plain code. Container Apps wants a container. That's one more thing to build, scan and update.

With Container Apps, you pay for the seconds of CPU and memory. With App Service, you pay for whole machines. More in [Container Apps](#why-container-apps).

**I'd change my mind when** we have more than about five services that scale differently, or when workers must stop completely at night. The number five is my rule from practice, not a limit.

### App Service or Kubernetes (AKS)?

**For Mango Basket's API: App Service.** Kubernetes solves problems that this team doesn't have yet.

What decides:

- **People.** An AKS cluster needs somebody for upgrades, node pools, network and add-ons. AKS Automatic takes over the nodes and upgrades, but somebody must still know Kubernetes. There are two platform engineers for everything.
- **Need.** Nobody at Mango Basket uses the Kubernetes API, operators or a service mesh.
- **Size.** 24 instances fit in a plan with a limit of 30.

With AKS, you pay for the nodes and the tier of the cluster, plus the time of people who know it. Be fair in the interview: AKS gives more control, runs the same on other clouds, and packs many services tightly on few nodes. See [Kubernetes](#why-kubernetes) and [when AKS beats Container Apps](#k8s-aks-vs-aca).

**I'd change my mind when** we need something that only Kubernetes offers, and a team exists that can run it. An example is a product that a vendor delivers as an operator.

### A WebJob or a separate worker?

**For the nightly clean-up of old baskets: a WebJob. For 180,000 invoice PDFs a day: not a WebJob.**

A WebJob is a program that runs inside the App Service, next to your app. It can run all the time, on a timetable, or on demand. It needs Always On for the first two.

What decides:

- A WebJob has **no extra price**. It uses the machines that you have already.
- That's also the problem. It shares CPU and memory with the website. A heavy job makes the shop slow.
- It scales only with the plan. It can't get 20 copies while the website keeps 3.

**I'd change my mind when** the job takes more than a small part of the CPU, or when it needs its own scaling. Then it moves to Functions or to a Container Apps job.

> **Mini-challenge:** a colleague wants to send the customer messages from a WebJob: 180,000 messages a day, most of them between 6 and 9 pm. What do you say?

<details><summary>Answer</summary>

"Not in the same plan." The busy hours of the messages are the busy hours of the shop. Both would fight for the same CPU. A function with a Service Bus trigger gets its own copies and scales with the queue. If the team wants a WebJob anyway, give it an own plan. But then the free part is gone.

</details>

## The same job on AWS

AWS has no exact twin. This table shows the nearest services.

| AWS service | Same | Different |
|---|---|---|
| Elastic Beanstalk | You bring code, AWS creates machines, load balancer and scaling | The EC2 machines are in your account, and you can see and change them |
| ECS Express Mode | One command from an image to an HTTPS address with scaling | Containers only. It builds normal ECS, Fargate and load balancer parts |
| App Runner | The simplest web home that AWS had | Closed to new customers since 30 April 2026 |
| Blue/green with Beanstalk | A new version waits next to the old one | You swap the DNS name of two environments, so old DNS entries live on for a while |

Two things surprise people. First, App Runner was the usual answer to "App Service on AWS", and it's the wrong answer for a new project now. AWS points to **ECS Express Mode** instead.

Second, the waiting time. The AWS Application Load Balancer stops an idle connection after 60 seconds by default, but you can change it. In App Service, the 230 or 240 seconds are fixed.

## When it breaks

**What if one instance crashes?**
- *First look:* the health check page, tab Instances.
- *First action:* usually none. After 10 failed checks, one each minute, the instance gets no more traffic. After an hour of failures, Azure replaces it.
- *Lasting repair:* always run at least two instances. Set the limit lower than 10 failures if 10 minutes is too long for you.

**What if the app returns HTTP 500?**
- *First look:* Application Insights, Failures. Is it one path or all? One instance or all? Since when?
- *First action:* if it started with the last release, swap back. Look for the reason afterwards.
- *Lasting repair:* fix the cause. Often it's a missing setting, a Key Vault access or a database that didn't answer. Then add a smoke test on the slot.

This query shows which exception causes the errors:

```kusto
AppExceptions
| where TimeGenerated > ago(30m)
| summarize errors = count(), instances = dcount(AppRoleInstance) by ProblemId, OperationName
| top 10 by errors
```

**What if the CPU jumps to 95%?**
- *First look:* did the traffic rise too? If yes, it's load. If no, it's code or a noisy neighbour in the plan.
- *First action:* scale out for time, and swap back if there was a release. On Windows, take a memory dump **before** you restart, or the proof is gone.
- *Lasting repair:* read the dump or a profile. Typical causes are an endless loop, a huge JSON answer, or a new query that loads whole tables.

**What if the app is healthy, but users wait?**
- *First look:* the transaction view in Application Insights. It shows the time of each step: SQL, Redis, other APIs.
- *First action:* don't scale out at once. If SQL needs 2 seconds, more instances only ask SQL more questions.
- *Lasting repair:* fix the slowest step: an index, a cache, a timeout for the partner API.

**What if calls to other services fail only under load?**
- *First look:* "Diagnose and solve problems", then SNAT Port Exhaustion.
- *First action:* check that the code uses one shared `HttpClient`. Each instance has 128 ports set aside, and new connections use them up.
- *Lasting repair:* private endpoints for Azure services, and a NAT gateway for the rest. It offers about 64,000 ports.

**What if ten times more traffic comes without a warning?**
- *First look:* where does it come from? Customers, a crawler or an attack?
- *First action:* scale out by hand, cache product pages at Front Door, and limit the rate for each client.
- *Lasting repair:* automatic scaling with a maximum. Put slow work into a queue. Check the database first, because it's usually the next thing to break.

**What if the new version doesn't start after the release?**
- *First look:* the deployment log, then the log stream. Is it the right slot? Is the runtime version right?
- *First action:* don't swap. If you deployed straight to production, deploy the last good package again.
- *Lasting repair:* always go through the slot, with a warm-up path that returns 200 only when the app is ready.

## Questions they really ask

### Plan and scaling

**What is an App Service plan, and can apps share one?**
<details><summary>Answer</summary>

The plan is the group of machines. The app is your code. Yes, many apps can share a plan, and then they share CPU and memory. It saves money for small, quiet apps. A critical app gets its own plan, so that no neighbour can take its memory.

</details>

**What are the main components of App Service on Azure?**
<details><summary>Answer</summary>

The App Service plan is the group of machines that you pay for, and the web app is your code that runs on it. Around the app are deployment slots, app settings, scaling, network rules and logs.

A slot is a second live copy for testing a release. App settings hold values such as an address, without a new build. A managed identity signs the app in to a database without a password. A WebJob can run small background work next to the app.

The plan is the part to remember. It decides the price, the size and which features work. All apps and slots in one plan share its CPU and memory, so a busy app can slow down its neighbours.

*Also asked as: "What does Azure App Service consist of?"*

</details>

**Scale up or scale out?**
<details><summary>Answer</summary>

Scale up means bigger machines, scale out means more of them. For web traffic, I scale out: it helps with load and with failures. I scale up when one request needs more memory than an instance has. Scaling up can restart the app, so I don't do it in the evening rush.

</details>

**Can Azure App Service scale automatically?**
<details><summary>Answer</summary>

Yes, in two ways. Autoscale follows my rules, such as CPU over 70% or a timetable, and automatic scaling follows the web traffic without any rules.

Autoscale starts with the Standard tier. I use it for a sale with a known time, because I can raise the minimum before the customers come. Automatic scaling needs Premium v2, v3 or v4. It keeps some instances ready and adds more when requests grow. I choose one of the two for a plan.

The limits: both need time to add an instance, so the minimum must carry the first minutes. Neither goes down to zero. And I always set a maximum, because more instances open more connections to the same database.

*Also asked as: "Can Azure App Service automatically scale?"*

</details>

**How does App Service handle load balancing, and what do layer 4 and layer 7 mean?**
<details><summary>Answer</summary>

App Service has a built-in load balancer that shares the HTTP requests between the instances of your app. It works on layer 7, so it reads the request; a layer 4 load balancer sees only addresses, ports and connections.

I don't set anything up for this. If I scale from two to five instances, the new ones get traffic too. With a health check, a sick instance gets no more requests.

Layer 7 can choose by path or host name and end HTTPS, for example Application Gateway. Layer 4 is fast and also carries other TCP or UDP traffic, for example Azure Load Balancer. For several regions, I put Front Door in front.

*Also asked as: "What is the difference between a layer 4 and a layer 7 load balancer for App Service?" · "How does Azure App Service balance the load?"*

</details>

**What is the difference between autoscale and Front Door?**
<details><summary>Answer</summary>

Autoscale changes the **number of machines** in one region. Front Door decides **where a request goes**, for example to the nearest healthy region, and it can cache. Front Door doesn't make your app stronger. Autoscale doesn't help when the region is down. A big shop uses both.

</details>

**Does App Service cost anything when nobody uses it?**
<details><summary>Answer</summary>

Yes. You pay for each instance in the plan, also at night. Stopping the app doesn't stop the bill, because the plan is still there. If long quiet times are normal for your app, compare it with Functions or Container Apps.

</details>

**What is Always On in Azure App Service?**
<details><summary>Answer</summary>

Always On is a setting that keeps your app loaded, even when nobody visits it. Without it, App Service unloads the app after 20 minutes without requests, and the next visitor waits while it starts again.

It works in a simple way: the platform calls the start page of the app every five minutes. It's off by default, so I switch it on for every production app. WebJobs that run all the time or by a timetable need it too.

The limit: it isn't there in the Free and Shared tiers. It also doesn't make a new instance start faster after scaling or a release. For that, I use a slot that is warmed up before the swap.

*Also asked as: "What does Always On do in App Service?"*

</details>

**How do you lower the cost?**
<details><summary>Answer</summary>

I measure first. Then I go through a list: smaller instances if CPU is low, fewer at night with a timetable, small apps together on one plan, and no Premium for tests. For the instances that always run, I look at a reservation or savings plan. I don't remove the second instance, because that saves money at the wrong place.

</details>

### State, sessions and background work

**Why should the app be stateless?**
<details><summary>Answer</summary>

Because the next request can land on another instance, and any instance can disappear. If the basket is in the memory of instance 2, it's gone with instance 2. So the basket goes to Redis or a database, and files go to Blob Storage. Then every instance can answer every request.

</details>

**What is ARR affinity, and would you use it?**
<details><summary>Answer</summary>

It's a cookie that brings a user back to the same instance. It helps an old app that keeps sessions in memory. It has two costs: the load isn't spread evenly, and the session is still lost when the instance goes. I use it as a bridge for old apps. For new apps, I switch it off.

</details>

**What is an Azure VM Scale Set?**
<details><summary>Answer</summary>

A VM Scale Set is a group of virtual machines that Azure makes from one model and handles together. A load balancer spreads the traffic over them, and rules add or remove machines.

I use it when I need many machines with full control of the operating system, for example for a special driver or a licensed product. The machines can stand in three zones. AKS uses scale sets for its nodes too. On AWS, it's an EC2 Auto Scaling group.

The limit: the machines come and go, so nothing important may stay on their disks. And we patch the operating system image ourselves or switch on automatic image upgrades. For a normal web app, App Service is less work.

*Also asked as: "What is Azure VM Scale Set?" · "What is VMSS?"*

</details>

**Why would you choose Azure App Service and not an Azure VM?**
<details><summary>Answer</summary>

Because Azure then does the work around the machine. It patches the operating system and the web server, and it scales the app. We only bring our code.

With a VM, that work is ours: updates, certificates, a load balancer, scaling rules. App Service also gives deployment slots and a health check from the first day.

I take a VM when the software needs control of the operating system. Examples are a driver, a special port, or a product with its own installer. The limit of App Service is the same thing seen from the other side: what the platform hides, I can't change.

*Also asked as: "Why would you choose Azure App Service instead of an Azure VM?" · "Azure App Service vs Azure VM?"*

</details>

**How would you design a highly available App Service?**
<details><summary>Answer</summary>

I run several instances in more than one zone, and I keep no state in their memory. Then one instance or one zone can go away, and users don't notice it.

- The plan is zone-redundant. That needs at least two instances, and a tier that supports it, such as Premium v3.
- A health check path takes a sick instance out.
- Sessions are in Redis, and files are in Blob Storage.
- The database is zone-redundant too, or it's the weak part.
- New versions go through a slot, because bad releases cause many failures.

If a whole region may fail, I add a second region with Front Door before both. The limit is the cost: a second region needs its own data copy and regular tests.

*Also asked as: "How would you design a highly available App Service architecture?" · "How do you make App Service highly available?"*

</details>

**Where do you keep the session?**
<details><summary>Answer</summary>

In Redis, through the distributed cache of ASP.NET Core. The sign-in cookie also needs shared Data Protection keys, or instance 2 can't read the cookie of instance 1. If losing a session is really bad, keep the data in a database and use Redis only for speed. More in [distributed caching](#sd-caching).

*Also asked as: "How do you handle session state in App Service?"*

</details>

**An API request needs five minutes. What do you do?**
<details><summary>Answer</summary>

I don't keep the request open. App Service ends it after 230 to 240 seconds, and I can't change that. The API stores the job, puts a message in Service Bus and returns **202 Accepted** with a link to the status. A worker does the job. The client asks the status link, or gets a message at the end.

</details>

The controller for this answer is short:

```csharp
app.MapPost("/reports", async (ReportRequest r, IJobStore jobs, ServiceBusSender bus) =>
{
    var id = await jobs.CreateAsync(r);                       // status: waiting
    await bus.SendMessageAsync(new ServiceBusMessage(id.ToString()) { MessageId = id.ToString() });
    return Results.Accepted($"/reports/{id}");                // 202 with a link
});
```

One weak point stays: the job is stored, but the message could fail. The repair is the [outbox pattern](#messaging-outbox).

**Can you store files on the disk of App Service?**
<details><summary>Answer</summary>

Only for a short time. The home folder is shared storage with a limit for each plan, for example 250 GB in Premium. It isn't made for customer data. Product photos and invoices belong in Blob Storage. There they survive the app, and a CDN can deliver them.

</details>

### Security and settings

**How do you secure an App Service?**
<details><summary>Answer</summary>

I go from outside to inside. Front Door with a web application firewall takes the traffic. The app has a private endpoint, and public access is off. Users sign in with Microsoft Entra ID or our customer login. The app uses a managed identity for SQL, storage and Key Vault. HTTPS only, FTP off, and logs go to one workspace.

*Also asked as: "How do you secure Azure App Service?"*

</details>

**Should a database password be in the app settings?**
<details><summary>Answer</summary>

Best is **no password at all**: a managed identity signs in to Azure SQL. App settings are encrypted at rest, but everybody with write rights to the app can read them.

If a partner gives you a real secret, keep it in Key Vault and put only a reference in the app setting. If the reference names no version, the app gets a new value within 24 hours. A change of the app's configuration loads it at once.

*Also asked as: "Should database passwords be stored in the App Service configuration?"*

</details>

**What is a managed identity, and why is it better?**
<details><summary>Answer</summary>

It's an account for the app that Azure looks after. The app asks Azure for a short-lived token and shows it to SQL or Key Vault. No secret is in the code, so nobody can leak it, and nobody must change it every 90 days. You still have to give the identity only the rights it needs. Depth: [managed identities](#sec-managed-identity).

</details>

**How do you connect App Service to Azure SQL safely?**
<details><summary>Answer</summary>

With three things together. A private endpoint for SQL, with public access off. VNet integration for the app, so that it can reach this address. And a managed identity as the login. The network part limits who can knock. The identity decides who may enter. I test the DNS name from the app, because wrong DNS is the most common error here.

</details>

**How do you make an App Service accessible only through a private network?**
<details><summary>Answer</summary>

Create a private endpoint for the app and switch off public network access. The app then gets a private address in your network, and nobody on the internet can call it.

Next comes DNS. The private zone `privatelink.azurewebsites.net` must turn the name of the app into the private address, or your own people still get the public one. Users in the office reach it over a VPN or ExpressRoute. The staging slot needs its own private endpoint, and many teams forget it.

VNet integration is the usual wrong answer here. It's only for calls that go out of the app, and it doesn't hide the app. Access restrictions limit who may come in, but the public door stays there.

*Also asked as: "Which feature makes an App Service privately accessible from a VNet?" · "An App Service must be accessible only inside my private network. What do you use?"*

</details>

**How do you protect the API against a DDoS attack?**
<details><summary>Answer</summary>

I keep the attack away from the app. Front Door takes the traffic at the edge, and WAF rules limit the rate and block known bad patterns. The app accepts only traffic from our own Front Door: by private endpoint, or by service tag plus the Front Door ID header. Autoscale has a maximum, so an attack can't grow the bill without end.

</details>

**When do you put API Management in front?**
<details><summary>Answer</summary>

When there are partners or many APIs: keys, quotas, versions, a developer portal, one place for rules. For one website with its own API, I don't need it. It's one more hop and one more thing to pay and run. See [API Management](#why-apim).

*Also asked as: "When do you put Azure API Management (APIM) in front of App Service?"*

</details>

### Release and operations

**How do you build the pipeline?**
<details><summary>Answer</summary>

Build once, test, scan, and store the package. Deploy it to the staging slot and run smoke tests there. After an approval, swap. Watch errors and response time for 15 minutes, and swap back if they rise. The pipeline is in GitHub Actions or Azure DevOps, and it signs in to Azure with a federated identity, not with a stored password.

*Also asked as: "How do you implement CI/CD for App Service?"*

</details>

**How do you deploy a new App Service version without impacting users?**
<details><summary>Answer</summary>

Deploy it to a staging slot, test it there, and then swap staging with production. The swap warms up the new version first, so users get no downtime, and a second swap brings the old version back.

The details matter. The staging slot gets settings of its own, such as the test database, marked as slot settings. The warm-up path answers 200 only when the app is really ready. By default, a swap accepts any answer, so I set 200 as the only good one. For a risky change, I send 5% or 10% of the users to the slot first and compare the errors.

The limit is the database. A swap doesn't undo a deleted column. So I add new columns first and remove old ones in a later release. Slots need the Standard tier or higher.

*Also asked as: "How do you design zero-downtime deployment for App Service?" · "You must deploy a new version without impacting users. How?"*

</details>

**Blue-green or canary on App Service?**
<details><summary>Answer</summary>

Both work with slots. Blue-green: test staging, then swap everybody at once. Canary: send 5% of the users to the slot, compare the errors, then swap. A user stays on the chosen slot for one hour through a cookie. I take canary for risky changes with much traffic. With little traffic, 5% tells me nothing.

</details>

**What should the health check test?**
<details><summary>Answer</summary>

That this instance can do its work. Microsoft recommends to include critical parts, such as the database. But think it through: if the shared database fails, all instances look ill, and a restart repairs nothing. So I use a short timeout and set an own alert for the database.

</details>

**Which logs exist?**
<details><summary>Answer</summary>

Application logs from your code, web server logs, detailed errors, failed request tracing and deployment logs. On Linux, you get application and deployment logs in this list. The others are for Windows. I send them to Log Analytics with diagnostic settings, because log files on the machine are hard to search. For daily work, Application Insights is the first place.

</details>

**How do you monitor an App Service application?**
<details><summary>Answer</summary>

Application Insights shows what users feel: slow requests, errors and calls to the database. Azure Monitor shows the machines, such as CPU, memory and the number of instances, and it sends the alerts.

I start with four alerts: many 5xx errors, slow answers, high CPU for some minutes, and a failed health check. Then I send the logs to one Log Analytics workspace, so I can search them together. A test from outside calls the website every few minutes, because a dead app sends no errors.

An alert needs an owner and a next step, or people stop reading it. And averages hide problems. So I look at the slowest 5% of the requests, because that's where the unhappy customers are.

*Also asked as: "How do you monitor an Azure App Service app?"*

</details>

**How do you check whether App Service is running?**
<details><summary>Answer</summary>

Look at the status on the overview page of the app, then call its health path yourself. "Running" only means that the app is switched on, not that it answers correctly.

If the call fails, I go from outside to inside. Azure Service Health and Resource Health tell me if Azure itself has a problem. The log stream shows if the app starts or stops again and again. The metrics show 5xx errors, CPU and memory for each instance. "Diagnose and solve problems" puts the common causes in one place.

One question saves the most time: what changed last? If the trouble began with a release, I swap back first and look for the reason afterwards.

*Also asked as: "Is App Service running?"*

</details>

**The database is already tuned. How do you make the app faster?**
<details><summary>Answer</summary>

I measure where the time goes. Typical gains are fewer calls in one request, a cache for data that rarely changes, and smaller answers with paging and compression. In .NET, I look for blocked threads: `.Result` and `.Wait()` make requests queue while the CPU is low. In the browser, a search box should wait until the user stops typing. That's called debouncing.

</details>

**How do you find out how many users the system can take?**
<details><summary>Answer</summary>

With a load test, not with a guess. I take the real mix of requests and raise the load step by step. I note the point where response time or errors leave our target. In the story, that was 400 requests a second for one instance. Then I test the whole system, because the database may stop first.

</details>

### Design

**How do you reach 99.99%?**
<details><summary>Answer</summary>

First I ask what 99.99% covers. It means about 4 minutes of downtime in 30 days. A zone-redundant Premium plan with at least two instances has this value, for App Service alone. But a request needs several services. Four parts with 99.99% each give 99.96% together, about 17 minutes. So I add caches and retries, or a second region. And I ask if the business wants to pay for that.

</details>

**What is your approach when an App Service application needs 99.99% availability?**
<details><summary>Answer</summary>

I run the app in two regions behind Front Door, and in each region the plan covers several zones. The data is copied to the second region, because an app without its data isn't available.

Then I check each part that a request needs. Every part lowers the total, so four parts with 99.99% each don't reach 99.99% together. What isn't needed for the answer goes behind a queue.

99.99% means about 4 minutes of downtime in 30 days. A person can't wake up and repair something in that time. So the failover runs by itself, releases go through slots, and we test the loss of a region on purpose. I also ask if the business wants to pay for it.

</details>

**Design App Service for high availability in one region.**
<details><summary>Answer</summary>

Premium plan with zone redundancy, and enough instances that the rest can carry the peak when a zone fails. Health check on, no state in the app. Redis, SQL and storage must be zone-redundant too, or they become the weak point. Service Bus takes the slow work. Releases go through a slot. This survives a machine and a zone, but not a region.

</details>

**And for a region that fails?**
<details><summary>Answer</summary>

App Service lives in one region. So I create the same plan in a second region from the same Bicep files, with Front Door in front. The hard part is the data: how much may be lost (RPO), and how fast must we be back (RTO)? With a small second plan that is always on, we're back in minutes. Details are in [staying up](#why-recovery).

*Also asked as: "How do you design disaster recovery for App Service?" · "How do you design App Service for several regions?" · "How do you build multi-region disaster recovery with App Service?"*

</details>

**Design it for a very large application.**
<details><summary>Answer</summary>

I split by load, not by team wishes. The website, the product API and the order API get their own plans. Front Door caches pages and pictures. Redis takes the reads, and Service Bus takes the slow jobs. When one plan comes near 30 instances, I add a second equal copy, called a stamp, behind Front Door. And I check that the database can take all connections.

*Also asked as: "How do you design an App Service application for production?"*

</details>

**Why check the database connections?**
<details><summary>Answer</summary>

Because scaling out multiplies them. The .NET connection pool allows 100 connections for each instance and connection string by default. 24 instances can open 2,400. If the database takes 1,000, the scale-out breaks the shop. So I lower the pool size, cap the instances, and use a cache or a queue.

</details>

**When would you NOT choose App Service?**
<details><summary>Answer</summary>

In five cases. The software needs full control of the OS. The work comes from a queue and pauses for hours. Many services must scale alone. We need the Kubernetes API. Or the traffic isn't HTTP, for example raw TCP from devices. In each case, I name the better home: a VM, Functions, Container Apps or AKS.

</details>

**App Service vs AKS: which would you choose?**
<details><summary>Answer</summary>

I choose App Service for a few web apps and APIs, because Azure looks after the servers and a small team can run it. I choose AKS when we need the Kubernetes API or run many services that need the same platform.

With App Service, I bring code and get slots, scaling and HTTPS on the first day. With AKS, I get more control: own network rules, operators, many containers packed on few machines. The price is people. Somebody must know Kubernetes, plan upgrades and look after add-ons.

What decides is the team, not the size of the traffic. Without a platform team, AKS costs more time than it saves. For several containers without the Kubernetes API, I take Container Apps.

*Also asked as: "App Service or Kubernetes (AKS)?"*

</details>

**What are the common limitations of App Service?**
<details><summary>Answer</summary>

An answer must come within 230 to 240 seconds. 30 instances in Premium. Apps in a plan share everything. 128 SNAT ports set aside for each instance. The integration subnet can't grow. The health check replaces at most one instance an hour and three a day for each plan. None of them is a problem if you know it on day one.

So I don't choose it for long background work, for many services that scale differently, or for workers that must stop completely at night. Container Apps or Functions fit better there.

</details>

**App Service looks healthy, but users get slow responses. What would you investigate?**
<details><summary>Answer</summary>

"Healthy" often means only that a small test page answers. So I look at the slowest 5% of the real requests, not at the average. Then I open one slow request in Application Insights and see where the time goes: in our code, in SQL, or in a call to another service.

Typical causes are a slow query, too few connections to the outside, threads that wait, or one busy instance. If processor and memory are low, more instances won't help. I repair the slow part first.

</details>

## Say it in an interview

**1. "Why App Service and not Kubernetes?"**

> "The need is one HTTP API with 300 requests a second, and 6,000 in a sale. In our test, one instance took 400. So I need about 24 instances with reserve for a failed zone. Premium allows 30, so App Service fits. Azure patches the machines, and I get slots for safe releases. AKS could do it too. But then two platform engineers must also run a cluster, and we don't use anything that only Kubernetes offers. I'd change my mind when we have many services with special needs, and a team that can run the platform."

**2. "Why App Service and not Functions?"**

> "I look at how the work starts and how long it sleeps. The product API answers people all day, so scale to zero brings nothing, and a cold start would hurt. That's App Service. The invoice PDF starts from a message after the payment. That's a function: the trigger is there, it scales with the queue, and it can't slow down the shop. So it's not one or the other. I'd move an API to Functions if it had only a few hundred calls a day."

**3. "Your app is slow, but App Service is healthy. What now?"**

> "I don't scale first. I look for the step that takes the time. In Application Insights, I open one slow request and see its parts: our code, SQL, Redis and the payment provider. Then I ask what changed: a release, more data, more traffic. If SQL takes most of the time, more instances make it worse. If the CPU is low and requests wait, I suspect blocked threads. I fix that step, and I measure again. If users suffer now, I first take the quick way: swap back, or serve from the cache."

## Check your understanding

**1. A partner API gets 200 calls a day, all in the morning. A waiting time of two seconds is fine. App Service?**
<details><summary>Answer</summary>

No. An App Service plan would run and cost money for 24 hours. An HTTP function with scale to zero fits better. A cold start of a second or two is allowed here.

</details>

**2. The team wants the staging slot on its own machines, so that a load test doesn't disturb production. Is that how slots work?**
<details><summary>Answer</summary>

No. Slots run on the same instances as production. A load test on the slot takes CPU from real customers. Use a second plan, in a test environment, for the load test. Use the slot for smoke tests.

</details>

**3. Security says that the app must not be reachable from the internet. The developer switches on VNet integration. Done?**
<details><summary>Answer</summary>

No. VNet integration is for outgoing calls. You need a private endpoint for incoming calls, and you must switch off public access. Do the same for the staging slot.

</details>

**4. An old .NET Framework app needs a COM component and writes to the registry. Is a VM the only home?**
<details><summary>Answer</summary>

Not any more. Managed Instance on App Service allows COM, the registry and MSI installers through a script. Check three things first: is it available in your region, does the app need domain login (not supported), and does it use WebJobs (not supported)? If one of these fails, take the VM.

</details>

**5. You have 4 instances over 2 zones, and each works at 70%. One zone fails. What happens?**
<details><summary>Answer</summary>

Two instances must do the work of four. That's 140% for each, so users wait or get errors. Azure tries to add instances, but it doesn't promise this during a zone failure. You need at least 6 instances, so that the 3 that stay work at about 93%. 8 would be more comfortable.

</details>

## Key takeaways

- App Service is for **HTTP work that runs all day**, without servers to look after.
- You pay for the **plan**, also when nobody comes. All apps and slots share it.
- **Calculate the instances** with reserve and a failed zone. Then the tier is clear: 10 in Standard, 30 in Premium.
- **Private endpoint is the way in, VNet integration is the way out.**
- A slot swap changes the routing after the warm-up. It doesn't undo a database change.
- A long job gets **202 and a queue**, because the limit of 230 to 240 seconds is fixed.

## What next?

Go on with [Azure Functions](#why-functions), the home for work that starts from an event. If you want more depth on App Service, read [choosing and configuring Azure compute](#azs-compute). For all choices on one page, open [the duels](#why-cheatsheet).

## Sources

- Microsoft Learn, [Azure subscription and service limits](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/azure-subscription-service-limits): instances, slots, storage and rules for each tier
- Microsoft Learn, [App Service plans](https://learn.microsoft.com/en-us/azure/app-service/overview-hosting-plans): shared machines and what you pay for
- Microsoft Learn, [Reliability in App Service](https://learn.microsoft.com/en-us/azure/reliability/reliability-app-service): zones, at least two instances, no promise of new instances in a zone failure
- Microsoft, [New availability zone features for App Service](https://techcommunity.microsoft.com/blog/appsonazureblog/announcing-the-general-availability-of-new-availability-zone-features-for-azure-/4410904): 99.99% with zone redundancy
- Microsoft Learn, [Staging environments](https://learn.microsoft.com/en-us/azure/app-service/deploy-staging-slots): the steps of a swap, and which settings move
- Microsoft Learn, [Automatic scaling](https://learn.microsoft.com/en-us/azure/app-service/manage-automatic-scaling): the three ways to scale out
- Microsoft Learn, [VNet integration](https://learn.microsoft.com/en-us/azure/app-service/overview-vnet-integration) and [private endpoints](https://learn.microsoft.com/en-us/azure/app-service/overview-private-endpoint): directions, subnet size, slots
- Microsoft Learn, [Health check](https://learn.microsoft.com/en-us/azure/app-service/monitor-instances-health-check): times and limits
- Microsoft Learn, [Web request times out](https://learn.microsoft.com/en-us/troubleshoot/azure/app-service/web-request-times-out-app-service): 230 and 240 seconds
- Microsoft Learn, [Outbound connection errors](https://learn.microsoft.com/en-us/azure/app-service/troubleshoot-intermittent-outbound-connection-errors): 128 SNAT ports and the NAT gateway
- Microsoft Learn, [Configure an app](https://learn.microsoft.com/en-us/azure/app-service/configure-common), [WebJobs](https://learn.microsoft.com/en-us/azure/app-service/overview-webjobs), [Key Vault references](https://learn.microsoft.com/en-us/azure/app-service/app-service-key-vault-references), [diagnostic logs](https://learn.microsoft.com/en-us/azure/app-service/troubleshoot-diagnostic-logs): settings and logs
- Microsoft Learn, [Managed Instance on App Service](https://learn.microsoft.com/en-us/azure/app-service/overview-managed-instance): old Windows apps and the limits
- Microsoft Learn, [Functions hosting](https://learn.microsoft.com/en-us/azure/azure-functions/functions-scale), [Container Apps scaling](https://learn.microsoft.com/en-us/azure/container-apps/scale-app), [AKS tiers](https://learn.microsoft.com/en-us/azure/aks/free-standard-pricing-tiers), [AKS Automatic](https://learn.microsoft.com/en-us/azure/aks/intro-aks-automatic), [scale sets](https://learn.microsoft.com/en-us/azure/virtual-machine-scale-sets/overview): the numbers of the rivals
- Microsoft Learn, [Connection pooling](https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/sql-server-connection-pooling): 100 connections by default
- AWS, [App Runner availability change](https://docs.aws.amazon.com/apprunner/latest/dg/apprunner-availability-change.html), [ECS Express Mode](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/express-service-overview.html), [Elastic Beanstalk](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/Welcome.html), [Application Load Balancer](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/application-load-balancers.html): the AWS side
- Mango Basket, its people and its traffic are invented. The 400 requests for each instance are a number of the story.
- Microsoft Learn, [Per-app scaling on App Service](https://learn.microsoft.com/en-us/azure/app-service/manage-scale-per-app): scaling one app apart from its plan
