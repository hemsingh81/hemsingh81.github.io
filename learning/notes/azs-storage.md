---
title: Chapter 3 · Storage accounts and managed disks
track: Azure Services Field Guide
date: 2026-12-02
summary: How HorizonCloud chooses, configures and hardens Azure storage, covering the storage account itself, Blob Storage with its Hot, Cool, Cold and Archive tiers, lifecycle rules, immutable WORM storage and SAS versus Entra RBAC, Azure Files over SMB and NFS with Azure File Sync, Queue Storage versus Service Bus, Table Storage, and block storage for VMs from Standard HDD to Premium SSD v2, Ultra Disk and Elastic SAN.
---

## In short

Azure storage comes in two shapes, and almost every mistake in this chapter comes from mixing them up.

The first shape is the **storage account**. Think of it as a building with one street address and four shops inside. The address is a DNS name such as `sthorizonlearnproduks.blob.core.windows.net`, and the shops are:

- **Blob Storage**, for files your code reads and writes over HTTPS: videos, images, invoices, backups and data lake files.
- **Azure Files**, for file shares that people and servers mount like a network drive, over SMB or NFS.
- **Queue Storage**, a simple in-tray of small messages for background work.
- **Table Storage**, a cheap key-value store for simple lookups.

Everything inside one account shares the same front door: the same redundancy setting, the same network rules, the same encryption keys and the same way of proving who you are. So you decide those things once per account, and you split work into separate accounts when two workloads need different answers.

The second shape is **block storage for virtual machines**. A **managed disk** is a virtual hard drive that Azure attaches to one VM (or, for shared disks, a few). You choose a disk type by the latency, IOPS and throughput you need: **Standard HDD**, **Standard SSD**, **Premium SSD**, **Premium SSD v2** and **Ultra Disk**. **Elastic SAN** pools block storage across many VMs and AKS clusters, the way a storage area network does in a datacentre.

The decisions that matter most, in one list:

| Decision | Default answer for HorizonCloud |
|---|---|
| Account kind | General-purpose v2 (`StorageV2`), Standard performance. Premium block blob only for small-object, low-latency hot paths. |
| Redundancy | ZRS in production. GZRS when the data must survive a region loss. LRS for dev and for data you can rebuild. |
| Blob tiers | Hot for active data. Cool after 30 days, Cold after 90 and Archive after 180, **driven by lifecycle rules**, never by hand. |
| Who can read data | Microsoft Entra ID with RBAC data roles and managed identities. Shared Key access turned off. User delegation SAS for the rare case that needs a link. |
| Network | Public network access disabled; Private Endpoints per sub-resource (blob, file, queue, table, dfs). |
| Records you must keep | Immutable (WORM) storage with a time-based retention policy, locked only after a test. |
| VM disks | Premium SSD for OS disks. Premium SSD v2 for most data disks. Ultra Disk only for the very top latency tier. |

Two rules are worth memorising before you read further. **Premium SSD v2 cannot be an OS disk.** And every blob tier below Hot has a **minimum stay**: 30 days for Cool, 90 for Cold and 180 for Archive. Move or delete a blob earlier and you pay for the rest of the period anyway.

