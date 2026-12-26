---
title: Chapter 1 · Choosing and configuring Azure compute
track: Azure Services Field Guide
date: 2026-12-02
summary: How HorizonCloud chooses, sets up and secures every Azure compute service. It covers Spot scale sets, Premium v4 App Service plans, Flex Consumption Functions, Container Apps with serverless GPUs, AKS, Container Instances and Container Registry. It ends with a main decision table.
---

On a Friday morning, there's a red circle on a whiteboard, and next to it "GPU???". Everybody in the room knows what a GPU is. Nobody can say why this one is still running.

After this chapter, you can choose a home on Azure for each piece of code and set it up for production. You can also give your reason in one sentence.

## Learning objectives

After reading this page, you'll be able to:

- Compare Azure compute services from most control to most convenience.
- Choose between App Service, Functions, Container Apps and AKS.
- Run Spot virtual machines without losing work.
- Set up a compute service for production.

## In short

Azure gives you at least seven places to run code. Think of them as steps on a ladder. At the bottom, you rent a whole computer and do everything yourself.

At the top, you give Azure a function (a small piece of code), and you write only your business logic. Every step up means less running work for you and less control.

This chapter is a guide to that ladder. For each service you get the same six things:

- what it is;
- when to use it and when not to;
- a production setup checklist;
- a reference architecture (an example design);
- the `az` CLI and Bicep code to build it;
- field notes from real failures.

It ends with the **Master Compute Decision Matrix**. This one table compares VMs, App Service, Functions, Container Apps and AKS on the points that really decide the choice.

The simple rules first:

- **Start as high on the ladder as the work allows.** Step down only for a reason that you can write in one sentence.
- **Virtual Machines and scale sets** are for software that needs an operating system you control. Examples are vendor appliances, licensed products and custom kernels. They also suit big batch work on **Spot** that can be stopped at any time.
- **App Service** is the normal home for a web app or API with steady traffic. **Premium v4** is GA. Start production on it where your region offers it.
- **Azure Functions** is for short work that an event starts. **Flex Consumption** is the default plan for new apps. It is **Linux-only**, and **Linux Consumption retires after 30 September 2028**.
- **Azure Container Apps** is the default for small services and workers in containers. It has KEDA scale to zero, revisions, optional Dapr and **serverless GPUs** for inference (running a model).
- **AKS** is for teams that need the Kubernetes API itself, and have the people to run it.
- **Azure Container Instances** runs a container on demand. **Azure Container Registry** stores every image in this chapter.

