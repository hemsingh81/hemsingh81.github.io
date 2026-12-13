---
title: Chapter 1 · Choosing and configuring Azure compute
track: Azure Services Field Guide
date: 2026-12-02
summary: How HorizonCloud picks, configures and hardens every Azure compute service, from Spot scale sets and Premium v4 App Service plans to Flex Consumption Functions, Container Apps with serverless GPUs, AKS, Container Instances and Container Registry, ending with a master decision matrix.
---

## In short

Azure gives you at least seven places to run code. They sit on a ladder. At the bottom you rent a whole computer and do everything yourself. At the top you hand Azure a function and it does everything except write your business logic. Every step up the ladder buys you less operational work and costs you some control.

This chapter is the field guide to that ladder. For each service you get the same six things: what it is, when to use it and when not to, a production configuration checklist, a reference architecture, the `az` CLI and Bicep to build it, and field notes from real failures. It ends with the **Master Compute Decision Matrix**, a single table that compares VMs, App Service, Functions, Container Apps and AKS across the dimensions that actually decide the choice.

The rules of thumb, before the detail:

- **Start as high up the ladder as the workload allows**, and only step down for a reason you can write in one sentence.
- **Virtual Machines and scale sets** are for software that needs an operating system you control: vendor appliances, licensed products, custom kernels, and big interruptible batch farms on **Spot**.
- **App Service** is the default home for a web app or API with steady traffic. **Premium v4** is GA and is the tier to start production on where your region offers it.
- **Azure Functions** is for short, event-triggered work. **Flex Consumption** is the default plan for new apps. It's **Linux-only**, and **Linux Consumption retires after 30 September 2028**.
- **Azure Container Apps** is the default for containerised microservices and workers: KEDA scale to zero, revisions, optional Dapr, and **serverless GPUs** for inference.
- **AKS** is for teams that need the Kubernetes API itself, and have the people to run it.
- **Azure Container Instances** runs a container on demand. **Azure Container Registry** is where every image in this chapter lives.

> 🔗 **Deep dive:** this chapter is the catalogue and the configuration reference. The basics of the compute choice, told through SwiftBite's hosting zoo, live in the Services track at [Where do services live?](#services-compute). The deep comparison of ACA and AKS, with twelve dimensions and a decision playbook, lives in the Kubernetes track at [AKS vs Azure Container Apps](#k8s-aks-vs-aca). This page links to both rather than repeating them.

## The business problem

### Month 2: seven prototypes, seven different homes

It's 08:55 on the Friday of your first week. Kaustubh's whiteboard still has Monday's invoice taped to it, with £2,400 circled in red and "GPU???" written next to it. Underneath, someone has drawn seven boxes with seven different Azure logos and an arrow labelled "who chose these?". Nobody is going to like the answer, because the honest one is "whoever got to the portal first".

HorizonCloud is two months old. Pushpa Hardikar, the founder, has promised investors three products by month 6: **Horizon Shop** for commerce, **Horizon Learn** for video courses, and **Horizon Insights** for analytics with an AI assistant. Kaustubh Dhavale, the CTO, has a small team and a short runway.

Mangesh Ingle has been the team's most productive developer. Whenever someone needed something running, Mangesh opened the portal, picked the first service that worked and shipped it. There were no standards yet, so nobody told him otherwise, and most of what he built works. By the start of month 2, the estate looks like this:

- The **Horizon Shop storefront** runs on one Windows VM with a public IP and RDP open to the internet, because that's how the tutorial did it.
- The **Shop catalogue API** runs on App Service, on a Basic plan, because Basic was cheapest.
- **Horizon Learn's video transcoder** is an Azure Function on a Windows Consumption plan. It times out on every video longer than a few minutes.
- **Horizon Insights' AI assistant** prototype runs on a GPU VM that Manasi Gore, the data and AI lead, borrowed for a demo. It has been running, idle, since the demo.
- A **nightly report job** runs on a second VM that exists only to run a cron job.
- A **partner webhook receiver** runs in Azure Container Instances with no VNet.
- Container images are pushed to a public Docker Hub repository under Mangesh's personal account.

Then three things happen in one week.

Jeevan Pawaskar, the FinOps analyst, opens the first full month's invoice. The idle GPU VM alone is about **£2,400** of a **£6,100** bill (illustrative numbers). Sanika Barve, the security engineer, runs her first scan and finds the open RDP port, a VM with no backup, and a registry nobody at HorizonCloud controls. And on Tuesday, Mangesh creates a new subnet for a second storefront VM and it can't reach the internet to install packages. Nobody changed anything. Since **31 March 2026**, new subnets are **private by default**: default outbound access has been retired, so a VM needs an explicit way out, such as a NAT Gateway.

Kaustubh calls you in. "I don't want a lecture on Kubernetes," he says. "I want Rasika to have a compute standard by the end of the month. For each service: when we use it, how we configure it for production, and one table that settles arguments."

Rasika Patwardhan, the cloud platform lead, owns the landing zone and will own that standard. This chapter is what the two of you write.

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

*The same workloads, moved to homes chosen by rule rather than by whatever worked first in the portal.*

### The ladder you'll climb in this chapter

Think of compute as housing. A **VM** is buying a house: you fix the roof, the boiler and the plumbing. A **scale set** is a street of identical houses you can build and demolish on demand. **App Service** is a hotel room: you bring your luggage, the hotel runs the building. **Functions** is a taxi: you pay per ride and never think about the car. **Container Apps** is a serviced apartment: more space and freedom than a hotel, still no building to run. **AKS** is owning the apartment block, with a building manager (Microsoft) for the foundations only.

```mermaid
flowchart LR
  VM["Virtual Machines<br/>you run the OS"] --> VMSS["Scale sets<br/>you run the image"]
  VMSS --> AKS["Azure Kubernetes Service<br/>you run the cluster"]
  AKS --> ACA["Azure Container Apps<br/>you run containers"]
  ACA --> APP["App Service<br/>you run an app"]
  APP --> FN["Azure Functions<br/>you run a function"]
```

*Left to right: less to operate, less to control. Container Instances and Container Registry sit beside the ladder as supporting services.*

The order isn't a ranking. A vendor appliance can only live at the left end. A five-line webhook handler belongs at the right. Your job is to place each workload as far right as its real requirements allow.

Where the analogy breaks: you can't move house in an afternoon, but you can often move a container between Container Apps and AKS in a week. The ladder's rungs are close together at the container end and far apart at the VM end, so choose most carefully where moving is hardest.

> **Boundary check:** "more managed" isn't always cheaper. A workload that's busy every hour of the day can cost more on per-execution billing than on a plan or a reserved VM. The ladder ranks operating effort, not the bill; check both before you commit.

**Edge cases and exceptions:**

- **One app, two rungs.** Horizon Learn's transcoding splits: a function reacts to the upload (right end) and a Spot scale set does the encoding (left end). Place each *unit of work*, not each product.
- **Requirements that push you down quietly.** A Windows-only library, a GPU, a 40-minute job or a vendor's support contract can each move a workload down a rung. Write the reason in the decision record, so someone can move it back up when the reason goes away.

> **Mini-challenge:** where on the ladder does Mangesh's partner webhook receiver belong: a few hundred milliseconds per call, bursty, idle at night, with a partner that allow-lists one egress IP?

<details><summary>Answer</summary>

Near the right end: Container Apps with a minimum of zero (or Functions on Flex Consumption), behind Front Door, with egress through a NAT Gateway so the partner allow-lists one stable IP. That's where the field notes in the Container Instances section move it. The fixed IP is a networking requirement, not a reason to step down to a VM.

</details>

## The compute services

Each service below follows the same six steps: what it is, when to use it and when not, a production configuration checklist, a reference architecture, how to configure it, and field notes. They start with virtual machines, then the code-first platforms (App Service and Functions), then the container platforms (Container Apps and AKS), and end with the two supporting services. Skip to the one you need; the decision matrix at the end ties them together.

### Virtual Machines and Virtual Machine Scale Sets

#### What it is and the problem it solves

**In plain English:** a VM is a whole computer in Azure that you look after yourself, and a scale set is a group of identical ones that Azure creates and removes for you. You choose them when nothing more managed can run your software, or when cheap, interruptible cores are the whole point.

A **virtual machine** is a computer you rent by the second. You choose a size (vCPUs, memory, disks, network), an image (Windows Server, Ubuntu, a vendor appliance), and where it lives. Azure runs the physical host and the hypervisor. Everything from the operating system upwards is yours: patching, hardening, agents, backups, the application and its runtime.

A **Virtual Machine Scale Set** is a group of VMs that Azure creates, spreads and removes for you. You give it a template (image, size, network, extensions) and a count, or an autoscale rule. It's the difference between hiring builders one house at a time and owning a factory that builds identical houses to order.

**The everyday analogy:** a VM is owning a house: you fix the roof and the boiler. A **Spot** VM is a standby airline ticket: very cheap, but you can be bumped at the gate with a few seconds' warning. Where the analogy breaks: a bumped passenger gets rebooked by the airline. An evicted Spot VM rebooks nothing, so your design (a queue and checkpoints) must put the work back in line.

Scale sets have two orchestration modes. **Uniform** is the older mode, where every instance is identical and managed as a set. **Flexible** lets you mix sizes, mix Spot and regular instances, and treat each instance as a normal VM resource with the normal VM APIs. Flexible is the mode Microsoft recommends for new scale sets; check the current docs for the few features that still differ.

The problem VMs solve is **control**. Some software assumes it owns a whole operating system: it installs a kernel driver, reads a hardware dongle over the network, needs a specific Windows Server build, or is sold only as a marketplace image. Some workloads are big, batch-shaped and interruptible, where raw cores at the lowest price matter more than anything a platform can add.

**Three features you need to know by name:**

- **Spot VMs** use Azure's spare capacity at a deep discount. Azure can **evict** them when it needs the capacity back, or when the current price rises above the maximum you set. You get a short warning through **Scheduled Events** (about 30 seconds at the time of writing; check the current docs), and the VM is either **deallocated** or **deleted**, depending on the eviction policy you chose. There is no SLA for Spot capacity.
- **Proximity placement groups (PPGs)** keep a set of VMs physically close, in the same datacentre, so network latency between them is as low as Azure can make it. They exist for tightly coupled clusters: a trading engine and its gateway, an in-memory grid, an HPC job that talks between nodes constantly.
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