> 🔗 **Deep dive:** this chapter is the service catalogue. Redundancy maths, zones and recovery objectives live in [Ch 7 · Zones, BCDR and composite SLAs](#az-bcdr), Private Endpoint DNS lives in [Ch 4 · Private endpoints and the DNS trap](#az-private-endpoints-dns), and managed identity internals live in [Ch 4 · Managed identities and Key Vault](#sec-managed-identity).

## The business problem

Monday, 09:30, the meeting room in Manchester. Jeevan's first slide is one bar chart, and one bar is twice as tall as it was a month ago. "This," he says, tapping it, "is mostly videos nobody has opened since the day they were uploaded." Across the table, Sanika has a browser open at a plain URL that plays a paid course video with no sign-in at all. She turns her laptop round and says nothing.

It is **month 3** at HorizonCloud. Horizon Learn, the video-learning product, went live six weeks ago. Horizon Shop has been taking orders since month 1. The finance team has just been told by its auditors what records it must keep, and for how long.

Pushpa Hardikar, the CEO, opens the Monday review with three slides from Jeevan Pawaskar, the FinOps analyst.

The first slide is the storage bill. It has doubled in a month and is now the third-largest line on the Azure invoice. Jeevan traced almost all of it to one storage account, `sthorizonlearn01`. It holds every raw lecture video that instructors upload, every transcoded rendition the player streams, and every thumbnail. All of it sits in the **Hot** tier. The raw uploads are read exactly once, by the transcoder, in the first hour of their life. After that nobody touches them, but they are billed as if someone might read them every minute.

The second slide is a finding from Sanika Barve, the security engineer. `sthorizonlearn01` was created by Mangesh Ingle on day 2 of the Learn build. He needed somewhere to put videos, the portal offered a storage account, and he took the defaults that worked fastest at the time:

- The container that holds the transcoded videos allows anonymous public read access, so that the web player could fetch files without a token.
- The web app connects with the **account key**, which sits in an app setting. Anyone who can read the app's configuration can read, change or delete everything in the account.
- The account accepts traffic from any network.

Mangesh is not at fault. HorizonCloud had no storage standard in month 1, and every choice he made did work. But the account key is the master key to the whole building, and it has already been pasted into two developer laptops and a build pipeline log.

The third slide is from the finance team. The auditors want Horizon Shop's invoices and payment receipts kept for a fixed number of years (the finance team works with seven; the exact period is a legal question for your own auditors). They also want proof that nobody, including an administrator, could have altered or deleted them during that time. Today those PDFs sit in an ordinary container. Any engineer with Contributor rights could delete them.

Kaustubh Dhavale, the CTO, adds two more problems from the engineering backlog:

1. The Horizon Learn content team still works from a file server in the Manchester office. Course scripts, slide decks and raw footage live on a Windows share. The team wants to keep their mapped drive, but the server's disks are failing and nobody wants to buy a new one.
2. The video transcoding farm runs on Azure VMs. Each VM writes scratch files to a data disk, and the jobs have started to slow down at peak. Mangesh tried to fix this by moving the VMs' OS disks to Premium SSD v2, which the portal refused.

Rasika Patwardhan, the cloud platform lead, owns the HorizonCloud service standards. She asks you, the new principal architect, to write the storage standard and to fix these five problems with it. By the end of this chapter you will have:

- a storage account baseline that every new account must meet;
- a tiering and lifecycle design that cuts the Learn storage bill without deleting anything the business needs;
- immutable storage for the Shop invoices;
- a hybrid file share for the content team;
- the right queue for each kind of background job;
- a cheap lookup table for certificate verification;
- a disk standard for every VM and an answer to whether HorizonCloud needs Elastic SAN.

Here is the shape of the estate you are designing towards.

```mermaid
flowchart LR
    subgraph learn["Horizon Learn"]
        LA["App Service<br/>learn web app"]
        TF["Virtual Machines<br/>transcoding farm"]
    end
    subgraph shop["Horizon Shop"]
        SA["Azure Container Apps<br/>shop API"]
    end
    subgraph data["Storage accounts, one per purpose"]
        SV["Blob Storage<br/>videos with lifecycle tiers"]
        SI["Blob Storage<br/>invoices under WORM"]
        SF["Azure Files<br/>content team share"]
        SQ["Queue Storage<br/>thumbnail jobs"]
        ST["Table Storage<br/>certificate lookup"]
    end
    MD["Managed disks<br/>Premium SSD and Premium SSD v2"]
    LA --> SV
    LA --> ST
    TF --> MD
    TF --> SV
    TF --> SQ
    SA --> SI
    OFF["Manchester office<br/>file server with File Sync"] --> SF
```

## The storage account: the foundation under every service

Before you can choose between Blob, Files, Queue and Table, you have to understand the container they all live in. Most of the settings that matter for security, resilience and cost belong to the **account**, not to the individual service.

### What an account is

**In plain English:** a storage account is a named home for your data in one region. Its name becomes the web address of everything inside it, and its settings apply to everything inside it.

**The everyday analogy:** a block of flats with one street address. Blob, file, queue and table are flats with their own door numbers, but the postcode, the security desk and the fire rules are shared by the whole building. Where the analogy breaks: you can't move a flat to another building. To change an account's region, or a setting that is fixed at creation, you copy the data into a new account.

A storage account is a named, regional resource that gives you a unique namespace in Azure. The account name becomes part of every endpoint:

| Service | Endpoint shape |
|---|---|
| Blob Storage | `https://<account>.blob.core.windows.net` |
| Data Lake Storage (hierarchical namespace) | `https://<account>.dfs.core.windows.net` |
| Azure Files | `https://<account>.file.core.windows.net` |
| Queue Storage | `https://<account>.queue.core.windows.net` |
| Table Storage | `https://<account>.table.core.windows.net` |
| Static website | `https://<account>.<zone>.web.core.windows.net` |

Account names are globally unique, 3 to 24 characters, lower-case letters and digits only. That is why HorizonCloud's naming standard drops the hyphens for storage: `sthorizonlearnproduks`, not `st-horizon-learn-prod-uks`.

There are a few **account kinds**. You will meet these in practice:

- **General-purpose v2** (`StorageV2`, Standard performance). The default. It supports all four services and all the blob tiers. Use it unless you have a specific reason not to.
- **Premium block blobs** (`BlockBlobStorage`). Blobs on SSD, with lower and more consistent latency for small objects and high transaction rates. No Cool, Cold or Archive tiers in the account itself.
- **Premium file shares** (`FileStorage`). SSD-backed Azure Files, and the account kind you need for NFS file shares.
- **Premium page blobs.** Rare today; managed disks have replaced most uses.

Older kinds (general-purpose v1 and the legacy blob storage account) still exist in old estates. Upgrade them to general-purpose v2; it is an in-place change, though it can change your transaction pricing, so check the current docs before a large estate moves.

> **Boundary check:** an account is a security and settings boundary, not a performance guarantee. Each account has scalability targets for requests and bandwidth, and a very busy workload can be throttled with "server busy" errors that slow its neighbours too. Check the current targets before you put a hot workload in a shared account.

**Edge cases and exceptions:**

- **Names are global.** Account names are unique across every Azure customer, so the name in your plan may already be taken. Keep a suffix rule in the naming standard, and create accounts from IaC, not by hand.
- **Some settings are decided once.** Infrastructure encryption is set at creation, and hierarchical namespace can't be turned off once on. Put them in the template on day one, not in the portal on day 90.
- **No region move.** There's no in-place move to another region. Plan a copy with AzCopy or object replication, plus a cut-over of every client's endpoint.

### Redundancy: how many copies, and where

**In plain English:** redundancy is how many copies Azure keeps and how far apart they are. Further apart costs more and survives bigger disasters, but copies in another region always lag slightly behind.

Every account keeps several copies of your data. You choose where those copies live. The options, from the verified facts for this track:

| Option | What it does | Designed durability |
|---|---|---|
| **LRS** | 3 copies in one datacentre | 11 nines |
| **ZRS** | Copies spread across 3 or more availability zones in the region | 12 nines |
| **GRS** and **RA-GRS** | LRS in the primary region plus an asynchronous LRS copy in the paired region | 16 nines |
| **GZRS** and **RA-GZRS** | ZRS in the primary plus an asynchronous LRS copy in the secondary region | 16 nines |

A few rules sit underneath that table:

- The **RA-** options let you **read** from the secondary at any time, with a read SLA of 99.99%. Without RA, the secondary is only reachable after a failover.
- Geo-replication is **asynchronous**. When the primary region fails, the last few minutes of writes may not have reached the secondary. **Geo priority replication** narrows that gap for block blobs to an RPO of 15 minutes or less.
- **Azure Files does not support RA-GRS or RA-GZRS.** The **Archive tier does not support ZRS, GZRS or RA-GZRS.** Both of these catch people out in design reviews.

**The everyday analogy:** LRS is three copies of a document in one filing cabinet. ZRS is three copies in three different buildings on the same campus. GRS adds a copy posted to a branch office in another city; the post takes a while, so the branch copy is always slightly behind.

Where the analogy breaks: you can phone a branch office and check its copy. Azure's secondary is invisible until a failover, unless you pay for RA- read access, and the failover itself is a decision someone has to take, knowing the last few minutes of post may still be in transit.

```mermaid
flowchart TB
    Q1{"Can you rebuild<br/>this data from elsewhere?"}
    Q2{"Must it survive the loss<br/>of a whole region?"}
    Q3{"Must the app read from<br/>the secondary before failover?"}
    LRS["LRS<br/>dev, test, scratch, caches"]
    ZRS["ZRS<br/>production default"]
    GZRS["GZRS<br/>regional DR, failover only"]
    RAGZRS["RA-GZRS<br/>read from secondary at any time"]
    Q1 -->|"Yes"| LRS
    Q1 -->|"No"| Q2
    Q2 -->|"No"| ZRS
    Q2 -->|"Yes"| Q3
    Q3 -->|"No"| GZRS
    Q3 -->|"Yes"| RAGZRS
```

HorizonCloud's standard follows that tree. Production accounts default to **ZRS**. Accounts whose loss would stop the business, such as the invoice archive, use **GZRS**. Transcoder scratch space and dev accounts use **LRS**. Note that some Azure regions have no availability zones and no paired region; check both before you promise a customer a recovery objective.

**A worked example: the afternoon UK South goes dark.** Suppose, illustratively, the invoice archive's region has a major outage at 14:00. The account is GZRS. Its **Last Sync Time** reads 13:52: everything written before then is safe in the secondary, and invoices written in the last eight minutes may not be. Rasika's runbook asks three questions before anyone presses failover. Can the Shop wait for the region to recover instead? Can those eight minutes of invoices be regenerated from the orders database? And who signs off the loss? Only then does she start a customer-managed failover. Afterwards, the account usually runs without geo-redundancy in its new primary until you re-enable it, so the runbook's last step is to restore it. Check the current docs for how each failover type leaves the account.

> **Boundary check:** redundancy protects against broken hardware, a lost zone or a lost region. It doesn't protect against you. A deleted or overwritten blob is deleted or overwritten in every copy within seconds. That's what soft delete, versioning, immutability and backups are for.

**Edge cases and exceptions:**

- **The secondary is the paired region, not your DR region.** UK South's pair is UK West, but HorizonCloud's DR region is West Europe. A West Europe stamp would read a UK West copy across regions. If you need the copy in West Europe, use object replication to an account there.
- **Changing redundancy takes time.** Some conversions are live migrations that can run for hours or days; others need a copy. Check the current conversion table before promising a date.
- **GZRS and Archive don't mix.** That's why the Learn media account is GRS and the invoice archive, which is GZRS, never uses the Archive tier.

> 🔗 **Deep dive:** the full redundancy decision, Last Sync Time, customer-managed failover and how RPO and RTO drive the design are in [RPO and RTO: two numbers that design everything](#az-bcdr/h-rpo-and-rto-two-numbers-that-design-everything) and the interview answer [Q9 on storage account types and redundancy](#az-interview-tier1/h-q9-which-storage-account-types-and-redundancy-options-are-there-and-how-do-you-choose).

### The account baseline every HorizonCloud account must meet

**In plain English:** the baseline is the short list of settings every account must have before it holds real data, enforced automatically so nobody has to remember.

**The everyday analogy:** building regulations for a new house. Smoke alarms, locks on the doors, certified gas pipes: every house gets them, whatever it's for, and an inspector checks. Azure Policy is the inspector. Where the analogy breaks: a house built before the rules usually stays as it is. Policy can report on old accounts and, for some settings, change them, which can break whatever relied on the old setting.

Rasika's storage standard starts with settings that apply to **every** account, whatever service it hosts. These are enforced with Azure Policy in the landing zone, so a portal click cannot quietly undo them.

| Setting | Baseline value | Why |
|---|---|---|
| Public network access | Disabled (`publicNetworkAccess: Disabled`) | All data-plane traffic arrives through Private Endpoints. |
| Anonymous blob access | Disallowed (`allowBlobPublicAccess: false`) | No container can be made public by mistake. New accounts default to this; set it explicitly anyway. |
| Shared Key authorisation | Disabled (`allowSharedKeyAccess: false`) | Account keys and the SAS tokens signed with them stop working. Identity becomes the only way in. |
| Minimum TLS version | TLS 1.2 | Azure Storage is retiring older TLS versions; check the current docs for the date, but do not wait for it. |
| Secure transfer required | On (`supportsHttpsTrafficOnly: true`) | No plain HTTP. |
| Infrastructure encryption | On for regulated data | A second layer of encryption at rest. It must be set when the account is created. |
| Customer-managed keys | For regulated data | Keys held in Key Vault or Managed HSM, accessed with a user-assigned managed identity. |
| Diagnostic settings | Resource logs to Log Analytics | Who read, wrote and deleted what. |
| Defender for Storage | On, with malware scanning for upload containers | Unusual access alerts and scanning of uploaded files. |
| Resource lock | `CanNotDelete` on production accounts | Stops the account being deleted with a single click. |

Two of those deserve a longer word.

**Disabling Shared Key** is the single biggest security improvement you can make to a storage account, and the one that breaks the most things on the day you do it. Some older tools and SDK patterns still assume an account key. Turn it off in dev first, watch the logs for failed Shared Key requests for a week, fix what breaks, and only then turn it off in production.

**Private Endpoints** are per sub-resource. An account that serves both blobs and queues needs two endpoints, one for `blob` and one for `queue`, each with its own Private DNS zone (`privatelink.blob.core.windows.net`, `privatelink.queue.core.windows.net` and so on). If you add a Data Lake workload later you also need a `dfs` endpoint. Forget one and that service quietly fails to resolve from inside the VNet.

> **Watch out!** Disabling public network access also blocks the Azure portal's data browser from your laptop, unless your laptop reaches the account through the private network. Platform teams often discover this the hard way during an incident. Plan a jump host or a VPN route for operators before you need one.

> **Boundary check:** the baseline closes the common doors: anonymous reads, account keys, public networks. It doesn't decide who *inside* may read which container. A managed identity with Storage Blob Data Contributor on the whole account can still read every container, so scope data roles to the container.

**Edge cases and exceptions:**

- **Functions host storage uses a key by default.** Many Function Apps connect to their own storage with a connection string. Switch them to an identity-based connection before you turn Shared Key off on that account, or the app won't start.
- **Use `CanNotDelete`, not `ReadOnly`.** A `ReadOnly` lock also blocks operations that are POST requests under the hood, such as listing keys, and breaks tools in surprising ways.
- **Policy that fixes old accounts can break old apps.** A `modify` policy that turns off public network access on an existing account cuts off any client that wasn't on a Private Endpoint yet. Audit first; fix the clients; then enforce.

> 🔗 **Deep dive:** the story of a storage account with a public front door, and how a landing zone prevents it, is in [Week 1: the storage account with a public front door](#az-hierarchy-alz/h-week-1-the-storage-account-with-a-public-front-door).

#### Worked example: one account becomes three

`sthorizonlearn01` held everything because one account was the first thing that worked. Laid out against the baseline, its contents need three different sets of account-wide answers:

| Data | What it needs at account level | New account | Redundancy |
|---|---|---|---|
| Learn videos, raw and transcoded | Blob tiers down to Archive; Front Door Private Link origin; transcoder identity | `sthorizonlearnproduks` | GRS, because Archive can't use ZRS or GZRS |
| Content team files | Premium file storage, SMB with Kerberos, File Sync | `sthorizoncontentproduks` | ZRS (Premium) |
| Shop invoices and receipts | Version-level immutability; must survive a region; no tiering needed | `sthorizonshopinvproduks` | GZRS |

Each row disagrees with the others on something only the account can set: kind, redundancy, or who may hold a role on it. That's the test for splitting. "Different team" alone isn't a reason; "different account-wide answer" is.

> **Mini-challenge:** Mangesh asks a fair question: "The invoice account is GZRS, with 16 nines of durability. Why do we also need immutability and soft delete?" What do you tell him?
>
> <details><summary>Answer</summary>
>
> Durability is about Azure losing your data: disks failing, a zone or a region going down. Sixteen nines makes that vanishingly unlikely. It does nothing about **people** losing your data. A script that deletes the `invoices` container, or an attacker with a stolen identity, deletes every copy in every region within seconds, faithfully replicated. Immutability stops the delete happening at all while retention runs; soft delete and versioning give you a way back for everything else. The auditors asked for proof that nobody **could** have altered the invoices, and only immutability gives that.
>
> </details>

## The storage services

### Azure Blob Storage

#### What it is and the problem it solves

**In plain English:** Blob Storage keeps files of any kind, each at its own web address. You pay for how much you store and how often you touch it, and you can push rarely used files onto cheaper, slower shelves.

Blob Storage is Azure's **object store**. A blob is a file plus some metadata, stored in a **container**, inside an account. You read and write it over HTTPS with a URL. There are no folders in the classic flat namespace; a name like `courses/azure-101/lesson-3/1080p.mp4` is a single string, and the slashes are just characters that tools display as folders.

**The everyday analogy:** a self-storage warehouse. You rent units (containers), put boxes in them (blobs), and label each box. The warehouse does not care what is in the box. It charges you for floor space and for every time someone opens the door. And, crucially, it offers cheaper floors further from the loading bay if you promise not to visit very often.

Where the analogy breaks: in a real warehouse the far floors take longer to reach. Cool and Cold answer just as fast as Hot. Only Archive is genuinely far away, and fetching from it takes hours.

There are three blob types:

- **Block blobs**, for almost everything: documents, images, videos, backups and data lake files. Large uploads are split into blocks and committed together.
- **Append blobs**, optimised for appending to the end, such as logs.
- **Page blobs**, random-access 512-byte pages. Managed disks are built on them; you rarely create one directly.

**Access tiers** are the "floors" of the warehouse. They trade storage cost against access cost and latency:

| Tier | Minimum stay | Read latency | Typical use |
|---|---|---|---|
| **Hot** | None | Milliseconds | Data read or written often |
| **Cool** | **30 days** | Milliseconds | Data read now and then, kept at least a month |
| **Cold** | **90 days** | Milliseconds | Data read rarely, kept at least three months |
| **Archive** | **180 days** | **Hours**. Offline until rehydrated | Data you must keep but almost never read |

The minimum stay is the part people forget. If you move a blob to Cool and delete it, or move it to another tier, after 10 days, you are charged an **early deletion** fee for the remaining 20 days. Archive is different in kind, not just in degree: an archived blob is **offline**. You cannot read it until you **rehydrate** it, either by changing its tier back to Hot, Cool or Cold or by copying it to an online tier. Rehydration takes hours; a high-priority option is faster for smaller blobs. Check the current docs for the exact time targets before you put a number in a runbook.

Beyond the tiers, Blob Storage has a set of features that turn it from a bucket into a platform:

- **Soft delete** for blobs and containers, which keeps deleted data recoverable for a set number of days.
- **Versioning**, which keeps a previous version every time a blob is overwritten.
- **Point-in-time restore** for block blobs, which rolls a container back to an earlier moment.
- **Change feed**, an ordered log of every create, update and delete.
- **Lifecycle management**, which moves or deletes blobs by rule.
- **Immutable storage**, which makes blobs write-once, read-many (WORM) for a period you choose.
- **Object replication**, which copies block blobs asynchronously between accounts, for example to a second region.
- **Blob index tags**, key-value tags you can query across a whole account.
- **Hierarchical namespace** (Data Lake Storage), which adds real directories, atomic renames and POSIX-style ACLs for analytics engines.
- **SFTP** and **NFS 3.0** endpoints for workloads that cannot speak HTTPS.

#### When to use it and when not

Use Blob Storage when:

- your code stores and retrieves whole files by name: user uploads, media, documents, exports and backups;
- you serve static content through a CDN or Azure Front Door;
- you are building a data lake (turn on hierarchical namespace at creation; you cannot turn it off later);
- you need cheap long-term retention with tiers, or regulator-grade WORM retention.

Do not use it when:

- many machines need to open the **same file** with file locks and partial writes, the way an Office document on a share is edited. That is **Azure Files**.
- a VM needs a **block device** with a file system on it. That is a **managed disk** or **Elastic SAN**.
- you need to **query** inside the data by fields. Store the file in Blob and the searchable facts about it in a database.
- you are using blobs as a message queue by polling a container for new files. Use **Event Grid** blob-created events to react, and a **queue** for work items.

**Sibling comparison.** Blob versus Azure Files is the classic confusion. Blob is an HTTP object store: cheapest per GB, scales to huge numbers of objects, no file locking, and it has tiers. Files is a network file system: SMB or NFS semantics, locks, mountable by Windows, Linux and macOS, but no Cool, Cold or Archive tiers of the same kind and a higher cost per GB. Ask one question: "Does a program open this through a drive letter or mount point, or through a URL?"

Within Blob, the important decision is **which tier and when**. Jeevan's analysis of `sthorizonlearn01` gave a clear pattern for Horizon Learn:

| Data | Access pattern | Right tier |
|---|---|---|
| Raw uploads | Read once by the transcoder in the first hour, then kept in case a re-encode is needed | Hot for 1 day, Cool to day 90, then Archive |
| Transcoded renditions of active courses | Streamed constantly | Hot |
| Renditions of courses not viewed for 60 days | Rare views, must still play instantly | Cool (or Cold after 90 days of no access) |
| Thumbnails | Small and read often | Hot, forever |
| Course exports for enterprise customers | Downloaded once, kept 30 days | Hot, then delete at day 30 |

Look at the second-last row. Archive would be cheapest, but a learner pressing Play on an archived video would wait hours. That is why **Cold** exists: it is online like Cool, cheaper to store, and dearer to read. Any data that must still answer within milliseconds can go no lower than Cold.

**Lifecycle management** is the engine that applies the table. A lifecycle policy is a JSON document on the account with a list of rules. Each rule has a **filter** (blob type, name prefix, blob index tags) and **actions** based on the blob's age:

- since it was **created**;
- since it was **last modified**;
- since it was **last accessed**, if you turn on last-access-time tracking.

The actions are: move to Cool, Cold or Archive; move back to Hot when accessed (only with last-access tracking); delete; and the same actions for old versions and snapshots. Rules run on a schedule (about once a day), and a new policy can take a day or more to act on existing blobs. Do not test a lifecycle rule by waiting ten minutes.

> **Aha!** The minimum stay in each tier is counted from when the blob **entered that tier**, not from when it was created. A lifecycle rule that moves blobs to Cool at day 30 and to Archive at day 45 causes early-deletion charges for every blob, because each one only spent 15 of its 30 Cool days there. Line your rule thresholds up with the minimum stays. If a blob enters Cool on day 30, do not move it on before day 60. If it enters Cold on day 60, do not move it to Archive before day 150.

**Immutable storage** is what the auditors asked for. It makes blobs **WORM**: once written, they can be read but not changed or deleted until a retention period ends. There are two kinds of policy:

- **Time-based retention.** Blobs cannot be modified or deleted for a set interval after they were written. A policy starts **unlocked**, which lets you test it and shorten or delete it. When you **lock** it, nobody (not an Owner, not Microsoft support) can shorten the period or remove the policy. You can still extend it.
- **Legal hold.** Blobs are protected until the hold is removed, with no end date. Holds are tagged so you know which case they belong to.

You can apply these at the **container** level (every blob in the container) or at the **version** level (each blob version gets its own policy, which needs versioning turned on). Version-level immutability is more flexible and is the one to choose for new designs. Microsoft has had immutable storage assessed against regulations such as SEC Rule 17a-4(f); check the current compliance documentation for the exact list your auditors care about.

> **Watch out!** A locked time-based policy really is permanent. You cannot delete the container, and you cannot delete the **account** while it holds protected blobs. A typo that locks a 70-year policy instead of 7 is a 70-year cost. Lock policies through a reviewed pipeline, never by hand, and test every policy unlocked first.

**SAS versus Microsoft Entra RBAC** is the last big choice, and it is about how a caller proves it may touch data.

- A **shared access signature (SAS)** is a signed URL. Anyone who holds it can do what it allows (read, write, list, delete) on what it names until it expires. There are three kinds:
  - an **account SAS** and a **service SAS** are signed with the **account key**. They stop working when you disable Shared Key, and they can only be revoked early by rotating the key or by using a stored access policy (service SAS only);
  - a **user delegation SAS** is signed with a key that a Microsoft Entra identity obtains from the storage service. It is capped at seven days, it is tied to an identity you can audit, and it keeps working when Shared Key is off.
- **Microsoft Entra ID with Azure RBAC** gives an identity, usually a managed identity, a **data role** such as **Storage Blob Data Reader** or **Storage Blob Data Contributor** at the scope of an account or a single container. The caller gets an OAuth token and presents it on every request. Nothing secret is stored in the app.

The rule for HorizonCloud: **identities talk to storage with RBAC; people outside the system get a short-lived user delegation SAS, and only when they must.** Horizon Learn's player is the canonical "must": a learner's browser has no Azure identity, so the Learn API issues a user delegation SAS for one video, read-only, for an hour. Because the account has no public endpoint, that URL points at **Azure Front Door**, not at the account. Front Door reaches the account over a Private Link origin and passes the SAS through, and the storage service checks it as usual.

> **Watch out!** Management roles such as **Contributor** and **Owner** do not, by themselves, grant **data** access through Entra ID. But a Contributor can call `listKeys` and get the account key, which grants everything. That is one more reason to disable Shared Key: it closes the path from "can manage the account" to "can read every blob".

> **Boundary check:** Blob Storage isn't a file system or a database: no locks, no edits in the middle of a file, no queries over contents. Lifecycle rules act on age and access, not on business meaning, so a rule can't know a course is about to be re-sold. And every tier below Hot has a minimum stay that you pay for whether you honour it or not.

**Edge cases and exceptions:**

- **Last-access time is coarse.** It's tracked at most about once a day, so a rule on "days since last access" can't react within hours. Design thresholds in days and weeks.
- **Tiny blobs on cold tiers.** Per-blob transaction and metadata overheads can make millions of small thumbnails cost more on a cool tier than on Hot. That's why thumbnails stay Hot.
- **Clock skew on SAS.** A SAS whose start time is "now" can fail on a client whose clock runs a minute behind. Leave the start time out, or set it a few minutes in the past.
- **Overwrites with versioning on.** Every overwrite keeps the old version, so an overwrite-heavy container quietly multiplies its stored bytes. The `version` delete action in the lifecycle rule below caps that.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Account kind and tier** | `StorageV2`, Standard, LRS | `StorageV2`, Standard, ZRS (GZRS for data that must survive a region). Premium block blob only for a measured low-latency, small-object path. |
| **Default access tier** | Hot | Hot, with lifecycle rules doing all later moves. Do not set the account default to Cool to "save money"; small, short-lived blobs then pay early-deletion fees. |
| **Networking** | Private Endpoint, or selected-networks firewall for a short-lived sandbox | `publicNetworkAccess: Disabled`; Private Endpoint for `blob` (and `dfs` with hierarchical namespace); Private DNS zones linked from the hub. |
| **Identity** | Managed identity plus RBAC | Managed identity plus **Storage Blob Data Reader/Contributor** scoped to the container; `allowSharedKeyAccess: false`; user delegation SAS only. |
| **Encryption** | Microsoft-managed keys | CMK in Key Vault for regulated data; infrastructure encryption on for regulated data, set at creation. |
| **TLS** | 1.2 | 1.2 minimum; HTTPS only. |
| **Data protection** | Soft delete 7 days | Blob and container soft delete (14–30 days), versioning, change feed, point-in-time restore where the workload allows. |
| **Retention** | None | Lifecycle policy per prefix; version-level immutability with time-based retention for regulated records; legal hold procedure documented. |
| **HA and DR** | None | ZRS or GZRS; object replication for a hot standby copy if the RTO needs it; tested failover runbook with Last Sync Time checks. |
| **Threat protection** | Off | Defender for Storage with malware scanning on upload containers. |
| **Monitoring** | Metrics only | Resource logs (`StorageRead`, `StorageWrite`, `StorageDelete`) to Log Analytics; alerts on availability, latency and `AuthorizationFailure` spikes. |
| **Cost traps** | — | Wrong tier for the access pattern; early deletion from aggressive rules; Archive reads and rehydration; versioning and soft delete multiplying stored bytes on overwrite-heavy workloads; transaction costs on millions of small blobs; geo-replication egress. |

#### Reference architecture

Horizon Learn's media path after the fix. Instructors upload through the Learn web app, which writes to the `raw` container with its managed identity, using block uploads for large files. Event Grid tells the transcoder a new blob has landed. Lifecycle rules move raw uploads down the tiers. Learners stream renditions through Azure Front Door, whose Private Link origin reaches the account privately, with a user delegation SAS on each URL. The account lives in **UK South**, next to the transcoding farm from [Chapter 1](#azs-compute) that reads and writes it all day; EU learners get the videos from Front Door's edge cache, and Learn's learner records stay in West Europe ([Chapter 4](#azs-databases)).

```mermaid
flowchart LR
    U["Users<br/>learners"] -->|"video URL with SAS"| AFD["Azure Front Door<br/>WAF, Private Link origin"]
    INS["Users<br/>instructors"] -->|"upload"| APP
    AFD -->|"SAS passed through"| PE1["Private Endpoint<br/>blob"]
    PE1 --> SA["Storage Account<br/>sthorizonlearnproduks<br/>GRS, for Archive"]
    SA --> RAW["Blob container raw<br/>lifecycle: Cool then Archive"]
    SA --> REN["Blob container renditions<br/>Hot, then Cool when idle"]
    SA -->|"BlobCreated event"| EG["Event Grid<br/>system topic"]
    EG --> Q["Queue Storage<br/>transcode jobs"]
    Q --> VM["Virtual Machines<br/>transcoding farm"]
    VM -->|"managed identity<br/>Blob Data Contributor"| PE1
    APP["App Service<br/>Learn API"] -->|"managed identity: write raw,<br/>get user delegation key"| PE1
    KV["Key Vault<br/>CMK"] -.-> SA
    SA -.-> LA["Log Analytics<br/>resource logs"]
```

The tier lifecycle of a raw upload, as a state machine:

```mermaid
stateDiagram-v2
    [*] --> Hot: upload lands
    Hot --> Cool: 1 day after creation
    Cool --> Archive: 90 days after creation, Cool minimum met
    Archive --> Rehydrating: re-encode requested
    Rehydrating --> Cool: tier change finished, hours later
    Cool --> Archive: next lifecycle run, unless excluded
    Archive --> Deleted: 3 years after creation
    Deleted --> [*]
```

And how a learner's browser gets a user delegation SAS without the app ever holding a secret:

```mermaid
sequenceDiagram
    participant B as Learner browser
    participant API as Learn API on App Service
    participant ENTRA as Microsoft Entra ID
    participant AFD as Azure Front Door
    participant ST as Blob Storage
    B->>API: GET /lessons/42/video
    API->>API: check the learner is enrolled
    API->>ENTRA: token for storage, via managed identity
    ENTRA-->>API: OAuth access token
    API->>ST: Get User Delegation Key, valid 1 day
    ST-->>API: delegation key, cached by the API
    API->>API: sign SAS, read-only, one blob, 60 minutes
    API-->>B: Front Door URL plus SAS
    B->>AFD: GET video with SAS in the query string
    AFD->>ST: forward over Private Link, query string kept
    ST->>ST: validate SAS signature and expiry
    ST-->>AFD: video bytes
    AFD-->>B: video bytes
```

> **Watch out!** Edge caching and per-user SAS tokens pull in opposite directions. If Front Door caches a video while ignoring the query string, the next person who requests that path gets the cached copy **without** a valid SAS. If it caches including the query string, every learner's unique SAS is a cache miss. Turn caching off on SAS-protected routes, or move the access check to the edge with a token scheme; the networking chapter, [Chapter 2](#azs-networking), compares the options.

#### Worked example: the Learn bill, before and after lifecycle rules

Here's where Learn's data sits before the rules and three months after, in steady state. The volumes are illustrative and the prices deliberately absent: check the pricing page for your region.

| Data | Volume | Before | After |
|---|---|---|---|
| Raw uploads | 40 TB | All Hot | About 0.1 TB Hot (the last day), 9 TB Cool (days 2 to 90), 31 TB Archive |
| Renditions of active courses | 7 TB | Hot | Hot |
| Renditions not viewed for 60 days | 18 TB | Hot | Cool, then Cold after 150 days idle |
| Thumbnails | 0.5 TB | Hot | Hot, forever |
| Enterprise course exports | 1 TB | Hot, never deleted | About 0.3 TB: deleted at day 30 |

Before, 66.5 TB sat on the most expensive shelf. After, about 8 TB does. The war story below has the bill falling by more than half within six weeks. The price of that saving is a lead time: any request that touches the 30 TB in Archive now waits hours for rehydration, and pays for it.

#### Configure it

The CLI below creates the baseline account, a container, a lifecycle policy and a role assignment. The Bicep after it is the version you put in the pipeline.

```bash
# Variables
RG=rg-horizon-learn-prod-uks
LOC=uksouth
ST=sthorizonlearnproduks

# 1. Baseline account: GRS, no public network, no Shared Key, TLS 1.2
#    Not ZRS: the raw-uploads rule moves blobs to Archive, and Archive needs LRS, GRS or RA-GRS
az storage account create \
  --name $ST --resource-group $RG --location $LOC \
  --kind StorageV2 --sku Standard_GRS --access-tier Hot \
  --min-tls-version TLS1_2 --https-only true \
  --allow-blob-public-access false \
  --allow-shared-key-access false \
  --public-network-access Disabled \
  --require-infrastructure-encryption true

# 2. Data protection
az storage account blob-service-properties update \
  --account-name $ST --resource-group $RG \
  --enable-delete-retention true --delete-retention-days 14 \
  --enable-container-delete-retention true --container-delete-retention-days 14 \
  --enable-versioning true --enable-change-feed true

# 3. Containers, created with your Entra identity rather than a key
az storage container create --account-name $ST --name raw --auth-mode login
az storage container create --account-name $ST --name renditions --auth-mode login

# 4. Data-plane role for the transcoder's user-assigned managed identity
TRANSCODER_ID=$(az identity show -g $RG -n id-horizon-transcode-prod-uks --query principalId -o tsv)
az role assignment create \
  --assignee-object-id $TRANSCODER_ID --assignee-principal-type ServicePrincipal \
  --role "Storage Blob Data Contributor" \
  --scope $(az storage account show -n $ST -g $RG --query id -o tsv)/blobServices/default/containers/raw

# 5. Lifecycle policy from a file (see the Bicep for the rule shape)
az storage account management-policy create \
  --account-name $ST --resource-group $RG --policy @lifecycle.json
```

The Bicep keeps the same settings and adds the lifecycle rules. API versions are ones known at the time of writing; shape only — check the current API version before you deploy.

```bicep
param location string = 'uksouth'
param name string = 'sthorizonlearnproduks'

resource st 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: name
  location: location
  kind: 'StorageV2'
  sku: { name: 'Standard_GRS' }   // Archive tier: not supported on ZRS, GZRS or RA-GZRS
  properties: {
    accessTier: 'Hot'
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
    allowBlobPublicAccess: false
    allowSharedKeyAccess: false
    publicNetworkAccess: 'Disabled'
    encryption: {
      requireInfrastructureEncryption: true
      services: { blob: { enabled: true }, file: { enabled: true } }
      keySource: 'Microsoft.Storage'
    }
  }
}

resource blobSvc 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  parent: st
  name: 'default'
  properties: {
    isVersioningEnabled: true
    changeFeed: { enabled: true }
    deleteRetentionPolicy: { enabled: true, days: 14 }
    containerDeleteRetentionPolicy: { enabled: true, days: 14 }
    lastAccessTimeTrackingPolicy: { enable: true, name: 'AccessTimeTracking', trackingGranularityInDays: 1, blobType: [ 'blockBlob' ] }
  }
}

resource lifecycle 'Microsoft.Storage/storageAccounts/managementPolicies@2023-05-01' = {
  parent: st
  name: 'default'
  properties: {
    policy: {
      rules: [
        {
          name: 'raw-uploads'
          enabled: true
          type: 'Lifecycle'
          definition: {
            filters: { blobTypes: [ 'blockBlob' ], prefixMatch: [ 'raw/' ] }
            actions: {
              baseBlob: {
                tierToCool: { daysAfterCreationGreaterThan: 1 }
                tierToArchive: { daysAfterCreationGreaterThan: 90 }
                delete: { daysAfterCreationGreaterThan: 1095 }
              }
              version: { delete: { daysAfterCreationGreaterThan: 30 } }
            }
          }
        }
        {
          name: 'idle-renditions'
          enabled: true
          type: 'Lifecycle'
          definition: {
            filters: { blobTypes: [ 'blockBlob' ], prefixMatch: [ 'renditions/' ] }
            actions: {
              baseBlob: {
                tierToCool: { daysAfterLastAccessTimeGreaterThan: 60 }
                tierToCold: { daysAfterLastAccessTimeGreaterThan: 150 }
                enableAutoTierToHotFromCool: true
              }
            }
          }
        }
      ]
    }
  }
}
```

Note the gap in the `raw-uploads` rule: a blob enters Cool on day 1 and leaves for Archive on day 90, so it has spent 89 days in Cool, well past the 30-day minimum, and no early-deletion fee applies. It then sits in Archive for almost three years before deletion, far beyond the 180-day minimum. In the `idle-renditions` rule, a blob that moves to Cool at day 60 of no access and to Cold at day 150 has spent 90 days in Cool, which clears the 30-day minimum. The `tierToCold` action and `enableAutoTierToHotFromCool` flag are shape only — check the current API version for their exact names and the tiers each supports.

For the invoice archive, version-level immutability with a time-based policy. Create the account and container with versioning, test the policy **unlocked**, then lock it in a separate, reviewed step:

```bash
ST=sthorizonshopinvproduks
RG=rg-horizon-shop-prod-uks

# Container with version-level immutability support (versioning must be on)
az storage container-rm create --storage-account $ST --resource-group $RG \
  --name invoices --enable-vlw true

# Default time-based retention for new blob versions: 2,557 days (about 7 years), unlocked
az storage container immutability-policy create \
  --account-name $ST --resource-group $RG --container-name invoices \
  --period 2557 --allow-protected-append-writes false

# After testing: lock it. This cannot be undone.
ETAG=$(az storage container immutability-policy show --account-name $ST -g $RG -c invoices --query etag -o tsv)
az storage container immutability-policy lock --account-name $ST -g $RG -c invoices --if-match $ETAG
```

The exact flags for version-level WORM differ between CLI versions; shape only — check the current docs before you script the lock.

One more trap sits in that state diagram. If you rehydrate a blob by changing its tier back to Cool, the blob keeps its original creation date. The next lifecycle run sees a blob older than 90 days in Cool and sends it straight back to Archive, often before the re-encode job has read it. Either rehydrate by **copying** to a new blob under a different prefix, or add a `daysAfterLastTierChangeGreaterThan` condition to the Archive action so that a recent tier change holds the blob in place (shape only — check the current API version).

#### Field notes

**War story.** In month 4 the lifecycle rules go live and the Learn storage bill falls by more than half within six weeks. Then, in month 6, a Horizon Learn enterprise customer asks for a re-encode of 300 courses at a new resolution. The raw uploads for all 300 are in Archive. The team starts a bulk rehydration on a Friday afternoon and promises the customer Monday. Standard-priority rehydration of thousands of large files takes most of the weekend, and the rehydration and read charges for one request are a visible line on the next bill. Nothing broke; the design worked as written. The lesson is in the runbook now: **Archive is a vault, not a shelf.** Any business process that might need archived data quickly gets a stated rehydration lead time and a FinOps sign-off from Jeevan before anyone promises a date.

> **Interview tip:** when someone asks "how would you cut a storage bill?", the strong answer starts with **access patterns**, not with tiers. Measure what is read and when (last-access tracking, `StorageRead` logs), then write lifecycle rules that respect minimum stays.

**Interview check.** *A blob moved to Cool is deleted after 12 days. What do you pay?* One line: you pay Cool storage for the remaining 18 days of the 30-day minimum as an early-deletion charge, on top of the 12 days you actually used.

> **Mini-challenge:** A teammate proposes a simpler rule for a new container: `tierToCool` at 30 days after creation, `tierToCold` at 45, and `tierToArchive` at 120. Find the early-deletion problems and fix the thresholds.
>
> <details><summary>Answer</summary>
>
> Two problems. Each blob spends only 15 days in Cool (days 30 to 45) against a 30-day minimum, so every blob pays 15 days of early deletion. It then spends 75 days in Cold (days 45 to 120) against a 90-day minimum, so it pays another 15. Archive is fine. A fixed rule: Cool at 30, Cold no earlier than 60, Archive no earlier than 150. That's the same arithmetic as the **Aha!** box above: each threshold is the previous one plus that tier's minimum stay.
>
> </details>

> 🔗 **Deep dive:** WORM audit logs in a regulated finance setting, and immutable storage as infrastructure code, are in [WORM audit logs: the tape nobody can rewind](#fin-compliance/h-worm-audit-logs-the-tape-nobody-can-rewind) and [Immutable storage, as infrastructure](#fin-compliance/h-4-immutable-storage-as-infrastructure). Tiers and lifecycle as an interview answer are in [Q10 on blob access tiers and lifecycle management](#az-interview-tier1/h-q10-explain-blob-access-tiers-and-lifecycle-management). Data Lake Storage as the base of a medallion lakehouse is in [Ch 1 · ETL vs ELT and the medallion architecture](#de-elt-medallion).

### Azure Files

#### What it is and the problem it solves

**In plain English:** Azure Files is a network drive that lives in Azure. Windows, Linux and Mac machines mount it like a shared folder, and File Sync can keep a fast local copy on an office server.

Azure Files is a **managed file share** in the cloud. Machines mount it the way they mount a network drive: Windows maps it to a drive letter over **SMB**, Linux mounts it over SMB or **NFS**, and macOS mounts it over SMB. Programs see ordinary folders and files, with locking, partial writes and renames, and they do not know or care that the share lives in a storage account.

**The everyday analogy:** the office filing room. Blob Storage is a warehouse you send couriers to with a ticket. Azure Files is the filing room down the corridor: anyone with a key card walks in, opens a drawer, edits a folder in place, and others see the change.

Where the analogy breaks: a filing room down the corridor is always close by. An Azure share may be a long VPN hop away, so programs that open thousands of small files feel slow, unless File Sync serves them from the server in the office.

It solves two problems that Blob cannot:

1. **Lift-and-shift of applications that expect a file system.** Legacy apps that write to `\\server\share\exports`, content management systems, shared configuration and home directories.
2. **Replacing on-premises file servers.** With **Azure File Sync**, a Windows Server in the office keeps a fast local cache of a cloud share. Users keep their mapped drive; the cloud holds the full copy.

Key facts about the service:

- **Protocols.** SMB (3.x is what you want; older versions should be disabled) and NFS 4.1. A share is **either** SMB **or** NFS, never both. NFS shares need the **premium** (SSD) file storage account kind and are reached over a private network only.
- **Media tiers.** SSD (premium) shares for latency-sensitive work and HDD (standard) shares for general-purpose file storage. Standard shares have had access tiers of their own (transaction optimised, hot and cool), and Microsoft has introduced a **provisioned** billing model where you set capacity, IOPS and throughput separately. The billing options have changed more than once; check the current docs for which model your region and account kind offer.
- **Identity for SMB.** Shares can authenticate users with on-premises **Active Directory Domain Services**, **Microsoft Entra Domain Services**, or **Microsoft Entra Kerberos** for hybrid identities. Share-level permissions are Azure RBAC roles such as **Storage File Data SMB Share Contributor**; file and folder permissions are Windows ACLs, as on any file server.
- **Data protection.** Share snapshots, soft delete for shares, and Azure Backup for file shares.
- **Redundancy.** LRS, ZRS, GRS and GZRS where the share type allows. **Azure Files does not support RA-GRS or RA-GZRS**, so you cannot read from the secondary before a failover.

**Azure File Sync** is a separate resource, the **Storage Sync Service**. Inside it:

- a **sync group** ties one Azure file share (the **cloud endpoint**) to one or more folders on registered Windows Servers (the **server endpoints**);
- **cloud tiering** keeps hot files on the local server disk and replaces cold files with small pointers. When a user opens a tiered file, the server fetches it from Azure. The user sees the full folder tree; the server disk holds only what is used.

So a 20 TB share can be served from an office server with a 2 TB disk, and a new branch office gets the whole tree on day 1 without copying 20 TB over its link.

#### When to use it and when not

Use Azure Files when:

- an application needs **file system semantics** (open, lock, seek, rename) and cannot be rewritten to use HTTP;
- several VMs or containers need the **same files** at the same time, such as shared configuration, a CMS media folder or AKS persistent volumes with `ReadWriteMany` access;
- you are **retiring a file server** and users must keep their mapped drives (Azure File Sync);
- you need **home directories** or **FSLogix profile containers** for Azure Virtual Desktop.

Do not use it when:

- your own code stores and fetches whole files by name. That is **Blob Storage**: cheaper per GB, with lifecycle tiers down to Archive.
- you need **block-level** storage for a database or a VM file system. Use a **managed disk** or **Elastic SAN**.
- you need high-performance parallel file access for HPC with thousands of clients. Look at **Azure Managed Lustre** or **Azure NetApp Files** instead.
- you need an **enterprise NAS** with features such as very low latency NFS for SAP or Oracle, cross-region replication of volumes and mature snapshots at scale. **Azure NetApp Files** is the sibling built for that.

**Sibling comparison.** Azure Files versus **Azure NetApp Files**: Files is part of a storage account, cheap to start, good for general shares and AVD profiles. NetApp Files is a dedicated, high-performance NAS service with its own capacity pools; it costs more and starts larger, and it is the usual answer for latency-sensitive enterprise workloads. Files versus **Blob with NFS 3.0**: the Blob NFS endpoint lets Linux tools treat a container like a mount, which is handy for analytics pipelines, but it is not a general-purpose file system (no file locking in the same way). Check the current docs for the protocol details before you rely on either.

> **Watch out!** SMB uses **TCP port 445**. Many internet providers and corporate firewalls block outbound 445. "It works in Azure but not from the office" is nearly always this. The fixes are a VPN or ExpressRoute with a Private Endpoint, Azure File Sync (which talks HTTPS to Azure and serves SMB locally), or SMB over QUIC on a Windows Server with File Sync.

> **Boundary check:** Azure Files is a shared drive, not a co-authoring tool: two people editing one file over SMB get locks, not live collaboration. File Sync syncs; it isn't a backup, because a deletion syncs too. And when the same file changes in two places, sync keeps both by renaming one, which someone has to clean up.

**Edge cases and exceptions:**

- **File names the cloud won't take.** Some characters and very long paths that an old Windows server tolerated won't sync. Run the File Sync compatibility check (`Invoke-AzStorageSyncCompatibilityCheck`) against the old share before cut-over.
- **Strict encryption shuts out old clients.** Allowing only AES-256-GCM channel encryption, as in the Bicep below, blocks clients that only support AES-128, such as older Windows 10 builds. Inventory the clients first.
- **Two ways in, one share.** Users editing through the File Sync server and VMs mounting the cloud share directly can change the same file between sync runs. Give each path its own folders where you can.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Tier and SKU** | Standard (HDD) share, LRS | SSD (premium) for latency-sensitive apps and NFS; HDD for general shares. ZRS for production; GZRS if the share must survive a region and you accept failover-only access. |
| **Protocol** | SMB 3.x | SMB 3.1.1 with encryption in transit; disable SMB 1 and older 3.x dialects through the share's SMB settings; NFS 4.1 only on premium accounts, inside the VNet. |
| **Networking** | Private Endpoint | Private Endpoint for `file`; `publicNetworkAccess: Disabled`; on-premises access over VPN or ExpressRoute, or through Azure File Sync servers. |
| **Identity** | Entra Kerberos or AD DS | AD DS or Entra Kerberos for SMB; share-level RBAC roles; NTFS ACLs carried over from the old server; Shared Key off where every client supports identity-based access. |
| **Encryption** | Microsoft-managed keys | CMK for regulated data. |
| **Data protection** | Share soft delete | Share soft delete; Azure Backup policy with daily snapshots and vaulted copies where required. |
| **File Sync** | One server | Cloud tiering with a free-space policy; at least two servers or a restore plan per site; agent auto-update on; monitoring of sync health. |
| **Scaling** | — | Large file shares on for standard shares; provisioned IOPS and throughput sized from measured load. |
| **Cost traps** | — | Paying premium for idle shares; transaction costs on chatty standard shares; snapshot growth; egress from File Sync recalls; leaving the old file server's backup running after cut-over. |

#### Reference architecture

HorizonCloud's content team share. Office users keep their `H:` drive on a File Sync server in Manchester. The office joins the hub through its own site-to-site VPN ([Chapter 2](#azs-networking)), so sync traffic stays on the private path and the storage account's public access stays disabled. The full share lives in Azure, protected by Azure Backup. The transcoding VMs mount the same share privately to pick up scripts and slide decks for course packaging.

```mermaid
flowchart LR
    subgraph office["Manchester office"]
        USERS["Users<br/>content team, mapped H: drive"]
        FS["Windows Server<br/>Azure File Sync agent<br/>cloud tiering on"]
        USERS -->|"SMB 3.1.1"| FS
    end
    subgraph azure["Azure, UK South"]
        SSS["Storage Sync Service<br/>sync group content"]
        PE["Private Endpoint<br/>file"]
        SA["Storage Account<br/>sthorizoncontentproduks<br/>Azure Files share, ZRS"]
        BK["Recovery Services vault<br/>file share backup"]
        VMS["Virtual Machines<br/>course packaging"]
    end
    FS -->|"HTTPS sync over VPN"| SSS
    SSS --> PE
    PE --> SA
    VMS -->|"SMB, identity-based"| PE
    SA -.-> BK
```

#### Worked example: the Manchester cut-over

The old server holds about 6 TB (illustrative), and its disks are failing. The office VPN gives sync about 200 Mbps. Here's the plan Rasika and the content team agreed:

| Step | When | Data over the VPN | What users notice |
|---|---|---|---|
| 1. Register the **old** server and add it as the first server endpoint | Thursday evening | The full 6 TB upload begins. At 200 Mbps that's about 67 hours, nearly three days | Nothing: they keep working on the old server |
| 2. Upload completes; the cloud share now holds everything | Sunday afternoon | None | Nothing |
| 3. Add the **new** server as a second endpoint, cloud tiering on, 2 TB local disk | Sunday evening | The namespace downloads in hours; file contents arrive on first open | Nothing yet |
| 4. Repoint `H:` to the new server by group policy | Monday 07:00 | Recalls of files people actually open | A slower first open of old files; then normal speed |
| 5. Remove the old server endpoint, retire the server | Two weeks later | None | Nothing |

The risky part is step 1. For three days, the failing disks are the only complete copy, so a fresh backup of the old server runs before the upload starts. The arithmetic is worth doing every time: 6 TB × 8 bits ÷ 200 Mbps is 240,000 seconds. If the office link were 50 Mbps, the same plan would take eleven days, and the answer would be to seed the share another way first.

#### Configure it

Create a premium file storage account and an SMB share with identity-based access, then a Storage Sync Service. Shape only — check the current API version and CLI extension (`storagesync`) before you run it.

```bash
RG=rg-horizon-content-prod-uks
ST=sthorizoncontentproduks

az storage account create -n $ST -g $RG -l uksouth \
  --kind FileStorage --sku Premium_ZRS \
  --min-tls-version TLS1_2 --public-network-access Disabled \
  --enable-files-aadkerb true

# Share of 2 TiB provisioned capacity
az storage share-rm create --storage-account $ST -g $RG \
  --name content --quota 2048 --enabled-protocols SMB

# Share-level RBAC for the content team's Entra group
az role assignment create --assignee <content-team-group-object-id> \
  --role "Storage File Data SMB Share Contributor" \
  --scope $(az storage account show -n $ST -g $RG --query id -o tsv)/fileServices/default/fileshares/content

# Azure File Sync
az storagesync create -g $RG -n sss-horizon-content-prod-uks -l uksouth
az storagesync sync-group create -g $RG --storage-sync-service sss-horizon-content-prod-uks -n content
az storagesync sync-group cloud-endpoint create -g $RG \
  --storage-sync-service sss-horizon-content-prod-uks --sync-group-name content \
  -n content-cloud --storage-account $ST --azure-file-share-name content
```

```bicep
resource st 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: 'sthorizoncontentproduks'
  location: 'uksouth'
  kind: 'FileStorage'
  sku: { name: 'Premium_ZRS' }
  properties: {
    minimumTlsVersion: 'TLS1_2'
    publicNetworkAccess: 'Disabled'
    azureFilesIdentityBasedAuthentication: { directoryServiceOptions: 'AADKERB' }
  }
}

resource fileSvc 'Microsoft.Storage/storageAccounts/fileServices@2023-05-01' = {
  parent: st
  name: 'default'
  properties: {
    shareDeleteRetentionPolicy: { enabled: true, days: 14 }
    protocolSettings: {
      smb: {
        versions: 'SMB3.1.1'
        channelEncryption: 'AES-256-GCM'
        authenticationMethods: 'Kerberos'
      }
    }
  }
}

resource share 'Microsoft.Storage/storageAccounts/fileServices/shares@2023-05-01' = {
  parent: fileSvc
  name: 'content'
  properties: { shareQuota: 2048, enabledProtocols: 'SMB' }
}
```

The server endpoint is registered from the server itself after you install the File Sync agent; the portal or `New-AzStorageSyncServerEndpoint` in PowerShell does it, with the cloud tiering free-space percentage as a parameter.

#### Field notes

**War story.** The content team's cut-over goes well until the first Monday, when a designer copies a 40 GB folder of raw footage onto `H:`. Cloud tiering is on, so the server uploads it and later tiers it. The next week, a backup tool on the same server reads every file to back it up, which **recalls** every tiered file from Azure, fills the local disk and drives a spike in egress and transactions. The fix is simple: back up the **cloud share** with Azure Backup, and remove file-level backup from File Sync servers. Any tool that scans every file (antivirus full scans, indexers, old backup agents) must be checked for "tiered file aware" behaviour before a server joins a sync group.

**Interview check.** *Users say the Azure file share works from an Azure VM but not from the office. What is your first guess?* One line: outbound TCP 445 is blocked between the office and Azure; use a private path (VPN or ExpressRoute with a Private Endpoint) or Azure File Sync.

> **Mini-challenge:** A designer reports two files side by side on `H:`: `Module3-Script.docx` and a copy with a server name appended to its name. Nobody copied anything. What happened, and how do you stop it recurring?
>
> <details><summary>Answer</summary>
>
> A sync conflict. The same file changed in two places before sync caught up: on the Manchester server, and directly on the cloud share, most likely by a course-packaging VM that mounts the share privately. File Sync never silently throws away a change, so it kept both and renamed the loser with the endpoint's name. Someone has to compare and merge them by hand. To stop it recurring, give the VMs their own folder (for example a `packaging/` output folder) and keep humans editing through the server only.
>
> </details>

> 🔗 **Deep dive:** private access to file shares from on-premises, including the DNS forwarding you need for `privatelink.file.core.windows.net`, is covered in [Ch 4 · Private endpoints and the DNS trap](#az-private-endpoints-dns) and the hub-spoke chapter [Ch 3 · Hub-and-spoke, Virtual WAN and hybrid](#az-hub-spoke).

### Azure Queue Storage

#### What it is and the problem it solves

**In plain English:** Queue Storage is a cheap list of small to-do notes that workers pick up one at a time. If a worker dies mid-job, the note reappears for someone else to do.

Queue Storage is the simplest message queue in Azure. A queue lives in a storage account and holds **messages** of up to 64 KB of text each (check the current docs for limits). Producers add messages; consumers fetch them, process them and delete them. If a consumer crashes before deleting a message, the message becomes visible again after a **visibility timeout** and another consumer picks it up.

**The everyday analogy:** the in-tray on an office desk. Anyone can drop a note in. Whoever is free takes the top note, turns it face down while they work on it, and bins it when done. If they go home without finishing, the note flips back face up and someone else takes it. Nobody promises the notes come out in the order they went in, and nobody checks whether the same note was dropped in twice.

Where the analogy breaks: in an office you can see a colleague is halfway through a note. A queue can't. If a job outlives its visibility timeout, the note silently flips face up and a second worker starts the same job.

Its strengths are cost, simplicity and scale. A queue can hold millions of messages, bounded only by the account's capacity, and it is billed like storage plus transactions. It needs no namespace, no tier choice and no capacity planning.

Its limits follow from that simplicity:

- **At-least-once delivery.** A message can be processed more than once, so your handler must be **idempotent**.
- **No ordering guarantee.**
- **No dead-letter queue.** You read the `DequeueCount` property and move poison messages yourself. The Azure Functions queue trigger does this for you: after a set number of attempts (5 by default) it moves the message to a queue named `<queue>-poison`.
- **No sessions, transactions, duplicate detection, scheduled delivery or publish-subscribe topics.**
- **Polling.** Consumers poll, with back-off; there is no push.
- Messages expire after a time to live that defaults to seven days; you can set a longer TTL, or no expiry, per message. Check the current docs for the limits.

#### When to use it and when not

Use Queue Storage when:

- you need a **work queue** for background jobs where order does not matter and a retry is harmless: thumbnail generation, image resizing, sending a welcome email, re-indexing a document;
- you want the cheapest possible buffer between a web tier and a worker tier;
- the job already lives next to blobs in the same account, and **Event Grid** can drop blob events straight into the queue.

Do not use it when:

- **order** matters, or you need **exactly-once processing in practice** through duplicate detection and sessions;
- you need **publish-subscribe**: one message, many independent subscribers;
- you need **transactions** across several messages, **scheduled** delivery or a built-in **dead-letter queue**;
- messages are larger than the limit (store the payload in Blob and queue a pointer, the claim-check pattern);
- you are handling **money**, orders or anything a regulator would ask about.

For those, the sibling is **Azure Service Bus**. The comparison is the one interviewers ask most often in this area:

| Need | Queue Storage | Service Bus |
|---|---|---|
| Message size | Small (64 KB) | 256 KB on Standard; Premium 1 MB by default and up to 100 MB per entity over AMQP |
| Ordering | None | FIFO with sessions |
| Duplicate detection | No | Yes |
| Dead-letter queue | No (do it yourself) | Built in |
| Transactions | No | Yes, within a namespace |
| Pub-sub | No | Topics and subscriptions with filters |
| Scheduled delivery | No (visibility delay only) | Yes |
| Protocol | HTTPS REST | AMQP 1.0 (SBMP retired on 2026-09-30) and HTTPS |
| Network isolation | Storage account Private Endpoint | Premium tier for Private Endpoints |
| Cost model | Storage plus transactions | Per operation (Standard) or per messaging unit (Premium) |

A useful way to remember it: **Queue Storage is a to-do list; Service Bus is a registered post service.** The to-do list is cheap and good enough when losing the order or doing a job twice does no harm. Registered post costs more because it tracks every item, signs for it, returns undeliverable items and delivers in order when asked.

HorizonCloud uses both, on purpose. The transcoder's "make thumbnails for this video" jobs use Queue Storage: they are idempotent, order-free, and they sit next to the blobs. Horizon Shop's "order placed" and "payment captured" events use Service Bus Premium, because they need ordering per order, duplicate detection and a dead-letter queue someone actually watches.

> **Boundary check:** Queue Storage moves small work items between your own components. It promises at-least-once delivery and nothing about order, duplicates or who has seen a message. Anything you'd have to explain to an auditor belongs on Service Bus.

**Edge cases and exceptions:**

- **Jobs longer than the timeout.** For long jobs, extend the visibility timeout while you work, with an update-message call, rather than setting a huge timeout for every message.
- **Encoding mismatches.** The .NET v12 queue SDK sends plain text by default, while the Functions queue trigger expects Base64 by default. Messages then fail to decode and go to the poison queue. Set the client's message encoding to Base64, or change the host setting; check your extension version.
- **Messages expire.** The default time to live is seven days. A consumer that's down, or a backlog that grows for longer than that, loses work silently. For jobs that must not vanish, set no expiry, or reconcile from the source.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Tier** | Same account as the blobs it serves, LRS | A `StorageV2` account with ZRS; separate from high-value blob accounts if the access model differs. |
| **Networking** | Private Endpoint | Private Endpoint for `queue`; public network access disabled. |
| **Identity** | Managed identity | **Storage Queue Data Message Sender** for producers, **Storage Queue Data Message Processor** for consumers, scoped to the queue; Shared Key off. |
| **Reliability** | — | Idempotent handlers keyed on a job ID; visibility timeout longer than the slowest job; explicit poison handling with an alert on the poison queue's length. |
| **Scaling** | Single consumer | Scale consumers on queue length (Functions, KEDA on AKS or Container Apps scale rules). |
| **Monitoring** | — | Alert on queue length and message age; log `StorageWrite` and `StorageDelete` for the queue. |
| **Cost traps** | — | Tight polling loops with no back-off generate millions of empty `GetMessages` transactions; very short visibility timeouts cause repeated reprocessing. |

#### Reference architecture

```mermaid
flowchart LR
    SA["Storage Account<br/>raw video container"] -->|"BlobCreated"| EG["Event Grid<br/>system topic"]
    EG -->|"queue subscription"| Q["Queue Storage<br/>thumbnail-jobs"]
    Q --> FN["Azure Functions<br/>Flex Consumption<br/>queue trigger"]
    FN -->|"write thumbnails"| SA2["Blob Storage<br/>thumbnails container"]
    FN -->|"after 5 failed attempts"| PQ["Queue Storage<br/>thumbnail-jobs-poison"]
    PQ --> AL["Azure Monitor<br/>alert on poison length"]
    SHOP["Azure Container Apps<br/>shop API"] -->|"order events"| SB["Service Bus<br/>Premium, sessions, DLQ"]
```

#### Worked example: one thumbnail job, and one that keeps failing

Two raw uploads land a minute apart. The timings and settings are illustrative.

| Time | Healthy video `v-1001` | Corrupt video `v-1002` |
|---|---|---|
| 10:00 | Event Grid adds a message; the Function picks it up (`DequeueCount` 1) | Event Grid adds a message; the Function picks it up |
| 10:01 | The Function's host restarts mid-job; nothing is deleted | The decoder throws |
| 10:05 | The 5-minute visibility timeout ends; the message reappears (`DequeueCount` 2) | Retries 2 to 5 each fail, after their own back-off |
| 10:06 | Success. Thumbnails are written as `thumbnails/v-1001/320.jpg` and `.../1280.jpg`, overwriting any half-written ones | After attempt 5 the trigger moves it to `thumbnail-jobs-poison` |
| 10:10 | Message deleted | The poison-length alert fires; an engineer finds the corrupt upload and asks the instructor to re-upload |

Two design choices make this safe. The thumbnail's name comes from the video ID, so doing the job twice writes the same blobs: the handler is **idempotent by name**. And the poison queue has an alert, so a message that can never succeed reaches a person instead of disappearing.

#### Configure it

```bash
ST=sthorizonlearnproduks
RG=rg-horizon-learn-prod-uks
az storage queue create --account-name $ST --name thumbnail-jobs --auth-mode login

# Consumer role on the one queue only
az role assignment create --assignee-object-id <function-mi-object-id> \
  --assignee-principal-type ServicePrincipal \
  --role "Storage Queue Data Message Processor" \
  --scope $(az storage account show -n $ST -g $RG --query id -o tsv)/queueServices/default/queues/thumbnail-jobs

# Event Grid: route blob-created events for raw/ into the queue
az eventgrid system-topic event-subscription create \
  -g $RG --system-topic-name evgt-horizon-learn-blobs -n raw-to-thumbnails \
  --endpoint-type storagequeue \
  --endpoint $(az storage account show -n $ST -g $RG --query id -o tsv)/queueServices/default/queues/thumbnail-jobs \
  --included-event-types Microsoft.Storage.BlobCreated \
  --subject-begins-with /blobServices/default/containers/raw/
```

```bicep
resource queueSvc 'Microsoft.Storage/storageAccounts/queueServices@2023-05-01' existing = {
  name: 'sthorizonlearnproduks/default'
}

resource jobs 'Microsoft.Storage/storageAccounts/queueServices/queues@2023-05-01' = {
  parent: queueSvc
  name: 'thumbnail-jobs'
}
```

For a Functions consumer using identity rather than a connection string, the app setting is the account's queue service URI under a named connection prefix (for example `QueueConn__queueServiceUri`), and the function's managed identity holds the data role. Check the current Functions extension docs for the exact setting names.

#### Field notes

**War story.** In month 1, before you joined, Mangesh used Queue Storage for "payment captured" messages from the Shop. It mostly worked. Then a consumer deployment shortened the visibility timeout to 30 seconds while a payment provider was slow. Messages reappeared while the first consumer was still working, a second consumer picked them up, and 14 customers received two confirmation emails and two loyalty-point credits. The queue behaved exactly as documented. Payment events moved to Service Bus with duplicate detection and sessions, and every handler gained an idempotency key. Mangesh wrote the incident review himself, and it is now the team's best explanation of at-least-once delivery.

**Interview check.** *When is Queue Storage the right choice over Service Bus?* One line: for cheap, high-volume, order-free, idempotent background work that needs no dead-lettering, pub-sub, sessions or transactions.

> **Mini-challenge:** A transcode job takes up to 40 minutes. The transcode queue's visibility timeout is 10 minutes, and three VMs consume it. What happens to a 40-minute job, and how do you fix it?
>
> <details><summary>Answer</summary>
>
> Every 10 minutes the message becomes visible again, and another VM starts the same transcode. A 40-minute job can end up running on all three VMs at once, wasting compute and racing to write the same renditions. Fix it in two places. First, extend the visibility timeout from the worker while the job runs, so the message stays hidden as long as someone is genuinely working on it. Second, make the output idempotent, with names derived from the job ID, so a duplicate run overwrites rather than conflicts. If you need lock renewal and dead-lettering built in, that's the point to consider Service Bus.
>
> </details>

> 🔗 **Deep dive:** the full broker comparison is [Q18 on choosing a Service Bus queue, a Storage Queue, Event Hubs or Event Grid](#messaging-interview-foundational/h-q18-when-do-you-choose-a-service-bus-queue-a-storage-queue-event-hubs-or-event-grid), the storage queue as an "in-tray" in [Storage Queues: the in-tray](#services-messaging/h-storage-queues-the-in-tray), and Service Bus in depth in [Ch 4 · Azure Service Bus](#messaging-service-bus). Service Bus configuration for this track is in [Chapter 5](#azs-integration).

### Azure Table Storage

#### What it is and the problem it solves

**In plain English:** Table Storage is a huge, cheap lookup table. Give it the two keys and it finds the row at once; ask it anything else and it has to read everything.

Table Storage is a **key-value and wide-column store** inside a storage account. A table holds **entities**. Each entity has two keys and up to a few hundred properties:

- the **PartitionKey** groups entities that are stored and served together;
- the **RowKey** identifies an entity within its partition;
- together they form the **only** index. A lookup by both keys is a fast "point read". Anything else is a scan.

Entities in one table do not need the same properties, so it is schemaless. Each entity is limited to about 1 MB, and property types are simple: strings, numbers, booleans, dates, GUIDs and binary. Check the current docs for exact limits.

**The everyday analogy:** a card index in a library. Drawers are partitions, cards are sorted by RowKey inside each drawer, and finding a card is instant if you know the drawer and the name. Finding "every card whose author was born in 1950" means reading every card.

Where the analogy breaks: a librarian can build a second index by author on a quiet afternoon. Table Storage can't. A new query pattern means writing a second copy of the data under different keys yourself.

Its appeal is cost and simplicity. There is no throughput to provision. It is billed like storage plus transactions, it scales automatically by spreading partitions across servers, and it is in every storage account you already have.

#### When to use it and when not

Use Table Storage when:

- your access pattern is **"look up by key"** or **"list a small partition"**: configuration by tenant, device registrations, simple audit indexes, user preferences;
- the volume is large and the budget is small;
- you do not need secondary indexes, global distribution or guaranteed low latency at high throughput.

Do not use it when:

- you need to **query by fields other than the keys**. Use Azure Cosmos DB or a relational database;
- you need **guaranteed single-digit millisecond latency**, **global distribution**, **multi-region writes** or **SLAs on throughput**. That is **Azure Cosmos DB for Table**, which speaks the same API so the same SDK works, with Cosmos DB's indexing, global distribution and throughput model;
- you need relational joins, constraints or transactions across many partitions. Use **Azure SQL Database** or **PostgreSQL**;
- you would put a "hot" partition key such as today's date on every write, because every write lands on one partition server.

**Sibling comparison.** Table Storage versus **Cosmos DB for Table** is the important one. Same data model and SDK (`Azure.Data.Tables`), very different engines. Table Storage: cheap, no provisioning, indexes only on the keys, no global distribution. Cosmos DB for Table: indexes every property automatically, offers serverless or provisioned throughput, replicates to many regions, costs more. A common path is to start on Table Storage and move to Cosmos DB for Table when query needs or latency SLAs arrive.

HorizonCloud's use is a good fit. Horizon Learn issues completion certificates, each with a public verification code printed on the PDF. An employer who types the code into the verification page needs a yes or no and the learner's name and course. That is a pure key lookup, a few hundred thousand rows a year, and it must never be the reason a database bill grows. The table design is:

| Property | Value |
|---|---|
| PartitionKey | First two characters of the verification code (spreads load across partitions) |
| RowKey | The full verification code |
| Other properties | Learner display name, course ID, issue date, status (valid or revoked) |

> **Boundary check:** Table Storage is fast only for queries that name the PartitionKey, ideally with the RowKey too. There are no secondary indexes, no transactions across partitions and no point-in-time restore. Batch transactions work only within one partition, and only up to 100 operations.

**Edge cases and exceptions:**

- **Pages can come back short, or empty.** A query returns at most 1,000 entities per page, and can return fewer, even none, with a continuation token. Always follow the token.
- **Forbidden key characters.** PartitionKey and RowKey can't contain `/`, `\`, `#` or `?`. Choose a code alphabet that avoids them, as the hyphenated certificate codes do.
- **Two writers, one entity.** If a revocation and a name correction race, the last write wins. Update with the entity's ETag, so the second writer gets a conflict and retries on fresh data.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Tier** | `StorageV2`, LRS | `StorageV2`, ZRS. Move to Cosmos DB for Table if you need SLAs on latency or global reads. |
| **Networking** | Private Endpoint | Private Endpoint for `table`; public access disabled. A public verification page goes through the app, never directly to the table. |
| **Identity** | Managed identity | **Storage Table Data Reader** for the verification API; **Storage Table Data Contributor** for the issuing service; Shared Key off once every client uses Entra ID. |
| **Design** | — | PartitionKey chosen for even spread and for the main query; RowKey unique; no "today's date" partition keys; batch writes within one partition only. |
| **Backup** | — | No point-in-time restore for tables; export to Blob on a schedule, or rebuild from the system of record. |
| **Cost traps** | — | Queries that scan whole tables because the filter does not use PartitionKey; per-row writes where a batch would do. |

#### Reference architecture

```mermaid
flowchart LR
    EMP["Users<br/>employers checking a certificate"] --> AFD["Azure Front Door<br/>WAF and rate limit"]
    AFD --> APP["App Service<br/>verification page"]
    APP -->|"managed identity<br/>Table Data Reader"| PE["Private Endpoint<br/>table"]
    PE --> TS["Table Storage<br/>certificates<br/>PK prefix, RK code"]
    ISS["Azure Functions<br/>certificate issuer"] -->|"Table Data Contributor"| PE
    ISS --> PDF["Blob Storage<br/>certificate PDFs"]
```

#### Worked example: one verification, and one revocation

An employer types `K7Q2-9XPA-41MZ` into the verification page:

1. The API takes the first two characters, `K7`, as the PartitionKey and the full code as the RowKey.
2. It makes one point read: one transaction, typically a few milliseconds of storage time (illustrative).
3. The entity exists and its status is `valid`, so the page shows the learner's display name and course.

A month later, the certificate is revoked after an exam appeal. The issuing service reads the entity, sets the status to `revoked` and writes it back with the ETag it read. The next verification returns "revoked" straight away.

Compare the first design from the war story below, with the course ID as PartitionKey. The page knows only the code, so the query filters on RowKey alone and scans every partition. With 200,000 certificates and pages of up to 1,000 entities, that's at least 200 round trips for one employer's click.

#### Configure it

```bash
az storage table create --account-name sthorizonlearnproduks --name certificates --auth-mode login
```

```bicep
resource tableSvc 'Microsoft.Storage/storageAccounts/tableServices@2023-05-01' existing = {
  name: 'sthorizonlearnproduks/default'
}

resource certs 'Microsoft.Storage/storageAccounts/tableServices/tables@2023-05-01' = {
  parent: tableSvc
  name: 'certificates'
}
```

A point read in C# with the managed identity:

```csharp
var client = new TableClient(
    new Uri("https://sthorizonlearnproduks.table.core.windows.net"),
    "certificates",
    new DefaultAzureCredential());

string code = "K7Q2-9XPA-41MZ";
var result = await client.GetEntityIfExistsAsync<TableEntity>(code[..2], code);
bool valid = result.HasValue && result.Value!.GetString("Status") == "valid";
```

#### Field notes

**War story.** A first version of the certificate table used the **course ID** as PartitionKey, because "that is how we report on it". The verification page only ever knew the code, so every lookup became a full table scan with a filter on RowKey. It was fast enough with 2,000 certificates and painfully slow with 200,000. Table Storage did nothing wrong; the key matched the report, not the hot query. The rule that came out of it: **design Table Storage keys for the query you run most, and build reports from an export.**

**Interview check.** *What is the only index in Table Storage, and what does that mean for queries?* One line: the PartitionKey plus RowKey pair; any filter that does not use them scans the table.

> **Mini-challenge:** Manasi wants a monthly report of certificates issued per course. Can the certificates table answer it, and if not, what should you do?
>
> <details><summary>Answer</summary>
>
> Not efficiently. Course ID isn't part of either key, so the report would scan the whole table every month, and get slower as the table grows. There are two good answers. Build the report from the system of record: the issuing service already knows the course, so it can send an event to Horizon Insights. Or, if the report must come from Table Storage, have the issuer also write a small entity to a second table keyed by course and month. Don't change the verification table's keys to suit the report: that's exactly the mistake the war story describes.
>
> </details>

> 🔗 **Deep dive:** how partition keys behave at scale, which applies to Cosmos DB for Table as much as to the NoSQL API, is in [Ch 7 · Cosmos DB partitioning and RU economics](#db-cosmos-partitioning). Cosmos DB as a service is in [Chapter 4](#azs-databases).

## Block storage for virtual machines

Everything so far has been storage that applications reach over the network by name. Virtual machines also need **disks**: block devices that the operating system formats with a file system and treats as local. Azure gives you two ways to get them: managed disks, attached to one VM at a time, and Elastic SAN, a shared pool of block storage.

### Azure Managed Disks

#### What it is and the problem it solves

**In plain English:** a managed disk is a virtual hard drive for a VM. You choose how big and how fast it is, and Azure keeps the copies, encrypts it and attaches it.

A **managed disk** is a virtual hard drive that Azure creates, places, replicates and encrypts for you. You choose a type and a size (and, for some types, a performance level), attach it to a VM, and the VM sees a disk. Azure handles the storage underneath. You never see a storage account, and you never worry about how many disks fit in one.

Every VM has up to three kinds of disk:

- an **OS disk**, which holds the operating system and boots the VM;
- zero or more **data disks**, for application data, databases and logs;
- for many VM sizes, a **temporary disk** on the host, fast but **lost** when the VM is moved or deallocated. Never put anything there you cannot lose.

**The everyday analogy:** choosing drives for a workstation. A cheap spinning disk for archives, a standard SSD for everyday work, a premium SSD for the database, and, for a few special machines, an enterprise NVMe array. The difference in Azure is that you can change your mind later, and that the **VM itself** also has a speed limit on how fast it can talk to its disks.

Where the analogy breaks: a desktop drive is a box next to the processor. A managed disk is reached over Azure's storage network, so latency depends on the disk type and that path. Only the temporary disk is truly local, which is why it's fast and why it disappears.

The five disk types, from slowest and cheapest to fastest and dearest:

| Type | Media and model | Can be an OS disk? | Typical use |
|---|---|---|---|
| **Standard HDD** | Spinning disk. Fixed sizes. | Yes | Backups, infrequent access, dev and test that does not care about latency |
| **Standard SSD** | SSD with modest, consistent performance. Fixed sizes. | Yes | Web servers, lightly used apps, dev and test |
| **Premium SSD** | SSD. Fixed sizes, each with set IOPS and throughput (P-tiers); bursting on many sizes; performance tier can be raised without resizing. | Yes | Production OS disks and most production data disks |
| **Premium SSD v2** | SSD. **Any size**, with **IOPS and throughput set separately** from capacity. | **No** | Production databases and data disks that need tuned, sub-millisecond-class performance |
| **Ultra Disk** | Top-tier SSD. Capacity, IOPS and throughput set separately and changed online. | No (data disks only) | SAP HANA, top-tier databases, transaction logs with the strictest latency needs |

The most important fact in that table, and one of the headline facts for this track: **Premium SSD v2 cannot be an OS disk.** It is also usually attached to **zonal** VMs in regions with availability zones. That is what Mangesh ran into in the business problem: Premium SSD v2 is the right home for the transcoder's **scratch data disk**, and Premium SSD stays the right OS disk.

Why Premium SSD v2 matters: with Premium SSD, performance is welded to size. If you need more IOPS you buy a bigger disk, even if you do not need the space. Premium SSD v2 unbundles the three dials. A 200 GiB database disk can have high IOPS without paying for 2 TiB. For most new production data disks it is the default choice, and Microsoft's own guidance for SQL Server on Azure VMs points the same way. Check the current docs for the baseline IOPS and throughput each size includes and the maximums.

Other things to know:

- **VM limits.** Each VM size has its own cap on total disk IOPS and throughput, with separate caps for cached and uncached traffic. Attach a very fast disk to a small VM and you get the **VM's** limit, not the disk's. This is the most common "my Premium disk is slow" cause.
- **Host caching.** Premium SSD and the Standard types support **ReadOnly** or **ReadWrite** host caching, which uses the host's memory and local SSD. Use ReadOnly for read-heavy data disks and **None** for log disks. Premium SSD v2 and Ultra Disk do not support host caching (check the current docs).
- **Redundancy.** Managed disks are LRS by default. **ZRS** disks (for Premium SSD and Standard SSD) replicate across zones, so a disk survives a zone failure and can be attached to a VM in another zone. Check which types and regions support ZRS.
- **Encryption.** Disks are encrypted at rest with platform-managed keys by default. Use a **disk encryption set** for customer-managed keys, and turn on **encryption at host** so that temporary disks and disk caches are also encrypted. Microsoft has announced the retirement of Azure Disk Encryption (the in-guest BitLocker and dm-crypt option) in favour of encryption at host; check the current docs for the date before you plan new builds on it.
- **Snapshots** are incremental and cheap; **Azure Backup** for VMs gives you policies, retention and cross-region restore; **Azure Site Recovery** replicates VMs to another region for failover.
- **Shared disks** let a disk attach to more than one VM for clustered applications such as Windows Server Failover Clustering.

#### When to use it and when not

Use managed disks when:

- you run **VMs** (or VM scale sets) and they need persistent block storage;
- a workload needs a **file system or a raw block device**, such as a self-managed database, a search index or a licensed appliance;
- AKS pods need a **`ReadWriteOnce`** persistent volume (the Azure Disk CSI driver).

Do not use them when:

- several machines need the **same files**. Disks attach to one VM (shared disks are for clusters that coordinate their own writes). Use **Azure Files**.
- the data is objects your code reads by name. Use **Blob Storage**.
- you would run a database on a VM only because "that is how we did it on premises". Look at **Azure SQL Database**, **SQL Managed Instance** or **PostgreSQL flexible server** first, in [Chapter 4](#azs-databases).
- you have dozens of VMs or clusters each over-provisioned for their own peak. Pooled block storage with **Elastic SAN** may cost less.

How to choose a disk type, as a rule of thumb:

```mermaid
quadrantChart
    title Managed disk types by performance and flexibility
    x-axis Fixed performance per size --> Performance tuned separately
    y-axis Lower performance --> Higher performance
    quadrant-1 Tuned and fast
    quadrant-2 Fast but sized for speed
    quadrant-3 Cheap and simple
    quadrant-4 Tuned but modest
    Standard HDD: [0.12, 0.1]
    Standard SSD: [0.22, 0.3]
    Premium SSD: [0.3, 0.62]
    Premium SSD v2: [0.78, 0.74]
    Ultra Disk: [0.9, 0.93]
```

And the decision in words:

1. **OS disk?** Premium SSD in production, Standard SSD for dev and test. Never Premium SSD v2 or Ultra; they cannot boot a VM.
2. **Database or latency-sensitive data disk?** Premium SSD v2, sized for capacity, with IOPS and throughput set from measured load. Ultra Disk only when Premium SSD v2's maximums are not enough or you need its lowest latency.
3. **General data disk with steady, modest load?** Premium SSD or Standard SSD.
4. **Backup target or cold data on a VM?** Standard HDD, or better, Blob Storage.

**Sibling comparison.** Managed disks versus **Elastic SAN**: a managed disk belongs to one VM and is sized for that VM; Elastic SAN is a shared pool you carve into volumes for many hosts over iSCSI. Managed disks versus the **temporary disk** and **local NVMe** on some VM sizes: local storage is faster and free with the VM, and it disappears on deallocation or host moves. Use it for caches and scratch data you can rebuild, such as tempdb for SQL Server on a VM.

> **Boundary check:** a managed disk is block storage for one VM. It doesn't make the application highly available: a VM with ZRS disks still needs a second VM to survive a zone loss. Snapshots are crash-consistent unless the application is quiesced first, so use Azure Backup when a database needs application-consistent copies.

**Edge cases and exceptions:**

- **Disks only grow.** You can make a managed disk bigger but never smaller. To shrink, copy the data to a new, smaller disk.
- **Bursting runs out.** Smaller Premium SSD sizes use credit-based bursting. A benchmark can look superb for the first half hour and then drop to the baseline you actually bought. Size for the baseline.
- **Encryption at host needs switching on first.** The `--encryption-at-host` flag in the CLI below fails unless the subscription has the feature registered. Register it once, in the subscription template.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **OS disk** | Standard SSD, LRS | Premium SSD; ZRS where the region and VM design support it; ephemeral OS disks for stateless scale-set nodes. |
| **Data disks** | Standard SSD | Premium SSD v2 for databases and hot data (zonal VMs); Ultra Disk only for measured top-tier needs; Premium SSD where v2 is not available in the region. |
| **VM size** | Smallest that fits | Check the VM's uncached and cached IOPS and throughput caps against the sum of attached disks. |
| **Caching** | Default | ReadOnly on read-heavy Premium SSD data disks; None on log disks; not applicable to Premium SSD v2 and Ultra. |
| **Networking and isolation** | — | Disk export and import through **disk access** resources with Private Endpoints; `networkAccessPolicy` set to deny public SAS export. |
| **Identity and security** | Platform-managed keys | Encryption at host on; CMK via a disk encryption set for regulated data; RBAC on who can snapshot, export or attach disks; Azure Policy to deny unencrypted or public-export disks. |
| **HA, backup and DR** | Snapshot before risky changes | VMs spread across zones; Azure Backup with an Enhanced (hourly) policy for tier-1 VMs; Site Recovery for regional DR; incremental snapshots for fast rollback. |
| **Cost traps** | Orphaned disks after VM deletion | Unattached disks still bill; Premium sizes chosen for IOPS rather than capacity (use Premium SSD v2 instead); Ultra Disk provisioned IOPS left high after a migration; old snapshots never deleted. |

#### Reference architecture

The transcoding farm after the fix. A zonal VM scale set across three zones; each instance boots from a Premium SSD OS disk and writes scratch output to a Premium SSD v2 data disk tuned for throughput. Finished renditions go to Blob Storage, so the disks hold nothing the business cannot rebuild.

```mermaid
flowchart TB
    Q["Queue Storage<br/>transcode jobs"] --> VMSS
    subgraph VMSS["VM Scale Sets, zonal, zones 1 2 3"]
        VM1["Virtual Machines<br/>zone 1"]
        VM2["Virtual Machines<br/>zone 2"]
    end
    VM1 --> OS1["OS disk<br/>Premium SSD"]
    VM1 --> D1["Data disk<br/>Premium SSD v2<br/>throughput tuned"]
    VM2 --> OS2["OS disk<br/>Premium SSD"]
    VM2 --> D2["Data disk<br/>Premium SSD v2<br/>throughput tuned"]
    VM1 --> BL["Blob Storage<br/>renditions"]
    VM2 --> BL
    DES["Key Vault<br/>disk encryption set key"] -.-> D1
    DES -.-> D2
    BK["Recovery Services vault<br/>image and config backup"] -.-> OS1
```

#### Worked example: sizing the transcoder's scratch disk

Mangesh's measurements from the slow peak, all illustrative: each job writes about 60 GB of intermediate files, peaks at about 400 MB/s and about 4,000 IOPS, and needs no more than 300 GB of space at once.

| Option | What you'd provision | The catch |
|---|---|---|
| Premium SSD | The smallest size whose fixed throughput reaches 400 MB/s, which is far more capacity than 300 GB | You pay for terabytes to get megabytes per second; check the current size table |
| Premium SSD v2 | 512 GiB, 12,000 IOPS, 500 MB/s, set separately | None on the disk. It's a data disk only, so the OS disk stays Premium SSD |
| Ultra Disk | Similar dials, higher ceiling | More than this workload needs |

Premium SSD v2 wins. Then comes the step people skip: comparing the disk with the **VM**. If the VM size's uncached throughput cap were 375 MB/s, the 500 MB/s disk would run at 375 and the peak slowdown would stay. Rasika checks the cap for the chosen size before buying either. Three weeks later, with the queue busier, the team raises the disk to 750 MB/s with one `az disk update`, no detach and no downtime. That's the difference unbundled performance makes.

#### Configure it

```bash
RG=rg-horizon-learn-prod-uks

# Premium SSD v2 data disk: 512 GiB, IOPS and throughput set separately, zone 1
az disk create -g $RG -n disk-horizon-transcode01-data-prod-uks \
  --size-gb 512 --sku PremiumV2_LRS --zone 1 \
  --disk-iops-read-write 12000 --disk-mbps-read-write 500

# Raise throughput later without resizing or detaching
az disk update -g $RG -n disk-horizon-transcode01-data-prod-uks --disk-mbps-read-write 750

# Attempting --os-disk with PremiumV2_LRS fails by design; use Premium_LRS (or Premium_ZRS) for the OS disk
az vm create -g $RG -n vm-horizon-transcode01-prod-uks --zone 1 \
  --image Ubuntu2404 --size Standard_F8as_v7 \
  --storage-sku os=Premium_LRS \
  --encryption-at-host true \
  --attach-data-disks disk-horizon-transcode01-data-prod-uks
```

The IOPS and MB/s values above are **examples**, not recommendations; size them from your own measurements and the current limits for the disk and VM size.

```bicep
resource dataDisk 'Microsoft.Compute/disks@2023-10-02' = {
  name: 'disk-horizon-transcode01-data-prod-uks'
  location: 'uksouth'
  zones: [ '1' ]
  sku: { name: 'PremiumV2_LRS' }
  properties: {
    creationData: { createOption: 'Empty' }
    diskSizeGB: 512
    diskIOPSReadWrite: 12000   // example value
    diskMBpsReadWrite: 500     // example value
    networkAccessPolicy: 'DenyAll'
    publicNetworkAccess: 'Disabled'
    encryption: {
      type: 'EncryptionAtRestWithCustomerKey'
      diskEncryptionSetId: desId
    }
  }
}

param desId string
```

Shape only — check the current API version for `Microsoft.Compute/disks` and the encryption property names.

#### Field notes

**War story.** In month 5 the Insights team moves a self-managed analytics database to a VM with a large Premium SSD v2 disk provisioned with very high IOPS. Benchmarks are disappointing: the disk reports a fraction of its IOPS in use, and latency is high. The cause is the VM. The size they chose has an uncached disk IOPS cap well below what the disk can deliver, so the VM throttles the I/O before it ever reaches the disk. Moving to a VM size with a higher uncached cap fixes it, and the disk's IOPS setting is then lowered to what the workload actually uses. The checklist now says: **always compare the disk's numbers with the VM's numbers before you buy either.**

**Interview check.** *Why can't you create a VM whose OS disk is Premium SSD v2?* One line: Premium SSD v2 is supported only as a data disk; use Premium SSD (or Standard SSD) for the OS disk and Premium SSD v2 for data.

> **Mini-challenge:** A new utility VM's Premium SSD data disk benchmarks brilliantly for the first 20 minutes of a load test, then drops sharply and stays low. Nothing else changed. What's the most likely cause, and what do you do?
>
> <details><summary>Answer</summary>
>
> Credit-based bursting ran out. Smaller Premium SSD sizes bank credits while idle and spend them to burst above their baseline; a sustained test drains them, and the disk falls back to the baseline it was sized for. The fix is to size for sustained load: a larger Premium SSD with a higher baseline, or Premium SSD v2 with the IOPS and throughput you need set explicitly. And re-run benchmarks long enough to get past any burst. A ten-minute benchmark measures the credits, not the disk.
>
> </details>

> 🔗 **Deep dive:** managed disk types as an interview answer are in [Q11 on managed disks](#az-interview-tier1/h-q11-what-are-managed-disks-and-how-do-you-choose-between-disk-types), backup policies for VMs in [Bicep: an Enhanced (hourly) VM backup policy for Tier 1](#az-bcdr/h-bicep-an-enhanced-hourly-vm-backup-policy-for-tier-1), and how storage latency shapes database engines in [Ch 1 · How databases store data on disk and in memory](#db-storage-internals). VM sizes and families are in [Chapter 1](#azs-compute).

### Azure Elastic SAN

#### What it is and the problem it solves

**In plain English:** Elastic SAN is a big shared pool of disk capacity and speed that many machines draw on over the network, like a company's storage array, rented from Azure.

Azure Elastic SAN is a **storage area network as a service**. You buy one pool of block storage capacity and performance, carve it into **volumes**, and connect those volumes to many hosts over **iSCSI**. It went GA on 2024-02-13, and you provision it in **1 TiB** increments. It supports **Azure VMs**, **AKS** and **Azure VMware Solution**, and it is now the storage layer under **SQL Managed Instance next-gen General Purpose** (covered in Chapter 4).

The structure has three levels:

- the **Elastic SAN** resource holds the total capacity and performance you have bought;
- **volume groups** hold the network rules (Private Endpoints or service endpoints) and encryption settings for a set of volumes;
- **volumes** are the block devices that hosts connect to.

**The everyday analogy:** a company car pool instead of one car per employee. Each employee's own car (a managed disk) sits idle most of the day and is sized for that person's longest trip. A pool shares the fleet, so the company buys for the **combined** peak, not the sum of everyone's individual peaks.

Where the analogy breaks: if everyone needs a car at 08:00 on the same Monday, the pool runs dry. Pooled performance only pays when peaks really don't coincide, so measure the combined peak, not the average.

That is the problem it solves. In a large estate, each VM's disk is sized for that VM's worst day, and most of that capacity and performance sits unused. A SAN pools it. It also gives on-premises teams a familiar model (iSCSI volumes, a SAN admin's view of capacity) when they migrate.

#### When to use it and when not

Use Elastic SAN when:

- you run **many** VMs or clusters whose storage peaks do not coincide, and pooled performance is cheaper than per-disk provisioning;
- you are **migrating a SAN-based estate** and want to keep the operating model;
- you want **block storage for AKS** shared across many persistent volumes through the iSCSI CSI driver;
- you need extra datastore capacity for **Azure VMware Solution** without adding hosts.

Do not use it when:

- you have a handful of VMs. Managed disks are simpler and the pooling benefit is small.
- you need a boot disk. Elastic SAN volumes are data volumes.
- you need file-level sharing. Use **Azure Files** or **Azure NetApp Files**.
- your team has no iSCSI experience and no appetite to learn multipath and initiator settings.

**Sibling comparison.** Elastic SAN versus **managed disks** is "pool versus per-VM". Elastic SAN versus **Azure NetApp Files** is "block over iSCSI versus files over NFS and SMB". For SQL MI, you do not choose Elastic SAN directly; next-gen General Purpose uses it under the hood.

**HorizonCloud's verdict.** Not yet. In month 3 HorizonCloud has one transcoding scale set and a few utility VMs, and managed disks are simpler. Rasika records a **revisit trigger** in the standard: when more than about 50 VMs or several AKS clusters run stateful workloads, or when the Insights team brings a SAN-based analytics appliance across, run a pooled-capacity comparison with Jeevan.

> **Boundary check:** Elastic SAN shares capacity and performance across hosts; it doesn't share a file system. Two hosts writing one volume need cluster-aware software, just as with a physical SAN. It can't boot a VM, and a host gets full performance only with the documented multipath set-up.

**Edge cases and exceptions:**

- **A host outside the volume group's network rules can't connect.** The symptom looks like an iSCSI login failure, not a permissions error. Check the volume group's Private Endpoint or service endpoint first.
- **Your own noisy neighbour.** A batch job that saturates the pool slows every volume in it. Per-volume limits exist, but the pool's total is shared; check the current docs for per-volume caps and keep heavy batch work in its own volume group or SAN.
- **Performance comes with capacity.** Base capacity units bring both, so buying performance can force you to buy capacity you don't need. Model both dials before comparing it with managed disks.

#### Production configuration checklist

| Area | Production guidance |
|---|---|
| **Sizing** | Base capacity units add capacity and performance; capacity-only units add capacity alone (check the current docs for the ratio). Size from the combined peak of the hosts, not the sum of their peaks. |
| **Redundancy** | LRS or ZRS for the SAN; ZRS for zone-resilient workloads. |
| **Networking** | Private Endpoints on each volume group; no public access; iSCSI traffic on a dedicated subnet. |
| **Security** | Platform or customer-managed keys per volume group; RBAC on who can create volumes and change network rules. |
| **Host configuration** | Multipath I/O and multiple iSCSI sessions per volume, as the docs describe, to reach full performance. |
| **Backup** | Volume snapshots; export snapshots to managed disk snapshots for longer-term protection. Check the current docs for snapshot support in your scenario. |
| **Cost traps** | Over-buying base units for performance you never pool; forgetting that volumes still bill when hosts are deleted. |

#### Reference architecture

```mermaid
flowchart LR
    subgraph san["Elastic SAN esan-horizon-prod-uks"]
        VG1["Volume group<br/>vg-insights"]
        VG2["Volume group<br/>vg-aks"]
        V1["Volume<br/>analytics data"]
        V2["Volume<br/>AKS persistent volumes"]
        VG1 --> V1
        VG2 --> V2
    end
    PE1["Private Endpoint<br/>vg-insights"] --> VG1
    PE2["Private Endpoint<br/>vg-aks"] --> VG2
    VMA["Virtual Machines<br/>analytics nodes, iSCSI MPIO"] --> PE1
    AKS["Azure Kubernetes Service<br/>iSCSI CSI driver"] --> PE2
    VNET["Virtual Network<br/>storage subnet"] -.-> PE1
    VNET -.-> PE2
```

#### Worked example: when the revisit trigger fires

Fast-forward to a hypothetical year three. Sixty VMs each have a Premium SSD v2 data disk provisioned for their own worst day, about 3,000 IOPS each. Jeevan pulls a month of metrics. The numbers are illustrative:

| Measure | Value |
|---|---|
| IOPS provisioned across 60 disks | 180,000 |
| Highest **combined** IOPS seen in any 5-minute window | 70,000 |
| Why the gap | Nightly analytics peaks at 02:00; the APIs peak at 12:00; they never meet |
| SAN sizing: combined peak plus 20% headroom | 84,000 IOPS |

Pooling would provision less than half the performance. Whether that's cheaper depends on how much base capacity the SAN needs to deliver 84,000 IOPS, and on current prices, so Jeevan prices both options from the pricing pages before anyone decides. The trigger in the standard did its job: it turned "should we use a SAN?" into a measurement.

#### Configure it

Shape only — check the current CLI extension (`elastic-san`) and API version.

```bash
RG=rg-horizon-insights-prod-uks

az elastic-san create -g $RG -n esan-horizon-prod-uks -l uksouth \
  --base-size-tib 10 --extended-capacity-size-tib 10 \
  --sku "{name:Premium_ZRS,tier:Premium}"

az elastic-san volume-group create -g $RG -e esan-horizon-prod-uks -n vg-insights \
  --protocol-type Iscsi

az elastic-san volume create -g $RG -e esan-horizon-prod-uks -v vg-insights \
  -n vol-analytics-01 --size-gib 2048
```

```bicep
resource esan 'Microsoft.ElasticSan/elasticSans@2023-01-01' = {
  name: 'esan-horizon-prod-uks'
  location: 'uksouth'
  properties: {
    sku: { name: 'Premium_ZRS', tier: 'Premium' }
    baseSizeTiB: 10
    extendedCapacitySizeTiB: 10
  }
}

resource vg 'Microsoft.ElasticSan/elasticSans/volumegroups@2023-01-01' = {
  parent: esan
  name: 'vg-insights'
  properties: { protocolType: 'Iscsi' }
}

resource vol 'Microsoft.ElasticSan/elasticSans/volumegroups/volumes@2023-01-01' = {
  parent: vg
  name: 'vol-analytics-01'
  properties: { sizeGiB: 2048 }
}
```

#### Field notes

**War story.** A proof of concept connects a test VM to an Elastic SAN volume with a single iSCSI session and reports throughput far below expectations. The team nearly abandons the idea. The SAN was fine; the host was not configured as the docs describe, with multipath I/O and several sessions per volume. With the documented host settings the numbers match the provisioned performance. The lesson: **block storage over a network is only as fast as the initiator configuration.** Put the host settings in the VM image, not in a wiki page.

**Interview check.** *When would you choose Elastic SAN over managed disks?* One line: when many hosts' storage peaks do not coincide, so a pooled SAN bought for the combined peak costs less than per-VM disks bought for each VM's own peak, or when migrating a SAN-based estate.

> **Mini-challenge:** In month 3, Mangesh suggests moving the transcoding farm's scratch disks to Elastic SAN, "because pooling is cheaper". Is he right?
>
> <details><summary>Answer</summary>
>
> Not for this workload. The farm is queue-driven, so when the queue is busy every VM is busy at once: their peaks coincide, which is the one case where pooling saves nothing. There are also only a handful of VMs, and the team has no iSCSI experience. Premium SSD v2 per VM is simpler and right for now. And for scratch data that can be rebuilt, the VM's local temporary or NVMe disk may beat both, because it's fast and comes with the VM. Rasika's revisit trigger stays as written.
>
> </details>

> 🔗 **Deep dive:** how next-gen General Purpose uses Elastic SAN under SQL Managed Instance is in [Chapter 4](#azs-databases). Stateful storage on AKS, and when to keep state out of the cluster entirely, is in the Kubernetes track, starting with [AKS vs ACA](#k8s-aks-vs-aca).

## Decision matrix for this chapter

The one table to keep open while you design:

| You need… | Choose | Runner-up | Why |
|---|---|---|---|
| Files your code stores and fetches by name | Blob Storage, Hot plus lifecycle rules | Premium block blob | Cheapest per GB, tiers down to Archive, scales to billions of objects |
| Data kept for years and rarely read | Blob Storage, Cold or Archive by lifecycle | — | Respect the 90-day and 180-day minimums; Archive is offline for hours |
| Records nobody may alter or delete | Blob immutable storage, version-level, time-based retention | Legal hold | WORM that even an Owner cannot override once locked |
| A data lake for Spark and Fabric | Blob with hierarchical namespace (Data Lake Storage) | — | Directories, atomic renames, POSIX ACLs |
| A mapped drive for people or legacy apps | Azure Files over SMB | Azure NetApp Files | File locks and SMB semantics; NetApp for top-tier NAS needs |
| Retire a branch file server | Azure Files plus Azure File Sync | — | Local cache, cloud copy, cloud tiering |
| Linux shared POSIX files | Azure Files NFS on premium | Azure NetApp Files | NFS 4.1 on SSD, private network only |
| Cheap, idempotent background jobs | Queue Storage | Service Bus Standard | Simple, cheap, no ordering or DLQ needed |
| Orders, payments, ordered or deduplicated messages | Service Bus | — | Sessions, duplicate detection, DLQ, transactions |
| A key-value lookup on a tiny budget | Table Storage | Cosmos DB for Table | Keys-only index, no provisioning |
| VM OS disk | Premium SSD | Standard SSD for dev | Premium SSD v2 and Ultra cannot be OS disks |
| VM database data disk | Premium SSD v2 | Ultra Disk | IOPS and throughput set separately from size |
| Block storage pooled across many hosts | Elastic SAN | Managed disks | Buy for the combined peak; iSCSI to VMs, AKS and AVS |

And the same choice as a flowchart, for the first question you ask in any design review:

```mermaid
flowchart TB
    START["What is the data, and who reads it?"] --> Q1{"A server needs a<br/>block device?"}
    Q1 -->|"Yes, one server"| MD["Managed disks"]
    Q1 -->|"Yes, many hosts pooled"| ES["Elastic SAN"]
    Q1 -->|"No"| Q2{"Mounted as a<br/>drive or share?"}
    Q2 -->|"Yes"| AF["Azure Files"]
    Q2 -->|"No"| Q3{"Small messages<br/>for workers?"}
    Q3 -->|"Order-free, idempotent"| QS["Queue Storage"]
    Q3 -->|"Ordered, transactional"| SB["Service Bus"]
    Q3 -->|"No"| Q4{"Key lookups<br/>of small records?"}
    Q4 -->|"Yes"| TS["Table Storage"]
    Q4 -->|"No, whole files"| BS["Blob Storage<br/>tiers, lifecycle, WORM"]
```

### Production checklist

Every storage resource at HorizonCloud now passes this list before it reaches production:

1. **Account baseline:** `StorageV2` unless a premium kind is justified; ZRS by default, GZRS for data that must survive a region; TLS 1.2; HTTPS only.
2. **No anonymous access:** `allowBlobPublicAccess: false`, enforced by Azure Policy.
3. **No keys:** `allowSharedKeyAccess: false`; managed identities with data-plane RBAC roles scoped to the container, share, queue or table; user delegation SAS only, short-lived.
4. **No public network:** `publicNetworkAccess: Disabled`; a Private Endpoint per sub-resource in use; Private DNS zones linked centrally.
5. **Encryption:** CMK and infrastructure encryption for regulated data; encryption at host and disk encryption sets for VM disks.
6. **Data protection:** soft delete, versioning and change feed for blobs; share soft delete and Azure Backup for files; snapshots and Azure Backup for disks.
7. **Retention:** a lifecycle policy for every container that grows, with thresholds that respect the 30, 90 and 180-day minimums; version-level immutability for regulated records, locked only through a reviewed pipeline.
8. **Queues:** idempotent handlers, poison handling and alerts; anything financial on Service Bus.
9. **Disks:** Premium SSD OS disks; Premium SSD v2 data disks where available; VM caps checked against disk performance; unattached disks reported weekly.
10. **Observability and threat protection:** resource logs to Log Analytics; Defender for Storage with malware scanning on upload containers; alerts on availability, latency, authorisation failures and capacity.
11. **Cost:** a monthly review with FinOps of tier distribution, early-deletion charges, transaction counts and orphaned disks.

## Check your understanding

1. A blob is moved to Cold on day 60 and deleted on day 100. Is there an early-deletion charge?

<details><summary>Answer</summary>

Yes. Cold has a 90-day minimum and the blob spent 40 days there, so you pay for the remaining 50 days.

</details>

2. Why is the Learn media account GRS rather than the production default, ZRS?

<details><summary>Answer</summary>

Its raw uploads move to Archive, and the Archive tier doesn't support ZRS, GZRS or RA-GZRS.

</details>

3. A legacy CMS on four VMs needs one shared folder with file locking. Blob, Azure Files or a managed disk?

<details><summary>Answer</summary>

Azure Files. Blob has no file locking, and a managed disk attaches to one VM (shared disks are for clusters that coordinate their own writes).

</details>

4. The file share works from an Azure VM but not from the office. What's your first guess?

<details><summary>Answer</summary>

Outbound TCP 445 is blocked. Use a private path over VPN or ExpressRoute, or Azure File Sync.

</details>

5. Thumbnail jobs and "payment captured" messages: which goes on Queue Storage and which on Service Bus?

<details><summary>Answer</summary>

Thumbnails on Queue Storage: cheap, order-free and idempotent. Payments on Service Bus: duplicate detection, sessions and a dead-letter queue.

</details>

6. A 300 GB database disk needs 500 MB/s. Why is Premium SSD v2 usually the answer, and what else must you check?

<details><summary>Answer</summary>

It sets throughput and IOPS separately from size, so you don't buy terabytes for speed. Check the VM size's uncached throughput cap too, or the disk can't deliver it.

</details>

## Key takeaways

- A **storage account** is one front door for four services. Redundancy, network rules, encryption and the way callers authenticate are account-wide decisions, so split accounts by purpose and data classification.
- **ZRS** is the production default; **GZRS** when you must survive a region. Azure Files cannot use RA-GRS or RA-GZRS, and Archive cannot use ZRS, GZRS or RA-GZRS.
- Blob tiers trade storage cost for access cost: **Hot**, **Cool** (30-day minimum), **Cold** (90-day minimum) and **Archive** (180-day minimum, offline, needs rehydration). Use **lifecycle rules** that respect those minimums, driven by measured access.
- **Immutable storage** gives you WORM retention that even an Owner cannot undo once a policy is locked. Test unlocked; lock through a pipeline.
- Prefer **Microsoft Entra ID with RBAC data roles** and managed identities. Turn **Shared Key** off. When someone outside needs a link, issue a short-lived **user delegation SAS**.
- **Azure Files** is for mounting, not for apps that can speak HTTP; **Azure File Sync** retires branch file servers. Port 445 is the classic connectivity trap.
- **Queue Storage** is a cheap to-do list; **Service Bus** is registered post. Anything involving money, order or deduplication goes to Service Bus.
- **Table Storage** indexes only PartitionKey and RowKey. Design the keys for the hot query, and move to Cosmos DB for Table when you need more.
- **Premium SSD v2 cannot be an OS disk.** It is the default for production data disks because IOPS and throughput are set separately from size. Always check the **VM's** disk limits as well as the disk's.
- **Elastic SAN** pools block storage across many hosts in 1 TiB increments and now underpins SQL Managed Instance next-gen General Purpose. Use it when pooling pays, not by default.

## Sources

- Access tiers for blob data (Hot, Cool, Cold, Archive and minimum retention): https://learn.microsoft.com/azure/storage/blobs/access-tiers-overview
- Blob rehydration from the Archive tier: https://learn.microsoft.com/azure/storage/blobs/archive-rehydrate-overview
- Lifecycle management overview: https://learn.microsoft.com/azure/storage/blobs/lifecycle-management-overview
- Immutable storage for blob data: https://learn.microsoft.com/azure/storage/blobs/immutable-storage-overview
- Shared access signatures overview: https://learn.microsoft.com/azure/storage/common/storage-sas-overview
- Prevent Shared Key authorisation: https://learn.microsoft.com/azure/storage/common/shared-key-authorization-prevent
- Azure Storage redundancy (page dated 2026-08-11): https://learn.microsoft.com/en-us/azure/storage/common/storage-redundancy
- Azure Files introduction: https://learn.microsoft.com/azure/storage/files/storage-files-introduction
- Azure File Sync introduction: https://learn.microsoft.com/azure/storage/file-sync/file-sync-introduction
- Queue Storage introduction: https://learn.microsoft.com/azure/storage/queues/storage-queues-introduction
- Storage queues and Service Bus queues compared: https://learn.microsoft.com/azure/service-bus-messaging/service-bus-azure-and-storage-queues-compared-contrasted
- Service Bus quotas and message sizes: https://learn.microsoft.com/azure/service-bus-messaging/service-bus-quotas
- Table Storage overview: https://learn.microsoft.com/azure/storage/tables/table-storage-overview
- Managed disk types, including Premium SSD v2: https://learn.microsoft.com/azure/virtual-machines/disks-types
- Azure Elastic SAN introduction: https://learn.microsoft.com/azure/storage/elastic-san/elastic-san-introduction
- Defender for Cloud plans, including Defender for Storage: https://azure.microsoft.com/pricing/details/defender-for-cloud/