> 🔗 **Deep dive:** this chapter is the list of services and how to set them up. The basics of choosing compute are in the Services track at [Where do services live?](#services-compute). It uses SwiftBite's examples. The Kubernetes track compares ACA and AKS in detail at [AKS vs Azure Container Apps](#k8s-aks-vs-aca). This page links to both and does not repeat them.

## Words you need

| Word | Simple meaning |
|---|---|
| Compute | The computers that run your code |
| VM | Virtual machine: a computer you rent in Azure |
| Scale set | A group of identical VMs that Azure adds and removes |
| Container | Your app packed with everything it needs to run |
| Scale to zero | No copies run when there is no work, so you do not pay |
| Cold start | The wait while a new copy starts |
| Patching | Installing security and bug fixes |
| Zone | A separate datacentre group inside one region |
| SNAT port | A port used for one outgoing connection. There is a limit |
| Egress | Traffic that goes out |
| Spot VM | A cheap VM that Azure can take back at short notice |
| Revision | One fixed version of a container app |
| Private endpoint | A private address for an Azure service, inside your network |

## The business problem

### Month 2: seven prototypes, seven different homes

It is 08:55 on the Friday of your first week. Monday's invoice is still stuck to Vikram's whiteboard. £2,400 has a red circle, and next to it someone wrote "GPU???". Underneath are seven boxes with seven different Azure logos and an arrow that says "who chose these?".

Nobody will like the honest answer: "whoever opened the portal first".

HorizonCloud is two months old. Sunita, the founder, has promised investors three products by month 6:

- **Horizon Shop** for online selling;
- **Horizon Learn** for video courses;
- **Horizon Insights** for analytics with an AI assistant.

Vikram, the CTO, has a small team and money for only a short time.

Amit has been the team's most productive developer. When someone needed something running, he opened the portal, picked the first service that worked and released it. There were no standards yet, so nobody told him to do it differently.

Most of what he built works. At the start of month 2, the setup looks like this:

- The **Horizon Shop storefront** runs on one Windows VM with a public IP and RDP open to the internet, because that's how the tutorial did it.
- The **Shop catalogue API** runs on App Service, on a Basic plan, because Basic was cheapest.
- **Horizon Learn's video transcoder** is an Azure Function on a Windows Consumption plan. It times out on every video longer than a few minutes.
- **Horizon Insights' AI assistant** prototype runs on a GPU VM that Nisha, the data and AI lead, borrowed for a demo. It has been running, idle, since the demo.
- A **nightly report job** runs on a second VM that exists only to run a cron job.
- A **partner webhook receiver** runs in Azure Container Instances with no VNet.
- Container images are pushed to a public Docker Hub repository under Amit's personal account.

Then three things happen in one week.

Ashok, the FinOps analyst (he looks after cloud costs), opens the first full month's invoice. The idle GPU VM alone is about **£2,400** of a **£6,100** bill (example numbers).

Shweta, the security engineer, runs her first scan. She finds the open RDP port, a VM with no backup, and a registry that nobody at HorizonCloud controls.

On Tuesday, Amit creates a new subnet for a second storefront VM. It cannot reach the internet to install packages. Nobody changed anything. Since **31 March 2026**, new subnets are **private by default**. Default outbound access has been retired, so a VM needs a way out that you set up, such as a NAT Gateway.

Vikram asks you in. "I don't want a lecture on Kubernetes," he says. "I want Ritu to have a compute standard by the end of the month. For each service: when we use it, how we set it up for production, and one table that ends arguments."

Ritu, the cloud platform lead, owns the landing zone and will own that standard. This chapter is what the two of you write.

```mermaid
flowchart LR
  subgraph NOW["Month 2: where things landed"]
    A1["Storefront<br/>one Windows VM, public RDP"]
    A2["Catalogue API<br/>App Service Basic"]
    A3["Transcoder<br/>Windows Consumption function"]
    A4["AI assistant<br/>idle GPU VM"]
    A5["Nightly report<br/>cron on a VM"]
  end
  subgraph NEXT["Month 6: where the standard puts them"]
    B1["App Service<br/>Premium v4, slots, private"]
    B2["Azure Container Apps<br/>API and workers"]
    B3["Spot scale set<br/>transcoding farm"]
    B4["Serverless GPU<br/>on Container Apps"]
    B5["Container Apps job<br/>scheduled"]
  end
  A1 --> B1
  A2 --> B2
  A3 --> B3
  A4 --> B4
  A5 --> B5
```

*The same work, moved to homes chosen by rules, not by what worked first in the portal.*

### The ladder you'll climb in this chapter

Think of compute as housing:

- A **VM** is buying a house. You fix the roof, the boiler and the water pipes.
- A **scale set** is a street of identical houses that you can build and remove when you need to.
- **App Service** is a hotel room. You bring your bags, and the hotel looks after the building.
- **Functions** is a taxi. You pay for each ride and never think about the car.
- **Container Apps** is a serviced apartment. You get more space and freedom than in a hotel, and still no building to look after.
- **AKS** is owning the whole block of flats. A building manager (Microsoft) looks after the foundations only.

```mermaid
flowchart LR
  VM["Virtual Machines<br/>you run the OS"] --> VMSS["Scale sets<br/>you run the image"]
  VMSS --> AKS["Azure Kubernetes Service<br/>you run the cluster"]
  AKS --> ACA["Azure Container Apps<br/>you run containers"]
  ACA --> APP["App Service<br/>you run an app"]
  APP --> FN["Azure Functions<br/>you run a function"]
```

*From left to right: less work to run, and less control. Container Instances and Container Registry sit beside the ladder as helper services.*

The order does not mean one is better than another. A vendor appliance can only live at the left end. A five-line webhook handler belongs at the right. Put each piece of work as far right as its real needs allow.

One difference from real housing: you cannot move house in one afternoon. But you can often move a container between Container Apps and AKS in a week. The steps are close together at the container end and far apart at the VM end. So choose most carefully where moving is hardest.

> **Where this stops:** "more managed" is not always cheaper. Work that is busy every hour of the day can cost more on a price per run than on a plan or a reserved VM. The ladder compares running effort, not the bill. Check both before you decide.

**Special cases and exceptions:**

- **One app, two steps.** Horizon Learn's transcoding (video conversion) is split. A function reacts to the upload (right end), and a Spot scale set converts the video (left end). Place each *piece of work*, not each product.
- **Needs that quietly push you down.** A Windows-only library, a GPU, a 40-minute job or a vendor's support contract can each move work down a step. Write the reason in the decision record. Then someone can move it back up when the reason is gone.

> **Mini-challenge:** where on the ladder does Amit's partner webhook receiver belong? Each call takes a few hundred milliseconds. Calls come in bursts, and nothing happens at night. The partner's allow-list takes one outgoing IP.

<details><summary>Answer</summary>

Near the right end: Container Apps with a minimum of zero (or Functions on Flex Consumption), behind Front Door. Outgoing traffic goes through a NAT Gateway, so the partner allows one fixed IP. The field notes in the Container Instances section move it there.

The fixed IP is a network need. It is not a reason to step down to a VM.

</details>

## The compute services

"Do I have to read all seven?" Amit asks.

"No," you say. "Read the one you want to use. Then read its field notes. They show what went wrong for somebody else."

> [!TIP]
> Place each workload as high up the ladder as its real needs allow. Name the need that pushes it down.

Each service below has the same six steps. They are what it is, when to use it and when not, a production checklist, a reference architecture, how to set it up, and field notes. The order is virtual machines first. Then come the code platforms (App Service and Functions), and then the container platforms (Container Apps and AKS).

The two helper services come last. The decision matrix at the end brings them together.

### Virtual Machines and Virtual Machine Scale Sets

#### What it is and the problem it solves

**In plain English:** a VM is a whole computer in Azure that you look after yourself. A scale set is a group of identical VMs that Azure creates and removes for you. Choose them when nothing more managed can run your software, or when cheap computing power that can be stopped is the main goal.

A **virtual machine** is a computer that you rent by the second. You choose:

- a size (vCPUs, memory, disks, network);
- an image (Windows Server, Ubuntu, a vendor appliance);
- where it runs.

Azure runs the physical machine and the hypervisor (the layer that runs VMs). Everything from the operating system upwards is your job: patching, hardening, agents, backups, the app and its runtime.

A **Virtual Machine Scale Set** is a group of VMs that Azure creates, spreads out and removes for you. You give it a template (image, size, network, extensions) and a number, or an autoscale rule.

It is like a factory that builds identical houses when you order them, instead of building one house at a time.

**An everyday comparison:** a VM is owning a house, so you fix the roof and the boiler. A **Spot** VM is a standby plane ticket. It is very cheap, but you can lose your seat at the gate with a few seconds' warning.

One difference: the airline books a new seat for that passenger. Nobody rebooks a removed Spot VM. So your design (a queue and checkpoints) must put the work back in line.

Scale sets have two orchestration modes. **Uniform** is the older mode. Every instance is the same, and you manage them as a set.

**Flexible** lets you mix sizes, mix Spot and regular instances, and treat each instance as a normal VM resource with the normal VM APIs. Flexible is the mode Microsoft recommends for new scale sets; check the current docs for the few features that still differ.

VMs solve the problem of **control**. Some software expects to own a whole operating system. It may install a kernel driver, read a hardware key over the network, need a specific Windows Server version, or be sold only as a marketplace image.

Some work is large, batch-style and can be stopped. There, the cheapest computing power matters more than any platform feature.

**Three features you need to know by name:**

- **Spot VMs** use Azure's spare capacity at a large discount. Azure can **evict** (remove) them when it needs the capacity back, or when the price goes above your maximum. You get a short warning through **Scheduled Events** (about 30 seconds at the time of writing; check the current docs). The VM is then **deallocated** (stopped and kept) or **deleted**, as your eviction policy says. There is no SLA for Spot capacity.
- **Proximity placement groups (PPGs)** keep a set of VMs close together, in the same datacentre. This makes network delay between them as low as Azure can. They are for groups that talk all the time: a trading engine and its gateway, an in-memory grid, or a heavy computing (HPC) job.
- **Size families** tell you what a VM is built for. The letter is the purpose, the digits are the size, and the suffix after the underscore is the generation.

**The current generation is v7.** From the Microsoft Learn migration overview for v6 and v7 sizes:

| Family | Processor | Status |
|---|---|---|
| **Dasv7, Dalsv7, Easv7** | AMD EPYC "Turin" | GA January 2026 |
| **Fasv7, Falsv7, Famsv7** | AMD EPYC "Turin", compute optimised | GA January 2026 |
| **Dlsv7, Dsv7, Esv7** | Intel Xeon 6 | GA May 2026; the 248 and 372 vCPU sizes GA August 2026 |
| **Ebsv6, Ebdsv6** | Memory optimised with higher remote storage throughput | GA November 2026 |
| **F, Fs, Fsv2** (older generation) | Intel | Capacity restrictions began July 2026; plan to move |
| **Dpsv6** (Cobalt 100, Arm) | Microsoft Cobalt | Check the current docs for status in your region |

Read a size name left to right. In `Standard_D4as_v7`, **D** is general purpose, **4** is four vCPUs, **a** is AMD, **s** means it supports Premium SSD, and **v7** is the generation. **l** means low memory per vCPU, **m** means more memory, **d** means a local temporary disk, and **b** means higher remote storage throughput. **E** is memory optimised and **F** is compute optimised.

> **Aha!** A newer generation is usually faster per vCPU. So a v7 VM with fewer cores can often replace a v5 VM with more. Many licences (SQL Server, some vendor products) are priced per core. So a newer generation can cut the licence bill more than the compute bill. Test with your own work before you make the VM smaller.

**A worked example: the pricing engine's licence, illustrative.** The vendor pricing engine is licensed per vCPU. The vendor's guide suggested nodes with 12 vCPUs from an older generation. A test there showed peaks of about 50% CPU. A test on `Standard_E8as_v7` (8 vCPUs) reached about 70% under the same load.

With three nodes per zone across three zones, that is 72 licensed cores instead of 108. It takes a third off a licence bill that is several times bigger than the compute bill. The test made the decision, not the specification sheet.

#### When to use it and when not

**Reach for VMs or scale sets when:**

- The software is sold or supported **only as a VM** or marketplace image, or the vendor's support contract names an OS version.
- You need **OS-level control**. Examples are kernel modules, a custom kernel, GPU drivers that a platform doesn't offer, and Windows features like MSDTC or COM+. Another is an agent that must run as root on the host.
- You're doing a **lift-and-shift** with a deadline and the application can't be changed this quarter. Move it as it is now, and improve it later.
- You run large batch work that **can be stopped**, where Spot prices change the cost a lot: video transcoding, rendering, CI build agents, Monte Carlo simulations.
- You need a **tightly linked cluster** with the lowest possible delay between nodes. A proximity placement group is useful here.

**Don't use them when:**

- It's a web app or an API. App Service or Container Apps will patch the OS, terminate TLS, scale and deploy for you.
- It's a cron (timer) job. A **Container Apps job** or a timer function runs it, and no VM sits idle for 23 hours a day.
- You want to build "your own little platform" from VMs with a reverse proxy and a deploy script. That needs a whole platform team, and the result will be worse than App Service.
- You need **Spot** for anything that holds state you can't rebuild, or for anything a customer waits on.

**VMs and similar services.** A scale set is the right next step when you have more than one identical machine. AKS runs its nodes *on* scale sets. So if the work is already in containers, AKS or Container Apps does the scheduling that you would otherwise write yourself.

For batch work with a job queue, **Azure Batch** is a managed scheduler over groups of VMs (including Spot). Check if it fits before you build your own.

#### Production configuration checklist

"A scale set for only two machines?" Amit asks. "I can count to two."

"You can," Ritu says. "But when one of them dies at night, who starts a new one?"

"Me, I suppose."

"Or the scale set, and you sleep."

| Area | Dev and test | Production |
|---|---|---|
| **Size** | A small burstable or v7 D-series size, with autoshutdown | Current-generation v7 sizes; benchmark Intel and AMD variants with your workload; avoid new deployments on F, Fs and Fsv2 |
| **Orchestration** | Single VM is fine | **Scale set, Flexible orchestration**, even for a count of two, so replacement and spreading are automatic |
| **Zones** | Single zone | Spread across **availability zones 1, 2 and 3**; traffic between zones has been free since May 2024 |
| **Inbound network** | Private IP only; **Azure Bastion Developer** (free, one VM at a time) for access | No public IPs on instances. a **Standard Load Balancer** or Application Gateway in front; **Azure Bastion** Standard or Premium for admin access (Premium adds session recording and private-only deployment) |
| **Outbound network** | **NAT Gateway** on the subnet | **NAT Gateway** (StandardV2 is GA, zone-redundant and needs StandardV2 public IPs) or a hub firewall; new subnets are private by default |
| **NSGs** | Deny inbound by default | Deny inbound by default, allow only from the load balancer and Bastion subnets; use application security groups for tiers |
| **Identity** | System-assigned managed identity | **User-assigned managed identity**, shared by the scale set, with least-privilege RBAC; Entra ID login for SSH and RDP instead of local passwords |
| **OS security** | Trusted launch | **Trusted launch** (secure boot and vTPM), **encryption at host**, CMK through a disk encryption set where policy requires it |
| **Patching** | Automatic guest patching | **Azure Update Manager** with maintenance configurations; **automatic OS image upgrades** for scale sets with a health extension |
| **Health** | None | **Application Health extension** or a load balancer probe, so the scale set replaces unhealthy instances (automatic repairs) |
| **Backup and DR** | None, or a daily policy | **Azure Backup** with the Enhanced policy for hourly backups where RPO needs it; **Azure Site Recovery** for cross-region failover of stateful VMs |
| **Scaling** | Manual | Autoscale on a metric that rises before the load does (queue depth, requests per instance), not only CPU. scale-in policy and instance protection for stateful members |
| **Threat protection** | Foundational CSPM | **Defender for Servers** Plan 1 or Plan 2 |
| **Cost traps** | Forgotten VMs, unattached disks and public IPs | Paying on-demand for the capacity you always use (use **reservations** for fixed SKUs, a **savings plan** for the flexible part); Windows and SQL licences you already own (**Azure Hybrid Benefit**); Spot for interruptible work only |

> **Watch out!** A **proximity placement group** pins VMs to one datacentre. That's the opposite of spreading across zones. Say you put a whole tier in one PPG. Then a datacentre failure takes the whole tier down. For example, all nine nodes of the pricing engine would stop together. Allocation can also fail when that datacentre is short of a size. The pattern is **one PPG per zone**, each holding a complete, smaller copy of the cluster. The application must keep working if it loses one copy.

**Spot settings you must choose carefully:**

| Setting | Choices | HorizonCloud's choice for transcoding |
|---|---|---|
| **Eviction policy** | Deallocate (keeps disks, you still pay for them) or Delete | **Delete**: instances are stateless and rebuilt from the image |
| **Maximum price** | A cap per hour, or `-1` for "never evict for price, only for capacity" | `-1`: losing a job costs more than a slightly higher hourly price |
| **Priority mix** (Flexible scale sets) | A base count of regular VMs plus a percentage of Spot above the base | Base of **2 regular** instances, **80% Spot** above that, so the queue always drains a little |
| **Size flexibility** | One size, or several sizes the scheduler can choose from | Several v7 sizes, so evicting one size doesn't stop all the transcoding; check what your scale set mode supports |

**A worked example: the priority mix when many instances are evicted at once, illustrative.** On a launch evening, autoscale grows the farm to 12 instances. With a base of 2 regular instances and 20% regular above the base, that's 2 + 2 = 4 regular and 8 Spot.

| Moment | Regular | Spot | Videos finished per hour |
|---|---|---|---|
| Normal running | 4 | 8 | About 120 |
| Every Spot instance evicted at once | 4 | 0 | About 40 |
| Ten minutes later, Spot capacity back in other sizes | 4 | 8 | About 120 |

The queue keeps getting emptied. It only goes at a third of the speed. Ritu accepted this trade: about two-thirds of the machines at Spot prices, and sometimes a slow evening. A farm with 100% Spot would have stopped completely.

> **Where this stops:** a VM gives you control, not resilience (the ability to survive failures). Zone spreading, patching, backup and recovery are all settings you must choose. Spot has no SLA at all. For example, who installs an urgent security fix when Ritu is on holiday? If nobody on the team will look after the operating system for as long as the work runs, move up the ladder.

**Special cases and exceptions:**

- **A worker that does not listen.** The eviction warning comes through Scheduled Events only if your code asks for it. A worker that never asks gets no warning time. It just stops in the middle of a piece of work.
- **Deallocate keeps billing.** The Deallocate eviction policy keeps the disks, and you keep paying for them. For a stateless farm, Delete is cheaper and simpler.
- **A size that is not available.** One VM size in one zone can run out of capacity. Then both Spot and regular requests fail. Allow several sizes and all three zones.

> **Mini-challenge:** a team member wants to save more money with 0 regular VMs and 100% Spot, "because we have a queue and checkpoints now". What is the risk, and when is it acceptable?

<details><summary>Answer</summary>

Azure can evict every Spot VM at once, as in the story below. Then the farm has no capacity, and the queue waits until Spot comes back. That can take minutes or hours.

Nothing is lost, thanks to the queue and checkpoints, but nothing finishes either. This is acceptable for work with no deadline, such as converting old videos again overnight. For new course uploads that authors are waiting for, keep some regular VMs.

</details>

#### Reference architecture

HorizonCloud has two VM workloads: Horizon Learn's transcoding farm and the vendor pricing engine for Horizon Shop. The farm is a Flexible scale set, mostly Spot VMs, that takes jobs from a queue. The pricing engine is a vendor product sold only as a VM image.

It has three closely linked nodes per zone in a proximity placement group.

```mermaid
flowchart TB
  subgraph SPOKE["Virtual Network: Horizon Learn spoke, UK South"]
    subgraph FARM["Transcoding scale set, Flexible, zones 1 2 3"]
      R1["Regular instances<br/>base of 2"]
      S1["Spot instances<br/>80 per cent above base"]
    end
    LB["Load Balancer"]
    NAT["NAT Gateway<br/>StandardV2"]
    BAS["Azure Bastion"]
  end
  Q["Service Bus"] --> R1
  Q --> S1
  R1 --> ST["Storage Account"]
  S1 --> ST
  FARM --> NAT
  BAS --> FARM
  KV["Key Vault"] --> FARM
  LB --> FARM
  FARM --> LOG["Log Analytics"]
```

*The queue is what makes Spot safe. When a VM is evicted, its message shows up again and another VM takes it.*

What happens when Azure takes a Spot instance back:

```mermaid
sequenceDiagram
  autonumber
  participant AZ as Azure fabric
  participant MD as Metadata service on the VM
  participant W as Transcode worker
  participant Q as Service Bus queue
  participant SS as Scale set
  AZ->>MD: post a Preempt scheduled event
  W->>MD: poll scheduled events every few seconds
  MD-->>W: Preempt, not before the deadline
  W->>W: stop taking new work and checkpoint the current segment
  W->>Q: abandon the message so it becomes visible again
  AZ->>SS: evict and delete the instance
  SS->>SS: autoscale sees queue depth and asks for capacity
  Note over SS: a Spot or regular instance replaces it, per the priority mix
  Q->>W: another instance receives the job and resumes from the checkpoint
```

*Spot is not free capacity. You agreed to give it back at short notice. So the design must make giving it back cheap.*

#### Configure it

The transcoding farm with the Azure CLI. Names follow the HorizonCloud convention.

```bash
# Resource group and a private subnet with a NAT Gateway for egress
az group create --name rg-horizon-learn-prod-uks --location uksouth

az network public-ip create \
  --resource-group rg-horizon-learn-prod-uks \
  --name pip-horizon-learn-nat-prod-uks \
  --sku StandardV2 --zone 1 2 3        # StandardV2 NAT needs StandardV2 IPs; shape only, check the flags

az network nat gateway create \
  --resource-group rg-horizon-learn-prod-uks \
  --name ng-horizon-learn-prod-uks \
  --sku StandardV2 \
  --public-ip-addresses pip-horizon-learn-nat-prod-uks

az network vnet subnet update \
  --resource-group rg-horizon-learn-prod-uks \
  --vnet-name vnet-horizon-learn-prod-uks \
  --name snet-transcode \
  --nat-gateway ng-horizon-learn-prod-uks

# The scale set: Flexible, three zones, mostly Spot, no public IPs
az vmss create \
  --resource-group rg-horizon-learn-prod-uks \
  --name vmss-horizon-transcode-prod-uks \
  --orchestration-mode Flexible \
  --image Ubuntu2404 \
  --vm-sku Standard_F8as_v7 \
  --zones 1 2 3 \
  --instance-count 4 \
  --priority Spot --eviction-policy Delete --max-price -1 \
  --regular-priority-count 2 --regular-priority-percentage 20 \
  --vnet-name vnet-horizon-learn-prod-uks --subnet snet-transcode \
  --public-ip-address "" \
  --assign-identity id-horizon-transcode-prod-uks \
  --security-type TrustedLaunch --enable-secure-boot true --enable-vtpm true \
  --encryption-at-host true \
  --admin-username horizonops --generate-ssh-keys
```

*Shape only: check `az vmss create --help` for the priority-mix flags in your CLI version, and check that the size is offered in UK South.*

The pricing engine's placement, one proximity placement group per zone:

```bash
az ppg create \
  --resource-group rg-horizon-shop-prod-uks \
  --name ppg-horizon-pricing-z1-prod-uks \
  --location uksouth --zone 1 \
  --intent-vm-sizes Standard_E8as_v7 \
  --type Standard
# Repeat for zones 2 and 3, then create each zone's three nodes with --ppg and --zone.
```

The same scale set in Bicep, trimmed to the parts that matter for production:

```bicep
// Shape only: check the current API version and property names.
param location string = 'uksouth'
param subnetId string
param identityId string

resource vmss 'Microsoft.Compute/virtualMachineScaleSets@2024-07-01' = {
  name: 'vmss-horizon-transcode-prod-uks'
  location: location
  zones: [ '1', '2', '3' ]
  sku: { name: 'Standard_F8as_v7', capacity: 4 }
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${identityId}': {} }
  }
  properties: {
    orchestrationMode: 'Flexible'
    platformFaultDomainCount: 1
    priorityMixPolicy: {
      baseRegularPriorityCount: 2
      regularPriorityPercentageAboveBase: 20
    }
    virtualMachineProfile: {
      priority: 'Spot'
      evictionPolicy: 'Delete'
      billingProfile: { maxPrice: -1 }
      securityProfile: {
        securityType: 'TrustedLaunch'
        uefiSettings: { secureBootEnabled: true, vTpmEnabled: true }
        encryptionAtHost: true
      }
      storageProfile: {
        imageReference: {
          publisher: 'Canonical'
          offer: 'ubuntu-24_04-lts'
          sku: 'server'
          version: 'latest'
        }
        osDisk: { createOption: 'FromImage', managedDisk: { storageAccountType: 'Premium_LRS' } }
      }
      osProfile: {
        computerNamePrefix: 'transcode'
        adminUsername: 'horizonops'
        linuxConfiguration: { disablePasswordAuthentication: true }
      }
      networkProfile: {
        networkApiVersion: '2022-11-01'
        networkInterfaceConfigurations: [
          {
            name: 'nic'
            properties: {
              primary: true
              ipConfigurations: [
                { name: 'ipconfig', properties: { subnet: { id: subnetId } } }
              ]
            }
          }
        ]
      }
    }
  }
}
```

> **Try this yourself:** in a sandbox subscription, create a single Spot VM. Run a script that polls the scheduled events endpoint at `http://169.254.169.254/metadata/scheduledevents`. Meanwhile, use the **Simulate eviction** operation (`az vm simulate-eviction`). Watch the `Preempt` event arrive, and time how long your script has before the VM disappears.

#### Field notes

> **War story:** in month 3, Horizon Learn moved transcoding to the Spot scale set. The first week went well. Then one Tuesday evening, one VM size ran short, and every Spot VM was evicted within ten minutes. Three hundred course videos were half done.
>
> The worker saved its output only at the end of each video. It also marked the Service Bus message as complete *before* it started work, so the lock would not expire on long videos. So every evicted job was lost, not tried again.
>
> The fixes were small:
>
> - process each video in parts, and save a checkpoint to blob storage after each part;
> - renew the message lock instead of completing early;
> - keep two regular VMs at all times;
> - allow three v7 sizes instead of one.
>
> The next wave of evictions cost twenty minutes of delay and nothing else.

There was a second, quieter failure: the second storefront VM from the business problem. Amit's new subnet had no NAT Gateway, so `apt` and `dnf` (package installers) timed out. The fix was not a public IP on the VM.

It was a NAT Gateway on the subnet. The standard now requires one for every new subnet that needs a way out.

> **Interview tip:** when someone says "we'll use Spot to save money", ask two questions. What happens to work in progress when a VM is evicted? And how much capacity do you still need when *every* Spot VM is evicted at once? A strong answer has a queue, a checkpoint and a minimum number of regular VMs.

**Interview check.** *Why not put the whole pricing cluster in one proximity placement group for the lowest delay?* A PPG keeps everything in one datacentre. You would lose protection against a zone failure to save microseconds. Use one PPG per zone, each with a complete smaller cluster.

> 🔗 **Deep dive:** for zone spreading, availability sets and Backup vs Site Recovery, see the Azure Infrastructure track. Read [Availability sets vs availability zones](#az-bcdr/h-availability-sets-vs-availability-zones) and [Azure Backup vs Azure Site Recovery](#az-bcdr/h-azure-backup-vs-azure-site-recovery). Spot, reservations and savings plans are in [The levers: commitments, licences, Spot and scale-to-zero](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero). Private subnets and NAT Gateway are in [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access).


### Azure App Service

#### What it is and the problem it solves

**In plain English:** App Service runs your website or API for you. You give it code or one container. It handles the servers, patching, HTTPS, scaling and safe releases.

**App Service** is a managed platform for web apps and APIs. You bring code or a container. It gives you a running site with HTTPS, a domain, scaling, deployment slots (extra copies for safe releases), built-in sign-in and a patched operating system.

It has been part of Azure for well over ten years, and it is one of the most mature services there.

**An everyday comparison:** a **hotel room**. You do not own the building, fix the boiler or hire cleaners. You choose a room size and bring your bags, and the hotel does the rest.

For a bigger room, you move. For more rooms, you book them. One difference: hotel guests do not share each other's electricity, but apps on one plan share each machine's CPU and memory.

The mini-challenge in the field notes shows the cost of that.

What you pay for is the **App Service plan**: a set of VMs that Azure manages. Each **app** on a plan runs on *every* VM of that plan. Several small apps can share one plan and one bill. A shared front layer handles TLS (encryption) and spreads requests across the VMs.

"So a staging slot is a second machine," Amit says.

"No, a second guest in the same room," Ritu says. "It uses the same CPU and the same memory. If your test goes wild in there, the customers feel it."

The plan's **tier** decides the hardware, the features and the price:

| Tier | What it's for | Notes |
|---|---|---|
| **Free, Shared** | Learning and demos | Shared infrastructure, no scale-out, no SLA |
| **Basic** | Small internal tools | Dedicated instances but no slots and no autoscale |
| **Standard** | Small production apps | Autoscale and deployment slots |
| **Premium v3** | Production | Faster hardware, more instances and slots, automatic scaling |
| **Premium v4** | Production, the current generation | **GA since 1 September 2025** on Windows and Linux; sizes from **1 vCPU and 4 GB** up to **32 vCPU and 256 GB**, with **NVMe local storage** |
| **Isolated v2** | App Service Environment v3, single-tenant inside your VNet | For strict isolation or very large scale |

Premium v4 isn't in every region yet. The Premium v4 configuration guide lists its SKU names, including memory-optimised variants. Check that guide for what your region offers before you write a SKU into a template.

App Service removes the **routine work of running a website**: operating system patching, TLS certificates, load balancing, releases with no downtime, scaling and live logs. For a web app or HTTP API, you would otherwise do all that yourself on VMs, and do it worse.

#### When to use it and when not

**Reach for App Service when:**

- It's a **web app or HTTP API with steady or predictable traffic**: a storefront, a portal, an admin site, a back-office API.
- The team wants **the least operational work** and doesn't need containers, or wants to run one container without learning an orchestrator (a tool that runs many containers).
- You need **deployment slots** for blue-green releases with warm-up and instant rollback.
- You're moving a **.NET Framework app on Windows** that can't be containerised easily. App Service runs it without you owning Windows Server.
- You want **built-in authentication** (Easy Auth) in front of an internal tool with no code changes.

**Don't use it when:**

- The workload is **event-driven and mostly idle**. App Service doesn't scale to zero: at least one instance per plan is always billed. Use Functions or Container Apps.
- You have **many small services** that call each other, need service discovery, sidecars or per-service scaling on queue depth. Container Apps is made for that.
- It's a **background worker** whose real scaling signal is a queue. WebJobs exist, but they scale with the plan, not with the queue.
- You need **GPUs** or a custom kernel.

**App Service and similar services.**

- Compared with **Container Apps**, App Service is more mature, has slots and is the simplest path for one web app. It has no scale to zero, no event-based scaling and weaker support for many services.
- Compared with **Functions on a Dedicated plan**, it is the same machinery. Choose by how you like to write the code.
- Compared with **VMs**, App Service is clearly better for a web app.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Tier** | Basic or Standard; Premium v4 P0-class sizes for a production-like test | **Premium v4** where available, otherwise Premium v3; Isolated v2 only when you must have a single-tenant setup |
| **Instances and zones** | One instance | **Zone-redundant plan** with enough instances to survive a zone loss (check the current minimum for zone redundancy); never one instance in production |
| **Inbound** | Public with access restrictions | **Private Endpoint** for the app and each slot, **public network access disabled**, Azure Front Door Premium or Application Gateway with WAF in front |
| **Outbound** | Default | **Regional VNet integration** into a dedicated, delegated subnet, with **all outbound traffic routed into the VNet**, and a **NAT Gateway** on that subnet for a stable egress IP and plenty of SNAT ports |
| **Identity** | System-assigned managed identity | **User-assigned managed identity** for data access with RBAC; **Key Vault references** in app settings instead of secrets; **basic auth publishing credentials disabled** |
| **TLS and protocol** | HTTPS only | **HTTPS only**, minimum TLS 1.2 (1.3 where clients support it), FTPS disabled, HTTP/2 on, managed or Key Vault certificates |
| **Health** | Health check path | **Health check** path that checks the app, not its dependencies; **Always On**; ARR affinity off unless the app truly needs sticky sessions |
| **Deploy** | Zip deploy | **Staging slot** with warm-up, **swap with preview** for apps with slot-specific config, slot-sticky settings for anything that must not move |
| **Scaling** | Manual | **Automatic scaling** (platform-managed, HTTP-driven) or **rule-based autoscale** on a leading metric; a maximum that the databases behind the app can handle; scheduled profiles for known peaks |
| **Backup and DR** | None | Code and config live in Git and Bicep, so DR is "redeploy into the second region"; App Service backups only for content that isn't in source control |
| **Observability** | Application Insights | Application Insights through the **Microsoft OpenTelemetry Distro** for new .NET, Node.js and Python apps; diagnostic settings to Log Analytics |
| **Threat protection** | None | **Defender for App Service** |
| **Cost traps** | A plan per developer | Too many plans, **one plan per app** (put small apps on one plan), **idle slots on a big plan** (slots share the plan's instances), Premium in dev, autoscale maximums nobody reviewed |

> **Aha!** **VNet integration** and a **private endpoint** solve two opposite problems. VNet integration is the app's way **out**: it lets the app call private resources and sends its outbound traffic through your network. A private endpoint is the way **in** to the app: it gives the app a private IP so clients reach it without the internet. For example, the storefront calls the payment partner through the way out, and Front Door reaches the storefront through the way in. A production app usually needs both.

**Two scaling models, one choice per plan:**

| | Rule-based autoscale | Automatic scaling |
|---|---|---|
| **Who decides** | Rules you write on Azure Monitor metrics (CPU, memory, HTTP queue) and schedules | The platform, based on HTTP traffic, with pre-warmed instances |
| **Good for** | Predictable patterns, scheduled peaks, metrics beyond HTTP | Web traffic with sudden peaks, where you don't want to tune rules |
| **Controls** | Minimum, maximum, rules, cool-downs, profiles | Maximum burst per plan, always-ready instances per app, a per-app scale-out limit |
| **Watch for** | Scaling up and down again and again when scale-out and scale-in rules overlap | A burst that overwhelms the database; set the per-app limit |

**A worked example: sizing the storefront for a zone loss, illustrative.** Load tests show the sale-day peak needs the capacity of 4 P1v4 instances.

| Plan size | Instances per zone | After losing one zone | Survives the peak? |
|---|---|---|---|
| 3 instances | 1, 1, 1 | 2 | No: half the capacity needed |
| 4 instances | 2, 1, 1 | 2 or 3 | No |
| 6 instances | 2, 2, 2 | 4 | Yes |

Zone redundancy spreads VMs across zones. It does not add any VMs. HorizonCloud runs 3 on a normal day. A timed autoscale profile raises the plan to 6 before each sale. So a zone failure at the worst moment still leaves enough.

> **Where this stops:** App Service never scales to zero. Every app on a plan shares that plan's VMs, and so do slots. It suits steady HTTP work. It does not suit queue readers that should scale with the waiting work, or dozens of small services that each need their own scaling.

**Special cases and exceptions:**

- **A health check that checks the database.** Suppose `/healthz` calls Azure SQL, and SQL has a short problem. Every VM fails its check at once, and the platform starts to replace healthy VMs. Check only the app. Watch other services with alerts.
- **ARR affinity left on.** With sticky sessions, each user stays on the same VM. So new VMs from a scale-out stay idle while old ones struggle. Turn affinity off unless the app keeps session data in memory. If it does, fix that.
- **An automatic-scaling burst into the database.** The platform can add instances faster than Azure SQL can add connections. Set the per-app scale-out limit from what the database can take.

**A worked example: rules that go up and down, illustrative.** Amit's first rules said "add a VM above 70% CPU, remove one below 60%".

- At 4 VMs and 55% average CPU, the scale-in rule fires.
- The same load on 3 VMs is 55 × 4 ÷ 3, about 73%.
- That fires the scale-out rule.

Ten minutes later it is back to 4, then 3, all afternoon. Each change costs a warm-up and a little delay.

The fix is a wider gap: remove a VM only below 40%. Then going from 4 to 3 lands at about 53%, safely between the limits. Or switch the plan to automatic scaling and let the platform do the maths.

#### Reference architecture

The Horizon Shop storefront, moved off Amit's VM in month 3. It calls the payment partner over the internet and Azure SQL Database over a private endpoint.

```mermaid
flowchart LR
  U["Shoppers"] --> AFD["Azure Front Door"]
  subgraph VNET["Virtual Network: Horizon Shop spoke, UK South"]
    PE["Private Endpoint<br/>inbound to the app"]
    subgraph PLAN["App Service plan, Premium v4, zone redundant"]
      PROD["storefront<br/>production slot"]
      STG["storefront<br/>staging slot"]
    end
    INT["Integration subnet<br/>all outbound routed"]
    NAT["NAT Gateway"]
    PESQL["Private Endpoint<br/>to SQL"]
  end
  AFD --> PE
  PE --> PROD
  PROD --> INT
  INT --> NAT
  NAT --> PSP["Payment partner API"]
  INT --> PESQL
  PESQL --> SQL["Azure SQL Database"]
  PROD --> KV["Key Vault"]
```

*Front Door reaches the app through Private Link. The app reaches everything through the VNet. Only Front Door takes traffic from the open internet.*

How a slot swap gives a zero-downtime release:

```mermaid
sequenceDiagram
  autonumber
  participant CI as Pipeline
  participant STG as Staging slot
  participant APP as App Service platform
  participant PROD as Production slot
  CI->>STG: deploy build 412 to staging
  CI->>APP: start swap with preview
  APP->>STG: apply production slot-sticky settings to staging
  APP->>STG: warm up instances, hit the health and warm-up paths
  STG-->>APP: all instances healthy
  CI->>STG: run smoke tests against staging
  CI->>APP: complete swap
  APP->>PROD: switch routing, staging becomes production
  Note over APP,PROD: no cold start for users, because the swapped-in instances were already warm
  CI->>APP: if errors rise, swap back to restore build 411
```

*To go back, swap again. Build 411 stays ready in the staging slot until you deploy over it.*

#### Configure it

```bash
# A zone-redundant Premium v4 Linux plan in UK South
az appservice plan create \
  --resource-group rg-horizon-shop-prod-uks \
  --name asp-horizon-shop-prod-uks \
  --is-linux \
  --sku P1V4 \
  --zone-redundant \
  --number-of-workers 3

# The app, with a user-assigned identity and secure defaults
az webapp create \
  --resource-group rg-horizon-shop-prod-uks \
  --plan asp-horizon-shop-prod-uks \
  --name app-horizon-storefront-prod-uks \
  --runtime "DOTNETCORE:10.0" \
  --assign-identity id-horizon-storefront-prod-uks \
  --https-only true \
  --public-network-access Disabled

az webapp config set \
  --resource-group rg-horizon-shop-prod-uks \
  --name app-horizon-storefront-prod-uks \
  --min-tls-version 1.2 --ftps-state Disabled --http20-enabled true \
  --always-on true --generic-configurations '{"healthCheckPath": "/healthz"}'

# Outbound through the VNet, then a staging slot
az webapp vnet-integration add \
  --resource-group rg-horizon-shop-prod-uks \
  --name app-horizon-storefront-prod-uks \
  --vnet vnet-horizon-shop-prod-uks --subnet snet-integration

az webapp deployment slot create \
  --resource-group rg-horizon-shop-prod-uks \
  --name app-horizon-storefront-prod-uks \
  --slot staging
```

*Shape only: check the Premium v4 SKU names and runtime strings for your region and CLI version.*

The same plan, app and slot in Bicep:

```bicep
// Shape only: check the current API version and property names.
param location string = 'uksouth'
param integrationSubnetId string
param identityId string

resource plan 'Microsoft.Web/serverfarms@2024-04-01' = {
  name: 'asp-horizon-shop-prod-uks'
  location: location
  kind: 'linux'
  sku: { name: 'P1v4', capacity: 3 }
  properties: {
    reserved: true          // Linux
    zoneRedundant: true
  }
}

resource app 'Microsoft.Web/sites@2024-04-01' = {
  name: 'app-horizon-storefront-prod-uks'
  location: location
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${identityId}': {} }
  }
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    publicNetworkAccess: 'Disabled'
    virtualNetworkSubnetId: integrationSubnetId
    keyVaultReferenceIdentity: identityId
    siteConfig: {
      linuxFxVersion: 'DOTNETCORE|10.0'
      vnetRouteAllEnabled: true
      minTlsVersion: '1.2'
      ftpsState: 'Disabled'
      http20Enabled: true
      alwaysOn: true
      healthCheckPath: '/healthz'
    }
  }
}

resource staging 'Microsoft.Web/sites/slots@2024-04-01' = {
  parent: app
  name: 'staging'
  location: location
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    publicNetworkAccess: 'Disabled'
    virtualNetworkSubnetId: integrationSubnetId
  }
}

// Turn off basic auth publishing credentials for FTP and SCM
resource scmBasic 'Microsoft.Web/sites/basicPublishingCredentialsPolicies@2024-04-01' = {
  parent: app
  name: 'scm'
  properties: { allow: false }
}
```

**One more edge case:** Premium v4 isn't in every region yet. Where it's missing, start on Premium v3 and record the move. Check the current docs for whether the change needs a new plan, because that affects how you schedule it.

Each slot needs its own private endpoint if clients must reach it privately. Add one per slot, with the slot name as the group ID; check the current docs for the exact group ID format.

#### Field notes

> **War story:** two weeks after the storefront moved to App Service, checkout started to fail at lunchtime. Calls to the payment partner sometimes gave `SocketException` errors. CPU was at only 15%.
>
> The checkout code created a new `HttpClient` again and again. Each one opened a new outgoing connection. App Service gives each VM a limited number of **SNAT ports** for connections to the internet. At lunchtime, the VMs ran out. New connections waited, then failed.
>
> The fix had two parts:
>
> - In code, reuse connections through `IHttpClientFactory`.
> - In the platform, send all outgoing traffic through **VNet integration** and add a **NAT Gateway** to that subnet. This gives the app roughly 64,000 SNAT ports per public IP (check the current docs). It also gives a fixed IP that the partner can allow.
>
> This exact failure is a question in the [Tier 2 interview bank](#azs-interview-tier2). [Chapter 2](#azs-networking) shows how to set up NAT Gateway.

> **Watch out!** App settings and connection strings **swap with the slot** unless you mark them as **deployment slot settings**. If staging points at a staging database and the setting isn't sticky, the swap carries the staging database connection into production. Make environment-specific settings sticky, and test with swap with preview.

> **Mini-challenge:** the storefront plan has three P1v4 VMs. It hosts the storefront, its staging slot and a small admin site. In a load test, a memory leak in the admin site pushes every VM to 95% memory, and the storefront slows down. What is happening, and what are your two choices?

<details><summary>Answer</summary>

Every app on a plan runs on every VM of the plan. So the admin site's leak uses memory on the same VMs as the storefront. Slots also run there.

- Choice one: move the admin site to its own small plan, so it cannot affect the storefront.
- Choice two: keep it on the plan, use per-app scaling to limit it to fewer VMs, and fix the leak.

For a path that earns money, like checkout, choice one is the standard.

</details>

**Interview check.** *Can App Service scale to zero?* No. At least one instance per plan always runs and is billed. So idle-heavy workloads belong on Functions or Container Apps.

> 🔗 **Deep dive:** the basics of App Service, with SwiftBite's Partner Portal, are in [1. Azure App Service: the hotel room](#services-compute/h-1-azure-app-service-the-hotel-room). Blue-green and canary strategies with slots are in [Strategy 3: blue-green](#services-deployments/h-strategy-3-blue-green). Front Door with a Private Link origin is in [Front Door Premium with a WAF policy and a Private Link origin](#az-load-balancing/h-front-door-premium-with-a-waf-policy-and-a-private-link-origin-bicep). Managed identity on App Service is in [App Service, Functions and Container Apps: the identity endpoint](#sec-managed-identity/h-app-service-functions-and-container-apps-the-identity-endpoint).

### Azure Functions

#### What it is and the problem it solves

**Azure Functions** runs small pieces of code when something happens. An HTTP request arrives, a message lands on a Service Bus queue, a file is uploaded, a timer fires, or a Cosmos DB document changes.

Each of these is a **trigger**. **Bindings** let a function read from and write to other services with a few lines of settings. So moving a message from a queue to a table takes very little code.

**An everyday comparison:** a **taxi**. You do not own, insure or park a car. You pay for the ride.

When fifty people need rides at once, fifty taxis come. When nobody needs one, you pay nothing. The catch is that the taxi must first drive to you.

This is the **cold start**. One difference: a taxi firm runs out of cars. Functions can send hundreds of copies to the same small database. You must set the limit.

A **Functions host** process watches the trigger sources. A **scale controller** decides how many copies to run, based on the number of events or waiting work. For .NET, use the **isolated worker model** for new apps.

It runs your code in its own process. The older in-process model had an announced end of support in November 2026. Check the current docs and move any in-process apps that remain.

Functions solves one problem: **connecting services and handling events with no servers to manage**. The work is short, started by events, often comes in bursts and is often idle.

**In plain English:** Functions runs a small piece of your code each time something happens. For example, a message arrives or a file lands. It charges you for those runs. When nothing happens, there's nothing to pay for and nothing to look after.

**The hosting plans** are where most confusion lives, and where the 2025–2028 changes matter:

| Plan | OS | Scale to zero | Cold start | VNet | Status and notes |
|---|---|---|---|---|---|
| **Flex Consumption** | **Linux only** | Yes | Reduced by optional **always-ready** instances | Yes | **GA since 19 November 2024**. Per-function scaling, a choice of instance memory sizes, the default for new serverless apps |
| **Consumption** (Linux) | Linux | Yes | Yes | No | **No new features after 30 September 2025; retired after 30 September 2028.** Migrate to Flex Consumption |
| **Consumption** (Windows) | Windows | Yes | Yes | No | Unaffected by the Linux retirement; still the pay-per-execution option for Windows-only code |
| **Premium** (Elastic Premium) | Windows and Linux | No | Avoided by **pre-warmed** instances | Yes | Always-on minimum instances, longer runs, slots, the strongest option for Windows code that needs VNet |
| **Dedicated** | Windows and Linux | No | No, with Always On | Yes | Runs on an App Service plan; use spare capacity on a plan you already pay for |
| **Container Apps hosting** | Linux containers | Yes | Yes | The environment's | Functions alongside your other containers in one Container Apps environment |

"Six kinds of taxi," Vikram says. "Which column do I read first?"

"The one called OS," Ritu says. "If the code needs Windows, our default plan is already out."

"And who still needs Windows?"

Amit raises a hand. "The function that stamps the invoices."

Execution time limits, memory per instance and maximum instance counts differ by plan and have changed over time. Check the **Azure Functions hosting options** page before you design around a number.

> **Watch out!** Flex Consumption is **Linux-only**. A function that depends on Windows (a .NET Framework 4.8 library, a COM component, a Windows-only native binary) can't move there. Its paths are Windows Consumption (unaffected by the Linux retirement), Premium on Windows, Dedicated on Windows, or a port to modern .NET on Linux.

#### When to use it and when not

**Reach for Functions when:**

- The work is **triggered by an event** and **short per unit**: process a message, resize an image, react to a blob, call a webhook.
- The load is **bursty or mostly idle**: notifications at dinner time, a monthly report, a flood of uploads after a launch.
- It's **glue between Azure services**: "when X happens in Service Bus, do Y in Cosmos DB".
- You need a **long-running workflow in code** with timers, waits for human approval and fan-out. That's **Durable Functions**.

**Don't use it when:**

- Each piece of work is **long and uses much CPU**, like converting a 40-minute video. Plan limits and the price per run make this costly and likely to break. A Spot scale set or a Container Apps job fits better.
- It's a **full web app** with pages, sessions and many routes. App Service or Container Apps will be easier to understand.
- You need **predictable, low latency even for the slowest requests** and can't pay for always-ready or pre-warmed instances.
- You'd end up with **hundreds of tiny functions** and no ownership boundaries. Group them into function apps by domain.

**Functions and similar services.**

- Compared with **Container Apps**, Functions has better triggers, bindings and a true pay-per-use price. It is weaker when you deploy a whole service or need sidecars (helper containers).
- Compared with **Logic Apps**, Functions is written in code. Logic Apps is built in a visual designer with hundreds of connectors (see the Integration chapter).
- Compared with **App Service WebJobs**, Functions is the modern choice for almost every new case.

Which plan, in one picture:

```mermaid
flowchart TB
  S["New function app"] --> W{"Needs Windows<br/>or a Windows-only library?"}
  W -- "Yes" --> WV{"Needs VNet, slots<br/>or no cold start?"}
  WV -- "Yes" --> PREM["Premium plan on Windows"]
  WV -- "No" --> WCON["Windows Consumption"]
  W -- "No" --> SP{"A plan with spare<br/>capacity already paid for?"}
  SP -- "Yes" --> DED["Dedicated plan"]
  SP -- "No" --> LIVE{"Runs next to<br/>your containers?"}
  LIVE -- "Yes" --> ACAH["Container Apps hosting"]
  LIVE -- "No" --> FLEX["Flex Consumption<br/>the default"]
```

*No path ends at Linux Consumption. Each existing Linux Consumption app gets a move task with a date well before 30 September 2028.*

**A worked example: two HorizonCloud apps.**

- The order notifications app is modern .NET with no Windows need. It runs alone and has no spare plan to use. So it goes to **Flex Consumption**.
- The Horizon Shop function that stamps invoices uses a .NET Framework PDF library that runs only on Windows. It must also reach a private storage account. So "Windows?" is yes and "VNet?" is yes: **Premium on Windows**. A task is logged to move the library to modern .NET and then to Flex.

#### Cold starts, and what actually helps

A cold start is everything between "an event arrived and no copy is ready" and "your code runs". The platform must:

- get a machine;
- start the host;
- load your code package;
- start the worker;
- run your start-up code;
- open connections.

On an idle app that scaled to zero, the first request waits for all of this.

What helps, roughly in order of impact:

1. **Always-ready instances** on Flex Consumption, or **pre-warmed instances** on Premium. You pay for them continuously, so set them per function group (HTTP, for example) only where latency matters.
2. **A smaller deployment package and fewer dependencies.** Every assembly or module loaded at startup is time the caller waits.
3. **Cheaper startup code.** Don't fetch configuration from five services in the constructor. Load things only when you need them, where you can.
4. **Reuse connections.** Create `HttpClient`, `ServiceBusClient` and `CosmosClient` once per instance, not per invocation. This also prevents the SNAT exhaustion from the App Service field notes.
5. **ReadyToRun or native AOT for .NET**, where your bindings and libraries support it; measure before and after.

**A worked example: where a cold start's time goes, illustrative.** HorizonCloud measured the notifications app's HTTP status endpoint after an idle night:

| Step | Before tuning | After tuning |
|---|---|---|
| Allocate an instance and start the host | About 1.5 s | About 1.5 s |
| Load the deployment package | About 1.2 s | About 0.4 s, after trimming unused packages |
| Run startup code | About 2.5 s, fetching settings from three services | About 0.3 s, settings from app settings and Key Vault references |
| First request | About 5.2 s | About 2.2 s |
| With one always-ready instance for the HTTP group | — | No cold start for the first request |

A smaller package and less start-up code more than halved the cold start, at no cost. Always-ready removed it for the one group where users were waiting. The price is one VM billed day and night.

> **Aha!** On Flex Consumption, **per-function scaling** means HTTP functions, blob functions and Durable Functions in one app scale as separate groups. Many queue messages do not take machines away from your HTTP API. You can also give always-ready instances to the HTTP group only.

#### Durable Functions

Plain functions should be short and keep no state. **Durable Functions** adds **orchestrations** (long workflows written as normal code). The code calls activities, waits for events and can sleep for days. Progress is saved automatically. If the machine dies, the orchestration **replays** its history and continues where it stopped.

**An everyday comparison:** a recipe card where you tick each step when it is done. If someone calls you away, you come back, read the ticks and continue from the first step with no tick.

Replay is reading the ticks. One difference: the code *runs again* from the start on each replay and only skips the finished activities. So that code must give the same result every time (deterministic). For example, code that asks the clock for the time gets a new answer on each replay.

The pieces:

- An **orchestrator function** describes the workflow. It must be **deterministic**, because it's replayed: no `DateTime.UtcNow` (use the context's current time), no random numbers, no direct I/O.
- **Activity functions** do the real work: call APIs, write to databases, send messages.
- **Entity functions** hold small pieces of state addressed by a key, like a counter per course.
- A **storage backend** keeps the history. Azure Storage has been the default for a long time. Microsoft also offers the managed **Durable Task Scheduler**; check its current status and the supported backends for your plan before you choose.

Horizon Learn's course-publishing workflow, which waits for the transcoding farm from the VM section:

```mermaid
sequenceDiagram
  autonumber
  participant API as Publish HTTP function
  participant ORC as PublishCourse orchestrator
  participant ACT as Activities
  participant Q as Service Bus queue
  participant FARM as Transcoding scale set
  API->>ORC: start orchestration for course 8812
  ORC->>ACT: ValidateCourseMetadata
  ORC->>ACT: fan out one RequestTranscode per video
  ACT->>Q: send 14 transcode jobs
  FARM->>Q: receive and process jobs
  FARM->>API: raise TranscodeComplete events
  API->>ORC: deliver external events
  ORC->>ORC: wait for all 14, or a 6 hour timer
  ORC->>ACT: GenerateCaptions and PublishToCatalogue
  Note over ORC: if the timer wins, call NotifyAuthor instead and stop
```

*The workflow costs almost nothing while it waits. It is not running. Its state is saved, and it wakes up at the next event.*

> **Where this stops:** Durable Functions is a workflow tool for developers. It is not for business users who want to draw the process; that is Logic Apps. Also, every step writes history to storage. So thousands of tiny steps per second work better as plain functions on a queue.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Plan** | Flex Consumption | **Flex Consumption** for Linux; Premium for Windows needs, slots or the strictest latency; no new Linux Consumption apps |
| **Inbound** | Function keys on HTTP triggers | **Private Endpoint** and public access disabled for internal APIs; APIM or Front Door in front of public ones; Entra ID authentication instead of shared keys where callers support it |
| **Outbound** | Default | **VNet integration** with a NAT Gateway on the subnet for stable egress |
| **Host storage** | A storage account | A **dedicated storage account** per function app, reached through **private endpoints** (blob, queue, table) with **identity-based connections** and shared key access disabled where supported |
| **Identity** | System-assigned | **User-assigned managed identity**; identity-based trigger connections (for example the `__fullyQualifiedNamespace` setting suffix for Service Bus) instead of connection strings |
| **Secrets** | Local settings | **Key Vault references**; no secrets in app settings |
| **Scaling** | Defaults | A **maximum instance count** that the databases behind the app can handle; per-instance **concurrency** tuned per trigger; always-ready only on latency-sensitive groups |
| **Resilience** | Defaults | Retry policies on triggers that support them; dead-letter handling for Service Bus; idempotent handlers because every trigger can deliver twice |
| **Zones and DR** | Single zone | Zone redundancy where the plan and region support it (check the current docs); a second region deployed from the same Bicep; Durable task hubs per region |
| **Observability** | Application Insights | Application Insights with sampling, and log levels set per category so a very busy code path doesn't fill the workspace with logs |
| **Cost traps** | None | Always-ready and pre-warmed instances billed around the clock; Premium minimums; the cost of logs from functions that log too much; storage transactions from Durable Functions polling |

**A worked example: sizing the cap for order notifications, illustrative.** Each notification handler opens up to 2 connections to Cosmos DB and the template service. The services behind it can safely handle about 1,500 concurrent connections in total.

| Setting | Uncapped | HorizonCloud's cap |
|---|---|---|
| Maximum instance count | Whatever the scale controller decides, possibly hundreds | 40 |
| Concurrent messages per instance | Default | 16 |
| Concurrent handlers | Unbounded | 40 × 16 = 640 |
| Downstream connections | Unbounded | About 1,280, inside the limit |

On a sale day, 200,000 messages may be waiting. They now clear over minutes instead of seconds, and no other service is overloaded. The queue holds the extra work. That is its job.

> **Watch out!** "Scales automatically" also means it can overload your database. A Service Bus backlog of 200,000 messages can bring hundreds of instances, each opening a connection pool to Azure SQL. Set the **maximum instance count** and the trigger's **concurrency** so that the two numbers multiplied stay below what the database can handle.

> **Where this stops:** Functions is for short pieces of work. It has limits on run time and memory, no deployment slots on Flex Consumption, and a price per run. These all cause trouble when work runs for minutes or the load never stops. Then use a Container Apps job, an App Service plan or a VM.

**Special cases and exceptions:**

- **Every trigger can deliver twice.** A Service Bus message whose lock expires mid-handler is delivered again. Make handlers idempotent, for example by recording the notification ID before sending.
- **A history that never stops growing.** An orchestration that loops for ever (a monitor, for example) keeps adding history, so replay becomes slow. Restart it from time to time with `ContinueAsNew`.
- **Changing an orchestrator while copies are running.** Running orchestrations replay their history against the *new* code. If you add or reorder an activity, the replay no longer matches. See the mini-challenge below.

#### Reference architecture

Horizon Shop's order notifications: a Service Bus topic feeds a Flex Consumption app that sends email and push messages, with everything reached privately.

```mermaid
flowchart LR
  SB["Service Bus"] --> FN["Azure Functions<br/>Flex Consumption"]
  subgraph VNET["Virtual Network: Horizon Shop spoke"]
    INT["Integration subnet"]
    PEST["Private Endpoint<br/>host storage"]
    PECO["Private Endpoint<br/>Cosmos DB"]
    NAT["NAT Gateway"]
  end
  FN --> INT
  INT --> PEST
  PEST --> ST["Storage Account"]
  INT --> PECO
  PECO --> CDB["Azure Cosmos DB"]
  INT --> NAT
  NAT --> MAIL["Email and push providers"]
  FN --> KV["Key Vault"]
  FN --> AI["Azure Monitor"]
```

*The function's own storage account is on the critical path. If the host cannot reach it, it cannot start. So it gets private endpoints like any other data store.*

#### Configure it

```bash
# A Flex Consumption app with a user-assigned identity
az functionapp create \
  --resource-group rg-horizon-shop-prod-uks \
  --name func-horizon-notify-prod-uks \
  --storage-account sthorizonnotifyprod \
  --flexconsumption-location uksouth \
  --runtime dotnet-isolated --runtime-version 10.0 \
  --assign-identity id-horizon-notify-prod-uks

# Cap scale-out and choose the instance memory size
az functionapp scale config set \
  --resource-group rg-horizon-shop-prod-uks \
  --name func-horizon-notify-prod-uks \
  --maximum-instance-count 40 \
  --instance-memory 2048

# Keep one instance warm for the HTTP group only
az functionapp scale config always-ready set \
  --resource-group rg-horizon-shop-prod-uks \
  --name func-horizon-notify-prod-uks \
  --settings http=1

# Outbound through the VNet
az functionapp vnet-integration add \
  --resource-group rg-horizon-shop-prod-uks \
  --name func-horizon-notify-prod-uks \
  --vnet vnet-horizon-shop-prod-uks --subnet snet-func-integration
```

*Shape only: check `az functionapp create --help` and the supported runtime versions for Flex Consumption.*

The Bicep shape for Flex Consumption, including the identity-based deployment storage:

```bicep
// Shape only: check the current API version and property names.
param location string = 'uksouth'
param identityId string
param deploymentContainerUrl string   // a blob container in the app's storage account
param integrationSubnetId string

resource plan 'Microsoft.Web/serverfarms@2024-04-01' = {
  name: 'asp-horizon-notify-prod-uks'
  location: location
  kind: 'functionapp'
  sku: { tier: 'FlexConsumption', name: 'FC1' }
  properties: { reserved: true }   // Linux only
}

resource func 'Microsoft.Web/sites@2024-04-01' = {
  name: 'func-horizon-notify-prod-uks'
  location: location
  kind: 'functionapp,linux'
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${identityId}': {} }
  }
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    virtualNetworkSubnetId: integrationSubnetId
    functionAppConfig: {
      deployment: {
        storage: {
          type: 'blobContainer'
          value: deploymentContainerUrl
          authentication: {
            type: 'UserAssignedIdentity'
            userAssignedIdentityResourceId: identityId
          }
        }
      }
      scaleAndConcurrency: {
        maximumInstanceCount: 40
        instanceMemoryMB: 2048
        alwaysReady: [ { name: 'http', instanceCount: 1 } ]
      }
      runtime: { name: 'dotnet-isolated', version: '10.0' }
    }
    siteConfig: {
      minTlsVersion: '1.2'
      appSettings: [
        { name: 'AzureWebJobsStorage__accountName', value: 'sthorizonnotifyprod' }
        { name: 'AzureWebJobsStorage__credential', value: 'managedidentity' }
        { name: 'ServiceBus__fullyQualifiedNamespace', value: 'sb-horizon-shop-prod-uks.servicebus.windows.net' }
      ]
    }
  }
}
```

The identity needs data-plane roles on the storage account and the Service Bus namespace. For example, it needs Storage Blob Data Owner for the host's blobs and Azure Service Bus Data Receiver for the trigger. Check the identity-based connections page for the full role list per trigger.

#### Field notes

> **War story:** Amit's first transcoder was a function on Windows Consumption. Short videos worked. Longer ones passed the plan's time limit, and the platform stopped the function in the middle. He raised the limit to the plan's maximum. That helped for a week, until course authors started to upload full lectures.
>
> Nobody had told him that Functions is for short pieces of work, so he did the sensible thing with the tool he had. Ritu's later standard says it clearly: **if one piece of work needs minutes of full CPU, it is not a function**. Transcoding moved to the Spot scale set. The function kept the part it did well: reacting to the upload and putting the job in a queue.

> **Interview tip:** if someone asks "what replaces Linux Consumption?", do not stop at "Flex Consumption". Add three facts that show you have done a migration. Flex is **Linux-only**. It has **no deployment slots** (so you need another safe way to release). And Windows Consumption is **not** part of the retirement.

**Interview check.** *Your Durable orchestrator calls `DateTime.UtcNow` and behaves strangely after a restart. Why?* The orchestrator is replayed from history, so non-deterministic calls return different values on each replay; use the orchestration context's current time instead.

> **Mini-challenge:** thirty `PublishCourse` orchestrations are waiting for their videos to be converted. A developer releases a change that adds a `GenerateThumbnails` activity before `GenerateCaptions`. What happens to the thirty, and how should the change have been released?

<details><summary>Answer</summary>

When each one wakes up, it replays its history against the new code. The history says "my next step was `GenerateCaptions`", but the code now says `GenerateThumbnails`. So the replay does not match, and those orchestrations fail with a non-determinism error (check the current docs for how your version reports it).

Release changes that break replay side by side. Use a new orchestrator name or version for new copies, and keep the old one until its running copies finish. Changes that only add steps *after* the current waiting point are safer, but test replay in both cases.

</details>

> 🔗 **Deep dive:** the basics of Functions, the full plan family and the Durable Functions patterns with SwiftBite's examples are in [2. Azure Functions: the taxi](#services-compute/h-2-azure-functions-the-taxi). Idempotent handlers and poison messages are in the Messaging track at [Poison messages, DLQs and sagas](#messaging-failures). Identity-based connections are in [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings).


### Azure Container Apps

#### What it is and the problem it solves

**In plain English:** Container Apps runs your containers and adds or removes copies based on real demand, starting from zero. Microsoft runs the Kubernetes underneath. You get most of the power of Kubernetes without owning a cluster.

**Azure Container Apps (ACA)** runs containers, and you do not have to run Kubernetes. You give it images. It gives you:

- HTTPS for incoming traffic;
- scaling from zero to many copies on almost any signal;
- fixed revisions (versions) with traffic splitting;
- apps that find each other by name;
- jobs, optional Dapr and GPUs.

Underneath, Microsoft runs Kubernetes, **KEDA** for event-based scaling, **Envoy** for incoming traffic and **Dapr** (ready-made helpers for distributed apps). You never see, upgrade or patch the cluster.

**An everyday comparison:** a **serviced apartment**. You get more room and freedom than in a hotel. You have your own kitchen (any language, any image, helper containers) and your own front door (internal or external access). You also have space for long stays (workers, jobs).

The building, lifts and cleaners are still someone else's job. One difference: a real apartment is still there when you come home. An app with a minimum of zero is put away when idle and built again at the next request. That is the cold start.

The vocabulary, in one list:

- An **environment** is the boundary. It owns one VNet integration, one internal DNS zone, one log destination and one ingress layer. Apps in the same environment call each other at `http://<app-name>`.
- A **container app** is a long-running service or worker. It has **replicas** (running copies) and **revisions**.
- A **revision** is a fixed copy (it never changes) of the app's template: image, environment variables, scale rules, resources. Changing any of these creates a new revision. Changing **application-scope** settings (secrets, ingress, registries, Dapr settings) doesn't.
- A **job** runs a container to completion: manually, on a schedule, or on an event such as a queue message.
- A **workload profile** is the kind of capacity an app runs on. An environment on the **workload profiles** model can mix them:
  - the **Consumption** profile, serverless, billed per vCPU-second and GiB-second while replicas run, with scale to zero;
  - **Dedicated** profiles, reserved VM-based capacity of a family and size you choose, billed per instance even if it is not full;
  - **GPU profiles**: there are **serverless GPUs** on **Consumption GPU profiles** (NVIDIA **A100** and **T4**, scale to zero, per-second billing, **GA since March 2025**). There are also Dedicated GPU profiles, which **must be added when the environment is created**.

ACA fills the gap between App Service and AKS. Teams with many small services want Kubernetes-like power (any container, sidecars, event-based scaling, canary releases). They do not want Kubernetes-like work (cluster upgrades, node groups, incoming traffic controllers, security patching).

**Three mechanisms you need to understand by name:**

1. **KEDA scale to zero.** Each app has **scale rules**. They can use HTTP requests at the same time, TCP connections, CPU or memory. They can also use a KEDA event source such as Service Bus queue length, Event Hubs lag, Kafka consumer lag or a timer. You set **minimum** and **maximum replicas** (copies). With a minimum of zero, an idle app costs nothing. When an event arrives, KEDA starts one copy, and the first request waits for this **cold start**. It is better to scale on "how much work is waiting" than on CPU. CPU rises only after work has piled up.
2. **Dapr.** An optional helper container that gives your code a simple local API for publishing messages, saving state, calling other services, secrets, bindings, actors and workflows. Your code says "publish this". A **component** (setting) on the environment decides if that means Service Bus or Kafka. For example, the team could change from one to the other, and the basket code would stay as it is. Use Dapr when it really removes code or ties to one product, not only because it is there.
3. **Revisions and traffic splitting.** In **single-revision mode**, a new revision replaces the old one once it's healthy. In **multiple-revision mode**, several revisions run side by side and you set **traffic weights** between them, which is how you run a canary. **Labels** give a revision its own stable URL, so testers can reach the canary directly before it takes any real traffic.

How a canary release moves through revisions:

```mermaid
stateDiagram-v2
  [*] --> Provisioning: deploy image 2.8.0
  Provisioning --> Running: probes pass
  Provisioning --> Failed: probes fail
  Running --> Canary: weight 10 per cent, label canary
  Canary --> Promoted: errors and latency within budget
  Canary --> RolledBack: weight back to 0
  Promoted --> Live: weight 100 per cent
  RolledBack --> Deactivated
  Live --> Deactivated: a newer revision is promoted
  Failed --> Deactivated
  Deactivated --> [*]
```

*The old revision keeps running until you set its share of traffic to zero. So going back is a traffic change, not a new release.*

#### When to use it and when not

**Reach for Container Apps when:**

- You have **containerised microservices, APIs and workers**, especially several that call each other.
- Load is **event-driven or spiky**, and scaling on queue depth or stream lag matters more than CPU.
- You want **scale to zero** for services that are idle most of the day.
- You want **canary releases** and blue-green without installing Argo Rollouts or a service mesh.
- You need **GPU inference** for a model that's idle much of the time: serverless GPUs scale to zero and bill per second.
- You have **scheduled or event-driven batch** work: Container Apps jobs replace "a VM with a cron job".

**Don't use it when:**

- You need the **Kubernetes API itself**: custom operators and CRDs, DaemonSets, privileged containers, a service mesh you configure, or node-level tuning. That's AKS.
- You need **Windows containers**. ACA runs Linux containers.
- It's a **single web app** with steady traffic and a team that knows App Service well. App Service with slots is simpler.
- You need **sub-second response on the first request after quiet** but won't pay for a minimum replica. Either set the minimum or pick a different service.

**ACA vs its siblings.** Against **AKS**, ACA needs less work to run, but gives you less control. the Kubernetes track scores the two across twelve dimensions. Against **Functions**, ACA is better when you deploy a whole service.

Functions is better for triggers and bindings. You can also host Functions *inside* an ACA environment to get both. Against **App Service**, ACA is better at scale to zero, event-driven scaling and multi-service patterns.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Environment type** | Workload profiles model, Consumption profile | **Workload profiles** model (not the older Consumption-only type); Dedicated profiles for steady, heavy apps; GPU profiles only where needed |
| **Networking** | Microsoft-managed VNet | **Your own VNet**, a dedicated subnet sized for growth (check the current minimum for the workload profiles model), an **internal** environment, Azure Front Door or Application Gateway in front |
| **Egress** | Default | **User-defined routes** to a hub firewall or a **NAT Gateway** on the environment's subnet; check which egress options your environment type supports |
| **Zones** | Off | **Zone redundancy** enabled when you create the environment (it needs your own VNet and can't be added later; check the current docs) |
| **Identity** | System-assigned | **User-assigned managed identity** for registry pulls (`AcrPull`), Key Vault and data access; identity-based KEDA scaler authentication instead of connection strings |
| **Secrets** | Inline secrets | **Key Vault references** for secrets; restart the revision after rotation so replicas pick up the new value |
| **Ingress** | External | **Internal** ingress for service-to-service; external only behind a WAF; **HTTPS only**, minimum TLS 1.2; client certificates or Entra ID auth where callers support them |
| **Health** | Defaults | **Startup, readiness and liveness probes** that match the app's real start-up time; liveness never checks a database |
| **Scaling** | Min 0, small max | **Minimum 2** on hot-path APIs so there's no cold start and no single replica; minimum 0 for workers and webhooks; a **maximum** that the systems behind it can handle; scale rules on signals that rise early |
| **Release** | Single-revision mode | **Multiple-revision mode** with labels and weighted canaries for customer-facing apps |
| **Observability** | Log Analytics | Container logs to Log Analytics with a sensible plan; OpenTelemetry in the app; the environment's managed OpenTelemetry agent where it fits |
| **Cost traps** | None | **Dedicated profile minimums** billed whether full or empty; **GPU apps with a minimum above zero**, which bill a GPU around the clock; too many logs; oversized replicas |

**A worked example: a canary that saved a Saturday, illustrative.** The basket API's version 42 changes how discount codes are validated. It goes out in multiple-revision mode at 10%.

| Minutes after release | Requests to v41 | Requests to v42 | Error rate v41 | Error rate v42 |
|---|---|---|---|---|
| 0 to 15 | 1,800 a minute | 200 a minute | 0.2% | 0.3% |
| 15 to 30 | 1,800 a minute | 200 a minute | 0.2% | 2.1%, rising |
| 31 | 2,000 a minute | 0 | 0.2% | — |

At minute 31, the release pipeline sees that v42's error rate is over the limit. It sets v42's traffic to zero. About 60 shoppers saw an error. If v42 had replaced v41 completely, all 2,000 a minute would have. The bug was a currency format for EU shoppers that the tests did not cover.

> **Where this stops:** Container Apps hides the cluster. So anything that needs the cluster is not possible: DaemonSets, privileged containers, CRDs and node tuning. Some environment settings, such as your own VNet and zone redundancy, are fixed when you create it. Get them right on day one, because a change means a new environment.

**Special cases and exceptions:**

- **Two revisions, one database.** In a canary, v41 and v42 use the same database at the same time. A database change must work for both. First add columns, then release the code, and remove old columns later (expand and contract).
- **The maximum is reached.** When a worker hits its maximum replicas, the backlog grows silently. For example, the order worker looks healthy and shows no error, but shoppers wait longer and longer. Alert on the age of the oldest message, not just on errors.
- **Bursts and polling.** KEDA checks the queue at set intervals. So a burst waits for the next check before new copies start. If delay matters a lot, keep a minimum replica. Do not check so often that you overload the broker.

#### Reference architecture

This is HorizonCloud's container platform from month 4. It has the Shop catalogue and basket APIs, and the order worker scaled on Service Bus. It also has the nightly report job that replaced the cron VM, and the Insights assistant's inference app on a serverless GPU.

```mermaid
flowchart TB
  U["Shoppers and learners"] --> AFD["Azure Front Door"]
  AFD --> PE["Private Endpoint"]
  subgraph ENV["Azure Container Apps environment, internal, zone redundant"]
    CAT["catalogue-api<br/>Dedicated profile, min 2"]
    BSK["basket-api<br/>Consumption, min 2"]
    STK["stock-api<br/>Consumption, min 2"]
    ORD["order-worker<br/>no ingress, min 0"]
    RPT["nightly-report job<br/>scheduled"]
    INF["assistant-inference<br/>serverless T4 GPU, min 0"]
  end
  PE --> CAT
  PE --> BSK
  BSK -->|"HTTP"| STK
  SB["Service Bus"] --> ORD
  BSK --> CDB["Azure Cosmos DB"]
  ACR["Azure Container Registry"] --> ENV
  KV["Key Vault"] --> ENV
  ENV --> LOG["Log Analytics"]
```

*One environment has four kinds of capacity. Dedicated is for the steady catalogue. Consumption is for the basket, stock service and worker, whose load jumps. A timed job makes the report, and a serverless GPU does inference.*

**A worked example: removing the cron VM.** The nightly report used a whole VM for one timer entry. Now it is a Container Apps **scheduled job**:

- timer `0 2 * * *` (02:00 UTC);
- one copy, with a time limit of 30 minutes and one retry on failure;
- it runs for about 15 minutes on the Consumption profile and is billed only while it runs.

The old VM was billed 24 hours a day and needed patching, backup and an SSH port. The job needs none of these. One night the report failed because a source table was locked. The retry worked 20 minutes later, and nobody was woken.

**Why at least 2 copies on busy paths:** with one copy, any restart, image update or machine move leaves nothing serving for a moment. A zone failure takes the only copy.

"But nobody shops at three in the morning," Ashok says. "Why do I pay for two copies then?"

"Because I can't choose the hour of the failure," Ritu says. "With two copies in different zones, shoppers don't notice it. The price is one more small copy."

Ashok writes it down. "Small, you said."

**Naming rule for Container Apps.** A Container App uses only its **service name** (`catalogue-api`, `basket-api`, `stock-api`, `order-worker`). Container App names are limited to 32 characters, and the environment (`cae-horizon-prod-uks`) and the resource group (`rg-horizon-platform-prod-uks`) already say "prod" and "UK South". The long `ca-horizon-<service>-prod-uks` pattern would break the limit for `ca-horizon-catalogue-api-prod-uks` (33 characters). Every later chapter uses these short names.

How KEDA scales the order worker from zero:

```mermaid
sequenceDiagram
  autonumber
  participant SB as Service Bus queue
  participant K as KEDA scaler
  participant ACA as Container Apps platform
  participant W as order-worker replica
  Note over SB,W: quiet period, zero replicas, zero cost
  SB->>K: polled length is 0
  SB->>SB: checkout publishes 900 messages
  K->>SB: next poll sees 900 waiting
  K->>ACA: target is 900 over 50 per replica, so 18 replicas
  ACA->>W: start replicas, pull image, run probes
  W->>SB: receive, process, complete
  K->>SB: queue drains to 0
  K->>ACA: after the cool-down, scale to 0
```

*The polling interval and the cool-down period are the two settings that decide how fast the worker starts and how long it stays. Check the current defaults.*

#### Configure it

```bash
# An internal, zone-redundant environment on the workload profiles model
az containerapp env create \
  --resource-group rg-horizon-platform-prod-uks \
  --name cae-horizon-prod-uks \
  --location uksouth \
  --enable-workload-profiles \
  --infrastructure-subnet-resource-id "$ACA_SUBNET_ID" \
  --internal-only true \
  --zone-redundant \
  --logs-destination log-analytics \
  --logs-workspace-id "$LAW_ID" --logs-workspace-key "$LAW_KEY"

# A Dedicated profile for the catalogue, and a serverless T4 GPU profile for inference
az containerapp env workload-profile add \
  --resource-group rg-horizon-platform-prod-uks --name cae-horizon-prod-uks \
  --workload-profile-name general-d4 --workload-profile-type D4 \
  --min-nodes 1 --max-nodes 4

az containerapp env workload-profile add \
  --resource-group rg-horizon-platform-prod-uks --name cae-horizon-prod-uks \
  --workload-profile-name gpu-t4 --workload-profile-type Consumption-GPU-NC8as-T4

# The order worker: no ingress, scales on queue length with a managed identity, to zero when idle
az containerapp create \
  --resource-group rg-horizon-platform-prod-uks \
  --name order-worker \
  --environment cae-horizon-prod-uks \
  --workload-profile-name Consumption \
  --image crhorizonproduks.azurecr.io/shop/order-worker:3.4.1 \
  --registry-server crhorizonproduks.azurecr.io \
  --registry-identity "$UAMI_ID" \
  --user-assigned "$UAMI_ID" \
  --min-replicas 0 --max-replicas 30 \
  --scale-rule-name orders-waiting \
  --scale-rule-type azure-servicebus \
  --scale-rule-metadata queueName=orders namespace=sb-horizon-shop-prod-uks messageCount=50 \
  --scale-rule-identity "$UAMI_ID"

# A canary for the basket API: multiple-revision mode, 10 per cent to the new revision
az containerapp revision set-mode \
  --resource-group rg-horizon-platform-prod-uks --name basket-api --mode multiple
az containerapp ingress traffic set \
  --resource-group rg-horizon-platform-prod-uks --name basket-api \
  --revision-weight basket-api--v41=90 basket-api--v42=10
```

*Shape only: check the GPU and Dedicated profile type names offered in your region with `az containerapp env workload-profile list-supported`, and check flags with `--help`.*

The worker in Bicep, with an identity-based KEDA rule:

```bicep
// Shape only: check the current API version and property names.
param location string = 'uksouth'
param environmentId string
param identityId string
param identityClientId string

resource worker 'Microsoft.App/containerApps@2025-01-01' = {
  name: 'order-worker'
  location: location
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${identityId}': {} }
  }
  properties: {
    environmentId: environmentId
    workloadProfileName: 'Consumption'
    configuration: {
      activeRevisionsMode: 'Single'
      registries: [
        { server: 'crhorizonproduks.azurecr.io', identity: identityId }
      ]
    }
    template: {
      containers: [
        {
          name: 'order-worker'
          image: 'crhorizonproduks.azurecr.io/shop/order-worker:3.4.1'
          resources: { cpu: json('0.5'), memory: '1Gi' }
          env: [
            { name: 'AZURE_CLIENT_ID', value: identityClientId }
            { name: 'ServiceBus__fullyQualifiedNamespace', value: 'sb-horizon-shop-prod-uks.servicebus.windows.net' }
          ]
        }
      ]
      scale: {
        minReplicas: 0
        maxReplicas: 30
        rules: [
          {
            name: 'orders-waiting'
            custom: {
              type: 'azure-servicebus'
              metadata: {
                queueName: 'orders'
                namespace: 'sb-horizon-shop-prod-uks'
                messageCount: '50'
              }
              identity: identityId
            }
          }
        ]
      }
    }
  }
}
```

#### Field notes

> **War story:** in month 5, Nisha moved the assistant's model from the idle GPU VM to a serverless T4 GPU on Container Apps. In the first week, she set the minimum to 1 copy, so the demo would never wait for a cold start. Ashok's weekly cost report then showed a GPU bill much like the old VM's. One GPU copy that always runs is billed day and night.
>
> The fix used KEDA, so no person had to remember to turn things off. The app got a **minimum of zero**, an HTTP scale rule, and a **cron scale rule** (timer rule). The timer keeps one warm copy from 08:00 to 19:00 UK time on weekdays, when analysts use the assistant. At other times, the first question waits for a cold start, and the team agreed that was fine. The bill fell to a small part of the VM's.

> **Watch out!** Model files make GPU cold starts long. If a model of several gigabytes is inside the image, every start from zero downloads several gigabytes. Keep images small. Test where to load the model from (a shared file drive or a download at start) against the time you can wait. Check the serverless GPU docs for current advice and regions, and ask for GPU quota before you need it.

> **Mini-challenge:** you rotate the payment partner's API key in Key Vault. The basket API's secret is a Key Vault reference. An hour later, the API still sends the old key. What happened, and what do you do?

<details><summary>Answer</summary>

Secrets are an **application-scope** setting in Container Apps. So a change does not create a new revision, and running copies keep the value they started with. The platform reads the new value from Key Vault, but running copies do not load it again.

Restart the active revision (or deploy a new one). Make "restart after a key change" a step in your written procedure. Or let the app read the secret from Key Vault itself with its managed identity and keep it for a short time.

</details>

**Interview check.** *Can you add a Dedicated GPU profile to an existing Container Apps environment?* Not according to the current docs. Dedicated GPU profiles must be added when the environment is created. Serverless GPUs use Consumption GPU profiles instead.

> 🔗 **Deep dive:** the basics of ACA with SwiftBite's domain services are in [3. Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment). The Kubernetes track covers environments, workload profiles and the request journey from zero. See [What an ACA environment is made of](#k8s-aks-vs-aca/h-what-an-aca-environment-is-made-of) and [Workload profiles and plans](#k8s-aks-vs-aca/h-workload-profiles-and-plans). The Messaging track covers KEDA and Dapr on ACA, with sizing arithmetic. See [8. KEDA on Azure Container Apps](#messaging-dapr-keda/h-8-keda-on-azure-container-apps) and [6. Dapr on Azure Container Apps](#messaging-dapr-keda/h-6-dapr-on-azure-container-apps).

### Azure Kubernetes Service

#### What it is and the problem it solves

**In plain English:** AKS gives you a real Kubernetes cluster. Microsoft looks after the control plane (the cluster's brain). You look after everything that runs on it, including the nodes (machines) and the upgrade calendar.

**AKS** is managed Kubernetes. Azure runs the control plane: the API server, the scheduler and etcd. You run the worker nodes, as scale sets in **node pools**, and everything you deploy on them.

In return you get the full Kubernetes API and the tools around it: Helm, operators, custom resources, service meshes, GitOps and any scheduling trick Kubernetes supports.

**An everyday comparison:** if Container Apps is a serviced apartment, AKS is **owning the block of flats** with a building manager who looks after the foundations. You choose the floors, locks and lifts, and you also repair them.

One difference: a building can go decades without repairs. A Kubernetes version stops being supported on a fixed date.

The current state of the platform, from the facts this track is built on:

- **Versions.** Kubernetes **1.37** reached GA on AKS in October 2026. The portal and CLI default to the version before the latest (N-1). Every supported version is **LTS-eligible**, which needs the **Premium tier** and an explicit opt-in.
- **Tiers.** **Free** has no SLA and suits about ten nodes or fewer. **Standard** adds the uptime SLA. **Premium** is Standard plus LTS.
- **AKS Automatic** went **GA on 16 September 2025**. It runs on the Standard tier and defaults to **Azure Linux**, **Azure CNI Overlay powered by Cilium** and **Node Auto Provisioning**. From 1.36, new Automatic clusters default to **Gateway API** through app routing.
- **Node Auto Provisioning** (Karpenter-based) is **GA since 17 July 2025**. It doesn't support Windows node pools or IPv6.
- **Ingress.** Upstream ingress-nginx maintenance ended in March 2026, and the app routing add-on's managed NGINX got patches only **until 30 November 2026**. The successor is app routing **Gateway API on Istio** with managed Gateway API CRDs, both GA.
- **Networking retirements.** **kubenet retires on 31 March 2028**; migrate to Azure CNI Overlay.
- **Node OS.** **Azure Linux 3.0** is the default from AKS 1.32. Azure Linux 2.0 images are removed from **31 October 2026** (first planned for 31 March), so pools still on 2.0 can't scale.

#### When to use it and when not

**Reach for AKS when** you need something only the Kubernetes API gives you. Examples are operators, CRDs, DaemonSets, privileged agents, a mesh you control, Windows containers and fine-grained GPU scheduling. **And** you need a platform team to own upgrades, node images, add-ons and incident response. Both conditions, not one.

**Do not use it when** the honest reason is "everyone uses Kubernetes" or "we might need it later". Container Apps covers most sets of small services with much less running work. A workload can move to AKS later if it really needs to. If you need AKS but have no platform team, start with **AKS Automatic**, which makes many of the later decisions for you.

HorizonCloud's position, written into Ritu's standard: **no AKS in year one**. The one candidate was Horizon Learn's live-streaming relay, which needed a vendor operator. The vendor also shipped a managed offering, and the team bought that instead.

**A worked example: the two-question test (both answers must be yes) on two cases.**

| Candidate | A Kubernetes-only requirement? | A team to own upgrades, nodes and add-ons? | Result |
|---|---|---|---|
| Live-streaming relay | Yes: a vendor operator with CRDs | No: Ritu's team is three people | No AKS; the vendor's managed offering |
| Shop catalogue API | No: plain HTTP with scale rules | Not needed | Container Apps |

"But everyone uses Kubernetes," Amit says.

"Then everyone can upgrade it, too," Ritu answers. "Here that would be the three of us, next to everything else."

Neither one got two yeses. The test is not against Kubernetes. One day HorizonCloud may have thirty services, a platform team and a real need for an operator. Then the same table says AKS.

> **Where this stops:** AKS gives you the Kubernetes API, not a finished platform. You must still build ready-made paths for teams, upgrade instructions, policy, monitoring and on-call duty. AKS Automatic removes many decisions, but the cluster, its version calendar and its incidents are still yours.

**Special cases and exceptions:**

- **Windows on Automatic.** Automatic relies on Node Auto Provisioning, which doesn't support Windows node pools. Windows containers mean Standard mode with Windows pools.
- **LTS needs Premium.** Long-term support needs the Premium tier and an explicit opt-in, so it isn't available on Automatic, which runs on Standard.
- **Apps on the system pool.** App pods on the system node pool can take resources from CoreDNS and other system parts. Keep your apps on user pools.

#### Production configuration checklist

| Area | Production setting |
|---|---|
| **Tier and mode** | **Standard** tier at least; **Premium** where you need LTS; **AKS Automatic** unless you have a reason for Standard mode |
| **Version policy** | An auto-upgrade channel and planned maintenance windows; never fall behind the supported window |
| **Networking** | **Azure CNI Overlay powered by Cilium**; no new kubenet clusters; **private cluster** or API server VNet integration; egress through a NAT Gateway or hub firewall |
| **Ingress** | **Gateway API** via app routing on Istio, or Application Gateway for Containers; **no new ingress-nginx** |
| **Identity** | **Workload Identity** with federated credentials; Entra ID with Kubernetes RBAC; local accounts disabled |
| **Nodes** | **Azure Linux 3.0** or Ubuntu 24.04; system and user pools separated; **NAP** or the cluster autoscaler; Spot user pools only for interruptible work |
| **Secrets** | Secrets Store CSI driver with the Key Vault provider and rotation |
| **Security** | Defender for Containers, Pod Security Admission at `restricted` where possible, Azure Policy for Kubernetes |
| **Zones** | Node pools across zones 1, 2 and 3; zone-redundant storage classes for stateful sets |
| **Cost traps** | Idle node pools, oversized system pools, autoscaler maximums with no limit, log ingestion from every container |

#### Reference architecture

```mermaid
flowchart TB
  U["Clients"] --> AFD["Azure Front Door"]
  AFD --> AGC["Application Gateway<br/>for Containers or Gateway API"]
  subgraph CLUSTER["Azure Kubernetes Service, Standard tier, zones 1 2 3"]
    SYS["System node pool<br/>Azure Linux 3.0"]
    USR["User pools<br/>Node Auto Provisioning"]
    SPOT["Spot pool<br/>interruptible jobs only"]
  end
  AGC --> USR
  ACR["Azure Container Registry"] --> CLUSTER
  KV["Key Vault"] --> CLUSTER
  ENTRA["Microsoft Entra ID"] --> CLUSTER
  CLUSTER --> NAT["NAT Gateway"]
  CLUSTER --> LOG["Log Analytics"]
```

*Every box inside the cluster is something your team must upgrade, size and fix. The decision matrix weighs this cost.*

#### Configure it

```bash
# AKS Automatic: the opinionated starting point
az aks create \
  --resource-group rg-horizon-platform-prod-uks \
  --name aks-horizon-prod-uks \
  --sku automatic \
  --location uksouth

# Or Standard mode with the current defaults spelled out
az aks create \
  --resource-group rg-horizon-platform-prod-uks \
  --name aks-horizon-std-prod-uks \
  --tier standard \
  --network-plugin azure --network-plugin-mode overlay --network-dataplane cilium \
  --os-sku AzureLinux \
  --zones 1 2 3 \
  --enable-oidc-issuer --enable-workload-identity \
  --enable-aad --disable-local-accounts \
  --attach-acr crhorizonproduks
```

```bicep
// Shape only: check the current API version and property names.
resource aks 'Microsoft.ContainerService/managedClusters@2025-05-01' = {
  name: 'aks-horizon-prod-uks'
  location: 'uksouth'
  sku: { name: 'Automatic', tier: 'Standard' }
  identity: { type: 'SystemAssigned' }
  properties: {
    agentPoolProfiles: [
      { name: 'systempool', mode: 'System', count: 3, vmSize: 'Standard_D4as_v7' }
    ]
  }
}
```

*Shape only: AKS Automatic decides much of the configuration for you; check its current requirements and the fields it allows you to set.*

#### Field notes

> **War story:** at Ritu's old company, a team ran a small AKS cluster with Azure Linux 2.0 nodes and missed the end-of-support notices. Nothing broke on the day support ended. Then, on a busy Monday in November 2026, the cluster tried to add nodes, and every attempt failed. The 2.0 node images are removed from **31 October 2026**. Pods waited for hours while the team rushed to upgrade to Azure Linux 3.0. Ritu's lesson for HorizonCloud: a cluster has a calendar, and someone must own it.

**Interview check.** *Your AKS cluster still uses the app routing add-on's managed NGINX. What's your plan?* Its patches ended on 30 November 2026. So migrate to Gateway API through app routing on Istio, or to Application Gateway for Containers. Do it route by route, behind the same front door.

> **Mini-challenge:** in year two, HorizonCloud runs AKS Automatic for a new data team. A vendor then ships an agent that only runs as a Windows container. What are the options, and which would you pick?

<details><summary>Answer</summary>

Automatic cannot add Windows node pools, because Node Auto Provisioning does not support them. The options are:

- a second, Standard-mode cluster with a Windows pool (one more cluster to look after);
- App Service for Windows containers, if the agent is a simple service;
- asking the vendor for a Linux version or a managed offering.

Pick the one that adds the least running work, usually App Service or the vendor's offering. Add a second cluster only when several Windows workloads justify it.

</details>

> 🔗 **Deep dive:** everything about AKS lives in the Kubernetes track, starting at [The CloudCart story](#k8s-story). For the ACA versus AKS decision, read [The decision playbook](#k8s-aks-vs-aca/h-the-decision-playbook) and [Running both side by side](#k8s-aks-vs-aca/h-running-both-side-by-side). Gateway API is in [Ingress, Gateway API and TLS](#k8s-ingress-gateway), and Node Auto Provisioning in [Nodes: the cluster autoscaler versus Node Auto Provisioning](#k8s-autoscaling/h-nodes-the-cluster-autoscaler-versus-node-auto-provisioning).

### Azure Container Instances

#### What it is and the problem it solves

**In plain English:** ACI starts a container when you ask, runs it, and stops billing when it stops. There is no platform around it: no scaling, no releases, no fixed address.

**Azure Container Instances (ACI)** runs a container, or a small group of containers, on demand. No cluster, no environment, no plan. You ask for a **container group** with a CPU and memory size, it starts, and you pay per second until it stops.

Containers in one group share a lifecycle, a network namespace and volumes, like a Kubernetes pod.

**An everyday comparison:** a **market stall for one day**. You do not rent a shop. You set up for an afternoon, sell, and pack up. One difference: a stall owner returns to the same spot next week. A restarted container group can come back with a different IP, as the story below shows.

ACI is active, with no retirement announced. Two newer capabilities matter:

- **Standby pools** keep a number of container groups pre-created and ready, so a request gets a running container in a fraction of the usual start time. A June 2025 announcement made them GA, though some Learn pages still label them "preview"; check the current docs for status and limits in your region.
- **NGroups**, a feature for managing many identical container groups as a set, has a status the facts for this track couldn't confirm. Treat it as "check the current docs" before you design around it.

Other services also use ACI underneath. AKS **virtual nodes** have historically scheduled pods onto ACI for burst capacity; check the current docs for the supported version of that integration.

#### When to use it and when not

**Reach for ACI when:**

- You need **one container, once**, or occasionally: a data fix, a migration script, a test harness, a short-lived build agent.
- You need **isolated, per-request sandboxes** started by another system, such as running untrusted user code in its own container group. Standby pools make this fast.
- You need **burst capacity** that starts quickly and disappears.

**Don't use it when:**

- It's a **long-running service** with ingress, scaling and releases. ACI has no autoscale, no revisions and no traffic splitting. Use Container Apps.
- It's a **recurring job**. Container Apps jobs give you schedules, event triggers, retries and shared networking and logging with your other services.
- You need a **stable public endpoint** over time. A container group's public IP can change when it restarts.

**ACI vs ACA jobs**, people often compare these wrongly: ACA jobs are better for anything recurring or event-driven that belongs with your other services. ACI is better for one-off runs, per-request sandboxes and workloads that must not share an environment with anything else.

**A worked example: the Insights backfill.** A one-time job calculates two years of merchant figures again. It runs as `aci-horizon-backfill-0412` (see Configure it below) with 2 vCPU, 4 GB and restart policy `Never`. It runs for about 12 minutes, writes its output and ends. HorizonCloud pays for about 12 minutes and nothing more.

Suppose someone copied a template with restart policy `Always`. The container would end, restart and run the job again all night, writing the same figures and billing every minute. The restart policy makes the difference between one job and an endless loop.

> **Where this stops:** ACI has no autoscale, no revisions, no traffic splitting and no fixed public address. It runs containers; it does not host services. Anything that should keep running, scale or be released safely belongs on Container Apps.

**Special cases and exceptions:**

- **Isolated runs that can call out.** A separate container per request protects memory and files. But untrusted code can still make outgoing calls. Send its traffic through the firewall and block everything by default.
- **Standby pools sized for a peak.** Waiting container groups are billed. Set the pool size from real request numbers, and make it smaller out of hours.

#### Production configuration checklist

| Area | Production setting |
|---|---|
| **Networking** | Deploy into a **delegated subnet** in your VNet; no public IP unless the container is a deliberate public endpoint |
| **Egress** | A hub firewall, or a **Standard** NAT Gateway: the facts for this track say **NAT Gateway StandardV2 isn't supported on delegated ACI subnets** |
| **Identity** | **User-assigned managed identity** for registry pulls and data access; no registry passwords in the group definition |
| **Images** | Pull from your private **Azure Container Registry**, pinned by digest for anything security-sensitive |
| **Secrets** | Secure environment variables or secret volumes, sourced from Key Vault at deploy time; never plain environment variables |
| **Start time** | **Standby pools** where start latency matters; small images otherwise |
| **Restart policy** | `Never` or `OnFailure` for jobs, `Always` only for deliberate long-runners |
| **Observability** | Container logs to Log Analytics through diagnostic settings |
| **Cost traps** | Groups that never stop (restart policy `Always` on a job), standby pools made large for a peak that never happens |

#### Reference architecture

Horizon Insights runs analysts' ad-hoc Python notebooks as isolated jobs. An API in Container Apps takes a request, claims a ready container group from a standby pool, and collects the result.

```mermaid
flowchart LR
  AN["Analyst request"] --> API["Azure Container Apps<br/>jobs API"]
  subgraph VNET["Virtual Network: Insights spoke"]
    POOL["Standby pool<br/>pre-created container groups"]
    CG["Container group<br/>one per request"]
  end
  API --> POOL
  POOL --> CG
  ACR["Azure Container Registry"] --> CG
  CG --> ST["Storage Account"]
  CG --> FW["Azure Firewall"]
  CG --> LOG["Log Analytics"]
```

*Each analyst's code runs in its own container group, so one notebook can't read another's data or exhaust another's memory.*

#### Configure it

```bash
# A container group in a delegated subnet, pulling with a managed identity
az container create \
  --resource-group rg-horizon-insights-prod-uks \
  --name aci-horizon-backfill-0412 \
  --image crhorizonproduks.azurecr.io/insights/backfill:1.9.0 \
  --acr-identity "$UAMI_ID" --assign-identity "$UAMI_ID" \
  --cpu 2 --memory 4 \
  --vnet vnet-horizon-insights-prod-uks --subnet snet-aci \
  --restart-policy Never \
  --os-type Linux
```

```bicep
// Shape only: check the current API version and property names.
param identityId string
param subnetId string

resource cg 'Microsoft.ContainerInstance/containerGroups@2023-05-01' = {
  name: 'aci-horizon-backfill-0412'
  location: 'uksouth'
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${identityId}': {} }
  }
  properties: {
    osType: 'Linux'
    restartPolicy: 'Never'
    subnetIds: [ { id: subnetId } ]
    imageRegistryCredentials: [
      { server: 'crhorizonproduks.azurecr.io', identity: identityId }
    ]
    containers: [
      {
        name: 'backfill'
        properties: {
          image: 'crhorizonproduks.azurecr.io/insights/backfill:1.9.0'
          resources: { requests: { cpu: 2, memoryInGB: 4 } }
        }
      }
    ]
  }
}
```

Standby pools are a separate resource type with their own CLI extension. Their shape (pool size, refill policy, the container group profile they copy) is still settling; check the standby pool overview for the current commands.

#### Field notes

> **War story:** Amit's partner webhook receiver ran in ACI with a public IP and restart policy `Always`. One night, Azure serviced the host machine. The container group started again elsewhere with a **different public IP**. The partner allowed only the old one, so webhooks failed with no alert. A customer complained two days later.
>
> Nobody did anything wrong. ACI is just not built to be a fixed public address. The receiver moved to Container Apps behind Front Door. Outgoing traffic goes through a NAT Gateway, whose IP the partner could allow once.

**Interview check.** *Why might an egress design that works for VMs fail on an ACI subnet?* ACI uses a delegated subnet. NAT Gateway StandardV2 isn't supported on delegated ACI subnets. So use a Standard NAT Gateway or route through a firewall.

> **Mini-challenge:** a teammate proposes running the stock API on ACI "because there's no environment to pay for and it's just one container". It takes steady HTTP traffic all day from the basket API. What do you say?

<details><summary>Answer</summary>

It is a service, not a job. ACI has no autoscale, no revisions for safe releases, no traffic splitting and no fixed address. So every release is an outage, and every busy period makes requests wait.

The stock API belongs in the existing Container Apps environment. There it already has internal access, at least two copies and canary releases. All apps share the "environment cost", so it is no reason to lose those.

</details>

> 🔗 **Deep dive:** ACI's place among the supporting services is in [The supporting cast](#services-compute/h-the-supporting-cast). Egress design is in [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access).


### Azure Container Registry

#### What it is and the problem it solves

**In plain English:** ACR is HorizonCloud's private store for container images. It is the only place production downloads from. It is reached privately, scanned for problems, and copied to every region that runs containers.

**Azure Container Registry (ACR)** is a private registry for container images and other OCI artifacts: Helm charts, SBOMs, signatures. Every container service in this chapter, from Container Apps and AKS to ACI and App Service, pulls from it.

**An everyday comparison:** a **controlled warehouse**. Goods (images) arrive and are inspected (scanned). Each gets a label (tag) and a fingerprint (digest).

Only people with the right papers (an identity with `AcrPull`) can take them. You can open branches in other cities (geo-replicas), so collection is local. One difference: a warehouse label stays on its box.

"Production runs `3.2.1`, and I tested `3.2.1`," Amit says. "So it's the same image."

"It's the same label," Shweta says. "Somebody can put that label on another image, at any time. Compare the digest. Only that is a true fingerprint."

ACR comes in three tiers:

| Tier | What it's for | What only this tier has |
|---|---|---|
| **Basic** | Learning, small dev registries | The lowest included storage and throughput |
| **Standard** | Most non-production registries | More storage and throughput |
| **Premium** | Production | **Geo-replication**, **private endpoints**, **customer-managed keys**, **dedicated data endpoints**, connected registries, the highest throughput |

Check the current SKU page for included storage, throughput limits and which features have moved between tiers. Zone redundancy, for example, has changed over time.

The features you'll use most:

- **ACR Tasks** builds images in Azure, without a Docker daemon on your build agent, and can **rebuild automatically when a base image changes**. When Microsoft patches `mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled`, a task can rebuild every image that uses it.
- **Geo-replication** keeps one registry name with replicas in several regions. Pulls are served from the nearest replica.
- **Artifact cache** rules let ACR pull through and cache images from upstream registries. So a Docker Hub rate limit doesn't stall your scale-out. Check the current list of supported upstreams.
- **Vulnerability assessment** of registry images comes from **Defender for Containers**.
- **Signing** with the Notary Project (Notation) lets a cluster verify that an image came from your pipeline. Docker Content Trust in ACR is on a deprecation path; check the current docs before you build on it.
- **Repository-scoped permissions** (tokens and scope maps, and newer role-based repository permissions) let a team or a partner pull only some repositories. Check the current docs for the role names.

ACR solves the problem of **trust and nearness for your software supply**: images that you control, reached privately, scanned, signed and close to where they run.

#### When to use it and when not

**Reach for ACR when** you run containers on Azure at all. Use one **Premium** registry for production, geo-replicated to every region you run in, and a separate **Standard** registry for development and test. Promote images from non-production to production with `az acr import`, so you release exactly the same image that you tested. Don't rebuild them.

**Don't** pull production images from a personal or public account. Don't pull them from a registry in another tenant without private networking, or straight from Docker Hub at scale-out time. Your organisation may be standardised on another registry (GitHub Container Registry, for example). You can use it. But you give up private endpoints in your VNet, managed-identity pulls and geo-replication next to your workloads.

**ACR vs its siblings.** There isn't really a similar service to compare. The decision is about **how many registries**: one per environment tier is the usual answer, with geo-replicas rather than separate registries per region.

**A worked example: a base image update for the basket API.** Microsoft patches the .NET base image. An ACR task with a base-image trigger rebuilds `shop/basket-api` in the test registry within hours. The pipeline runs the tests.

It then imports the tested image into `crhorizonproduks` **by digest** and tags it `3.2.1`. Container Apps releases it as a canary. Production runs exactly the content that passed the tests, and no developer changed any code.

Geo-replication helps on a bad day. If UK South has a problem, West Europe apps keep downloading from their local copy. A failover release there does not depend on the region that is down. Check the current docs for how uploads and copy health behave during a regional outage.

> **Where this stops:** scanning finds *known* weaknesses in stored images. It does not find your bugs, and a clean image today may not be clean next month. ACR also cannot stop a running app from using an old image. Rebuilding is half the job; releasing again is the other half.

**Special cases and exceptions:**

- **Clean-up against going back.** An `acr purge` task that keeps only new tags can delete the image your last good version needs. Keep the last few releases and everything now running. Test going back after you set up clean-up.
- **A rebuild nobody asked for.** A base-image trigger produces a new image with no code change. Treat it like any release: tests, canary, then promotion.
- **Thinking about CMK too late.** Customer-managed keys can't be switched on after creation. If policy might require them, decide on day one.

> **Mini-challenge:** during an incident, you try to roll the basket API back to `3.1.4` and the revision fails with an image-pull error. The registry, network and identity are all fine. What's the most likely cause?

<details><summary>Answer</summary>

The image is gone. A clean-up task deleted the `3.1.4` tag and its untagged manifest (file list) because it was too old. If it is still in the test registry, restore it by digest with `az acr import`.

Then change the clean-up filter to keep released versions. A plan to go back is no plan if you may have deleted the image.

</details>

#### Production configuration checklist

"Premium for every registry?" Ashok asks. "The test images don't need a branch in West Europe."

"They don't," Ritu says. "Look at the first row. Premium is for production. Test stays on Standard."

| Area | Dev and test | Production |
|---|---|---|
| **Tier** | Standard | **Premium** |
| **Network** | Public with firewall rules | **Private endpoints** in each consuming VNet, **public network access disabled**, **dedicated data endpoints** so firewall rules can name your registry's data endpoints precisely |
| **DNS** | Default | The `privatelink.azurecr.io` private DNS zone linked to every consuming VNet, including the regional **data endpoint** records |
| **Identity** | Admin user off | **Admin user disabled**, **anonymous pull disabled**; consumers pull with managed identities holding **AcrPull**; pipelines push with workload identity federation and **AcrPush** |
| **Encryption** | Platform-managed keys | Customer-managed keys where policy requires; decide at creation, because CMK can't be switched on later |
| **Replication and zones** | One region | **Geo-replicas** in every region you run in (UK South and West Europe for HorizonCloud); zone redundancy as the current docs describe |
| **Supply chain** | Scanning on | **Defender for Containers** scanning, **signed images**, immutable tags or digest pinning for releases, artifact cache rules for upstream base images |
| **Lifecycle** | Manual clean-up | A scheduled `acr purge` task for old tags and untagged manifests; check retention policy status for your tier |
| **Cost traps** | None | Storage that keeps growing with every CI build, with no limit; a geo-replica in a region you left; Premium on every dev registry |

#### Reference architecture

```mermaid
flowchart LR
  GH["GitHub Actions<br/>federated identity"] --> TASK["ACR Tasks<br/>build and base image triggers"]
  TASK --> ACR["Azure Container Registry"]
  ACR --> REP["Geo-replica<br/>West Europe"]
  subgraph SPOKE["Virtual Network: platform spoke, UK South"]
    PE["Private Endpoint"]
    ACA["Azure Container Apps"]
  end
  ACR --> PE
  PE --> ACA
  DEF["Defender for Containers"] --> ACR
  DNS["Private DNS zone<br/>privatelink.azurecr.io"] --> PE
  REP --> WEU["West Europe workloads"]
```

*The pipeline pushes once; every region pulls locally and privately; the scanner watches what's stored, not just what's pushed.*

#### Configure it

```bash
# A Premium registry with no public access, no admin user and a dedicated data endpoint
az acr create \
  --resource-group rg-horizon-platform-prod-uks \
  --name crhorizonproduks \
  --sku Premium \
  --location uksouth \
  --admin-enabled false \
  --public-network-enabled false

az acr update --name crhorizonproduks --data-endpoint-enabled true --anonymous-pull-enabled false

# Replicate to West Europe
az acr replication create --registry crhorizonproduks --location westeurope

# Let the Container Apps identity pull
az role assignment create \
  --assignee "$UAMI_PRINCIPAL_ID" \
  --role AcrPull \
  --scope "$(az acr show --name crhorizonproduks --query id -o tsv)"

# Rebuild automatically when the .NET base image is patched
az acr task create \
  --registry crhorizonproduks \
  --name build-basket-api \
  --image shop/basket-api:{{.Run.ID}} \
  --context https://github.com/horizoncloud/basket-api.git \
  --file Dockerfile \
  --base-image-trigger-enabled true \
  --commit-trigger-enabled false

# Promote a tested image from the non-production registry by digest
az acr import \
  --name crhorizonproduks \
  --source crhorizondevuks.azurecr.io/shop/basket-api@sha256:4f1c9e0b \
  --image shop/basket-api:3.2.0
```

*Shape only: the Git context URL and digest are placeholders, and the task needs credentials for a private repository; check `az acr task create --help`.*

```bicep
// Shape only: check the current API version and property names.
param principalId string

resource acr 'Microsoft.ContainerRegistry/registries@2023-07-01' = {
  name: 'crhorizonproduks'
  location: 'uksouth'
  sku: { name: 'Premium' }
  properties: {
    adminUserEnabled: false
    anonymousPullEnabled: false
    publicNetworkAccess: 'Disabled'
    dataEndpointEnabled: true
    networkRuleBypassOptions: 'AzureServices'
  }
}

resource weu 'Microsoft.ContainerRegistry/registries/replications@2023-07-01' = {
  parent: acr
  name: 'westeurope'
  location: 'westeurope'
  properties: {}
}

var acrPullRoleId = subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '7f951dda-4ed3-4680-a7ca-43fe172d538d')

resource pull 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(acr.id, principalId, acrPullRoleId)
  scope: acr
  properties: {
    principalId: principalId
    roleDefinitionId: acrPullRoleId
    principalType: 'ServicePrincipal'
  }
}
```

#### Field notes

> **War story:** for HorizonCloud's first six weeks, every image was in a public Docker Hub repository under Amit's personal account, because his tutorials used it. It worked until the first launch-day scale-out. Thirty Container Apps copies tried to download base images from Docker Hub at once and hit the limit for anonymous downloads. Half of them waited and retried for twenty minutes.
>
> Shweta had a second worry. Anyone could read HorizonCloud's images, and the only person who could delete them was on holiday. Amit had made a sensible choice with what he knew. There was just no standard yet.
>
> The fix: a Premium ACR with private endpoints, a cache rule for outside base images, and a pipeline that uploads only to ACR.

> **Try this yourself:** disable public network access on a test registry with a private endpoint. Then run `az acr check-health --name <registry> --vnet <vnet>` from a VM in the VNet. Next, remove the data endpoint records from the private DNS zone and run it again. The login succeeds and the pull fails. This teaches you the difference between the registry endpoint and the data endpoint faster than any diagram.

**Interview check.** *After you disable public access on ACR, AKS can log in to the registry but image pulls time out. Why?* The registry endpoint resolves privately. The regional **data endpoint** that serves image layers doesn't. Add its records to the `privatelink.azurecr.io` zone, or enable dedicated data endpoints and allow them.

> 🔗 **Deep dive:** ACR with Bicep, ACR Tasks and attaching ACR to AKS are in the Kubernetes track at [Azure Container Registry for CloudCart](#k8s-containers/h-azure-container-registry-for-cloudcart) and [3. Build, scan and rebuild with ACR Tasks](#k8s-containers/h-3-build-scan-and-rebuild-with-acr-tasks). Chiseled base images are in [Chiseled and distroless images](#k8s-containers/h-chiseled-and-distroless-images). Private endpoint DNS is in [Private endpoints and the DNS trap](#az-private-endpoints-dns).

### Moving VMs to a newer size generation safely

A newer VM size family is often more than a faster processor. The way the machine boots and talks to its disks can change too. So a resize that looks like one click can fail, or give a server that doesn't start.

**What changes underneath.** Azure VMs come in two generations. Generation 1 boots the old BIOS way. Generation 2 boots with UEFI, the newer method. Some newer sizes, such as v6 and v7, need Generation 2. They also connect disks through NVMe, a faster disk interface, and need a current network driver. A VM with a temporary local disk may not move to a size without one. So check the image, the operating system, the drivers and any script that expects a certain disk name. Build one new VM, run your real load, and compare cost for each finished request. Only then move the rest, a few at a time, with the old size ready as a way back.

**Trusted Launch starts in the image.** Trusted Launch protects the boot with Secure Boot and a virtual security chip (vTPM). It works only on Generation 2 VMs. A golden image is the master copy that new VMs are built from. If its source is Generation 1, every VM from it is Generation 1 too. An image builder keeps the generation of its source.

So HorizonCloud's image team would start from a Generation 2 source, publish to Azure Compute Gallery and mark the image as supporting Trusted Launch. Then they would test a boot before anyone uses it. To see that it worked, query all VMs for their security type and count the ones still without it. A policy can report or block new VMs that miss it.

### When a VM family retires or capacity runs out

A VM family is a group of sizes on the same kind of hardware. Families age. First Azure limits their growth, later it retires them. Your running VMs can look healthy while this happens, so it is easy to miss.

The trap is the difference between quota and capacity. Quota is the number of cores you are allowed to use. Capacity is whether the hardware is free right now. Quota is never a promise of capacity. A reservation is a billing discount, so it promises no capacity either.

Workloads that scale down and up feel this first. Picture a HorizonCloud video job that uses 200 VMs at night and 5 by day. Every night it asks for the hardware again. On an ageing family, the answer may one day be an allocation failure.

What you do about it:

- Read retirement notices in Azure Advisor and Service Health, and give each one an owner and a date.
- Test a newer family early, with your real job, not only a benchmark.
- Allow several sizes where the service supports it, so one empty pool doesn't stop the work.
- For capacity you must have, look at on-demand capacity reservations, and check they support your size.

To see that you are ready, run a full scale-out on the new sizes before the deadline. Also alert on allocation errors in the activity log. A Resource Graph query that lists VMs by size shows how many old ones remain.

The common mistake is to wait for the retirement date. The limits start much earlier.

### Batch jobs on Spot nodes and tightly coupled clusters

Azure Batch runs many tasks on a pool of VMs. How you handle a lost node depends on whether the tasks need each other.

**A preempted node means the task runs again.** Spot nodes are cheap because Azure can take them back, which is called preemption. Batch then puts the running task back in the queue for another node. The task starts again, but shared storage still holds whatever the first attempt wrote. A half-written checkpoint (saved progress) can crash the second attempt. So write each checkpoint to a temporary name and rename it only when it is complete. Or give each attempt its own output folder. Make the start task finish before a node takes work, and allow a few retries. Test it by taking a node away on purpose, then check that the rerun gives the same result.

**Tightly coupled jobs need a cluster, and an owner.** MPI is a way for one program to run on many servers that talk all the time. If one server fails, the whole job usually stops. These jobs need a fast network (InfiniBand on suitable sizes), with the VMs placed close together, for example in one scale set. Spot suits them badly. They also need a scheduler that handles queues, node health and retries. A home-made scheduler that only one engineer understands is a risk. Prefer a supported one, such as Azure Batch or a known HPC scheduler run through Azure CycleCloud. Write down who patches the images and who answers at night. Then measure job waiting time and failed jobs, before and after a move.

### Spot machines that vanish: save work, mind quota

A Spot VM is cheap because Azure can take it back at any time. The warning is very short, and you must ask for it. Plan as if there's none.

Think of writing a long letter in a café that may close at any moment. You save each page, not only the finished letter.

**Long jobs need pieces.** If a job takes 40 minutes and each try starts from zero, a busy day can mean it never finishes. So:

1. Cut the job into small pieces, for example five minutes of work each.
2. Save each finished piece to shared storage, under a temporary name until it's complete.
3. On restart, skip the pieces that already exist.
4. Allow several VM sizes, so one shortage doesn't remove all your machines.
5. Count the attempts. After a few evictions, send the job to a normal VM.

**Evicted VMs may still count.** With the **Deallocate** eviction policy, the VM stops but still exists. Its disks still cost money, and it still counts against your Spot vCPU quota. Deallocated VMs can pile up until no new one can be created. With **Delete**, the VM and its disks go away. For stateless workers, Delete is usually the better choice.

For illustration, a quota of 64 vCPUs and 4-vCPU machines allows 16 VMs. If 12 are deallocated, only four new ones fit.

To see that it works, evict a VM on purpose during a test. The job should continue from its last piece. Watch how many times each job restarts, and the age of the oldest unfinished job.

### Server sign-in that ends when the person leaves

An SSH key is a file that lets its holder into a Linux server. If the public half sits on the server, the door stays open until someone removes it. Disabling the person's work account changes nothing there.

It's like a copied house key. Cancelling the person's office badge doesn't stop the key.

The fix is **Microsoft Entra ID sign-in** for the VM. People sign in with their own work account. Azure roles decide who may enter: **Virtual Machine Administrator Login** or **Virtual Machine User Login**. Disable the account or remove the role, and access ends without touching each server. It may not be instant, because a sign-in certificate that was already issued lasts a short while.

A safe move goes like this:

1. List the keys and local accounts on every VM, with a script run through Azure.
2. Turn on Entra sign-in with its VM extension and a system-assigned managed identity. Give roles to groups.
3. Test with a few people, including the emergency route.
4. Remove the old keys and unused local accounts. Turning on Entra sign-in may not remove them for you.
5. Connect through Bastion or a private network, and remove public IPs.
6. Keep one emergency account, locked away, watched and changed after each use.

To see that it works, disable a test user and try to sign in. Then scan again for new keys, and use Azure Policy to find VMs without the extension.

Sessions already open may stay open, so end them when someone leaves in a hurry. The mistake is to remove one known key and assume there are no copies.


## Decision matrix for this chapter

Start with the one row that decides your case. The other rows can wait.

> [!NOTE]
> Linux Consumption for Functions gets no new features. It retires after 30 September 2028.

### The Master Compute Decision Matrix

This is the table Vikram asked for. It helps the team stop arguing. Read it by column when you're evaluating one service, and by row when you're deciding on one dimension. Where a cell says "check", the limit has changed often enough that you should look at the current docs.

**An everyday comparison:** the comparison table in a magazine's car review. Nobody reads every cell. You find the row you care about (boot space, running cost) and read across.

One difference: a car table compares similar cars. These five services do not all compete for every job. Most rows have at most two or three serious choices.

| Dimension | VMs and scale sets | App Service | Azure Functions | Azure Container Apps | AKS |
|---|---|---|---|---|---|
| **Unit you deploy** | An image or a VM with software on it | Code or one container | Functions in a function app | Container images | Container images plus manifests |
| **You operate** | OS, runtime, patching, agents, app | App and its settings | Functions and trigger settings | Containers, scale rules, revisions | Cluster, nodes, add-ons, ingress, upgrades, app |
| **Scale to zero** | No (scale sets can go to zero instances, but you script it) | **No**; one instance per plan always billed | **Yes** on Flex Consumption and Consumption | **Yes** on Consumption and serverless GPU profiles | Pods yes with KEDA; nodes keep running |
| **Scaling signal** | Autoscale on metrics and schedules | Rules on metrics, or automatic HTTP scaling | Events: backlog, rate, HTTP | KEDA: HTTP, TCP, queues, streams, cron, custom | HPA, KEDA, VPA for pods; NAP or the cluster autoscaler for nodes |
| **Cold start** | Minutes for a new VM | None while instances run | Yes on scale-to-zero plans; reduced by always-ready or pre-warmed | Yes with minimum 0; none with minimum 1 or more | None for running pods; node add takes minutes |
| **Long-running work** | Unlimited | Fine | Limited per plan (check); Durable Functions for workflows | Fine; jobs for run-to-completion | Fine |
| **Stateful workloads** | Yes, you manage disks and backup | Not designed for it | Workflow state through Durable Functions | Prefer external state; Dapr state stores | StatefulSets and persistent volumes |
| **Windows** | Yes | Yes | Yes, except Flex Consumption (**Linux only**) | No, Linux containers | Yes, Windows node pools |
| **GPU** | Yes, GPU VM sizes | No | No | **Serverless GPUs** (A100, T4) and Dedicated GPU profiles | GPU node pools |
| **Private networking** | Native; you own the subnet and NSGs | Private Endpoint in, VNet integration out | Private Endpoint in, VNet integration out (Flex, Premium, Dedicated) | Environment in your VNet, internal ingress | Full: CNI, network policy, private cluster |
| **Zero-downtime release** | Rolling upgrades of the scale set model; you build the rest | **Deployment slots** and swap | Slots on Premium and Dedicated; not on Flex Consumption | **Revisions** with traffic weights and labels | Rolling updates; canaries with a mesh or Argo Rollouts |
| **Idle cost** | Every instance, every hour | At least one instance per plan | Near zero, plus any always-ready instances | Near zero with minimum 0; Dedicated profiles billed per instance | Every node, plus the control plane tier |
| **Ops effort** | Highest | Low | Lowest | Low to medium | High |
| **Team skills** | OS administration | Web development | Event-driven thinking | Containers | Containers, Kubernetes, platform engineering |
| **Pick it when** | OS control, vendor images, licensed software, Spot batch farms, tightly coupled clusters | A web app or API with steady traffic; slots; Windows .NET | Short, event-triggered, bursty or idle work; glue; workflows in code | Microservices, workers, jobs, event-driven scaling, GPU inference with scale to zero | You need the Kubernetes API and have the people to run it |
| **Avoid it when** | It's a web app, an API or a cron job | Idle-heavy or queue-driven workloads; many small services | Long CPU-heavy units; full web apps | You need CRDs, DaemonSets, Windows or node tuning | The only reason is that it is popular, or "we might need it" |
| **HorizonCloud uses it for** | Spot transcoding farm; vendor pricing engine with one PPG per zone | Horizon Shop storefront | Order notifications; course publishing workflow | Catalogue, basket, order worker, nightly report job, AI assistant inference | Nothing in year one |

Two supporting services complete the picture. **Container Instances** is for one-off containers, per-request sandboxes and burst runs; it isn't a home for services. **Container Registry** sits under every container column: one Premium registry for production, geo-replicated, private, with managed-identity pulls.

> **Interview tip:** when an interviewer asks "which compute service would you choose?", name the **point that decides**, not the service. "This is idle 20 hours a day and started by a queue. So idle cost and the scaling signal decide it: Container Apps or Functions, not App Service." Then say what would change your mind.

**A worked example: reading by row, then by column.** For the order worker, the deciding point is idle cost, because it is idle most of the night. Read the **Idle cost** row. VMs and AKS drop out at once, App Service bills a machine, and Functions and Container Apps cost almost nothing.

Then read the **Container Apps** column for the rest: KEDA on queue depth, Linux containers, private environment. It takes two minutes to go from argument to decision.

> **Where this stops:** the table compares default behaviour, not your bill or your team. "Ops effort: High" assumes an average team. A strong Kubernetes team finds AKS less work than the table says. A team new to containers finds Container Apps more work.

**Special cases and exceptions:**

- **A dimension the matrix doesn't have.** Licensing (per-core products), data residency and vendor support contracts can decide a choice on their own. For example, the pricing engine is licensed per vCPU, so its licence decided the VM size. Add a row in your decision record. Don't force the choice into this table.
- **Cells that change.** Execution limits, GPU types and zone support change. Every "check" cell means "look it up on the day you decide".

### How to walk the matrix

```mermaid
flowchart TB
  S["A new workload"] --> Q1{"Needs OS control,<br/>a vendor VM image<br/>or a custom kernel?"}
  Q1 -- "Yes" --> VM["VMs or a scale set<br/>Spot if interruptible"]
  Q1 -- "No" --> Q2{"Needs the Kubernetes API<br/>and has a platform team?"}
  Q2 -- "Yes" --> AKS["AKS<br/>Automatic first"]
  Q2 -- "No" --> Q3{"Short work triggered<br/>by events or timers?"}
  Q3 -- "Yes" --> FN["Azure Functions<br/>Flex Consumption"]
  Q3 -- "No" --> Q4{"A single web app<br/>with steady traffic?"}
  Q4 -- "Yes" --> APP["App Service<br/>Premium v4"]
  Q4 -- "No" --> ACA["Azure Container Apps"]
```

*The tree deliberately asks about control first and convenience last. So the usual answer is the service where Azure does the most work for you and that still fits.*

**A special case to know:** follow the tree for the Insights notebook sandboxes (isolated runs), and it leads to Container Apps. But the scenario table below says Container Instances.

"So which one is wrong?" Nisha asks. "They're my notebooks."

"Neither," Ritu says. "The tree asks about control, events and web traffic. It never asks if each run must be alone."

When a need is not one of its questions, the scenario table or a written exception wins.

### Scenario lookup

**An everyday comparison:** a phrase book for travel. You do not learn grammar to order coffee. You find your situation and read the line. When your situation is not in the book, you go back to the grammar: the table and the tree above.

"A nightly report," Amit reads. "That's mine. It has its own machine."

"For 15 minutes of work," Ashok says. "Please read the last column aloud."

| Scenario | Pick | Runner-up | Why |
|---|---|---|---|
| A server-rendered storefront with steady daytime traffic | App Service, Premium v4 | Container Apps | Slots, a well-proven service, the least to operate |
| A queue worker that's idle overnight | Container Apps, minimum 0 | Functions, Flex Consumption | Scales on queue depth, costs nothing idle |
| Image resizing when a blob is uploaded | Functions, Flex Consumption | Container Apps job | Blob trigger and bindings, bursty |
| A workflow that waits days for an approval | Durable Functions | Logic Apps | Orchestration state saved for free while waiting |
| Transcoding hours of video a day | Spot scale set | Container Apps jobs | Long CPU-heavy units, cheapest cores, interruptible |
| A vendor product sold only as a VM image | VMs in a scale set | None | The vendor decides |
| A tightly coupled three-node engine | VMs with one PPG per zone | None | Lowest inter-node latency without losing protection from a zone failure |
| Inference for an assistant used in office hours | Container Apps serverless GPU | AKS GPU pool | Scale to zero, per-second GPU billing |
| A .NET Framework 4.8 web app | App Service on Windows | VMs | Runs unchanged, no Windows Server to patch |
| A .NET Framework function that needs VNet | Functions Premium on Windows | App Service WebJob | Flex Consumption is Linux-only |
| An operator-based product with CRDs | AKS | A vendor's managed offering | Needs the Kubernetes API |
| A nightly report | Container Apps scheduled job | Functions timer trigger | No VM idling for 23 hours |
| A one-off data migration container | Container Instances | Container Apps manual job | Run once, pay per second, gone |
| Untrusted per-request code execution | Container Instances with a standby pool | Container Apps dynamic sessions (check status) | Isolation per request, fast start |

> **Mini-challenge:** Horizon Learn wants to generate certificate PDFs when learners pass a course. Each takes about two seconds, and there are a few hundred a day. There is a burst of thousands at the end of each month, when corporate cohorts finish. Which row does it match, and what's the runner-up?

<details><summary>Answer</summary>

It is like the image resizing row: short, started by events, in bursts. Use **Functions on Flex Consumption**, started by a `CourseCompleted` message on Service Bus. Set the maximum number of copies from the PDF library's memory use and the storage account it writes to.

The runner-up is a **Container Apps job** started by the queue, if the PDF tool needs a native library that is hard to use in Functions. The queue and the limit handle the month-end burst.

</details>

### Production checklist

This is the short version that Ritu published as HorizonCloud's compute standard, one line per rule:

**In plain English:** a standard is the list of things every production workload does without being asked. Teams can still break a rule, but only in writing, with an owner and an end date.

- **Placement:** start with the most managed service that fits. Write down the reason for every step down the ladder.
- **Network:** no public IPs on compute. Use private endpoints in, and VNet integration or private environments out. Put a NAT Gateway or hub firewall for egress on every subnet, because new subnets are private by default.
- **Identity:** user-assigned managed identities everywhere; no registry passwords, connection strings or publishing credentials; Key Vault references for the secrets that must exist.
- **Zones:** spread across zones 1, 2 and 3 for every production workload; one PPG per zone where a PPG is needed.
- **Scaling:** scale on signals that rise early (queue depth, concurrency). Limit every maximum to what the systems behind can handle. Choose minimums carefully: 2 on hot paths, 0 on workers and GPUs outside working hours.
- **Releases:** slots on App Service, revisions with weights on Container Apps, rolling upgrades with health checks on scale sets.
- **Currency:** use current generations by default (v7 VM sizes, Premium v4, Flex Consumption, Azure Linux 3.0). Keep a ticket and a date for anything on a retirement path (Linux Consumption, F-series, kubenet, managed NGINX).
- **Images:** one Premium registry for production, geo-replicated and private; base images from an artifact cache; promotion by import, not rebuild.
- **Cost:** use reservations or a savings plan for the capacity you always use. Use Spot for interruptible batch and scale to zero for idle. Take a weekly look at always-on minimums.
- **Threat protection:** Defender for Servers, App Service and Containers on every production subscription.

> **Where this stops:** a standard that is written once gets old, like the services in it. Ritu reviews hers every six months. It has a line about current versions, because v7 sizes, Premium v4 and Flex Consumption will also be old one day.

**Special cases and exceptions:**

- **The accepted exception.** The vendor pricing engine needs a PPG, and the invoice stamping function needs Windows. Each has a written exception with a reason and a review date. So the exception does not quietly become the new normal.
- **Policy that enforces the standard.** "No public IPs on compute" is only a sentence until Azure Policy blocks them. Turn the rules that can be checked into policy. Keep the others for design review.

## Check your understanding

1. A Spot transcoding worker completes its Service Bus message before encoding "so the lock doesn't expire". What goes wrong on eviction, and what's the fix?

<details><summary>Answer</summary>

The job is lost: the message is already gone, so nothing retries it. Process in segments with checkpoints, renew the message lock instead of completing early, and complete only when the work is done.

</details>

2. Can App Service scale to zero? What follows for a webhook receiver that's idle 20 hours a day?

<details><summary>Answer</summary>

No: at least one instance per plan is always billed. An idle-heavy receiver belongs on Container Apps with a minimum of zero, or Functions on Flex Consumption.

</details>

3. A .NET Framework 4.8 function must move off Linux Consumption's retirement path and needs VNet access. Is Flex Consumption the answer?

<details><summary>Answer</summary>

No: Flex Consumption is Linux-only. Use Functions Premium on Windows (or a Dedicated plan), or port the code to modern .NET first.

</details>

4. During a canary, version 42 adds a required column and version 41 doesn't know about it. What breaks?

<details><summary>Answer</summary>

Both revisions run against the same database, so v41's inserts can fail on the new required column. Use expand and contract: add the column as optional, ship code that writes it, then make it required once v41 is gone.

</details>

5. A team wants AKS "so we can scale". They need no CRDs, operators or DaemonSets. What do you say?

<details><summary>Answer</summary>

AKS needs two yeses, and "scale" isn't a Kubernetes-only requirement. Container Apps scales on HTTP and queue depth, including to zero, without a cluster to upgrade.

</details>

6. Why promote an image with `az acr import` by digest rather than rebuilding it for production?

<details><summary>Answer</summary>

So the bytes you ship are exactly the bytes you tested. A rebuild can pull different base layers or dependencies, and a tag can be moved; a digest can't.

</details>

## Key takeaways

- Compute services go from most **control** to most **convenience**, like steps on a ladder. Place each workload as high up as its real requirements allow, and name the requirement that pushes it down.
- **VMs and scale sets** are for OS control, vendor images and Spot batch farms. Use **Flexible orchestration**, **v7 sizes**, zones, and a **queue plus checkpoints** to make Spot safe. Use **one proximity placement group per zone**, never one for everything.
- **App Service** is the default for steady web apps. **Premium v4** is GA. Pair **VNet integration** (out) with a **private endpoint** (in), and put a **NAT Gateway** on the integration subnet before you run out of SNAT ports.
- **Functions**: **Flex Consumption** is the default and is **Linux-only**. **Linux Consumption** gets no new features and **retires after 30 September 2028**; Windows Consumption is unaffected. Cap scale-out at what your database survives.
- **Container Apps** is the default for microservices and workers. It has **KEDA scale to zero**, **revisions with traffic weights**, optional **Dapr** and jobs. It also has **serverless GPUs** that bill per second and scale to zero.
- **AKS** needs two "yes" answers: a real Kubernetes-only requirement and a team to run it. Start with **AKS Automatic**, move off ingress-nginx to **Gateway API**, and keep node images current.
- **Container Instances** is for one-off and per-request containers; **standby pools** cut start time. **Container Registry Premium**, private and geo-replicated, sits under all of it.

## Next steps

- [Chapter 2: Core networking, load balancing and hybrid connectivity](#azs-networking)
- [Which Azure service should I pick?](#azs-chooser)
- [Interview bank, Tier 1](#azs-interview-tier1)

## Sources

- Azure Functions hosting options and the Linux Consumption retirement: https://learn.microsoft.com/azure/azure-functions/functions-scale
- Flex Consumption plan: https://learn.microsoft.com/azure/azure-functions/flex-consumption-plan
- Durable Functions overview: https://learn.microsoft.com/azure/azure-functions/durable/durable-functions-overview
- App Service Premium v4 configuration: https://learn.microsoft.com/azure/app-service/app-service-configure-premium-v4-tier
- App Service deployment slots: https://learn.microsoft.com/azure/app-service/deploy-staging-slots
- App Service VNet integration: https://learn.microsoft.com/azure/app-service/overview-vnet-integration
- App Service automatic scaling: https://learn.microsoft.com/azure/app-service/manage-automatic-scaling
- Container Apps serverless GPUs: https://learn.microsoft.com/azure/container-apps/gpu-serverless-overview
- Container Apps workload profiles: https://learn.microsoft.com/azure/container-apps/workload-profiles-overview
- Container Apps scaling: https://learn.microsoft.com/azure/container-apps/scale-app
- Container Apps revisions and traffic splitting: https://learn.microsoft.com/azure/container-apps/revisions
- VM size migration overview for v6 and v7: https://learn.microsoft.com/azure/virtual-machines/migration/sizes/sizes-v6-v7-migration-overview
- Spot VMs: https://learn.microsoft.com/azure/virtual-machines/spot-vms
- Proximity placement groups: https://learn.microsoft.com/azure/virtual-machines/co-location
- Virtual Machine Scale Sets orchestration modes: https://learn.microsoft.com/azure/virtual-machine-scale-sets/virtual-machine-scale-sets-orchestration-modes
- Default outbound access: https://learn.microsoft.com/azure/virtual-network/ip-services/default-outbound-access
- NAT Gateway SKUs: https://learn.microsoft.com/azure/nat-gateway/nat-sku
- Azure Bastion SKUs: https://learn.microsoft.com/azure/bastion/bastion-sku-comparison
- AKS supported Kubernetes versions: https://learn.microsoft.com/azure/aks/supported-kubernetes-versions
- AKS pricing tiers: https://learn.microsoft.com/azure/aks/free-standard-pricing-tiers
- AKS app routing with Gateway API: https://learn.microsoft.com/azure/aks/app-routing-gateway-api
- Container Instances standby pools: https://learn.microsoft.com/azure/container-instances/container-instances-standby-pool-overview
- Container Registry service tiers: https://learn.microsoft.com/azure/container-registry/container-registry-skus
- Container Registry private link: https://learn.microsoft.com/azure/container-registry/container-registry-private-link
- Savings plans and reservations: https://learn.microsoft.com/azure/cost-management-billing/savings-plan/decide-between-savings-plan-reservation
- Entra sign-in for Linux VMs: https://learn.microsoft.com/entra/identity/devices/howto-vm-sign-in-azure-ad-linux
