---
title: Ch 3 · Container Apps, and why not Kubernetes or App Service
track: Why This Service?
date: 2026-12-25
summary: When Azure Container Apps is the right home for containers, and the facts that decide between it and AKS, App Service, Container Instances and Functions. With scaling by hand, revisions, networks, Dapr, jobs and the AWS twin.
---

You have containers. Do you need Kubernetes? Many teams say yes too early, and then two people look after a cluster for five small services. Azure Container Apps is the middle way. This page shows what it can do, what it can't, and the sentence that ends the discussion.

## Learning objectives

After reading this page, you'll be able to:

- Choose between Container Apps, AKS, App Service, Container Instances and Functions
- Calculate how many copies a scale rule creates, for requests and for messages
- Explain environment, revision, replica and ingress in simple words
- Release with blue-green or canary, and go back in seconds
- Decide between an app and a job, and if Dapr is worth it
- Find the cause when a container app returns 500 or doesn't start

## In short

**Choose Container Apps** when you have several containers, such as APIs and workers. Each one scales alone, and nobody wants to run a cluster.

**Don't choose it** when you need the Kubernetes API, special nodes or operators. Also not when one simple web app is all you have.

Container Apps runs on Kubernetes, but you never see it. You give an image, a size and a scale rule. Azure gives an HTTPS address, copies that come and go, versions side by side, and logs. You pay for CPU and memory per second, and nothing for an app with zero copies.

## The story

Wednesday. The team has cut the shop into services: products, orders, stock, delivery slots, messages and six more. Eleven containers, each in its own image.

"So now we need Kubernetes," says Rohan. "Everybody with microservices has Kubernetes."

Ritu looks up. Ritu is one of the two platform engineers. "Who's *everybody*?"

"The blogs."

"And who updates the cluster? Who picks the node sizes? Who gets the call when the ingress controller has a security hole?"

Rohan looks at Ritu. Then at the other platform engineer. Then at the calendar, where both have holidays in the same week.

Kavita helps. "Say it as a need, not as a product. What do the eleven services need?"

"Each one scales alone. The stock worker follows its queue. The order API must take the festival sale. New versions go to 10% of the customers first. And they talk to each other, but not to the internet."

"Good list. Does one line of it say *Kubernetes API*?"

Rohan reads the list again. "No."

"Then there's a smaller answer. Container Apps can do all four."

"Fine," says Rohan. "But if it can do all that without a cluster, why does anybody still use Kubernetes? Why not Container Apps for everything?"

Ritu smiles for the first time today. "*That* is the better question."

(Mango Basket and its services are invented.)

## What it is

Azure Container Apps is a **serverless container platform**. Serverless means that there are machines, but you don't see, size or patch them. You bring a container image, and the platform keeps the right number of copies running.

Think of a **food court**. Each kitchen has its own menu and its own number of cooks. The building brings tables, power, cleaning and one entrance. AKS is an own restaurant building: you decide everything, also where the pipes are.

The comparison stops fitting when work ends. A closed kitchen still pays rent. A container app with zero copies costs no CPU and no memory.

This is how the parts of Mango Basket sit in it:

```mermaid
flowchart TB
  U["Customers"] --> F["Front Door with WAF"]
  F --> I["Environment shop-prod, internal"]
  I --> O["orders-api<br/>2 to 60 copies"]
  I --> P["products-api<br/>2 to 60 copies"]
  O -->|"only inside"| S["slots-api"]
  O --> B["Service Bus"]
  B --> W["stock-worker<br/>0 to 30 copies"]
  B --> M["message-worker<br/>0 to 30 copies"]
  O --> D["Azure SQL"]
  W --> D
```

- The **environment** is the fence. All apps in it share a network and a place for logs.
- `slots-api` can be called only from inside. The internet doesn't see it.
- The workers have no address at all. They only read from the queue.

## Words you need

These words are used in every question about the service.

| Word | Simple meaning |
|---|---|
| Environment | The fence around apps that belong together: one network, one log place |
| Container app | One service: image, size, scale rule, address |
| Replica | One running copy of the app |
| Revision | One fixed version of the app. A new image or setting makes a new revision |
| Ingress | The front door of an app: who may call it, and on which port |
| Scale rule | "Add copies when this number grows" |
| KEDA | The open-source part that scales from events, such as the length of a queue |
| Workload profile | The kind of machine: shared Consumption, or Dedicated machines for you |
| Sidecar | A second small container next to yours |
| Dapr | A helper sidecar for calls, messages and state between services |
| Job | A container that starts, does its work and ends |
| Probe | A regular question to your container: started? alive? ready? |

## The parts and settings

Some choices are for the environment, and you can't change them later. As of December 2026, these are the important ones. Limits change, so check them.

| Setting | What it does | For Mango Basket |
|---|---|---|
| Environment type | Workload profiles (normal) or Consumption only (old) | Workload profiles |
| Own network | Needs a subnet only for the environment, at least /27 | Yes, /26 to have space for growth |
| Internal or external | Has the environment a public address? **Fixed at creation** | Internal, behind Front Door |
| Zone redundancy | Copies in several zones, no extra price. **Fixed at creation** | On |
| Number of environments | One fence or several | One for production, one for test |

These are for each app:

| Setting | What it does | For Mango Basket |
|---|---|---|
| CPU and memory | 0.25 to 4 cores and 0.5 to 8 GiB for each copy on Consumption | 0.5 core and 1 GiB for the APIs |
| Minimum copies | Default 0 | 2 for APIs, 0 for workers |
| Maximum copies | Default 10, at most 1,000 | A number that SQL can carry |
| Scale rule | HTTP, TCP, CPU, memory, or an event source | HTTP for APIs, Service Bus for workers |
| Ingress | Off, internal or external | External inside the internal environment for two APIs, internal for the rest |
| Revision mode | Single: replace. Multiple: side by side | Multiple for `orders-api` |
| Probes | Startup, liveness, readiness | All three for APIs |
| Identity | Managed identity for registry, SQL, Service Bus, Key Vault | One for each app |

