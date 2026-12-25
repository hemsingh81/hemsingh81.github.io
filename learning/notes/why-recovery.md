---
title: Ch 16 · Staying up, with zones, regions and cost
track: Why This Service?
date: 2026-12-25
summary: How much failure a business can accept, and what that costs. RTO and RPO, availability by hand, zones or a second region, the four recovery styles, backup or replica, and what happens step by step when a part fails.
---

"How do you make it highly available?" is asked in almost every architect interview. Many people answer "two regions" and stop. After this page, you start with two numbers from the business, calculate by hand, and choose the cheapest design that keeps the promise.

## Learning objectives

After reading this page, you'll be able to:

- Explain RTO and RPO and turn them into orders and minutes
- Calculate the availability of a chain and of two copies
- Decide between more zones and a second region
- Choose one of the four recovery styles and defend its cost
- Tell a backup from a replica
- Describe step by step what happens when a zone, a region, a service or the cache fails

## In short

**The choice in one sentence:** use three zones for every important system, tested backups for all data, and a second region only if the business can't wait or can't lose the data.

**Not when:** don't build active-active because it sounds safe. Two regions that both take writes bring conflicts, and small teams make mistakes with them.

First come two questions: how long may it be down, and how much data may be lost? A fast answer costs money each month, also in the months without a failure. So the business decides on the numbers, and you show the price of each step. Then you test. A plan that nobody has tried is a hope.

## The story

It's Thursday, 11 o'clock. Divya, the product manager, has a sheet of paper with one line.

"The festival sale starts in six weeks," says Divya. "I want zero downtime and zero data loss. Can you write that down as a requirement?"

"I can write it down," says Arjun. "Seema, do you want to see what it costs?"

"I always want to see that," says Seema from finance.

Arjun draws four boxes. "Box one: we restore from backups in another region. Hours. Box two: the data is already there, but the servers are off. Box three: a small copy runs all the time. Box four: both regions work all the time, and we pay almost everything twice."

"Box four," says Divya.

"Then I have a question. A customer in Kochi and a customer in Delhi buy the last mango box in the same second, in two regions. Who gets it?"

Divya thinks. "The first one."

"The two regions don't know yet who was first," says Arjun.

It's quiet for a moment. Rohan writes something down.

"What do we lose in one hour without the shop on a normal Thursday?" asks Seema.

"About 7,500 orders," says Divya. "Maybe half of them come back later."

"And do the invoices need the same speed as the shop?" asks Arjun.

Divya looks at the paper again. "No," says Divya slowly. "Why did I write one number for everything?"

## What it is

**High availability** means: the system keeps working when a small part fails, such as a server or a zone. **Disaster recovery** (DR) means: you bring the system back after a big failure, such as a region or deleted data.

Think of a shop with three cash desks. If one breaks, people go to the next one. That's high availability. If the building burns, you need another shop and your account books. That's disaster recovery. The comparison stops here: in the cloud, a wrong `DELETE` is copied to all desks in a second. More desks don't help against it.

This diagram shows the target for Mango Basket: three zones for daily failures, and a small second region.

```mermaid
flowchart TB
  U["Customers"] --> FD["Front Door<br/>checks both regions"]
  FD --> A1["Region 1, Central India<br/>app in 3 zones"]
  FD -.-> A2["Region 2, South India<br/>small copy of the app"]
  A1 --> D1["SQL database<br/>zone-redundant"]
  A2 -.-> D2["SQL secondary<br/>readable"]
  D1 --> D2
  A1 --> B1["Files, zone-redundant"]
  B1 --> B2["Copy of the files"]
  D1 --> BK["Backups, locked<br/>separate rights"]
```

- Solid lines are used every day. Dotted lines are used after a failover.
- **Failover** means that the second copy takes over the work. **Failback** is the way home.
- The backups are separate, because neither zones nor regions protect against a mistake.

## Words you need

| Word | Simple meaning |
|---|---|
| RTO | Recovery Time Objective. How long may it be down? |
| RPO | Recovery Point Objective. How many minutes of data may be lost? |
| SLA | The provider's promise. If it's missed, you get credit, not your lost orders |
| SLO | Your own target for your system |
| Availability zone | One or more data centres with their own power, cooling and network |
| Region | A place with several data centres, for example Central India |
| Zone-redundant | The service spreads copies over zones and switches by itself |
| Zonal | The resource sits in one zone that you choose |
| Synchronous copy | The write waits until the copy has it. No loss, but slower |
| Asynchronous copy | The copy follows later. Fast, but the last seconds can be lost |
| Failover group | Azure SQL databases that switch region together behind one name |
| Point-in-time restore | Bring the database back to a chosen minute |
| Runbook | A written list of steps for a bad day |
| Drill | A test of the plan, with a clock |

## The parts and settings

These settings make the difference between "we have a second region" and "we can use it". Values are as of December 2026, and limits change.

