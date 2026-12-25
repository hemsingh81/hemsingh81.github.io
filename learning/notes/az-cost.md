---
title: Chapter 8 · Cloud economics and cost optimisation architecture
track: Azure Infrastructure
date: 2026-12-02
summary: When Seema's month-7 invoice landed £180K over forecast, you traced it through cross-region transfer, internet egress, NAT and firewall processing, log ingestion, orphaned resources and oversized SKUs, then designed cost into the platform with commitments, Hybrid Benefit, Spot, scale-to-zero, budgets wired to action groups, tag policy and Resource Graph hygiene queries.
---

The email has one word in its subject line, and three question marks. Inside is a number that nobody in the building can explain. After this chapter, you can take such a cloud bill apart and name the design choice behind each line. You can also set up the warnings that come before the invoice.

## Learning objectives

After reading this page, you'll be able to:

- Find which design choices create data transfer and processing charges
- Compare reservations, savings plans and Hybrid Benefit
- Use budgets and anomaly alerts for early warning
- Make every cost have an owner with tags

## In short

Most cloud bills are not high because compute (servers) is expensive. They are high because **design decisions have meters (charges) that nobody read**. Some examples:

- Reading data from another region.
- A NAT Gateway (shared exit to the internet) in front of image downloads that happen very often.
- A firewall that all traffic between spoke networks must go through and back.
- Every diagnostic category switched on "just in case".

Each of these is a design choice. Each one charges by the gigabyte, every month, for ever.

This chapter is *how* to design Azure for cost. The *why* is in the Enterprise Architecture track's [FinOps chapter](#ea-finops). (FinOps is managing cloud money as a team.) It covers the way of working, the roles, cost per business unit and the monthly review.

Read that for the way of working. Read this for the meters, the ways to save and the code.

The simple rules:

- **Moving data is a design choice.** Data coming in is generally free. Traffic **between availability zones has been free since May 2024**. Traffic **between regions** and **out to the internet** (egress) is charged. The boxes on the path also charge for *processing*: NAT Gateway, Azure Firewall and Private Link (check the current price pages). Parts that talk a lot should be in the same region.
- **Commit to the minimum you always use, and keep the rest flexible.** A Reservation (a one or three year promise) gives the biggest discount for a stable SKU in one region. A savings plan (a promise to spend an amount per hour) covers the flexible minimum across services and regions. Reservations apply first. Neither covers licence cost. Azure Hybrid Benefit (using licences you already own) covers that. It works together with both.
- **The cheapest resource is one that is not running.** Use automatic shutdown, scale-to-zero, serverless tiers and Spot (cheap spare capacity) for work that can be interrupted. Delete unused resources on a schedule.
- **Make cost visible before you make it smaller.** Use a tag rule enforced by Azure Policy and budgets connected to action groups. Add alerts for unusual spend and Resource Graph queries that run every week.

## Words you need

| Word | Simple meaning |
|---|---|
| Meter | A count that Azure charges for, such as hours or gigabytes |
| Egress / ingress | Data going out / coming in |
| Region / availability zone | A group of data centres in one area / one separate site inside it |
| Processing charge | A fee for each gigabyte that passes through a network box |
| Commitment | A promise to use or spend, in return for a discount |
| Reservation / savings plan | A promise for one type and region / a promise to spend per hour |
| Spot VM | Cheap spare capacity that Azure can take back |
| Deallocate | Stop a VM and release the hardware, so compute is not charged |
| Orphan | A resource you pay for that nothing uses |
| Budget / anomaly alert | A warning at your limit / a warning about unusual spend |
| Tag | A label on a resource, such as the owner |
| Remediation | A task that fixes existing resources to match a policy |
| Showback | Showing each team what it cost |
| ADR | Architecture decision record: a short note of a design choice |

## The outage or audit blocker

No server was down that Thursday, and no customer called. Only a number was wrong.

### Month 7, Thursday 08:15: the email from finance

It is 08:15, and you are halfway through your first coffee when Outlook pings. The subject line is only "Azure", followed by three question marks. The monthly accounts close on Monday, and the report for the board goes out on Wednesday.

Seema, AetherCorp's finance controller, does not send long emails. In week 1, she asked you about a strange "bandwidth" line, and nobody could split that bill. Now you can. This email is three lines and a screenshot:

> "Azure invoice for last month is **£180K above forecast**. Forecast was built from the month before. Nobody told me about a project. Who owns this, and will it happen again?"

The screenshot shows the *cost by service* view in Cost Management. Two bars have grown: **Bandwidth** and **Virtual Network**. A third, **Log Analytics**, is slowly growing behind them.

All amounts in this story are **illustrative**, chosen to show the shape of the bill clearly. They are not Azure prices.

### Thursday 09:30: the blame meeting

Sandeep calls the platform team together. The first ten minutes go the way these meetings always go:

- **Manoj** thinks it is the zone redundancy added after the Month 6 outage. "Every App Service plan and SQL database now talks across zones. That is traffic we never had."
- **Ritu** thinks it is the new NAT Gateway in the AKS spoke. It was added when new VNets lost default outbound access.
- **Kiran** admits that debug logging was turned on during the Month 6 incident "and possibly not turned off".
- **Sanjay** fears someone will blame the private endpoints from [Chapter 4](#az-private-endpoints-dns). He will strongly oppose removing any of them.

You remove the first suspect with one sentence: **since May 2024, Azure does not charge for data moved between availability zones**, over private or public IPs. Zone redundancy made AetherCorp *more* resilient and added almost no transfer cost. The money is going somewhere else.

You ask for a week, read access to Cost Management at the billing scope, and a cost export to a storage account.

### Week 1: the £180K dissected

By Wednesday you have this table on the wall. It shows the amount above forecast, not the whole bill. Every figure is illustrative.

| Driver | Overrun (illustrative) | What actually happened |
|---|---|---|
| **Inter-region data transfer** | £71K | The data team's new analytics cluster was deployed to **West Europe**, because that was the default region of their subscription. Every night it pulled full copies from Azure SQL and blob storage in **UK South**. Also, during the Month 6 DR work, a temporary staging storage account was set to GZRS. It is rewritten every night, so every rewrite was also copied to the other region. |
| **Internet egress** | £39K | Customers downloaded large CAD drawings and shipment PDFs straight from blob storage, with no cache at the edge. A log exporter also sent detailed application logs over the internet to another company's monitoring tool. |
| **NAT Gateway data processing** | £16K | AKS nodes downloaded public container images at every scale-out. The log exporter's traffic went the same way. Every gigabyte paid NAT processing. The exporter's outgoing gigabytes also paid internet egress, so they were charged *twice*. |
| **Azure Firewall and Private Link processing** | £9K | A backup job copied data between spokes through the hub firewall. It paid firewall processing plus peering (network link) charges in both directions. The analytics extract went through private endpoints with a charge per GB. |
| **Log Analytics ingestion** | £24K | Debug logging stayed on after Month 6. Every log category was on for Azure Firewall and Application Gateway. Full container output logs went to the Analytics tier (the most expensive one). |
| **Orphaned resources** (left behind, unused) | £9K | About 140 disks not attached to any VM (many of them Premium SSD) after VMs were deleted. Standard public IPs left from the move off Basic SKU. Months of migration snapshots, and two empty App Service plans. |
| **Oversized SKUs and idle dev** | £12K | Development and test VMs ran 24/7 on production-sized SKUs, using less than 10% CPU, on Premium disks. |
| **Total** | **£180K** | |

```mermaid
pie title Month 7 overrun, illustrative, £K
    "Inter-region transfer" : 71
    "Internet egress" : 39
    "Log Analytics ingestion" : 24
    "NAT Gateway processing" : 16
    "Oversized and idle dev" : 12
    "Firewall and Private Link processing" : 9
    "Orphaned disks, IPs, snapshots" : 9
```

**£135K of the £180K is networking.** In most companies, architects do not own this line on the bill, but their designs cause it.

On Friday you show it to Seema and Sandeep, and frame it with one sentence:

> "This is not a spending problem. It is seven design decisions, and each one has a meter. We will fix the decisions. Then we will make the next one visible before it goes live."

```mermaid
timeline
    title Month 7, from invoice to guardrails
    Week 1 : Invoice lands £180K over forecast
           : Inter-AZ cleared as a suspect
           : Cost export and dissection
    Week 2 : Analytics moved to UK South
           : Scratch account set back to LRS
           : Edge caching for downloads
    Week 3 : Debug logs off, DCR filters on
           : Orphan clean-up with Resource Graph
           : Development VM autoshutdown by policy
    Week 4 : Budgets and anomaly alerts per subscription
           : Tag policy at the management group
           : Savings plan sized on the new floor
```

## How Azure does it under the hood

Every line of that table began as a small number on a meter. So start there.

> [!WARNING]
> A budget only warns you. It doesn't stop spending. Connect it to actions if you want something to happen.

### How a meter becomes a bill

**In plain English:** every resource counts one or more meters, such as hours running, gigabytes stored or gigabytes moved. Azure puts a price on those counts, takes off your discounts and shows you the total a few hours later. The bill is just the sum of the meters that you chose when you designed the system.

**The everyday analogy:** a smart meter on every home appliance, with an app that is a few hours late. Each meter counts, and a price list turns the counts into pounds. But at home you can hear the washing machine. In Azure, a meter such as NAT processing counts traffic that nobody is looking at.

Every Azure resource creates **usage records** for one or more **meters**: VM hours, disk-months, GB processed, GB transferred, GB ingested (received into logs). Azure's billing system then does this:

1. It prices those records with your agreement's price list.
2. It applies discounts from **Reservations**, then **savings plans**, then credits.
3. It shows the result in **Cost Management** at a scope: billing account, management group, subscription or resource group.

Four details of how it works shape your cost controls:

- **There is a delay.** Usage data reaches Cost Management hours after the use, and some services take longer. Budgets and anomaly (unusual spend) alerts only *detect* problems from slightly old data. They do not switch things off. For example, a job that starts at 22:00 can run half the night before its first cost row appears. Check the current documentation for the usual delay.
- **Budgets do not stop spending.** A budget compares cost with limits and tells people or **action groups** (lists of actions to run). If you want something to *stop*, the action group must start automation that you write: shut down dev VMs, scale down or turn off a pipeline. Even that happens after the money is spent.
- **Actual vs amortised cost.** *Actual* cost shows a reservation as one big purchase on the day you buy it. *Amortised* cost spreads it over the whole term and gives it to the resources that used it. For example, a one-year promise of 12,000 units is 12,000 in March, or 1,000 in each of 12 months. When you show teams their costs (showback), use **amortised** cost. If not, the team that was running on purchase day "pays" for everyone.
- **Tags reach cost data only when they are on the resource** (or are inherited through Cost Management's tag inheritance setting). Tags on a resource group do not automatically appear on the resources inside it. For example, `rg-dev-shiptrack` may say who pays, while the disk inside it says nothing. You must copy them down, by policy or with that setting. Check the current behaviour for your agreement type.

#### Worked example: one dev VM, one day

Follow `vm-dev-01`, a ShipTrack development VM with a production-sized SKU and a Premium SSD:

| Meter | What ticks | Before the fix | After autoshutdown at 19:00 |
|---|---|---|---|
| Compute hours | Each hour the VM is allocated | 24 | 11 (08:00 to 19:00) |
| Managed disk | The provisioned size and tier, every hour, attached or not | Premium, all day | Standard, all day: the disk never stops billing |
| Data transfer | Outbound bytes | Small | Small |

The dev subscription is not covered by any reservation. So every compute hour is charged at pay-as-you-go (the normal list price). The cost rows reach Cost Management some hours later. They carry `environment = nonprod` only if the tag is on the VM itself, not just on its resource group.

"I switch it off at seven," Amit says. "Why does the disk still cost money?"

"The disk doesn't sleep," Manoj says. "You pay for its size, even when nobody reads it. The shutdown saves 13 hours of compute a day. For the disk, you need a cheaper tier."

> **Boundary check:** Cost Management tells you what happened, a few hours late. It cannot stop spending. It cannot see meters outside the billing scope you are reading. It puts no price on anything until the usage arrives. Treat it as an account book, not a speed display.

**Edge cases and exceptions:**

- **The prices you see may not be the prices you pay.** Portal estimates often show public list prices. Your agreement's price list and your reservation or savings plan discounts change the result. For decisions, use amortised cost from your own scope.

```mermaid
sequenceDiagram
    participant R as Azure resources
    participant M as Metering pipeline
    participant CM as Cost Management
    participant B as Budget
    participant AG as Action group
    participant AU as Automation runbook
    participant FO as Seema and the FinOps channel
    R->>M: Usage records per meter, hourly
    M->>M: Rate against price sheet, apply reservations then savings plan
    M->>CM: Cost rows with tags, after a delay
    CM->>B: Evaluate actual and forecast against thresholds
    B->>AG: Threshold crossed, 80 percent actual
    AG->>FO: Email and Teams webhook
    B->>AG: Threshold crossed, 100 percent forecast
    AG->>AU: Trigger runbook
    AU->>R: Deallocate tagged dev VMs, scale down sandboxes
```

### The data-transfer map: which arrows have meters

**In plain English:** moving data inside one region, including between its zones, is generally free. Moving it between regions or out to the internet costs money. So does sending it through certain boxes on the way. The map shows which arrows on your diagram have a price.

**The everyday analogy:** a city with free streets, paid bridges out of town, and toll gates on some roads. Each gate charges each car, on top of any bridge toll. Driving inside town costs nothing. Crossing the river twice a day adds up. But a driver sees the toll gate. A packet going through a NAT Gateway or a private endpoint pays without anyone noticing.

This is the most valuable diagram in the chapter. Learn which arrows cost money, because every one of them is a design decision.

| Path | Billed? | Notes |
|---|---|---|
| Internet → Azure (ingress) | Generally free | |
| Within a zone, or between zones in the same region | **Free** (inter-AZ since May 2024, private and public IPs) | Make zone redundancy the default without a network-cost argument ([Chapter 7](#az-bcdr)). |
| VNet peering, same region | Has had a per-GB charge on **both** the sending and receiving side | Check the current VNet price page. In hub-and-spoke (one central network linked to many), spoke-to-spoke traffic crosses two peerings. |
| Global VNet peering, across regions | Charged per GB, at a higher rate than inside a region | Plus possible inter-region transfer charges. Check the price page. |
| Between regions (any service) | **Billed** | Two regions on one continent are cheaper than two on different continents. Check the current price zones on the data transfer price page. |
| Azure → internet (egress) | **Billed**, with cheaper rates at higher volume, and depending on the routing preference | You can choose Microsoft network routing or internet routing. Check the price page. |
| Through **NAT Gateway** | **Billed per GB processed**, plus an hourly resource charge | On top of any internet egress. |
| Through **Azure Firewall** | **Billed per GB processed**, plus a charge for each hour deployed | Traffic between spokes that goes to the hub and back pays this every time. |
| Through a **Private Endpoint** | Billed per endpoint-hour plus per GB processed, in and out (check the current Private Link prices) | A service endpoint has no processing charge, but gives weaker protection against data theft. |
| **Storage geo-replication** (GRS, GZRS) | The storage price page lists a data-transfer charge for geo-replication on geo-redundant accounts. Check it. | Data that changes a lot on GZRS pays to copy every rewrite. |
| ExpressRoute | Metered plans charge outgoing data per GB; unlimited plans charge a higher fixed port fee | Choose by the volume you measure ([Chapter 3](#az-hub-spoke)). |

Now the same arrows at AetherCorp. Look for the one that ends in the wrong region:

```mermaid
flowchart LR
    subgraph uks["UK South"]
        aks["AKS spoke<br/>Virtual Network"]
        nat["NAT Gateway<br/>per GB processed"]
        fw["Azure Firewall<br/>per GB processed"]
        pe["Private Endpoint<br/>per GB processed"]
        sql["Azure SQL Database"]
        st["Storage account<br/>GZRS scratch"]
    end
    subgraph weu["West Europe"]
        ana["Analytics cluster<br/>wrong region"]
    end
    net["Internet and SaaS"]
    ukw["UK West<br/>geo-secondary"]
    aks --> nat
    nat -->|"egress billed"| net
    aks -->|"spoke to spoke<br/>hairpin"| fw
    fw --> pe
    pe --> sql
    sql -->|"inter-region billed"| ana
    st -->|"geo-replication meter"| ukw
    st -->|"internet egress"| net
```

#### Worked example: the meters on one nightly extract

Follow the analytics extract (data copy) that caused the biggest line. Use an illustrative 1.5 TB a night, or about 45 TB a month:

| Hop | Meter? | Fixed by |
|---|---|---|
| Azure SQL in UK South, out through its private endpoint | Yes: Private Link processing per GB | Smaller extracts, so fewer GB |
| UK South to the cluster in West Europe | Yes: inter-region transfer | Moving the cluster to UK South |
| Staging rewrite into the GZRS scratch account | Yes: geo-replication on every rewrite | Setting the scratch account to LRS |
| Cluster to its own disks in the same zone | No | Nothing to fix |

Two decisions removed two meters. Then Rahul points at the first row. "That endpoint also charges for every gigabyte. Shall we take it out?"

Sanjay looks up from his laptop. "Take out gigabytes," he says. "Not the door."

So the private endpoint stayed. It still charges per GB, but on a much smaller extract.

> **Boundary check:** the map tells you which arrows are charged, not how much. Rates differ by region pair, routing preference and volume level, and they change. Write the volumes in the ADR (decision record). Look up the current rates on the price pages when you work out the cost.

**Edge cases and exceptions:**

- **Free zones, paid peering.** Transfer between zones is free, but VNet peering has its own charge per GB (check the current price). Hub-and-spoke traffic that crosses two peerings can pay twice, even inside one region.
- **Hidden reads across regions.** A replica, a backup or a log export set to another region creates a cross-region arrow that never appears on the application diagram. For example, somebody sends a backup copy to UK West on a Friday, and no drawing changes. Ask where every copy and export goes.

> 🔗 **Workload deep dive:** the System Design track works out egress step by step in [Worked estimate 2: video uploads, storage and egress](#sd-numbers/h-worked-estimate-2-video-uploads-storage-and-egress). It also shows how to write cost as formulas instead of fixed prices in [Cost drivers (formulas, never hard-coded prices)](#sd-case-video/h-cost-drivers-formulas-never-hard-coded-prices).

> **Mini-challenge:** Which of these flows are charged for transfer or processing?
>
> - (a) App Service in zone 1 calls Azure SQL in zone 2, same region, no private endpoint.
> - (b) SQL geo-replicates from UK South to UK West.
> - (c) A customer uploads a 50 MB file to blob storage.
> - (d) Spoke A talks to spoke B through the hub firewall.
>
> <details><summary>Answer</summary>
>
> - (a) No transfer charge: traffic between zones has been free since May 2024.
> - (b) Yes: transfer between regions (check how the service charges for its replication).
> - (c) No: incoming data is generally free.
> - (d) Yes, several times: firewall processing, plus the peering charge on each of the two peerings, in each direction where it applies. That is why (d) needs an ADR for large flows.
>
> </details>

### The processing meters architects forget

**In plain English:** some network boxes charge for every gigabyte that passes through them, and also an hourly fee just to exist. You often do need them. The cost depends on how many bytes you send through them. So design how much data moves, not only which boxes you use.

**NAT Gateway.** Default outbound access for VMs was retired on 2026-03-31 (new VNets use private subnets by default). So every workload that needs the internet needs a *clearly set* way out. This can be a NAT Gateway, load-balancer outbound rules, a public IP on the instance, or a firewall or NVA (network appliance).

NAT Gateway is the usual answer, and a good one. But it charges **per GB processed** on top of its hourly fee, and also on top of internet egress. Three things should not go through NAT:

- **Container image downloads from public registries.** Use Azure Container Registry with a private endpoint, or a pull-through cache (it keeps a local copy).
- **Telemetry (monitoring data) sent to another company's tools.** Filter first, and send less.
- **Traffic to Azure PaaS services on their public endpoints.** Use private endpoints or service endpoints, so the traffic never touches NAT.

**Azure Firewall.** In hub-and-spoke ([Chapter 3](#az-hub-spoke)), sending all spoke-to-spoke traffic through the firewall is a security decision that has a processing charge. It is often right, but it should be chosen on purpose. A large backup or replication flow between two trusted spokes might use a direct peering with NSGs, or a private endpoint in the target spoke.

Discuss this with Sanjay's security team. Do not go around them.

**Private Link.** Private endpoints are the right default for PaaS in a regulated landing zone, and Sanjay is right to defend them. But they charge per endpoint-hour and per GB processed (check the current Private Link prices).

At AetherCorp's volumes, the endpoints themselves cost almost nothing. The amount of *extract data* going through them did not. The fix was to move the analytics workload to the same region and stop the full nightly copy, not to remove the endpoints.

**Log Analytics.** You pay mainly for **GB ingested** (received) into the Analytics tier, plus keeping data longer than the included period. You can save in these ways:

- **Data collection rules (DCRs) with transformations**: remove columns and rows before they are ingested.
- **Turn on only the diagnostic categories that you really query.** Not "all logs".
- **Table plans.** Use cheaper plans for large logs that you rarely query. These have limits on query features and keeping time. Check the current names and abilities of the Basic and Auxiliary plans.
- **Commitment tiers** (a discount for a daily volume) once the volume is steady and high.
- **A daily cap** on non-production workspaces only. Never cap a security workspace.

#### Worked example: the AKS image pulls

Before the fix, each AKS scale-out downloaded public base images through the NAT Gateway. With illustrative numbers:

- 60 new nodes a day, each downloading 4 GB of images;
- 60 × 4 GB = 240 GB a day;
- that is about 7 TB a month of **NAT processing**.

"But these bytes come *in*," Manoj says. "I thought that was free."

"The transfer is free," Ritu says. "The gate isn't. NAT counts every gigabyte that passes, also the ones coming home."

The log exporter's outgoing bytes went the same way and also paid internet egress.

Ritu's fix: a Premium Azure Container Registry with a private endpoint and cached base images. Downloads left the NAT path. The new private endpoint processing cost a small part of the old charge.

> **Why Azure Container Registry, and not Docker Hub?** Sixty new nodes a day download the same base images, all through one NAT address. Docker Hub allows 100 downloads in six hours for one address without a login. A registry inside Azure can sit behind a private endpoint and needs no password. **I'd change when** the images are public and made for people outside the company. [Duel in detail](#why-docker/h-azure-container-registry-docker-hub-or-amazon-ecr)

> **Boundary check:** processing charges are the price of controls that you usually want: a fixed outgoing IP, inspection and private access. First reduce the *volume*. Removing a control to save money is a security decision. So take it to Sanjay's team as an ADR, not as a quiet change.

**Edge cases and exceptions:**

- **Cheaper log plans give up some things.** Basic and Auxiliary plans lower ingestion cost but limit queries and alerts. They may also charge for each query (check the current rules). Move a table only after you check that no alert depends on it.

```mermaid
mindmap
  root((Cost drivers))
    Network
      Inter-region transfer
      Internet egress
      NAT Gateway processing
      Firewall processing
      Private Link processing
      Peering charges
    Observability
      Log ingestion
      Retention
      Verbose diagnostics
    Waste
      Unattached disks
      Unused public IPs
      Old snapshots
      Empty App Service plans
    Sizing
      Oversized SKUs
      Premium disks in dev
      Always-on dev
    Commitments
      Uncovered steady compute
      Unused reservations
      Licences without Hybrid Benefit
```

### Orphans: how they're born

**In plain English:** an orphan is something you pay for that nothing uses. Examples are a disk left after its VM was deleted, an IP address that nothing points to, or a snapshot from a change that ended long ago. Azure does not clean them up, because it cannot know that you do not want them.

**The everyday analogy:** a gym membership that you forgot to cancel. Nothing went wrong on any one day. It just kept charging quietly, every month, because cancelling was nobody's job. But the gym sends you an email in the end. Azure never will.

Orphans do not happen because people are lazy. They happen because of how the platform behaves by default and how people behave by default.

- **Unattached managed disks.** Depending on how a VM was created, deleting it may leave its disks behind (check the `deleteOption` setting on the OS and data disks). A disk charges for its size and tier whether or not anything is attached.
- **Standard public IPs.** They charge while they exist, attached or not. The retirement of Basic SKU public IPs (2025-09-30) forced a move to Standard, and moves leave spare ones behind.
- **Snapshots.** People take them "before the change", and nobody has the job of deleting them.
- **Empty App Service plans.** A plan charges for its instances, even with no apps.
- **Idle gateways and load balancers.** VPN gateways, Application Gateways and load balancers with nothing behind them.
- **Old backups.** Protected items for VMs that no longer exist keep their recovery points until you stop protection and delete the data. Remember soft delete and immutability ([Chapter 7](#az-bcdr)).

```mermaid
stateDiagram-v2
    [*] --> Attached
    Attached: Disk attached to a running VM
    Attached --> Deallocated: VM stopped and deallocated
    Deallocated: Disk still billed, compute not billed
    Deallocated --> Attached: VM started
    Attached --> Unattached: VM deleted, disk left behind
    Deallocated --> Unattached: VM deleted, disk left behind
    Unattached: Orphan, billed every month, no owner
    Unattached --> Snapshotted: weekly hygiene, snapshot if owner unknown
    Snapshotted --> Deleted: 30 days with no claim
    Unattached --> Deleted: owner confirms
    Deleted --> [*]
```

#### Worked example: triaging the 140 disks

The first Resource Graph run finds about 140 unattached managed disks. You do not delete them. Kiran sorts them into groups (illustrative split):

| Group | Count | Action |
|---|---|---|
| `owner` tag present | 96 | Owner gets a list and 30 days to claim or release |
| No owner, older than 90 days | 38 | Snapshot to Standard storage, delete the disk, delete the snapshot after 30 more days |
| Recently restored for Rahul's DR drill | 6 | Kept, and tagged `expiresOn` |

The last row teaches the lesson: **unattached does not mean unwanted**. A rule that deleted every unattached disk would have deleted proof from a drill.

> **Boundary check:** you cannot undo deleting a disk, IP or snapshot. Some orphans are not yours to delete. Backup data under immutability or soft delete cannot be removed early. Make the clean-up job first report and set aside, and delete only by a rule that everyone agreed to.

**Edge cases and exceptions:**

- **Disks left on purpose.** A VM created with `deleteOption: Detach` leaves its disks behind by design. For short-lived workloads, set `Delete` in your IaC, so the platform cleans up for you.

> **Watch out!** "Stopped" in the portal and "stopped (deallocated)" are different states. A VM shut down from inside its own operating system is still allocated and still **charged for compute**. Autoshutdown and automation must *deallocate* (release the hardware).

> **Mini-challenge:** The weekly report finds a Standard public IP that is linked to nothing. Ritu's first idea is to delete it. What should she check first?
>
> <details><summary>Answer</summary>
>
> Whether anyone outside Azure depends on that exact address. A spare Standard IP is often **kept on purpose**. It may be on an EDI partner's allow-list for the UK West DR firewall, or kept for a DNS record that a migration will use again. Once you delete it, the address is gone for good. Check the tags, DNS records and the DR runbook. Give kept IPs a `reserved-for` tag, so next week's report skips them.
>
> </details>

### The levers: commitments, licences, Spot and scale-to-zero

**In plain English:** you can pay less for the same compute in four ways:

- promise to use it (commitments);
- bring licences you already own (Hybrid Benefit);
- use spare capacity that Azure can take back (Spot);
- do not run it when nobody needs it (scale to zero).

**The everyday analogy:** a season ticket, a discount card and a standby flight.

- A season ticket is cheap if you travel every day, and wasted if you do not.
- Your own discount card removes the part you already paid for.
- A standby seat is very cheap, if you do not mind losing it at the last moment.

But an unused season ticket wastes the whole price. An unused hour of a savings plan wastes only that hour's promise, and then it is gone.

**Reservations vs savings plans.** This track checked these facts:

| | **Reservation** | **Savings plan for compute** |
|---|---|---|
| What you commit to | A specific SKU or instance family (group of VM sizes), in a specific region | A fixed **spend per hour** across the allowed compute services and regions |
| Term | 1 or 3 years | 1 or 3 years |
| Discount size | **Bigger** | Smaller, but more flexible |
| Order of use | **Applied first** | Applied to allowed usage *after* reservations |
| Licence costs | Not covered | Not covered |
| Best for | A stable, predictable SKU and region, such as the SQL vCores and the hub's always-on virtual machines | A compute minimum that moves between VM families, App Service and other compute as teams modernise |

The rules for exchange, refund and cancellation of both have changed over time. Check the current policies before you promise finance any flexibility.

**Azure Hybrid Benefit (AHB)** lets you use Windows Server and SQL Server licences that you already own, with Software Assurance (or a qualifying subscription). Then you stop paying for the licence part on Azure. It also covers RHEL and SLES (Linux versions) when you bring your own subscription.

It **works together with reservations and savings plans**: they discount compute, and AHB removes licence cost.

AetherCorp's Leeds datacentre is full of licences with Software Assurance. So AHB was the cheapest way to save in this chapter: a policy and a report, with no design change. Check the current licensing terms, including the rules for using one licence on-premises and in Azure at the same time during a migration.

**Spot VMs** use spare capacity at a big discount. Azure can **evict** them (take them back) with short notice when it needs the capacity, or when the price goes above your limit. The notice comes through Scheduled Events.

- Use them for work that can be *stopped and started again*. Examples are CI build agents, batch rendering, test environments, and AKS user node pools for jobs that can handle failure.
- Never use them for system node pools, single stateful services, or anything without checkpoints (saved progress).

**Autoshutdown and start/stop.** For anything that does not serve users at night, use VM autoshutdown schedules, or start/stop automation controlled by tags. A dev VM that runs 50 hours a week instead of 168 costs less than a third of the compute.

**Serverless and scale-to-zero tiers.** Choose tiers that charge for use, not for existing:

- **Azure SQL Database serverless**, with auto-pause where the workload can accept a short delay on waking up.
- **Azure Functions** on consumption-style plans.
- **Azure Container Apps** scaling to zero.
- **Cosmos DB serverless** for uneven workloads with little traffic.

Check the current tier names and limits for each one.

**Right-sizing with Azure Advisor.** Advisor's cost suggestions point out underused VMs, idle resources and chances to commit. It bases them on use over a past period that you can set. Treat them as a *to-do list for owners*, not as changes to apply automatically.

A VM with "6% average CPU" might be a cache that is limited by memory.

#### Worked example: sizing the savings plan on the new floor

After the fixes, Seema and Manoj draw 90 days of compute spend per hour, in illustrative units.

- At night and at weekends, it is about 40 units an hour.
- On weekday afternoons, it is 70 to 95.

First they reserve the stable SQL vCores, because reservations apply first and give the biggest discount. Then they size the savings plan on what is left:

| Hourly commitment | Hours it's fully used | Waste |
|---|---|---|
| 40 units | Every hour | None |
| 60 units | Weekdays, daytime only | Up to 20 units an hour, every night and weekend |

They commit 40 units an hour. The peaks stay on pay-as-you-go, which is exactly what pay-as-you-go is for. Then Hybrid Benefit removes the licence cost on the Windows and SQL Server workloads, on top of both commitments.

> **Boundary check:** commitments reward stability and punish change. Sizing on the minimum, after reservations, protects you from waste. It does not protect you from a future plan that lowers the minimum. Ask about the architecture roadmap before you sign for three years.

**Edge cases and exceptions:**

- **Reservation scope.** A reservation limited to one subscription will not apply to identical VMs in another. For example, a reservation bought for RoutePlan has unused hours, while the same VMs in ShipTrack pay the full price. Use shared or management-group scope where your agreement allows.
- **Spot in AKS.** Spot nodes can be taken away at short notice, often several at once. Spread work that can handle failure across a Spot pool *and* a small regular pool. Then evictions slow jobs down instead of stopping them.

> 🔗 **Workload deep dive:** for the way of working around all this, read two pages in the EA track. They are [Commitment-based discounts: Reservations and savings plans](#ea-finops/h-commitment-based-discounts-reservations-and-savings-plans) and [The architectural cost levers](#ea-finops/h-the-architectural-cost-levers). The Services track covers the choice of compute type in [Total cost of ownership: the bill you don't see](#services-compute/h-total-cost-of-ownership-the-bill-you-don-t-see).

The first question is the hard one. Will it still be the same machine in the same region next year?

```mermaid
flowchart TB
    start["Steady compute usage<br/>identified from 60 to 90 days of data"] --> q1{"Same SKU family and region<br/>for 1 to 3 years?"}
    q1 -->|"yes"| res["Reservation<br/>deepest discount, applied first"]
    q1 -->|"no"| q2{"Spend floor stable but<br/>services or regions move?"}
    q2 -->|"yes"| sp["Savings plan for compute<br/>hourly commitment"]
    q2 -->|"no"| payg["Stay pay-as-you-go<br/>review next quarter"]
    res --> ahb{"Windows or SQL licences<br/>with Software Assurance?"}
    sp --> ahb
    ahb -->|"yes"| hyb["Add Azure Hybrid Benefit<br/>stacks with both"]
    ahb -->|"no"| done["Track utilisation monthly"]
    hyb --> done
```

Look at the left side first. Turning off debug logs is almost no work, and it saves more than deleting every orphan (month 7 data, illustrative):

```mermaid
quadrantChart
    title Cost levers, effort vs savings, AetherCorp illustrative
    x-axis Low effort --> High effort
    y-axis Small savings --> Large savings
    quadrant-1 Plan as projects
    quadrant-2 Do this week
    quadrant-3 Batch into hygiene
    quadrant-4 Question the value
    Co-locate analytics region: [0.45, 0.9]
    Edge caching for downloads: [0.4, 0.7]
    Turn off debug logs: [0.08, 0.55]
    Azure Hybrid Benefit: [0.15, 0.62]
    Savings plan on floor: [0.25, 0.6]
    Delete orphans: [0.2, 0.3]
    Development autoshutdown: [0.15, 0.35]
    Spot for CI agents: [0.5, 0.25]
    Re-architect to serverless: [0.85, 0.45]
```

> **Mini-challenge:** Amit moves ShipTrack's CI build agents to Spot. At 17:55 on release day, the agents are taken away in the middle of the release build. How should the design have handled this?
>
> <details><summary>Answer</summary>
>
> Spot is fine for CI, but not as the *only* pool for release builds. Keep a small regular agent pool for release and hotfix pipelines. Let normal PR builds run on Spot. Make jobs retryable, so an evicted build joins the queue again by itself. You keep the savings, and a shortage of capacity never blocks a release.
>
> </details>

### Budgets, anomaly alerts and tagging: making cost visible

**In plain English:** budgets warn you when spend passes a limit you set. Anomaly alerts warn you when the spending pattern changes. Tags tell you whose money it was. None of these lowers the bill. Together they make sure the right person hears about a change within days, not at invoice time.

**The everyday analogy:** text messages from your bank. "You have spent 80% of your monthly limit" is a budget. "Unusual activity on your card" is an anomaly alert. Neither blocks the card. But your bank knows who holds each card. Azure knows who owns a resource only if the tag is there.

**Budgets** are set at a scope: a management group, subscription, resource group or billing scope. You can filter them, for example by tag. They send messages when **actual** or **forecast** cost reaches a limit.

Each message can email people and run one or more **action groups**. Subscription vending ([Chapter 6](#az-iac)) puts AetherCorp's standard budget into every landing-zone subscription:

- 50% actual: email the workload owner.
- 80% actual: email the owner plus the FinOps channel.
- 100% forecasted: owner, FinOps, and the action group that runs automation in non-production.
- 110% actual: pass it up to the owner of the cost-centre budget.

**Anomaly alerts** in Cost Management point out unusual daily cost patterns for a subscription, *without* limits that you set. They are your early warning for a Month 7 surprise. A budget might not fire until the month is half over.

An anomaly alert can fire within days of the pattern changing. Check which scopes it supports now, and how long the delay is.

**Tagging policy.** AetherCorp adopted a small set of required tags at the landing-zones management group:

| Tag | Example | Enforced how |
|---|---|---|
| `costCentre` | `CC-4102` | **Deny** on resource groups without it; **modify** to inherit it onto resources |
| `owner` | `team-shiptrack` | Deny on resource groups; inherit onto resources |
| `environment` | `prod`, `nonprod`, `sandbox` | Deny on resource groups; inherit; drives autoshutdown and budgets |
| `dataClassification` | `confidential` | Audit, owned by security |
| `expiresOn` | `2027-03-31` | Required on sandbox resource groups; a weekly job flags expired ones |

The EA track explains *why* the set should stay small and who owns it ([Tagging and cost allocation: walls first, sticky notes second](#ea-finops/h-tagging-and-cost-allocation-walls-first-sticky-notes-second)). This is the *how*, as a policy flow:

```mermaid
flowchart LR
    dev["Pipeline or portal<br/>creates a resource group"] --> pol["Azure Policy<br/>deny if costCentre missing"]
    pol -->|"compliant"| rg["Resource group<br/>costCentre CC-4102"]
    rg --> res["New resources<br/>inside the group"]
    res --> mod["Azure Policy<br/>modify, inherit tags"]
    mod --> tagged["Resources tagged<br/>costCentre, owner, environment"]
    tagged --> cm["Cost Management<br/>cost by tag, amortised"]
    cm --> show["Showback per team<br/>monthly review"]
    old["Existing resources"] -.->|"remediation task"| mod
```

> **Aha!** Policy *modify* acts only when a resource is created or updated. For existing resources you must run **remediation tasks** (fix-up jobs). If you assign the policy and do nothing else, existing resources stay without tags. This is why so many "we enforce tagging" dashboards show only 60% coverage.

#### Worked example: Month 7 replayed with guardrails

Imagine the analytics cluster had appeared in West Europe on day 2 of a month, with today's protections in place (timings illustrative):

| Day | Signal | Who hears |
|---|---|---|
| 3 to 4 | Anomaly alert: daily cost on the data subscription is well above its normal pattern | Data team owner and FinOps channel |
| 6 | Budget at 100% **forecast**: the action group fires | Owner, FinOps, and the non-production automation |
| 9 | Budget at 50% actual | Owner |

In reality, the first signal was Seema's email after the invoice. With these protections, the same mistake costs about a week of transfer, not a month.

> **Boundary check:** alerts only help if someone is responsible for answering them. An anomaly alert sent to a shared mailbox that nobody reads is only a log line. Tags show who a cost belongs to; they do not control it. A perfectly tagged job that runs out of control is still out of control.

**Edge cases and exceptions:**

- **Tag values care about capital letters.** Tag names do not, but the values `ShipTrack` and `shiptrack` can show as two owners in cost views. Use policy to enforce the allowed values, not only that a tag exists.
- **Shared resources.** The hub firewall and the ExpressRoute circuit serve every team, so no single tag is true. Agree a rule for splitting the cost (by share of traffic, or as a platform overhead) and publish it. For example, if RoutePlan sends 30% of the firewall's traffic, it gets 30% of the firewall's cost.

> 🔗 **Workload deep dive:** [Budgets, forecasts and anomaly alerts](#ea-finops/h-budgets-forecasts-and-anomaly-alerts) and [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars) cover the people side. (Chargeback means teams really pay for their use.) The AI Playbook's [Budgets, monitoring and chargeback](#azure-tokens-cost/h-part-7-budgets-monitoring-and-chargeback) uses the same methods for AI token spend. The Agentic SDLC track's [Budget caps: an Azure budget and a daily cost alert](#agentic-small-team/h-9-budget-caps-an-azure-budget-and-a-daily-cost-alert) shows a small version for a small team.

> **Mini-challenge:** The tag policy blocks new resource groups without `costCentre`. A team keeps deploying into an old resource group, created before the policy, with no tags. What happens to their new resources, and how do you close the gap?
>
> <details><summary>Answer</summary>
>
> The new resources are created, because the block applies to resource groups, and this group already exists. The inherit (modify) policy runs, but the group has no tag to copy. So the resources arrive without tags. Close the gap in three steps:
>
> 1. an **audit** of resource groups without tags;
> 2. add tags to the old groups (the owner does it, or a remediation task sets a known value);
> 3. run a remediation task, so the inherit policy fills in the resources inside.
>
> </details>

### Architecture-level cost design

**In plain English:** the cheapest time to save money is before you build something. A design review that asks "what will this cost every month, and which meter causes it?" saves more than any clean-up job.

**The everyday analogy:** adding insulation while you build a house costs a little. Adding it after the walls are finished costs a lot. But you can roughly predict a house's heating bill. A cloud design's bill depends on traffic that nobody has measured yet. So you must estimate again when real volumes arrive.

Every fix above came after the problem. The real job of a principal architect is to make the *next* design cheaper by default. AetherCorp adopted eight cost design rules and added them to the architecture review checklist:

1. **Respect data gravity** (data pulls compute to itself). Put compute where the data is. A workload that reads more than it writes lives in the same region as its source. Reads across regions need an architecture decision record (ADR) with a volume estimate.
2. **Design the outgoing path.** Every internet download path has edge caching, compression and files of a sensible size. Edge caching means Front Door caching, or a CDN profile on a current, non-classic SKU. Check Front Door's own data-transfer meters. Caching moves the charge, it does not remove it. But it cuts egress from your origin and makes pages faster.
3. **Pay for processing only where it gives security.**
   - Private endpoints for PaaS: yes, by default.
   - Firewall inspection between spokes: yes, for untrusted flows or flows between tiers. Review large trusted flows.
   - NAT: only for real internet traffic. Azure services use private paths.
4. **Match redundancy to the data's value.** Use GZRS for data that must survive the loss of a region. Use LRS or ZRS for temporary data, caches and anything you can create again ([Chapter 7](#az-bcdr)).
5. **Log only what you query.** Every diagnostic setting has a named user: an alert, a workbook (dashboard) or a compliance rule. Large logs that you rarely query go to a cheaper table plan or to storage.
6. **Set environment sizes in IaC.** SKUs are parameters for each environment. Development and test environments use smaller SKUs, Standard disks, autoshutdown and no geo-redundancy by default. Production gets a different `.bicepparam` file, not a different template.
7. **Scale to zero where users can accept it.** For new internal APIs and jobs, choose serverless or scale-to-zero hosting. The exception is when delay or steady load is a reason not to.
8. **Make cost part of the review.** Every PR that changes infrastructure shows the estimated change in monthly cost. Free and paid tools can estimate the cost of Terraform plans. For Bicep, you can write a script against the Azure Retail Prices API. Any change above a set limit needs a FinOps reviewer.

#### Worked example: the cost section of an ADR

Amit's next feature is photos as proof of delivery in ShipTrack. His ADR now has a cost section (all volumes illustrative):

- **Uploads:** 30,000 photos a day at 2 MB each, so 60 GB a day coming in. Incoming data is generally free.
- **Views:** each photo is viewed about twice.
  - That is 120 GB a day, or about 3.6 TB a month, going out.
  - Showing 200 KB thumbnails (small previews) by default, and the full image only on request, cuts that about eight times.
  - Front Door caching cuts origin egress further (Front Door has its own transfer meters).
- **Storage:** the photos are proof for customers and must survive the loss of a region, so GZRS. Each is written once and never rewritten. So you pay the geo-replication charge once per photo, not every night.
- **Logs:** no logging of request bodies. One workbook and one alert are the named users.

> **Boundary check:** an ADR cost estimate is a prediction from guessed volumes. Check it again after a month of real traffic. A number that looks exact in a document does not replace measuring the real one.

**Edge cases and exceptions:**

- **Cost per unit matters more than total cost.** A bill that doubles while shipments triple is good news. For example, 10,000 units for 100,000 shipments is 0.10 each. Later, 20,000 units for 300,000 shipments is about 0.07 each. Report cost per shipment next to the total. Otherwise every period of growth looks like waste.

> 🔗 **Workload deep dive:** unit economics (here, cost per shipment for AetherCorp) is the number that ends arguments about whether a bill is "high". See [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments). See also the Services track's [FinOps: cost per order is the number that matters](#services-scale/h-10-finops-cost-per-order-is-the-number-that-matters), and the savings for messaging in [Cost operations](#messaging-operations/h-11-cost-operations).

> **Mini-challenge:** After the fixes, the analytics team asks to keep its cluster in West Europe "because the EU customers' data is there too". UK data is about 70% of the extract volume and EU data about 30%. What do you suggest?

<details><summary>Answer</summary>

Split by where the data is and where it must stay. Run UK analytics in UK South, next to the UK data. Run EU analytics in North Europe or West Europe, next to the EU data.

Then only *summed-up results* cross regions. These are small, unlike raw data copies. If one global view is needed, sum up in each region and move only the summaries. This cuts the charge between regions. It also makes data residency easier, because raw UK data never leaves the UK.

</details>

### Test new VM sizes and right-size for the peak

**Price-performance benchmarking.** A supplier may claim that a new VM family, such as Arm-based servers, gives much better value. Read what it was compared with: often an older model of the same maker, on the best kind of work. Your code may behave differently. A native library may not load on Arm, and code tuned for x86 processor instructions may run much slower. So test your own service. Replay the same real traffic on the old and new sizes, keep the same response time target, and compare cost per 1,000 requests. Check that the results are the same too, not only the speed. Then move a small share of live traffic first, with a quick way back.

**Right-sizing at the peak.** Right-sizing means picking a smaller or larger size to match the need. The usual mistake is to use average CPU. An average of 15% over a month hides nights, and it hides a five-minute surge completely. Waiting also grows faster than load. A server that is 45% busy at peak may be 90% busy at half the size, and queues then become very long. CPU isn't the only limit either. Each VM size has its own limits for disk operations, disk speed and network bandwidth, and a smaller size can hit one of those first.

Before you shrink anything, look at this list:

- the busiest minutes, not the daily average, over a period that includes your biggest event
- memory, disk and network against the new size's limits
- slow-request times, such as p99 (99 in 100 are faster)
- a rollback plan if those times rise

You know it worked when the bill falls and p99 stays flat through the next peak. If only the average CPU rose, you've proved nothing yet.

### Guaranteed capacity and bills set by the peak

**Capacity reservation and quota.** Quota is your subscription's permission to create servers. Capacity is whether the region or zone has the hardware right now. More quota creates no hardware, so a scale-out before a big sale can still fail. A Reserved Instance or savings plan is a price discount, and it holds no hardware either. An on-demand capacity reservation does hold it, for one VM size in a region or zone. You pay for it at the VM price whether you use it or not. A VM that runs on it isn't charged twice, so your real extra cost is the unused hours. It has no fixed term, but you must unlink its VMs before you delete it. Creating it can fail too, so do it weeks before the event, when you can still choose another size. Check which services and VM types can use it. To see that it works, compare reserved and used counts daily.

**Peak-based billing.** Some bills follow your busiest period, not your total use. Mainframe software priced on the rolling four-hour average (R4HA) is one example. The charge follows the highest four-hour average of the month. Imagine you cut the night batch in half, while the bill is set by online work at midday. Total CPU falls, but the bill stays the same. Network and electricity contracts can work in a similar way.

So first find the hours that set the bill, and list what runs in them. Then move that work to quieter hours, make it cheaper, or spread it out. Check your contract for the exact billing rule, because they differ. You know it worked when the highest billing figure of the month drops, not merely the total use.

### Turn cost and speed hopes into checked numbers

"Keep it fast and cheap" is a wish. A budget is a number that something checks, with a person who acts.

A household that says "spend less" changes little. One that says "400 a month for food, checked every Sunday" does better.

**Before you build**, ask every design for a few numbers: requests per second at peak, data per year, the delay users can accept, and cost per unit. A unit is something the business understands, such as one tracked parcel. Rough figures are fine, if the assumptions are written down. No numbers means the design isn't ready for review.

**While you build**, let the pipeline check them:

- Run a load test that fails the build when delay passes the limit.
- Compare CPU and memory per request with the last release.

**In production**, alert when delay or spend moves away from the target. A cost budget alerts people, but it doesn't stop resources by itself.

**Shared code needs extra care.** A logging or security library runs inside every service, so a small extra cost is paid everywhere. For illustration, 15% more CPU on 200 servers is like buying 30 servers. Test the library's speed on its own, then give the new version to one service first. Compare, then continue in groups, with a way back.

Give each number an owner. Review the numbers when traffic or prices change.

The mistake is one big total for the whole company. Nobody can tell which team or feature moved it.


## Boundaries and the Well-Architected lens

A discount in the wrong place can cost more than it saves.

### When to use it

- **Commitments:** use them once you have 60–90 days of stable usage data and the workload's design is not about to change. *Cost Optimisation.*
- **Budgets and anomaly alerts:** use them on **every** subscription from the day it is created, including sandboxes (test areas). Sandboxes most of all. *Cost Optimisation, Operational Excellence.*
- **Tag enforcement:** apply it at management-group scope from the start of a landing zone, with a very small set of tags. *Operational Excellence, Cost Optimisation.*
- **Spot:** use it for CI agents, batch work and AKS user pools that can handle failure and save progress. *Cost Optimisation.*
- **Serverless tiers:** use them for uneven workloads that are idle much of the time. *Cost Optimisation, Performance Efficiency.*

### When NOT to use it

Seema has found the biggest discount in the table. "Three years, and we pay the least. Why don't we sign today?"

"Because some of these VMs are moving to containers," you say. "Then we'd pay for machines that aren't there any more."

The same care helps with the other ways to save:

- **Do not buy a 3-year reservation for a workload that is being modernised right now.** Use a savings plan, or wait. *Cost Optimisation.*
- **Do not remove private endpoints to save processing charges** without a security decision. Reduce the *volume* first. *Security.*
- **Do not put a daily cap on a security or audit workspace.** You will lose the logs you need most, on the day you need them. *Security, Reliability.*
- **Do not apply size suggestions to production automatically.** CPU is not the only limit. Memory, IOPS (disk operations per second), network bandwidth per SKU and licensing per core all matter. *Reliability, Performance Efficiency.*
- **Do not run steady, heavy 24/7 workloads on serverless tiers** without doing the maths. At constant load, fixed capacity plus a commitment is often cheaper. *Cost Optimisation.*
- **Do not use Spot for system node pools or single stateful services.** *Reliability.*

### Hard boundaries, quotas and limits

"If the cost alert comes tomorrow, what can I look at tonight?" Kiran asks.

"The bytes," Ritu says. "The NAT Gateway counts them now. The price comes later."

Check the current limits for every item.

- **Budgets send messages; they do not stop spending.** Anything that "stops" spending is your own automation, and it runs after a data delay. *Cost Optimisation.*
- **Cost data is late**, so anomaly detection works day by day. A runaway job can spend a lot in the hours before the data appears. For fast signals, add **resource metric alerts** to cost alerts (such as NAT Gateway bytes, or Log Analytics ingestion volume). *Operational Excellence.*
- **Reservations apply to one SKU and region**, and unused hours are lost. Savings plans count by the hour, so unused commitment in an hour is lost. *Cost Optimisation.*
- **Neither reservations nor savings plans cover licence cost.** Hybrid Benefit does. *Cost Optimisation.*
- **Policy modify needs a managed identity** with the right role, and **remediation tasks** for existing resources. Tag inheritance policies do not fill in old resources by themselves. *Operational Excellence.*
- **Resource Graph shows what exists, not what it costs.** Join it with a cost export (or the Cost Management API) to put a price on orphans. *Operational Excellence.*
- **Spot evictions give only short notice**, and capacity is never guaranteed. *Reliability.*
- **The Log Analytics table plans with the cheapest ingestion** have limits on queries, alerts and keeping time. Check them before you move anything that an alert depends on. *Operational Excellence.*

### Well-Architected summary

| Pillar | What this chapter changes |
|---|---|
| Cost Optimisation | A layout that limits egress, processing meters reviewed, commitments on a measured minimum, AHB, Spot, scale-to-zero, orphan clean-up |
| Operational Excellence | Budgets and anomaly alerts created with every subscription, tag policy with remediation, weekly Resource Graph reports, cost change shown in PRs |
| Security | Private endpoints kept, with the volume fixed instead; no caps on security logs; automation driven by tags with the fewest rights needed |
| Reliability | Spot only for work that can be interrupted; size changes reviewed by owners; DR redundancy matched to data value, not removed |
| Performance Efficiency | Edge caching cuts egress *and* delay; keeping compute next to data cuts both cost and round trips |

## AZ-305 decision matrix

**How to read it:** first look for the word that describes the *pattern* of use (steady, flexible, licensed, interruptible, idle at night, uneven). Then look for the word that names the *signal* wanted (a limit, an anomaly, a list of resources). The pattern chooses the discount, and the signal chooses the tool.

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Steady VM workload, same SKU and region for 3 years, lowest cost" | **Reservation** (3-year) + **Azure Hybrid Benefit** if licensed | A savings plan gives a smaller discount to a workload that does not need flexibility. |
| "Compute spend is stable but moving from VMs to App Service and containers" | **Savings plan for compute** | A reservation is tied to a SKU and region and would go unused as workloads move. |
| "Existing Windows Server and SQL Server licences with Software Assurance" | **Azure Hybrid Benefit** | Reservations and savings plans do not cover licence cost. |
| "Batch jobs that can be interrupted and restarted; minimise cost" | **Spot VMs** or Spot node pools, with checkpointing | Pay-as-you-go wastes the discount. Reservations do not fit batch work that comes in bursts. |
| "Development and test VMs used only in office hours" | **Autoshutdown** or start/stop driven by tags; Standard disks; smaller SKUs | Reservations commit to 24/7 use that you do not have. |
| "Alert when spend is forecast to exceed the monthly amount, and run automation" | **Budget** with a forecasted threshold calling an **action group** | Advisor does not alert on spend. Anomaly alerts do not use your limits. |
| "Detect unexpected cost spikes without setting thresholds" | **Cost Management anomaly alerts** | Budgets only fire at the thresholds you set, often late in the month. |
| "Every resource must carry a cost centre for chargeback" | Azure Policy **deny** on resource groups + **modify** to inherit, with remediation | Audit-only policies report but do not fix. Tags on resource groups alone do not move to resources. |
| "Find and remove unattached disks and unused public IPs across 60 subscriptions" | **Azure Resource Graph** queries at management-group scope, run on a schedule | Checking each subscription in the portal takes too long. Cost Management shows cost, not attachment state. |
| "Reduce internet egress for large file downloads to customers around the world" | **Front Door caching** or CDN in front of storage, plus compression | A bigger NAT or more bandwidth does not reduce charged egress. |
| "Reduce Log Analytics cost without losing security detections" | DCR transformations, targeted diagnostic settings, cheaper table plans for large data with no alerts, commitment tier | A daily cap on the security workspace drops logs without warning. |
| "Analytics in another region reads terabytes from production every night" | **Co-locate** (put together) the analytics with the data, or move only summaries | Transfer between regions is charged for every nightly copy. |

> **AZ-305 exam tip:** the exam separates these cases:
>
> - "reduce cost for a **predictable** workload": reservation;
> - "reduce cost with **flexibility** across services or regions": savings plan;
> - "**licences** already owned": Hybrid Benefit;
> - "**interruptible**": Spot.
>
> If two of these apply, the answer usually combines them, for example a reservation plus AHB.

> **Mini-challenge:** An exam-style question. A company runs 200 Windows Server VMs in UK South, all from one VM family, for the next three years. It owns Windows Server licences with Software Assurance. Which combination gives the lowest cost?
>
> <details><summary>Answer</summary>
>
> A **3-year reservation** for that VM family in UK South, plus **Azure Hybrid Benefit** on the VMs. The reservation discounts the compute and is applied first. Hybrid Benefit removes the Windows licence cost, which no reservation or savings plan covers. A savings plan would add flexibility that this workload does not need, with a smaller discount.
>
> </details>

## Infrastructure as code

A budget that somebody clicked together once is missing in the next subscription. That's why budgets, tag rules and clean-up queries are code here.

All code here shows the **shape only — check the current API version and property names**. The Terraform examples use AzureRM **5.x**. It no longer registers resource providers by itself. So register `Microsoft.Consumption`, `Microsoft.CostManagement` and `Microsoft.PolicyInsights` on purpose in your vending module.

> **Boundary check:** code makes protections the same everywhere, but not correct. A budget amount copied from a template, or an action group that points at the email of an engineer who left, deploys perfectly and helps nobody. Check the parameters for each subscription.

**Edge cases and exceptions:**

- **Automation that acts too fast.** The forecast-100 action group runs a runbook that deallocates VMs. Limit it by the `environment` tag, so that a production subscription's budget can never switch production off.

### Bicep: an action group and a subscription budget

The action group is in a resource group. The budget is at subscription scope. So the pattern is one entry file at subscription scope that deploys the action group through a module.

```bicep
// modules/cost-action-group.bicep: resource group scope, shape only
param name string
@maxLength(12)
param shortName string
param emails array
param teamsWebhookUri string = ''
param automationRunbook object = {} // { accountId, runbookName, webhookResourceId, serviceUri }

resource ag 'Microsoft.Insights/actionGroups@2023-01-01' = {
  name: name
  location: 'global'
  properties: {
    groupShortName: shortName
    enabled: true
    emailReceivers: [for (e, i) in emails: {
      name: 'email-${i}'
      emailAddress: e
      useCommonAlertSchema: true
    }]
    webhookReceivers: empty(teamsWebhookUri) ? [] : [
      {
        name: 'finops-channel'
        serviceUri: teamsWebhookUri
        useCommonAlertSchema: true
      }
    ]
    automationRunbookReceivers: empty(automationRunbook) ? [] : [
      {
        name: 'deallocate-dev'
        automationAccountId: automationRunbook.accountId
        runbookName: automationRunbook.runbookName
        webhookResourceId: automationRunbook.webhookResourceId
        serviceUri: automationRunbook.serviceUri
        isGlobalRunbook: false
        useCommonAlertSchema: true
      }
    ]
  }
}

output id string = ag.id
```

```bicep
// cost-guardrails.bicep: subscription scope, shape only
targetScope = 'subscription'

param budgetName string = 'budget-monthly'
@description('Monthly amount in the billing currency, illustrative')
param amount int
@description('First day of the current month, e.g. 2027-01-01')
param startDate string
param ownerEmails array
param finopsEmails array
param opsResourceGroup string = 'rg-cost-ops'
param location string = 'uksouth'
param teamsWebhookUri string = ''

resource opsRg 'Microsoft.Resources/resourceGroups@2024-03-01' = {
  name: opsResourceGroup
  location: location
}

module ag 'modules/cost-action-group.bicep' = {
  scope: opsRg
  name: 'cost-action-group'
  params: {
    name: 'ag-cost-${subscription().displayName}'
    shortName: 'costalert'
    emails: concat(ownerEmails, finopsEmails)
    teamsWebhookUri: teamsWebhookUri
  }
}

resource budget 'Microsoft.Consumption/budgets@2023-11-01' = {
  name: budgetName
  properties: {
    category: 'Cost'
    amount: amount
    timeGrain: 'Monthly'
    timePeriod: { startDate: startDate }
    notifications: {
      actual50: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 50
        thresholdType: 'Actual'
        contactEmails: ownerEmails
      }
      actual80: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 80
        thresholdType: 'Actual'
        contactEmails: concat(ownerEmails, finopsEmails)
      }
      forecast100: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 100
        thresholdType: 'Forecasted'
        contactEmails: concat(ownerEmails, finopsEmails)
        contactGroups: [ ag.outputs.id ]
      }
    }
  }
}
```

### Bicep: tag policy at the management group (require on resource groups, inherit onto resources)

This uses **built-in** definitions, so you do not have to maintain your own policy rules. Check the built-in IDs in your tenant with `az policy definition list --query "[?policyType=='BuiltIn' && contains(displayName, 'tag')]"`, because display names and versions change.

```bicep
// tag-policy.bicep: management group scope, shape only
targetScope = 'managementGroup'

param tagNames array = [ 'costCentre', 'owner', 'environment' ]
param location string = 'uksouth'

// Built-in: "Require a tag on resource groups" (deny). Verify the ID.
var requireRgTagDefId = tenantResourceId('Microsoft.Authorization/policyDefinitions', '96670d01-0a4d-4649-9c89-2d3abc0a5025')
// Built-in: "Inherit a tag from the resource group if missing" (modify). Verify the ID.
var inheritTagDefId = tenantResourceId('Microsoft.Authorization/policyDefinitions', 'ea3f2387-9b95-492a-a190-fcdc54f7b070')
// Built-in role: Tag Contributor. Or use the role the definition's roleDefinitionIds lists.
var tagContributorRoleId = tenantResourceId('Microsoft.Authorization/roleDefinitions', '4a9ae827-6dc8-4573-8ac7-8239d42aa03f')

resource requireRg 'Microsoft.Authorization/policyAssignments@2024-04-01' = [for t in tagNames: {
  name: take('req-rg-${t}', 24)
  properties: {
    displayName: 'Require ${t} on resource groups'
    policyDefinitionId: requireRgTagDefId
    parameters: { tagName: { value: t } }
    enforcementMode: 'Default'
    nonComplianceMessages: [
      { message: 'Resource groups must carry the ${t} tag. See the tagging standard.' }
    ]
  }
}]

resource inherit 'Microsoft.Authorization/policyAssignments@2024-04-01' = [for t in tagNames: {
  name: take('inh-${t}', 24)
  location: location
  identity: { type: 'SystemAssigned' }
  properties: {
    displayName: 'Inherit ${t} from resource group'
    policyDefinitionId: inheritTagDefId
    parameters: { tagName: { value: t } }
  }
}]

resource inheritRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = [for (t, i) in tagNames: {
  name: guid(managementGroup().id, 'inherit-tag', t)
  properties: {
    roleDefinitionId: tagContributorRoleId
    principalId: inherit[i].identity.principalId
    principalType: 'ServicePrincipal'
  }
}]
```

Then fix the existing resources once, and again each time you add a tag:

```bash
# Remediate existing resources for one inherit assignment (shape only)
az policy remediation create \
  --name remediate-inherit-cost-centre \
  --management-group mg-landingzones \
  --policy-assignment "/providers/Microsoft.Management/managementGroups/mg-landingzones/providers/Microsoft.Authorization/policyAssignments/inh-cost-centre" \
  --resource-discovery-mode ReEvaluateCompliance
```

### Bicep: autoshutdown for a dev VM

```bicep
// modules/vm-autoshutdown.bicep: shape only
param vmName string
param location string = resourceGroup().location
param shutdownTime string = '1900' // HHmm
param timeZoneId string = 'GMT Standard Time'
param notifyEmail string = ''

resource vm 'Microsoft.Compute/virtualMachines@2024-07-01' existing = {
  name: vmName
}

resource shutdown 'Microsoft.DevTestLab/schedules@2018-09-15' = {
  name: 'shutdown-computevm-${vmName}' // this exact name pattern is required
  location: location
  properties: {
    status: 'Enabled'
    taskType: 'ComputeVmShutdownTask'
    dailyRecurrence: { time: shutdownTime }
    timeZoneId: timeZoneId
    targetResourceId: vm.id
    notificationSettings: {
      status: empty(notifyEmail) ? 'Disabled' : 'Enabled'
      timeInMinutes: 30
      emailRecipient: notifyEmail
    }
  }
}
```

### Terraform: budget, action group, anomaly alert, tag policy and autoshutdown

```hcl
# modules/cost-guardrails/main.tf: AzureRM 5.x, shape only, check current argument names
variable "subscription_id"   { type = string }   # full resource ID: /subscriptions/<guid>
variable "location"          { type = string }
variable "amount"            { type = number }
variable "start_date"        { type = string }   # "2027-01-01T00:00:00Z"
variable "owner_emails"      { type = list(string) }
variable "finops_emails"     { type = list(string) }
variable "management_group_id" { type = string }
variable "tag_names" {
  type    = list(string)
  default = ["costCentre", "owner", "environment"]
}

resource "azurerm_resource_group" "ops" {
  name     = "rg-cost-ops"
  location = var.location
}

resource "azurerm_monitor_action_group" "cost" {
  name                = "ag-cost"
  resource_group_name = azurerm_resource_group.ops.name
  short_name          = "costalert"

  dynamic "email_receiver" {
    for_each = toset(concat(var.owner_emails, var.finops_emails))
    content {
      name                    = replace(email_receiver.value, "@", "-at-")
      email_address           = email_receiver.value
      use_common_alert_schema = true
    }
  }
}

resource "azurerm_consumption_budget_subscription" "monthly" {
  name            = "budget-monthly"
  subscription_id = var.subscription_id
  amount          = var.amount
  time_grain      = "Monthly"

  time_period {
    start_date = var.start_date
  }

  notification {
    enabled        = true
    threshold      = 80
    operator       = "GreaterThan"
    threshold_type = "Actual"
    contact_emails = concat(var.owner_emails, var.finops_emails)
  }

  notification {
    enabled        = true
    threshold      = 100
    operator       = "GreaterThan"
    threshold_type = "Forecasted"
    contact_groups = [azurerm_monitor_action_group.cost.id]
  }
}

# Cost Management anomaly alert at subscription scope (check the current resource and arguments)
resource "azurerm_cost_anomaly_alert" "daily" {
  name            = "anomaly-daily"
  display_name    = "Daily cost anomaly"
  subscription_id = var.subscription_id
  email_subject   = "Azure cost anomaly detected"
  email_addresses = var.finops_emails
}

# Tag policy: built-in "Inherit a tag from the resource group if missing" (verify the ID)
data "azurerm_policy_definition" "inherit_tag" {
  name = "ea3f2387-9b95-492a-a190-fcdc54f7b070"
}

data "azurerm_policy_definition" "require_rg_tag" {
  name = "96670d01-0a4d-4649-9c89-2d3abc0a5025"
}

resource "azurerm_management_group_policy_assignment" "require_rg" {
  for_each             = toset(var.tag_names)
  name                 = substr("req-rg-${each.key}", 0, 24)
  management_group_id  = var.management_group_id
  policy_definition_id = data.azurerm_policy_definition.require_rg_tag.id
  parameters           = jsonencode({ tagName = { value = each.key } })
}

resource "azurerm_management_group_policy_assignment" "inherit" {
  for_each             = toset(var.tag_names)
  name                 = substr("inh-${each.key}", 0, 24)
  management_group_id  = var.management_group_id
  policy_definition_id = data.azurerm_policy_definition.inherit_tag.id
  location             = var.location
  parameters           = jsonencode({ tagName = { value = each.key } })

  identity {
    type = "SystemAssigned"
  }
}

resource "azurerm_role_assignment" "inherit_tag_contributor" {
  for_each             = azurerm_management_group_policy_assignment.inherit
  scope                = var.management_group_id
  role_definition_name = "Tag Contributor"
  principal_id         = each.value.identity[0].principal_id
}

# Autoshutdown for a dev VM
resource "azurerm_dev_test_global_vm_shutdown_schedule" "dev" {
  for_each              = var.dev_vm_ids
  virtual_machine_id    = each.value
  location              = var.location
  enabled               = true
  daily_recurrence_time = "1900"
  timezone              = "GMT Standard Time"

  notification_settings {
    enabled = false
  }
}

variable "dev_vm_ids" {
  type    = map(string)
  default = {}
}
```

### Resource Graph and KQL: find the orphans

Run these at **management-group scope** in Resource Graph Explorer, or from the CLI with `az graph query -q "<query>" --management-groups mg-landingzones`. Resource Graph returns a list of what exists, not costs. Join the results with a cost export to price them.

**Unattached managed disks:**

```kusto
Resources
| where type =~ 'microsoft.compute/disks'
| where properties.diskState =~ 'Unattached'
| extend sizeGB = toint(properties.diskSizeGB), sku = tostring(sku.name)
| extend created = todatetime(properties.timeCreated)
| project subscriptionId, resourceGroup, name, sku, sizeGB, created,
          owner = tostring(tags['owner']), costCentre = tostring(tags['costCentre'])
| order by sizeGB desc
```

**Public IPs not associated with anything:**

```kusto
Resources
| where type =~ 'microsoft.network/publicipaddresses'
| where isnull(properties.ipConfiguration) and isnull(properties.natGateway)
| project subscriptionId, resourceGroup, name, sku = tostring(sku.name),
          ip = tostring(properties.ipAddress), owner = tostring(tags['owner'])
```

**Snapshots older than 90 days:**

```kusto
Resources
| where type =~ 'microsoft.compute/snapshots'
| extend created = todatetime(properties.timeCreated)
| where created < ago(90d)
| project subscriptionId, resourceGroup, name, created,
          sizeGB = toint(properties.diskSizeGB), owner = tostring(tags['owner'])
| order by created asc
```

**Empty App Service plans:**

```kusto
Resources
| where type =~ 'microsoft.web/serverfarms'
| where toint(properties.numberOfSites) == 0
| project subscriptionId, resourceGroup, name, sku = tostring(sku.name),
          workers = toint(sku.capacity)
```

**NICs (network cards) attached to nothing** (free in themselves, but a strong sign that a deleted VM left other orphans behind):

```kusto
Resources
| where type =~ 'microsoft.network/networkinterfaces'
| where isnull(properties.virtualMachine) and isnull(properties.privateEndpoint)
| project subscriptionId, resourceGroup, name
```

**Resources missing the mandatory cost tags:**

```kusto
Resources
| where tags !has 'costCentre' or tags !has 'owner' or tags !has 'environment'
| summarize missing = count() by subscriptionId, type
| order by missing desc
```

**VMs that are stopped but still allocated** (billed for compute):

```kusto
Resources
| where type =~ 'microsoft.compute/virtualmachines'
| extend power = tostring(properties.extended.instanceView.powerState.code)
| where power =~ 'PowerState/stopped'
| project subscriptionId, resourceGroup, name, size = tostring(properties.hardwareProfile.vmSize)
```

**Log Analytics: which tables cost the most** (run this in each workspace):

```kusto
Usage
| where TimeGenerated > ago(30d)
| where IsBillable == true
| summarize IngestedGB = sum(Quantity) / 1024 by DataType, Solution
| order by IngestedGB desc
| take 20
```

**Log Analytics: which resources send the most diagnostic data:**

```kusto
AzureDiagnostics
| where TimeGenerated > ago(7d)
| summarize Records = count(), ApproxMB = sum(estimate_data_size(*)) / 1024 / 1024
    by ResourceProvider, Category, Resource
| order by ApproxMB desc
| take 25
```

### CLI: the weekly hygiene run

```bash
#!/usr/bin/env bash
# weekly-cost-hygiene.sh: shape only. Run from a pipeline with a Reader identity at the MG.
set -euo pipefail
MG="mg-landingzones"

az extension add --name resource-graph --only-show-errors

echo "Unattached disks"
az graph query --management-groups "$MG" --first 1000 -o table -q "
Resources | where type =~ 'microsoft.compute/disks' and properties.diskState =~ 'Unattached'
| project subscriptionId, resourceGroup, name, sku=tostring(sku.name), sizeGB=toint(properties.diskSizeGB)"

echo "Unassociated public IPs"
az graph query --management-groups "$MG" --first 1000 -o table -q "
Resources | where type =~ 'microsoft.network/publicipaddresses'
| where isnull(properties.ipConfiguration) and isnull(properties.natGateway)
| project subscriptionId, resourceGroup, name"

echo "Advisor cost recommendations"
for SUB in $(az account management-group subscription show-sub-under-mg --name "$MG" --query "[].name" -o tsv 2>/dev/null || true); do
  az advisor recommendation list --category Cost --subscription "$SUB" \
    --query "[].{sub:'$SUB', impact:impact, problem:shortDescription.problem, resource:impactedValue}" -o table
done

# Deallocate (not just stop) a dev VM that missed its schedule
# az vm deallocate -g rg-dev-shiptrack -n vm-dev-01 --no-wait
```

> **Try this yourself:**
>
> 1. Run the unattached-disks query against your own tenant.
> 2. Export last month's amortised cost to a storage account.
> 3. Join the two on resource ID in a notebook or in Fabric.
>
> The first time you see "£X a month for disks attached to nothing", tag clean-up stops being optional.

### Guardrails checklist

Sandeep counts the boxes. "Ten. Which one do we do first?"

"The first one," Kiran says. "A new subscription without a budget is the next email from Seema."

- [ ] Every subscription is created with a **budget** (50%, 80% actual; 100% forecasted) and an **anomaly alert**, connected to an **action group**.
- [ ] The **tag policy** is at the landing-zones management group: deny on resource groups, modify-inherit onto resources, with **remediation** run and coverage tracked.
- [ ] A weekly **Resource Graph clean-up report** (orphaned disks, public IPs, snapshots, empty plans, stopped-but-allocated VMs) goes to owners, with a 30-day delete rule.
- [ ] Non-production VMs have **autoshutdown**, or start/stop driven by tags, that **deallocates**.
- [ ] The architecture decision record of every new workload includes a **data-transfer estimate**: between regions, internet egress, NAT, firewall and Private Link volumes.
- [ ] **Diagnostic settings** send only the categories you query. Large logs use DCR transformations or cheaper table plans. Security workspaces have no daily cap.
- [ ] **Commitments** are sized on a measured minimum: reservations for stable SKUs, a savings plan for the flexible minimum, and **Hybrid Benefit** wherever licences allow. Use is reviewed every month.
- [ ] Storage redundancy **matches the data's value**: no GZRS for temporary data.
- [ ] Infrastructure PRs show an **estimated cost change**, and changes above a limit need a FinOps reviewer.
- [ ] Every team gets its amortised cost each month, grouped by `costCentre` (**showback**) (see [EA track](#ea-finops)).

## War stories

Three teams did something sensible, and each got a surprise.

> **War story:** *The NAT Gateway that paid twice.*
>
> - A platform team moved an AKS cluster to private subnets with a NAT Gateway. That was exactly right after default outbound access was retired.
> - Within a month, the NAT processing charge was bigger than the cost of the cluster's nodes.
> - The cause: every scale-out downloaded several gigabytes of public base images. A log shipper also sent unfiltered output to another company's tool.
> - Both flows paid NAT processing. The log shipper's outgoing bytes also paid internet egress.
>
> **Fix:** a Premium Azure Container Registry with a private endpoint and cached base images, plus DCR-style filtering at the log shipper. The NAT charge became about ten times smaller.
>
> **Lesson:** NAT Gateway charges for *all* your bytes going to the internet, so design to send fewer of them.

> **War story:** *The reservation that reserved the past.*
>
> - A team bought 3-year reservations for a VM family in month 1 of a modernisation programme.
> - By month 9, half the workloads had moved to App Service and containers.
> - The reservations kept charging for VMs that no longer existed, and much less than half of them was used.
>
> **Fix:** exchange what the current policy allows, and in future use a compute **savings plan** for the moving part.
>
> **Lesson:** commit to what you *will* run, not what you run *now*. Ask about the architecture roadmap before the invoice.

> **War story:** *The tag policy that tagged nothing.* A company proudly assigned "Inherit a tag from the resource group" across its tenant. But showback coverage stayed at 40%. Nobody had run a **remediation task**. So the modify effect changed only resources created or updated after the assignment. Half the resources were old and stayed untagged.
>
> **Lesson:** a modify or deployIfNotExists policy is only half a protection until remediation has run. Put "run remediation" in the same pipeline as the assignment.

## Interview corner

You can look up a price. In an interview, say which design decision caused the cost.

**1. Your bill jumped after you enabled zone redundancy. What is the likely cause?**
Probably not the zones. Since May 2024, data moved between availability zones is not charged, for private or public IPs. Look for:

- transfer between regions and internet egress;
- NAT and firewall processing;
- log ingestion;
- extra instances added to meet the minimum for zone redundancy. This is a real cost, but it is compute, not transfer.

More in the [Tier 2 bank](#az-interview-tier2).

**2. Reservation or savings plan?**
Use a reservation for a stable SKU and region. It gives the biggest discount and is applied first. Use a savings plan for a stable *spend* that moves between compute services and regions. Neither covers licences, so add Azure Hybrid Benefit where you have suitable licences. Many companies use all three. See the [Tier 1 bank](#az-interview-tier1).

**3. How do you stop a dev subscription overspending?**
A budget alone cannot *stop* it, because budgets only send messages. I would do this:

- create every sandbox with a budget whose forecast limit runs an action group, with automation that deallocates VMs and scales down plans;
- add autoshutdown by policy, and cheaper SKUs through IaC parameters;
- add an `expiresOn` tag and a weekly orphan report;
- add fast resource metric alerts to the cost alerts, because cost data is late.

**4. Design the cost architecture for a new multi-region platform.**
1. Start with data gravity: compute lives with the data, and only summaries cross regions.
2. Make zone redundancy the default (traffic between zones is free) and match geo-redundancy to the data's value.
3. Design the outgoing path: edge caching, private paths to PaaS, and NAT only for real internet traffic.
4. Log only what you query.
5. Create budgets, anomaly alerts and tag policy with every subscription.
6. Size commitments after 60–90 days.
7. Show the cost change in every infrastructure PR.
8. Link it to cost per business unit through the FinOps way of working.

The scenario version is in the [Tier 3 bank](#az-interview-tier3). The System Design track has a capacity and FinOps exercise in [Q48](#sd-interview-tier3/h-q48-do-the-capacity-planning-and-finops-for-pulsestream-at-100m-dau-where-does-the-money-go-and-how-do-you-control-it).

**5. Security insists on private endpoints and firewall inspection everywhere. Finance says networking is too expensive. What do you do?**
Separate the *control* from the *volume*. Keep private endpoints: they are a security default, and each one is cheap. Then send fewer bytes through the charged boxes: put workloads together, stop full data copies, cache and filter logs. With the security team, review sending large, trusted, same-tier flows through the firewall. Record it as an ADR, not as a quiet change. Show the trade-off in pounds per month, and let the owner of the risk decide.

## Check your understanding

1. You turned on zone redundancy and the bill went up. Is transfer between zones the cause?

<details><summary>Answer</summary>

No. Transfer between zones has been free since May 2024. Look for extra instances needed for the zone-redundancy minimum (compute), or for other meters: between regions, egress, NAT, firewall, Private Link or logs.

</details>

2. A budget's forecast passes 100% on day 10. What really happens to your resources?

<details><summary>Answer</summary>

Nothing, unless you connected it to an action group that runs your own automation. Budgets send messages; they do not stop spending.

</details>

3. Your compute spend per hour never goes below 40 units, and peaks at 95. About what size should the savings plan be, and why?

<details><summary>Answer</summary>

At or just below the minimum, about 40 units, after reservations. Commitment above the minimum is wasted in every hour when use drops below it.

</details>

4. Showback shows one team paying for a whole reservation on the day it was bought. What is the fix?

<details><summary>Answer</summary>

Use amortised cost. It spreads the purchase over the term and gives it to the resources that used it.

</details>

5. A subscription has sudden cost jumps that you cannot predict, and no sensible fixed limit. Do you choose a budget or an anomaly alert?

<details><summary>Answer</summary>

An anomaly alert. It learns the subscription's normal pattern and reports changes, without a limit that you set. Keep the budget too, for the monthly maximum.

</details>

## Key takeaways

- **£135K of AetherCorp's £180K overrun was networking.** Transfer and processing charges come from design decisions, so put them in the ADR.
- **Transfer between availability zones has been free since May 2024.** Transfer between regions and internet egress are not. NAT Gateway, Azure Firewall and Private Link add **processing** charges. Check the current prices.
- **Commitments:** reservations (specific, biggest discount, applied first), savings plans (a flexible spend per hour) and Hybrid Benefit (licences; works with both).
- **The cheapest resource is one that is not running.** Use autoshutdown that *deallocates*, scale-to-zero, serverless tiers, and Spot for work that can be interrupted.
- **Budgets warn; they do not stop.** Connect them to action groups and automation, and add anomaly alerts for early warning.
- **A tag policy is deny plus modify plus remediation.** Without remediation, it tags nothing that already exists.
- **Resource Graph finds orphans across the tenant in seconds.** Make the weekly clean-up report boring and automatic.
- **This chapter is the how; [the FinOps chapter](#ea-finops) is the way of working.** Cost per business unit decides whether a bill is "high".

## Next steps

- [Chapter 9 · Operations baseline and hybrid with Azure Arc](#az-ops-hybrid)
- [Chapter 7 · Availability zones, BCDR and composite SLAs](#az-bcdr)

## Sources

- Microsoft Learn: Decide between a savings plan and a reservation. https://learn.microsoft.com/azure/cost-management-billing/savings-plan/decide-between-savings-plan-reservation
- Azure Updates: inter-availability-zone data transfer pricing (May 2024). https://azure.microsoft.com/updates/update-on-interavailability-zone-data-transfer-pricing
- Azure bandwidth (data transfer) pricing. https://azure.microsoft.com/pricing/details/data-transfers/
- Microsoft Learn: Default outbound access in Azure. https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/default-outbound-access
- Microsoft Learn: Azure Hybrid Benefit. https://learn.microsoft.com/azure/virtual-machines/windows/hybrid-use-benefit-licensing
- Microsoft Learn: Cost Management and Billing documentation (budgets, anomaly alerts, exports). https://learn.microsoft.com/azure/cost-management-billing/
- Microsoft Learn: Azure Resource Graph documentation. https://learn.microsoft.com/azure/governance/resource-graph/
- Microsoft Learn: Azure Policy documentation (modify effect, remediation). https://learn.microsoft.com/azure/governance/policy/
- Microsoft Learn: Azure Monitor Logs cost calculations and options. https://learn.microsoft.com/azure/azure-monitor/logs/cost-logs
- Microsoft Learn: Well-Architected Framework, Cost Optimization pillar. https://learn.microsoft.com/azure/well-architected/cost-optimization/
- Microsoft Learn: Cloud Adoption Framework. https://learn.microsoft.com/azure/cloud-adoption-framework/
- Microsoft Learn: Azure Architecture Center. https://learn.microsoft.com/azure/architecture/
- Microsoft Learn: Exam AZ-305 study guide. https://learn.microsoft.com/credentials/certifications/resources/study-guides/az-305
- Bicep documentation. https://learn.microsoft.com/azure/azure-resource-manager/bicep/
- Terraform AzureRM provider. https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs
- FinOps Foundation: FinOps Framework. https://www.finops.org/framework/
- Microsoft Learn: On-demand capacity reservation. https://learn.microsoft.com/azure/virtual-machines/capacity-reservation-overview