> **Aha!** A newer generation is usually faster per vCPU, so a v7 VM with fewer cores can often replace a v5 VM with more. Since many licences (SQL Server, some vendor products) are priced per core, a generation upgrade can cut the licence bill more than the compute bill. Test with your own workload before you shrink.

**A worked example: the pricing engine's licence, illustrative.** The vendor pricing engine is licensed per vCPU. The vendor's sizing guide suggested 12-vCPU nodes of an older generation, where a test showed peaks of about 50% CPU. A benchmark on `Standard_E8as_v7` (8 vCPUs) peaked at about 70% under the same load. With three nodes per zone across three zones, that's 72 licensed cores instead of 108: a third off a licence bill several times larger than the compute bill. The benchmark, not the spec sheet, made the decision.

#### When to use it and when not

**Reach for VMs or scale sets when:**

- The software is sold or supported **only as a VM** or marketplace image, or the vendor's support contract names an OS version.
- You need **OS-level control**: kernel modules, a custom kernel, GPU drivers a platform doesn't offer, Windows features like MSDTC or COM+, or an agent that must run as root on the host.
- You're doing a **lift-and-shift** with a deadline and the application can't be changed this quarter. Rehost now, modernise later.
- You run large, **interruptible batch work** where Spot pricing changes the economics: video transcoding, rendering, CI build agents, Monte Carlo simulations.
- You need a **tightly coupled cluster** with the lowest possible latency between nodes, which is where a proximity placement group earns its keep.

**Don't use them when:**

- It's a web app or an API. App Service or Container Apps will patch the OS, terminate TLS, scale and deploy for you.
- It's a cron job. A **Container Apps job** or a timer-triggered function runs it without a VM idling for 23 hours a day.
- You're tempted to build "your own little platform" of VMs with a reverse proxy and a deploy script. That's a platform team's worth of work, and you'll do it worse than App Service.
- You need **Spot** for anything that holds state you can't rebuild, or for anything a customer waits on.

**VMs vs their siblings.** A scale set is the right step up from single VMs once you have more than one identical machine. AKS runs its nodes *on* scale sets, so if the workload is already containerised, AKS or Container Apps gives you the scheduling you'd otherwise script. For HPC-style batch with a job queue, **Azure Batch** is a managed scheduler over VM pools (including Spot); check whether it fits before you hand-roll one.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Size** | A small burstable or v7 D-series size, with autoshutdown | Current-generation v7 sizes; benchmark Intel and AMD variants with your workload; avoid new deployments on F, Fs and Fsv2 |
| **Orchestration** | Single VM is fine | **Scale set, Flexible orchestration**, even for a count of two, so replacement and spreading are automatic |
| **Zones** | Single zone | Spread across **availability zones 1, 2 and 3**; traffic between zones has been free since May 2024 |
| **Inbound network** | Private IP only; **Azure Bastion Developer** (free, one VM at a time) for access | No public IPs on instances; a **Standard Load Balancer** or Application Gateway in front; **Azure Bastion** Standard or Premium for admin access (Premium adds session recording and private-only deployment) |
| **Outbound network** | **NAT Gateway** on the subnet | **NAT Gateway** (StandardV2 is GA, zone-redundant and needs StandardV2 public IPs) or a hub firewall; new subnets are private by default |
| **NSGs** | Deny inbound by default | Deny inbound by default, allow only from the load balancer and Bastion subnets; use application security groups for tiers |
| **Identity** | System-assigned managed identity | **User-assigned managed identity**, shared by the scale set, with least-privilege RBAC; Entra ID login for SSH and RDP instead of local passwords |
| **OS security** | Trusted launch | **Trusted launch** (secure boot and vTPM), **encryption at host**, CMK through a disk encryption set where policy requires it |
| **Patching** | Automatic guest patching | **Azure Update Manager** with maintenance configurations; **automatic OS image upgrades** for scale sets with a health extension |
| **Health** | None | **Application Health extension** or a load balancer probe, so the scale set replaces unhealthy instances (automatic repairs) |
| **Backup and DR** | None, or a daily policy | **Azure Backup** with the Enhanced policy for hourly backups where RPO needs it; **Azure Site Recovery** for cross-region failover of stateful VMs |
| **Scaling** | Manual | Autoscale on a metric that leads the load (queue depth, requests per instance), not only CPU; scale-in policy and instance protection for stateful members |
| **Threat protection** | Foundational CSPM | **Defender for Servers** Plan 1 or Plan 2 |
| **Cost traps** | Forgotten VMs, unattached disks and public IPs | Paying on-demand for a steady floor (use **reservations** for fixed SKUs, a **savings plan** for the flexible floor); Windows and SQL licences you already own (**Azure Hybrid Benefit**); Spot for interruptible work only |

> **Watch out!** A **proximity placement group** pins VMs to one datacentre. That's the opposite of spreading across zones. If you put a whole tier in one PPG, a datacentre failure takes the whole tier down, and allocation can fail when that datacentre is short of a size. The pattern is **one PPG per zone**, each holding a complete, smaller copy of the cluster, with the application tolerating the loss of one copy.

**Spot settings you must decide on purpose:**

| Setting | Choices | HorizonCloud's choice for transcoding |
|---|---|---|
| **Eviction policy** | Deallocate (keeps disks, you still pay for them) or Delete | **Delete**: instances are stateless and rebuilt from the image |
| **Maximum price** | A cap per hour, or `-1` for "never evict for price, only for capacity" | `-1`: losing a job costs more than a slightly higher hourly price |
| **Priority mix** (Flexible scale sets) | A base count of regular VMs plus a percentage of Spot above the base | Base of **2 regular** instances, **80% Spot** above that, so the queue always drains a little |
| **Size flexibility** | One size, or several sizes the scheduler can choose from | Several v7 sizes, so eviction in one size doesn't stop the farm; check what your scale set mode supports |

**A worked example: the priority mix during an eviction storm, illustrative.** On a launch evening, autoscale grows the farm to 12 instances. With a base of 2 regular instances and 20% regular above the base, that's 2 + 2 = 4 regular and 8 Spot.

| Moment | Regular | Spot | Videos finished per hour |
|---|---|---|---|
| Normal running | 4 | 8 | About 120 |
| Every Spot instance evicted at once | 4 | 0 | About 40 |
| Ten minutes later, Spot capacity back in other sizes | 4 | 8 | About 120 |

The queue never stops draining, it just slows to a third. That's the trade Rasika signed: about two-thirds of the farm at Spot prices, in exchange for occasional slow evenings. A farm of 100% Spot would have stopped dead.

> **Boundary check:** a VM gives you control, not resilience. Zone spreading, patching, backup and recovery are all settings you must choose, and Spot has no SLA at all. If nobody on the team will own the operating system for the life of the workload, that's a reason to move up the ladder, not a detail.

**Edge cases and exceptions:**

- **A worker that doesn't listen.** The eviction warning arrives through Scheduled Events only if your code polls for it. A worker that never polls gets no grace period; it just disappears mid-segment.
- **Deallocate keeps billing.** The Deallocate eviction policy keeps the disks, and you keep paying for them. For a stateless farm, Delete is cheaper and simpler.
- **A size nobody has.** A single VM size in one zone can run short of capacity, and both Spot and regular allocations fail. Allow several sizes and all three zones.

> **Mini-challenge:** a teammate proposes cutting cost further with a base of 0 regular instances and 100% Spot, "because we have a queue and checkpoints now". What's the risk, and when would it be acceptable?

<details><summary>Answer</summary>

When every Spot instance is evicted at once, as in the war story below, the farm has zero capacity and the queue stops draining until Spot comes back, which could be minutes or hours. Nothing is lost, thanks to the queue and checkpoints, but nothing finishes either. It's acceptable for work with no deadline, such as re-encoding the back catalogue overnight. For new course uploads that authors are waiting on, keep the regular floor.

</details>

#### Reference architecture

Horizon Learn's transcoding farm and the vendor pricing engine for Horizon Shop are HorizonCloud's two VM workloads. The farm is a Flexible scale set of mostly Spot instances that pulls jobs from a queue. The pricing engine is a vendor product sold only as a VM image, with three tightly coupled nodes per zone in a proximity placement group.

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

*The queue is what makes Spot safe: an evicted instance's message becomes visible again and another instance picks it up.*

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

*Spot isn't free capacity. It's capacity you agreed to give back at short notice, so the design must make giving it back cheap.*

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

> **Try this yourself:** in a sandbox subscription, create a single Spot VM and use the **Simulate eviction** operation (`az vm simulate-eviction`) while a script polls the scheduled events endpoint at `http://169.254.169.254/metadata/scheduledevents`. Watch the `Preempt` event arrive, and time how long your script has before the VM disappears.

#### Field notes

> **War story:** in month 3, Horizon Learn moved transcoding onto the Spot scale set. The first week went well. Then one Tuesday evening, a capacity squeeze in one size evicted every Spot instance within ten minutes. Three hundred course videos sat half-finished, because the worker wrote its output only at the end of each video, and it completed the Service Bus message *before* starting work so the lock wouldn't expire on long videos. Every evicted job was lost, not retried. The fixes were small: process in segments with a checkpoint to blob storage after each one, renew the message lock instead of completing early, keep a base of two regular instances, and allow three v7 sizes instead of one. The next eviction storm cost twenty minutes of delay and nothing else.

A second, quieter failure: the second storefront VM from the business problem. Mangesh's new subnet had no NAT Gateway, so `apt` and `dnf` timed out. The fix wasn't a public IP on the VM. It was a NAT Gateway on the subnet, as the standard now requires for every new subnet that needs egress.

> **Interview tip:** when someone says "we'll use Spot to save money", ask two questions back. What happens to in-flight work when an instance is evicted? And what's the minimum capacity you need when *every* Spot instance is evicted at once? A strong answer has a queue, a checkpoint and a regular-priority floor.

**Interview check.** *Why not put the whole pricing cluster in one proximity placement group for the lowest latency?* Because a PPG pins everything to one datacentre, so you'd trade a zone-level failure domain for microseconds; use one PPG per zone, each a complete smaller cluster.

