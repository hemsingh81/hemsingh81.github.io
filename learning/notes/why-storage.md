---
title: Ch 9 · Storage, blobs, files and disks
track: Why This Service?
date: 2026-12-25
summary: Where to put photos, invoices and shared folders, and why. Blob Storage against a database, Azure Files, disks and the server's own disk, how many copies to keep, tiers, SAS against identity, large uploads and the twins on AWS.
---

Every system has files, and every interviewer asks where they go. "In Blob Storage" is only the start of the answer. After this page, you can also say why not the database, why not a shared folder, and how many copies you'd keep.

## Learning objectives

After reading this page, you'll be able to:

- Choose between Blob Storage, Azure Files, a disk and a database for a given file
- Explain LRS, ZRS, GRS, GZRS and RA-GZRS with the failure that each one survives
- Pick a tier, and calculate why a wrong tier costs more
- Decide between managed identity, SAS and an account key
- Design an upload where large files never pass through your API
- Protect files from people, and not only from broken hardware

## In short

**The choice:** put files that your code reads and writes over HTTPS in **Blob Storage**, and keep only the facts about each file in the database.

**Not when:** a program needs a real shared folder with a drive letter (take Azure Files), or a database engine needs its own fast disk (take a managed disk). Also not when you must search inside rows and join them.

Three more decisions matter as much as the service. First, how many copies you keep and how far apart. Second, who can get in, and for how long. Third, what happens when a person deletes the wrong file. Copies don't help with that one, because Azure deletes all of them at the same time.

## The story

Tuesday, eleven in the morning. Suresh looks at a graph that goes in only one direction. "The orders database grows by 36 gigabytes a day," says Suresh. "Our orders are tiny. What's in there?"

Rohan knows, and isn't happy about it. "The invoice PDFs. I put them in a `varbinary` column. It was one line of code."

"How many?"

"180,000 a day. About 200 kilobytes each."

Kavita does the sum on the whiteboard. After one year, that is 13 terabytes of invoices next to a small table of orders. "And last night's backup?" asks Kavita.

"Still running," says Suresh.

"OK, I'll move them," says Rohan. "Into a folder on the web server."

"Which web server? On Sunday evening we have twelve."

Rohan thinks about it. "Then a shared folder. Azure Files. Every server sees the same drive. No code changes, and the PDFs are out of the database."

Kavita nods slowly. "That works. It really does." Then Kavita gives Rohan the pen. "Now I'm your interviewer. You have a shared folder that works. So why not that one?"

(Story numbers.)

## What it is

**Azure Storage** is a family of services for data that isn't a table. You create a **storage account** (a named home with one web address and one group of settings). Inside it, you can use four services:

- **Blob Storage** keeps files as objects. Your code reads and writes them over HTTPS.
- **Azure Files** is a shared folder. Servers connect to it with SMB or NFS, the two common protocols for network drives.
- **Queue Storage** is a simple list of small messages, up to 64 KiB each. See [Service Bus and queues](#why-messaging).
- **Table Storage** is a cheap key-value store. See [Cosmos DB](#why-cosmos) for the comparison.

**Managed disks** belong to the same family, but they don't live in your storage account. A disk is attached to a virtual machine (VM), like the disk in your laptop.

Think of the coat check at a theatre. You give a coat and get a number. Later you show the number and get the whole coat back. That is a blob: a name in, a whole file out. The comparison stops fitting in two places. Thousands of people can fetch the same blob at the same time. And nobody at the coat check can search for "all coats with a red button".

This picture shows how the pieces belong together at Mango Basket.

```mermaid
flowchart TB
  A["Storage account<br/>one address, one set of rules"] --> B["Blob Storage"]
  A --> F["Azure Files"]
  A --> Q["Queue and Table Storage"]
  B --> C1["Container photos"]
  B --> C2["Container invoices"]
  C1 --> P["Blob 4711/front.jpg"]
  C2 --> I["Blob 2026/12/25/order-88.pdf"]
  VM["Virtual machine"] --> D["Managed disk<br/>not in the account"]
```

There are three kinds of blob, and interviewers like to ask for them:

- **Block blob**: made of blocks, for almost all files. Up to about 190.7 TiB.
- **Append blob**: you can only add at the end, for example a log. Up to about 195 GiB.
- **Page blob**: random reads and writes, the old base for VM disks. Today you take managed disks.

## Words you need

These are the words that the rest of the page uses.

| Word | Simple meaning |
|---|---|
| Storage account | The named home. Copies, network rules and keys are set here |
| Container | A group of blobs, like a top folder. Not a Docker container |
| Blob | One file with a name, inside a container |
| Redundancy | How many copies Azure keeps, and where |
| Availability zone | One or more datacentres in a region with their own power and network |
| Tier | Price level of a blob: hot, cool, cold or archive |
| Rehydrate | Bring an archived blob back online. It takes hours |
| SAS | Shared access signature: a link with limited rights and an end time |
| WORM / immutable | Write once, read many. Nobody can change or delete it for a set time |
| RPO | How much new data you may lose, measured in time |
| RTO | How long you may be down |
| Hierarchical namespace | Real folders in Blob Storage, for data lakes |
| Last Sync Time | Everything written before this time is safe in the second region |

## The parts and settings

You make most of these choices when you create the account. The redundancy, the tier and the access rules matter most.

| Setting | What it does | What I'd choose for Mango Basket and why |
|---|---|---|
| Number of accounts | Each account has its own copies, network rules and keys | Three: photos, invoices, uploads. Their rules differ |
| Performance | Standard, or Premium on SSD | Standard. Photos are read through a CDN, so milliseconds at the origin don't matter |
| Redundancy | How many copies, and where | ZRS for photos, GZRS for invoices |
| Default tier | Where new blobs land | Hot |
| Lifecycle rules | Move or delete blobs by age | Invoices: Cool after 30 days, Cold after 120. A small job deletes them after seven years, because a lifecycle rule can't delete in an immutable container |
| Anonymous access | Lets anybody read a container | Off, for the whole account |
| Shared key access | Allows the account key and links signed with it | Off. Managed identity instead |
| Network | Public, selected networks or private endpoint | Private endpoint for invoices. Photos go out through Front Door |
| Soft delete | Keeps deleted blobs for 1 to 365 days | On, 30 days, for blobs and for containers |
| Versioning | Keeps the old content at each write | On for invoices. Off for photos, because each photo gets a new name |
| Immutability | Nobody can delete before a date | On for invoices, locked after a test |
| Hierarchical namespace | Real folders | Off here. On for Rahul's data lake |

Two of these are hard to change later. An account can't move to another region, and you can't switch the hierarchical namespace off again. [Storage accounts and managed disks](#azs-storage) has the full setup.

### How do files get in?

For people: the portal or Storage Explorer. For scripts: Azure CLI or **AzCopy**, a command-line tool that copies many files in parallel. For code: the SDK or the REST API. A function can also write blobs with an output binding.

### The tiers

A tier changes the price, not the durability. These are the facts that decide, as of December 2026.

| Tier | You pay for storing | You pay for reading | Minimum stay | First byte after |
|---|---|---|---|---|
| Hot | Most | Least | None | Milliseconds |
| Cool | Less | More, also per GB read | 30 days | Milliseconds |
| Cold | Even less | Even more | 90 days | Milliseconds |
| Archive | Least | Most | 180 days | Hours |

- If you delete or move a blob too early, you still pay for the rest of the minimum stay.
- **Archive is offline.** For a blob under 10 GB, standard priority can take up to 15 hours, and high priority may take under one hour. High priority brings back at most 10 GiB an hour for each account.
- A lifecycle rule can't bring a blob back from Archive.
- The newer **smart tier** moves blobs between hot, cool and cold for you, by last access. You pay a small monitoring charge per object.

> **Mini-challenge:** a team keeps 100 TB in Archive. "In an emergency we take high priority and have everything back tomorrow," they say. Is that true?

<details><summary>Answer</summary>

No. High priority brings back at most 10 GiB an hour per account. 100 TB is about 93,000 GiB, so it needs more than 9,300 hours. That is over a year. Archive is for data where you need one file now and then. If you may need all of it quickly, use Cold: it's online, with the first byte in milliseconds.

</details>

## The screens you should know

In the portal, look at the redundancy page, the data protection page, the lifecycle rules and the networking page before your interview.

<!-- shots:start -->

**Storage account.** Basics tab of the Create a storage account form.

<img src="shots/storage-create.webp" width="734" height="615" loading="lazy" alt="Storage account: Basics tab of the Create a storage account form.">

- **Performance**: Premium gives low latency, Standard suits most cases.
- **Redundancy**: how many copies and where, LRS is one datacenter.
- **Networking**: tab to block public access.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/storage/solution-integration/validated-partners/data-management/media/komprise-quick-start-guide-v2/screenshot-create-storage-account.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Storage account.** Redundancy page with the replication choices.

<img src="shots/storage-redundancy.webp" width="800" height="391" loading="lazy" alt="Storage account: Redundancy page with the replication choices.">

- **Locally-redundant storage (LRS)**: three copies in one datacenter.
- **Geo-redundant storage (GRS)**: also copies to a second region.
- **Read-access geo-redundant storage (RA-GRS)**: second region can be read.
- **Zone-redundant storage (ZRS)**: copies across zones in one region.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/storage/common/media/redundancy-migration/change-replication-option.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Storage account.** Lifecycle rule that moves old blobs to archive.

<img src="shots/storage-lifecycle-rule.webp" width="1263" height="1254" loading="lazy" alt="Storage account: Lifecycle rule that moves old blobs to archive.">

- **More than (days ago)**: age at which the rule acts.
- **Move to archive storage**: cheapest to keep, slow and costly to read.
- **Last accessed**: choose by use instead of by change date.
- **Skip blobs that have been rehydrated in the last**: avoids moving back at once.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/storage/blobs/media/archive-blob/lifecycle-policy-base-blobs-tab-portal.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Storage account.** Generate SAS panel for a container.

<img src="shots/storage-sas.webp" width="423" height="625" loading="lazy" alt="Storage account: Generate SAS panel for a container.">

- **Signing method**: user delegation key is safer than account key.
- **Permissions**: give only what the caller needs.
- **Expiry**: a short life limits damage if it leaks.
- **Allowed protocols**: HTTPS only stops plain traffic.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/storage/blobs/media/blob-containers-portal/generate-container-sas-lrg.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**Storage account.** Network access rules of a storage account.

<img src="shots/storage-network-rules.webp" width="984" height="848" loading="lazy" alt="Storage account: Network access rules of a storage account.">

- **Add a virtual network**: only chosen subnets can reach the account.
- **IPv4 Addresses**: lets only chosen public addresses in.
- **Allow trusted Microsoft services to access this resource**: lets Azure services pass the firewall.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/storage/files/media/storage-files-networking-endpoints/restrict-public-endpoint.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**Amazon S3.** This form makes a container that stores files as objects.

<img src="shots/aws-s3-bucket-create.svg" width="760" height="956" loading="lazy" alt="Amazon S3: This form makes a container that stores files as objects.">

- **Block Public Access settings for this bucket**: stops accidental public files.
- **Bucket Versioning**: old copies help after wrong delete or overwrite.
- **Encryption type**: SSE-KMS lets you control the key.
- **Object Lock**: files cannot be deleted for a set time.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/create-bucket-overview.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

**Amazon S3.** This form moves old files to cheaper storage and deletes them later.

<img src="shots/aws-s3-lifecycle.svg" width="760" height="854" loading="lazy" alt="Amazon S3: This form moves old files to cheaper storage and deletes them later.">

- **Storage class transitions**: old data moves to cheaper storage.
- **Days after objects become noncurrent**: old versions do not pile up.
- **Delete incomplete multipart uploads**: removes half uploaded file parts.
- **Prefix**: the rule touches only one group of files.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/AmazonS3/latest/userguide/how-to-set-lifecycle-configuration-intro.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

<!-- shots:end -->

## Why this one, and not that one

Start with one question: **who reads the data, and how?** A browser or your code reads whole files: Blob. An old program opens a path: Files. An engine reads small pieces of a disk all day: disk. People ask questions about fields: database.

This table puts all five homes for a file side by side, as of December 2026. Limits change, so check them before you design close to one.

| | Blob Storage | Azure Files | Managed disk | Azure SQL column | The server's own disk |
|---|---|---|---|---|---|
| How you reach it | HTTPS, a URL | Network drive, SMB or NFS | A drive of one VM | SQL query | Local path |
| Largest item | About 190.7 TiB | 4 TiB per file | 65,536 GiB per disk | 2 GB per value | Size of the disk |
| Who can share it | Everybody with a right | Many servers | One VM. Shared disks only for cluster software | Everybody with a right | Only this server |
| Speed limit | 5,500 reads a second for one blob, no fixed limit for the account | SSD share: up to 102,400 IOPS | Premium SSD v2: up to 80,000 IOPS | Shares CPU, log and memory with your queries | Fast, but small |
| Copies in other zones | Yes, with ZRS | Yes, with ZRS | Yes for some types | Yes, if switched on | No |
| Read from a second region | Yes, with RA-GRS or RA-GZRS | No | No | Yes, with a geo-replica | No |
| Cheap tiers for old files | Yes, four | HDD share is cheaper | No | No | No |
| After a restart | Still there | Still there | Still there | Still there | May be gone |
| What you pay for | GB stored, requests, traffic out | GB, and with many plans the provisioned size | Provisioned size, also when empty | Database storage and bigger backups | Part of the server |

### Blob Storage or the database?

**The choice:** Blob Storage for all invoice PDFs and photos. The database keeps one row for each file: blob name, order number, size, type, a hash and a status.

**The facts that decide:**

- 36 GB a day of PDFs goes through the log and the backups of your most expensive system. For blobs, no query and no lock is involved.
- One value in a SQL Server column ends at 2 GB. A block blob goes to about 190.7 TiB.
- A blob can move to a cheaper tier by age. A column can't.
- A browser can fetch a blob directly. A column always needs your API.

**What you pay:** a second system, and one real risk. The row and the file are no longer in one transaction. So write the file first, then the row. If the second step fails, you have a file without a row, and a clean-up job removes it. The other order gives you a row that points to nothing, and customers see that.

**I'd change my mind when** the files are few and small, for example 5,000 signatures of 10 KB, and must change together with their row. Then one transaction is worth more than a cheap tier.

This is also how you **modernise an app that keeps images in SQL Server**:

1. Add a column for the blob name. New images go to Blob Storage from today.
2. A background job copies the old images in small batches and checks the hash.
3. Reading looks at the blob name first, and at the old column if there is none.
4. When every row has a name and the hashes match, empty the old column.

### Blob Storage or Azure Files?

Now you can answer Kavita. A shared folder would work for the invoices, and that is why the question is hard.

**The choice:** Blob Storage for the invoices. Azure Files for one old label program in the dark stores, because it can only open `\\server\labels`.

**The facts that decide:**

- A customer opens an invoice in a browser. A blob has a URL, and a SAS can open exactly one of them. With a share, your API must read every file and pass it on.
- Blob Storage has Cool, Cold and Archive, and it can lock a file for years. The invoices need both.
- With RA-GZRS, the app can read blobs from the second region. Azure Files doesn't support this.
- For Files: an SMB share gives you file locks, folder rights and a drive letter. Old software often needs all three.

**What you pay:** for Blob, a code change, because `File.Open` becomes an SDK call. For Files, a provisioned size in most plans, and mounts to look after on every server.

**I'd change my mind when** the program can't be changed, or when people work in the folder with Explorer every day. Then I take Azure Files and don't write a line of code.

### Blob Storage or a managed disk?

**The choice:** Blob for files, a disk for engines. Mango Basket's only VM with a big data disk is an old SQL Server for finance.

**The facts that decide:**

- A disk belongs to one VM. **Shared disks** exist, but the software on the VMs must coordinate the writes, as a cluster does. Two normal web servers on one shared disk destroy the file system.
- A disk changes 8 KB in the middle of a file very fast. A block blob is made for whole files and large blocks.
- You pay for the size of the disk that you ordered, also when it's half empty. In Blob Storage, you pay for what is there.

**I'd change my mind when** I install the engine myself, for example SQL Server on a VM or Elasticsearch. Then I start with Premium SSD v2 for the data disk, because size, IOPS and throughput are set one by one. It can't be the OS disk. For even more, there is Ultra Disk with up to 400,000 IOPS.

### Blob Storage or the server's own disk?

**The choice:** never the server's own disk for anything you can't lose. Twelve web servers have twelve different disks. The customer uploads to server 3 and asks server 7 for the file.

**The facts that decide:**

- On App Service, local storage is temporary. It isn't shared between instances, and changes don't survive a restart.
- The app's `%HOME%` folder does survive, because it's a network share behind the scenes. Its size depends on the plan, and it isn't made for millions of files.
- Containers lose their local files when they're replaced.

**What it's good for:** a short working copy. For example, you download a blob, change it, upload the result and delete the local file. This is the "files" part of a **stateless** app, an app where any server can take any request.

**I'd change my mind when** the data can be built again in seconds, for example a local cache of small pictures.

### Normal Blob Storage or a data lake?

**Azure Data Lake Storage Gen2** isn't another product. It is Blob Storage with the **hierarchical namespace** switched on. Without it, `2026/12/a.csv` is only a long name with slashes in it. With it, folders are real.

- **What you win:** renaming a folder with a million files is one step, and folders can have their own access lists. Spark and Databricks jobs need this, because they write to a temporary folder and rename it at the end.
- **What you pay:** some blob features work differently or not at all. For example, point-in-time restore isn't supported there.

**The choice:** Rahul's lake for the finance reports has it switched on. The photos and invoices don't.

**I'd change my mind when** analytics tools start to read the invoices every night. Then I'd copy them to the lake, and not change the first account.

### Standard or Premium blobs?

Premium block blob accounts use SSDs. Storing costs more there, but each request costs less. Microsoft's own rule of thumb is more than 35 to 40 transactions a second for each terabyte.

**The choice:** Standard, with a CDN in front. "Our app is important" is not a reason for Premium. A new **Turbo tier** on SSD inside normal accounts is still a preview.

**I'd change my mind when** I measure many small reads that a CDN can't answer, and the rule above fits. For example, 5 TB with 230 requests a second is 46 for each terabyte.

### Table Storage, Queue Storage or something bigger?

Take **Table Storage** for simple lookups by key, up to 1 MiB for each entity and about 2,000 entities a second in one partition. Take [Cosmos DB](#why-cosmos) when you need more indexes than the key or promised speed. Take **Queue Storage** for simple jobs. Take [Service Bus](#why-messaging) when order, topics or duplicate detection matter.

## How many copies, and where

First the three sizes of trouble. A **region** is an area such as Central India. It can have three or more **availability zones**, separate places with their own power, cooling and network. A zone is one or more **datacentres**.

All copies are inside Azure, and you only choose the plan. This table shows what each plan survives.

| Option | Where the copies are | Disk or rack breaks | Datacentre or zone fails | Region fails | Designed durability in a year |
|---|---|---|---|---|---|
| LRS | One datacentre | Yes | No | No | 11 nines |
| ZRS | Three or more zones | Yes | Yes, no action needed | No | 12 nines |
| GRS | LRS here, LRS far away | Yes | After a failover | After a failover | 16 nines |
| GZRS | ZRS here, LRS far away | Yes | Yes, no action needed | After a failover | 16 nines |
| RA-GRS, RA-GZRS | As above, and you can read the far copy at any time | Yes | As above | Reading works at once, writing after a failover | 16 nines |

What do 11 nines mean? If you keep 10 million photos, you'd expect to lose one of them every 10,000 years. So hardware isn't your real risk. A wrong script is.

**Durable is not the same as available.** For the hot tier, Azure promises 99.9% for reads in most plans. That still allows about 43 minutes a month where you can't read. With RA-GRS or RA-GZRS it's 99.99%, about 4 minutes, if your code tries the second address.

Use this small tree when somebody asks "which redundancy would you choose?"

```mermaid
flowchart TB
  A["Can you build the data again?"] -->|"Yes"| L["LRS"]
  A -->|"No"| B["Must it survive the loss of a region?"]
  B -->|"No"| Z["ZRS"]
  B -->|"Yes"| C["Must reading go on during the outage?"]
  C -->|"No"| G["GZRS"]
  C -->|"Yes"| R["RA-GZRS"]
```

Three facts that surprise people:

- The copy to the second region is **asynchronous** (it happens after your write). The last minutes can be lost. Look at the Last Sync Time before you decide on a failover. With **geo priority replication**, an SLA promises 15 minutes or less for block blobs, for 99% of the month.
- **Archive doesn't work with ZRS or GZRS.** For invoices, Mango Basket takes GZRS and stops at Cold.
- After an unplanned failover, the account is only LRS in the new region. Somebody must switch the geo copy on again.

> **Mini-challenge:** "Our storage is GZRS with 16 nines," says Rohan. "So we don't need a backup." What do you ask Rohan?

<details><summary>Answer</summary>

"What happens when our own job deletes the wrong folder?" All copies follow that delete. Redundancy protects from broken hardware and lost places. Against people you need soft delete, versions, immutability for records, and perhaps Azure Backup. High availability and recovery from a mistake are two different jobs.

</details>

## Who gets in: identity, SAS or key

There are four ways into a storage account. They differ in how much damage a leak does.

| Way | Who uses it | What a leak means | Use it for |
|---|---|---|---|
| Managed identity with an RBAC role | Your own apps and functions | There's no secret to leak | Every call from app to storage. The default |
| User delegation SAS | A browser or phone, for minutes | One file, few rights, short time. Valid for 7 days at most | One upload or download by a customer |
| SAS signed with the account key | Older systems | Can live for years. You stop it by changing the key, or its stored access policy if it has one | Avoid it |
| Account key | Nobody, if possible | Everything in the account, reading and deleting | Switch it off |

- A **managed identity** is an identity that Azure looks after for your app. You give it a role such as Storage Blob Data Contributor, on one container and not on the whole account. More in [identity, tokens and secrets](#why-identity).
- A **connection string** usually contains the account key. It works, but the key is then in your settings. If an old library needs it, keep it in Key Vault and change it regularly.
- A **SAS** can limit the blob, the rights, the start and end time, HTTPS only, and an IP range.
- Azure can't show you a list of all links that somebody has made. So keep them short.

For the network, the strong plan is a private endpoint, public access off, and apps that join the virtual network. Add a firewall for traffic that leaves. The encryption at rest is always on. You choose a **customer-managed key** in Key Vault only when a rule says that you must control the key.

The public photos are the exception. They go through Front Door, which reads the private account with Private Link (a Premium feature). Then nobody can go around the CDN.

## Large uploads without a slow API

A seller sends 20 product photos, 5 MB each. If they pass through your API, each server holds 100 MB of traffic for one person. Let the phone talk to Blob Storage directly.

The API makes only two decisions here: who may upload, and where to.

```mermaid
sequenceDiagram
  participant P as Seller's phone
  participant A as API
  participant B as Blob Storage
  participant E as Event Grid
  participant Q as Queue
  participant F as Function
  P->>A: May I upload a photo?
  A-->>P: SAS for one new blob, 15 minutes
  P->>B: Upload in blocks, in parallel
  B->>E: Blob created
  E->>Q: Event
  Q->>F: One message
  F->>B: Check, resize, save in photos
  F->>A: Status is ready
```

Here is the API's part in C#. No key appears in it, because the app's managed identity signs the link. For this, the identity also needs the role Storage Blob Delegator on the account. That role can sign links, but it can't read files.

```csharp
var service = new BlobServiceClient(new Uri(accountUrl), new DefaultAzureCredential());
var now = DateTimeOffset.UtcNow;
var key = await service.GetUserDelegationKeyAsync(now.AddMinutes(-5), now.AddMinutes(15));

// The server chooses the name. Never trust a name from the phone.
var blob = service.GetBlobContainerClient("incoming")
                  .GetBlobClient($"{sellerId}/{Guid.NewGuid()}");

var sas = new BlobSasBuilder
{
    BlobContainerName = blob.BlobContainerName,
    BlobName = blob.Name,
    Resource = "b",
    ExpiresOn = now.AddMinutes(15),
    Protocol = SasProtocol.Https
};
sas.SetPermissions(BlobSasPermissions.Create | BlobSasPermissions.Write);

return new BlobUriBuilder(blob.Uri)
{
    Sas = sas.ToSasQueryParameters(key.Value, service.AccountName)
}.ToUri();
```

Four details make this design safe:

1. **Upload to a separate container.** Nobody can read `incoming` from outside. A check for viruses and for the real file type comes first. Defender for Storage can scan blobs up to 50 GB. Copy the file on only if its ETag (a mark that changes with each write) is still the same as at the check.
2. **Put a queue between event and function.** 100,000 photos in a few minutes then wait in line, and the function works at its own speed.
3. **Events can come twice.** So the job must be **idempotent**: doing it twice gives the same result. Use the blob name and its ETag as the key in a status table. If this key is already "done", stop.
4. **The SAS can't limit the size.** Check the size after the upload, and delete what's too big.

### The sum behind "100,000 users at the same time"

Interviewers like this one: 10 million images, 100,000 users at once. Do the sum aloud.

- 10 million × 500 KB = **5 TB**. For Blob Storage, this is small.
- 100,000 uploads × 500 KB = **50 GB**. If they come within one minute, that's about 6.7 gigabits a second.
- Through the API, you'd pay for many servers that only pass bytes on. With a SAS, the API answers about 1,700 small requests a second.

One storage account is enough for this. Accounts have no fixed limit for requests or bandwidth any more. But one range of names takes about 3,500 writes a second, and scaling up takes a while. So begin the blob name with something that varies, such as an ID or a short hash, and not with today's date.

### Fast downloads

Work through this list from top to bottom, because the first points bring the most:

1. **A CDN** (copies near the customer). In Azure that is Front Door. The older Azure CDN from Microsoft (classic) retires on 30 September 2027.
2. **Cache headers with names that never repeat.** A changed photo gets a new name, so the old one can stay in the cache for a year.
3. **The right size.** Send a small picture to a small screen.
4. **Large blocks and parallel requests** for big files. AzCopy and the SDK do this for you. Blocks above 256 KiB get better throughput.
5. **The same region** for app and storage.
6. **Premium** last, when a measurement shows that the origin is the limit.

## The same job on AWS

The ideas are the same, and the names differ. This table maps them, as of December 2026.

| Azure | AWS twin | Same | Different |
|---|---|---|---|
| Blob Storage | S3 | Objects with a URL, tiers, versions, WORM | No storage account in between. Each bucket has its own settings |
| Managed disk | EBS | A disk for a VM, with snapshots | A normal EBS volume lives in one zone. Multi-AZ volumes are a separate choice |
| Azure Files with NFS | EFS | Shared folder for many servers | EFS speaks only NFS. For Windows shares there is Amazon FSx |
| SAS | Presigned URL | A link with an end time, at most 7 days | It has the rights of the person or role that signed it. If a role signed it, the link ends with the role's session, often earlier |
| Lifecycle rules | S3 Lifecycle | Move and delete by age | More storage classes |
| Archive | S3 Glacier classes | Cheap, offline | Glacier Instant Retrieval answers in milliseconds |
| Immutable storage | S3 Object Lock | Nobody can delete it early | Set per bucket and object version |

The surprise for Azure people: S3 Standard keeps data in **at least three zones** without any setting. In Azure you choose that, and it's called ZRS. For a second region, you set up S3 Replication yourself and choose the target region. Azure's GRS always uses the paired region.

**S3, EBS or EFS?** S3 for files that apps fetch by name. EBS for a database or an OS on one server. EFS when several Linux servers need the same folder at the same time.

**An app with S3 events:** S3 tells an SQS queue about each new object, and Lambda reads from the queue. AWS delivers these events at least once, usually in seconds, sometimes after a minute or more. So the job must be idempotent here too. Never write the result to the same prefix that starts the event. That gives you an endless loop.

## When it breaks

First look, first action, then the repair that lasts.

| Situation | First look | First action | Lasting repair |
|---|---|---|---|
| "403" after a release | Which identity calls? Does it have a **data** role? Owner alone can't read blobs with Entra ID | Give the data role on the container. It can take some minutes | Roles in the bicep file |
| "403" only from one app | Does the name resolve to a private address? | Check the private DNS zone | [Private endpoints and DNS](#az-private-endpoints-dns) |
| "503 Server Busy" in a sale | Requests per second, and do all names begin the same way? | Retry with growing waits | Names with a varying start, CDN for reads |
| A person deleted invoices | Soft-deleted blobs, activity log, who and when | Undelete the blobs | Soft delete for containers too, immutability, fewer write rights |
| A bug wrote wrong content over 10,000 files | Versions before the time of the release | Stop the job, bring the old versions back | Versioning on. Point-in-time restore for a whole container, but it doesn't work with version-level immutability |
| A SAS link is public | Which key signed it, when does it end? | Revoke the user delegation keys, or change the account key | Minutes, not months. Shared key off |
| The region is down | Azure status, Last Sync Time | Read from the second address, or decide on a failover | A tested plan, see below |
| The bill doubled | Cost by meter: storing, reading or traffic? | Look for a job that reads the Cool tier each night | Tiers by real access, old versions deleted by a rule |

**A region failover in steps.** At 14:00 the region is down, and the Last Sync Time says 13:52. In eight minutes, Mango Basket writes about 1,000 invoices on an average day.

1. Can we wait? If yes, wait. Nothing is lost then.
2. Can we make these 1,000 invoices again from the orders? If yes, note the time window.
3. The business owner agrees to the loss, in writing.
4. Start the failover. DNS changes, and the second region becomes the first.
5. Create the missing invoices again. Switch the geo copy on again.

## Questions they really ask

### Basics, asked fast

**What is a storage account, and can one app use several?**

<details><summary>Answer</summary>

It's the top resource with one name, one address and shared settings for its blobs, files, queues and tables. One app can use several, and it's often right: different copies, different networks, different rules for keeping data. Capacity isn't a reason any more, because one account scales very far. Each extra account is more to watch, so I need a reason.

*Also asked as: "What is an Azure Storage account?"*

</details>

**What are blob containers for?**

<details><summary>Answer</summary>

They group blobs inside the account, for example `photos` and `invoices`. They are also a good border for rights: I give an app its role on one container. Containers can't sit inside other containers. Folders in a normal account are only part of the blob name.

*Also asked as: "What is a blob container?"*

</details>

**Which different types of Blob Storage are there?**
<details><summary>Answer</summary>

Three: block blobs for normal files, append blobs for logs, and page blobs for random reads and writes. The right one is nearly always the block blob.

A block blob is uploaded in pieces, also in parallel, so it fits photos, PDFs, videos and backups. To an append blob, I can only add at the end. Page blobs were the old base for the disks of virtual machines. Today I take managed disks for that.

Some people mean the access tiers with this question: hot, cool, cold and archive. They change the price and the speed, not the type. And there are two kinds of accounts, Standard and Premium on SSD.

*Also asked as: "What types of blobs exist in Azure Blob Storage?"*

</details>

**Which access tiers does Azure Blob Storage have?**
<details><summary>Answer</summary>

Four: hot, cool, cold and archive. From hot to archive, storing gets cheaper, and reading gets more expensive.

Hot is for files that people open every day. Cool has a minimum stay of 30 days, and cold of 90. All three answer in milliseconds. Archive is offline, with a minimum stay of 180 days. It can take hours until I can read a file again.

The number that decides is how often a file is read, not how old it is. A file in cool that a job reads every night can cost more than in hot. If I move or delete a blob too early, I still pay for the rest of the minimum time. If I don't know how often files are read, the smart tier moves them between hot, cool and cold for me.

*Also asked as: "What are the tiers of Azure Blob Storage?"*

</details>

**What is Azure Blob lifecycle management?**
<details><summary>Answer</summary>

Rules that move blobs to a cheaper tier or delete them, by age or by last access. I write the rule once for the storage account, and Azure applies it again and again.

An example: invoices go to cool after 30 days and to cold after 120. A rule can also remove old versions, so that versioning doesn't fill the account. With a prefix or a tag, it touches only one group of files.

Two limits. A new rule can take up to 24 hours until it starts. And a rule can't bring a blob back from archive. So I test it on a small prefix before it may delete anything.

</details>

**Blob Storage or Azure Data Lake Storage Gen2: what's the difference?**
<details><summary>Answer</summary>

Data Lake Storage Gen2 is Blob Storage with real folders, called the hierarchical namespace. It's made for analytics, and normal Blob Storage is made for the files of an app.

Real folders bring two things. A job can rename a folder with a million files in one step. Spark does this all the time. And each folder can have its own access list, for example only for the finance team.

So photos and invoices go to normal Blob Storage, and data for Databricks or Fabric goes to the lake. What decides is the reader. The limit: some blob features, such as point-in-time restore, don't work there. And once it's on, I can't switch it off.

*Also asked as: "Azure Blob Storage vs ADLS Gen2?"*

</details>

**What is a hierarchical namespace?**
<details><summary>Answer</summary>

It gives a storage account real folders. Without it, a blob name such as `2026/12/a.csv` is only one long name with slashes in it.

With real folders, renaming or deleting a whole folder is one step. It happens fully or not at all. Without them, each file must be copied and deleted one by one. Folders can also have their own access lists.

This setting turns Blob Storage into Azure Data Lake Storage Gen2. I switch it on for analytics with Spark, and leave it off for photos and documents. The limit: there's no way back. I can upgrade an old account, but I can't switch the folders off again.

*Also asked as: "What is hierarchical namespace in Azure Storage?"*

</details>

**Soft delete or versioning?**

<details><summary>Answer</summary>

Soft delete brings back what was deleted, for 1 to 365 days. Versioning keeps the earlier content each time a blob changes. For important data I switch on both, and a lifecycle rule removes old versions. Without that rule, a file that changes every minute creates 1,440 versions a day, and I pay for them.

</details>

**What is a managed identity, and why would you use it with Azure Storage?**
<details><summary>Answer</summary>

It's an account in Microsoft Entra ID that Azure gives to my app. The app opens Blob Storage with it, and there's no key in the code or in the settings.

An account key opens the whole storage account, and anybody who copies it can use it. With the identity, I give one role on one container, for example Storage Blob Data Reader. Azure handles the secret behind it, so nobody has to change it.

Then I switch off the access with account keys. The limit: a managed identity works only for programs that run in Azure or are connected to it. For a browser upload, the server makes a short SAS, signed with a user delegation key.

*Also asked as: "What is Managed Identity and why would you use it with Azure Storage?"*

</details>

**How do you protect files in Azure Storage from being deleted by mistake?**
<details><summary>Answer</summary>

I switch on soft delete for blobs and containers, so a deleted file can come back for some weeks. Versioning also keeps the old content when somebody overwrites a file.

For invoices and records, I add immutability. Once this rule is locked, nobody can change or delete them before a set date, not even an admin. Then I give fewer rights. Most apps need to read and write in one container, and only one clean-up job may delete. A lock on the storage account stops somebody from deleting the account itself.

Extra copies such as GRS don't protect against this, because the delete is copied too. And I practise the way back once, before I need it.

*Also asked as: "How would you protect stored data against this, a wrong delete?"*

</details>

**What's the difference between GRS and RA-GRS?**

<details><summary>Answer</summary>

Both copy the data to a second region, a little later. With GRS I can't touch that copy until a failover. With RA-GRS I can read it at any time, at an address that ends in `-secondary`. My code must try that address, and it must accept data that is some minutes old.

</details>

**LRS, ZRS and GRS: what's the difference?**
<details><summary>Answer</summary>

LRS keeps three copies in one datacentre, and ZRS spreads three copies over three zones of a region. GRS keeps three copies here and three more in a second region far away.

So each one survives another accident. LRS survives a broken disk or rack. ZRS also survives a lost datacentre, and I don't have to do anything. GRS survives a lost region, but only after a failover. The far copy comes a little later, so the last minutes can be missing.

GRS has only LRS at home. If I want zones and a second region, I take GZRS. The limit of all: a file that's deleted by mistake is deleted in every copy.

*Also asked as: "How do LRS, ZRS and GRS differ in Azure Storage?"*

</details>

**Which redundancy option do you choose for Azure Storage?**
<details><summary>Answer</summary>

ZRS for most production data, because a lost zone then needs no action. GZRS if the data must also survive the loss of a whole region.

I ask three questions. Can we make the data again, like small preview pictures? Then LRS is enough, and it's the cheapest. Must it survive a region? Then GZRS. Must people read during such an outage, before any failover? Then RA-GZRS, and the app must know the second address.

The cost grows with each step, so invoices and previews may get different accounts. One limit surprises many: archive doesn't work with ZRS or GZRS. And no option replaces soft delete, because copies follow a wrong delete.

*Also asked as: "Which storage redundancy would you choose: LRS, ZRS, GRS or RA-GRS?" · "Which redundancy option would you choose?"*

</details>

**Is a single zone enough for the availability of storage?**
<details><summary>Answer</summary>

Not for production data. With LRS, all copies stand in one datacentre. If it fails, nobody can read the files until it's back.

ZRS spreads the copies over at least three zones, and a lost zone needs no action from me. A single zone is fine only for data that I can build again, such as preview pictures.

I also look at the rest of the system. If the app and the database run in three zones, storage in one zone is the weak part. And ZRS doesn't survive the loss of a region. For that I take GZRS. Redundancy is set for the whole account, so different needs mean two accounts.

*Also asked as: "Storage availability: single zone or several zones?" · "Single zone?"*

</details>

### Security

**How do you secure a storage account? Give me the layers.**

<details><summary>Answer</summary>

Identity: managed identity, data roles per container, shared key off. Network: private endpoint, public access off. Data: HTTPS with TLS 1.2 or newer, encryption at rest, customer-managed keys only if a rule needs them.

Recovery: soft delete, versions, immutability for records. Watching: logs to Log Analytics and Defender for Storage. And I enforce it with Azure Policy, so nobody forgets it.

*Also asked as: "How do you secure Azure Storage?"*

</details>

**A partner needs one 500 MB file. How do you share it?**

<details><summary>Answer</summary>

A private container and a user delegation SAS: this one blob, read only, HTTPS only, valid for one hour. If I know the partner's address, I limit the IP too. For a partner who comes every day, I'd give their Entra identity a role instead of a new link each time.

</details>

**Design a secure file upload for a company.**

<details><summary>Answer</summary>

The user signs in, and the API checks the right and the file type. It gives a short SAS for one blob in a quarantine container. A malware scan runs on the upload. An event goes to a queue, and a function reads it with managed identity.

Clean files move to the final container, and the database gets the status. Infected files stay locked and raise an alert. The user sees "checking" until then.

Is the account private only? Then a phone can't reach it. In that case, uploads need their own account with a public address, or they go through Front Door or the API.

</details>

**How do you handle duplicate file processing?**
<details><summary>Answer</summary>

I write down which files are done, and I check that before the work starts. The key is the blob name with its ETag, and the database allows each key only once.

Duplicates are normal, because events are delivered at least once. The worker first inserts a row with the status "started". If the insert fails, another worker has the file, and this one stops. After the work, the status becomes "done". If a worker dies, the row is free again after some minutes.

I also give the result a fixed name, so a second run writes the same file again. If the same picture comes with another name, only a hash of the content finds it.

*Also asked as: "How would you handle a file that is processed twice, a duplicate?"*

</details>

**Is a SAS safe? It's only a link.**

<details><summary>Answer</summary>

Whoever has the link has the right, so treat it like a key with an end time. That's fine for one blob and fifteen minutes. It isn't fine for a whole container and two years. Also keep links out of logs and emails. A user delegation SAS is better than one signed with the account key, because I can revoke it without breaking other systems.

</details>

**SAS or storage account key: what's the difference?**
<details><summary>Answer</summary>

The account key opens everything in the storage account, for as long as nobody changes it. A SAS is a link with few rights and an end time, such as 15 minutes for one file.

So a leaked key is a disaster, and a leaked SAS is a small problem. The key belongs in no app and no phone. For a customer who uploads a photo, my API makes a SAS for this one blob.

The best kind is the user delegation SAS. It's signed with an Entra identity and not with the key, so I can switch the key off. For my own services I need neither of them. They use a managed identity with a role.

*Also asked as: "Azure SAS vs storage account key?"*

</details>

**Should an app use a connection string for Azure Storage?**
<details><summary>Answer</summary>

No, not if I can avoid it. The app uses a managed identity with a data role, such as Storage Blob Data Reader on one container.

A connection string usually contains the account key, so whoever finds it can read and delete everything. It ends up in settings, logs and Git, and changing it breaks every app that uses it. With a managed identity, the code needs only the address of the account, and there's no secret.

When all apps have moved, I switch off the shared key for the account. The exception is an old tool that can only work with a connection string. Then the string goes into Key Vault, and I change the key regularly.

*Also asked as: "Do you use connection strings for Azure Storage?"*

</details>

### Designs

**Store 100 TB of records that must be kept for years.**

<details><summary>Answer</summary>

Blob Storage with version-level immutability, a retention time that the legal team gives me, and logs of every access. Then the question "how fast do you need it back?" decides the tier. If hours are fine and requests are rare: Archive, with GRS, because Archive doesn't work with GZRS.

If the auditor wants answers in seconds: Cold with GZRS. After the last day, a job deletes the records, since keeping personal data too long is a problem too.

</details>

**Keep application logs for seven years. How?**

<details><summary>Answer</summary>

Two homes. The last 30 to 90 days stay in Log Analytics, where the team searches daily. Older logs go to Blob Storage by export, then Cool, Cold or Archive by age. Audit logs get immutability, so nobody can change them.

I'd first ask which logs really need seven years. Usually only audit and payment logs do. For long search in one tool, Log Analytics also has its own long-term retention.

</details>

**Millions of documents. How do you find one again?**

<details><summary>Answer</summary>

Not by listing the container. The database holds owner, type, date, status and blob name, with indexes on what people search. Blob index tags help for simple filters. For search inside the text, I add Azure AI Search. The blob name itself is only an ID, so a rename in the business never moves a file.

</details>

**How do you use storage in an app that runs in two regions?**

<details><summary>Answer</summary>

First I ask: must both regions write? If one writes, RA-GZRS plus Front Door is enough, and the second region reads a slightly old copy. If both write, each region gets its own account, and **object replication** copies block blobs between them, also asynchronously.

New files get unique names, so two regions never write the same blob. App failover and storage failover must be one plan. An app in region two that writes to storage in region one doesn't help anybody.

*Also asked as: "How do you design Azure Storage for an application in more than one region, a multi-region setup?"*

</details>

**Is Blob Storage highly available by default?**

<details><summary>Answer</summary>

It has copies by default, but the smallest plan keeps them in one datacentre. For production I start with ZRS, so a lost zone needs no action. For a lost region I add GZRS. Then come retries in the SDK, soft delete, versions and a failover that we practise. Copies alone are only one part.

</details>

**How do you improve the performance of Azure Blob Storage?**
<details><summary>Answer</summary>

I put a CDN in front for reads, and I upload large files in parallel blocks. App and storage stand in the same region, so the way is short.

Then I look at the names. If all blobs of today start with the same date, one part of the storage gets all the traffic. A short hash or an ID at the start spreads it. AzCopy and the SDK already work in parallel, so I don't build that myself.

Premium on SSD comes last, for many small reads that a CDN can't answer. I measure first. If the server latency is low but the total time is high, the storage isn't the problem.

*Also asked as: "How would you improve storage performance?"*

</details>

**The access pattern is read-heavy. How do you design the storage?**
<details><summary>Answer</summary>

Most reads should never reach the storage: a CDN such as Azure Front Door answers them near the user. The files stay in the hot tier, because there reading is cheapest.

A changed photo gets a new name, so old copies can stay in the CDN for a long time. Small pictures for small screens save even more. Facts that people read again and again, such as names and prices, go into Redis.

With RA-GRS or RA-GZRS, the app can also read from the second region. That copy is a little old. The number to know: one blob can serve about 5,500 reads a second. A very popular file without a CDN reaches this limit.

*Also asked as: "Is the access pattern of the storage read-heavy or write-heavy?"*

</details>

### Running it

**What do you monitor?**

<details><summary>Answer</summary>

Availability, latency end to end against latency on the server, errors by type (403, 404, 503), traffic in and out, and capacity by tier. A large gap between the two latencies points to the network or the client.

For geo copies, I watch the Last Sync Time. Azure Monitor has the metrics, Log Analytics has the logs of each request, and Application Insights shows the calls from the app. I set alerts on availability and on 403 peaks.

</details>

**Which monitoring tools are available for Azure Storage?**
<details><summary>Answer</summary>

Azure Monitor is the main tool: it has the metrics, the alerts and ready charts called Storage insights. For single requests, I send the resource logs to Log Analytics and search them there.

The metrics come without any setup: availability, latency, errors, traffic and capacity. The logs don't. I must switch them on with a diagnostic setting, and they cost money for each gigabyte. They show who read or deleted which file, and with which kind of sign-in.

Application Insights shows the same calls from the side of my app. Defender for Storage warns about strange access and malware. If I may switch on only one thing today, it's an alert on availability.

*Also asked as: "What tools do you use to monitor a storage account?"*

</details>

**Which mistakes do you see most?**

<details><summary>Answer</summary>

Account keys in settings. A public container that nobody remembers. Everything in Hot for years. No soft delete. LRS for data that can't be made again. Archive for files that people ask for each week. And "we have GRS" as the whole disaster plan, without one practised failover.

</details>

**What do you ask before you choose storage at all?**

<details><summary>Answer</summary>

Eight things. What is it: file, folder, disk, message or row? Who reads it, and how often? How big, how many? How fast must it be? What may we lose, and how long may we be down? Who is allowed in? How long must we keep it? And what do we pay for: storing, reading or traffic? Usually the first two decide the service, and the rest decides the settings.

</details>

**SQL Server, Cosmos DB, Blob Storage or Azure Files: what would you choose?**
<details><summary>Answer</summary>

Files that an app reads by URL go to Blob Storage, and shared folders go to Azure Files. Rows with relations go to SQL Server, and huge numbers of documents with a known key go to Cosmos DB.

The question behind it: who reads the data, and how? A browser wants a whole file. An old program wants a drive letter. The finance team wants joins and reports. A cart is always read by its customer.

Often I use two of them together. The PDF of an invoice lies in Blob Storage, and SQL Server keeps its name, date and owner. If the load is small, I stay with SQL and don't add Cosmos DB.

*Also asked as: "What would you choose for storage in Azure?"*

</details>

## Say it in an interview

**1. "Where do you store invoice PDFs, and why not in the database?"**

> "In Blob Storage, and the database keeps the name, the order and a hash. The need is simple: customers fetch whole files by name, and finance keeps them for seven years. With 180,000 PDFs a day, the database would grow by about 13 terabytes a year, and all of it goes through the log and the backups. Blobs get cheaper tiers by age, and I can lock them against deleting. The price is that file and row aren't in one transaction. So I write the file first, then the row, and a job cleans up what's left over. If we had only a few thousand small files that change with their row, I'd keep them in the database."

**2. "Why Blob Storage and not Azure Files?"**

> "Because of who reads the files. Here it's browsers and our own API, so a URL fits better than a drive letter. A link can open one invoice for ten minutes. A share can't do that, so all traffic would go through our API. We also need cheap tiers and a lock for seven years, and Blob Storage has both. Azure Files is a good service for another need: an old program that opens a network path and expects file locks. If I couldn't change the program, I'd take Azure Files at once, because moving without code changes is worth a lot. I'd use both in one system without a problem."

**3. "Your storage must survive the loss of a region. What do you choose?"**

> "First I ask two things: how many minutes of new files may we lose, and must reading go on during the outage? GZRS covers a lost zone without any action and keeps a copy in a second region. If reading must go on, I take RA-GZRS, and the app tries the second address. I also say what it doesn't do. The copy runs a little behind, so the last minutes can be lost. And if someone deletes a file, the copy deletes it too. So I add soft delete and versions. Then we practise the failover, because after it the account has only local copies until we switch the geo copy on again."

## Check your understanding

**1. A design team of 30 people works with video files in Windows Explorer all day. They need a drive in the office. Which service?**

<details><summary>Answer</summary>

Azure Files with SMB, on SSD for video. They need a drive letter and file locks. With Azure File Sync, an office server can keep the often-used files near. Blob Storage would be cheaper, but it isn't a drive for people.

</details>

**2. Thumbnails can be made again from the original photos in one hour. Which redundancy?**

<details><summary>Answer</summary>

LRS for the thumbnails, because you can build them again. The originals need ZRS at least. Different needs for copies are a good reason for two accounts, because redundancy is set for the whole account. If a shop without pictures for one hour is not acceptable, take ZRS for both.

</details>

**3. Files are read about ten times in the first week, and then once a year, and the reader expects an answer in a second. Which tiers?**

<details><summary>Answer</summary>

Hot for the first 30 days, then Cold. Cold is online, so the yearly reader gets the first byte in milliseconds. Archive is wrong, since it needs hours. Cool in between is possible, but each move also costs a write operation for each file.

</details>

**4. A developer wants to give the mobile app the account key, "only for uploads". What do you say?**

<details><summary>Answer</summary>

No. Anyone can take a key out of a phone app, and the key allows reading and deleting everything. The app asks the API for a user delegation SAS: one new blob, fifteen minutes, HTTPS. The API uses its managed identity. After that, switch the shared key off, so nobody can go back to the easy way.

</details>

**5. A function makes thumbnails. Sometimes the same photo is processed twice. Is this a bug in Event Grid?**

<details><summary>Answer</summary>

No, delivery is at least once, so doubles are normal. Make the job idempotent. The result gets a fixed name such as `4711/front-200.jpg`, so a second run writes the same file again. For steps with an effect outside, such as an email, first insert a status row with blob name and ETag as a unique key. Two workers can run at the same moment, and only the one whose insert works sends the email.

</details>

## Key takeaways

- Ask **who reads it and how**: URL is Blob, path is Files, engine is disk, fields are a database.
- The file goes to Blob Storage, the facts about it go to the database. Write the file first.
- **ZRS** for a lost zone, **GZRS** for a lost region, **RA-** when reading must go on.
- Copies protect from broken hardware. Soft delete, versions and immutability protect from people.
- Managed identity for your apps, a short user delegation SAS for one file, no account key.
- Large files don't pass through your API. The API gives a link, and the event starts the work.

## What next?

- Need fields, queries and many regions instead of files? Go to [Cosmos DB](#why-cosmos).
- The step after an upload is an event: [Event Grid, Event Hubs and Kafka](#why-events).
- For more on each service, see [storage accounts and managed disks](#azs-storage).
- For zones, regions and recovery times, see [staying up](#why-recovery).

## Sources

Checked in December 2026:

- Microsoft Learn, [Scalability and performance targets for Azure Blob Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/scalability-targets): no account limits, Turbo tier, 5,500 reads per blob, 3,500 writes per prefix, blob sizes
- Microsoft Learn, [Designing for scalability and performance with Blob Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/storage-performance-checklist): names, block size, one account scales
- Microsoft Learn, [Azure Storage redundancy](https://learn.microsoft.com/en-us/azure/storage/common/storage-redundancy): LRS to RA-GZRS, nines, archive and Azure Files limits
- Microsoft Learn, [Disaster recovery planning and failover](https://learn.microsoft.com/en-us/azure/storage/common/storage-disaster-recovery-guidance): kinds of failover, LRS after an unplanned one
- Microsoft Learn, [Geo priority replication](https://learn.microsoft.com/en-us/azure/storage/common/storage-redundancy-priority-replication): 15 minutes for block blobs
- Microsoft Learn, [Access tiers for blob data](https://learn.microsoft.com/en-us/azure/storage/blobs/access-tiers-overview): minimum stays, availability, first byte
- Microsoft Learn, [Rehydrate from the archive tier](https://learn.microsoft.com/en-us/azure/storage/blobs/archive-rehydrate-overview): 15 hours, 10 GiB an hour
- Microsoft Learn, [Smart tier](https://learn.microsoft.com/en-us/azure/storage/blobs/access-tiers-smart): automatic tiers and monitoring charge
- Microsoft Learn, [Premium block blob accounts](https://learn.microsoft.com/en-us/azure/storage/blobs/storage-blob-block-blob-premium): 35 to 40 transactions a second per terabyte
- Microsoft Learn, [Soft delete for blobs](https://learn.microsoft.com/en-us/azure/storage/blobs/soft-delete-blob-overview), [versioning](https://learn.microsoft.com/en-us/azure/storage/blobs/versioning-overview) and [point-in-time restore](https://learn.microsoft.com/en-us/azure/storage/blobs/point-in-time-restore-overview): recovery from mistakes
- Microsoft Learn, [Immutable storage](https://learn.microsoft.com/en-us/azure/storage/blobs/immutable-storage-overview): WORM at version and container level
- Microsoft Learn, [Shared access signatures](https://learn.microsoft.com/en-us/azure/storage/common/storage-sas-overview) and [user delegation SAS](https://learn.microsoft.com/en-us/rest/api/storageservices/create-user-delegation-sas): kinds of SAS, seven days, Storage Blob Delegator
- Microsoft Learn, [Azure Files scale targets](https://learn.microsoft.com/en-us/azure/storage/files/storage-files-scale-targets), [Azure managed disk types](https://learn.microsoft.com/en-us/azure/virtual-machines/disks-types) and [shared disks](https://learn.microsoft.com/en-us/azure/virtual-machines/disks-shared): sizes and IOPS
- Microsoft Learn, [Table storage targets](https://learn.microsoft.com/en-us/azure/storage/tables/scalability-targets) and [Queue storage targets](https://learn.microsoft.com/en-us/azure/storage/queues/scalability-targets): entity and message sizes
- Microsoft Learn, [Data Lake Storage hierarchical namespace](https://learn.microsoft.com/en-us/azure/storage/blobs/data-lake-storage-namespace): real folders and renames
- Microsoft Learn, [App Service operating system functionality](https://learn.microsoft.com/en-us/azure/app-service/operating-system-functionality): local storage and the home folder
- Microsoft Learn, [Malware scanning](https://learn.microsoft.com/en-us/azure/defender-for-cloud/introduction-malware-scanning): 50 GB
- Microsoft Learn, [Azure CDN classic retirement](https://learn.microsoft.com/en-us/azure/cdn/classic-cdn-retirement-faq): 30 September 2027
- Microsoft Learn, [binary and varbinary](https://learn.microsoft.com/en-us/sql/t-sql/data-types/binary-and-varbinary-transact-sql): 2 GB for one value
- AWS, [Data protection in Amazon S3](https://docs.aws.amazon.com/AmazonS3/latest/userguide/DataDurability.html), [storage classes](https://docs.aws.amazon.com/AmazonS3/latest/userguide/storage-class-intro.html), [event notifications](https://docs.aws.amazon.com/AmazonS3/latest/userguide/EventNotifications.html) and [presigned URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html): three zones, Glacier, at least once, seven days
- AWS, [What is Amazon EBS?](https://docs.aws.amazon.com/ebs/latest/userguide/what-is-ebs.html) and [How Amazon EFS works](https://docs.aws.amazon.com/efs/latest/ug/how-it-works.html): one zone, multi-AZ volumes, NFS