One pair of words confuses many people. In an **internal environment**, "external ingress" means "open to our whole private network". It isn't open to the internet.

This is the worker, in Bicep and short. The names `id`, `env` and `location` are declared earlier in the file:

```bicep
resource stock 'Microsoft.App/containerApps@2025-01-01' = {
  name: 'stock-worker'
  location: location
  identity: { type: 'UserAssigned', userAssignedIdentities: { '${id.id}': {} } }
  properties: {
    environmentId: env.id
    configuration: { registries: [ { server: 'mangobasket.azurecr.io', identity: id.id } ] }
    template: {
      containers: [ { name: 'stock', image: 'mangobasket.azurecr.io/stock:1.8.2'
                      resources: { cpu: json('0.5'), memory: '1Gi' } } ]
      scale: { minReplicas: 0, maxReplicas: 30, rules: [ {
        name: 'orders-queue'
        custom: { type: 'azure-servicebus', identity: id.id
                  metadata: { queueName: 'stock', namespace: 'sb-shop', messageCount: '50' } } } ] }
    }
  }
}
```

## The screens you should know

In the portal, look at the environment, the scale page of an app, the revisions with their traffic, and the log stream.

<!-- shots:start -->

**Container Apps.** Basics tab of the Create Container app form.

<img src="shots/container-apps-create.webp" width="944" height="745" loading="lazy" alt="Container Apps: Basics tab of the Create Container app form.">

- **Container Apps environment**: shared secure boundary for apps that talk together.
- **Region**: where the app and its environment run.
- **Optimize for Azure Functions**: adds Functions triggers and autoscaling to the app.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/container-apps/media/functions-overview/functions-create-container-app.png">source</a>, 2025, made smaller. The portal changes over time.</p>

**Container Apps.** Ingress settings of a container app.

<img src="shots/container-apps-ingress.webp" width="1116" height="723" loading="lazy" alt="Container Apps: Ingress settings of a container app.">

- **Ingress traffic**: decides if only the environment or anyone can call.
- **Target port**: port your container listens on.
- **Session affinity**: keeps one user on the same replica.
- **Insecure connections**: off means HTTP is not allowed.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/container-apps/media/ingress/screenshot-ingress-session-affinity.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Container Apps.** Revision management with traffic split between two revisions.

<img src="shots/container-apps-revisions-traffic.webp" width="868" height="320" loading="lazy" alt="Container Apps: Revision management with traffic split between two revisions.">

- **Revision Mode**: Multiple keeps old and new versions running together.
- **Traffic**: percent of requests per revision, for canary releases.
- **Active**: an inactive revision runs no replicas.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/container-apps/media/ingress/screenshot-traffic-splitting.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Container Apps.** Chart of requests for each replica of a container app.

<img src="shots/container-apps-replica-metrics.webp" width="1192" height="696" loading="lazy" alt="Container Apps: Chart of requests for each replica of a container app.">

- **Split by**: Replica shows how load spreads after scale out.
- **Requests**: the signal HTTP scale rules react to.
- **New alert rule**: get told when load passes a limit.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/container-apps/media/scale-app/azure-container-apps-scale-replicas-metrics-3.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Container Apps.** Networking tab when creating a Container Apps environment.

<img src="shots/container-apps-environment-network.webp" width="755" height="669" loading="lazy" alt="Container Apps: Networking tab when creating a Container Apps environment.">

- **Infrastructure subnet**: subnet in your network where the environment runs.
- **Internal**: endpoint is private, reached only from the network.
- **External**: apps get a public IP address.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/container-apps/media/screen-shot-vnet-configuration.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Amazon ECS.** This form keeps a chosen number of containers running.

<img src="shots/aws-ecs-service.svg" width="760" height="1026" loading="lazy" alt="Amazon ECS: This form keeps a chosen number of containers running.">

- **Desired tasks**: the number of copies ECS keeps running.
- **Launch type**: Fargate means AWS manages the servers.
- **Use the Amazon ECS deployment circuit breaker**: stops bad releases.
- **Maximum number of tasks**: the limit for automatic scaling.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/AmazonECS/latest/developerguide/create-service-console-v2.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

<!-- shots:end -->

## How scaling works, by hand

The rule is always the same division:

**wanted copies = current number ÷ target for one copy, rounded up**

### For a queue

The stock worker has the target of 50 messages for one copy. After a break, 3,000 messages wait.

1. Wanted copies: 3,000 ÷ 50 = 60.
2. The maximum is 30, so 30.
3. The copies don't all come at once. The steps are 1, 4, 8, 16, 32, and so on. The queue is checked every 30 seconds.
4. When the queue is empty, the app waits 300 seconds. Then it goes to zero.

So a worker with zero copies starts up to 30 seconds late, plus the start of the container. For stock numbers, that's fine. For a customer who waits, it isn't.

### For HTTP requests, with a trap

The setting is called `concurrentRequests`, and its default is **10**. The name sounds like "requests at the same time". But the platform counts the requests of the last 15 seconds and divides by 15. That's **requests per second**.

Look at what the default does to the shop:

| Traffic | Default target 10 | Target 70, from a load test |
|---|---|---|
| Normal day, 300 a second | 30 copies | 5 copies |
| Sunday evening, 1,200 a second | 120 copies | 18 copies |
| Festival sale, 6,000 a second | 600 copies | 86 copies |

In the test, one copy with 0.5 core takes 100 requests a second. With some reserve, the target is 70. (Story numbers.) With the default, you'd pay for about seven times too many copies. **Always test one copy, and then set the number.**

