---
title: Ch 4 · Docker, and why not a virtual machine
track: Why This Service?
date: 2026-12-25
summary: Images, containers and registries, and the reasons behind each choice. Container or virtual machine, volume or bind mount, Compose or an orchestrator, and which registry. With a calm way through the failures that interviewers ask about.
---

Docker questions sound easy, and that's the trap. Everybody can say "an image is a template". Then the interviewer asks why your image has 1.5 GB, or why it works on your laptop only. This page gives you the reasons, and an order for finding each problem.

## Learning objectives

After reading this page, you'll be able to:

- Explain image, container, layer and registry without jargon
- Choose between a container and a virtual machine, with reasons
- Make a 1.5 GB image small, in the right order
- Decide where data lives: volume, bind mount or a managed service
- Find out why containers don't reach each other, or restart again and again
- Compare Azure Container Registry, Docker Hub and Amazon ECR

## In short

**Choose containers** when the same package must run in the same way on a laptop, in test and in production. They fit services that change often and scale alone.

**Don't choose them** when an app needs a full operating system of its own, or when a platform already runs your plain code well.

Docker builds an image: your app with everything it needs. A container is one running copy of it. A registry stores the images. Docker runs containers on one machine. For many machines, you need a platform such as Container Apps or Kubernetes.

## The story

Monday, 9:40. Rohan is proud. The new delivery slot service runs on the laptop. Rohan sends it to the test environment, and it dies after two seconds.

"But it works on my machine," says Rohan.

Ritu doesn't laugh. "What does your machine have that test doesn't?"

They make a list. A different .NET version. A font for the PDF. A setting that Rohan wrote in a personal profile in May and forgot.

"So your laptop is part of the app," says Ritu. "Nobody told the test server."

They put the service in an image. On Tuesday it runs in test. On Wednesday, Suresh, who is on call, asks a question. "Why does it take more than a minute to start a new copy?"

Kavita looks at the image. 1.5 GB. "You packed the compiler."

"Is that bad? It's only disk."

"During the festival sale, we start 80 copies in a few minutes. Each machine must download your compiler first. And an attacker who gets in will find a full toolbox."

Rohan makes it small. By Thursday it has 220 MB and starts in 12 seconds. Now Rohan is a fan. Divya, the product owner, hears about it over lunch.

"So a container is a small virtual machine?" asks Divya.

"No," says Rohan, very fast.

Kavita puts down the cup. "Good. Then explain the difference. And if it's so much lighter, why does the company still pay for virtual machines?"

(Mango Basket is invented, and the numbers are numbers of the story.)

## What it is

Docker is a tool that packs an application together with its runtime, libraries and files. The package is called an **image**. When you start it, you get a **container**: a normal process on the machine, with walls around it.

Think of a **lunch box**. You pack it at home, and it's the same lunch at school, in the office or on a train. Nobody there needs your kitchen.

The comparison stops fitting in two places. You can open the same box a hundred times at once, because an image makes many containers. And the box isn't a full wall: all containers on a machine use the same operating system core, the **kernel**.

This is the way of one version, from code to running copies:

```mermaid
flowchart TB
  C["Code and Dockerfile"] --> B["Build in the pipeline"]
  B --> I["Image slots-api 1.8.2<br/>never changes"]
  I --> S["Scan for known holes"]
  S --> R["Registry"]
  R --> T["Test<br/>same image, test settings"]
  R --> P["Production<br/>same image, production settings"]
  P --> P1["Container 1"]
  P --> P2["Container 2"]
```

Look at the middle. There is **one** image for all environments. Only the settings are different.

Why do teams use it?

- **The same everywhere.** The runtime travels with the app.
- **Quick start.** No operating system has to boot.
- **Separate.** Two services with different .NET versions live on one machine.
- **Easy to go back.** The last version is still in the registry.

## Words you need

These words come up in every Docker interview.

| Word | Simple meaning |
|---|---|
| Image | The package: app, runtime, libraries. Read-only |
| Container | One running copy of an image |
| Dockerfile | The recipe that builds an image, step by step |
| Layer | The result of one step. Layers are shared and cached |
| Tag | The name of a version, such as `1.8.2`. It can be moved to another image |
| Digest | The fingerprint of an image. It never changes |
| Registry | The store for images |
| Volume | Storage that Docker manages, outside the container |
| Bind mount | A folder of the machine, shown inside the container |
| Host | The machine on which the containers run |
| Compose | One file that starts several containers together on one machine |
| Orchestrator | Software that runs containers on many machines, such as Kubernetes |

## The parts and settings

This Dockerfile builds `slots-api` in two stages. The first stage has the tools, and the second has only the result.

```dockerfile
# stage 1: build, with the big SDK
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY Slots.Api.csproj .
RUN dotnet restore
COPY . .
RUN dotnet publish -c Release -o /out --no-restore

# stage 2: run, with the small runtime
FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /out .
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "Slots.Api.dll"]
```