| Setting | What it does | What I'd choose for Mango Basket, and why |
|---|---|---|
| Zone redundancy of the app | Spreads instances. App Service needs Premium v2 to v4 and at least 2 instances | On, with 3 or more instances |
| Zone redundancy of Azure SQL | A copy in another zone. Typical failover under 30 seconds, no data loss | On for orders and payments |
| Storage redundancy | LRS: one data centre. ZRS: three zones. GRS and GZRS: also a second region | GZRS for invoices, ZRS for product photos that we can create again |
| Failover group of Azure SQL | Second region with one fixed name for the app | On, and people decide about the failover |
| Backup retention | Azure SQL keeps 7 days by default, up to 35 days | 35 days for payments, long-term copies for the law |
| Immutable vault | Nobody can delete a backup early, not even an admin | On and locked |
| Health probe of Front Door | Checks each region, every 30 seconds by default | A path that tests the app and database, but not each small service |
| Quota in the second region | How many cores you may start there | Asked for before the disaster |
| Infrastructure as code | Builds the same system again | Both regions from the same files |

## The screens you should know

These pictures show where you switch on zones, copies and backups.

<!-- shots:start -->

**Azure SQL.** Failover group with primary and secondary servers.

<img src="shots/sql-failover-group.webp" width="830" height="632" loading="lazy" alt="Azure SQL: Failover group with primary and secondary servers.">

- **READ/WRITE FAILOVER POLICY**: Automatic fails over without a person.
- **Secondary**: copy in another region ready to take over.
- **Failover**: planned switch without data loss.
- **Forced Failover**: switch when primary is gone, may lose data.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/c9d94b3df0f547122ad140ce8567202e6cbf7e44/articles/azure-sql/database/media/failover-group-add-single-database-tutorial/failover-sql-db.png">source</a>, 2020, made smaller. The portal changes over time.</p>

**Cosmos DB.** Replicate data globally page with write and read regions.

<img src="shots/cosmos-global-regions.webp" width="1400" height="359" loading="lazy" alt="Cosmos DB: Replicate data globally page with write and read regions.">

- **Multi-region writes**: users can write in the nearest region.
- **Availability Zone**: copies inside one region survive a zone loss.
- **Service-Managed Failover**: Azure moves writes if the region fails.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/05fe0634c8df2a78d3380856e00c51082219d034/articles/cosmos-db/media/how-to-manage-database-account/replicate-data-globally.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Storage account.** Redundancy page with the replication choices.

<img src="shots/storage-redundancy.webp" width="800" height="391" loading="lazy" alt="Storage account: Redundancy page with the replication choices.">

- **Locally-redundant storage (LRS)**: three copies in one datacenter.
- **Geo-redundant storage (GRS)**: also copies to a second region.
- **Read-access geo-redundant storage (RA-GRS)**: second region can be read.
- **Zone-redundant storage (ZRS)**: copies across zones in one region.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/storage/common/media/redundancy-migration/change-replication-option.png">source</a>, 2024, made smaller. The portal changes over time.</p>

<!-- shots:end -->

## Two numbers from the business: RTO and RPO

RTO looks forward from the failure. RPO looks back.

```mermaid
timeline
    title Region failure at 20.10 on a Sunday
    20.05 : Last data that reached the second region
          : Loss of 5 minutes, this is the RPO that we got
    20.10 : Region 1 stops
    20.16 : Alarm, people decide on failover
    20.25 : Database and app in region 2 take over
    20.30 : Customers can order again
          : 20 minutes without a shop, this is the RTO that we got
```

Never discuss these numbers as minutes only. Turn them into something that the business knows.

- A normal day has 180,000 orders. That's 180,000 ÷ 86,400 = about **2 orders a second**.
- An RPO of 10 minutes means about 1,250 lost orders.
- An RPO of 5 seconds means about 10 lost orders.
- An RTO of one hour means about 7,500 orders that can't be placed.

Then give each part its own number. The shop is more urgent than the reports.

| Part | RTO | RPO | Why |
|---|---|---|---|
| Orders and payment | 30 minutes | Under 1 minute | Money and trust |
| Rider map | 15 minutes | No old data needed | New places come every 5 seconds |
| Invoice PDFs | 1 day | 15 minutes | Can be created again from the order |
| Finance dashboard | 1 day | 1 day | Rebuilt from payments |

## Availability by hand

You need two formulas. For parts that all must work, multiply. For copies where one is enough, multiply the failures.

**First the size of the numbers.** A month of 30 days has 43,200 minutes.

| Target | Down per month | Down per year |
|---|---|---|
| 99.9% | 43 minutes | 8.8 hours |
| 99.95% | 22 minutes | 4.4 hours |
| 99.99% | 4.3 minutes | 53 minutes |
| 99.999% | 26 seconds | 5.3 minutes |

**A chain.** An order needs four parts one after the other. Let's assume 99.99% for the front door, the app and the database, and 99.9% for the message service.

0.9999 × 0.9999 × 0.9999 × 0.999 = 0.9987, so **99.87%**. That's about 56 minutes a month.

