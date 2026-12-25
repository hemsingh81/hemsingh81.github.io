---
title: Chapter 3 · Storage accounts and managed disks
track: Azure Services Field Guide
date: 2026-12-02
summary: How HorizonCloud chooses, sets up and secures Azure storage. It covers the storage account, Blob Storage tiers and lifecycle rules, locked (WORM) storage, SAS and Entra RBAC, Azure Files, queues, Table Storage and VM disks (including Premium SSD v2 and Ultra Disk) and Elastic SAN.
---

One bar in the chart is twice as high as last month. No server failed, no alarm rang, and every video still plays. So what happened?

After this chapter, you can find out. You can also choose the right store and the right tier for each kind of file, and keep it safe.

## Learning objectives

After reading this page, you'll be able to:

- Explain what a storage account is and which settings it controls.
- Choose a redundancy option and a blob tier.
- Control access with Microsoft Entra ID and short-lived links.
- Choose between Blob, Files, Queue, Table and disks.

## In short

Azure storage comes in two shapes. Almost every mistake in this chapter comes from mixing them up.

The first shape is the **storage account**. Think of it as a building with one street address and four shops inside. The address is a DNS name (a web name) such as `sthorizonlearnproduks.blob.core.windows.net`. The shops are:

- **Blob Storage**, for files your code reads and writes over HTTPS. Examples are videos, images, invoices, backups and data lake files.
- **Azure Files**, for shared folders. People and servers connect to them like a network drive, over SMB or NFS (two file-sharing protocols).
- **Queue Storage**, a simple list of small messages waiting for background work.
- **Table Storage**, a cheap key-value store (you give a key, you get the value) for simple lookups.

Everything inside one account shares the same settings:

- how many copies Azure keeps;
- the network rules;
- the encryption keys;
- the way you prove who you are.

So you decide these once per account. When two workloads need different answers, you use separate accounts.

The second shape is **block storage for virtual machines**. A **managed disk** is a virtual hard drive. Azure connects it to one VM (or, for shared disks, a few).

You choose a disk type by the speed you need: latency (delay), IOPS (reads and writes per second) and throughput (amount of data per second). The types are **Standard HDD**, **Standard SSD**, **Premium SSD**, **Premium SSD v2** and **Ultra Disk**.

**Elastic SAN** is one shared pool of block storage for many VMs and AKS clusters. A SAN (storage area network) does the same job in a company's own datacentre.

The most important decisions, in one list:

| Decision | Default answer for HorizonCloud |
|---|---|
| Account kind | General-purpose v2 (`StorageV2`), Standard performance. Use Premium block blob only for busy paths with small objects that need low delay. |
| Redundancy (copies) | ZRS in production. GZRS when the data must survive losing a region. LRS for dev and for data you can rebuild. |
| Blob tiers | Hot for active data. Cool after 30 days, Cold after 90 and Archive after 180. **Lifecycle rules do the moving**, never a person. |
| Who can read data | Microsoft Entra ID, with RBAC data roles and managed identities (an identity Azure manages for your app). Shared Key access is off. Use a user delegation SAS in the rare case that needs a link. |
| Network | Public network access is off. Use Private Endpoints (private addresses) for each sub-resource (blob, file, queue, table, dfs). |
| Records you must keep | Immutable (WORM, cannot be changed) storage with a retention policy for a set time. Lock it only after a test. |
| VM disks | Premium SSD for OS disks. Premium SSD v2 for most data disks. Ultra Disk only for the very fastest needs. |

Remember these two rules before you read more. **Premium SSD v2 cannot be an OS disk.** And every blob tier below Hot has a **minimum stay**. It is 30 days for Cool, 90 for Cold and 180 for Archive. If you move or delete a blob earlier, you still pay for the rest of that time.