Each line has a reason:

| Part | What it does | For Mango Basket |
|---|---|---|
| Two `FROM` lines | A **multi-stage build**: compiler and source stay in stage 1 | Every service |
| Project file first, code later | The packages are downloaded again only when they change | Saves minutes in the pipeline |
| `USER $APP_UID` | Runs as the user `app`, not as root | Always |
| Port 8080 | The default port of .NET images since .NET 8. Before, it was 80 | Kept |
| `.dockerignore` | Keeps `.git`, `bin`, `obj` and local secrets out of the build | In every repository |
| Tag | Names the version | Commit number, never only `latest` |
| CPU and memory limit | Without one, a container may take all of the machine | Always set |
| Restart policy | `no` is the default. Others: `on-failure`, `always`, `unless-stopped` | Only for local tests. In production, the platform does it |

These two commands build it and run it with limits:

```bash
docker build -t slots-api:1.8.2 .
docker run -d --name slots -p 8000:8080 \
  --memory 512m --cpus 0.5 \
  -e ASPNETCORE_ENVIRONMENT=Development slots-api:1.8.2
```

`-p 8000:8080` means: port 8000 on the laptop goes to port 8080 in the container.

## The screens you should know

In the portal, look at the registry with its repositories and tags, its access settings, and the place where an app picks its image.

<!-- shots:start -->

**Container Registry.** Create container registry form with the SKU choice.

<img src="shots/acr-create.webp" width="1156" height="984" loading="lazy" alt="Container Registry: Create container registry form with the SKU choice.">

- **SKU**: Premium is needed for geo-replication and private endpoints.
- **Registry name**: becomes the login server ending in azurecr.io.
- **Networking**: tab where public access is limited.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/35d041da01bcd2bf1210adb0046f411ec20abeb3/articles/container-registry/media/container-registry-get-started-portal/qs-portal-03.png">source</a>, 2020, made smaller. The portal changes over time.</p>

**Container Registry.** Panel that adds a replica of the registry in another region.

<img src="shots/acr-geo-replication.webp" width="1140" height="538" loading="lazy" alt="Container Registry: Panel that adds a replica of the registry in another region.">

- **Replications**: copies images close to clusters in other regions.
- **Location**: region that gets its own replica.
- **Availability zones**: replica survives the loss of one zone.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/35d041da01bcd2bf1210adb0046f411ec20abeb3/articles/container-registry/media/zone-redundancy/enable-availability-zones-replication-portal.png">source</a>, 2023, made smaller. The portal changes over time.</p>

<!-- shots:end -->

## Make a big image small

The interviewer says: "Your image has 1.5 GB. What do you do?" Don't start with tricks. Look first.

1. **Measure.** `docker history slots-api:1.8.2` shows the size of each layer. One or two layers usually have most of it.
2. **Take the SDK out.** A multi-stage build is the biggest step. The compiler, the source and the package cache stay behind.
3. **Choose a smaller base.** The normal `aspnet` image is a good start. The *chiseled* variant, a cut-down Ubuntu, has no shell and no package manager.
4. **Shrink what you copy.** Use `.dockerignore`. No test files, no `node_modules`, no logs.
5. **Clean in the same step.** Each `RUN` makes a layer. If you delete a file in a later step, it's hidden, but still in the image.
6. **Then the app itself.** Trimming and native compilation make .NET smaller, but not every library works with them.

This is what each step brought at Mango Basket (story numbers):

| Step | Size | Start of a new copy |
|---|---|---|
| SDK image with everything | 1,500 MB | 70 seconds |
| Multi-stage with `aspnet` | 260 MB | 15 seconds |
| `.dockerignore`, no test files | 220 MB | 12 seconds |
| Chiseled base | 130 MB | 9 seconds |

The team stopped at 220 MB. Suresh wanted a shell for the first months. That's a fair trade-off, and it's good to say so.

Two small facts decide about the smallest images. They're made for apps without language and time-zone data. If your app needs dates in Indian time or sorted Hindi names, take the variant with `extra` in its name.