> 🔗 **Deep dive:** zone spreading, availability sets and Backup vs Site Recovery are covered in the Azure Infrastructure track at [Availability sets vs availability zones](#az-bcdr/h-availability-sets-vs-availability-zones) and [Azure Backup vs Azure Site Recovery](#az-bcdr/h-azure-backup-vs-azure-site-recovery). Spot, reservations and savings plans are in [The levers: commitments, licences, Spot and scale-to-zero](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero). Private subnets and NAT Gateway are in [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access).


### Azure App Service

#### What it is and the problem it solves

**In plain English:** App Service runs your website or API for you. You hand over code or one container, and it handles the servers, patching, HTTPS, scaling and safe releases.

**App Service** is a managed platform for web apps and APIs. You bring code or a container. It gives you a running site with HTTPS, a domain, scaling, deployment slots, built-in authentication and patched operating systems. It has been part of Azure for well over a decade, and it's one of the most mature services on the platform.

**The everyday analogy:** a **hotel room**. You don't own the building, fix the boiler or hire the cleaners. You choose a room size, bring your luggage, and the hotel handles the rest. If you want a bigger room, you move. If you want more rooms, you book them. Where the analogy breaks: hotel guests don't share each other's electricity, but apps on one plan share every instance's CPU and memory. The mini-challenge in the field notes shows what that costs.

Under the hood, the thing you pay for is the **App Service plan**: a set of VM instances that Azure manages. Each **app** you put on a plan runs on *every* instance of that plan. Several small apps can share one plan and one bill. A shared front-end layer terminates TLS and load-balances requests across the instances.

The plan's **tier** decides the hardware, the features and the price:

| Tier | What it's for | Notes |
|---|---|---|
| **Free, Shared** | Learning and demos | Shared infrastructure, no scale-out, no SLA |
| **Basic** | Small internal tools | Dedicated instances but no slots and no autoscale |
| **Standard** | Small production apps | Autoscale and deployment slots |
| **Premium v3** | Production | Faster hardware, more instances and slots, automatic scaling |
| **Premium v4** | Production, the current generation | **GA since 1 September 2025** on Windows and Linux; sizes from **1 vCPU and 4 GB** up to **32 vCPU and 256 GB**, with **NVMe local storage** |
| **Isolated v2** | App Service Environment v3, single-tenant inside your VNet | For strict isolation or very large scale |

Premium v4 isn't in every region yet, and its SKU names (including memory-optimised variants) are listed in the Premium v4 configuration guide; check that guide for what your region offers before you write a SKU into a template.

The problem App Service solves is the **undifferentiated heavy lifting of running a website**: OS patching, TLS certificates, load balancing, zero-downtime deploys, scaling and log streaming. If your workload is a web app or an HTTP API, all of that is work you'd otherwise do yourself on VMs, and do worse.

#### When to use it and when not

**Reach for App Service when:**

- It's a **web app or HTTP API with steady or predictable traffic**: a storefront, a portal, an admin site, a back-office API.
- The team wants **the least operational work** and doesn't need containers, or wants to run one container without learning an orchestrator.
- You need **deployment slots** for blue-green releases with warm-up and instant rollback.
- You're moving a **.NET Framework app on Windows** that can't be containerised easily. App Service runs it without you owning Windows Server.
- You want **built-in authentication** (Easy Auth) in front of an internal tool with no code changes.

**Don't use it when:**

- The workload is **event-driven and mostly idle**. App Service doesn't scale to zero: at least one instance per plan is always billed. Use Functions or Container Apps.
- You have **many small services** that call each other, need service discovery, sidecars or per-service scaling on queue depth. Container Apps fits that shape.
- It's a **background worker** whose real scaling signal is a queue. WebJobs exist, but the scaling model is the plan's, not the queue's.
- You need **GPUs** or a custom kernel.

**App Service vs its siblings.** Against **Container Apps**, App Service wins on maturity, slots and the simplest path for a single web app, and loses on scale to zero, event-driven scaling and multi-service patterns. Against **Functions on a Dedicated plan**, App Service is the same infrastructure; choose by programming model, not by hosting. Against **VMs**, there's no contest for a web app.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Tier** | Basic or Standard; Premium v4 P0-class sizes for a production-like test | **Premium v4** where available, otherwise Premium v3; Isolated v2 only when single-tenancy is a hard requirement |
| **Instances and zones** | One instance | **Zone-redundant plan** with enough instances to survive a zone loss (check the current minimum for zone redundancy); never one instance in production |
| **Inbound** | Public with access restrictions | **Private Endpoint** for the app and each slot, **public network access disabled**, Azure Front Door Premium or Application Gateway with WAF in front |
| **Outbound** | Default | **Regional VNet integration** into a dedicated, delegated subnet, with **all outbound traffic routed into the VNet**, and a **NAT Gateway** on that subnet for a stable egress IP and plenty of SNAT ports |
| **Identity** | System-assigned managed identity | **User-assigned managed identity** for data access with RBAC; **Key Vault references** in app settings instead of secrets; **basic auth publishing credentials disabled** |
| **TLS and protocol** | HTTPS only | **HTTPS only**, minimum TLS 1.2 (1.3 where clients support it), FTPS disabled, HTTP/2 on, managed or Key Vault certificates |
| **Health** | Health check path | **Health check** path that checks the app, not its dependencies; **Always On**; ARR affinity off unless the app truly needs sticky sessions |
| **Deploy** | Zip deploy | **Staging slot** with warm-up, **swap with preview** for apps with slot-specific config, slot-sticky settings for anything that mustn't move |
| **Scaling** | Manual | **Automatic scaling** (platform-managed, HTTP-driven) or **rule-based autoscale** on a leading metric; a maximum that downstream databases can survive; scheduled profiles for known peaks |
| **Backup and DR** | None | Code and config live in Git and Bicep, so DR is "redeploy into the second region"; App Service backups only for content that isn't in source control |
| **Observability** | Application Insights | Application Insights through the **Microsoft OpenTelemetry Distro** for new .NET, Node.js and Python apps; diagnostic settings to Log Analytics |
| **Threat protection** | None | **Defender for App Service** |
| **Cost traps** | A plan per developer | **One plan per app** sprawl (pack small apps), **idle slots on a big plan** (slots share the plan's instances), Premium in dev, autoscale maximums nobody reviewed |

> **Aha!** **VNet integration** and a **private endpoint** solve opposite problems. VNet integration is the app's **outbound** door: it lets the app call private resources and sends its egress through your network. A private endpoint is the app's **inbound** door: it gives the app a private IP so clients reach it without the internet. A production app usually needs both.

**Two scaling models, one choice per plan:**

| | Rule-based autoscale | Automatic scaling |
|---|---|---|
| **Who decides** | Rules you write on Azure Monitor metrics (CPU, memory, HTTP queue) and schedules | The platform, based on HTTP traffic, with pre-warmed instances |
| **Good for** | Predictable patterns, scheduled peaks, metrics beyond HTTP | Spiky web traffic where you don't want to tune rules |
| **Controls** | Minimum, maximum, rules, cool-downs, profiles | Maximum burst per plan, always-ready instances per app, a per-app scale-out limit |
| **Watch for** | Flapping when scale-out and scale-in rules overlap | A burst that overwhelms the database; set the per-app limit |

**A worked example: sizing the storefront for a zone loss, illustrative.** Load tests show the sale-day peak needs the capacity of 4 P1v4 instances.

| Plan size | Instances per zone | After losing one zone | Survives the peak? |
|---|---|---|---|
| 3 instances | 1, 1, 1 | 2 | No: half the capacity needed |
| 4 instances | 2, 1, 1 | 2 or 3 | No |
| 6 instances | 2, 2, 2 | 4 | Yes |

Zone redundancy spreads instances; it doesn't add any. HorizonCloud runs 3 day to day and a scheduled autoscale profile takes the plan to 6 before each sale, so a zone failure at the worst moment still leaves enough capacity.

> **Boundary check:** App Service never scales to zero, and every app on a plan shares that plan's instances, slots included. It's the right home for steady HTTP work and the wrong one for queue consumers that should scale with a backlog, or for dozens of small services that each need their own scaling.

**Edge cases and exceptions:**

- **A health check that checks the database.** If `/healthz` calls Azure SQL and SQL blips, every instance fails its check at once and the platform starts replacing healthy instances. Check the app itself; watch dependencies with alerts.
- **ARR affinity left on.** Sticky sessions pin users to the instances they started on, so new instances from a scale-out stay idle while old ones struggle. Turn affinity off unless the app keeps session state in memory, and fix that instead.
- **An automatic-scaling burst into the database.** The platform can add instances faster than Azure SQL can add connections. Set the per-app scale-out limit from what the database can take.

**A worked example: rules that flap, illustrative.** Mangesh's first autoscale rules said "add an instance above 70% CPU, remove one below 60%". At 4 instances and 55% average CPU, the scale-in rule fires. The same load on 3 instances is 55 × 4 ÷ 3, about 73%, which fires the scale-out rule. Ten minutes later it's back to 4, then 3, all afternoon. Each flap costs a warm-up and a little latency. The fix is a gap wide enough for the arithmetic: scale in only below 40%, so that removing one of 4 instances lands at about 53%, safely inside the band. Or switch the plan to automatic scaling and let the platform do the sums.

#### Reference architecture

The Horizon Shop storefront, moved off Mangesh's VM in month 3. It calls the payment partner over the internet and Azure SQL Database over a private endpoint.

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

*Front Door reaches the app through Private Link; the app reaches everything through the VNet. Nothing in this picture accepts traffic from the open internet except Front Door.*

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

*The rollback is another swap. Build 411 is still warm in the staging slot until you deploy over it.*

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

**One more edge case:** Premium v4 isn't in every region yet. Where it's missing, start on Premium v3 and record the move; check the current docs for whether the change needs a new plan, because that affects how you schedule it.

Each slot needs its own private endpoint if clients must reach it privately. Add one per slot, with the slot name as the group ID; check the current docs for the exact group ID format.

#### Field notes

> **War story:** two weeks after the storefront moved to App Service, checkout started failing at lunchtime with intermittent `SocketException` errors on calls to the payment partner. CPU sat at 15%. Nothing was wrong with the code. Each new `HttpClient` the checkout code created opened a fresh outbound connection, and App Service gives each instance a limited allocation of **SNAT ports** for outbound connections to the internet. At lunchtime volume, the instances ran out of ports and new connections queued, then failed. The fix had two halves. In code, reuse connections through `IHttpClientFactory`. In the platform, route all outbound traffic through **VNet integration** and attach a **NAT Gateway** to the integration subnet, which gives the app roughly 64,000 SNAT ports per public IP (check the current docs) and a stable egress IP the partner could allow-list. This exact failure is a question in the [Tier 2 interview bank](#azs-interview-tier2), and NAT Gateway itself is configured in [Chapter 2](#azs-networking).

> **Watch out!** App settings and connection strings **swap with the slot** unless you mark them as **deployment slot settings**. If staging points at a staging database and the setting isn't sticky, the swap carries the staging database connection into production. Make environment-specific settings sticky, and test with swap with preview.

> **Mini-challenge:** the storefront plan has three P1v4 instances and hosts the storefront, its staging slot, and a small admin site. During a load test, the admin site's memory leak pushes every instance to 95% memory and the storefront slows down. What's happening, and what are your two options?

<details><summary>Answer</summary>

Every app on a plan runs on every instance of the plan, so the admin site's leak consumes memory on the same instances the storefront uses. Slots also run on the plan's instances. Option one: move the admin site to its own small plan, so noisy neighbours can't share resources. Option two: keep it on the plan but use per-app scaling to pin the admin site to fewer instances than the plan has, and fix the leak. For a revenue path like checkout, option one is the standard.

</details>

**Interview check.** *Can App Service scale to zero?* No; at least one instance per plan always runs and is billed, so idle-heavy workloads belong on Functions or Container Apps.

> 🔗 **Deep dive:** the basics of App Service, with SwiftBite's Partner Portal, are in [1. Azure App Service: the hotel room](#services-compute/h-1-azure-app-service-the-hotel-room). Blue-green and canary strategies with slots are in [Strategy 3: blue-green](#services-deployments/h-strategy-3-blue-green). Front Door with a Private Link origin is in [Front Door Premium with a WAF policy and a Private Link origin](#az-load-balancing/h-front-door-premium-with-a-waf-policy-and-a-private-link-origin-bicep). Managed identity on App Service is in [App Service, Functions and Container Apps: the identity endpoint](#sec-managed-identity/h-app-service-functions-and-container-apps-the-identity-endpoint).

### Azure Functions

#### What it is and the problem it solves

**Azure Functions** runs small pieces of code when something happens. An HTTP request arrives, a message lands on a Service Bus queue, a blob is uploaded, a timer fires, a Cosmos DB document changes. Each of those is a **trigger**. **Bindings** let a function read from and write to other services declaratively, so a function that moves a message from a queue into a table can be a few lines.

**The everyday analogy:** a **taxi**. You don't own a car, insure it or park it. You pay for the ride. When fifty people need rides at once, fifty taxis turn up. When nobody needs one, you pay nothing. The catch is that a taxi has to drive to you first, which is the **cold start**. Where the analogy breaks: a taxi firm runs out of cars eventually, but Functions will happily send hundreds of instances to the same small database. The cap is yours to set.

Under the hood, a **Functions host** process watches trigger sources, and a **scale controller** decides how many instances to run based on the event rate or backlog. For .NET, the **isolated worker model** runs your code in its own process, separate from the host; it's the model to use for new apps. The older in-process model had an announced end of support in November 2026; check the current docs and move any remaining in-process apps.

The problem Functions solves is **glue and event processing without servers**: short units of work, triggered by events, often bursty and often idle.

**In plain English:** Functions runs a small piece of your code each time something happens, such as a message arriving or a file landing, and charges you for those runs. When nothing happens, there's nothing to pay for and nothing to look after.

**The hosting plans** are where most confusion lives, and where the 2025–2028 changes matter:

| Plan | OS | Scale to zero | Cold start | VNet | Status and notes |
|---|---|---|---|---|---|
| **Flex Consumption** | **Linux only** | Yes | Reduced by optional **always-ready** instances | Yes | **GA since 19 November 2024**. Per-function scaling, a choice of instance memory sizes, the default for new serverless apps |
| **Consumption** (Linux) | Linux | Yes | Yes | No | **No new features after 30 September 2025; retired after 30 September 2028.** Migrate to Flex Consumption |
| **Consumption** (Windows) | Windows | Yes | Yes | No | Unaffected by the Linux retirement; still the pay-per-execution option for Windows-only code |
| **Premium** (Elastic Premium) | Windows and Linux | No | Avoided by **pre-warmed** instances | Yes | Always-on minimum instances, longer runs, slots, the strongest option for Windows code that needs VNet |
| **Dedicated** | Windows and Linux | No | No, with Always On | Yes | Runs on an App Service plan; use spare capacity on a plan you already pay for |
| **Container Apps hosting** | Linux containers | Yes | Yes | The environment's | Functions alongside your other containers in one Container Apps environment |

Execution time limits, memory per instance and maximum instance counts differ by plan and have changed over time. Check the **Azure Functions hosting options** page before you design around a number.

> **Watch out!** Flex Consumption is **Linux-only**. A function that depends on Windows (a .NET Framework 4.8 library, a COM component, a Windows-only native binary) can't move there. Its paths are Windows Consumption (unaffected by the Linux retirement), Premium on Windows, Dedicated on Windows, or a port to modern .NET on Linux.

#### When to use it and when not

**Reach for Functions when:**

- The work is **triggered by an event** and **short per unit**: process a message, resize an image, react to a blob, call a webhook.
- The load is **bursty or mostly idle**: notifications at dinner time, a monthly report, a flood of uploads after a launch.
- It's **glue between Azure services**: "when X happens in Service Bus, do Y in Cosmos DB".
- You need a **long-running workflow in code** with timers, waits for human approval and fan-out. That's **Durable Functions**.

**Don't use it when:**

- Each unit of work is **long and CPU-heavy**, like transcoding a 40-minute video. Plan limits and per-execution billing make this expensive and fragile. A Spot scale set or a Container Apps job fits better.
- It's a **full web app** with pages, sessions and many routes. App Service or Container Apps will be simpler to reason about.
- You need **predictable, low tail latency on every request** and can't pay for always-ready or pre-warmed instances.
- You'd end up with **hundreds of tiny functions** and no ownership boundaries. Group them into function apps by domain.

**Functions vs its siblings.** Against **Container Apps**, Functions wins on triggers, bindings and the pure pay-per-use model, and loses when the unit of work is a whole service or needs sidecars. Against **Logic Apps**, Functions is code-first; Logic Apps is designer-first with hundreds of connectors (covered in the Integration chapter of this track). Against **App Service WebJobs**, Functions is the modern answer for almost every new case.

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

*No path ends at Linux Consumption. Existing Linux Consumption apps get a migration ticket with a date well before 30 September 2028.*

**A worked example: two HorizonCloud apps through the picker.** The order notifications app is modern .NET with no Windows dependency, runs on its own and has no spare plan to borrow, so it lands on **Flex Consumption**. Horizon Shop's invoice-stamping function uses a .NET Framework PDF library that only runs on Windows, and it must reach a private storage account: "Windows?" yes, "VNet?" yes, so **Premium on Windows**, with a ticket to port the library to modern .NET and move it to Flex later.

#### Cold starts, and what actually helps

A cold start is everything that happens between "an event arrived and no instance is ready" and "your code runs": allocate an instance, start the host, load your deployment package, start the worker, run your startup code, open connections. On an idle scale-to-zero app, the first request pays for all of it.

What helps, roughly in order of impact:

1. **Always-ready instances** on Flex Consumption, or **pre-warmed instances** on Premium. You pay for them continuously, so set them per function group (HTTP, for example) only where latency matters.
2. **A smaller deployment package and fewer dependencies.** Every assembly or module loaded at startup is time the caller waits.
3. **Cheaper startup code.** Don't fetch configuration from five services in the constructor. Lazy-load what you can.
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

Trimming the package and the startup code more than halved the cold start for free. Always-ready removed it for the one group where users were waiting, at the price of one instance billed around the clock.

> **Aha!** On Flex Consumption, **per-function scaling** means HTTP functions, blob functions and Durable Functions in the same app scale as separate groups. A flood of queue messages doesn't steal instances from your HTTP API, and always-ready instances can be given to just the HTTP group.

#### Durable Functions

Plain functions should be short and stateless. **Durable Functions** adds **orchestrations**: ordinary code that calls activities, waits for events and sleeps for days, with its progress saved automatically. If the instance dies, the orchestration **replays** its history and carries on where it stopped.

**The everyday analogy:** a recipe card where you tick each step as you finish it. If you're called away mid-recipe, you come back, read down the ticks, and carry on from the first unticked step. Replay is reading the ticks. Where the analogy breaks: a cook reading ticks doesn't redo the steps, but an orchestrator *re-runs its code* on every replay and only skips the activities, which is why that code must be deterministic.

The pieces:

- An **orchestrator function** describes the workflow. It must be **deterministic**, because it's replayed: no `DateTime.UtcNow` (use the context's current time), no random numbers, no direct I/O.
- **Activity functions** do the real work: call APIs, write to databases, send messages.
- **Entity functions** hold small pieces of state addressed by a key, like a counter per course.
- A **storage backend** keeps the history. Azure Storage is the long-standing default. Microsoft also offers the managed **Durable Task Scheduler**; check its current status and the supported backends for your plan before you choose.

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

*The orchestration costs almost nothing while it waits. It isn't running; its state is saved and it wakes on the next event.*

> **Boundary check:** Durable Functions is a workflow engine for developers, not for business users who want to draw the process; that's Logic Apps. And every step writes history to storage, so thousands of tiny steps per second are better as plain functions over a queue.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Plan** | Flex Consumption | **Flex Consumption** for Linux; Premium for Windows needs, slots or the strictest latency; no new Linux Consumption apps |
| **Inbound** | Function keys on HTTP triggers | **Private Endpoint** and public access disabled for internal APIs; APIM or Front Door in front of public ones; Entra ID authentication instead of shared keys where callers support it |
| **Outbound** | Default | **VNet integration** with a NAT Gateway on the subnet for stable egress |
| **Host storage** | A storage account | A **dedicated storage account** per function app, reached through **private endpoints** (blob, queue, table) with **identity-based connections** and shared key access disabled where supported |
| **Identity** | System-assigned | **User-assigned managed identity**; identity-based trigger connections (for example the `__fullyQualifiedNamespace` setting suffix for Service Bus) instead of connection strings |
| **Secrets** | Local settings | **Key Vault references**; no secrets in app settings |
| **Scaling** | Defaults | A **maximum instance count** that downstream databases can survive; per-instance **concurrency** tuned per trigger; always-ready only on latency-sensitive groups |
| **Resilience** | Defaults | Retry policies on triggers that support them; dead-letter handling for Service Bus; idempotent handlers because every trigger can deliver twice |
| **Zones and DR** | Single zone | Zone redundancy where the plan and region support it (check the current docs); a second region deployed from the same Bicep; Durable task hubs per region |
| **Observability** | Application Insights | Application Insights with sampling, and log levels set per category so a hot path doesn't flood the workspace |
| **Cost traps** | None | Always-ready and pre-warmed instances billed around the clock; Premium minimums; log ingestion from chatty functions; storage transactions from Durable Functions polling |

**A worked example: sizing the cap for order notifications, illustrative.** Each notification handler opens up to 2 connections to Cosmos DB and the template service. The downstream services are comfortable with about 1,500 concurrent connections in total.

| Setting | Uncapped | HorizonCloud's cap |
|---|---|---|
| Maximum instance count | Whatever the scale controller decides, possibly hundreds | 40 |
| Concurrent messages per instance | Default | 16 |
| Concurrent handlers | Unbounded | 40 × 16 = 640 |
| Downstream connections | Unbounded | About 1,280, inside the limit |

A sale-day backlog of 200,000 messages now drains over minutes instead of seconds, and nothing downstream falls over. The queue absorbs the difference; that's what it's for.

> **Watch out!** "Scales automatically" includes scaling into your database. A Service Bus backlog of 200,000 messages can bring hundreds of instances, each opening a connection pool to Azure SQL. Set the **maximum instance count** and the trigger's **concurrency** so the product of the two stays inside what the database can take.

> **Boundary check:** Functions is for short units of work. Plan limits on execution time and memory, no deployment slots on Flex Consumption, and per-execution billing all push back once a unit of work runs for minutes or the load never stops. Then a Container Apps job, an App Service plan or a VM is the better home.

**Edge cases and exceptions:**

- **Every trigger can deliver twice.** A Service Bus message whose lock expires mid-handler is delivered again. Make handlers idempotent, for example by recording the notification ID before sending.
- **Orchestration history that never stops growing.** A Durable orchestration that loops forever (a monitor, say) accumulates history until replay gets slow. Restart it periodically with `ContinueAsNew`.
- **Changing an orchestrator with instances in flight.** In-flight orchestrations replay their history against the *new* code. Add or reorder an activity and the replay no longer matches; see the mini-challenge below.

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

*The function's own storage account is a dependency on the critical path. If it's unreachable, the host can't start, so it gets private endpoints like any other data store.*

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

The identity needs data-plane roles on the storage account and the Service Bus namespace (for example Storage Blob Data Owner for the host's blobs and Azure Service Bus Data Receiver for the trigger). Check the identity-based connections page for the full role list per trigger.

#### Field notes

> **War story:** Mangesh's first transcoder was a function on Windows Consumption. Short clips worked. Anything longer hit the plan's execution timeout, and the platform killed the function mid-encode. He raised the timeout to the plan's maximum, which helped for a week, until course authors started uploading full lectures. Nobody had told him that Functions is for short units of work, so he did the reasonable thing with the tool he had. The standard Rasika wrote afterwards says it plainly: **if a single unit of work takes minutes of full CPU, it isn't a function**. Transcoding moved to the Spot scale set, and the function kept the part it was good at: reacting to the upload and queueing the job.

> **Interview tip:** if you're asked "what replaces Linux Consumption?", don't stop at "Flex Consumption". Add the three facts that show you've done a migration: Flex is **Linux-only**, it has **no deployment slots** (so you need another safe-release method), and Windows Consumption is **not** part of the retirement.

**Interview check.** *Your Durable orchestrator calls `DateTime.UtcNow` and behaves strangely after a restart. Why?* The orchestrator is replayed from history, so non-deterministic calls return different values on each replay; use the orchestration context's current time instead.

> **Mini-challenge:** thirty `PublishCourse` orchestrations are waiting for their transcodes. A developer deploys a change that adds a `GenerateThumbnails` activity before `GenerateCaptions`. What happens to the thirty, and how should the change have shipped?

<details><summary>Answer</summary>

When each one wakes up, it replays its history against the new code. The history says "the next thing I did was `GenerateCaptions`", but the code now says `GenerateThumbnails`, so the replay doesn't match and those orchestrations fail with a non-determinism error (check the current docs for how your version reports it). Ship breaking orchestrator changes side by side: a new orchestrator name or version for new instances, with the old one left in place until its in-flight instances finish. Additive changes *after* the current wait point are safer, but test replay either way.

</details>

> 🔗 **Deep dive:** the basics of Functions, the full plan family and the Durable Functions patterns with SwiftBite's examples are in [2. Azure Functions: the taxi](#services-compute/h-2-azure-functions-the-taxi). Idempotent handlers and poison messages are in the Messaging track at [Poison messages, DLQs and sagas](#messaging-failures). Identity-based connections are in [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings).


### Azure Container Apps

#### What it is and the problem it solves

**In plain English:** Container Apps runs your containers and scales them on the signals that matter, from zero upwards, while Microsoft runs the Kubernetes underneath. You get most of the power of Kubernetes without owning a cluster.

**Azure Container Apps (ACA)** runs containers without asking you to run Kubernetes. You give it images. It gives you HTTPS ingress, scaling from zero to many replicas on almost any signal, immutable revisions with traffic splitting, service discovery by app name, jobs, optional Dapr, and GPUs. Underneath, Microsoft runs Kubernetes, **KEDA** for event-driven scaling, **Envoy** for ingress and **Dapr** for distributed-application building blocks. You never see the cluster, upgrade it or patch its nodes.

**The everyday analogy:** a **serviced apartment**. You get more room and freedom than a hotel: your own kitchen (any language, any image, sidecars), your own front door (internal or external ingress), and space for long stays (workers, jobs). The building, the lifts and the cleaners are still someone else's problem. Where the analogy breaks: a real apartment is still there when you come home. An app with a minimum of zero is folded away when idle and rebuilt when the next request knocks, which is the cold start.

The vocabulary, in one list:

- An **environment** is the boundary. It owns one VNet integration, one internal DNS zone, one log destination and one ingress layer. Apps in the same environment call each other at `http://<app-name>`.
- A **container app** is a long-running service or worker. It has **replicas** (running copies) and **revisions**.
- A **revision** is an immutable snapshot of the app's template: image, environment variables, scale rules, resources. Changing any of these creates a new revision. Changing **application-scope** settings (secrets, ingress, registries, Dapr settings) doesn't.
- A **job** runs a container to completion: manually, on a schedule, or on an event such as a queue message.
- A **workload profile** is the kind of capacity an app runs on. An environment on the **workload profiles** model can mix them:
  - the **Consumption** profile, serverless, billed per vCPU-second and GiB-second while replicas run, with scale to zero;
  - **Dedicated** profiles, reserved VM-based capacity of a family and size you choose, billed per instance whether you fill it or not;
  - **GPU profiles**: **serverless GPUs** on **Consumption GPU profiles** (NVIDIA **A100** and **T4**, scale to zero, per-second billing, **GA since March 2025**), and Dedicated GPU profiles, which **must be added when the environment is created**.

The problem ACA solves is the gap between App Service and AKS. Teams building microservices and workers want Kubernetes-like power (any container, sidecars, event-driven scaling, canary releases) without Kubernetes-like work (cluster upgrades, node pools, ingress controllers, CVE patching).

**Three mechanisms you need to understand by name:**

1. **KEDA scale to zero.** Each app has **scale rules**: HTTP concurrency, TCP connections, CPU, memory, or one of KEDA's event scalers such as Service Bus queue length, Event Hubs lag, Kafka consumer lag or a cron schedule. You set **minimum** and **maximum replicas**. With a minimum of zero, the app costs nothing while idle. When an event arrives, KEDA scales the app from zero to one, and the first request waits for that **cold start**. Scaling on "how much work is waiting" beats scaling on CPU, which only moves after the work has already piled up.
2. **Dapr.** An optional sidecar that gives your code a local HTTP or gRPC API for pub/sub, state, service invocation, secrets, bindings, actors and workflows. Your code says "publish this" and a **component** on the environment decides whether that means Service Bus or Kafka. Use it when it removes real code or real coupling, not because it's on the menu.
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

*The old revision keeps running until you move its weight to zero, so rollback is a traffic change, not a redeploy.*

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

**ACA vs its siblings.** Against **AKS**, ACA wins on operational effort and loses on control; the Kubernetes track scores the two across twelve dimensions. Against **Functions**, ACA wins when the unit of deployment is a whole service, and Functions wins on triggers and bindings. You can also host Functions *inside* an ACA environment to get both. Against **App Service**, ACA wins on scale to zero, event-driven scaling and multi-service patterns.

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
| **Scaling** | Min 0, small max | **Minimum 2** on hot-path APIs so there's no cold start and no single replica; minimum 0 for workers and webhooks; a **maximum** downstream systems can survive; scale rules on leading signals |
| **Release** | Single-revision mode | **Multiple-revision mode** with labels and weighted canaries for customer-facing apps |
| **Observability** | Log Analytics | Container logs to Log Analytics with a sensible plan; OpenTelemetry in the app; the environment's managed OpenTelemetry agent where it fits |
| **Cost traps** | None | **Dedicated profile minimums** billed whether full or empty; **GPU apps with a minimum above zero**, which bill a GPU around the clock; chatty logs; oversized replicas |

**A worked example: a canary that saved a Saturday, illustrative.** The basket API's version 42 changes how discount codes are validated. It goes out in multiple-revision mode at 10%.

| Minutes after release | Requests to v41 | Requests to v42 | Error rate v41 | Error rate v42 |
|---|---|---|---|---|
| 0 to 15 | 1,800 a minute | 200 a minute | 0.2% | 0.3% |
| 15 to 30 | 1,800 a minute | 200 a minute | 0.2% | 2.1%, rising |
| 31 | 2,000 a minute | 0 | 0.2% | — |

At minute 31, the release pipeline sees v42's error rate breach the budget and sets its weight to zero. About 60 shoppers saw an error; with a straight replacement, all 2,000 a minute would have. The bug turned out to be a currency format for EU shoppers that tests hadn't covered.

> **Boundary check:** Container Apps hides the cluster, so anything that needs the cluster is out: DaemonSets, privileged containers, CRDs and node tuning. Several environment-level choices, such as your own VNet and zone redundancy, are also fixed at creation; get them right on day one, because changing them means a new environment.

**Edge cases and exceptions:**

- **Two revisions, one database.** In a canary, v41 and v42 run at the same time against the same database. A schema change must work for both: add columns first, ship code, remove old columns later (expand and contract).
- **The maximum is reached.** When a worker hits its maximum replicas, the backlog grows silently. Alert on the age of the oldest message, not just on errors.
- **Spiky arrivals and polling.** KEDA polls the queue on an interval, so a burst waits for the next poll before scale-out begins. For tight latency targets, keep a minimum replica rather than shortening the poll to the point of hammering the broker.

#### Reference architecture

HorizonCloud's container platform from month 4: the Shop catalogue and basket APIs, the order worker scaled on Service Bus, the nightly report job that replaced the cron VM, and the Insights assistant's inference app on a serverless GPU.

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

*One environment, four kinds of capacity: Dedicated for the steady catalogue, Consumption for the spiky basket, stock service and worker, a scheduled job for the report, and a serverless GPU for inference.*

**A worked example: retiring the cron VM.** The nightly report needed a whole VM for one cron entry. As a Container Apps **scheduled job**, it has a cron expression of `0 2 * * *` (02:00 UTC), one replica, a replica timeout of 30 minutes and one retry on failure. It runs for about 15 minutes, on the Consumption profile, and bills only while it runs. The VM it replaced billed 24 hours a day and needed patching, backup and an SSH port; the job needs none of those. When the report failed one night because a source table was locked, the retry succeeded 20 minutes later and nobody was paged.

**Why a minimum of 2 on hot paths:** with one replica, any restart, image update or node move is a moment with nothing serving, and a zone loss takes the only copy. Two replicas in different zones turn both into non-events, for the price of one more small replica.

**Naming rule for Container Apps.** A Container App takes its **service name** (`catalogue-api`, `basket-api`, `stock-api`, `order-worker`) and nothing more. Container App names are limited to 32 characters, and the environment (`cae-horizon-prod-uks`) and the resource group (`rg-horizon-platform-prod-uks`) already say "prod" and "UK South". The long `ca-horizon-<service>-prod-uks` pattern would break the limit for `ca-horizon-catalogue-api-prod-uks` (33 characters). Every later chapter uses these short names.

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

*The polling interval and cool-down period are the two settings that decide how quickly the worker reacts and how long it lingers. Check the current defaults.*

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

> **War story:** in month 5, Manasi moved the Insights assistant's inference model from the idle GPU VM to a serverless T4 GPU on Container Apps. The first week, she set the minimum replicas to 1 so the demo would never wait for a cold start. Jeevan's weekly cost report showed a GPU bill that looked a lot like the old VM's: a minimum of one GPU replica is a GPU billed around the clock. The fix used KEDA rather than a person remembering to turn things off. The app got a **minimum of zero**, an HTTP scale rule, and a **cron scale rule** that holds one warm replica from 08:00 to 19:00 UK time on weekdays, when analysts actually use the assistant. Out of hours, the first question pays a cold start, which the team agreed was fine. The bill dropped to a fraction of the VM's.

> **Watch out!** Model weights make GPU cold starts long. A multi-gigabyte model baked into the image means a multi-gigabyte pull on every scale from zero. Keep images lean, and test where to load weights from (a mounted file share or a storage download at start-up) against your latency budget; check the serverless GPU docs for current guidance and regional availability, and request GPU quota before you need it.

> **Mini-challenge:** you rotate the payment partner's API key in Key Vault. The basket API's secret is a Key Vault reference. An hour later, the API still sends the old key. What happened, and what do you do?

<details><summary>Answer</summary>

Secrets are an **application-scope** setting in Container Apps, so changing them doesn't create a new revision, and running replicas keep the value they started with. The platform refreshes the secret value from Key Vault, but the existing replicas don't reload it. Restart the active revision (or deploy a new revision) so replicas start with the new value. Make "restart after rotation" part of the rotation runbook, or have the app read the secret from Key Vault directly with its managed identity and cache it briefly.

</details>

**Interview check.** *Can you add a Dedicated GPU profile to an existing Container Apps environment?* Not according to the current docs: Dedicated GPU profiles must be added when the environment is created, whereas serverless GPUs use Consumption GPU profiles.

> 🔗 **Deep dive:** the basics of ACA with SwiftBite's domain services are in [3. Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment). What an environment is made of, workload profiles and the request journey from zero are in the Kubernetes track at [What an ACA environment is made of](#k8s-aks-vs-aca/h-what-an-aca-environment-is-made-of) and [Workload profiles and plans](#k8s-aks-vs-aca/h-workload-profiles-and-plans). KEDA and Dapr on ACA, with sizing arithmetic, are in the Messaging track at [8. KEDA on Azure Container Apps](#messaging-dapr-keda/h-8-keda-on-azure-container-apps) and [6. Dapr on Azure Container Apps](#messaging-dapr-keda/h-6-dapr-on-azure-container-apps).

### Azure Kubernetes Service

#### What it is and the problem it solves

**In plain English:** AKS gives you a real Kubernetes cluster where Microsoft looks after the control plane and you look after everything that runs on it, including the nodes and the upgrade calendar.

**AKS** is managed Kubernetes. Azure runs the control plane: the API server, the scheduler and etcd. You run the worker nodes, as scale sets in **node pools**, and everything you deploy on them. In return you get the full Kubernetes API and its ecosystem: Helm, operators, custom resources, service meshes, GitOps and any scheduling trick Kubernetes supports.

**The everyday analogy:** if Container Apps is a serviced apartment, AKS is **owning the apartment block** with a building manager who looks after the foundations. You choose the floors, the locks and the lifts. You also fix them. Where the analogy breaks: a building can stand unrenovated for decades. A Kubernetes version reaches end of support on a fixed calendar, so an unmaintained cluster doesn't just age, it stops being supportable.

The current state of the platform, from the facts this track is built on:

- **Versions.** Kubernetes **1.37** reached GA on AKS in October 2026. The portal and CLI default to the version before the latest (N-1). Every supported version is **LTS-eligible**, which needs the **Premium tier** and an explicit opt-in.
- **Tiers.** **Free** has no SLA and suits about ten nodes or fewer. **Standard** adds the uptime SLA. **Premium** is Standard plus LTS.
- **AKS Automatic** went **GA on 16 September 2025**. It runs on the Standard tier and defaults to **Azure Linux**, **Azure CNI Overlay powered by Cilium** and **Node Auto Provisioning**. From 1.36, new Automatic clusters default to **Gateway API** through app routing.
- **Node Auto Provisioning** (Karpenter-based) is **GA since 17 July 2025**. It doesn't support Windows node pools or IPv6.
- **Ingress.** Upstream ingress-nginx maintenance ended in March 2026, and the app routing add-on's managed NGINX got patches only **until 30 November 2026**. The successor is app routing **Gateway API on Istio** with managed Gateway API CRDs, both GA.
- **Networking retirements.** **kubenet retires on 31 March 2028**; migrate to Azure CNI Overlay.
- **Node OS.** **Azure Linux 3.0** is the default from AKS 1.32. Azure Linux 2.0 images were **removed on 31 March 2026**, so pools still on 2.0 can't scale.

#### When to use it and when not

**Reach for AKS when** you need something only the Kubernetes API gives you (operators, CRDs, DaemonSets, privileged agents, a mesh you control, Windows containers, fine-grained GPU scheduling), **and** you have a platform team to own upgrades, node images, add-ons and incident response. Both conditions, not one.

**Don't use it when** the honest reason is "everyone uses Kubernetes" or "we might need it later". Container Apps covers most microservice estates with a fraction of the operational load, and a workload can graduate to AKS later if it truly needs to. If you need AKS but lack the platform team, start with **AKS Automatic**, which removes many day-2 decisions.

HorizonCloud's position, written into Rasika's standard: **no AKS in year one**. The one candidate was Horizon Learn's live-streaming relay, which needed a vendor operator. The vendor also shipped a managed offering, and the team bought that instead.

**A worked example: the two-yeses test on two candidates.**

| Candidate | A Kubernetes-only requirement? | A team to own upgrades, nodes and add-ons? | Result |
|---|---|---|---|
| Live-streaming relay | Yes: a vendor operator with CRDs | No: Rasika's team is three people | No AKS; the vendor's managed offering |
| Shop catalogue API | No: plain HTTP with scale rules | Not needed | Container Apps |

Neither candidate got two yeses. The test isn't anti-Kubernetes: the day HorizonCloud has thirty services, a platform team and a genuine operator dependency, the same table says AKS.

> **Boundary check:** AKS gives you the Kubernetes API, not a platform. Golden paths, upgrade runbooks, policy, observability and on-call are still yours to build. AKS Automatic removes many decisions, but you still own the cluster, its version calendar and its incidents.

**Edge cases and exceptions:**

- **Windows on Automatic.** Automatic relies on Node Auto Provisioning, which doesn't support Windows node pools. Windows containers mean Standard mode with Windows pools.
- **LTS needs Premium.** Long-term support needs the Premium tier and an explicit opt-in, so it isn't available on Automatic, which runs on Standard.
- **Workloads on the system pool.** Application pods scheduled onto the system pool can starve CoreDNS and other system components. Keep user workloads on user pools.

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
| **Cost traps** | Idle node pools, oversized system pools, unbounded autoscaler maximums, log ingestion from every container |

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

*Every box inside the cluster is something your team upgrades, sizes and troubleshoots. That's the cost the decision matrix weighs.*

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

> **War story:** at Rasika's previous employer, a team ran a small AKS cluster on Azure Linux 2.0 node pools and missed the end-of-support notices. Nothing broke on the day support ended. Then, on a busy Monday in April 2026, the cluster autoscaler tried to add nodes, and every scale-out failed: the 2.0 node images had been **removed on 31 March 2026**. The pods stayed pending for hours while the team upgraded the pools to Azure Linux 3.0 under pressure. The lesson Rasika took for HorizonCloud: a cluster has a calendar, and someone must own it.

**Interview check.** *Your AKS cluster still uses the app routing add-on's managed NGINX. What's your plan?* Its patches ended on 30 November 2026, so migrate to Gateway API through app routing on Istio or to Application Gateway for Containers, route by route, behind the same front door.

> **Mini-challenge:** in year two, HorizonCloud runs AKS Automatic for a new data team. A vendor then ships an agent that only runs as a Windows container. What are the options, and which would you pick?

<details><summary>Answer</summary>

Automatic can't add Windows node pools, because Node Auto Provisioning doesn't support them. Options: a second, Standard-mode cluster with a Windows pool (another cluster to own); App Service for Windows containers, if the agent is a simple service; or pushing the vendor for a Linux build or a managed offering. Pick the option with the least new operating burden, usually App Service or the vendor's offering, and save a second cluster for when several Windows workloads justify it.

</details>

> 🔗 **Deep dive:** everything about AKS lives in the Kubernetes track, starting at [The CloudCart story](#k8s-story). For the ACA versus AKS decision, read [The decision playbook](#k8s-aks-vs-aca/h-the-decision-playbook) and [Running both side by side](#k8s-aks-vs-aca/h-running-both-side-by-side). Gateway API is in [Ingress, Gateway API and TLS](#k8s-ingress-gateway), and Node Auto Provisioning in [Nodes: the cluster autoscaler versus Node Auto Provisioning](#k8s-autoscaling/h-nodes-the-cluster-autoscaler-versus-node-auto-provisioning).

### Azure Container Instances

#### What it is and the problem it solves

**In plain English:** ACI starts a container when you ask, runs it, and stops billing when it stops. There's no platform around it: no scaling, no releases, no stable address.

**Azure Container Instances (ACI)** runs a container, or a small group of containers, on demand. No cluster, no environment, no plan. You ask for a **container group** with a CPU and memory size, it starts, and you pay per second until it stops. Containers in one group share a lifecycle, a network namespace and volumes, like a Kubernetes pod.

**The everyday analogy:** a **pop-up stall**. You don't lease a shop. You set up a stall for an afternoon, sell what you came to sell, and pack it away. Where the analogy breaks: a stallholder comes back to the same pitch next week. A container group that restarts can come back with a different IP, as the war story below shows.

ACI is active, with no retirement announced. Two newer capabilities matter:

- **Standby pools** keep a number of container groups pre-created and ready, so a request gets a running container in a fraction of the usual start time. A June 2025 announcement made them GA, though some Learn pages still label them "preview"; check the current docs for status and limits in your region.
- **NGroups**, a feature for managing many identical container groups as a set, has a status the facts for this track couldn't confirm. Treat it as "check the current docs" before you design around it.

ACI also underpins other services. AKS **virtual nodes** have historically scheduled pods onto ACI for burst capacity; check the current docs for the supported version of that integration.

#### When to use it and when not

**Reach for ACI when:**

- You need **one container, once**, or occasionally: a data fix, a migration script, a test harness, a short-lived build agent.
- You need **isolated, per-request sandboxes** started by another system, such as running untrusted user code in its own container group. Standby pools make this fast.
- You need **burst capacity** that starts quickly and disappears.

**Don't use it when:**

- It's a **long-running service** with ingress, scaling and releases. ACI has no autoscale, no revisions and no traffic splitting. Use Container Apps.
- It's a **recurring job**. Container Apps jobs give you schedules, event triggers, retries and shared networking and logging with your other services.
- You need a **stable public endpoint** over time. A container group's public IP can change when it restarts.

**ACI vs ACA jobs**, the comparison people get wrong: ACA jobs are the better home for anything recurring or event-driven that belongs with your other services. ACI is the better home for one-off runs, per-request sandboxes and workloads that must not share an environment with anything else.

**A worked example: the Insights backfill.** A one-off job recalculates two years of merchant metrics. It runs as `aci-horizon-backfill-0412` (in Configure it below): 2 vCPU, 4 GB, restart policy `Never`. It runs for about 12 minutes, writes its output and exits; HorizonCloud pays for about 12 minutes of compute and nothing after. If someone had copied a template with restart policy `Always`, the container would exit, restart and run the backfill again, all night, rewriting the same metrics and billing every minute. Restart policy is the difference between a job and a loop.

> **Boundary check:** ACI has no autoscale, no revisions, no traffic splitting and no stable public endpoint. It runs containers; it doesn't host services. Anything that should keep running, scale or be released safely belongs on Container Apps.

**Edge cases and exceptions:**

- **Sandboxes that can phone home.** A per-request sandbox isolates memory and files, but untrusted code can still make outbound calls. Route sandbox egress through the firewall with a deny-by-default rule set.
- **Standby pools sized for a peak.** Pre-created groups are billed while they wait. Size the pool from real request rates, and shrink it out of hours.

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
| **Cost traps** | Groups that never stop (restart policy `Always` on a job), standby pools sized for a peak that never comes |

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

> **War story:** Mangesh's partner webhook receiver ran in ACI with a public IP and restart policy `Always`. One night the host it ran on was serviced, the container group restarted elsewhere, and it came back with a **different public IP**. The partner had allow-listed the old one, so webhooks failed silently until a customer complained two days later. Nobody had done anything wrong; ACI simply isn't built to be a stable public endpoint. The receiver moved to Container Apps behind Front Door, with egress through a NAT Gateway whose IP the partner could allow-list once.

**Interview check.** *Why might an egress design that works for VMs fail on an ACI subnet?* ACI uses a delegated subnet, and NAT Gateway StandardV2 isn't supported on delegated ACI subnets, so use a Standard NAT Gateway or route through a firewall.

> **Mini-challenge:** a teammate proposes running the stock API on ACI "because there's no environment to pay for and it's just one container". It takes steady HTTP traffic all day from the basket API. What do you say?

<details><summary>Answer</summary>

It's a service, not a job. ACI has no autoscale, no revisions for safe releases, no traffic splitting and no stable endpoint, so every deploy is an outage and every traffic spike is a queue. The stock API belongs in the existing Container Apps environment, where it already has internal ingress, a minimum of two replicas and canary releases. The "environment cost" is shared with every other app and is no reason to give those up.

</details>

> 🔗 **Deep dive:** ACI's place among the supporting services is in [The supporting cast](#services-compute/h-the-supporting-cast). Egress design is in [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access).


### Azure Container Registry

#### What it is and the problem it solves

**In plain English:** ACR is HorizonCloud's private store for container images: the only place production pulls from, reachable privately, scanned, and copied to every region that runs containers.

**Azure Container Registry (ACR)** is a private registry for container images and other OCI artifacts: Helm charts, SBOMs, signatures. Every container service in this chapter, from Container Apps and AKS to ACI and App Service, pulls from it.

**The everyday analogy:** a **bonded warehouse**. Goods (images) arrive, get inspected (scanned), get a label (tag) and a fingerprint (digest), and are released only to people with the right papers (an identity with `AcrPull`). You can open branches in other cities (geo-replicas) so collection is local. Where the analogy breaks: a warehouse label stays on its crate. An image tag can be moved to different bytes at any time; only the digest is a true fingerprint.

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
- **Artifact cache** rules let ACR pull through and cache images from upstream registries, so a Docker Hub rate limit doesn't stall your scale-out; check the current list of supported upstreams.
- **Vulnerability assessment** of registry images comes from **Defender for Containers**.
- **Signing** with the Notary Project (Notation) lets a cluster verify that an image came from your pipeline. Docker Content Trust in ACR is on a deprecation path; check the current docs before you build on it.
- **Repository-scoped permissions** (tokens and scope maps, and newer role-based repository permissions) let a team or a partner pull only some repositories. Check the current docs for the role names.

The problem ACR solves is **trust and locality for your software supply chain**: images you control, reachable privately, scanned, signed, and close to where they run.

#### When to use it and when not

**Reach for ACR when** you run containers on Azure at all. Use one **Premium** registry for production, geo-replicated to every region you run in, and a separate **Standard** registry for development and test. Promote images from non-production to production with `az acr import`, so the bytes you tested are the bytes you ship. Don't rebuild them.

**Don't** pull production images from a personal or public account, from a registry in another tenant without private networking, or straight from Docker Hub at scale-out time. If your organisation is standardised on another registry (GitHub Container Registry, for example), you can use it, but you give up private endpoints in your VNet, managed-identity pulls and geo-replication next to your workloads.

**ACR vs its siblings.** There isn't really a sibling. The decision is about **how many registries**: one per environment tier is the usual answer, with geo-replicas rather than separate registries per region.

**A worked example: patch Tuesday for the basket API.** Microsoft patches the .NET base image. The ACR task with a base-image trigger rebuilds `shop/basket-api` in the non-production registry within hours. The pipeline runs the tests, then imports the tested image into `crhorizonproduks` **by digest** and tags it `3.2.1`. Container Apps deploys it as a canary revision. The bytes in production are, provably, the bytes that passed the tests, and no developer touched the code.

Geo-replication earns its place on the bad day: if UK South has a regional problem, West Europe workloads keep pulling from their local replica, and a failover deployment there doesn't depend on the region that's down. Check the current docs for how pushes and replica health behave during a regional outage.

> **Boundary check:** scanning finds *known* vulnerabilities in what's already stored; it doesn't find your bugs, and a clean image today may not be clean next month. ACR also can't stop a running app from using an old image: rebuilding is half the job, redeploying is the other half.

**Edge cases and exceptions:**

- **Purge versus rollback.** An `acr purge` task that keeps only recent tags can delete the image your last good revision needs. Keep the last few releases and anything currently deployed, and test a rollback after setting up purge.
- **A rebuild nobody asked for.** A base-image trigger produces a new image with no code change. Treat it like any release: tests, canary, then promotion.
- **CMK as an afterthought.** Customer-managed keys can't be switched on after creation. If policy might require them, decide on day one.

> **Mini-challenge:** during an incident, you try to roll the basket API back to `3.1.4` and the revision fails with an image-pull error. The registry, network and identity are all fine. What's the most likely cause?

<details><summary>Answer</summary>

The image is gone. A purge task deleted the `3.1.4` tag and its untagged manifest because it was older than the retention window. Restore it from the non-production registry by digest with `az acr import`, if it's still there, and change the purge filter to keep released versions. A rollback plan that depends on an image you may have deleted isn't a plan.

</details>

#### Production configuration checklist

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
| **Cost traps** | None | Unbounded storage growth from every CI build; a geo-replica in a region you left; Premium on every dev registry |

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

> **War story:** for HorizonCloud's first six weeks, every image lived in a public Docker Hub repository under Mangesh's personal account, because that's where his tutorials pushed. It worked until the first launch-day scale-out, when thirty Container Apps replicas tried to pull their base images from Docker Hub at once and hit the anonymous pull rate limit. Half the replicas sat in image-pull back-off for twenty minutes. Sanika had a second worry: anyone could read HorizonCloud's images, and the only person who could delete them was on holiday. Mangesh had made a sensible choice with what he knew; the platform simply had no standard yet. The fix: a Premium ACR with private endpoints, an artifact cache rule for upstream base images, and a pipeline that pushes only to ACR.

> **Try this yourself:** disable public network access on a test registry with a private endpoint, then run `az acr check-health --name <registry> --vnet <vnet>` from a VM in the VNet. Then remove the data endpoint records from the private DNS zone and run it again. The login succeeds and the pull fails, which teaches you the difference between the registry endpoint and the data endpoint faster than any diagram.

**Interview check.** *After you disable public access on ACR, AKS can log in to the registry but image pulls time out. Why?* The registry endpoint resolves privately, but the regional **data endpoint** that serves image layers doesn't; add its records to the `privatelink.azurecr.io` zone, or enable dedicated data endpoints and allow them.

> 🔗 **Deep dive:** ACR with Bicep, ACR Tasks and attaching ACR to AKS are in the Kubernetes track at [Azure Container Registry for CloudCart](#k8s-containers/h-azure-container-registry-for-cloudcart) and [3. Build, scan and rebuild with ACR Tasks](#k8s-containers/h-3-build-scan-and-rebuild-with-acr-tasks). Chiseled base images are in [Chiseled and distroless images](#k8s-containers/h-chiseled-and-distroless-images). Private endpoint DNS is in [Private endpoints and the DNS trap](#az-private-endpoints-dns).

## Decision matrix for this chapter

### The Master Compute Decision Matrix

This is the table Kaustubh asked for, the one that settles arguments. Read it by column when you're evaluating one service, and by row when you're deciding on one dimension. Where a cell says "check", the limit has changed often enough that you should look at the current docs.

**In plain English:** the matrix puts every compute service side by side on the questions that decide a choice, so an argument becomes a lookup.

**The everyday analogy:** the comparison table in a consumer magazine's car review. Nobody reads every cell; you find the row you care about (boot space, running cost) and read across. Where the analogy breaks: a car table compares cars of one class, but these five services aren't rivals for every job; most rows show two or three serious contenders at most.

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
| **Avoid it when** | It's a web app, an API or a cron job | Idle-heavy or queue-driven workloads; many small services | Long CPU-heavy units; full web apps | You need CRDs, DaemonSets, Windows or node tuning | The only reason is fashion or "we might need it" |
| **HorizonCloud uses it for** | Spot transcoding farm; vendor pricing engine with one PPG per zone | Horizon Shop storefront | Order notifications; course publishing workflow | Catalogue, basket, order worker, nightly report job, AI assistant inference | Nothing in year one |

Two supporting services complete the picture. **Container Instances** is for one-off containers, per-request sandboxes and burst runs; it isn't a home for services. **Container Registry** sits under every container column: one Premium registry for production, geo-replicated, private, with managed-identity pulls.

> **Interview tip:** when a panel asks "which compute service would you choose?", answer with the **dimension that decides**, not the service. "This is idle 20 hours a day and triggered by a queue, so idle cost and the scaling signal decide it: Container Apps or Functions, not App Service." Then name what would change your mind.

**A worked example: reading by row, then by column.** The order worker's deciding dimension is idle cost: it's idle most of the night. Read the **Idle cost** row: VMs and AKS lose at once, App Service bills an instance, and Functions and Container Apps are near zero. Then read the **Container Apps** column for the rest: KEDA on queue depth, Linux containers, private environment. That's two minutes from argument to decision.

> **Boundary check:** the matrix compares defaults, not your bill or your team. A cell like "Ops effort: High" assumes an average team; a strong Kubernetes team finds AKS less work than the table suggests, and a team new to containers finds Container Apps more.

**Edge cases and exceptions:**

- **A dimension the matrix doesn't have.** Licensing (per-core products), data residency and vendor support contracts can decide a choice on their own. Add the row in your decision record rather than forcing a fit.
- **Cells that move.** Execution limits, GPU types and zone support change. Every "check" cell means "look it up on the day you decide".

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

*The tree deliberately asks about control first and convenience last, so the default answer is the most managed service that fits.*

**Edge case worth knowing:** walk the Insights notebook sandboxes through the tree and they land on Container Apps, yet the scenario lookup below says Container Instances. The tree knows nothing about per-request isolation; it asks about control, events and web traffic. When a requirement isn't one of its questions, the scenario lookup or a written exception wins.

### Scenario lookup

**The everyday analogy:** a phrasebook. You don't learn grammar to order coffee; you find the situation and read the line. When your situation isn't in the book, you go back to the grammar: the matrix and the tree above.

| Scenario | Pick | Runner-up | Why |
|---|---|---|---|
| A server-rendered storefront with steady daytime traffic | App Service, Premium v4 | Container Apps | Slots, maturity, the least to operate |
| A queue worker that's idle overnight | Container Apps, minimum 0 | Functions, Flex Consumption | Scales on queue depth, costs nothing idle |
| Image resizing when a blob is uploaded | Functions, Flex Consumption | Container Apps job | Blob trigger and bindings, bursty |
| A workflow that waits days for an approval | Durable Functions | Logic Apps | Orchestration state saved for free while waiting |
| Transcoding hours of video a day | Spot scale set | Container Apps jobs | Long CPU-heavy units, cheapest cores, interruptible |
| A vendor product sold only as a VM image | VMs in a scale set | None | The vendor decides |
| A tightly coupled three-node engine | VMs with one PPG per zone | None | Lowest inter-node latency without losing zone resilience |
| Inference for an assistant used in office hours | Container Apps serverless GPU | AKS GPU pool | Scale to zero, per-second GPU billing |
| A .NET Framework 4.8 web app | App Service on Windows | VMs | Runs unchanged, no Windows Server to patch |
| A .NET Framework function that needs VNet | Functions Premium on Windows | App Service WebJob | Flex Consumption is Linux-only |
| An operator-based product with CRDs | AKS | A vendor's managed offering | Needs the Kubernetes API |
| A nightly report | Container Apps scheduled job | Functions timer trigger | No VM idling for 23 hours |
| A one-off data migration container | Container Instances | Container Apps manual job | Run once, pay per second, gone |
| Untrusted per-request code execution | Container Instances with a standby pool | Container Apps dynamic sessions (check status) | Isolation per request, fast start |

> **Mini-challenge:** Horizon Learn wants to generate certificate PDFs when learners pass a course: about two seconds each, a few hundred a day, with a burst of thousands at the end of each month when corporate cohorts finish. Which row does it match, and what's the runner-up?

<details><summary>Answer</summary>

It's the image-resizing row in a different coat: short, event-triggered, bursty. **Functions on Flex Consumption**, triggered by a `CourseCompleted` message on Service Bus, with a maximum instance count sized for the PDF library's memory and the storage account it writes to. The runner-up is a **Container Apps job** triggered by the queue, if the PDF renderer needs a native dependency that's awkward in Functions. The month-end burst is exactly what the queue and the scale cap are for.

</details>

### Production checklist

The short version Rasika published as HorizonCloud's compute standard, one line per rule:

**In plain English:** a standard is the list of things every production workload does without anyone having to ask. Teams can still break a rule, but only in writing, with an owner and an end date.

- **Placement:** start at the most managed service that fits; write down the reason for every step down the ladder.
- **Network:** no public IPs on compute; private endpoints in, VNet integration or private environments out; a NAT Gateway or hub firewall for egress on every subnet, because new subnets are private by default.
- **Identity:** user-assigned managed identities everywhere; no registry passwords, connection strings or publishing credentials; Key Vault references for the secrets that must exist.
- **Zones:** spread across zones 1, 2 and 3 for every production workload; one PPG per zone where a PPG is needed.
- **Scaling:** scale on leading signals (queue depth, concurrency), cap every maximum at what downstream systems survive, and set minimums deliberately: 2 on hot paths, 0 on workers and GPUs outside working hours.
- **Releases:** slots on App Service, revisions with weights on Container Apps, rolling upgrades with health checks on scale sets.
- **Currency:** current generations by default (v7 VM sizes, Premium v4, Flex Consumption, Azure Linux 3.0); a ticket and a date for anything on a retirement path (Linux Consumption, F-series, kubenet, managed NGINX).
- **Images:** one Premium registry for production, geo-replicated and private; base images from an artifact cache; promotion by import, not rebuild.
- **Cost:** reservations or a savings plan for the steady floor, Spot for interruptible batch, scale to zero for idle, and a weekly look at always-on minimums.
- **Threat protection:** Defender for Servers, App Service and Containers on every production subscription.

> **Boundary check:** a standard written once ages like the services in it. Rasika's has a review every six months and a "currency" line precisely because v7 sizes, Premium v4 and Flex Consumption will one day be the old generation too.

**Edge cases and exceptions:**

- **The justified exception.** The vendor pricing engine needs a PPG, and the invoice-stamping function needs Windows. Each has a written exception with a reason and a review date, so the exception doesn't quietly become the new default.
- **Policy that enforces the standard.** "No public IPs on compute" is a sentence until Azure Policy denies it. Turn the lines that can be checked into policy, and keep the rest in design review.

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

- Compute is a ladder from **control** to **convenience**. Place each workload as high up as its real requirements allow, and name the requirement that pushes it down.
- **VMs and scale sets** are for OS control, vendor images and Spot batch farms. Use **Flexible orchestration**, **v7 sizes**, zones, and a **queue plus checkpoints** to make Spot safe. Use **one proximity placement group per zone**, never one for everything.
- **App Service** is the default for steady web apps. **Premium v4** is GA. Pair **VNet integration** (out) with a **private endpoint** (in), and put a **NAT Gateway** on the integration subnet before SNAT exhaustion finds you.
- **Functions**: **Flex Consumption** is the default and is **Linux-only**. **Linux Consumption** gets no new features and **retires after 30 September 2028**; Windows Consumption is unaffected. Cap scale-out at what your database survives.
- **Container Apps** is the default for microservices and workers: **KEDA scale to zero**, **revisions with traffic weights**, optional **Dapr**, jobs, and **serverless GPUs** that bill per second and scale to zero.
- **AKS** needs two yeses: a real Kubernetes-only requirement and a team to run it. Start with **AKS Automatic**, move off ingress-nginx to **Gateway API**, and keep node images current.
- **Container Instances** is for one-off and per-request containers; **standby pools** cut start time. **Container Registry Premium**, private and geo-replicated, sits under all of it.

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