And 600 copies is only a wish. The default maximum is 10 copies. So with no settings at all, the shop would stop at 10.

> **Mini-challenge:** somebody wants to raise `orders-api` to at most 90 copies. Each copy has a connection pool of 20. Azure SQL is set up for 1,000 connections. Is this safe?

<details><summary>Answer</summary>

No. 90 × 20 = 1,800 possible connections. Use smaller pools, for example 10. That gives 900, and it leaves only 100 for the workers. Better: at most 60 bigger copies with a pool of 10, and slow work through the queue. The maximum of copies protects the database, so calculate it from the database side.

</details>

## Revisions: a new version next to the old one

A revision never changes. When you deploy a new image, Azure creates a new revision. The old one stays until you stop it.

In **single mode**, the platform waits until the new copies are ready, then moves all traffic. In **multiple mode**, you decide the percentages. The chart shows the canary release of `orders-api` on a Wednesday:

```mermaid
sequenceDiagram
  participant P as Pipeline
  participant A as orders-api
  participant O as Revision v41
  participant N as Revision v42
  P->>A: Deploy v42 with 0 percent traffic
  P->>N: Smoke test through its own label address
  P->>A: 10 percent to v42
  Note over O,N: 15 minutes, compare errors and response time
  alt v42 is as good as v41
    P->>A: 50 percent, then 100 percent to v42
  else more errors
    P->>A: 100 percent back to v41
  end
```

The commands behind it are short:

```bash
az containerapp ingress traffic set -g rg-shop -n orders-api \
  --revision-weight orders-api--v41=90 orders-api--v42=10
# the way back
az containerapp ingress traffic set -g rg-shop -n orders-api \
  --revision-weight orders-api--v41=100 orders-api--v42=0
```

- **Blue-green** is the same with two steps only: 0% and 100%.
- Traffic percentages work for HTTP. A worker on a queue has no traffic to split. Two active revisions of a worker both read the queue. So Microsoft recommends single mode for apps with event rules.
- The old revision doesn't help if the new one changed the database in a way that the old code can't read.

## Network and security

Work from outside to inside, and name what each layer stops.

1. **Front Door with WAF** takes the public traffic and stops known attacks.
2. The **internal environment** has no public address. Front Door comes in by Private Link.
3. **Internal ingress** hides services such as `slots-api` from everything outside the environment.
4. **Private endpoints** keep SQL, Key Vault and the registry off the internet.
5. A **NAT gateway or firewall** gives outgoing calls one known address.
6. **Managed identity** signs in to SQL, Service Bus and the registry. No password is stored.
7. **Key Vault references** hold the few real secrets, for example the key of the payment partner.

All apps in one environment are neighbours. If two systems must never see each other, give them two environments.

## Jobs and Dapr

**A job** starts, works and ends. It starts by hand, by a timetable or by an event. `monthly-seller-report` is a job: it runs 3 hours on the first day of the month. An app would sit there for the other 29 days.

**Dapr** is a helper that runs next to your container. Your code asks Dapr over HTTP or gRPC: "publish this message", "call this service", "store this state". Dapr talks to Service Bus or Redis.

- It helps when you have several languages, or when you want to change the broker without new code.
- It costs an extra hop, extra memory and one more thing to understand.
- With 11 services, all in .NET, the normal Azure SDKs do the same with fewer parts. Mango Basket doesn't use Dapr.