More about base images is in [hosting .NET](#net-hosting-aot).

> **Mini-challenge:** a Dockerfile has `COPY . .` as its first step and `RUN dotnet restore` as its second. The image is correct. What's the problem?

<details><summary>Answer</summary>

Every change of any file makes the copy step new. All later steps then run again, so all packages are downloaded for each build. Copy the project file first, restore, and copy the code afterwards. Now a code change uses the cached packages.

</details>

## Where data lives

A container has a thin writable layer on top of the image. **When the container is deleted, this layer is deleted too.** A restart keeps it, a new container doesn't have it.

So data that matters must live outside:

| | Volume | Bind mount | Managed service |
|---|---|---|---|
| Who looks after it | Docker | You, with a folder on the machine | The cloud |
| Depends on the machine's folders | No | Yes | No |
| Good for | Data of a container on one machine | Source code and settings while you develop | Production data |
| Risk | Is lost with the machine if you have no backup | The container can change files of the machine | Costs more, less control |
| For Mango Basket | Local test database | Live code on the laptop | Azure SQL, Blob Storage, Redis |

**Volume or bind mount for a production database?** Between these two, the volume. Docker manages it, it doesn't depend on a folder path, and it's easier to back up. But the better answer goes one step further: not in a plain container at all. A managed database brings backups, patches and failover. A volume brings only a disk.

A container that keeps nothing important inside is called **stateless**. You can delete it and start another one, and nobody notices. `slots-api` is stateless. A database is **stateful**: its data must survive.

There's a third kind of mount, `tmpfs`. It lives in memory and is gone after the stop. It fits short secrets and temporary files.

## How containers talk to each other

Docker has several kinds of network. Three come up in interviews.

| Network | What it means | When |
|---|---|---|
| **Bridge** | A private network on one machine. The default | Nearly always |
| **Host** | The container uses the network of the machine directly. No own IP address, and `-p` has no effect | Very many ports, highest speed, network tools |
| **None** | No network, only the container itself | A job that must not talk to anybody |

One detail decides most problems. On a bridge network that **you** create, containers find each other **by name**. On the *default* bridge, they only have IP addresses. So always create your own.

```bash
docker rm -f slots        # the copy from before, its name must be free
docker network create shop
docker run -d --name slots --network shop slots-api:1.8.2
docker run -d --name orders --network shop \
  -e Slots__Url=http://slots:8080 orders-api:2.4.0
```

The next picture shows the mistake that nearly everybody makes once: `localhost`.

```mermaid
sequenceDiagram
  participant O as Container orders
  participant D as Docker DNS in network shop
  participant S as Container slots
  O->>O: Call localhost 8080
  Note over O: Wrong, this is orders itself
  O->>D: Who is slots
  D-->>O: The address of slots
  O->>S: GET /slots on port 8080
  S-->>O: 200 with free times
```

When should you use host networking? Rarely. It removes one step of address translation, so it's a bit faster. But you lose the network wall, and two containers can't use the same port. A monitoring agent that must see the machine's traffic is a good case. A web API isn't.

Across many machines, none of this is enough. There, the platform gives each service a name and spreads the calls. See [networking in Kubernetes](#k8s-networking).

## Why this one, and not that one

First the big question, container or virtual machine, together with the smaller rival "just the code". Facts as of December 2026. Limits change, so check them.

| | Container | Virtual machine | Plain code on a platform |
|---|---|---|---|
| What's inside | App, runtime, libraries | A full operating system and the app | Only your app |
| Kernel | Shared with the host | Its own | Not your topic |
| Wall between neighbours | Good, but thinner | Strong | The platform's |
| Start | Usually seconds | Usually minutes | Depends on the platform |
| Operating systems | Must fit the host's kernel | Nearly any | The platform's list |
| Who patches the system | You, with a new base image | You, in each machine | The platform |
| How you update | Replace it with a new one | Usually change it in place | Upload a new version |
| Good for | Services that change often | Old software, special systems, strong walls | One web app or function |

### A container or a virtual machine?

**For `slots-api`: a container.** The team releases it several times a week, and it needs 2 copies in the morning and 20 in the evening.

What decides:

- **What must start.** A virtual machine boots an operating system. A container starts a process. For quick scaling, that's the difference between minutes and seconds.
- **What you carry.** Ten virtual machines mean ten systems to patch. Ten containers can share one machine and one kernel.
- **The wall.** Containers share the kernel. If you run code of strangers, or two companies that compete, a virtual machine is the safer wall. Microsoft's own comparison says the same.

You pay for the machine in both cases. Containers fill it better, because small services share it. The risk moves too: many small images need a process for updates.

**I'd change my mind when** the software needs its own kernel or a driver, or comes as an installer from 2012. Also when a rule asks for separate machines. The two also work together: most containers in the cloud run on virtual machines.

### Docker or plain code?

**For the eleven services: images. For one simple web app on App Service: plain code.**

What decides:

- With code, Azure patches the .NET runtime. With an image, **you** do. A forgotten base image is an old hole in production.
- With an image, you choose each library and font. With code, you take what the platform has.
- An image runs on Container Apps, AKS, App Service and AWS. That makes a later move easier.

The money for the hosting is about the same. The extra price of images is the work: a registry, a scan and a monthly rebuild.

**I'd change my mind when** the app needs a system package, or when the company has decided for one container platform. See [App Service](#why-app-service).

### Docker Compose or an orchestrator?

**On the laptop: Compose. In production: a platform.**

Compose starts many containers with one file. It's perfect for "the API, a database and Redis on my machine". But Compose works for one machine. If this machine dies, everything is gone.

An orchestrator watches many machines. It replaces dead copies, spreads the load, scales and rolls out versions. Container Apps and Amazon ECS do this with little work. Kubernetes does it with the most control.

Compose costs nothing extra, but you're the night shift. A platform costs money, and it's awake.

**I'd change my mind when** it's a small internal tool that may be down for an hour. One machine with Compose and a restart policy is honest and cheap. For customers, never. The next step is [Container Apps](#why-container-apps) or [Kubernetes](#why-kubernetes).

### Azure Container Registry, Docker Hub or Amazon ECR?

**For Mango Basket on Azure: Azure Container Registry (ACR).** The registry should be near the place where the containers run.

These are the facts that matter:

| | ACR | Docker Hub | Amazon ECR |
|---|---|---|---|
| Made for | Private images in Azure | Sharing images with the world, private ones too | Private images in AWS |
| Sign-in without password | Managed identity | An account with a token | IAM role |
| Pull limit | By service tier | 100 per 6 hours for each address without login, 200 with a free account, none with a paid one | Requests per second, far above normal use |
| Only through the private network | Yes, in Premium | No | Yes, with VPC endpoints |
| Copies in other regions | Geo-replication, in Premium | Not your topic | Replication rules |
| Scan for holes | With Microsoft Defender | Its own offer | Basic scan, or continuous scan with Amazon Inspector |
| Cache for public images | Artifact cache, all tiers | It's the source | Pull through cache |

The deciding point is the sign-in. With ACR, `slots-api` gets the role to pull images, and no password exists. The other point is the limit. A cluster behind one address can use up 100 pulls in a few minutes, and then nothing starts.

You pay ACR per day for the tier and for extra storage, ECR for stored and moved data, and Docker Hub per user in paid plans.

**I'd change my mind when** we publish an open-source tool: then Docker Hub, because everybody looks there. If the containers run on AWS: ECR. Each cloud's own registry wins at home.

> **Mini-challenge:** the cluster pulls `redis:8` straight from Docker Hub. It has worked for a year. Why change it?

<details><summary>Answer</summary>

Two risks. The pull limit can block you on the day when many machines start, and that's the busiest day. And a tag can move: tomorrow `redis:8` may be a different image. Pull it through the cache of your own registry, scan it, and use a fixed version or the digest.

</details>

## The same job on AWS

Docker is the same on both clouds. Only the places around it have other names.

| Job | Azure | AWS | Same or different |
|---|---|---|---|
| Store images | Azure Container Registry | Amazon ECR | Same idea. ACR has tiers, ECR has none |
| Right to pull | Managed identity with a pull role | IAM role | Same idea |
| Clean up old images | A scheduled purge task (preview) | Lifecycle rules | ECR has it as a simple rule |
| Run without machines | Container Apps | ECS with Fargate | Similar |
| Run with Kubernetes | AKS | EKS | Similar |
| Scan | Defender for Containers | ECR scan, Amazon Inspector | Different products |

The surprise for many: in ECR, each image name is its own **repository**, and you create it before the first push or prepare a template for it. In ACR, it appears by itself with the push. So a pipeline that worked with ACR can fail at the first push to ECR.

When EKS starts a pod, the machine pulls the image from ECR with its IAM role. If that role is missing, you see `ImagePullBackOff`: Kubernetes tried, failed, and waits before the next try.

## When it breaks

**What if it works on the laptop, but not in Docker?**
- *First look:* `docker ps -a` for the state, and `docker logs slots` for the reason. Most answers are in the first ten lines.
- *First action:* compare in this order: settings, addresses, ports, files, system.
- *Lasting repair:* depends on the cause. The table shows the usual ones.

| Cause | Sign | Repair |
|---|---|---|
| `localhost` in a connection string | "Connection refused" | In a container, `localhost` is the container itself. Use the name of the other one |
| Setting is missing | Exception at the start | Pass it with `-e`, and check it when the app starts |
| Wrong port | Runs, but no answer | .NET listens on 8080, so map to 8080 |
| Upper and lower case | "File not found" | Linux sees `Logo.png` and `logo.png` as two files |
| Missing font or library | Error only at the PDF | Install it in the final stage |
| Other processor type | "exec format error" | Build for the target, for example `linux/amd64` |
| No right to write | "Permission denied" | The user `app` isn't root. Write to a mounted folder |

**What if two containers can't reach each other?**
- *First look:* `docker network inspect shop`. Are both in the list? This is the cause in most cases.
- *First action:* test from inside one of them, by name: `curl http://slots:8080/health`. If the image has no tools, start a helper in the same network.
- *Lasting repair:* go through four questions. Same network that you created? Name, not `localhost`? The inner port, not the published one? Does the app listen on all addresses, and not only on `127.0.0.1`?

**What if a container restarts again and again?**
- *First look:* the exit code and the logs of the last run.
- *First action:* stop the restarts, and start it once by hand to see the error.
- *Lasting repair:* the exit code shows the direction.

This command shows the two facts that you need:

```bash
docker inspect slots --format '{{.State.ExitCode}} {{.State.OOMKilled}}'
```

| Exit code | Meaning | Usual cause |
|---|---|---|
| 0 | It ended normally | The main process had nothing more to do |
| 1 | The app failed | Exception, missing setting |
| 127 | Command not found | Typing error in the start command |
| 137 | It was killed | Often too much memory. Then `OOMKilled` is `true`. If not, somebody killed it, or it didn't stop in time |
| 139 | Crash in native code | Wrong or broken library |

**What if a secret is in an image?**
- *First look:* where is the image, and who could pull it?
- *First action:* **change the secret now.** Deleting the line in the Dockerfile doesn't help. The old layer still has it.
- *Lasting repair:* secrets come at run time from a vault. For a password that only the build needs, use a build secret, not `ARG` or `ENV`. Both stay in the image.

**What if the machine's disk is full?**
- *First look:* `docker system df` shows images, containers, volumes and build cache.
- *First action:* `docker image prune` removes images without a name. Careful with volumes, because they hold data.
- *Lasting repair:* limit the size of the logs, and clean old images with a timetable.

**What if the pull fails with "too many requests"?**
- *First look:* the image name. Without a registry in front, it comes from Docker Hub.
- *First action:* sign in, or pull from your own registry.
- *Lasting repair:* a cache rule in ACR or ECR for all public images.

## Questions they really ask

### Basics

**What's the difference between an image and a container?**
<details><summary>Answer</summary>

An image is the package, and it never changes. A container is one running copy of it. From one image, I can start a hundred containers. Each one gets a thin writable layer of its own. When I delete the container, this layer is gone, and the image is still there. For a new version, I build a new image. I don't change a running container.

*Also asked as: "Docker container versus Docker image: what is the difference?" · "What is the difference between a Docker container and a Docker image?"*

</details>

**What does the Dockerfile do, and why does its order matter?**
<details><summary>Answer</summary>

It's the recipe of the image. The steps that change files make layers, and Docker keeps them in a cache. If one step changes, all steps after it run again. So things that rarely change come first: the base image, then the packages. The code comes last. The image is the same, but the build takes seconds, not minutes.

</details>

**Is the data in a container permanent?**
<details><summary>Answer</summary>

No. It survives a stop and a start of the same container. It doesn't survive when the container is deleted, and in the cloud that happens all the time. So files go to Blob Storage, sessions to Redis, and rows to a database. If I need a local folder that stays, I use a volume.

</details>

**What are Docker volumes?**
<details><summary>Answer</summary>

A Docker volume is storage that Docker manages outside the container. The data stays when the container is deleted, and a new container can use the same volume.

That's needed because the container's own layer is deleted together with it. I create a volume with a name and mount it to a folder in the container, for example for a local test database. Several containers can also share one volume.

The limit: a normal volume lives on one machine. If the disk of this machine is lost, the data is lost too, unless I have a backup. So in production, important data goes to a managed database or Blob Storage.

</details>

**What is the difference between a stateful and a stateless container?**
<details><summary>Answer</summary>

A stateless container keeps nothing important inside, so I can delete it and start another copy at any time. A stateful container has data that must survive, such as a database, so it needs storage outside the container.

Stateless copies are all the same. Each one can answer each request, so scaling is easy. An API is stateless when sessions live in Redis and files in Blob Storage. Stateful copies need a fixed place for their data, backups and a careful order at the start.

My rule: my own services are stateless, and the state goes to managed services. In Kubernetes, a StatefulSet is for the cases where that isn't possible.

*Also asked as: "What is a Stateful vs Stateless container?"*

</details>

**Do I need a Dockerfile for .NET?**
<details><summary>Answer</summary>

Not always. `dotnet publish /t:PublishContainer` builds an image directly from the project. That's good for simple services: no file to maintain, and it runs without root. I write a Dockerfile when I need system packages, more than one build tool, or full control of the steps.

</details>

**Is Docker the same as Kubernetes?**
<details><summary>Answer</summary>

No, they're neighbours. Docker builds images and runs containers on one machine. Kubernetes runs containers on many machines: it restarts, spreads, scales and updates them. Kubernetes can run Docker-built images, but it doesn't need Docker itself on the machines. For a few containers, I need neither a cluster nor my own machine: Container Apps is enough.

</details>

**Where should a container run?**
<details><summary>Answer</summary>

For most containers, a managed platform is the right place: Container Apps on Azure, or ECS with Fargate on AWS. I take Kubernetes only when we need its API and have people who run a cluster.

For one simple web app, App Service is enough. On a laptop or a small test server, Docker with Compose does the job. A single machine isn't enough for real customers, because everything stops when it fails.

What decides: how many services there are, how they scale, and who looks after the machines. The image stays the same everywhere. So I can start simple and move later, but the settings around the image must be written again.

*Also asked as: "Where should it run?" · "Where should the container run, on which platform?"*

</details>

**Docker bridge, host and none networking: what does each do, and when do you use host networking?**
<details><summary>Answer</summary>

Bridge gives containers a private network on one machine, host uses the network of the machine directly, and none gives no network at all. I use host only for special cases, such as a monitoring agent or very many ports.

Bridge is the default. With a port mapping such as `-p 8000:8080`, others can reach the container. On a bridge that I create myself, containers find each other by name. None fits a job that must not talk to anybody.

The limit of host: the network wall is gone, port mapping has no effect, and two containers can't use the same port. So a normal web API stays on bridge.

*Also asked as: "Explain Docker networking: bridge, host and none"*

</details>

### Settings and secrets

**How do you handle settings for each environment?**
<details><summary>Answer</summary>

One image for all environments, and the settings come from outside when it starts. Simple values are environment variables. In .NET, `ConnectionStrings__Shop` with two underscores replaces the value in `appsettings.json`. In Kubernetes, they come from a ConfigMap. If I built one image for each environment, I'd test one thing and ship another.

</details>

**Can you pass a whole settings file?**
<details><summary>Answer</summary>

Yes, I mount it when the container starts, read-only. For example `-v ./slots.json:/app/slots.json:ro`. In Kubernetes, a ConfigMap can appear as a file. In Compose, I write it under `volumes` or `configs`. The rule is the same: the file isn't part of the image, so I can change it without a new build.

</details>

**Where do passwords go?**
<details><summary>Answer</summary>

Never in the image. Anybody who can pull it can read every layer. The best password is none: a managed identity on Azure or a role on AWS. If I need one, it's in Key Vault or Secrets Manager, and the platform hands it over at the start. Even an environment variable is weaker than a vault, because `docker inspect` shows it.

</details>

### Security

**Why shouldn't a container run as root?**
<details><summary>Answer</summary>

Because of the day when somebody breaks in. As root, the attacker can change files, install tools and has a better chance to reach the machine. As a normal user, the damage is smaller. .NET images have the user `app` since .NET 8, so it's one line: `USER $APP_UID`. I also take away the rights that the app doesn't need.

</details>

**Why a private registry?**
<details><summary>Answer</summary>

Our images contain our code. So only our people and machines may pull them. A private registry also gives me a sign-in without passwords, a scan at each push, a history of versions and a short way to the containers. For public images, I use it as a cache, so that a limit or a change outside doesn't stop us.

</details>

**What is a private Docker registry?**
<details><summary>Answer</summary>

A private Docker registry is a store for images that only signed-in people and machines can use. Azure Container Registry and Amazon ECR are examples, and the pipeline pushes each new image there.

The servers pull the image from it when they start a container. They sign in with a managed identity or an IAM role, so no password is needed. The registry also keeps the old versions, which makes the way back easy.

The limit: private doesn't mean clean. An image that nobody changes still gets known holes over time. So I scan again and rebuild regularly.

</details>

**What is ECR, and where do you store images on AWS?**
<details><summary>Answer</summary>

In Amazon ECR, the Elastic Container Registry. It's the managed store for images on AWS, the twin of ACR. ECS and EKS pull from it with an IAM role, so no password is needed. It can scan images, copy them to other regions and delete old ones by rule. My pipeline pushes there after the tests, and only the pipeline may push.

</details>

**How do you keep images safe over time?**
<details><summary>Answer</summary>

An image that was clean in March has known holes in June, although nobody changed it. So I scan at the push and again regularly. I rebuild every service at least once a month with the newest base image, also without a code change. Small images help, because what isn't inside can't have a hole.

</details>

### Running and debugging

**How do you look into a running container?**
<details><summary>Answer</summary>

From outside to inside. `docker ps` for the state, `docker logs -f` for the messages, `docker stats` for CPU and memory. `docker inspect` shows settings, networks and mounts. Then `docker exec -it slots sh` opens a shell inside. If the image has no shell, I start a helper container in the same network. I only look. A repair by hand is lost with the next container.

</details>

**How do you check if the containers are running?**
<details><summary>Answer</summary>

I run `docker ps -a`, which shows all containers with their state, also the stopped ones. If one says "Exited", its exit code and `docker logs` tell me why.

The state "Up" only means that the process is alive. So I also call the health address of the app, because it can hang or listen on the wrong port. With Compose, `docker compose ps` shows the services of one project. A container in the state "Restarting" fails again and again.

In Kubernetes, the same first look is `kubectl get pods`. There, I read the column READY, not only the state Running.

*Also asked as: "Are containers running?"*

</details>

**If a container crashes, who sees it?**
<details><summary>Answer</summary>

It depends on where it runs. On one machine, the Docker engine sees that the process ended, and the restart policy decides. The default is: do nothing. In Kubernetes, an agent on each machine, the kubelet, sees it and starts it again. If the machine itself dies, only an orchestrator helps, because it starts new copies on another machine.

</details>

**What does a health check add?**
<details><summary>Answer</summary>

A process can run and still be useless, for example when it's stuck. A health check asks the app regularly. Docker alone only marks the container as unhealthy. In Compose, another service can wait until the database is healthy. Kubernetes ignores the health check of the Dockerfile and uses its own probes. So in production, I define probes on the platform.

</details>

**How do you get from a Dockerfile to a running service in EKS or AKS?**
<details><summary>Answer</summary>

The pipeline tests the code, builds the image, scans it and pushes it to ECR or ACR with the commit number as tag. The Deployment gets the new tag. The cluster pulls the image with its role, starts new pods, waits for the readiness probe, and then removes the old ones. If it goes wrong, I go back to the last tag. More in [Kubernetes](#why-kubernetes).

</details>

**What does Docker cost?**
<details><summary>Answer</summary>

The engine on Linux is open source. Docker Desktop needs a paid plan for professional use in bigger companies. As of December 2026, it's free under 250 employees and under 10 million US dollars of yearly revenue, both together. In the cloud, I pay for the registry and for the place where the containers run.

</details>

**Your .NET application works locally but fails inside Docker. How would you debug it?**
<details><summary>Answer</summary>

First I read the logs of the container and its exit code. They tell me if the app crashed, or if it runs and nobody can reach it. Then I compare the two worlds. Does a connection string say `localhost`? In a container, that's the container itself. Is a setting missing that lives only in my own profile? Does the app listen on all addresses and on the inner port? Does a file path have the wrong upper and lower case, because Linux cares about it?

I start the same image on my laptop with the same settings. If it fails there too, I can repair it in minutes. The lasting repair is to build and test the image in the pipeline, not on a laptop.

</details>

**What's the difference between a Docker volume and a bind mount, and which one would you choose for a production database?**
<details><summary>Answer</summary>

A volume is storage that Docker manages. A bind mount is a folder of the host that the container sees. A bind mount is good for live code on a laptop. It's a bad idea on a server, because it depends on the folders and rights of one machine.

For a production database, a volume is the better one of the two. But my first choice is neither. I take a managed database such as Azure SQL, because a volume gives me no backups, no patches and no failover.

</details>

## Say it in an interview

**1. "Why containers and not virtual machines?"**

> "Both separate applications, but at a different level. A virtual machine has its own operating system. A container is a process with walls, and it shares the kernel of the machine. So it starts in seconds, and many small services fit on one machine. For services that we release every week and scale every evening, that decides it. The price is a thinner wall. If I had to run code of strangers, or old software that needs its own system, I'd take a virtual machine. In the cloud, we normally use both, one on top of the other."

**2. "Your image has 1.5 GB. What do you do?"**

> "First I look where the size comes from, with docker history. In .NET, it's nearly always the SDK. So I use a multi-stage build: the first stage compiles, and the second has only the runtime and the published files. Then a docker ignore file, so that no test data goes in. Then I think about a chiseled base image. It's smaller and safer, but it has no shell, so the team must be ready to debug from outside. In our case, the start of a new copy went from 70 to 12 seconds. That was the real win, not the disk."

**3. "Why not run the production database in a container?"**

> "I could, with a volume, so that the data survives the container. But then I also own the backups, the patches, the failover and the restore test. A managed database such as Azure SQL does all that. For an online shop with 420,000 orders on a festival day, I don't want this work with two platform engineers. For local tests, I love a database in a container: every developer has a fresh one in a minute. I'd run one in production only if no managed service has the feature that we need."

## Check your understanding

**1. `orders-api` in a container calls `http://localhost:5001` to reach `slots-api` in another container. What happens?**
<details><summary>Answer</summary>

The call fails. `localhost` is the container of `orders-api` itself, and nothing listens there. Put both in one network that you created, and call `http://slots:8080`. Use the inner port, not the one that you published for the laptop.

</details>

**2. A developer deletes a 400 MB file in the last step of the Dockerfile. The image doesn't get smaller. Why?**
<details><summary>Answer</summary>

The file is in an earlier layer, and layers don't change. The last step only hides it. Delete it in the same `RUN` step that created it, or build in a first stage and copy only what you need.

</details>

**3. A container works for some hours, then stops with code 137. The logs show no error. What do you check first?**
<details><summary>Answer</summary>

Memory. Code 137 means that the process was killed, and `OOMKilled` tells you if the limit was the reason. Then look at the memory over time. If it grows without end, it's a leak, and a higher limit only moves the crash to the evening.

</details>

**4. Test and production run the "same" version `latest`, but behave differently. What went wrong?**
<details><summary>Answer</summary>

`latest` is only a name, and it moves with each push. The two environments pulled it on different days. Use a unique tag for each build, for example the commit number. Then move exactly this image from test to production.

</details>

**5. A partner wants to run their own scripts on your platform. The team suggests a container for each partner on a shared machine. What do you say?**
<details><summary>Answer</summary>

That's code of strangers, and containers share the kernel. A hole in it could open the way to the neighbours. Use a stronger wall: one small virtual machine for each partner, or a service that puts each container in its own one, such as Azure Container Instances. Add limits for network, CPU and time.

</details>

## Key takeaways

- An **image** is the package that never changes. A **container** is a running copy that may die at any time.
- **One image for all environments.** Settings and secrets come from outside.
- For a big image: measure, then a **multi-stage build**, then a smaller base.
- `localhost` in a container is **the container itself**. Use your own network, and names.
- Data that matters lives **outside**: in a volume on the laptop, in a managed service in production.
- Containers share the kernel. For a **strong wall**, take virtual machines.

## What next?

Now you have an image. Where should it run? Compare [Container Apps](#why-container-apps) with [Kubernetes: AKS and EKS](#why-kubernetes). For hands-on work with images and Compose, read [containers in depth](#k8s-containers). For settings and secrets in a cluster, see [secrets and configuration](#k8s-secrets-config).

## Sources

- Docker, [What is a container?](https://docs.docker.com/get-started/docker-overview/): image, container, registry
- Docker, [Multi-stage builds](https://docs.docker.com/build/building/multi-stage/), [build cache](https://docs.docker.com/build/cache/) and [best practices](https://docs.docker.com/build/building/best-practices/): stages, order, users, tags
- Docker, [Build secrets](https://docs.docker.com/build/building/secrets/): why build arguments and variables are wrong for secrets
- Docker, [Storage](https://docs.docker.com/engine/storage/), [volumes](https://docs.docker.com/engine/storage/volumes/) and [bind mounts](https://docs.docker.com/engine/storage/bind-mounts/): the writable layer and when to use which
- Docker, [Network drivers](https://docs.docker.com/engine/network/), [bridge](https://docs.docker.com/engine/network/drivers/bridge/), [host](https://docs.docker.com/engine/network/drivers/host/) and [none](https://docs.docker.com/engine/network/drivers/none/): names only on your own bridge, no `-p` on host
- Docker, [Restart policies](https://docs.docker.com/engine/containers/start-containers-automatically/), [limits for containers](https://docs.docker.com/engine/containers/resource_constraints/) and [start order in Compose](https://docs.docker.com/compose/how-tos/startup-order/). [Exit codes of `docker run`](https://docs.docker.com/engine/containers/run/) and [code 137](https://docs.docker.com/reference/cli/docker/container/ls/)
- Docker, [Docker Hub pull limits](https://docs.docker.com/docker-hub/usage/pulls/) and [Docker Desktop licence](https://docs.docker.com/subscription/desktop-license/): 100 and 200 pulls, 250 employees
- Microsoft Learn, [Containers and virtual machines](https://learn.microsoft.com/en-us/virtualization/windowscontainers/about/containers-vs-vm): kernel, walls, updates
- Microsoft Learn, [.NET images](https://learn.microsoft.com/en-us/dotnet/core/docker/container-images), [port 8080](https://learn.microsoft.com/en-us/dotnet/core/compatibility/containers/8.0/aspnet-port), [the user app](https://learn.microsoft.com/en-us/dotnet/core/compatibility/containers/8.0/app-user) and [images from the SDK](https://learn.microsoft.com/en-us/dotnet/core/containers/overview)
- Microsoft Learn, [Registry tiers](https://learn.microsoft.com/en-us/azure/container-registry/container-registry-skus) and [artifact cache](https://learn.microsoft.com/en-us/azure/container-registry/artifact-cache-overview): what only Premium has. [Purge task](https://learn.microsoft.com/en-us/azure/container-registry/container-registry-auto-purge) (preview)
- Microsoft Learn, [Container Instances](https://learn.microsoft.com/en-us/azure/container-instances/container-instances-overview): each container group has its own strong wall
- AWS, [What is Amazon ECR?](https://docs.aws.amazon.com/AmazonECR/latest/userguide/what-is-ecr.html), [image scanning](https://docs.aws.amazon.com/AmazonECR/latest/userguide/image-scanning.html), [pull through cache](https://docs.aws.amazon.com/AmazonECR/latest/userguide/pull-through-cache.html), [first push](https://docs.aws.amazon.com/AmazonECR/latest/userguide/docker-push-ecr-image.html), [VPC endpoints](https://docs.aws.amazon.com/AmazonECR/latest/userguide/vpc-endpoints.html) and [quotas](https://docs.aws.amazon.com/AmazonECR/latest/userguide/service-quotas.html)
- Mango Basket, its services, image sizes and start times are invented.