The chain is weaker than its weakest part. Now take the message service out of the direct way. The order is saved with an [outbox](#messaging-outbox) (messages are stored in the same database first). Then the chain is 99.97%, about 13 minutes. A better design helped more than a more expensive tier.

**Two copies.** One region reaches 99.87%. Two independent regions fail together only with 0.0013 × 0.0013 = 0.0000017. That looks like 99.9998%. But the front door is still in front of both, with 99.99%. So you never get more than that.

Be honest about this maths. Copies aren't really independent: the same release, the same wrong setting or the same certificate can stop both. The formula also doesn't count the minutes of the failover.

> **Mini-challenge:** the shop calls a coupon service with 99.5% on each order. The rest of the chain has 99.95%. What is the result, and what would you change?

<details><summary>Answer</summary>

0.995 × 0.9995 = 0.9945, so 99.45%. That's about 4 hours a month. The coupon service decides everything. Don't wait for it: use a short timeout, and take the order without the coupon or with the last known rule. Then it's no longer part of the chain.

</details>

## What happens, step by step

Interviewers like this part, because it shows if you've seen a real failure.

**A zone fails.**

1. The load balancer or Front Door sees failed health checks and stops sending traffic there.
2. The zone-redundant database switches to a copy in another zone. Open connections break.
3. The app connects again. Without retries, customers see errors in these seconds.
4. The other two zones carry everything. With 6 instances, 4 are left, and each gets 50% more work. So before the failure, each may be at most about 65% busy.

Nobody has to press a button. But somebody must have planned the spare room.

**A region fails.**

```mermaid
sequenceDiagram
  participant M as Monitoring
  participant S as Suresh, on-call
  participant D as SQL failover group
  participant A as App in region 2
  participant F as Front Door
  M->>S: Orders fell to zero, region 1 errors
  S->>S: Check Service Health, start the runbook
  S->>D: Failover with possible data loss
  D-->>A: Same name now points to region 2
  S->>A: Scale from 2 to 12 instances
  S->>F: Enable region 2, disable region 1
  F-->>S: Traffic arrives, error rate falls
  S->>S: List orders of the last minutes
```

The last step is often forgotten. Some orders were paid, but didn't reach the second region. Compare the list of the payment provider with your orders, and repair the difference.

**One service is down for 30 minutes,** for example payment.

1. The timeout ends the call after a few seconds. No request waits for long.
2. After several failures, a circuit breaker stops new calls for a while.
3. Work that can wait goes to a queue. The customer reads: "We have your order. Payment follows."
4. When the service is back, send the queue slowly. If all callers come at once, it falls again.

**The cache is gone.** All reads go to the database. If the cache answered 90% of 1,200 reads a second, the database saw 120. Now it gets 1,200, ten times more. So limit the number of parallel reads, use a small cache in the app's memory, and test the shop without the cache. See [Redis and caching](#why-redis).

## A failover moves databases, not the whole server

A SQL Server **availability group** keeps copies of chosen databases on other servers. A classic group copies those databases and nothing else. Much of what an application needs lives beside them, in the system databases `master` and `msdb`: logins, server permissions, linked servers, credentials and scheduled jobs. SQL Server 2022 added a contained availability group, which also carries logins and jobs. The advice here is for a classic group.

So the failover works, and the application still fails. A **login** is the server's record of who may connect. A **database user** is linked to it by an internal ID, the SID. If somebody created the login again by hand on the second server, it has a new SID. The user in the copied database points at nothing. This is called an orphaned user. Night jobs, such as cleaning or exports, simply don't run.

The quick "repair" is dangerous: making the application a server administrator hides the broken link and gives it far too much power.

Do this instead:

- Create each SQL login on every copy with the **same SID**. Windows accounts keep their SID by themselves.
- Keep logins, jobs and server settings in scripts, and apply them to every server.
- Put each job on all servers, and let it check first whether this server is the primary.

Compare the servers automatically, for example each night, and alert on a difference. Then run a planned failover. Sign in with the application's account, and check that each job runs once, on the new primary.

## Is backup and restore enough for a move?

The plan "back up on Saturday, restore on Sunday" sounds too simple. It can still be the right plan. Simple plans have few parts that can fail. The question is whether the business can stop writing long enough.

Add up every step, with real measurements.

1. Make the backup.
2. Copy it over the network.
3. Restore it.
4. Check row counts, totals and the main screens.
5. Point the applications to the new server.

Then add time for one failed try and for going back. For illustration, 4 TB over a steady 1 Gbit/s line needs about 9 hours only for the copy. A slower or shared line needs much longer.

Say yes when the business agrees to stop for that time, plus a margin. Test the whole run before the real night, with a clock, on a copy of the real size. A test with a small database tells you little.

Also write the way back. Keep the old server unchanged until the checks pass. Once users write into the new database, going back means moving those new rows too. So decide the last moment to return.

If the stop is too long, copy early and send only the changes afterwards. Replication or an online migration tool can do this. The final stop is then short, but there is more to set up and watch. Choose that extra work only when the business needs it.

## Why this one, and not that one

First the four recovery styles side by side. The names come from AWS, but they fit Azure too.

| | Backup and restore | Pilot light | Warm standby | Active-active |
|---|---|---|---|---|
| Data in region 2 | Copies of backups | Live copy | Live copy | Live copy, often with writes |
| App in region 2 | Nothing | Ready to deploy, but off | Small and running | Full and running |
| Can it answer now? | No | No, first switch on | Yes, with less load | Yes |
| Typical RTO | Hours, up to a day | Tens of minutes | Minutes | Near zero |
| Typical RPO | Age of the last copied backup, often hours | Minutes | Seconds | Near zero, but conflicts |
| You pay for | Storage | Database copy and storage | Database copy and a small app | Almost everything twice, plus work |
| Main danger | Restore was never tested | Quota or image is missing | Scaling fails at the bad moment | Two writes to the same thing |

The times are the typical values that AWS names for each style, not promises. Your own drill gives the real number.

### More zones or a second region?

**For Mango Basket: zones first, for everything.** Zones are within about 100 kilometres of each other. So the database can wait for its second copy, and no data is lost. Azure SQL switches in under 30 seconds. For most services, zone redundancy is a setting, not a project.

A second region is hundreds of kilometres away. Copies follow later, so some seconds can be lost. You also need a second network, second quotas, second releases and a runbook.

What you pay: for zones, mostly some spare room, and with some services a higher price for the copy. For a second region, at least the data copy, and the work of keeping it equal.

**I'd change my mind when** one hour without the shop costs more than a second region for a year. A law that asks for a second place, or a contract with a hard promise, also decides it.

### Pilot light, warm standby or active-active?

**For the shop: warm standby.** The RTO is 30 minutes. Two small instances run in South India all the time. This proves every day that image, settings, rights and network work. Before the festival, we scale the second region up in advance.

Why not pilot light? It's cheaper, but the app must first start in the worst hour of the year. That's when other companies also ask for machines in the same region.

One detail: South India has no availability zones. For some hours in an emergency, that's fine. As a permanent home, it isn't. So the plan needs a way back.

Why not active-active? Reading in two regions is easy. Writing isn't. Stock has one truth. With two writers, you need rules for conflicts, or each customer gets a home region.

**I'd change my mind when** the RTO is under a minute, or users on two continents need short ways. Then I'd split customers by home region. With reads near the user and one place for writes, most systems get what they need.

### Backup or replica?

**Always both. They answer different accidents.**

| Accident | Replica helps? | Backup helps? |
|---|---|---|
| A server, zone or region dies | Yes, fast | Yes, slowly |
| Somebody deletes rows | No. The deletion is copied | Yes, restore to the minute before |
| A bug writes wrong prices for 3 days | No | Yes, with enough days of retention |
| An attacker encrypts data | No | Only if the attacker can't delete the backup |

A replica is for speed. A backup is for the past. Azure SQL writes a log backup about every 10 minutes. So a restore can lose up to about 10 minutes, and for a large database it can take hours. A restore in another region can lose more, because the backups are copied there later.

**I'd change my mind when** the data can be built again from another source, such as a search index. Then I skip the backup, but I measure how long the rebuild takes.

### Automatic or manual failover?

**Between zones: automatic. Between regions: a person decides, and a script does the work.**

Between zones, nothing is lost, so a false alarm costs little. Between regions, a false alarm can lose data and force you to go back later. Microsoft-managed failover for Azure SQL also has a grace period of at least one hour. So don't count on it for an RTO of 30 minutes.

**I'd change my mind when** the second region has no writes of its own, for example a read-only product catalogue. Then Front Door may switch by itself.

### Front Door or DNS for the switch?

**Front Door for a web shop.** The user stays connected to the edge, and the edge picks a healthy region. With DNS (Traffic Manager or Route 53), phones and networks keep the old address until its lifetime ends. With 30 seconds between checks, three more tries and a lifetime of 30 seconds, some users wait a few minutes.

**I'd change my mind when** the traffic isn't HTTP. Then DNS or a global load balancer is the way. More in [The way in](#why-network).

### Reservation, savings plan, Spot or scale to zero?

Staying up costs money, so the same interview often asks how to save.

| Lever | Fits | Doesn't fit |
|---|---|---|
| Turn off, scale to zero | Test systems at night, rare jobs | Base load |
| Right size | Everything. Do it first | – |
| Autoscale | Traffic with peaks | A database that can't shrink |
| Reservation, 1 or 3 years | Steady load of one known type. Up to 72% less, says Microsoft | A system that changes next year |
| Savings plan | Steady spending, but changing machine types | Very uneven load |
| Spot | Work that can stop and start again | The only copy of an API |
| Storage tiers and deleting | Old files and logs | Files that are read each day |

**For Mango Basket:** first delete and shrink, then autoscale, then reserve only the base that runs at 4 in the morning. The order matters. If you reserve first, you fix the waste for three years.

**I'd change my mind when** a move to containers or to another region is planned. Then a savings plan or no commitment is safer than a reservation. More levers are in [cost on Azure](#az-cost).

> **Mini-challenge:** Seema wants to delete the warm standby, because "it wasn't used for 14 months". What do you say?

<details><summary>Answer</summary>

Show the numbers, not the fear. What does one hour without the shop cost, and how long is the RTO without the standby? If the answer is "one day, and that's fine", then delete it. Else, find cheaper ways: smaller instances, read reports from the second database, or test releases there first. And ask when the last drill was. An untested standby isn't worth much.

</details>

## The same job on AWS

The ideas are equal. Names and limits differ.

| Azure | AWS | Same or different |
|---|---|---|
| Availability zone | Availability Zone | Same idea. On AWS, you choose the zone for each subnet |
| Zone-redundant Azure SQL | RDS Multi-AZ, Aurora | RDS typically needs 60 to 120 seconds, Aurora with a replica usually under 60 |
| Failover group | Aurora Global Database | Only for Aurora, not for SQL Server on RDS. Loss typically of seconds, RTO of minutes |
| GRS, GZRS | S3 Cross-Region Replication | On AWS, you choose the target region. With Replication Time Control, 99.9% of objects arrive within 15 minutes |
| Cosmos DB with many regions | DynamoDB global tables | Both can write in several regions |
| Front Door | CloudFront with a second origin, or Global Accelerator | Different products for different traffic |
| Traffic Manager | Route 53 failover routing | DNS on both sides |
| Site Recovery | Elastic Disaster Recovery | Copies servers |
| Azure Backup, immutable vault | AWS Backup, Vault Lock | Same idea |
| Chaos Studio | Fault Injection Service | Breaks things on purpose |

What surprises people from Azure: AWS has no fixed region pairs. You pick the second region for each service. And AWS gives a clear rule for the bad day: use only actions that need no new configuration. Changing a health check switch is safer than creating servers, because creating needs the management part of the cloud.

## When it breaks

| What if... | Look first | Do first | Lasting repair |
|---|---|---|---|
| Many cloud services fail at once? | Service Health, then your own errors by region | Find the shared cause: network, identity, Key Vault, DNS | Fewer shared parts, a second region, a status page outside the region |
| Thousands of functions fail together? | One error message or many? Last release? | Stop the trigger, so messages stay in the queue | Roll back fast, limit parallel runs, dead-letter queue |
| Failover starts, but region 2 has too few cores? | Quota page | Reduce features, ask support | Quota reserved and checked in each drill |
| The app in region 2 can't open secrets? | Key Vault and network rules there | Correct the rights | Same code for both regions, a daily test order in region 2 |
| Messages are missing after the failover? | Which kind of copy Service Bus uses | Send again from the outbox | Geo-Replication copies messages. Metadata Geo-Disaster Recovery doesn't |
| The storage account switched region? | Its redundancy now | Work on. It took about an hour | After an unplanned failover it's LRS. Switch copies on again |
| Rows were deleted by mistake? | Time of the command | Stop the job, restore to a new database | Fewer rights, a checked script, a restore test each month |
| The certificate expired in both regions? | End date | Renew | Automatic renewal and an alarm 30 days before |

## Questions they really ask

### The basics

**RTO or RPO: what is the difference?**

<details><summary>Answer</summary>

RTO is time: how long until customers can work again. RPO is data: how old is the newest data after the recovery. Example: the shop fails at 10:00, is back at 10:30, and has all orders until 9:55. Then we reached an RTO of 30 minutes and an RPO of 5 minutes. The targets come from the business. We only show what each step costs.

</details>

**High availability or disaster recovery?**

<details><summary>Answer</summary>

High availability keeps the system running through small, frequent failures: a server, a zone, a release. It works automatically. Disaster recovery is for rare, big failures: a region, deleted data, an attack. It often needs a decision. You need both, because three zones don't help against a wrong `DELETE`.

</details>

**What does an SLA of 99.99% give you?**

<details><summary>Answer</summary>

A promise with money behind it, for example a credit on the bill. It's not a guarantee that your system reaches 99.99%. Your code, your releases and the chain of services count too. Read the condition: many SLAs need two instances or zones. AWS, for example, promises 99.99% for EC2 across zones, but only 99.5% for a single server.

</details>

**How many zones do you use, and why not two?**

<details><summary>Answer</summary>

Three, if the region has them. With two zones, each must be able to carry 100%, so I pay for 200%. With three zones, two must carry 100%, so I pay for 150%. Some systems also need a majority of copies to decide who is in charge. With three, the majority is still there after one failure.

</details>

**Zone-redundant or zonal: which one do you take?**

<details><summary>Answer</summary>

Zone-redundant when the service offers it. Azure spreads the copies and switches by itself. Zonal means that I put a resource into one zone, for example a VM near its disk. That gives short ways, but no protection. Then I must build a second one in another zone and switch myself.

</details>

### Design it

**How would you make an application highly available on Azure?**

<details><summary>Answer</summary>

Start with the target number. Then: Front Door in front, the app in three zones with at least three instances and no state in memory. A zone-redundant database, cache and Service Bus. Timeouts, retries and circuit breakers for each call. Health checks that find a sick instance. Releases that can go back fast, because releases cause many failures. Then test by switching a zone off.

*Also asked as: "How would you design an Azure application for high availability?"*

</details>

**And on AWS?**

<details><summary>Answer</summary>

The same picture with other names. Route 53 and CloudFront, a load balancer over three zones, ECS tasks or an Auto Scaling group in all of them. Aurora or RDS with Multi-AZ, ElastiCache with a replica, SQS and S3, which cover several zones by themselves. For a zonal NAT gateway, one per zone. The whole way is in [AWS for people who know Azure](#why-aws).

</details>

**How do you design disaster recovery for a company application?**

<details><summary>Answer</summary>

In five steps. First, RTO and RPO for each part, signed by the business. Second, the cheapest recovery style that fits. Third, copies: database, files, secrets, images and the code for the infrastructure. Fourth, the switch: who decides, which script, how users get there. Fifth, a drill twice a year with a clock. The measured time is the real RTO.

</details>

**How do you design disaster recovery in Azure across two regions?**
<details><summary>Answer</summary>

I get the RTO and RPO from the business first, and then run a small copy of the application in a second region. An Azure SQL failover group copies the data there, and Front Door sends the users to the healthy region.

This is active-passive. Active-active means that both regions work all the time. It's faster, but two places that write need rules for conflicts. So I take it only when the RTO is near zero.

Files, secrets, images and network must be in the second region too, built from the same code. The limit: the copy is some seconds behind, so the last orders can be missing. We practise the switch twice a year with a clock.

*Also asked as: "How do you design multi-region disaster recovery?"*

</details>

**What happens if a whole region becomes unavailable? How do users get redirected?**

<details><summary>Answer</summary>

Front Door or Route 53 sees failed health checks. For a warm standby, a person confirms, and a script switches the database, scales the app and opens the traffic. Users keep the same address. Some lose their session. Orders from the last seconds may be missing, so we compare with the payment provider. Without a second region, we wait, or we restore from copied backups, which takes hours.

</details>

**How do you keep the data in two regions equal?**

<details><summary>Answer</summary>

One region writes, the other follows. Azure SQL does it with a failover group, Aurora with a global database. Both copy asynchronously, because waiting for hundreds of kilometres would slow each write. Cosmos DB offers a choice. With strong consistency, the RPO is 0, but writes wait. With session consistency, Microsoft states an RPO under 15 minutes for the loss of a region.

</details>

**One region gets much more traffic than the others. How do you scale?**

<details><summary>Answer</summary>

Each region is a full unit with its own app, cache and read copy. So the busy region scales alone. First cache more at the edge. Then raise the maximum of its autoscale rule and check quotas. If one region is full, Front Door can send a part to the next region by weight. The limit is the shared database. If all writes go there, split the data by region.

</details>

**What is an Azure landing zone?**

<details><summary>Answer</summary>

The prepared ground before the first app moves in. A platform landing zone holds the shared parts: identity, network, logs, policies. A workload landing zone is the area for one app, normally its own subscriptions, inside these rules. So each team starts with the right network, rights and budget alarms. On AWS, Control Tower with Organizations does a similar job. More in [hierarchy and landing zones](#az-hierarchy-alz).

</details>

### When it fails

**All Azure services in the region have problems. How do you recover and handle errors well?**

<details><summary>Answer</summary>

First customers, then causes. Confirm in Service Health that it's the platform. Tell customers on a status page that doesn't run in the same region. Switch off extras such as recommendations. Keep orders in the queue if possible. Then decide about failover, by the runbook and a time limit, for example 15 minutes. After it, process the queue slowly and compare the data.

</details>

**A large failure, and nobody knows the cause. How do you find it fast?**

<details><summary>Answer</summary>

Ask what changed: release, setting, certificate, traffic. If a release was in the last hour, go back first and search later. Then group the errors. A thousand errors with one text have one cause. Look at shared parts: identity, Key Vault, DNS, database. One person leads, one writes the times down. The deep search for the cause comes when customers can order again.

</details>

**A downstream service is unavailable for 30 minutes. What should your application do?**

<details><summary>Answer</summary>

Fail fast and keep the rest alive. Short timeout, two or three retries with growing breaks, then a circuit breaker. If the work can wait, put it into a queue with a long enough lifetime. If it can't, show a simple answer: an old price list, or "pay on delivery". When the service returns, send slowly. The customer should lose a feature, not the shop.

</details>

**How do you handle a service failure, so that the system continues working?**
<details><summary>Answer</summary>

Each service runs in at least two copies, so a health check can take a dead one out. If the whole service is down, callers stop after a short timeout, a circuit breaker ends the calls, and users get a simpler answer.

Short errors get two or three retries with growing pauses. Work that can wait goes to a queue, and the service does it when it's back. For the rest I plan what the user sees: the last known price, or a page without recommendations.

For each service I ask before: what does the customer lose if it's gone? The limit: some parts can't be replaced, such as the order database. Those need copies in other zones.

*Also asked as: "One service goes down, and the system must continue working. How do you design it?" · "How do you handle service failure?" · "What do you do if a service fails?" · "A service fails. What happens?" · "What if a service fails?"*

</details>

**What happens when the database is unavailable?**
<details><summary>Answer</summary>

The application waits only a short time, tries again a few times, and then shows a clear message, not a white page. Meanwhile the database switches to its copy in another zone, and the application connects again by itself.

Such a switch usually takes seconds, so retries hide most of it. If it takes longer, product pages can come from the cache. New orders wait in a queue only if the business agrees, and the customer reads "received", not "confirmed".

I test this before going live: I start a failover in the test system and watch what users see. The limit: a copy doesn't help if somebody deleted the data. For that I need a backup.

*Also asked as: "What if the database is unavailable during the test of a moved application?"*

</details>

**What happens if a network connection fails between two parts?**
<details><summary>Answer</summary>

The caller stops after a short timeout and tries again two or three times, with growing pauses. If it still fails, a circuit breaker stops the calls for a while, and work that can wait stays in a queue.

The hard case is a lost answer. The other side may have done the work, but I don't know it. So each request carries a unique key, and a second try doesn't take the money twice.

If the line to the office breaks, the queue holds the work until it's back. The limit: retries only help against short errors. A wrong firewall rule or a wrong DNS entry stays wrong, so an alert must go to a person.

*Also asked as: "What if the network connection fails?"*

</details>

**Does a queue help when the region fails?**

<details><summary>Answer</summary>

Only if its messages are in the other region too. Service Bus Geo-Replication in the Premium tier copies messages. The older Metadata Geo-Disaster Recovery copies only names and settings. So I keep an outbox in the database. The database is copied anyway, and the messages can be sent again. Receivers must accept the same message twice.

</details>

**How do you test a recovery plan without hurting customers?**

<details><summary>Answer</summary>

In small steps. Each month, restore one backup to a new database and count the rows. Each quarter, switch one zone off in the test system. Twice a year, do a planned failover on a quiet morning, because a planned one loses no data. Chaos Studio or AWS Fault Injection Service can break parts on purpose. Write down each surprise and repair it.

</details>

**What protects you against ransomware?**

<details><summary>Answer</summary>

A backup that the attacker can't reach. So: an immutable, locked vault, other admin rights than in production, and a second person for dangerous actions. Keep enough days, because attackers often wait before they strike. Replicas don't help, because they copy the encrypted data. And test the restore into a clean environment. Rights and alarms are in [Identity](#why-identity).

</details>

### Cost

**How do you control cloud costs?**

<details><summary>Answer</summary>

Make them visible first: tags for team and system, budgets with alarms, one owner for each cost. Then delete unused things, choose the right size, and scale with the load. Then reservations or a savings plan for the steady base. Keep an eye on logs, data transfer between regions and NAT. I talk about cost per order. If orders double and cost grows by half, that's good news.

</details>

**What does the second region really cost?**

<details><summary>Answer</summary>

More than the machines. There's the database copy, storage, data transfer between regions, and a small app. Then the work: each release goes to two places, each new service needs a recovery plan, and drills take days. In a pilot light, the database copy is usually the largest part. In active-active, it's the time of good people.

</details>

**Do test systems need zones and a second region?**

<details><summary>Answer</summary>

Normally no. One zone, small sizes, off at night. But one test system must look like production, zones and failover included. Otherwise you test the switch for the first time on real customers. We can create it from code before a drill and delete it on the same day.

</details>

## Say it in an interview

**1. "Would you use two regions?"**

> "Only if the numbers ask for it. I start with RTO and RPO for each part. For most systems, three zones are enough. The copies are near, so the database loses nothing and switches in under a minute. A second region protects against a rare, big failure, but it costs money and work every month. For a shop with 180,000 orders a day, one hour is about 7,500 orders. There I'd take a warm standby: live copy of the database and a small app that always runs. I wouldn't take active-active, because stock has only one truth. I'd change my mind if the RTO were under a minute."

Put your own example here: a system where you talked with the business about its real RTO.

**2. "Isn't replication enough? Why do we need backups?"**

> "They protect against different accidents. A replica helps when a machine, a zone or a region dies. It has the newest data and takes over fast. But it copies mistakes too. If somebody deletes the price table, the replica deletes it as well, a second later. Only a backup brings back the state from before. So I use both. For payments, I keep 35 days of point-in-time restore, and copies that nobody can delete. And I don't trust a backup that was never restored. We restore one each month, count the rows and write down the time. This time is part of our real RTO."

Put your own example here: a restore that you did or tested, and how long it took.

**3. "How do you calculate the availability of your system?"**

> "I draw the way of one order and multiply the parts that must all work. Three parts with 99.99% and one with 99.9% give about 99.87%. That's 56 minutes a month. Then I look for the weakest part. Often I don't buy a higher tier. I take the part out of the direct way, for example with an outbox and a queue. Then the same system reaches about 99.97%. For two copies, I multiply the failures, but I don't believe the many nines. The same release or certificate can stop both copies. So I also measure the real value each month."

Put your own example here: a dependency that you made optional for the user.

## Check your understanding

**1. The business wants an RPO of 5 minutes and an RTO of 8 hours for the invoice archive. Which style?**

<details><summary>Answer</summary>

Data must be fresh, but time isn't urgent. So copy the data all the time, and keep the app off: a pilot light. Files with geo-copy and a database copy or log backups in the second region.

Check that the copy really is faster than 5 minutes, because normal geo-storage has no such promise. Geo priority replication has one, but only for 15 minutes: block blobs lag 15 minutes or less for 99% of the month. So for 5 minutes, measure it yourself.

</details>

**2. The app runs in three zones with 6 instances, all at 80% CPU. A zone fails. What happens?**

<details><summary>Answer</summary>

4 instances must do the work of 6. 80 × 6 ÷ 4 = 120%. They can't. The app gets slow, health checks fail, and more instances are taken out. So plan at most about 60% on a normal peak, or 9 instances.

</details>

**3. A developer ran an `UPDATE` without `WHERE` on the customers table at 14:05. There is a failover group. Do you fail over?**

<details><summary>Answer</summary>

No. The second region has the same wrong data. Stop the jobs that write. Restore the database to 14:04 under a new name, copy the table back, and check changes since then. Failover would only add a second problem.

</details>

**4. Front Door shows region 1 as healthy, but nobody can order. How can this be?**

<details><summary>Answer</summary>

The health path is too simple. It answers "200" as long as the web server runs. Use a path that also tests the database. But don't test every small service there, or a broken coupon service makes the whole region look dead. An alarm on "orders per minute" finds such failures too.

</details>

**5. Two designs have the same RTO. One needs autoscale in the second region, the other has full size all the time. Which one is safer?**

<details><summary>Answer</summary>

Full size. In a big failure, many companies ask for machines in the same region, and scaling can be slow. The price is higher. A middle way: enough instances for the normal load, and autoscale only for the peak.

</details>

## Key takeaways

- Start with **RTO and RPO from the business**, for each part. Turn them into orders.
- Chain: multiply. Two copies: multiply the failures. Then don't trust the last nines.
- **Zones** for daily failures, **a second region** for big ones, **backups** for mistakes.
- Warm standby is the best middle way for many shops. Active-active needs a rule for each conflict.
- Between regions, a person decides and a script works.
- **An untested plan is a hope.** The measured time is your real RTO.

## What next?

- [Zones, recovery and composite SLAs](#az-bcdr): the longer version with a drill
- [Monitoring and releases](#why-monitor): find the failure before the customer
- [The way in](#why-network): how traffic moves to another region
- [Design questions](#why-architecture): resilience inside the application

## Sources

- Microsoft Learn, [Availability zones](https://learn.microsoft.com/en-us/azure/reliability/availability-zones-overview): distance, zone-redundant and zonal
- Microsoft Learn, [Region pairs](https://learn.microsoft.com/en-us/azure/reliability/regions-paired) and [list of regions](https://learn.microsoft.com/en-us/azure/reliability/regions-list): Central India and South India, which regions have zones
- Microsoft Learn, [Business continuity for Azure SQL](https://learn.microsoft.com/en-us/azure/azure-sql/database/business-continuity-high-availability-disaster-recover-hadr-overview): under 30 and 60 seconds, log backups about every 10 minutes
- Microsoft Learn, [Failover groups](https://learn.microsoft.com/en-us/azure/azure-sql/database/failover-group-sql-db) and [automated backups](https://learn.microsoft.com/en-us/azure/azure-sql/database/automated-backups-overview): grace period of one hour, 7 to 35 days
- Microsoft Learn, [Storage redundancy](https://learn.microsoft.com/en-us/azure/storage/common/storage-redundancy) and [unplanned failover](https://learn.microsoft.com/en-us/azure/storage/common/storage-failover-customer-managed-unplanned): kinds of copies, about one hour, LRS afterwards. [Geo priority replication](https://learn.microsoft.com/en-us/azure/storage/common/storage-redundancy-priority-replication): 15 minutes, 99% of the month
- Microsoft Learn, [App Service reliability](https://learn.microsoft.com/en-us/azure/reliability/reliability-app-service), [Service Bus reliability](https://learn.microsoft.com/en-us/azure/reliability/reliability-service-bus), [Cosmos DB availability](https://learn.microsoft.com/en-us/azure/cosmos-db/high-availability)
- Microsoft Learn, [Front Door health probes](https://learn.microsoft.com/en-us/azure/frontdoor/health-probes) and [Traffic Manager monitoring](https://learn.microsoft.com/en-us/azure/traffic-manager/traffic-manager-monitoring): 30 seconds, number of tries
- Microsoft Learn, [Multi-region design](https://learn.microsoft.com/en-us/azure/well-architected/reliability/highly-available-multi-region-design), [reliability targets](https://learn.microsoft.com/en-us/azure/well-architected/reliability/metrics), [redundancy, replication and backup](https://learn.microsoft.com/en-us/azure/reliability/concept-redundancy-replication-backup)
- Microsoft Learn, [Immutable vault](https://learn.microsoft.com/en-us/azure/backup/backup-azure-immutable-vault-concept), [Landing zones](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/), [Reservations](https://learn.microsoft.com/en-us/azure/cost-management-billing/reservations/save-compute-costs-reservations): up to 72%
- AWS, [Recovery options in the cloud](https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html): the four styles, manual start of a failover. [Typical times of each style](https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_planning_for_recovery_disaster_recovery.html)
- AWS, [Availability with redundancy](https://docs.aws.amazon.com/whitepapers/latest/availability-and-beyond-improving-resilience/availability-with-redundancy.html): the formula
- AWS, [RDS failover](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZ.Failover.html), [Aurora availability](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Concepts.AuroraHighAvailability.html), [Aurora Global Database](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-global-database-disaster-recovery.html), [S3 Replication Time Control](https://docs.aws.amazon.com/AmazonS3/latest/userguide/replication-time-control.html), [EC2 service level](https://aws.amazon.com/compute/sla/)
- The numbers of Mango Basket and the example percentages in the maths are numbers of the story.
- Microsoft Learn, [Contained availability groups](https://learn.microsoft.com/en-us/sql/database-engine/availability-groups/windows/contained-availability-groups-overview): logins and jobs inside the group