> 🔗 **Deep dive:** this chapter is the list of services. For copy calculations, zones and recovery targets, see [Ch 7 · Zones, BCDR and composite SLAs](#az-bcdr). For Private Endpoint DNS, see [Ch 4 · Private endpoints and the DNS trap](#az-private-endpoints-dns). For how managed identity works inside, see [Ch 4 · Managed identities and Key Vault](#sec-managed-identity).

## Words you need

| Word | Simple meaning |
|---|---|
| Storage account | A named home for your data, with shared settings |
| Blob | Any file stored in Blob Storage |
| Tier | A price level: cheaper to store usually means dearer to read |
| Redundancy | How many copies Azure keeps, and where |
| Availability zone | A separate datacentre building inside one region |
| Entra ID | The Microsoft service that knows who users and apps are |
| RBAC | Permissions given by role |
| SAS | A special link that gives limited access for a limited time |
| Private Endpoint | A private network address for an Azure service |
| WORM / immutable | You can write it once. Nobody can change or delete it for a set time |
| IOPS | Reads and writes per second |
| Throughput | How much data moves per second |
| Latency | How long one request takes |
| Poison message | A message that fails every time you try to process it |

## The business problem

It is Monday, 09:30, in the meeting room in Manchester. Ashok's first slide is one bar chart. One bar is twice as tall as it was a month ago.

"This," he says, pointing at it, "is mostly videos that nobody has opened since the day they were uploaded." Across the table, Shweta has a browser open. It plays a paid course video from a plain URL, with no sign-in at all. She turns her laptop round and says nothing.

It is **month 3** at HorizonCloud.

- Horizon Learn, the video-learning product, went live six weeks ago.
- Horizon Shop has been taking orders since month 1.
- The auditors have just told the finance team which records it must keep, and for how long.

Sunita, the CEO, opens the Monday review. Ashok, the FinOps (cloud cost) analyst, has three slides.

The first slide is the storage bill. It has doubled in a month. It is now the third-largest line on the Azure invoice. Ashok found that almost all of it comes from one storage account, `sthorizonlearn01`.

This account holds every raw lecture video that instructors upload, every converted copy that the video player plays, and every thumbnail (small preview picture). All of it is in the **Hot** tier.

The raw uploads are read only once, in their first hour, by the transcoder (the program that converts video). After that nobody touches them. But they cost the same as files read every minute.

The second slide is a finding from Shweta, the security engineer. Amit created `sthorizonlearn01` on day 2 of the Learn build. He needed a place for videos. The portal offered a storage account. He kept the default settings that got things working fastest:

- The folder (container) with the converted videos lets anyone on the internet read it. This was done so the web player could get files without a token.
- The web app connects with the **account key** (the master password), kept in an app setting. Anyone who can read the app's settings can read, change or delete everything in the account.
- The account accepts connections from any network.

This is not Amit's fault. HorizonCloud had no storage standard in month 1, and all his choices worked. But the account key is the master key to the whole building. It has already been pasted into two developer laptops and a build pipeline log.

The third slide is from the finance team. The auditors want Horizon Shop's invoices and payment receipts kept for a fixed number of years. The finance team uses seven. The exact number is a legal question for your own auditors.

They also want proof that nobody, not even an administrator, could have changed or deleted them in that time. Today those PDFs are in a normal container. Any engineer with Contributor rights could delete them.

Vikram, the CTO, adds two more problems from the engineering work list:

1. The Horizon Learn content team still uses a file server in the Manchester office. Course scripts, slides and raw video are on a Windows shared folder. The team wants to keep their mapped drive (the network drive letter). But the server's disks are failing and nobody wants to buy a new server.
2. The video conversion servers are Azure VMs. Each VM writes temporary files to a data disk. The jobs have become slower at busy times. Amit tried to fix this by moving the VMs' OS disks to Premium SSD v2. The portal refused.

Ritu, the cloud platform lead, owns HorizonCloud's standards for services. She asks you, the new principal architect, to write the storage standard and use it to fix these five problems. By the end of this chapter you will have:

- a list of minimum settings that every new storage account must have;
- a tier and lifecycle design that lowers the Learn storage bill without deleting anything the business needs;
- locked (immutable) storage for the Shop invoices;
- a shared folder for the content team that works in both the office and Azure;
- the right queue for each kind of background job;
- a cheap lookup table to check certificates;
- a disk standard for every VM, and an answer to "does HorizonCloud need Elastic SAN?"

Here is the design you are working towards.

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

> [!TIP]
> Split storage accounts by purpose and by how sensitive the data is.

Before you choose between Blob, Files, Queue and Table, you must understand the box that holds them all. Most settings for security, reliability and cost belong to the **account**, not to each service.

### What an account is

**In plain English:** a storage account is a named home for your data in one region. Its name becomes the web address of everything inside it. Its settings apply to everything inside it.

**The everyday analogy:** a block of flats with one street address. Blob, file, queue and table are flats with their own door numbers. But the whole building shares the postcode, the security desk and the fire rules.

"Then we move this account to West Europe," Nisha says. "Many of our learners live there."

"An account doesn't move," Ritu says. "It's a building. You put up a new one over there and carry the boxes across."

The same is true for a setting that is fixed at creation: you copy the data into a new account.

A storage account is a named resource in one region. It gives you a unique name space in Azure. The account name becomes part of every endpoint (web address):

| Service | Endpoint shape |
|---|---|
| Blob Storage | `https://<account>.blob.core.windows.net` |
| Data Lake Storage (hierarchical namespace) | `https://<account>.dfs.core.windows.net` |
| Azure Files | `https://<account>.file.core.windows.net` |
| Queue Storage | `https://<account>.queue.core.windows.net` |
| Table Storage | `https://<account>.table.core.windows.net` |
| Static website | `https://<account>.<zone>.web.core.windows.net` |

Account names must be unique across the world. They have 3 to 24 characters, with only lower-case letters and digits. That is why HorizonCloud's naming standard removes the hyphens for storage: `sthorizonlearnproduks`, not `st-horizon-learn-prod-uks`.

There are a few **account kinds**. In real work you will see these:

- **General-purpose v2** (`StorageV2`, Standard performance). The default. It supports all four services and all the blob tiers. Use it unless you have a clear reason not to.
- **Premium block blobs** (`BlockBlobStorage`). Blobs on SSD (fast disks). Delay is lower and steadier for small files and many requests. The account itself has no Cool, Cold or Archive tiers.
- **Premium file shares** (`FileStorage`). Azure Files on SSD. You need this account kind for NFS file shares.
- **Premium page blobs.** Rare today, because managed disks have replaced most uses.

Older kinds still exist in old systems: general-purpose v1 and the legacy blob storage account. Upgrade them to general-purpose v2. The upgrade happens in place, but it can change what you pay per transaction. Check the current docs before you move a large system.

> **Boundary check:** an account is a limit for security and settings. It does not promise performance. Each account has maximum targets for requests and bandwidth. A very busy workload can get "server busy" errors (this is called throttling), and that slows its neighbours too. Check the current targets before you put a busy workload in a shared account.

**Edge cases and exceptions:**

- **Names are global.** An account name is unique across all Azure customers, so your planned name may be taken. Put a suffix rule in the naming standard. Create accounts from IaC (infrastructure as code), not by hand.
- **Some settings are decided once.** You can set infrastructure encryption only at creation. You cannot turn hierarchical namespace (real folders) off after you turn it on. Put these in the template on day one, not in the portal on day 90.
- **No region move.** You cannot move an account to another region in place. Plan a copy with AzCopy or object replication, then switch every client to the new address.

### Redundancy: how many copies, and where

**In plain English:** redundancy is how many copies Azure keeps and how far apart they are. Copies further apart cost more and survive bigger disasters. But copies in another region are always a little behind.

Every account keeps several copies of your data. You choose where the copies are. These are the options, from the checked facts for this track:

| Option | What it does | Designed durability |
|---|---|---|
| **LRS** | 3 copies in one datacentre | 11 nines |
| **ZRS** | Copies in 3 or more availability zones in the region | 12 nines |
| **GRS** and **RA-GRS** | LRS in the main region, plus an LRS copy in the paired region that is updated a bit later (asynchronous) | 16 nines |
| **GZRS** and **RA-GZRS** | ZRS in the main region, plus an LRS copy in the second region that is updated a bit later | 16 nines |

Some rules go with that table:

- The **RA-** options let you **read** from the second region at any time, with a read SLA (promised uptime) of 99.99%. Without RA, you can reach the second region only after a failover (switching over).
- Copying to another region is **asynchronous** (it happens after the write). If the main region fails, the last few minutes of writes may not be in the second region yet. **Geo priority replication** makes this gap smaller for block blobs: an RPO (most data you can lose, in time) of 15 minutes or less.
- **Azure Files does not support RA-GRS or RA-GZRS.** The **Archive tier does not support ZRS, GZRS or RA-GZRS.** People often miss both of these in design reviews.

**The everyday analogy:** LRS is three copies of a paper in one cabinet. ZRS is three copies in three buildings in the same office park. GRS also posts a copy to an office in another city. The post takes time, so that copy is always a little behind.

But you can phone the other office and ask about its copy. You cannot see Azure's second copy until a failover, unless you pay for RA- read access. Also, a person must decide to fail over, knowing the last few minutes of data may still be on the way.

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

HorizonCloud's standard follows that tree:

- Production accounts use **ZRS** by default.
- Accounts that the business cannot lose, such as the invoice archive, use **GZRS**.
- Temporary conversion files and dev accounts use **LRS**.

Some Azure regions have no availability zones and no paired region. Check both before you promise a customer a recovery target.

**A worked example: the afternoon UK South stops working.** This is an illustration. The region of the invoice archive has a big outage at 14:00. The account is GZRS.

Its **Last Sync Time** (last time the second copy was up to date) says 13:52. Everything written before 13:52 is safe in the second region. Invoices from the last eight minutes may not be.

Ritu's runbook (written steps for an incident) asks three questions before anyone starts a failover:

1. Can the Shop wait for the region to come back?
2. Can we create those eight minutes of invoices again from the orders database?
3. Who approves the data loss?

Only then does she start a customer-managed failover. After it, the account usually has no second-region copy until you turn it on again. So the last step in the runbook is to turn it on again. Check the current docs for the state each failover type leaves the account in.

"Three copies," Amit says. "So we don't need a backup."

"Delete one file," Shweta says. "Then look for the other two."

> **Boundary check:** redundancy protects you from broken hardware, a lost zone or a lost region. It does not protect you from yourself. If you delete or overwrite a blob, every copy is deleted or overwritten within seconds. For that you need soft delete, versioning, immutability and backups.

**Edge cases and exceptions:**

- **The second region is the paired region, not your DR (disaster recovery) region.** UK South's pair is UK West. But HorizonCloud's DR region is West Europe. A West Europe copy of the system would have to read the UK West data from another region. If you need the data in West Europe, use object replication to an account there.
- **Changing redundancy takes time.** Some changes move data while the account stays live, and can take hours or days. Others need you to copy the data. Check the current conversion table before you promise a date.
- **GZRS and Archive do not work together.** That is why the Learn video account uses GRS. The invoice archive uses GZRS, so it never uses the Archive tier.

> 🔗 **Deep dive:** See [RPO and RTO: two numbers that design everything](#az-bcdr/h-rpo-and-rto-two-numbers-that-design-everything). It covers the full redundancy decision, Last Sync Time and customer-managed failover. It also shows how RPO and RTO (time to recover) shape the design. See also the interview answer [Q9 on storage account types and redundancy](#az-interview-tier1/h-q9-which-storage-account-types-and-redundancy-options-are-there-and-how-do-you-choose).

### The account baseline every HorizonCloud account must meet

**In plain English:** the baseline is a short list of settings. Every account must have them before it holds real data. A tool enforces them, so nobody has to remember.

**The everyday analogy:** building rules for a new house. Every house must have smoke alarms, door locks and safe gas pipes, and an inspector checks. Azure Policy is the inspector. But a house built before the rules usually stays as it is. Azure Policy can report on old accounts. For some settings it can also change them, and that can break anything that depended on the old setting.

Ritu's storage standard starts with settings for **every** account, whatever it stores. Azure Policy enforces them in the landing zone (the standard, pre-built Azure environment). So one click in the portal cannot silently undo them.

| Setting | Baseline value | Why |
|---|---|---|
| Public network access | Disabled (`publicNetworkAccess: Disabled`) | All data requests must come through Private Endpoints. |
| Anonymous blob access | Not allowed (`allowBlobPublicAccess: false`) | Nobody can make a container public by mistake. New accounts already default to this. Set it anyway. |
| Shared Key authorisation | Disabled (`allowSharedKeyAccess: false`) | Account keys, and SAS tokens signed with them, stop working. Identity is the only way in. |
| Minimum TLS version | TLS 1.2 | TLS is the encryption for data in transit. Azure Storage is removing older versions. Check the current docs for the date, but do not wait for it. |
| Secure transfer required | On (`supportsHttpsTrafficOnly: true`) | No unencrypted HTTP. |
| Infrastructure encryption | On for regulated data (data under legal rules) | A second layer of encryption for stored data. You must set it when you create the account. |
| Customer-managed keys | For regulated data | You keep the keys in Key Vault or Managed HSM. A user-assigned managed identity reads them. |
| Diagnostic settings | Resource logs to Log Analytics | Shows who read, wrote and deleted what. |
| Defender for Storage | On, with malware scanning for upload containers | Alerts for unusual access, and virus checks for uploaded files. |
| Resource lock | `CanNotDelete` on production accounts | Stops anyone deleting the account with one click. |

Two of these need more explanation.

**Turning off Shared Key** is the biggest security improvement you can make to a storage account. It also breaks the most things on the day you do it. Some older tools and SDK (code library) methods still expect an account key.

1. Turn it off in dev first.
2. Watch the logs for failed Shared Key requests for a week.
3. Fix what breaks.
4. Only then turn it off in production.

**Private Endpoints** are set up for each sub-resource. An account with both blobs and queues needs two endpoints: one for `blob` and one for `queue`. Each has its own Private DNS zone (`privatelink.blob.core.windows.net`, `privatelink.queue.core.windows.net` and so on).

If you add Data Lake work later, you also need a `dfs` endpoint. If you forget one, apps inside the VNet (your private network) cannot find that service's address, and there is no clear error.

> **Watch out!** When you turn off public network access, the Azure portal's data browser also stops working from your laptop. It works only if your laptop reaches the account through the private network. Platform teams often learn this during an incident. Plan a jump host (a safe server you log in through) or a VPN route for operators before you need it.

> **Boundary check:** the baseline closes the common doors: anonymous reads, account keys and public networks. It does not decide who *inside* may read which container. A managed identity with Storage Blob Data Contributor on the whole account can still read every container. So give data roles at container level. For example, the course page needs the thumbnails, but not the raw lectures.

**Edge cases and exceptions:**

- **Functions use a key for their own storage by default.** Many Function Apps connect to their storage with a connection string. Change them to an identity-based connection before you turn off Shared Key. If you don't, the app will not start.
- **Use `CanNotDelete`, not `ReadOnly`.** A `ReadOnly` lock also blocks actions that are sent as POST requests, such as listing keys. This breaks tools in unexpected ways.
- **A policy that fixes old accounts can break old apps.** A `modify` policy can turn off public network access on an existing account. Then any client without a Private Endpoint is cut off. First audit (report only), then fix the clients, then enforce.

> 🔗 **Deep dive:** A storage account can be left open to the public. A landing zone prevents this. For the story, see [Week 1: the storage account with a public front door](#az-hierarchy-alz/h-week-1-the-storage-account-with-a-public-front-door).

#### Worked example: one account becomes three

`sthorizonlearn01` held everything because one account was the first thing that worked. Compare its contents with the baseline. They need three different sets of account settings:

| Data | What it needs at account level | New account | Redundancy |
|---|---|---|---|
| Learn videos, raw and converted | Blob tiers down to Archive. An origin for Front Door Private Link. The transcoder's identity. | `sthorizonlearnproduks` | GRS, because Archive cannot use ZRS or GZRS |
| Content team files | Premium file storage, SMB with Kerberos (Windows sign-in), File Sync | `sthorizoncontentproduks` | ZRS (Premium) |
| Shop invoices and receipts | Version-level immutability. Must survive losing a region. No tiers needed. | `sthorizonshopinvproduks` | GZRS |

Each row differs from the others on something only the account can set: kind, redundancy, or who may have a role on it. That is the test for splitting accounts. "A different team" is not enough reason. "A different account setting" is.

> **Mini-challenge:** Amit asks a fair question. "The invoice account is GZRS, with 16 nines of durability. Why do we also need immutability and soft delete?" What do you tell him?
>
> <details><summary>Answer</summary>
>
> Durability protects against Azure losing your data: a broken disk, or a zone or region going down. Sixteen nines makes that extremely unlikely. It does nothing about **people** losing your data.
>
> A script can delete the `invoices` container. An attacker with a stolen identity can do the same. Every copy in every region is then deleted within seconds, because replication copies the delete too.
>
> Immutability stops the delete while the retention time is running. Soft delete and versioning let you get back everything else. The auditors asked for proof that nobody **could** have changed the invoices. Only immutability gives that proof.
>
> </details>

## The storage services

Blob, Files, Queue and Table share one account, but they do four different jobs. A good choice starts with the person or program that opens the data.

> [!CAUTION]
> A locked immutability policy can't be undone, even by an Owner. Test it unlocked first.

### Azure Blob Storage

#### What it is and the problem it solves

**In plain English:** Blob Storage keeps files of any kind, each with its own web address. You pay for how much you store and how often you use it. You can move rarely used files to cheaper, slower levels.

Blob Storage is Azure's **object store** (a store for whole files). A blob is a file plus some metadata (information about the file). It lives in a **container**, inside an account. You read and write it over HTTPS with a URL.

In the normal "flat" layout there are no real folders. A name like `courses/azure-101/lesson-3/1080p.mp4` is one piece of text. Tools show the slashes as folders.

**The everyday analogy:** a self-storage warehouse. You rent units (containers), put boxes in them (blobs) and label each box. The warehouse does not care what is inside. It charges you for floor space and for each time someone opens the door. It also offers cheaper floors, far from the entrance, if you promise to visit rarely.

In a real warehouse, all the far floors take longer to reach. In Azure, Cool and Cold answer just as fast as Hot. Only Archive is really far away. Getting a file back from it takes hours.

There are three blob types:

- **Block blobs**, for almost everything: documents, images, videos, backups and data lake files. A large upload is split into blocks, then joined at the end.
- **Append blobs**, made for adding data to the end, such as logs.
- **Page blobs**, made of 512-byte pages that you can read and write in any order. Managed disks are built on them. You rarely create one yourself.

**Access tiers** are the "floors" of the warehouse. A lower tier costs less to store, but more to use, and can be slower:

| Tier | Minimum stay | Read latency | Typical use |
|---|---|---|---|
| **Hot** | None | Milliseconds | Data you read or write often |
| **Cool** | **30 days** | Milliseconds | Data you read sometimes and keep at least a month |
| **Cold** | **90 days** | Milliseconds | Data you rarely read and keep at least three months |
| **Archive** | **180 days** | **Hours**. Offline until you bring it back | Data you must keep but almost never read |

People often forget the minimum stay. Say you move a blob to Cool, and after 10 days you delete it or move it again. You pay an **early deletion** fee for the other 20 days.

Archive is a different kind of thing. An archived blob is **offline**. You cannot read it until you **rehydrate** it (bring it back online).

You can change its tier back to Hot, Cool or Cold, or copy it to an online tier. This takes hours. A high-priority option is faster for smaller blobs.

Check the current docs for the exact times before you write a number in a runbook.

Blob Storage also has features that do much more than just store files:

- **Soft delete** for blobs and containers. You can recover deleted data for a set number of days.
- **Versioning.** It keeps the old version each time a blob is overwritten.
- **Point-in-time restore** for block blobs. It returns a container to an earlier moment.
- **Change feed**, a list in time order of every create, update and delete.
- **Lifecycle management**, which moves or deletes blobs by rule.
- **Immutable storage**, which lets you write once and read many times (WORM) for a period you choose.
- **Object replication**, which copies block blobs between accounts a bit later, for example to a second region.
- **Blob index tags**, key-value labels that you can search across a whole account.
- **Hierarchical namespace** (Data Lake Storage). It adds real folders, renames that happen in one step, and POSIX-style ACLs (Linux-style permission lists) for analytics tools.
- **SFTP** and **NFS 3.0** endpoints, for programs that cannot use HTTPS.

#### When to use it and when not

Use Blob Storage when:

- your code saves and reads whole files by name: user uploads, media, documents, exports and backups;
- you serve static files (files that don't change per user) through a CDN or Azure Front Door;
- you are building a data lake (turn on hierarchical namespace when you create the account, because you cannot turn it off later);
- you need cheap long-term storage with tiers, or WORM storage that satisfies a regulator.

Do not use it when:

- many machines need to open the **same file** with file locks and partial writes, like editing an Office document on a shared drive. Use **Azure Files**.
- a VM needs a **block device** (a raw disk) with a file system on it. Use a **managed disk** or **Elastic SAN**.
- you need to **search** inside the data by field. Keep the file in Blob and the searchable details in a database.
- you are using blobs as a message queue by checking a container again and again for new files. Use **Event Grid** blob-created events to react, and a **queue** for work tasks.

**Compare the similar services.** People often confuse Blob and Azure Files.

| Point | Blob | Azure Files |
|---|---|---|
| What it is | An HTTP object store | A network file system (SMB or NFS) |
| Cost and size | Cheapest per GB; holds huge numbers of files | Higher cost per GB |
| Locks and mounting | No file locking | Has locks; Windows, Linux and macOS can connect to it as a drive |
| Tiers | Has tiers | No Cool, Cold or Archive tiers of the same kind |

Ask one question: "Does a program open this with a drive letter or mount point (a connected folder), or with a URL?" For example, the content team opens `H:`, so that is Azure Files. The video player opens a URL, so that is Blob.

Inside Blob, the key decision is **which tier, and when**. Ashok studied `sthorizonlearn01` and found a clear pattern for Horizon Learn:

| Data | Access pattern | Right tier |
|---|---|---|
| Raw uploads | The transcoder reads them once in the first hour. Then they are kept in case the video must be converted again. | Hot for 1 day, Cool until day 90, then Archive |
| Converted videos of active courses | Played all the time | Hot |
| Videos of courses that nobody has viewed for 60 days | Few views, but must still play at once | Cool (or Cold after 90 days with no access) |
| Thumbnails | Small and read often | Hot, always |
| Course exports for company customers | Downloaded once, kept 30 days | Hot, then delete on day 30 |

Look at the row for videos nobody has viewed for 60 days.

"Archive would be cheapest," Ashok says.

"Then you explain it to the learner," Ritu says. "They press Play, and the lesson starts in a few hours."

That is why **Cold** exists. It is online like Cool, cheaper to store, and more expensive to read. If data must still answer in milliseconds, do not go lower than Cold.

**Lifecycle management** is the tool that applies the table. A lifecycle policy is a JSON document on the account with a list of rules. Each rule has a **filter** (blob type, start of the name, blob index tags) and **actions** based on the blob's age:

- since it was **created**;
- since it was **last modified** (changed);
- since it was **last accessed** (used), if you turn on last-access-time tracking.

The actions are:

- move to Cool, Cold or Archive;
- move back to Hot when someone uses the blob (only with last-access tracking);
- delete;
- the same actions for old versions and snapshots.

Rules run on a schedule, about once a day. A new policy can take a day or more to act on existing blobs. So do not test a lifecycle rule by waiting ten minutes.

> **Aha!** Azure counts the minimum stay from when the blob **entered that tier**, not from when it was created. Say a rule moves blobs to Cool on day 30 and to Archive on day 45. Every blob then pays an early-deletion charge, because it spent only 15 of its 30 Cool days there. Match your rule days to the minimum stays. If a blob enters Cool on day 30, do not move it before day 60. If it enters Cold on day 60, do not move it to Archive before day 150.

**Immutable storage** is what the auditors asked for. It makes blobs **WORM** (write once, read many). After a blob is written, people can read it but cannot change or delete it until the retention time ends. There are two kinds of policy:

- **Time-based retention.** Nobody can change or delete a blob for a set time after it was written. A policy starts **unlocked**, so you can test it, shorten it or delete it. After you **lock** it, nobody can shorten the time or remove the policy, not even an Owner or Microsoft support. You can still make it longer.
- **Legal hold.** Blobs are protected until someone removes the hold. There is no end date. Holds have tags, so you know which legal case they belong to.

You can set these at two levels:

- **container** level: the policy covers every blob in the container;
- **version** level: each blob version gets its own policy. This needs versioning turned on.

Version-level immutability is more flexible. Choose it for new designs. Microsoft has had immutable storage checked against rules such as SEC Rule 17a-4(f). Check the current compliance documents for the exact list your auditors care about.

> **Watch out!** A locked time-based policy really is permanent. You cannot delete the container. You also cannot delete the **account** while it holds protected blobs. A typing mistake that locks 70 years instead of 7 costs you for 70 years. Lock policies only through a reviewed pipeline (automated deployment), never by hand. Test every policy unlocked first.

The last big choice is **SAS or Microsoft Entra RBAC**. It is about how a caller proves it may use the data.

- A **shared access signature (SAS)** is a signed URL. Anyone who has it can do what it allows (read, write, list, delete) on the items it names, until it expires. There are three kinds:
  - an **account SAS** and a **service SAS** are signed with the **account key**. They stop working when you disable Shared Key. To cancel one early, you must rotate (replace) the key, or use a stored access policy (service SAS only);
  - a **user delegation SAS** is signed with a key that a Microsoft Entra identity gets from the storage service. It lasts at most seven days. It is linked to an identity that you can audit. It keeps working when Shared Key is off.
- **Microsoft Entra ID with Azure RBAC** gives a **data role** to an identity, usually a managed identity. Examples are **Storage Blob Data Reader** and **Storage Blob Data Contributor**, on an account or one container. The caller gets an OAuth token (a signed, short-lived pass) and sends it with every request. The app stores no secret.

HorizonCloud's rule is:

- **apps and services with identities use RBAC;**
- **people outside the system get a short-lived user delegation SAS, and only when they must.**

The Horizon Learn video player is the classic "must" case. A learner's browser has no Azure identity. So the Learn API creates a user delegation SAS for one video, read-only, for one hour.

The account has no public address. So that URL points at **Azure Front Door** (Azure's global entry point), not at the account. Front Door reaches the account over a Private Link origin (a private back-end connection) and passes the SAS on. The storage service checks it as normal.

> **Watch out!** Management roles such as **Contributor** and **Owner** do not give **data** access through Entra ID by themselves. But a Contributor can call `listKeys` and get the account key, and the key gives access to everything. That is one more reason to disable Shared Key. Then "can manage the account" no longer means "can read every blob".

> **Boundary check:** Blob Storage is not a file system or a database. It has no locks, no editing in the middle of a file and no search inside the contents. Lifecycle rules look only at age and access, not at business meaning. So a rule cannot know that a course will soon be sold again. For example, nobody watches the exam course in summer, and in autumn everybody does. And every tier below Hot has a minimum stay that you pay for, even if you leave early.

**Edge cases and exceptions:**

- **Last-access time can be a day old.** It is updated at most about once a day. So a rule on "days since last access" cannot react within hours. Set your limits in days and weeks.
- **Very small blobs on cold tiers.** Each blob has its own transaction and metadata costs. Millions of small thumbnails can cost more on a cool tier than on Hot. That is why thumbnails stay Hot.
- **Different clocks and SAS.** A SAS that starts "now" can fail on a client whose clock is a minute behind. Leave out the start time, or set it a few minutes in the past.
- **Overwrites with versioning on.** Each overwrite keeps the old version. A container that is overwritten often will store many times more bytes without you noticing. The `version` delete action in the lifecycle rule below limits that.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Account kind and tier** | `StorageV2`, Standard, LRS | `StorageV2`, Standard, ZRS (GZRS for data that must survive losing a region). Premium block blob only for a path where you have measured that you need low delay with small files. |
| **Default access tier** | Hot | Hot. Lifecycle rules do all later moves. Do not set the account default to Cool to "save money". Small, short-lived blobs would then pay early-deletion fees. |
| **Networking** | Private Endpoint, or a firewall that allows selected networks for a short test setup | `publicNetworkAccess: Disabled`. Private Endpoint for `blob` (and `dfs` with hierarchical namespace). Private DNS zones linked from the hub (the central network). |
| **Identity** | Managed identity plus RBAC | Managed identity plus **Storage Blob Data Reader/Contributor** on the container only. `allowSharedKeyAccess: false`. User delegation SAS only. |
| **Encryption** | Microsoft-managed keys | CMK (your own keys) in Key Vault for regulated data. Infrastructure encryption on for regulated data, set at creation. |
| **TLS** | 1.2 | At least 1.2. HTTPS only. |
| **Data protection** | Soft delete 7 days | Soft delete for blobs and containers (14–30 days), versioning, change feed, and point-in-time restore if the workload allows it. |
| **Retention** | None | A lifecycle policy for each name prefix. Version-level immutability with time-based retention for regulated records. A written legal hold process. |
| **HA and DR** | None | ZRS or GZRS. Object replication for a ready second copy if the RTO needs it. A tested failover runbook that checks Last Sync Time. |
| **Threat protection** | Off | Defender for Storage with malware scanning on upload containers. |
| **Monitoring** | Metrics only | Send resource logs (`StorageRead`, `StorageWrite`, `StorageDelete`) to Log Analytics. Alerts on availability, delay and sudden rises in `AuthorizationFailure`. |
| **Cost traps** | — | Wrong tier for how the data is used. Early deletion from rules that are too strict. Reading and rehydrating Archive data. Versioning and soft delete storing many copies when files are overwritten often. Transaction costs on millions of small blobs. Data transfer charges for geo-replication. |

#### Reference architecture

This is Horizon Learn's video path after the fix.

1. Instructors upload through the Learn web app. It writes to the `raw` container with its managed identity, and uploads large files in blocks.
2. Event Grid tells the transcoder that a new blob has arrived.
3. Lifecycle rules move raw uploads down the tiers.
4. Learners play videos through Azure Front Door. Its Private Link origin reaches the account privately. Each URL has a user delegation SAS.

The account is in **UK South**. It is next to the video conversion servers from [Chapter 1](#azs-compute), which read and write it all day. EU learners get videos from Front Door's edge cache (copies kept near users). Learn's learner records stay in West Europe ([Chapter 4](#azs-databases)).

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

A raw upload moves down by rule. It comes back up only when somebody asks, and that takes hours:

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

A learner's browser gets a user delegation SAS from the Learn API. Look for the secret in this picture: the app never holds one.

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

> **Watch out!** Edge caching and a SAS token for each user work against each other.
>
> - Front Door may cache a video and ignore the query string. Then the next person who asks for that path gets the cached copy **without** a valid SAS.
> - If it caches with the query string, each learner's unique SAS misses the cache.
>
> Turn caching off on routes protected by SAS. Or check access at the edge with a token method. The networking chapter, [Chapter 2](#azs-networking), compares the options.

#### Worked example: the Learn bill, before and after lifecycle rules

The two columns on the right are the day before the rules, and three months later, when things are stable. The amounts are illustrative. There are no prices on purpose: check the pricing page for your region.

| Data | Volume | Before | After |
|---|---|---|---|
| Raw uploads | 40 TB | All Hot | About 0.1 TB Hot (the last day), 9 TB Cool (days 2 to 90), 31 TB Archive |
| Videos of active courses | 7 TB | Hot | Hot |
| Videos not viewed for 60 days | 18 TB | Hot | Cool, then Cold after 150 days with no views |
| Thumbnails | 0.5 TB | Hot | Hot, always |
| Course exports for companies | 1 TB | Hot, never deleted | About 0.3 TB: deleted on day 30 |

Before the rules, 66.5 TB was in the most expensive tier. After, only about 8 TB is. The war story below shows the bill falling by more than half within six weeks.

The price of this saving is waiting time. Any request that needs the 31 TB in Archive now waits hours for rehydration, and pays for it.

#### Configure it

The CLI commands below create the standard account, a container, a lifecycle policy and a role assignment. The Bicep after them is the version you put in the pipeline.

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

The Bicep keeps the same settings and adds the lifecycle rules. The API versions were known when this was written. It shows the shape only, so check the current API version before you deploy.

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

Look at the gap in the `raw-uploads` rule. A blob enters Cool on day 1 and leaves for Archive on day 90. It spends 89 days in Cool, well past the 30-day minimum.

So there is no early-deletion fee. It then stays in Archive for almost three years before it is deleted, far more than the 180-day minimum.

In the `idle-renditions` rule, a blob moves to Cool after 60 days with no access, and to Cold after 150 days. It spends 90 days in Cool, which passes the 30-day minimum.

The `tierToCold` action and the `enableAutoTierToHotFromCool` flag are shown for shape only. Check the current API version for their exact names and the tiers each supports.

For the invoice archive, use version-level immutability with a time-based policy. Create the account and container with versioning. Test the policy **unlocked**. Then lock it in a separate, reviewed step:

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

The exact options for version-level WORM differ between CLI versions. This shows the shape only, so check the current docs before you write a script for the lock.

There is one more trap in that state diagram. Say you rehydrate a blob by changing its tier back to Cool. The blob keeps its first creation date.

The next lifecycle run sees a blob in Cool that is older than 90 days. It sends it straight back to Archive, often before the conversion job has read it. To avoid this, choose one:

- rehydrate by **copying** to a new blob with a different name prefix;
- add a `daysAfterLastTierChangeGreaterThan` condition to the Archive action, so a recent tier change keeps the blob where it is (shape only — check the current API version).

#### Field notes

**War story.** In month 4 the lifecycle rules go live. Within six weeks, the Learn storage bill falls by more than half.

In month 6, a Horizon Learn company customer asks for 300 courses to be converted again at a new video quality. The raw uploads for all 300 are in Archive. On a Friday afternoon, the team starts to rehydrate them all and promises the customer Monday.

Standard-priority rehydration of thousands of large files takes most of the weekend. The rehydration and read charges for this one request are easy to see on the next bill.

Nothing broke. The design worked as written. The lesson is now in the runbook: **Archive is a locked vault, not a shelf.** Some business processes might need archived data quickly. Each one gets a stated waiting time. Ashok must also approve the cost before anyone promises a date.

> **Interview tip:** someone asks, "How would you cut a storage bill?" A strong answer starts with **how the data is used**, not with tiers. Measure what is read and when (last-access tracking, `StorageRead` logs). Then write lifecycle rules that respect the minimum stays.

**Interview check.** *A blob moved to Cool is deleted after 12 days. What do you pay?* In one line: you pay Cool storage for the 12 days you used. You also pay an early-deletion charge for the other 18 days of the 30-day minimum.

> **Mini-challenge:** A teammate suggests a simpler rule for a new container: `tierToCool` 30 days after creation, `tierToCold` at 45, and `tierToArchive` at 120. Find the early-deletion problems and fix the days.
>
> <details><summary>Answer</summary>
>
> There are two problems.
>
> - Each blob spends only 15 days in Cool (days 30 to 45). The minimum is 30 days, so every blob pays 15 days of early deletion.
> - It then spends 75 days in Cold (days 45 to 120). The minimum is 90 days, so it pays another 15.
>
> Archive is fine. A fixed rule: Cool at 30, Cold no earlier than 60, Archive no earlier than 150. This is the same calculation as in the **Aha!** box above. Each day number is the one before it plus that tier's minimum stay.
>
> </details>

> 🔗 **Deep dive:** For WORM audit logs in regulated finance, see [WORM audit logs: the tape nobody can rewind](#fin-compliance/h-worm-audit-logs-the-tape-nobody-can-rewind). For immutable storage as infrastructure code, see [Immutable storage, as infrastructure](#fin-compliance/h-4-immutable-storage-as-infrastructure). For tiers and lifecycle as an interview answer, see [Q10 on blob access tiers and lifecycle management](#az-interview-tier1/h-q10-explain-blob-access-tiers-and-lifecycle-management). Data Lake Storage can be the base of a medallion lakehouse (data kept in raw, cleaned and final layers). For this, see [Ch 1 · ETL vs ELT and the medallion architecture](#de-elt-medallion).

### Data Lake Storage: blobs with real folders

Analytics tools such as Spark work with folders: they write thousands of files, then rename the folder to publish them. Plain Blob Storage only pretends to have folders, because `reports/2026/a.csv` is one long name. **Azure Data Lake Storage** is Blob Storage with one setting on, the **hierarchical namespace**, which makes folders real objects.

**An everyday example:** with labels, moving a year of papers means relabelling every page. With a real folder, you pick the folder up and move it once.

It changes these things:

1. Renaming or deleting a folder is one atomic step (all or nothing), not one step per file.
2. You can set **ACLs** (access lists) on a folder or a file, as well as RBAC roles.
3. Analytics engines connect through the `dfs.core.windows.net` address, usually with the ABFS driver (the Hadoop connector for Azure storage).
4. Access tiers and lifecycle rules still work, as they do for blobs.

This table shows how to choose.

| Need | Choose |
|---|---|
| Images, videos, backups, downloads | Blob Storage without the setting |
| A data lake for Fabric, Databricks or Spark | Hierarchical namespace on |
| Access rules per folder for different teams | Hierarchical namespace on, with ACLs |
| A feature your app needs that isn't supported with it | Plain Blob Storage, or a second account |

**Worked example:** Horizon Insights lands order files under `raw/orders/`. A nightly job writes clean files to a temporary folder, then renames it to `clean/orders/2026-12-25`. Readers see all of the day or none of it. The analyst group gets read access on `clean/` only.

To read one file through ACLs, a person needs execute (`x`) on every folder above it and read (`r`) on the file. Give ACLs to Entra groups, not to single people, so you don't have to rewrite every file when someone leaves.

**When to use it, and when not.** Turn it on for a new analytics account. Leave it off for ordinary application files. To upgrade an old account, test on a copy first: the upgrade is **one-way**, writes stop while it runs, and some blob features aren't supported.

**The mistake people make:** trying to lock a folder with an ACL for someone who already has `Storage Blob Data Reader` on the account. The role is checked first and already says yes, so the ACL is never read. Give a narrow role, or none, and then grant with ACLs.

### Azure Files

#### What it is and the problem it solves

**In plain English:** Azure Files is a network drive that lives in Azure. Windows, Linux and Mac machines connect to it like a shared folder. File Sync can also keep a fast local copy on an office server.

Azure Files is a **managed file share** (a shared folder that Azure runs) in the cloud. Machines connect to it like a network drive:

- Windows maps it to a drive letter over **SMB**;
- Linux connects over SMB or **NFS**;
- macOS connects over SMB.

Programs see normal folders and files, with locking, partial writes and renames. They do not know that the share is in a storage account.

**The everyday analogy:** the office file room. Blob Storage is a warehouse where you send a delivery person with a ticket. Azure Files is the file room down the corridor. Anyone with a key card walks in, opens a drawer and edits a folder where it is. Others see the change.

The room down the corridor is always close, though. An Azure share may be far away over a VPN (a private tunnel). Then programs that open thousands of small files feel slow, unless File Sync serves them from a server in the office.

It solves two problems that Blob cannot:

1. **Moving old applications to the cloud without changing them.** These apps expect a file system. Examples are old apps that write to `\\server\share\exports`, content management systems, shared settings files and users' personal folders.
2. **Replacing file servers in your own building.** With **Azure File Sync**, a Windows Server in the office keeps a fast local copy of a cloud share. Users keep their mapped drive. The cloud holds the full copy.

Key facts about the service:

- **Protocols.** SMB (use 3.x and disable older versions) and NFS 4.1. A share is **either** SMB **or** NFS, never both. NFS shares need the **premium** (SSD) file storage account kind, and you reach them over a private network only.
- **Disk types.** SSD (premium) shares for work that needs low delay. HDD (standard) shares for general file storage. Standard shares have had their own access tiers (transaction optimised, hot and cool). Microsoft has also added a **provisioned** billing model, where you set capacity, IOPS and throughput separately. The billing options have changed more than once. Check the current docs for the model your region and account kind offer.
- **Identity for SMB.** Shares can check who a user is in three ways. You can use **Active Directory Domain Services** (your own Windows domain) or **Microsoft Entra Domain Services**. You can also use **Microsoft Entra Kerberos** for users who exist in both places. Permissions on the share are Azure RBAC roles such as **Storage File Data SMB Share Contributor**. Permissions on files and folders are Windows ACLs (permission lists), as on any file server.
- **Data protection.** Share snapshots (copies at a point in time), soft delete for shares, and Azure Backup for file shares.
- **Redundancy.** LRS, ZRS, GRS and GZRS, where the share type allows them. **Azure Files does not support RA-GRS or RA-GZRS.** So you cannot read from the second region before a failover.

**Azure File Sync** uses a separate resource, the **Storage Sync Service**. Inside it:

- a **sync group** connects one Azure file share (the **cloud endpoint**) to one or more folders on registered Windows Servers (the **server endpoints**);
- **cloud tiering** keeps often-used files on the local server disk. It replaces rarely used files with small pointers. When a user opens one of these, the server gets it from Azure. The user sees the full folder list, but the server disk holds only what is used.

So an office server with a 2 TB disk can serve a 20 TB share. A new branch office sees all the folders on day 1, without copying 20 TB over its network link.

#### When to use it and when not

Use Azure Files when:

- an application needs **file system behaviour** (open, lock, seek, rename) and you cannot rewrite it to use HTTP;
- several VMs or containers need the **same files** at the same time. Examples are shared settings and a CMS (content management system) media folder. Another is AKS persistent volumes (disks for containers) with `ReadWriteMany` access;
- you are **closing a file server** and users must keep their mapped drives (Azure File Sync);
- you need **home directories** (personal folders) or **FSLogix profile containers** (stored user profiles) for Azure Virtual Desktop.

Do not use it when:

- your own code saves and reads whole files by name. Use **Blob Storage**. It is cheaper per GB, and has lifecycle tiers down to Archive.
- you need **block-level** storage (a raw disk) for a database or a VM file system. Use a **managed disk** or **Elastic SAN**.
- you need very fast file access for HPC (large scientific computing) with thousands of clients. Look at **Azure Managed Lustre** or **Azure NetApp Files**.
- you need a company-grade **NAS** (file storage server) with very low delay NFS for SAP or Oracle. You also need copies of volumes to another region, and mature snapshots at large scale. **Azure NetApp Files** is built for that.

**Compare the similar services.**

- **Azure Files or Azure NetApp Files.** Files is part of a storage account. It is cheap to start and good for general shares and AVD (Azure Virtual Desktop) profiles. NetApp Files is a separate, very fast file storage service with its own capacity pools. It costs more and starts bigger. It is the usual answer for company workloads that cannot accept delay.
- **Azure Files or Blob with NFS 3.0.** The Blob NFS endpoint lets Linux tools use a container like a connected folder. This helps data analysis pipelines. But it is not a general file system (no file locking in the same way).

Check the current docs for the protocol details before you rely on either.

> **Watch out!** SMB uses **TCP port 445**. Many internet providers and company firewalls block outgoing traffic on 445. "It works in Azure but not from the office" is nearly always this. The fixes are:
>
> - a VPN or ExpressRoute (a private line to Azure) with a Private Endpoint;
> - Azure File Sync, which talks HTTPS to Azure and serves SMB locally;
> - SMB over QUIC on a Windows Server with File Sync.

> **Boundary check:** Azure Files is a shared drive, not a tool for writing together. Two people editing one file over SMB get locks, not live editing. File Sync copies changes; it is not a backup, because a deletion is copied too. If the same file changes in two places, sync keeps both by renaming one. Someone then has to clean up.

**Edge cases and exceptions:**

- **File names the cloud does not accept.** An old Windows server may have allowed some characters and very long paths that will not sync. Before the switch, run the File Sync compatibility check (`Invoke-AzStorageSyncCompatibilityCheck`) on the old share.
- **Strict encryption blocks old clients.** The Bicep below allows only AES-256-GCM channel encryption. This blocks clients that support only AES-128, such as older Windows 10 builds. List your clients first.
- **Two ways in, one share.** Some users edit through the File Sync server, and some VMs connect to the cloud share directly. Both can change the same file between sync runs. Where you can, give each path its own folders.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Tier and SKU** | Standard (HDD) share, LRS | SSD (premium) for NFS and apps that need low delay; HDD for general shares. ZRS for production. GZRS if the share must survive losing a region and you accept that you can use the copy only after failover. |
| **Protocol** | SMB 3.x | SMB 3.1.1 with encryption in transit. In the share's SMB settings, disable SMB 1 and older 3.x versions. NFS 4.1 only on premium accounts, inside the VNet. |
| **Networking** | Private Endpoint | Private Endpoint for `file`. `publicNetworkAccess: Disabled`. Office access over VPN or ExpressRoute, or through Azure File Sync servers. |
| **Identity** | Entra Kerberos or AD DS | AD DS or Entra Kerberos for SMB. RBAC roles on the share. Copy the NTFS ACLs (file permissions) from the old server. Shared Key off where every client supports identity sign-in. |
| **Encryption** | Microsoft-managed keys | CMK (your own keys) for regulated data. |
| **Data protection** | Share soft delete | Share soft delete. An Azure Backup policy with daily snapshots, and copies in a backup vault where required. |
| **File Sync** | One server | Cloud tiering with a rule for free disk space. At least two servers, or a restore plan, for each site. Agent auto-update on. Monitor sync health. |
| **Scaling** | — | Turn on large file shares for standard shares. Set IOPS and throughput from the load you measured. |
| **Cost traps** | — | Paying for premium shares that are not used. Transaction costs on standard shares that get many small requests. Snapshots that keep growing. Data transfer charges when File Sync gets files back. Leaving the old file server's backup running after the switch. |

#### Reference architecture

This is HorizonCloud's content team share.

- Office users keep their `H:` drive on a File Sync server in Manchester.
- The office connects to the hub through its own site-to-site VPN ([Chapter 2](#azs-networking)). So sync traffic stays on the private path, and the storage account's public access stays off.
- The full share is in Azure, protected by Azure Backup.
- The video conversion VMs connect to the same share privately. They use it to get scripts and slides for building courses.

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

The old server holds about 6 TB (illustrative), and its disks are failing. The office VPN gives sync about 200 Mbps. This is the plan that Ritu and the content team agreed. "Cut-over" means the switch from the old server to the new one.

"And my `H:` drive?" a course editor asks.

"It's there on Monday at seven," Ritu says. "Only the machine behind it is new. Your old files open slowly the first time."

| Step | When | Data over the VPN | What users notice |
|---|---|---|---|
| 1. Register the **old** server and add it as the first server endpoint | Thursday evening | The full 6 TB upload starts. At 200 Mbps it takes about 67 hours, nearly three days | Nothing: they keep working on the old server |
| 2. Upload finishes; the cloud share now holds everything | Sunday afternoon | None | Nothing |
| 3. Add the **new** server as a second endpoint, with cloud tiering on and a 2 TB local disk | Sunday evening | The folder and file list downloads in hours. File contents arrive when first opened | Nothing yet |
| 4. Point `H:` to the new server with group policy (a central Windows setting) | Monday 07:00 | Only the files people actually open are fetched | Old files open slowly the first time; then normal speed |
| 5. Remove the old server endpoint and switch the server off for good | Two weeks later | None | Nothing |

The risky part is step 1. For three days, the failing disks hold the only complete copy. So take a new backup of the old server before the upload starts.

Do this calculation every time:

- 6 TB × 8 bits ÷ 200 Mbps is 240,000 seconds.
- If the office link were 50 Mbps, the same plan would take eleven days.
- Then you would need another way to load the first copy into the share.

#### Configure it

Create a premium file storage account and an SMB share with identity-based access. Then create a Storage Sync Service. This shows the shape only. Check the current API version and CLI extension (`storagesync`) before you run it.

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

You register the server endpoint from the server itself, after you install the File Sync agent. Use the portal, or `New-AzStorageSyncServerEndpoint` in PowerShell. The cloud tiering free-space percentage is a parameter.

#### Field notes

**War story.** The content team's switch goes well until the first Monday. A designer copies a 40 GB folder of raw video onto `H:`. Cloud tiering is on, so the server uploads it and later moves it to the cloud only.

The next week, a backup tool on the same server reads every file to back it up. This **recalls** (downloads again) every tiered file from Azure. It fills the local disk and causes a sharp rise in data transfer and transaction charges.

The fix is simple. Back up the **cloud share** with Azure Backup. Remove file-level backup from File Sync servers. Before a server joins a sync group, check every tool that reads all files (full antivirus scans, search indexers, old backup agents). Each one must understand tiered files.

**Interview check.** *Users say the Azure file share works from an Azure VM but not from the office. What is your first guess?* In one line: outgoing TCP 445 is blocked between the office and Azure. Use a private path (VPN or ExpressRoute with a Private Endpoint) or Azure File Sync.

> **Mini-challenge:** A designer sees two files next to each other on `H:`. One is `Module3-Script.docx`. The other is a copy with a server name added to its name. Nobody copied anything. What happened, and how do you stop it happening again?
>
> <details><summary>Answer</summary>
>
> It is a sync conflict. The same file was changed in two places before sync caught up. One change was on the Manchester server. The other was directly on the cloud share, most likely by a course-building VM that connects to the share privately.
>
> File Sync never silently throws away a change. So it kept both, and renamed the losing copy with the server's name. Someone has to compare and join them by hand.
>
> To stop it happening again, give the VMs their own folder (for example a `packaging/` output folder). People should edit only through the server.
>
> </details>

> 🔗 **Deep dive:** You may need private access to file shares from your own building. This includes DNS forwarding for `privatelink.file.core.windows.net`. See [Ch 4 · Private endpoints and the DNS trap](#az-private-endpoints-dns). Also see the hub-spoke chapter [Ch 3 · Hub-and-spoke, Virtual WAN and hybrid](#az-hub-spoke).

### Azure Queue Storage

#### What it is and the problem it solves

**In plain English:** Queue Storage is a cheap list of small to-do notes. Workers take them one at a time. If a worker stops in the middle of a job, the note comes back for someone else to do.

Queue Storage is the simplest message queue in Azure. A queue lives in a storage account. It holds **messages** of up to 64 KB of text each (check the current docs for limits).

- Producers (senders) add messages.
- Consumers (workers) get them, process them and delete them.
- If a consumer crashes before it deletes a message, the message shows again after a **visibility timeout** (a set waiting time). Then another consumer takes it.

**The everyday analogy:** the in-tray on an office desk. Anyone can drop a note in. Whoever is free takes the top note and turns it face down while working on it. When done, they throw it away. If they go home before finishing, the note turns face up again and someone else takes it. Nobody promises the notes come out in the order they went in. Nobody checks if the same note was put in twice.

But in an office, you can see that a colleague is halfway through a note. A queue cannot. If a job takes longer than its visibility timeout, the note turns face up again. A second worker starts the same job, and nobody is told.

Its strengths are low cost, simplicity and scale. A queue can hold millions of messages; only the account's capacity limits it. You pay like storage, plus per transaction. It needs no namespace, no tier choice and no capacity planning.

Its limits come from that simplicity:

- **At-least-once delivery.** A message can be processed more than once. So your code must be **idempotent** (safe to run twice). For example, making the same thumbnail twice does no harm. Giving loyalty points twice does.
- **No promise about order.**
- **No dead-letter queue** (a place for failed messages). You read the `DequeueCount` property (how many times it was taken) and move poison messages yourself. The Azure Functions queue trigger does this for you. After a set number of attempts (5 by default), it moves the message to a queue named `<queue>-poison`.
- **No sessions, transactions, duplicate detection, scheduled delivery or publish-subscribe topics.**
- **Polling.** Consumers ask for messages again and again, waiting longer when the queue is empty. Azure does not send messages to them.
- Messages expire after a time to live (TTL), seven days by default. For each message you can set a longer TTL, or no expiry. Check the current docs for the limits.

#### When to use it and when not

Use Queue Storage when:

- you need a **work queue** for background jobs. Here, order does not matter and doing a job twice does no harm. Examples are making thumbnails, resizing images, sending a welcome email, and indexing a document again;
- you want the cheapest possible buffer between the web servers and the workers;
- the job already sits next to blobs in the same account, and **Event Grid** can put blob events straight into the queue.

Do not use it when:

- **order** matters, or you need each message to be **processed exactly once in practice**, using duplicate detection and sessions;
- you need **publish-subscribe**: one message, many separate receivers;
- you need **transactions** across several messages, **scheduled** delivery or a built-in **dead-letter queue**;
- messages are bigger than the limit (put the data in Blob and send only a pointer to it; this is the claim-check pattern);
- you are handling **money**, orders or anything a regulator would ask about.

For those, use the similar service **Azure Service Bus**. Interviewers ask about this comparison more than any other in this area:

| Need | Queue Storage | Service Bus |
|---|---|---|
| Message size | Small (64 KB) | 256 KB on Standard; Premium 1 MB by default and up to 100 MB per entity over AMQP |
| Ordering | None | FIFO (first in, first out) with sessions |
| Duplicate detection | No | Yes |
| Dead-letter queue | No (build it yourself) | Built in |
| Transactions | No | Yes, within a namespace |
| Pub-sub | No | Topics and subscriptions with filters |
| Scheduled delivery | No (only a visibility delay) | Yes |
| Protocol | HTTPS REST | AMQP 1.0 (SBMP retired on 2026-09-30) and HTTPS |
| Network isolation | Storage account Private Endpoint | Private Endpoints need the Premium tier |
| Cost model | Storage plus transactions | Per operation (Standard) or per messaging unit (Premium) |

An easy way to remember: **Queue Storage is a to-do list; Service Bus is a registered post service.**

- The to-do list is cheap. It is good enough when losing the order or doing a job twice does no harm.
- Registered post costs more. It tracks every item, records who received it, returns items it cannot deliver, and delivers in order when asked.

HorizonCloud uses both, on purpose.

- The transcoder's "make thumbnails for this video" jobs use Queue Storage. They are safe to repeat, need no order, and sit next to the blobs.
- Horizon Shop's "order placed" and "payment captured" events use Service Bus Premium. They need ordering per order, duplicate detection and a dead-letter queue that someone really watches.

> **Boundary check:** Queue Storage moves small tasks between your own parts. It promises at-least-once delivery. It promises nothing about order, duplicates or who has seen a message. Anything you would have to explain to an auditor belongs on Service Bus.

**Edge cases and exceptions:**

- **Jobs longer than the timeout.** For long jobs, make the visibility timeout longer while you work, with an update-message call. Do not set a very big timeout for every message.
- **Encoding mismatches.** The .NET v12 queue SDK sends plain text by default. The Functions queue trigger expects Base64 (a text encoding) by default. Then messages cannot be read and go to the poison queue. Set the client's message encoding to Base64, or change the host setting. Check your extension version.
- **Messages expire.** The default time to live is seven days. If a consumer is down, or the waiting list grows for longer than that, work is lost silently. For jobs that must not disappear, set no expiry, or check against the source data.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Tier** | Same account as the blobs it serves, LRS | A `StorageV2` account with ZRS. Use a separate account from high-value blobs if the access rules differ. |
| **Networking** | Private Endpoint | Private Endpoint for `queue`. Public network access off. |
| **Identity** | Managed identity | **Storage Queue Data Message Sender** for senders and **Storage Queue Data Message Processor** for workers, on the queue only. Shared Key off. |
| **Reliability** | — | Code that is safe to repeat, using a job ID. A visibility timeout longer than the slowest job. Clear handling of poison messages, with an alert on the poison queue's length. |
| **Scaling** | One consumer | Add consumers when the queue grows (Functions, KEDA on AKS, or Container Apps scale rules). |
| **Monitoring** | — | Alert on queue length and message age. Log `StorageWrite` and `StorageDelete` for the queue. |
| **Cost traps** | — | Loops that ask for messages with no waiting make millions of empty `GetMessages` transactions. Very short visibility timeouts make jobs run again and again. |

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

Two raw uploads arrive one minute apart. The times and settings are illustrative.

| Time | Healthy video `v-1001` | Corrupt video `v-1002` |
|---|---|---|
| 10:00 | Event Grid adds a message; the Function takes it (`DequeueCount` 1) | Event Grid adds a message; the Function takes it |
| 10:01 | The Function's host restarts in the middle of the job; nothing is deleted | The video decoder throws an error |
| 10:05 | The 5-minute visibility timeout ends; the message shows again (`DequeueCount` 2) | Retries 2 to 5 each fail, after their own waiting time |
| 10:06 | Success. Thumbnails are written as `thumbnails/v-1001/320.jpg` and `.../1280.jpg`, replacing any half-written files | After attempt 5 the trigger moves it to `thumbnail-jobs-poison` |
| 10:10 | Message deleted | The poison queue length alert fires. An engineer finds the broken upload and asks the instructor to upload it again |

Two design choices make this safe:

- The thumbnail's name comes from the video ID. So doing the job twice writes the same blobs: the code is **safe to repeat because of the name**.
- The poison queue has an alert. So a message that can never succeed reaches a person instead of disappearing.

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

A Functions consumer can use an identity instead of a connection string. Then the app setting holds the queue service address under a named connection prefix (for example `QueueConn__queueServiceUri`). The function's managed identity holds the data role. Check the current Functions extension docs for the exact setting names.

#### Field notes

**War story.** In month 1, before you joined, Amit used Queue Storage for "payment captured" messages from the Shop. It mostly worked.

Then a new release of a consumer cut the visibility timeout to 30 seconds, while a payment provider was slow. Messages showed again while the first consumer was still working. A second consumer took them. 14 customers got two confirmation emails and loyalty points twice.

The queue did exactly what the docs say. Payment events moved to Service Bus with duplicate detection and sessions. Every handler got an idempotency key (an ID used to spot repeats). Amit wrote the incident review himself. It is now the team's best explanation of at-least-once delivery.

**Interview check.** *When is Queue Storage a better choice than Service Bus?* In one line: for cheap, high-volume background work that is safe to repeat. The work needs no order. It also needs no dead-letter queue, pub-sub, sessions or transactions.

> **Mini-challenge:** A video conversion job takes up to 40 minutes. The queue's visibility timeout is 10 minutes, and three VMs take jobs from it. What happens to a 40-minute job, and how do you fix it?
>
> <details><summary>Answer</summary>
>
> Every 10 minutes the message shows again, and another VM starts the same conversion. A 40-minute job can end up running on all three VMs at once. This wastes computing power, and the VMs write the same files at the same time.
>
> Fix it in two places:
>
> 1. The worker extends the visibility timeout while the job runs. Then the message stays hidden as long as someone is really working on it.
> 2. Make the output safe to repeat, with file names based on the job ID. Then a second run overwrites the files and causes no conflict.
>
> If you need lock renewal and dead-lettering built in, consider Service Bus.
>
> </details>

> 🔗 **Deep dive:** for the full comparison of message services, see [Q18 on choosing a Service Bus queue, a Storage Queue, Event Hubs or Event Grid](#messaging-interview-foundational/h-q18-when-do-you-choose-a-service-bus-queue-a-storage-queue-event-hubs-or-event-grid). For the storage queue as an "in-tray", see [Storage Queues: the in-tray](#services-messaging/h-storage-queues-the-in-tray). For Service Bus in detail, see [Ch 4 · Azure Service Bus](#messaging-service-bus). Service Bus settings for this track are in [Chapter 5](#azs-integration).

### Azure Table Storage

#### What it is and the problem it solves

**In plain English:** Table Storage is a very big, cheap lookup table. Give it the two keys and it finds the row at once. Ask it anything else and it must read everything.

Table Storage is a **key-value and wide-column store** (rows can have many different fields) inside a storage account. A table holds **entities** (rows). Each entity has two keys and up to a few hundred properties (fields):

- the **PartitionKey** groups entities that are stored and served together;
- the **RowKey** is the ID of an entity inside its partition;
- together they form the **only** index. A lookup by both keys is a fast "point read". Anything else is a scan (reading row by row).

Entities in one table do not need the same properties, so there is no fixed schema. Each entity is limited to about 1 MB. Property types are simple: text, numbers, true/false, dates, GUIDs (unique IDs) and binary data. Check the current docs for exact limits.

**The everyday analogy:** a card index in a library. Drawers are partitions. Inside each drawer, cards are sorted by RowKey. You find a card at once if you know the drawer and the name. To find "every card whose author was born in 1950", you must read every card.

But a librarian can build a second index by author on a quiet afternoon. Table Storage cannot. For a new kind of query, you must write a second copy of the data with different keys yourself.

Its good points are low cost and simplicity. You do not set up any throughput. You pay like storage, plus per transaction. It scales automatically by spreading partitions across servers. And every storage account you already have includes it.

#### When to use it and when not

Use Table Storage when:

- you always **look up by key** or **list a small partition**: settings for each customer, device registrations, simple audit indexes, user preferences;
- there is a lot of data and the budget is small;
- you do not need extra indexes, copies around the world, or a promise of low delay under heavy load.

Do not use it when:

- you need to **search by fields other than the keys**. Use Azure Cosmos DB or a relational database;
- you need **promised delay of a few milliseconds**, **data around the world**, **writes in several regions** or **SLAs on throughput**. Use **Azure Cosmos DB for Table**. It has the same API, so the same SDK works. It adds Cosmos DB's indexing, global copies and throughput model;
- you need table joins, rules (constraints) or transactions across many partitions. Use **Azure SQL Database** or **PostgreSQL**;
- you would put a "hot" (very busy) partition key, such as today's date, on every write. Then every write goes to one partition server.

**Compare the similar services.** Table Storage and **Cosmos DB for Table** is the important pair. They have the same data model and SDK (`Azure.Data.Tables`), but very different engines inside.

| Point | Table Storage | Cosmos DB for Table |
|---|---|---|
| Cost and setup | Cheap, nothing to set up | Costs more; serverless or provisioned throughput |
| Indexes | Only on the keys | Every property, automatically |
| Regions | No global copies | Copies to many regions |

Many teams start on Table Storage. They move to Cosmos DB for Table when they need more kinds of query or a delay SLA.

HorizonCloud's use fits well. Horizon Learn gives completion certificates. Each PDF has a public check code.

An employer types the code into a check page. They need a yes or no, plus the learner's name and course. That is a pure key lookup, a few hundred thousand rows a year.

It must never make a database bill grow. The table design is:

| Property | Value |
|---|---|
| PartitionKey | First two characters of the check code (spreads the load across partitions) |
| RowKey | The full check code |
| Other properties | Learner's display name, course ID, issue date, status (valid or revoked, meaning cancelled) |

> **Boundary check:** Table Storage is fast only for queries that give the PartitionKey, best with the RowKey too. It has no extra indexes, no transactions across partitions and no point-in-time restore. Batch transactions work only inside one partition, with at most 100 operations.

**Edge cases and exceptions:**

- **Pages can be short, or empty.** A query returns at most 1,000 entities per page. It can return fewer, even none, with a continuation token (a "there is more" marker). Always follow the token.
- **Characters not allowed in keys.** PartitionKey and RowKey cannot contain `/`, `\`, `#` or `?`. Choose code characters that avoid them, as the certificate codes with hyphens do.
- **Two writers, one entity.** Say a cancel and a name correction happen at the same time. The last write wins. Update with the entity's ETag (a version stamp). Then the second writer gets a conflict and tries again with new data.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Tier** | `StorageV2`, LRS | `StorageV2`, ZRS. Move to Cosmos DB for Table if you need SLAs on delay or reads around the world. |
| **Networking** | Private Endpoint | Private Endpoint for `table`. Public access off. A public check page goes through the app, never straight to the table. |
| **Identity** | Managed identity | **Storage Table Data Reader** for the check API. **Storage Table Data Contributor** for the service that issues certificates. Shared Key off once every client uses Entra ID. |
| **Design** | — | A PartitionKey that spreads data evenly and suits the main query. A unique RowKey. No "today's date" partition keys. Batch writes inside one partition only. |
| **Backup** | — | Tables have no point-in-time restore. Export to Blob on a schedule, or rebuild from the system of record (the main source of truth). |
| **Cost traps** | — | Queries that read whole tables because the filter does not use PartitionKey. Writing row by row where a batch would work. |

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

An employer types `K7Q2-9XPA-41MZ` into the check page:

1. The API uses the first two characters, `K7`, as the PartitionKey, and the full code as the RowKey.
2. It makes one point read. That is one transaction, usually a few milliseconds of storage time (illustrative).
3. The entity exists and its status is `valid`. So the page shows the learner's display name and course.

A month later, the certificate is cancelled after an exam appeal. The issuing service reads the entity, sets the status to `revoked` and writes it back with the ETag it read. The next check returns "revoked" at once.

Now compare the first design from the war story below, with the course ID as PartitionKey. The page knows only the code. So the query filters on RowKey alone and reads every partition. With 200,000 certificates and pages of up to 1,000 entities, that is at least 200 requests for one employer's click.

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

**War story.** A first version of the certificate table used the **course ID** as PartitionKey, because "that is how we report on it". But the check page only ever knew the code. So every lookup read the whole table, filtering on RowKey. It was fast enough with 2,000 certificates and very slow with 200,000.

Table Storage did nothing wrong. The key matched the report, not the most common query. The team now has a rule: **design Table Storage keys for the query you run most, and build reports from an export.**

**Interview check.** *What is the only index in Table Storage, and what does that mean for queries?* In one line: the PartitionKey and RowKey pair. Any filter that does not use them reads the whole table.

> **Mini-challenge:** Nisha wants a monthly report of certificates issued for each course. Can the certificates table answer it? If not, what should you do?
>
> <details><summary>Answer</summary>
>
> Not in a good way. Course ID is not part of either key. So the report would read the whole table every month, and get slower as the table grows. There are two good answers:
>
> - Build the report from the system of record. The issuing service already knows the course, so it can send an event to Horizon Insights.
> - If the report must come from Table Storage, the issuer also writes a small entity to a second table, keyed by course and month.
>
> Do not change the check table's keys to suit the report. That is exactly the mistake in the war story.
>
> </details>

> 🔗 **Deep dive:** See [Ch 7 · Cosmos DB partitioning and RU economics](#db-cosmos-partitioning). It shows how partition keys behave at large scale. This is true for Cosmos DB for Table and for the NoSQL API. For Cosmos DB as a service, see [Chapter 4](#azs-databases).

## Block storage for virtual machines

So far, apps have used all the storage over the network, by name. Virtual machines also need **disks**: block devices that the operating system formats with a file system and uses as local drives. Azure gives you two ways to get them: managed disks, connected to one VM at a time, and Elastic SAN, a shared pool of block storage.

### Azure Managed Disks

#### What it is and the problem it solves

**In plain English:** a managed disk is a virtual hard drive for a VM. You choose how big and how fast it is. Azure keeps the copies, encrypts it and connects it.

A **managed disk** is a virtual hard drive that Azure creates, places, copies and encrypts for you. You choose a type and a size (and, for some types, a performance level) and attach it to a VM.

The VM sees a disk. Azure handles the storage underneath. You never see a storage account, and you never worry about how many disks fit in one.

Every VM can have three kinds of disk:

- an **OS disk**, which holds the operating system and starts the VM;
- zero or more **data disks**, for application data, databases and logs;
- on many VM sizes, a **temporary disk** on the physical server. It is fast, but its data is **lost** when the VM is moved or deallocated (shut down and released). Never put anything there that you cannot lose.

**The everyday analogy:** choosing drives for a work computer. You use a cheap spinning disk for old files and a standard SSD for daily work. You use a premium SSD for the database. A few special machines get a very fast company-grade drive set. In Azure you can change your mind later. Also, the **VM itself** has a speed limit on how fast it can talk to its disks.

But a desktop drive is a box next to the processor. A managed disk is reached over Azure's storage network. So its delay depends on the disk type and that path. Only the temporary disk is really local. That is why it is fast, and why its data disappears.

The five disk types, from slowest and cheapest to fastest and most expensive:

| Type | Media and model | Can be an OS disk? | Typical use |
|---|---|---|---|
| **Standard HDD** | Spinning disk. Fixed sizes. | Yes | Backups, rarely used data, dev and test where delay does not matter |
| **Standard SSD** | SSD with medium, steady performance. Fixed sizes. | Yes | Web servers, lightly used apps, dev and test |
| **Premium SSD** | SSD. Fixed sizes, each with set IOPS and throughput (P-tiers). Many sizes allow bursting (short extra speed). You can raise the performance tier without making the disk bigger. | Yes | Production OS disks and most production data disks |
| **Premium SSD v2** | SSD. **Any size**, with **IOPS and throughput set separately** from size. | **No** | Production databases and data disks that need tuned speed, with delay of about under a millisecond |
| **Ultra Disk** | The top SSD. Size, IOPS and throughput are set separately and can change while running. | No (data disks only) | SAP HANA, top-level databases, transaction logs with the strictest delay needs |

This is the most important fact in that table, and a key fact for this track: **Premium SSD v2 cannot be an OS disk.** Also, you usually attach it to **zonal** VMs (VMs placed in one zone) in regions with availability zones.

This is the problem Amit had. Premium SSD v2 is the right disk for the transcoder's **temporary data disk**. Premium SSD is still the right OS disk.

"So the portal was right," Amit says.

"It was," Ritu says. "It could have told you why."

Why Premium SSD v2 matters: with Premium SSD, speed is tied to size. If you need more IOPS, you buy a bigger disk, even if you do not need the space. Premium SSD v2 separates the three settings (size, IOPS, throughput).

A 200 GiB database disk can have high IOPS without paying for 2 TiB. For most new production data disks it is the default choice. Microsoft's own advice for SQL Server on Azure VMs says the same.

Check the current docs for the basic IOPS and throughput that come with each size, and for the maximums.

Other things to know:

- **VM limits.** Each VM size has its own maximum for total disk IOPS and throughput, with separate maximums for cached and uncached traffic. If you connect a very fast disk to a small VM, you get the **VM's** limit, not the disk's. For example, a disk with 500 MB/s on a VM with a limit of 375 MB/s gives you 375. This is the most common reason for "my Premium disk is slow".
- **Host caching** (keeping copies on the physical server). Premium SSD and the Standard types support **ReadOnly** or **ReadWrite** caching, which uses the server's memory and local SSD. Use ReadOnly for data disks that are mostly read, and **None** for log disks. Premium SSD v2 and Ultra Disk do not support host caching (check the current docs).
- **Redundancy.** Managed disks are LRS by default. **ZRS** disks (for Premium SSD and Standard SSD) keep copies in several zones. So a disk survives a zone failure and can be connected to a VM in another zone. Check which types and regions support ZRS.
- **Encryption.** By default, disks are encrypted when stored, with keys that Azure manages. Use a **disk encryption set** for your own keys. Turn on **encryption at host** so temporary disks and disk caches are also encrypted. Microsoft has announced that Azure Disk Encryption (BitLocker and dm-crypt inside the VM) will be retired, and encryption at host replaces it. Check the current docs for the date before you plan new builds with it.
- **Snapshots** save only changes and are cheap. **Azure Backup** for VMs gives you backup rules, keeping periods and restore in another region. **Azure Site Recovery** copies VMs to another region for failover.
- **Shared disks** let one disk connect to more than one VM, for clustered applications such as Windows Server Failover Clustering.

#### When to use it and when not

Use managed disks when:

- you run **VMs** (or VM scale sets) and they need block storage that keeps data;
- a workload needs a **file system or a raw block device**. Examples are a database you run yourself, a search index or a licensed appliance (a ready-made product);
- AKS pods (containers) need a **`ReadWriteOnce`** persistent volume, meaning one node writes it (the Azure Disk CSI driver).

Do not use them when:

- several machines need the **same files**. A disk connects to one VM (shared disks are for clusters that manage their own writes). Use **Azure Files**.
- the data is whole files that your code reads by name. Use **Blob Storage**.
- you would run a database on a VM only because "we did it that way in our own datacentre". First look at **Azure SQL Database**, **SQL Managed Instance** or **PostgreSQL flexible server** in [Chapter 4](#azs-databases).
- you have dozens of VMs or clusters, each with much more disk than it needs, sized for its own busiest time. A shared pool with **Elastic SAN** may cost less.

A simple guide to choosing a disk type:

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

And the same decision in words:

1. **OS disk?** Premium SSD in production, Standard SSD for dev and test. Never Premium SSD v2 or Ultra, because they cannot start a VM.
2. **Database disk, or a data disk that needs low delay?** Premium SSD v2. Choose the size for the space, and set IOPS and throughput from the load you measured. Use Ultra Disk only when Premium SSD v2's maximums are not enough, or you need its very low delay.
3. **General data disk with a steady, medium load?** Premium SSD or Standard SSD.
4. **Backup target or rarely used data on a VM?** Standard HDD, or better, Blob Storage.

**Compare the similar choices.**

- **Managed disks or Elastic SAN.** A managed disk belongs to one VM and is sized for that VM. Elastic SAN is a shared pool that you split into volumes for many servers over iSCSI (a way to send disk traffic over a network).
- **Managed disks or the temporary disk and local NVMe** (very fast local disks) on some VM sizes. Local storage is faster and free with the VM. Its data disappears when the VM is deallocated or moved to another server. Use it for caches and temporary data you can create again, such as tempdb for SQL Server on a VM.

> **Boundary check:** a managed disk is block storage for one VM. It does not make your application highly available. A VM with ZRS disks still needs a second VM to survive losing a zone. A snapshot shows the disk as if the power was cut, unless you pause the application first. So use Azure Backup when a database needs copies that are consistent for the application.

**Edge cases and exceptions:**

- **Disks only grow.** You can make a managed disk bigger but never smaller. To make it smaller, copy the data to a new, smaller disk.
- **Bursting runs out.** Smaller Premium SSD sizes use credits for bursting. A speed test can look excellent for the first half hour and then fall to the basic speed you really bought. Size for the basic speed.
- **Turn on encryption at host first.** The `--encryption-at-host` option in the CLI below fails unless the feature is registered on the subscription. Register it once, in the subscription template.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **OS disk** | Standard SSD, LRS | Premium SSD. ZRS where the region and VM design support it. Ephemeral (temporary) OS disks for scale-set servers that keep no data. |
| **Data disks** | Standard SSD | Premium SSD v2 for databases and busy data (zonal VMs). Ultra Disk only for measured top-level needs. Premium SSD where v2 is not available in the region. |
| **VM size** | Smallest that fits | Compare the VM's uncached and cached IOPS and throughput limits with the total of the connected disks. |
| **Caching** | Default | ReadOnly on Premium SSD data disks that are mostly read. None on log disks. Does not apply to Premium SSD v2 and Ultra. |
| **Networking and isolation** | — | Export and import disks through **disk access** resources with Private Endpoints. Set `networkAccessPolicy` to block public SAS export. |
| **Identity and security** | Platform-managed keys | Encryption at host on. Your own keys through a disk encryption set for regulated data. RBAC for who can snapshot, export or connect disks. Azure Policy to block disks that are unencrypted or can be exported publicly. |
| **HA, backup and DR** | Snapshot before risky changes | VMs spread across zones. Azure Backup with an Enhanced (hourly) policy for the most critical (tier-1) VMs. Site Recovery for region disasters. Incremental snapshots for fast rollback. |
| **Cost traps** | Disks left over after a VM is deleted | Unconnected disks still cost money. Big Premium sizes chosen only for IOPS, not for space (use Premium SSD v2). High Ultra Disk IOPS left on after a migration. Old snapshots never deleted. |

#### Reference architecture

This is the video conversion servers after the fix.

- A zonal VM scale set (a group of matching VMs) runs across three zones.
- Each VM starts from a Premium SSD OS disk.
- It writes temporary output to a Premium SSD v2 data disk tuned for throughput.
- Finished videos go to Blob Storage. So the disks hold nothing the business cannot create again.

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

These are Amit's measurements from the slow busy period, all illustrative. Each job writes about 60 GB of temporary files. It peaks at about 400 MB/s and about 4,000 IOPS. It needs no more than 300 GB of space at once.

| Option | What you'd provision | The catch |
|---|---|---|
| Premium SSD | The smallest size with a fixed throughput of 400 MB/s, which has far more than 300 GB | You pay for terabytes to get the speed. Check the current size table |
| Premium SSD v2 | 512 GiB, 12,000 IOPS, 500 MB/s, each set separately | No problem with the disk. It can only be a data disk, so the OS disk stays Premium SSD |
| Ultra Disk | Similar settings, higher maximum | More than this workload needs |

Premium SSD v2 wins. Then comes the step people miss: compare the disk with the **VM**. Say the VM size's uncached throughput limit is 375 MB/s. Then the 500 MB/s disk runs at 375, and the slowness at busy times stays. Ritu checks the limit for the chosen size before buying either one.

Three weeks later the queue is busier. The team raises the disk to 750 MB/s with one `az disk update`. They do not disconnect the disk and there is no downtime. You can do this because speed is set separately from size.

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

The IOPS and MB/s values above are **examples**, not advice. Set them from your own measurements and from the current limits for the disk and VM size.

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

This shows the shape only. Check the current API version for `Microsoft.Compute/disks` and the names of the encryption properties.

#### Field notes

**War story.** In month 5 the Insights team moves a database they run themselves to a VM. It has a large Premium SSD v2 disk set to very high IOPS. Speed tests are disappointing. The disk shows that only a small part of its IOPS is used, and delay is high.

The cause is the VM. The size they chose has an uncached disk IOPS limit far below what the disk can do. So the VM slows the reads and writes before they reach the disk.

A VM size with a higher uncached limit fixes it. Then they lower the disk's IOPS setting to what the workload really uses.

The checklist now says: **always compare the disk's numbers with the VM's numbers before you buy either.**

**Interview check.** *Why can't you create a VM whose OS disk is Premium SSD v2?* In one line: Premium SSD v2 works only as a data disk. Use Premium SSD (or Standard SSD) for the OS disk and Premium SSD v2 for data.

> **Mini-challenge:** A new tool VM has a Premium SSD data disk. In a load test it is very fast for the first 20 minutes. Then speed drops sharply and stays low. Nothing else changed. What is the most likely cause, and what do you do?
>
> <details><summary>Answer</summary>
>
> The bursting credits ran out. Smaller Premium SSD sizes save credits while idle. They spend them to go faster than their basic speed. A long test uses all the credits, and the disk returns to the basic speed for its size.
>
> The fix is to size for long, steady load. Choose a larger Premium SSD with a higher basic speed, or Premium SSD v2 with the IOPS and throughput you need set directly.
>
> Also, run speed tests long enough to get past any burst. A ten-minute test measures the credits, not the disk.
>
> </details>

> 🔗 **Deep dive:** for managed disk types as an interview answer, see [Q11 on managed disks](#az-interview-tier1/h-q11-what-are-managed-disks-and-how-do-you-choose-between-disk-types). For VM backup rules, see [Bicep: an Enhanced (hourly) VM backup policy for Tier 1](#az-bcdr/h-bicep-an-enhanced-hourly-vm-backup-policy-for-tier-1). For how storage delay shapes database engines, see [Ch 1 · How databases store data on disk and in memory](#db-storage-internals). VM sizes and families are in [Chapter 1](#azs-compute).

### Azure Elastic SAN

#### What it is and the problem it solves

**In plain English:** Elastic SAN is a big shared pool of disk space and speed. Many machines use it over the network. It is like a company's storage system, rented from Azure.

Azure Elastic SAN is a **storage area network as a service**. You buy one pool of block storage space and performance. You split it into **volumes** and connect them to many servers over **iSCSI**.

It became generally available (GA) on 2024-02-13. You buy it in steps of **1 TiB**. It supports **Azure VMs**, **AKS** and **Azure VMware Solution**. It is now also the storage under **SQL Managed Instance next-gen General Purpose** (covered in Chapter 4).

It has three levels:

- the **Elastic SAN** resource holds the total space and performance you bought;
- **volume groups** hold the network rules (Private Endpoints or service endpoints) and encryption settings for a set of volumes;
- **volumes** are the block devices that servers connect to.

**The everyday analogy:** a shared company car pool instead of one car for each worker. A worker's own car (a managed disk) is parked most of the day, and is sized for that person's longest trip. A pool shares the cars. So the company buys for the busiest time of the **whole group**, not the sum of each person's busiest time.

But if everyone needs a car at 08:00 on the same Monday, no cars are left. A shared pool saves money only when the busy times really are different. So measure the combined peak, not the average.

That is the problem it solves. In a large system, each VM's disk is sized for that VM's worst day, so most space and speed is unused. A SAN shares it. It also feels familiar to teams from their own datacentres (iSCSI volumes, a SAN administrator's view of space) when they move to the cloud.

#### When to use it and when not

Use Elastic SAN when:

- you run **many** VMs or clusters whose busy times are different, and a shared pool is cheaper than buying speed for each disk;
- you are **moving a SAN-based system** to Azure and want to keep the same way of working;
- you want **block storage for AKS**, shared by many persistent volumes through the iSCSI CSI driver;
- you need more datastore space for **Azure VMware Solution** without adding servers.

Do not use it when:

- you have only a few VMs. Managed disks are simpler, and sharing saves little.
- you need a boot disk (the disk a machine starts from). Elastic SAN volumes are data volumes only.
- you need to share files. Use **Azure Files** or **Azure NetApp Files**.
- your team does not know iSCSI and does not want to learn its settings (multipath and initiator settings).

**Compare the similar services.**

- **Elastic SAN or managed disks:** a shared pool, or one disk per VM.
- **Elastic SAN or Azure NetApp Files:** raw blocks over iSCSI, or files over NFS and SMB.
- For SQL MI, you do not choose Elastic SAN yourself. Next-gen General Purpose uses it inside.

**HorizonCloud's decision.** Not yet. In month 3, HorizonCloud has one video conversion scale set and a few tool VMs. Managed disks are simpler. Ritu writes a **rule for when to look again** in the standard. Do a cost comparison with Ashok when:

- more than about 50 VMs or several AKS clusters run workloads that keep data; or
- the Insights team moves a SAN-based data analysis appliance to Azure.

> **Boundary check:** Elastic SAN shares space and speed between servers. It does not share a file system. Two servers writing to one volume need software made for clusters, as with a real SAN. It cannot start a VM. A server gets full speed only with the multipath setup described in the docs.

**Edge cases and exceptions:**

- **A server outside the volume group's network rules cannot connect.** It looks like an iSCSI login failure, not a permission error. Check the volume group's Private Endpoint or service endpoint first.
- **Your own noisy neighbour.** A batch job that uses the whole pool slows every volume in it. There are limits for each volume, but the pool's total is shared. Check the current docs for the limits, and put heavy batch work in its own volume group or SAN.
- **Speed comes with space.** Base capacity units give both. So to buy more speed you may have to buy space you do not need. Work out both before you compare it with managed disks.

#### Production configuration checklist

| Area | Production guidance |
|---|---|
| **Sizing** | Base capacity units add space and performance. Capacity-only units add space only (check the current docs for the ratio). Size from the combined peak of the servers, not the sum of their peaks. |
| **Redundancy** | LRS or ZRS for the SAN. ZRS for workloads that must survive a zone failure. |
| **Networking** | Private Endpoints on each volume group. No public access. iSCSI traffic on its own subnet. |
| **Security** | Platform keys or your own keys for each volume group. RBAC for who can create volumes and change network rules. |
| **Host configuration** | Multipath I/O and several iSCSI sessions for each volume, as the docs describe, to get full speed. |
| **Backup** | Volume snapshots. Export them to managed disk snapshots to keep them longer. Check the current docs for snapshot support in your case. |
| **Cost traps** | Buying too many base units for speed you never share. Forgetting that volumes still cost money after servers are deleted. |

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

Now imagine year three. Sixty VMs each have a Premium SSD v2 data disk sized for their own worst day, about 3,000 IOPS each. Ashok collects a month of measurements. The numbers are illustrative:

| Measure | Value |
|---|---|
| IOPS bought across 60 disks | 180,000 |
| Highest **combined** IOPS seen in any 5-minute period | 70,000 |
| Why they differ | Night data jobs peak at 02:00; the APIs peak at 12:00; the two never happen together |
| SAN size: combined peak plus 20% spare | 84,000 IOPS |

A shared pool would need less than half the speed. Is that cheaper? It depends on how much base space the SAN needs to give 84,000 IOPS, and on current prices.

So Ashok prices both options from the pricing pages before anyone decides. The rule in the standard worked. It turned "should we use a SAN?" into a measurement.

#### Configure it

This shows the shape only. Check the current CLI extension (`elastic-san`) and API version.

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

**War story.** In a trial, a test VM connects to an Elastic SAN volume with one iSCSI session. The speed is far lower than expected. The team almost gives up the idea.

The SAN was fine. The server was not set up as the docs describe, with multipath I/O and several sessions for each volume. With the documented settings, the numbers match the bought speed.

The lesson: **block storage over a network is only as fast as the settings on the server that connects.** Put these settings in the VM image, not on a wiki page.

**Interview check.** *When would you choose Elastic SAN over managed disks?* In one line: when many servers are busy at different times. You buy one SAN for the combined peak. That costs less than a disk per VM sized for its own peak. Or choose it when you move a SAN-based system to Azure.

> **Mini-challenge:** In month 3, Amit suggests moving the temporary disks of the video conversion servers to Elastic SAN, "because sharing is cheaper". Is he right?
>
> <details><summary>Answer</summary>
>
> Not for this workload. The servers take work from a queue. So when the queue is busy, every VM is busy at the same time. Their peaks happen together, and that is the one case where sharing saves nothing.
>
> Also, there are only a few VMs, and the team does not know iSCSI. A Premium SSD v2 disk for each VM is simpler and right for now. For temporary data you can create again, the VM's local temporary or NVMe disk may be better than both. It is fast and comes with the VM. Ritu's rule for looking again stays as written.
>
> </details>

> 🔗 **Deep dive:** for how next-gen General Purpose uses Elastic SAN under SQL Managed Instance, see [Chapter 4](#azs-databases). For storage that keeps data on AKS, and when to keep data outside the cluster, see the Kubernetes track, starting with [AKS vs ACA](#k8s-aks-vs-aca).

## Decision matrix for this chapter

"Our invoices," Ashok says. "Which row?"

"The third," Shweta says. "Once the policy is locked, nobody can change them. Not you, not me, not an Owner."

"And if somebody types 70 years instead of 7?"

"Then we pay for 70 years. That's why we test it unlocked first."

Keep this one table open while you design:

| You need… | Choose | Runner-up | Why |
|---|---|---|---|
| Files your code saves and reads by name | Blob Storage, Hot plus lifecycle rules | Premium block blob | Cheapest per GB, tiers down to Archive, holds billions of files |
| Data kept for years and rarely read | Blob Storage, Cold or Archive by lifecycle | — | Follow the 90-day and 180-day minimums. Archive is offline for hours |
| Records nobody may change or delete | Blob immutable storage, version-level, time-based retention | Legal hold | WORM that even an Owner cannot override once locked |
| A data lake for Spark and Fabric (data analysis tools) | Blob with hierarchical namespace (Data Lake Storage) | — | Real folders, renames in one step, POSIX ACLs |
| A mapped drive for people or old apps | Azure Files over SMB | Azure NetApp Files | File locks and SMB behaviour. NetApp for top-level file server needs |
| Close a branch file server | Azure Files plus Azure File Sync | — | Local copy, cloud copy, cloud tiering |
| Shared Linux (POSIX) files | Azure Files NFS on premium | Azure NetApp Files | NFS 4.1 on SSD, private network only |
| Cheap background jobs that are safe to repeat | Queue Storage | Service Bus Standard | Simple and cheap. No order or dead-letter queue needed |
| Orders, payments, messages that need order or no duplicates | Service Bus | — | Sessions, duplicate detection, DLQ (dead-letter queue), transactions |
| A key-value lookup on a very small budget | Table Storage | Cosmos DB for Table | Indexes on keys only, nothing to set up |
| VM OS disk | Premium SSD | Standard SSD for dev | Premium SSD v2 and Ultra cannot be OS disks |
| VM database data disk | Premium SSD v2 | Ultra Disk | IOPS and throughput set separately from size |
| Block storage shared by many servers | Elastic SAN | Managed disks | Buy for the combined peak. iSCSI to VMs, AKS and AVS (Azure VMware Solution) |

The first question in any design review is short: what is the data, and who reads it? Start there and follow the arrows:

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

Amit goes through the new list with a pencil. "My first account fails at two, three and four."

"And it worked every day," you say. "That's why nobody looked at it."

Every storage resource at HorizonCloud must now pass this list before it goes to production:

1. **Account baseline:** `StorageV2`, unless there is a good reason for a premium kind. ZRS by default, and GZRS for data that must survive losing a region. TLS 1.2. HTTPS only.
2. **No anonymous access:** `allowBlobPublicAccess: false`, enforced by Azure Policy.
3. **No keys:** `allowSharedKeyAccess: false`. Managed identities with data RBAC roles on the container, share, queue or table. Only short-lived user delegation SAS.
4. **No public network:** `publicNetworkAccess: Disabled`. A Private Endpoint for each sub-resource in use. Private DNS zones linked centrally.
5. **Encryption:** your own keys and infrastructure encryption for regulated data. Encryption at host and disk encryption sets for VM disks.
6. **Data protection:** soft delete, versioning and change feed for blobs. Share soft delete and Azure Backup for files. Snapshots and Azure Backup for disks.
7. **Retention:** a lifecycle policy for every container that grows, with days that follow the 30, 90 and 180-day minimums. Version-level immutability for regulated records, locked only through a reviewed pipeline.
8. **Queues:** code that is safe to repeat, poison message handling and alerts. Anything about money goes on Service Bus.
9. **Disks:** Premium SSD for OS disks. Premium SSD v2 for data disks where available. VM limits checked against disk speed. Unconnected disks reported every week.
10. **Monitoring and threat protection:** resource logs to Log Analytics. Defender for Storage with malware scanning on upload containers. Alerts on availability, delay, permission failures and space.
11. **Cost:** a monthly review with FinOps of data per tier, early-deletion charges, transaction counts and unused disks.

## Check your understanding

1. A blob is moved to Cold on day 60 and deleted on day 100. Is there an early-deletion charge?

<details><summary>Answer</summary>

Yes. Cold has a 90-day minimum. The blob spent 40 days there, so you pay for the other 50 days.

</details>

2. Why is the Learn video account GRS and not ZRS, the production default?

<details><summary>Answer</summary>

Its raw uploads move to Archive. The Archive tier does not support ZRS, GZRS or RA-GZRS.

</details>

3. An old CMS on four VMs needs one shared folder with file locking. Blob, Azure Files or a managed disk?

<details><summary>Answer</summary>

Azure Files. Blob has no file locking. A managed disk connects to one VM (shared disks are for clusters that manage their own writes).

</details>

4. The file share works from an Azure VM but not from the office. What is your first guess?

<details><summary>Answer</summary>

Outgoing TCP 445 is blocked. Use a private path over VPN or ExpressRoute, or Azure File Sync.

</details>

5. Thumbnail jobs and "payment captured" messages: which goes on Queue Storage, and which on Service Bus?

<details><summary>Answer</summary>

Thumbnails go on Queue Storage: cheap, no order needed and safe to repeat. Payments go on Service Bus: duplicate detection, sessions and a dead-letter queue.

</details>

6. A 300 GB database disk needs 500 MB/s. Why is Premium SSD v2 usually the answer, and what else must you check?

<details><summary>Answer</summary>

It sets throughput and IOPS separately from size, so you do not buy terabytes to get speed. Also check the VM size's uncached throughput limit, or the disk cannot deliver the speed.

</details>

## Key takeaways

- A **storage account** is one front door for four services. Redundancy, network rules, encryption and how callers sign in are set for the whole account. So split accounts by purpose and by how sensitive the data is.
- **ZRS** is the production default. Use **GZRS** when you must survive losing a region. Azure Files cannot use RA-GRS or RA-GZRS. Archive cannot use ZRS, GZRS or RA-GZRS.
- Blob tiers trade cheaper storage for more expensive use: **Hot**, **Cool** (30-day minimum), **Cold** (90-day minimum) and **Archive** (180-day minimum, offline, needs rehydration). Use **lifecycle rules** that follow those minimums, based on measured use.
- **Immutable storage** gives you WORM retention that even an Owner cannot undo after a policy is locked. Test unlocked. Lock through a pipeline.
- Prefer **Microsoft Entra ID with RBAC data roles** and managed identities. Turn **Shared Key** off. When someone outside needs a link, create a short-lived **user delegation SAS**.
- **Azure Files** is for connecting as a drive, not for apps that can use HTTP. **Azure File Sync** replaces branch file servers. A blocked port 445 is the usual connection problem.
- **Queue Storage** is a cheap to-do list. **Service Bus** is registered post. Anything about money, order or duplicates goes to Service Bus.
- **Table Storage** indexes only PartitionKey and RowKey. Design the keys for your most common query. Move to Cosmos DB for Table when you need more.
- **Premium SSD v2 cannot be an OS disk.** It is the default for production data disks, because IOPS and throughput are set separately from size. Always check the **VM's** disk limits as well as the disk's.
- **Elastic SAN** shares block storage between many servers, in steps of 1 TiB. It is now the storage under SQL Managed Instance next-gen General Purpose. Use it when sharing saves money, not by default.

## Next steps

- [Chapter 4: Relational, NoSQL and caching databases](#azs-databases)
- [Which Azure service should I pick?](#azs-chooser)
- [Interview bank, Tier 2](#azs-interview-tier2)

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
- Data Lake Storage introduction: https://learn.microsoft.com/azure/storage/blobs/data-lake-storage-introduction
- Data Lake Storage access control model: https://learn.microsoft.com/azure/storage/blobs/data-lake-storage-access-control-model
- Upgrading Blob Storage to Data Lake Storage: https://learn.microsoft.com/azure/storage/blobs/upgrade-to-data-lake-storage-gen2