More about both is in [Dapr and KEDA](#messaging-dapr-keda).

## Changing a secret or password: what restarts

The portal says "saved", but the app still uses the old value. That is normal in Container Apps. A **secret** belongs to the whole app, not to one revision (a fixed version of the app). Changing it creates no new revision. Running copies read the value when they start, so they keep the old one. An exception: a Key Vault reference without a version is picked up later by itself, within about 30 minutes.

After you change a secret, do one of these.

- Restart the active revision.
- Deploy a new revision.

The same question applies to every platform: who reads the value, and when? Some read it only at start. Some read it again on a timer. Some libraries keep a connection open and use the new password only for the next connection.

So change a password in this order, so nothing breaks in between.

1. Make sure the old and the new one both work for a while. For a database, two users that take turns do this.
2. Store the new value.
3. Restart or redeploy, and check that the app really signs in with it.
4. Only then switch the old one off.

For illustration, a shop changes the password at noon and removes the old one at once. The running copies fail at their next sign-in. With two valid users, nobody notices the change.

The better fix is to have no password. With a **managed identity**, an identity that Azure looks after for your app, there is nothing to copy or change. Use it where the database or service supports it.

## Why this one, and not that one

All rivals next to each other, with facts as of December 2026:

| | Container Apps | AKS | App Service | Container Instances | Functions, Flex |
|---|---|---|---|---|---|
| Unit | Container app | Pod | Web app | Container group | Function |
| Kubernetes API | No | Yes | No | No | No |
| Most copies | 1,000 per revision | 5,000 nodes in a cluster | 30 instances in Premium | You create each group, or many equal ones with NGroups (preview) | 1,000 per function group |
| Scale to zero | Yes | With KEDA, but system nodes stay | No | No, you delete the group | Yes |
| Scales from a queue | Yes, built in | With the KEDA add-on | Own rules | No | Yes, built in |
| Load balancer and certificate | Included | You set it up | Included | No | Included |
| Versions side by side | Revisions with traffic in % | With extra tools | Slots | No | No |
| Biggest copy | 4 cores, 8 GiB, more on Dedicated | As big as your node | As big as the instance | 4 cores, 16 GB, more with big containers | 2 cores, 4 GB |
| You look after | Image, rules | Cluster, nodes, versions, add-ons, image. Less with AKS Automatic | App and plan | Image, restarts, everything around it | Code |
| You pay for | CPU and memory per second, requests | Nodes, cluster tier | Instances per hour | CPU and memory per second | Runs, memory while running |

### Container Apps or AKS?

**For the eleven services of Mango Basket: Container Apps.** The four needs are there: own scaling, queue scaling, canary, private calls.

What decides:

- **People.** Two platform engineers, no night shift. A cluster needs regular version updates, node images, network rules and add-ons. In Container Apps, Azure does this.
- **The smaller gap.** AKS Automatic takes over nodes, scaling and upgrades. But you still need people who know Kubernetes, its files and its rules.
- **Need for the API.** Container Apps gives no access to the Kubernetes API. If a tool comes as a Helm chart with an operator, it can't run here.
- **Special machines.** AKS lets you mix many node types, use a DaemonSet (one helper on each node) and run privileged containers. Container Apps doesn't allow privileged containers.
- **Money.** With AKS, you pay for nodes, also when they're half empty. With Container Apps, you pay per copy and second. At high steady load, full nodes are often cheaper per core. At uneven load, zero wins.

The risk of Container Apps is a wall that you find late. The risk of AKS is work that never ends.

**I'd change my mind when** we have about 30 services, a platform team of its own and tools that need the Kubernetes API. The image stays the same, so the move is possible. The scale rules and the network must be written again. The long version is [when AKS beats Container Apps](#k8s-aks-vs-aca).

### Container Apps or App Service?

**For `products-api` alone: both work, and App Service is simpler. For eleven services: Container Apps.**

What decides:

- Eleven apps in one App Service plan share the same machines and normally grow together. Eleven plans mean 22 machines at least, for two instances each.
- App Service has no answer to "follow this queue down to zero".
- App Service takes plain code, so nobody must build and patch images. For a team without containers, that's a real point.

App Service costs machine hours, Container Apps costs seconds. An API that is busy all day gains little from seconds.

**I'd change my mind when** there are only one or two web apps, or when the team has no container experience and a release in four weeks. More in [App Service](#why-app-service).

### Container Apps or Container Instances?

**For a service that must stay up: Container Apps. For one quick container: Container Instances.**

Azure Container Instances (ACI) starts one group of containers, and that's all. What decides:

- A group in ACI has **no scale rule, no HTTPS address with a certificate and no revisions**. For five copies, you create five groups. NGroups can keep a number of equal groups for you, but it's in preview.
- The IP address of a group can change. Microsoft says that your code shouldn't depend on it.
- ACI is a good building block: a test tool for ten minutes, a build agent, or extra capacity for AKS through virtual nodes. Groups can also run as Spot, with a discount, but Azure can stop them.

Both cost CPU and memory per second. With ACI, you build the rest yourself, and that's the real price.

**I'd change my mind when** I need a container for a short test, or a strictly separate one with its own small virtual machine around it. For regular tasks, I'd take a Container Apps **job** first: it has a timetable, retries and a history.

### Container Apps or Functions?

**For `stock-worker`: both can do it.** This is where interviewers want a reason, not a rule.

What decides:

- Functions brings the trigger code. In a container, you write the loop with the Service Bus SDK, but you control each detail.
- The worker holds a cache in memory and works all day. That's more a service than a function.
- With special system packages or a different language, the container is easier.
- For three small events with ten lines of code each, three functions are less work than three images.

You can also have both: Azure Functions can **run inside Container Apps**. You keep triggers and bindings, and share the environment with the other services.

**I'd change my mind when** the worker becomes small and rare, or when the team wants bindings more than control. See [Azure Functions](#why-functions).

> **Mini-challenge:** a team has one API and one worker, both in containers. They ask for AKS, "because we'll grow". What do you answer?

<details><summary>Answer</summary>

"Growth isn't a need yet. Which need will Container Apps not meet, and when?" Two services fit in Container Apps today, without a cluster. The images can move later. Write down two signals for a move, for example "a tool needs the Kubernetes API" or "more than 30 services". Look at them each quarter.

</details>

## The same job on AWS

The nearest twin is **Amazon ECS with Fargate**. ECS decides where containers run. Fargate brings the machines, so you see none.

| | Container Apps | ECS with Fargate |
|---|---|---|
| Unit | App with copies | Service with tasks |
| Size of a copy | 0.25 to 4 cores on Consumption | 0.25 to 32 cores |
| Front door | Ingress included | You add an Application Load Balancer |
| Scale from a queue | Built-in rule | Auto Scaling with a CloudWatch metric |
| Scale to zero | Normal for workers | Possible with a minimum of 0 and a fitting metric |
| Many settings at once | One resource | Cluster, task definition, service, load balancer, roles |
| Quick start | The normal way | **ECS Express Mode**: image and two roles, the rest is created |
| Cheap machines that can stop | Not for apps | Fargate Spot |

The difference that surprises people: Container Apps is one product, ECS with Fargate is a set of parts. So ECS gives more control over each part, and you write more configuration.

The old answer "App Runner" is out for new projects: it's closed to new customers since 30 April 2026. **EKS** is the twin of AKS, not of Container Apps.

## When it breaks

**What if the new revision doesn't start?**
- *First look:* the **system** log, not only the console log. "Can't pull image" and "probe failed" are written there.
- *First action:* nothing for the customers. In single mode, traffic stays on the old revision until the new one is ready.
- *Lasting repair:* usually one of four: wrong port, missing right on the registry, missing setting, or a start that takes longer than the probe allows.

**What if the app returns 500?**
- *First look:* does your code send it, or the platform? A 500 with your exception in Application Insights is your code. A 502, 503 or 504 often means: no healthy copy, wrong port, or an answer after 240 seconds.
- *First action:* compare the revisions. If only the new one has errors, send 100% back to the old one.
- *Lasting repair:* follow the failing call. A secret, a database rule and a missing role are the usual three.

This query shows which revision has the problem:

```kusto
ContainerAppConsoleLogs_CL
| where TimeGenerated > ago(30m) and ContainerAppName_s == "orders-api"
| where Log_s has_any ("Exception", "fail")
| summarize errors = count() by RevisionName_s, bin(TimeGenerated, 5m)
```

**What if a worker stays at zero although messages wait?**
- *First look:* the system log for scaler errors.
- *First action:* set the minimum to 1, so that the work goes on.
- *Lasting repair:* the scaler has its own login. Give this identity the right to read the queue. Check the name of the queue too.

**What if the app without ingress disappears?**
- *First look:* the scale rule. No ingress, no rule and minimum 0 means: it goes to zero, and nothing can wake it.
- *First action:* minimum 1.
- *Lasting repair:* a rule for each worker, checked in the pipeline.

**What if copies stop in the middle of work?**
- *First look:* does it happen when the app scales in or gets a new revision? The platform sends SIGTERM, a polite "please stop", and waits 30 seconds by default.
- *First action:* make sure that a lost message returns to the queue.
- *Lasting repair:* handle the signal. Take no new message, finish the current one, then end.

**What if scaling stops before the maximum?**
- *First look:* the message "Maximum Allowed Cores exceeded for the Managed Environment". It's a quota.
- *First action:* lower the size or the copies of less important apps.
- *Lasting repair:* ask for a higher quota weeks before the sale, and test the peak.

**What if a zone fails?**
- *First look:* the number of healthy copies.
- *First action:* none, if the environment is zone-redundant with at least two copies. Traffic moves to healthy copies, typically in about 30 seconds.
- *Lasting repair:* a minimum that can carry the load without one zone. You can't switch zone redundancy on later. You'd need a new environment.

## Questions they really ask

### Basics

**What is a Container Apps environment, and how many do you need?**
<details><summary>Answer</summary>

It's the fence around apps: one network and one place for logs. Apps inside can call each other by name. Many apps share one environment, and that's normal for one system. I use a second one when things must be separated: production and test, or two systems that may never share machines or network.

</details>

**Can several Container Apps run in the same environment?**
<details><summary>Answer</summary>

Yes, many container apps can share one environment, and that's the normal way. They use the same network and the same place for logs, and they call each other by name.

Each app still has its own image, identity, scale rule and revisions. So one team can release its app without touching the others. An app with internal ingress can be called by its neighbours, but not from the internet.

The limit: the environment is also the border. Systems that must never reach each other need two environments. I separate test and production in the same way.

*Also asked as: "Can multiple Container Apps run in one environment?"*

</details>

**How do the apps find each other?**
<details><summary>Answer</summary>

By name. Inside the environment, `orders-api` calls `http://slots-api`, and the built-in proxy sends the call to a healthy copy. There's no list of IP addresses to maintain. For calls from outside, the app has a full address with a certificate.

</details>

**What is internal ingress in Container Apps?**
<details><summary>Answer</summary>

Internal ingress means that only apps in the same Container Apps environment can call this app. It has no address that works from the internet.

I use it for services that only other services need, such as stock or prices. The setting belongs to each app, so I can open one and hide ten. It isn't a login, so each service still checks who calls.

Don't mix it up with an internal environment. There, the whole environment has no public address. An app with external ingress in it can be reached from the private network, but still not from the internet.

</details>

**What is KEDA, and why do I care?**
<details><summary>Answer</summary>

KEDA scales containers from events. CPU is a late signal: a worker that waits for SQL has a low CPU, and 10,000 messages can still wait. KEDA looks at the queue itself. In AKS Standard, you add it; AKS Automatic has it already. In Container Apps, it's built in, and you only write the rule.

*Also asked as: "How is KEDA related to Container Apps, and what is it?"*

</details>

**How does scaling work in Azure Container Apps?**
<details><summary>Answer</summary>

Container Apps adds and removes copies by a scale rule, between a minimum and a maximum that I set. The rule follows HTTP requests, TCP connections, CPU, memory or events such as a queue, with KEDA inside.

The platform divides the current number by the target for one copy. With 500 waiting messages and a target of 50, it wants 10 copies. With an HTTP or event rule, an app can go down to zero.

The limit: the default maximum is 10 copies, and the first request after zero must wait for the start. So my customer APIs keep at least two copies.

</details>

**Can every app scale to zero?**
<details><summary>Answer</summary>

Apps with an HTTP rule or an event rule can. With a CPU or memory rule only, they can't, because there's no copy left to measure. For customer APIs, I don't want it: the first customer would wait for the start. So the minimum is 2 for APIs, and 0 for workers.

</details>

**What happens when a worker is down?**
<details><summary>Answer</summary>

The messages wait in Service Bus, and the shop goes on taking orders. When copies come back, they work through the queue. That's why the queue is there. I watch the age of the oldest message, and I know how long messages may live. A queue protects us from a break, but not from a break that nobody sees.

*Also asked as: "What happens if the worker is unavailable?"*

</details>

**App Service, Container Apps or AKS: how do you decide, and when would you use each?**
<details><summary>Answer</summary>

App Service is for a normal web app or API. Container Apps is for several containers without cluster work, and AKS is for teams that need full control of Kubernetes.

I start with the smallest one that meets the needs. One website with two copies gains nothing from a cluster. When services must scale alone, follow a queue or go to zero, I move to Container Apps. I take AKS when a tool needs the Kubernetes API, such as an operator or a DaemonSet.

What decides is often the team. AKS needs people for versions, nodes and add-ons. The limit of the two simpler ones: you can't change what the platform hides.

*Also asked as: "Azure Container Apps vs AKS vs Azure App Service: when to use which?" · "How would you decide between AKS, App Service and Container Apps?"*

</details>

**Azure Container Apps or Azure App Service: what's the difference?**
<details><summary>Answer</summary>

Container Apps runs containers that scale by events and can go down to zero. App Service runs web apps and APIs, from plain code or an image, on machines that you pay per hour.

I take Container Apps for several services and for queue workers. Each one gets its own scale rule, and revisions split the traffic by percent. I take App Service for one or two web apps. The team uploads code, and Azure patches the runtime.

What decides: does something need to scale alone, or follow a queue down to zero? Then it's Container Apps. The price is that we build and patch images.

*Also asked as: "Azure Container Apps vs Azure App Service?"*

</details>

**Why would you choose Azure Container Apps and not AKS?**
<details><summary>Answer</summary>

Because we want to run containers, and nobody wants to look after a cluster. Azure runs the Kubernetes below, and we bring the image and the scale rule.

HTTPS, revisions, traffic split and scaling to zero are there from the start. With AKS, a team plans versions, nodes, add-ons and spare room for upgrades.

I change to AKS when a tool needs the Kubernetes API, for example an operator or a DaemonSet. The limit of Container Apps: there is no `kubectl` for our own Kubernetes objects.

*Also asked as: "Why would you choose Azure Container Apps instead of AKS?"*

</details>

**How does networking work in Azure Container Apps?**
<details><summary>Answer</summary>

The apps live in an environment, and the environment stands in a virtual network. Apps in the same environment call each other by name.

Each app has an ingress setting. External means that callers from outside the environment can reach it. Internal means that only apps in the same environment can. A worker that reads a queue needs no ingress at all.

For a private system, I create the environment in my own network and make it internal. Then it has no public address, and it reaches databases through private endpoints. Front Door or API Management stands in front.

The limit: I choose the network when I create the environment. To change it later, I build a new environment.

*Also asked as: "How does networking work in Container Apps?"*

</details>

**AKS and Azure Container Apps: what is the difference?**
<details><summary>Answer</summary>

AKS gives you a whole Kubernetes cluster with its API, and you look after it. Container Apps also runs on Kubernetes, but Azure hides the cluster, and you only bring the image and the scale rule.

With AKS, I can use operators, DaemonSets, special nodes and my own network rules. I also plan upgrades and add-ons, and AKS Automatic takes only a part of this work. With Container Apps, HTTPS, scaling to zero and traffic split are there from the start. In the Consumption plan, I pay for running copies, not for nodes.

What decides: a real need for the Kubernetes API, and people who run a cluster. Without both, I take Container Apps.

*Also asked as: "What is the difference between AKS and Container Apps?"*

</details>

**Azure Container Apps or Azure Functions?**
<details><summary>Answer</summary>

Container Apps runs whole services in containers, such as an API or a worker that is always busy. Functions runs small pieces of code when an event comes, with ready triggers and bindings.

I take Functions for a timer, a new file or a few lines for each message. Azure connects the event, and I write only the code. I take Container Apps when the service needs special system packages, or when I want full control of the process.

Both can scale from a queue and go to zero, so that doesn't decide. What decides is the shape: small event code or a complete service. You can also have both, because Functions can run inside Container Apps.

*Also asked as: "Container Apps vs Functions?"*

</details>

**What is AWS Fargate?**
<details><summary>Answer</summary>

AWS Fargate runs containers without servers that you manage. You give the image, CPU and memory to ECS or EKS, and AWS brings the machine and patches it.

So nobody chooses server types or adds nodes to a cluster. You pay for the CPU and memory of running tasks, not for empty machines. Each task has its own wall and shares no kernel with others. On Azure, Container Apps is the nearest thing.

The limit: you can't touch the machine below. On EKS, Fargate has no DaemonSets, no GPU and no privileged containers. For these needs, I take EC2 machines.

*Also asked as: "What is Fargate?"*

</details>

### Design

**How do you design microservices on Container Apps?**
<details><summary>Answer</summary>

I cut by business task, not by table: orders, stock, delivery, messages. Each has its own app, image, identity and data. Front Door is the only public entrance. Calls that need an answer go by HTTP inside. Everything else goes through Service Bus. APIs have at least two copies, workers scale from their queue. One pipeline for each service, so that teams don't wait for each other.

</details>

**How do you make it highly available?**
<details><summary>Answer</summary>

Four layers. Copies: at least two or three, with correct probes. Zones: zone redundancy when the environment is created. Dependencies: SQL, Service Bus and the registry must survive a zone as well. Region: a second environment from the same Bicep, with Front Door in front. Then I test it: stop copies, block SQL, and look at what the customer sees.

*Also asked as: "A highly available Container Apps solution: how do you design it?" · "How would you design highly available Container Apps?"*

</details>

**How do you handle failures between services?**
<details><summary>Answer</summary>

Each call has a timeout, a few retries with growing waits, and a circuit breaker that stops calling a sick service. In .NET, I use the standard resilience handler for `HttpClient`. Container Apps also has resiliency rules in the platform, but they're in preview as of December 2026. Slow steps go to a queue, and each step is safe to repeat.

</details>

**What does the production architecture look like?**
<details><summary>Answer</summary>

Front Door with WAF, then an internal, zone-redundant environment. Inside are public APIs, internal APIs and workers. Service Bus sits between them, Redis and Azure SQL behind them, all with private endpoints. Each app has a managed identity. Images come from our own registry. Logs and traces go to one workspace. A new version is a new revision, first with 10% of the traffic.

</details>

**Can I run a database in Container Apps?**
<details><summary>Answer</summary>

I don't for production. Copies come and go, and the local disk goes with them. You can mount Azure Files, but a database needs fast disks, backups and a safe failover. Azure SQL or PostgreSQL as a service gives you that. For a test environment, a small database in a container is fine.

</details>

### Security and operations

**How do you connect to Azure SQL?**
<details><summary>Answer</summary>

The app has a user-assigned managed identity, and SQL knows it as a user with small rights. The connection string holds the server name, not a password. SQL has a private endpoint, and the environment sits in the same or a connected network. If it fails, I test in this order: DNS name, port 1433, then the login.

</details>

**How do you secure Container Apps?**
<details><summary>Answer</summary>

From outside to inside. The environment is internal, so it has no public address, and Front Door with WAF stands in front. Only the APIs that must be reached get an external ingress. All others stay internal.

Then the inside. Each app has its own managed identity with few rights, and real secrets are in Key Vault. SQL, Key Vault and the registry have private endpoints.

Images come only from our own registry, and are scanned for known weaknesses. The user's token is still checked in the code, because a private network doesn't know who may see which order. The point to remember: internal or external is fixed when you create the environment.

*Also asked as: "How do you secure an Azure Container Apps architecture?"*

</details>

**Where do secrets live?**
<details><summary>Answer</summary>

The best secret is none, so managed identity first. Real secrets are in Key Vault. The app has a reference, and the container sees an environment variable. If the reference has no version, a new value arrives within 30 minutes, and the revision restarts. A secret that you typed directly into the app needs a new revision or a restart.

*Also asked as: "How would you store secrets in Azure Container Apps?"*

</details>

**How do you deploy with a pipeline?**
<details><summary>Answer</summary>

Build the image once, scan it, push it with a unique tag such as the commit number. Never `latest`, because then nobody knows what runs. Bicep creates the environment. The pipeline updates the image, which makes a new revision with 0% traffic. After a test it gets 10%, then all. The same image goes through test and production.

*Also asked as: "How would you deploy Container Apps using CI/CD?"*

</details>

**What is traffic splitting in Container Apps?**
<details><summary>Answer</summary>

Traffic splitting sends a part of the requests to one version and the rest to another, by percent. In Container Apps, the versions are revisions, for example 90% to the old one and 10% to the new one.

I use it for a canary release, where few customers see the new version first. It's also the quick way back, because I only set the old revision to 100% again. The app must be in multiple revision mode, and all shares together must be 100%.

The limit: it works only for requests that come through the ingress. A worker that reads a queue has no share, so both versions read the same messages.

*Also asked as: "What is traffic splitting?"*

</details>

**Blue-green deployment using Container Apps: how do you implement it?**
<details><summary>Answer</summary>

I run two versions side by side: blue serves all customers, and green is the new one without traffic. I test green, then switch all traffic to it, and blue stays ready for the way back.

In Container Apps, each version is a revision. I switch on multiple revision mode and deploy green with 0%. A label gives green its own address, so the pipeline can test it there. Then I move the traffic from blue to green. If errors rise, one command moves it back.

The limit is the database. A change must work with both versions, or the way back is closed.

*Also asked as: "How do you implement blue-green deployment?"*

</details>

**How do you implement a canary deployment in Container Apps?**
<details><summary>Answer</summary>

I send a small part of the traffic to the new version, for example 10%, and compare it with the old one. If it's as good, I raise the share step by step, and if not, I go back to 0%.

In Container Apps, both versions are revisions in multiple revision mode, and traffic weights set the shares. I compare errors and response times in the same minutes, because the load changes over the day. The rule for going back is written before the release, and the pipeline follows it.

The limit: a canary needs enough traffic. With a few requests an hour, 10% says nothing. Then blue-green with a good test is better.

*Also asked as: "How would you implement a canary deployment?"*

</details>

**How do you monitor it?**
<details><summary>Answer</summary>

OpenTelemetry in the code, so that one order can be followed through all services. Console and system logs go to Log Analytics. For APIs, I alert on error rate and response time. For workers, on the age of the oldest message. And I watch the number of copies next to its maximum: at the maximum for ten minutes means that something is wrong.

</details>

**What does a container app cost when it's idle?**
<details><summary>Answer</summary>

With zero copies: nothing for CPU and memory. With a minimum of one or more: a lower idle price, when all copies are at the minimum and do no work. On a Dedicated profile, I pay for the machine, full or empty. A private endpoint for the environment also has an extra charge. Logs are the forgotten part. A chatty app can cost more in logs than in CPU.

</details>

**When would you NOT choose Container Apps?**
<details><summary>Answer</summary>

When something needs the Kubernetes API, an operator, a DaemonSet or a privileged container. When the company has a good AKS platform already, because a second home only adds work. When it's one simple web app without a container. And when a call must stay open for more than 240 seconds.

*Also asked as: "When would you not choose Azure Container Apps?"*

</details>

## Say it in an interview

**1. "Why Container Apps and not AKS?"**

> "I start with the needs. Eleven services, each scales alone, workers follow queues, canary releases, private calls. Container Apps does all of it. AKS does it too, but it also brings a cluster. AKS Automatic makes that smaller, but the team must still know Kubernetes. We have two platform engineers and no night shift. So the smaller answer wins. What we lose is the Kubernetes API, and today nothing needs it. I'd move when a tool comes as an operator, or when we have a platform team and so many services that full nodes are cheaper."

**2. "Why not simply App Service?"**

> "For one web app, I would take App Service. No image, slots, and it's done. Here we have eleven services with different rhythms. In one plan, they'd share machines and grow together. In eleven plans, we'd pay for at least 22 machines to have two each. The workers should also follow their queue and go to zero at night. Container Apps gives me both. The price is that we build and patch images. For a team that has no containers yet, I'd weigh this point more."

**3. "How do you release without risk?"**

> "Each release is a new revision next to the old one. First it gets no traffic, and the pipeline tests it through its own address. Then 10% of the customers go there. We compare error rate and response time with the old version, at the same time and under the same load. If it's as good, we go to 50 and 100. If not, one command sends everybody back in seconds. Two things need care: the database change must fit both versions, and queue workers can't be split by percent."

## Check your understanding

**1. A nightly import runs 25 minutes and needs a Python tool with system packages. App, job or function?**
<details><summary>Answer</summary>

A Container Apps job with a timetable. The tool goes into the image, the run has an end, and a failed run can be tried again. An app would run all day for nothing. A function would need the packages, which code-only Flex apps can't install.

</details>

**2. `products-api` shows 30 copies on a quiet morning with 300 requests a second. CPU is at 5%. What happened?**
<details><summary>Answer</summary>

The HTTP rule has the default target of 10. 300 ÷ 10 = 30 copies. Test how much one copy can take, and set the target to about 70% of it. Then about 5 copies are enough.

</details>

**3. The security team wants two companies' systems on the platform, and they must never reach each other. One environment with internal ingress?**
<details><summary>Answer</summary>

No. Apps in one environment share a network and can call each other. Take two environments, with own subnets and identities. If the law asks for own machines too, add Dedicated workload profiles.

</details>

**4. A monitoring vendor delivers its agent as a DaemonSet. The team is on Container Apps. What now?**
<details><summary>Answer</summary>

A DaemonSet needs nodes that you control, so it can't run here. Ask first if the vendor has a sidecar or OpenTelemetry version. That usually solves it. Don't move eleven services to AKS because of one agent.

</details>

**5. The canary with 10% has the same error rate, but the stock numbers are wrong since the release. How can that be?**
<details><summary>Answer</summary>

Look at the worker. Traffic percentages don't work for queues. The new revision of `stock-worker` reads messages from its first second, next to the old one. Test workers with a separate queue, or make sure that both versions understand the same messages.

</details>

## Key takeaways

- Container Apps is for **several containers without a cluster**. AKS is for teams that need the Kubernetes API and can run it.
- Scale from the **right number**: requests for APIs, messages for workers.
- The default HTTP target of 10 means **10 requests a second for one copy**. Test and change it.
- **Internal environment and zone redundancy are fixed at creation.** Decide on day one.
- Revisions give canary releases for HTTP, but **not for queue workers**.
- Container Instances is a building block, not a home for a service.

## What next?

If the image itself is your weak point, go on with [Docker](#why-docker). If the interviewer stays on "why not Kubernetes?", read [Kubernetes: AKS and EKS](#why-kubernetes). All choices on one page are in [the duels](#why-cheatsheet).

## Sources

- Microsoft Learn, [Container Apps compared with other options](https://learn.microsoft.com/en-us/azure/container-apps/compare-options): what each rival is made for
- Microsoft Learn, [Scaling](https://learn.microsoft.com/en-us/azure/container-apps/scale-app): defaults, the 15-second rule, steps, 30 and 300 seconds
- Microsoft Learn, [Environments](https://learn.microsoft.com/en-us/azure/container-apps/environment), [networking](https://learn.microsoft.com/en-us/azure/container-apps/networking) and [ingress](https://learn.microsoft.com/en-us/azure/container-apps/ingress-overview): the fence, subnet size, 240 seconds
- Microsoft Learn, [Revisions](https://learn.microsoft.com/en-us/azure/container-apps/revisions) and [traffic splitting](https://learn.microsoft.com/en-us/azure/container-apps/traffic-splitting): modes, labels, percentages
- Microsoft Learn, [Reliability in Container Apps](https://learn.microsoft.com/en-us/azure/reliability/reliability-container-apps): zones, at least two copies, about 30 seconds
- Microsoft Learn, [Containers](https://learn.microsoft.com/en-us/azure/container-apps/containers), [workload profiles](https://learn.microsoft.com/en-us/azure/container-apps/workload-profiles-overview) and [quotas](https://learn.microsoft.com/en-us/azure/container-apps/quotas): sizes, no privileged containers, core limits
- Microsoft Learn, [Jobs](https://learn.microsoft.com/en-us/azure/container-apps/jobs), [Dapr](https://learn.microsoft.com/en-us/azure/container-apps/dapr-overview), [secrets](https://learn.microsoft.com/en-us/azure/container-apps/manage-secrets), [life of a container](https://learn.microsoft.com/en-us/azure/container-apps/application-lifecycle-management) and [troubleshooting](https://learn.microsoft.com/en-us/azure/container-apps/troubleshooting)
- Microsoft Learn, [Billing](https://learn.microsoft.com/en-us/azure/container-apps/billing): seconds, requests, idle price
- Microsoft Learn, [Resiliency rules](https://learn.microsoft.com/en-us/azure/container-apps/service-discovery-resiliency) (preview) and [Functions on Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/functions-overview)
- Microsoft Learn, [Container Instances](https://learn.microsoft.com/en-us/azure/container-instances/container-instances-overview) and [its questions page](https://learn.microsoft.com/en-us/azure/container-instances/container-instances-faq): changing address, sizes. [NGroups](https://learn.microsoft.com/en-us/azure/container-instances/container-instance-ngroups/container-instances-about-ngroups) (preview): many equal groups
- Microsoft Learn, [AKS tiers](https://learn.microsoft.com/en-us/azure/aks/free-standard-pricing-tiers), [AKS Automatic](https://learn.microsoft.com/en-us/azure/aks/intro-aks-automatic), [App Service limits](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/azure-subscription-service-limits), [Functions hosting](https://learn.microsoft.com/en-us/azure/azure-functions/functions-scale): the numbers of the rivals
- AWS, [Fargate task sizes](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/fargate-tasks-services.html), [service auto scaling](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/service-auto-scaling.html), [Fargate Spot](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/fargate-capacity-providers.html), [ECS Express Mode](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/express-service-overview.html), [App Runner change](https://docs.aws.amazon.com/apprunner/latest/dg/apprunner-availability-change.html)
- Mango Basket, its services and the load-test numbers are invented.
- Microsoft Learn, [Manage secrets in Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/manage-secrets): a secret change needs a new revision or a restart
