---
title: Chapter 4 · Relational, NoSQL and caching databases
track: Azure Services Field Guide
date: 2026-12-02
summary: How HorizonCloud chooses and sets up its databases. It covers Azure SQL Database (DTU and vCore, serverless, Hyperscale), SQL Managed Instance, SQL Server on Azure VMs, PostgreSQL flexible server with PgBouncer and elastic clusters, MySQL, Cosmos DB and Azure Managed Redis, which replaces the retiring Azure Cache for Redis.
---

Saturday, 10:12. Two lines go up on two screens, and only one of them is good news. The orders database says "100%", and nothing more. After this chapter you can choose a database or cache for a real job and set it up for production. And you can say which limit it will reach first.

## Learning objectives

After reading this page, you'll be able to:

- Choose a database by data shape, team skills and control.
- Compare Azure SQL Database, Managed Instance and SQL Server on VMs.
- Set up PostgreSQL with connection pooling.
- Explain why the Cosmos DB partition key matters.
- Say when to add Azure Managed Redis.

## In short

Azure has more databases than any one team needs, and the list keeps changing. You don't have to know them all.

Start with **three questions**, in this order:

1. **What shape is the data, and how do you ask for it?**
   - Rows that relate to each other, with transactions, point to a **relational** database.
   - Documents read by key, at very large scale and in several regions, point to **Azure Cosmos DB**.
   - Values you need in under a millisecond, and can build again, point to a **cache** (a fast temporary store).
2. **Which database does the team already know, or does the application require?** SQL Server code and tools point to the **Azure SQL** family. Open-source code points to **PostgreSQL** (or MySQL where an application requires it).
3. **How much of the server do you need to control?** The less you need, the more you should choose fully managed **platform as a service (PaaS)**. With PaaS, Azure runs the server for you.

The services, and when each one is the default:

| Service | Default for |
|---|---|
| **Azure SQL Database** | New applications built like SQL Server apps. Use **vCore** buying (recommended). Start with General Purpose. Use **Hyperscale** when the database will grow large, or needs fast scaling and many read replicas (read-only copies). Use **Serverless** for load that comes and goes. |
| **Azure SQL Managed Instance** | Moving an existing SQL Server system that uses server-wide features: SQL Agent, queries across databases, CLR, Service Broker, linked servers. **Next-gen General Purpose** (GA 2025-11-18) puts storage on Elastic SAN. |
| **SQL Server on Azure VMs** | When you need the operating system: SSRS, SSIS or SSAS on the same machine, third-party agents, unusual features, or full control of version and patching. SQL Server 2025 is GA. |
| **Azure Database for PostgreSQL flexible server** | Open-source relational work. Versions 14 to 18 are GA (generally available), and 19 is in preview in some regions. **PgBouncer** (a connection pooler) is built in on port 6432. **Elastic clusters** for sharding (splitting data across servers). |
| **Azure Database for MySQL flexible server** | Applications that require MySQL, such as some ready-made CMS (content management) products. |
| **Azure Cosmos DB** | Large amounts of document and key-value data around the world, with low delay. Writes in several regions. Vector and hybrid search (search by meaning and by words) next to your live data. |
| **Azure Managed Redis** | Caching, user sessions, request limits, leaderboards and semantic caches (saved answers to similar questions). **Azure Cache for Redis is retiring**: Enterprise tiers on **2027-03-31**, and Basic, Standard and Premium on **2028-09-30**. |

Remember three facts through this chapter:

- **vCore is the recommended way to buy** Azure SQL Database. A database that moves to **Hyperscale cannot move back to DTU**.
- **Cosmos DB's partition key** sets your maximum scale. A **logical partition** (all items with one key value) holds at most **20 GB** and serves at most about **10,000 RU/s** (request units per second). Choose the key from your queries, not from the data object.
- **Azure Managed Redis Flash Optimized** (memory plus fast NVMe disk, GA for most sizes) is for large, cheaper caches, **not for vector search**. Put semantic caches and vector indexes on the in-memory tiers.

> 🔗 **Deep dive:** this chapter covers many services and their settings. For how each database stores, indexes, locks and plans queries, see the Database Internals track. Start at [The ShopScale story and cross-link map](#db-story) and the [Database internals and latency cheat sheet](#db-cheatsheet).

## Words you need

| Word | Simple meaning |
|---|---|
| Relational database | Data in tables with rows that link to each other |
| Transaction | A group of changes that all succeed or all fail |
| PaaS | Azure runs the server; you use the service |
| vCore | A virtual processor core you choose and pay for |
| DTU | One mixed unit of CPU, memory and disk speed |
| HA (high availability) | It keeps working when one part fails |
| DR (disaster recovery) | Getting back after a whole region fails |
| Failover | Switching to a standby copy |
| Read replica | An extra copy used only for reading |
| Connection pool | A set of open connections that are reused |
| Partition key | The field that decides where each item is stored |
| RU (request unit) | Cosmos DB's unit of work for price and speed |
| Cache | A fast temporary copy of data |
| TTL (time to live) | How long an item stays before it expires |

## The business problem

It is **month 5** at HorizonCloud. The spring sale has just ended. It was the company's best weekend for income and its worst for the database.

At 10:12 on Saturday, Ashok has the income dashboard on one screen and the checkout delay graph on the other. The income goes up. The delay goes up too. Each order takes 1 second, then 3, then 8.

In the team chat, a support worker pastes the same customer message three times in five minutes: "Has my order gone through? It's just spinning."

Amit opens the database page and sees one number, **DTU 100%**, with nothing that says why. "Do we scale it?" he asks. Ritu remembers that the last resize dropped every open connection for a moment. Buyers are in the middle of paying, so nobody presses the button.

On Saturday morning, Horizon Shop's checkout slowed to more than eight seconds per order for forty minutes. The orders database is an Azure SQL Database that Amit created in month 1. He chose the **DTU** model and the **Standard S3** size because the portal showed it first and it was cheap. It ran well for four months.

During the sale, DTU use stayed at 100%. The team could see that the database was full, but not **which** resource had run out. CPU, data IO (disk reads and writes) and log IO (writing the change log) are all mixed into one DTU number.

Sunita wants three things from the incident review:

- no repeat at the summer sale;
- a design that works when there are ten times as many orders as today;
- no surprise on the bill.

Vikram adds the other database work. You, as principal architect, now own it:

1. **The back-office connector.** Horizon Shop is buying a warehouse management product from a vendor. Its database needs **SQL Agent jobs** (scheduled tasks), **queries across databases** and a **CLR assembly** (.NET code inside the database). None of these work in Azure SQL Database.
2. **The finance reporting tool.** It comes as SSRS reports and SSIS packages (SQL Server reporting and data-loading tools). They must run **on the same server as the database**.
3. **Horizon Learn's course and progress data.** The Learn team chose **PostgreSQL** in month 2 because they know it well. They use a Burstable (small, low-cost) server. When Azure Container Apps grows the Learn API from 4 to 40 copies, each copy opens its own pool of connections. The server runs out of connection slots.
4. **A partner blog.** A marketing agency is building Horizon's public blog on a ready-made CMS that works only with **MySQL**.
5. **Horizon Insights.** Nisha, the data and AI lead, is building the Insights AI assistant. It must store each learner's activity and chat history, for learners in the UK and across the EU. It needs low delay from both UK South and West Europe, and vector search (search by meaning) over that history.
6. **The cache.** Every product uses one **Azure Cache for Redis Premium** instance. Amit created it in month 1 for user sessions and the product list. Ritu has just forwarded the retirement notice. Nisha also wants a **semantic cache** for the AI assistant, which needs vector search.

Shweta adds a security rule for every database: no passwords in app settings, no public addresses, and a record of who changed what.

Ashok adds a cost rule. Every database must have a named owner, a tier that fits its load, and a reason for every replica.

Six jobs, and six different homes. Start with the arrows into Azure Managed Redis: all three products use it.

```mermaid
flowchart LR
    subgraph shop["Horizon Shop"]
        SAPI["Azure Container Apps<br/>shop API"]
        WMS["Virtual Machines<br/>vendor WMS app"]
    end
    subgraph learn["Horizon Learn"]
        LAPI["Azure Container Apps<br/>learn API"]
    end
    subgraph ins["Horizon Insights"]
        AIA["App Service<br/>AI assistant"]
    end
    SQLDB["Azure SQL Database<br/>orders, Hyperscale"]
    SQLMI["Azure SQL Managed Instance<br/>WMS, next-gen GP"]
    SQLVM["SQL Server on Virtual Machines<br/>finance reporting"]
    PG["Azure Database for PostgreSQL<br/>flexible server, PgBouncer"]
    COS["Azure Cosmos DB<br/>activity and chat, NoSQL"]
    AMR["Azure Managed Redis<br/>sessions, catalogue, semantic cache"]
    SAPI --> SQLDB
    SAPI --> AMR
    WMS --> SQLMI
    SQLDB -.->|"nightly extract"| SQLVM
    LAPI --> PG
    LAPI --> AMR
    AIA --> COS
    AIA --> AMR
```

## Choosing a database family

"Which database is the best one?" Amit asks.

"Best for which question?" you ask back.

> [!IMPORTANT]
> Decide how the data is shaped and used before you pick a product.

The decision diagram further down is for the first five minutes of any design review. It shows the **normal** choice. The service sections cover the exceptions.

**In plain English:** every database makes some questions cheap and others expensive. So first decide which questions your application asks most often. Then buy the database that makes *those* questions cheap.

**The everyday analogy:** moving house.

- Papers that refer to each other (deeds, bills, bank letters) go in a filing cabinet with linked folders. That is relational.
- The forty boxes of belongings go to a storage warehouse. You get a box by its number in seconds, but searching every box for "the blue jumper" takes all day. That is a key-based document store.
- The milk goes on the fridge door. You grab it without thinking and buy more if it spills. That is a cache.

Where this comparison stops working: Cosmos DB indexes every property by default, so it *can* search inside the boxes. It just charges you for opening every one.

```mermaid
flowchart TB
    S["New data store needed"] --> A{"Rows, joins and<br/>multi-row transactions?"}
    A -->|"Yes"| B{"Existing SQL Server<br/>code or tools?"}
    A -->|"No"| C{"Rebuildable values,<br/>sub-millisecond reads?"}
    B -->|"Yes"| D{"Needs instance features<br/>or the OS?"}
    B -->|"No, open source"| PG["Azure Database for PostgreSQL<br/>flexible server"]
    D -->|"Neither"| SQLDB["Azure SQL Database<br/>vCore"]
    D -->|"Instance features"| MI["Azure SQL Managed Instance"]
    D -->|"OS access"| VM["SQL Server on Virtual Machines"]
    C -->|"Yes"| R["Azure Managed Redis"]
    C -->|"No"| E{"Global scale, key access,<br/>flexible schema?"}
    E -->|"Yes"| COS["Azure Cosmos DB"]
    E -->|"No"| PG
```

Two notes on that diagram.

- "The team prefers it" is a good reason to choose PostgreSQL over Azure SQL Database, or the other way round. Skills and tools matter more than a list of features.
- The arrow from "No" on global scale goes back to PostgreSQL on purpose. Many teams pick a document database because the schema (data shape) "might change". A relational database with a `jsonb` or `json` column handles that well, and you keep transactions and joins.

**Worked example: four HorizonCloud stores through the diagram.**

| Requirement | First question | Second question | Lands on |
|---|---|---|---|
| Shop orders, order lines and payments | Rows and transactions over many rows: yes | SQL Server code already: yes. Needs server-wide features or the OS: neither | Azure SQL Database, vCore |
| Learn courses and progress | Rows and joins: yes | Open source, and the team knows PostgreSQL | PostgreSQL flexible server |
| Insights activity and chat history | Rows and joins: no. Can be built again: no | Needs global scale and lookup by key from two regions: yes | Azure Cosmos DB |
| Sessions and product list pages | Rows: no | Can be built again, read in under a millisecond: yes | Azure Managed Redis |

Notice that the Shop ends up with two stores: orders in SQL and product list pages in Redis. The diagram chooses the **system of record** (the main source of truth). A cache is a second decision on top of it.

> **Boundary check:** the diagram is the normal choice, not a law. It does not know about where data must legally stay, a vendor's support rules, licences you already own, or your team's on-call skills. Any of these can change the answer. It also does not cover analytics (large data analysis). None of these databases is a data warehouse. Large-scale reporting belongs on the data platform in [Chapter 8](#azs-ai-data).

**Edge cases and exceptions:**

- **The vendor decides.** The WMS (warehouse system) needs SQL Agent, and the blog CMS needs MySQL. When bought software names a database, the diagram only helps you choose the tier.
- **"It might need global scale one day."** Decide with the facts you have today. You can now change a Cosmos DB partition key. But moving from PostgreSQL to Cosmos DB is a migration either way. And paying for global copies you do not use is a certain cost.
- **Too many database types.** Each extra one adds backups, alerts, patching knowledge and an on-call guide. HorizonCloud asks for a written reason before a product team adds a second database type of its own.

The SQL family also has a range from **more control** to **more managed**. It answers most "why not just use…" questions:

```mermaid
quadrantChart
    title SQL Server family, control versus operational effort
    x-axis Less control of the engine --> More control of the engine
    y-axis Less operational effort --> More operational effort
    quadrant-1 Full control, you run it
    quadrant-2 Effort without control
    quadrant-3 Fully managed
    quadrant-4 Managed with control
    Azure SQL Database serverless: [0.12, 0.08]
    Azure SQL Database Hyperscale: [0.22, 0.18]
    Azure SQL Managed Instance: [0.55, 0.35]
    SQL Server on Azure VMs: [0.9, 0.85]
```

> **Mini-challenge:** The marketplace team needs a store for supplier listings: about 2 million products. They are read by SKU (product code), but mostly *filtered* by category, price range and supplier, all from UK South. The team knows SQL. Amit says "Cosmos DB, because it's catalogue data." Which way does the diagram point, and why?
>
> <details><summary>Answer</summary>
>
> Towards a relational database: Azure SQL Database (the Shop already uses it) or PostgreSQL.
>
> - The listings have rows and links (supplier, category, price).
> - The main queries filter and sort on several fields.
> - Everything is in one region.
>
> In Cosmos DB, filters on category and price would search many partitions, unless one of them were the partition key. Then the other queries would spread to all partitions. Details that differ from product to product fit a `json` column. The word "catalogue" tells you the data's *name*, not *how it is used*.
>
> </details>

## Relational: the SQL Server family

There are three ways to run SQL Server in Azure. They differ in one thing: how much of the work stays with you.

> [!CAUTION]
> Moving to Hyperscale is a big step. You can't move back to the DTU model.

### Azure SQL Database

#### What it is and the problem it solves

**In plain English:** Azure SQL Database is SQL Server without the server. You get a database, Microsoft runs everything under it, and you choose how much power to rent.

Azure SQL Database is a **single database** (or a pool of databases) on the newest SQL Server engine. Microsoft manages it fully. You do not see a server, an operating system or a SQL Server version. Microsoft patches it, backs it up, watches it and keeps it highly available.

You connect to a logical server name such as `sql-horizon-shop-prod-uks.database.windows.net`. It is really a gateway (entry point) in front of your database.

**The everyday analogy:** a serviced flat. You choose the flat size and service level. The landlord handles the boiler, locks and building insurance. You cannot knock down walls (there is no OS access and no server-wide features). But you never get a 3 a.m. call about the roof.

Where this comparison stops working: a lease fixes a flat's size, but you can resize this database without moving. The catch is the switch itself. Most scale changes end with a short switchover that drops open connections.

That is why the team waited during the sale. Plan resizes before known busy times, and make sure the app tries again when a connection drops.

There are **two ways to buy**, and the choice matters more than it seems:

- **DTU** (database transaction unit). One **mixed** measure of CPU, memory and IO, sold in fixed packages in **Basic**, **Standard** and **Premium** tiers. Easy to buy, but you cannot see or scale one resource alone. That is what hurt HorizonCloud in the sale: 100% DTU did not say whether log IO or CPU was the limit.
- **vCore**. You choose the number of virtual cores and a hardware generation. Memory grows with cores, and you choose storage separately. Microsoft Learn marks vCore as **recommended**. It has three service tiers, provisioned or serverless compute, **Azure Hybrid Benefit** (use SQL Server licences you already own) and **reservations** (pay ahead for a discount).

The three vCore service tiers:

| Tier | Architecture in one line | Use it for |
|---|---|---|
| **General Purpose** | Compute is separate from remote premium storage. If a node fails, compute restarts on another node | Most business work |
| **Business Critical** | Local SSD storage with several copies updated at the same time (an Always On availability group inside). One readable copy included | Low-delay disk access, fastest failover, extra read capacity |
| **Hyperscale** | Compute that keeps no data, page servers, a log service and Azure Storage. Up to 30 named replicas | Large and fast-growing databases, fast scaling, many read replicas |

Within vCore you also choose a **compute tier**:

- **Provisioned.** A fixed number of vCores, billed per hour whether you use them or not.
- **Serverless.** Compute scales up and down automatically between your minimum and maximum, and is billed per second of use. In General Purpose, a serverless database can **auto-pause** after being idle. Then you pay only for storage while it sleeps. The first connection after a pause waits while it wakes up.

  **Serverless Hyperscale is GA** (announced 2024-02-13). There, the primary, HA replicas and named replicas each scale on their own. Current documents do not confirm whether Hyperscale serverless can auto-pause. Check the current docs before you depend on it.

**Hyperscale** needs its own explanation, because it answers "what happens at ten times the load?" In a normal database, compute and storage are tied together. So a big database means slow backups, slow restores, slow scaling and a long time to create a new replica. Hyperscale separates them:

- **Compute nodes** (the primary, HA replicas and named replicas) keep almost no data. So scaling compute does not move data.
- **Page servers** each own part of the data, send pages when asked and keep them up to date.
- The **log service** gets the primary's change records and sends them to the other copies and the page servers.
- **Azure Storage** holds the permanent data files and snapshots. So backups are almost instant, and restores are fast at any size.

You can add up to **30 named replicas** to a primary, and each can have up to **4 HA replicas**. Each named replica has its own compute size. So each can serve a different read job, such as reporting, search indexing or a partner API.

"Thirty copies?" asks Ashok. "And who pays for them?"

"We do, for every one that we switch on," says Ritu. "So each replica gets an owner and a reason. No reason, no replica."

One Hyperscale database can grow to 128 TB. In a Hyperscale elastic pool the limit is 100 TB.

Remember one rule: **Hyperscale cannot move back to DTU.** A limited move back to General Purpose exists, with conditions. Check the current docs before you depend on it.

Azure SQL Database runs the newest engine, so you get new features without asking:

- **Optimized locking** is always on. It uses less memory for locks and blocks less. It uses transaction ID locking and **lock after qualification** (lock a row only after it matches). That relies on **RCSI** (readers see the last saved version and do not wait), also on by default.
- The **vector** data type and vector functions are GA (announced 2025-06-19). So are the built-in **json** type and JSON aggregate functions (announced 2025-05-19). The status of vector indexes in Azure SQL Database is not confirmed, so check the current docs.
- **Automatic plan correction** is on by default (`FORCE_LAST_GOOD_PLAN = ON`). Automatic creating and dropping of indexes is off by default. **Query Store hints** and **parameter-sensitive plan optimization** (compatibility level 160 or higher) are available.

#### When to use it and when not

Use Azure SQL Database when:

- you are building a **new** application on SQL Server, or updating one that uses only features inside one database;
- you want Microsoft to own HA, patching and backups;
- you need **elastic pools** to share capacity between many small databases, such as one database per customer;
- you expect growth that would make a normal database slow to back up, restore or scale (**Hyperscale**).

Do not use it when:

- the application needs **server-wide** features: SQL Agent, queries across databases with three-part names, CLR, Service Broker across databases, linked servers or Database Mail. Use **SQL Managed Instance**.
- you need the **operating system**, or parts such as SSRS, SSIS or SSAS on the same machine. Use **SQL Server on Azure VMs**.
- your team works with open source and has no SQL Server skills. **PostgreSQL** fits better.

"100% DTU," says Amit. "So the processor was full."

"Maybe," you say. "Or the disk. Or the log. It's a car with one red lamp for everything."

**DTU or vCore?** For anything important, **vCore**. DTU is fine for small, steady, low-risk databases where simple matters most. HorizonCloud's standard says: vCore for all production databases. DTU Basic or Standard only for dev and test databases under a stated size.

**Which vCore tier?**

- Start with **General Purpose**.
- Choose **Business Critical** when you measure that disk delay is the limit, need the fastest failover, or want a free readable copy.
- Choose **Hyperscale** when the database will grow large, when you need fast scaling up and down, or when you need many read replicas.

"Business Critical," says Vikram at once. "Our orders are critical for the business."

"It's only a name," says Ritu. "It buys fast local disks and a quick failover. Did we measure that the disks are too slow?"

Nobody did. Microsoft more and more presents Hyperscale as a general default for new databases, and HorizonCloud uses it for orders.

**Compare the similar services.** Azure SQL Database or **SQL Managed Instance** is about "one database or the whole server". If the application only talks to one database, SQL Database is simpler and scales further. If it needs the server (Agent jobs, queries across databases), use Managed Instance.

**Worked example: sizing orders for ten times the load.** Sunita's target is ten times today's number of orders. This is how a replay of the sale becomes a tier choice. The numbers are illustrative.

1. **Measure on vCore, not DTU.** A replay at today's peak shows log IO at its limit, CPU at 55% and data IO fine. The limit is the log, not the cores.
2. **Fix the way data is written first.** A basket with six lines made seven separate commits (saves): one per audit row, plus the order. Put the audit rows into the order transaction, and it becomes one commit. So log writes per order drop about seven times before you spend any money.
3. **Choose the tier for the growth ahead.** At ten times today's volume, General Purpose's log speed would be the next limit. Hyperscale's log service is built for many writes, and its compute scales without moving data. So it wins.
4. **Move reporting off the primary.** The finance data export moves to a named replica. Then a month-end query cannot take the primary's log or CPU during a sale.
5. **Practise.** A replay at ten times volume stays under 400 ms per order. The scale-up for the summer sale goes into the calendar one day before, not during the sale.

> **Boundary check:** Azure SQL Database's built-in HA protects you from a failed server node or, with zone redundancy, a failed zone. It does not protect you from:
>
> - a bad release that deletes rows (use point-in-time restore);
> - a region outage (use the failover group; it copies a bit later, so you can lose a little data);
> - a workload that needs more log speed than the tier has.
>
> Serverless is only cheap when idle if auto-pause is on and nothing keeps waking it.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Model and tier** | DTU Basic or Standard, or vCore General Purpose **serverless** with auto-pause | vCore. General Purpose provisioned, or **Hyperscale** for growth. Business Critical for work limited by disk delay. |
| **Networking** | Private Endpoint; public access off | Private Endpoint for `sqlServer`. `publicNetworkAccess: Disabled`. Use the `Redirect` connection policy from inside Azure for lower delay (the client must be able to reach the node ports, check the current docs). |
| **Identity** | Microsoft Entra-only authentication | **Entra-only authentication** on (no SQL logins). The app connects with a managed identity, linked to a database user with only the rights it needs. An Entra group is the server admin. |
| **Encryption** | TDE (encryption of stored data) with service-managed keys | TDE with a **customer-managed key** in Key Vault for regulated data. TLS 1.2 minimum. Always Encrypted for columns that database administrators must not read. |
| **HA and zones** | — | **Zone redundancy** on. For Hyperscale, at least one HA replica in production. |
| **DR** | — | A **failover group** to the paired or chosen second region. The app uses its read-write listener (a fixed address that follows the primary). Geo-redundant backup storage. Write down the RPO and RTO you accept, and test a failover every three months. |
| **Backup** | Default | Keep point-in-time restore for as long as the business needs (up to 35 days). A long-term retention policy for monthly and yearly backups where rules require it. |
| **Scaling** | Serverless | Hyperscale named replicas for reporting and search. Plan scale changes before known busy times such as sales. |
| **Monitoring** | Basic | Query Store on (default). Database watcher or Azure Monitor diagnostics to Log Analytics. Alerts on CPU, log IO, data IO and worker percentage. **Auditing** to Log Analytics. **Defender for Databases** (SQL) on. |
| **Cost traps** | Forgotten provisioned dev databases | Business Critical bought "to be safe". Serverless with a high minimum vCore that never pauses. Named replicas left running after a project. Not using Azure Hybrid Benefit when you have licences. Keeping long-term backups longer than the policy needs. |

**Edge cases and exceptions:**

- **Serverless that never sleeps.** A health check or monitoring query that connects every minute keeps a serverless database awake forever. Point health checks at the app, not the database. Or accept that it is really provisioned.
- **The first connection after auto-pause waits** while the database wakes up. A connection timeout set for a running database will fail on that first call. Give dev clients a longer timeout and a retry.
- **Failover groups need the listener.** An app that connects to the server name, not the listener, keeps talking to the old primary after a failover. Every connection string uses the listener from day one.
- **Redirect needs node ports.** With the `Redirect` policy, clients connect directly to the database node on a range of ports. The range was 11000 to 11999 when this was written; check the current docs. A firewall or NSG (network rule list) that allows only 1433 breaks it, and it looks like a timeout.
- **Entra-only authentication breaks forgotten SQL logins.** An old reporting job or vendor tool that uses a SQL login fails as soon as you turn it on. First list all logins and when each was last used.

#### Reference architecture

This is Horizon Shop's orders database after the incident review.

- The shop API writes to a Hyperscale primary through a failover group listener.
- A named replica serves the back-office reporting export.
- A failover group keeps a second copy in West Europe.
- The primary is in UK South, because Horizon Shop's compute runs there. A database in another region would add a trip between regions to every query.

```mermaid
flowchart LR
    API["Azure Container Apps<br/>shop API, managed identity"] --> PE["Private Endpoint<br/>sqlServer"]
    PE --> FG["Failover group listener<br/>read-write endpoint"]
    FG --> PRI["Azure SQL Database<br/>Hyperscale primary, UK South<br/>zone redundant"]
    PRI --> HA["HA replica<br/>same region"]
    PRI --> NR["Named replica<br/>reporting extract"]
    PRI -->|"async geo-replication"| SEC["Azure SQL Database<br/>geo-secondary, West Europe"]
    RPT["Virtual Machines<br/>finance reporting"] --> NR
    KV["Key Vault<br/>TDE customer-managed key"] -.-> PRI
    PRI -.-> LA["Log Analytics<br/>audit and diagnostics"]
    ENTRA["Microsoft Entra ID<br/>Entra-only auth"] -.-> PRI
```

#### Configure it

```bash
RG=rg-horizon-shop-prod-uks
SRV=sql-horizon-shop-prod-uks
ADMIN_GROUP_ID=$(az ad group show -g "sg-horizon-sql-admins" --query id -o tsv)

# Logical server with Entra-only authentication and no public access
az sql server create -g $RG -n $SRV -l uksouth \
  --enable-ad-only-auth \
  --external-admin-principal-type Group \
  --external-admin-name sg-horizon-sql-admins \
  --external-admin-sid $ADMIN_GROUP_ID \
  --minimal-tls-version 1.2 \
  --enable-public-network false

# Hyperscale database, 8 vCores, zone redundant, one HA replica
az sql db create -g $RG -s $SRV -n sqldb-horizon-orders \
  --edition Hyperscale --family Gen5 --capacity 8 \
  --zone-redundant true --ha-replicas 1 \
  --backup-storage-redundancy Geo

# Named replica for reporting (shape only — check the current CLI for named replica flags)
az sql db replica create -g $RG -s $SRV -n sqldb-horizon-orders \
  --partner-server $SRV --partner-database sqldb-horizon-orders-reporting \
  --secondary-type Named --family Gen5 --capacity 4

# Failover group to West Europe
az sql failover-group create -g $RG -s $SRV -n fog-horizon-shop \
  --partner-server sql-horizon-shop-prod-weu \
  --add-db sqldb-horizon-orders \
  --failover-policy Manual
```

Link the app's managed identity to a database user. Run this from a session signed in as the Entra admin:

```sql
CREATE USER [id-horizon-shop-api-prod-uks] FROM EXTERNAL PROVIDER;
ALTER ROLE db_datareader ADD MEMBER [id-horizon-shop-api-prod-uks];
ALTER ROLE db_datawriter ADD MEMBER [id-horizon-shop-api-prod-uks];
GRANT EXECUTE ON SCHEMA::orders TO [id-horizon-shop-api-prod-uks];
```

This is the Bicep version. It shows the shape only. Check the current API version for `Microsoft.Sql`.

```bicep
param location string = 'uksouth'
param adminGroupObjectId string
param tenantId string = subscription().tenantId

resource srv 'Microsoft.Sql/servers@2023-08-01' = {
  name: 'sql-horizon-shop-prod-uks'
  location: location
  properties: {
    minimalTlsVersion: '1.2'
    publicNetworkAccess: 'Disabled'
    administrators: {
      administratorType: 'ActiveDirectory'
      principalType: 'Group'
      login: 'sg-horizon-sql-admins'
      sid: adminGroupObjectId
      tenantId: tenantId
      azureADOnlyAuthentication: true
    }
  }
}

resource db 'Microsoft.Sql/servers/databases@2023-08-01' = {
  parent: srv
  name: 'sqldb-horizon-orders'
  location: location
  sku: { name: 'HS_Gen5', tier: 'Hyperscale', family: 'Gen5', capacity: 8 }
  properties: {
    zoneRedundant: true
    highAvailabilityReplicaCount: 1
    requestedBackupStorageRedundancy: 'Geo'
  }
}
```

#### Field notes

**War story.** The spring sale incident ends well. Moving from DTU to vCore makes the problem visible. In a replay of the sale load, the dashboard shows **log IO** at its limit, while CPU is at 55%.

The checkout wrote one audit row per basket line in its own transaction, and every commit waited for the log. The team puts those writes into the order transaction and moves to Hyperscale, whose log service is built for many writes. The replayed sale then stays under 400 ms per order.

The DTU model did not cause the problem. It hid it. Amit's S3 choice was sensible for month 1, and the review says so.

**Interview check.** *Your Azure SQL Database shows 100% DTU. What do you do first?* In one line: find which resource is full (CPU, data IO, log IO or workers) with Query Store and resource statistics. Then fix the query, or move to vCore so you can scale and watch that resource alone.

> **Mini-challenge:** At 03:00, UK South has a region outage. The failover group's policy is `Manual`. Ritu fails over to West Europe at 03:20. The shop API's connection string points at `sql-horizon-shop-prod-uks.database.windows.net`. What do buyers see, and what should the string have said?
>
> <details><summary>Answer</summary>
>
> Buyers still see errors after the failover. The API is still connecting to the UK South server's name, and that server is down.
>
> The string should use the failover group's read-write listener (`fog-horizon-shop.database.windows.net`). Its DNS record follows whichever server is primary.
>
> Say two more things in the review:
>
> - A manual policy means someone must be awake to press the button. So the runbook and the alert matter.
> - Copying to the second region happens a bit later. A forced failover can lose the last few seconds of saved orders. Afterwards, compare them with the payment partner's records.
>
> </details>

> 🔗 **Deep dive:** for DTU or vCore as an interview answer, see [Q16 on Azure SQL purchasing models](#db-interview-tier1/h-q16-dtu-vs-vcore-how-do-you-choose-an-azure-sql-database-purchasing-model). See also [Optimized locking: TID locking and lock after qualification](#db-concurrency/h-optimized-locking-tid-locking-and-lock-after-qualification). For plan correction, see [Query Store: the flight recorder](#db-execution-plans/h-query-store-the-flight-recorder). For failover groups as code, see [Terraform: zone-redundant storage and a SQL failover group](#az-bcdr/h-terraform-zone-redundant-storage-and-a-sql-failover-group).

### Azure SQL Managed Instance

#### What it is and the problem it solves

**In plain English:** Managed Instance is a whole SQL Server, with its Agent, system databases and cross-database features. Microsoft runs it inside your own network.

SQL Managed Instance (SQL MI) is a **whole SQL Server instance** as a managed service. Azure SQL Database gives you one database behind a gateway. Managed Instance gives you a server with many databases, a `master` and `msdb`, SQL Agent and nearly every server-level feature of SQL Server.

Microsoft still patches it, backs it up and keeps it highly available.

**The everyday analogy:** if Azure SQL Database is a serviced flat, Managed Instance is a serviced **house**. You get the whole building with its garage and shed (SQL Agent, queries across databases, linked servers), and the landlord still fixes the roof. You still cannot dig new foundations: there is no OS access.

Where this comparison stops working: you can move into a house in one afternoon. Creating or resizing a Managed Instance builds infrastructure inside your subnet (part of your network). It can take much longer than a database change. So plan it in advance (check the current docs for usual times).

It solves the **lift-and-shift** problem (moving an app to the cloud without changing it). Most SQL Server systems use server-wide features somewhere:

- an Agent job that deletes old data every night;
- a stored procedure that joins two databases;
- a CLR function for reading text;
- Database Mail for alerts.

Rewriting these to fit Azure SQL Database can take longer than the rest of the move. Managed Instance runs them as they are.

What you get that Azure SQL Database does not offer:

- **SQL Agent**, with jobs, schedules and alerts;
- **queries and transactions across databases** in the same server;
- **CLR** assemblies, **Service Broker**, **linked servers** and **Database Mail**;
- **native backup and restore** of `.bak` files to and from Blob Storage, so moving and copying feel familiar;
- the **Managed Instance link**. It copies data from SQL Server to MI with a distributed availability group (a setup that keeps two server groups in step). Use it to migrate with almost no downtime, or for a disaster copy across your own datacentre and Azure. Updates to SQL Server 2025 are adding more here. Extending an availability group to SQL MI is in preview, according to the SQL Server 2025 notes.

Service tiers:

- **General Purpose**, with compute separate from remote storage. **Next-gen General Purpose went GA on 2025-11-18.** It is an **upgrade of the General Purpose tier**, not a new SKU (product version). It moves storage to **Azure Elastic SAN**. This gives more IOPS, more flexible storage and better performance than the first remote-storage design.

  **Flexible memory** (choosing more memory per vCore) is GA with it. A later Microsoft post says **zone redundancy** for next-gen General Purpose is GA too. The date of that post is not confirmed, so check the current docs for zone support in your region.
- **Business Critical**, with local SSD and Always On replicas, the lowest disk delay and a readable second copy.

Managed Instance has an **update policy**. It decides which set of engine features the instance follows:

- one that matches a SQL Server release, such as **SQL Server 2025**; or
- **Always-up-to-date**, which gets new engine features as Azure SQL Database does.

The policy affects what you can restore back to SQL Server in your own datacentre. So choose it with your exit plan in mind. Sources do not agree on whether **optimized locking** is available on SQL MI, or under which policy. Check the current docs.

Managed Instance lives **inside your VNet** (private network), in a **delegated subnet** (a subnet given over to this service). So it has private IP addresses and normal VNet routing. It also brings two limits:

- The subnet must be big enough for all the instances it will ever hold.
- Some network features do not work on delegated subnets. For example, **NAT Gateway StandardV2 is not supported on SQL MI's delegated subnet**. So use the Standard SKU if the subnet needs a NAT Gateway (check the current docs).

#### When to use it and when not

Use SQL Managed Instance when:

- you are moving an existing SQL Server application that uses **server-wide features**;
- you want a managed service but cannot change the application's database code;
- you need to migrate with almost no downtime using the **MI link**;
- a vendor product supports "SQL Server 2019 or later" and needs Agent jobs, like HorizonCloud's warehouse product.

Do not use it when:

- the application uses only features inside one database. **Azure SQL Database** is simpler, scales further (Hyperscale) and is faster to create.
- you need **SSRS, SSIS or SSAS** on the same machine, or any access to the operating system. Use **SQL Server on Azure VMs**. Or use managed options: Power BI paginated reports instead of SSRS; Azure Data Factory's SSIS integration runtime or Fabric Data Factory instead of SSIS.
- you need **FILESTREAM** (files stored through the database) or other features MI does not support. Check the feature comparison in the current docs.

**Compare the similar services.** Managed Instance or Azure SQL Database: a whole server or one database. Managed Instance or SQL Server on VMs: Azure runs it or you run it.

A simple test: list every feature the application uses. If any one needs the whole server, you need at least Managed Instance. If any one needs the operating system, you need a VM.

**Worked example: the list of WMS features.** Before agreeing the target, you and Ritu go through the vendor's installer and database scripts. You list every feature they use:

| Feature the WMS uses | Scope | Lowest home that runs it |
|---|---|---|
| Agent jobs for the nightly clean-up and the Sunday index rebuild | Server | Managed Instance |
| A stored procedure joining `wms` and `wms_archive` | Server (across databases) | Managed Instance |
| A CLR assembly to read barcodes | Server | Managed Instance (load it from its binary, not from a file path) |
| Database Mail for stock alerts | Server | Managed Instance |
| `xp_cmdshell` writing a nightly CSV to a local folder | Operating system | A VM, unless the job changes |

Ritu stops at the last line. "This one needs the operating system. A whole Windows server, for one CSV file."

"Does anybody need the file in that folder?" you ask the vendor.

"No, the export is optional," they say. "It can also write to Blob Storage."

So Managed Instance is still enough, and nobody has to own a Windows server just for one file.

> **Boundary check:** Managed Instance removes the operating system, not the planning.
>
> - Its subnet must be big enough for every instance it will ever hold. Making it bigger later is slow and difficult.
> - There is still no OS access. So anything that runs shell commands, reads local files or needs FILESTREAM fails.
> - Server-wide features mean server-wide damage. One badly behaving Agent job can slow every database on it.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Tier** | General Purpose, few vCores | **Next-gen General Purpose** for most work. Business Critical when disk delay matters or you need read scale. Instance pools for many small instances (check the current docs). |
| **Networking** | Its own subnet | Its own delegated subnet, sized for growth. Public endpoint off. Private Endpoint for access from other VNets where needed. The service manages the NSG and route table with its network intent policy. |
| **Identity** | Entra admin | Entra-only authentication where the vendor app allows it. Managed identity for the app. Windows sign-in for Entra users through Kerberos if old apps need it. |
| **Encryption** | Service-managed TDE | TDE with your own key (CMK) for regulated data. TLS 1.2. |
| **HA and DR** | — | Zone redundancy where supported. **Failover group** to a second region. MI link to a copy in your datacentre or on a VM if your exit plan needs it. |
| **Backup** | Default | Point-in-time restore (PITR) time set by policy. Long-term retention for regulated data. Copy-only backups to Blob before vendor upgrades. |
| **Update policy** | Always-up-to-date | Match it to your need to go back: the SQL Server 2025 policy if you must restore to SQL Server 2025. Otherwise Always-up-to-date. |
| **Monitoring** | Basic | Diagnostic logs and auditing to Log Analytics. Defender for Databases (SQL). Alerts on storage percentage, CPU and disk delay. |
| **Cost traps** | Instances left running in dev | Paying for Business Critical "to be safe". No Azure Hybrid Benefit. A subnet that is too small, which forces a hard move later. |

**Edge cases and exceptions:**

- **The update policy decides your exit.** An instance on Always-up-to-date gets features that no installed SQL Server has. So you cannot restore its backups to an older SQL Server in your own datacentre. If the contract says "we can leave", choose the SQL Server 2025 policy.
- **Agent jobs owned by a person.** Installers create jobs owned by whoever ran them. When that login is disabled, the jobs stop without any message. Give them a dedicated owner account, and alert when jobs fail.
- **Maintenance still happens.** Microsoft patches with a short failover. Without a set maintenance window, it can happen during the warehouse's busy morning. Set the window, and make sure the WMS reconnects cleanly.
- **Linked servers need a network path.** A linked server to the Milton Keynes site needs routing and DNS through the hub, as [Chapter 2](#azs-networking) describes. The feature works only if the network works.

#### Reference architecture

The vendor's warehouse management system (WMS) runs on a next-gen General Purpose instance. The WMS application servers are VMs in the same spoke (branch network). The instance is in its own delegated subnet.

```mermaid
flowchart LR
    subgraph spoke["Virtual Network, shop spoke"]
        subgraph appsn["App subnet"]
            WMSAPP["Virtual Machines<br/>WMS application tier"]
        end
        subgraph misn["Delegated subnet for SQL MI"]
            MI["Azure SQL Managed Instance<br/>next-gen General Purpose"]
        end
    end
    ESAN["Elastic SAN<br/>storage layer, service-managed"] -.-> MI
    WMSAPP -->|"TDS 1433"| MI
    MI -->|"failover group"| MI2["Azure SQL Managed Instance<br/>secondary, West Europe"]
    MI -->|"native backup to URL"| BLOB["Blob Storage<br/>copy-only backups"]
    MI -.-> LA["Log Analytics<br/>audit and diagnostics"]
    KV["Key Vault<br/>TDE key"] -.-> MI
```

#### Configure it

This shows the shape only. Next-gen General Purpose properties were added recently, so check the current CLI and API version.

```bash
RG=rg-horizon-shop-prod-uks
VNET=vnet-horizon-shop-prod-uks

# Delegated subnet (the service applies its own NSG and route requirements)
az network vnet subnet create -g $RG --vnet-name $VNET -n snet-sqlmi \
  --address-prefixes 10.41.9.0/26 \
  --delegations Microsoft.Sql/managedInstances

# Managed Instance, General Purpose, 8 vCores, Entra admin
az sql mi create -g $RG -n sqlmi-horizon-wms-prod-uks -l uksouth \
  --subnet $(az network vnet subnet show -g $RG --vnet-name $VNET -n snet-sqlmi --query id -o tsv) \
  --edition GeneralPurpose --family Gen5 --capacity 8 --storage 512GB \
  --license-type BasePrice \
  --enable-ad-only-auth --external-admin-principal-type Group \
  --external-admin-name sg-horizon-sql-admins --external-admin-sid <group-object-id> \
  --minimal-tls-version 1.2 --zone-redundant true
```

```bicep
resource mi 'Microsoft.Sql/managedInstances@2023-08-01' = {
  name: 'sqlmi-horizon-wms-prod-uks'
  location: 'uksouth'
  sku: { name: 'GP_Gen5', tier: 'GeneralPurpose', family: 'Gen5', capacity: 8 }
  properties: {
    subnetId: miSubnetId
    storageSizeInGB: 512
    licenseType: 'BasePrice'          // Azure Hybrid Benefit
    minimalTlsVersion: '1.2'
    publicDataEndpointEnabled: false
    zoneRedundant: true
    // Next-gen GP and flexible memory settings: shape only — check the current API version
    administrators: {
      administratorType: 'ActiveDirectory'
      principalType: 'Group'
      login: 'sg-horizon-sql-admins'
      sid: adminGroupObjectId
      tenantId: subscription().tenantId
      azureADOnlyAuthentication: true
    }
  }
}

param miSubnetId string
param adminGroupObjectId string
```

`licenseType: 'BasePrice'` uses Azure Hybrid Benefit. It assumes you have the right SQL Server licences with Software Assurance. Otherwise use `LicenseIncluded`.

#### Field notes

**War story.** The WMS vendor's installer creates its Agent jobs with the instance's default owner. It rebuilds indexes on every table each week, late on Sunday evening. On General Purpose, that job uses all the storage speed for hours. It slows the Monday morning warehouse pick lists (lists of items to collect), which run before the job has finished.

Next-gen General Purpose's faster storage helps. But the real fix is simple. Replace the full rebuild with a job that fixes only the broken-up (fragmented) indexes, and move it to a quieter time. The vendor did nothing wrong. The job was written for a company-owned server with its own disks.

**Interview check.** *A vendor app needs SQL Agent and queries across databases. Azure SQL Database or Managed Instance?* In one line: Managed Instance, because both features need the whole server, and Azure SQL Database does not offer them.

> 🔗 **Deep dive:** for choosing between Hyperscale and Managed Instance as a migration target, with all the trade-offs, see [Choosing the target: Hyperscale or Managed Instance?](#db-cloud-migrations/h-choosing-the-target-hyperscale-or-managed-instance). For Elastic SAN, the storage under next-gen General Purpose, see [Chapter 3](#azs-storage).

### SQL Server on Azure VMs

#### What it is and the problem it solves

**In plain English:** this is SQL Server as you have always run it, on a machine that you patch and look after. The only difference is that you rent the machine from Azure.

SQL Server on Azure VMs is what it sounds like. It is a Windows or Linux VM with SQL Server installed. It comes from a Marketplace image (a ready-made template) or your own install files. You own the operating system, SQL Server and everything on it.

Azure provides the VM and the disks. Through the **SQL IaaS Agent extension** (a small add-on), it also helps with:

- licence management;
- planned times for automatic patching;
- automatic backup;
- storage setup;
- a portal view of the server.

**The everyday analogy:** Azure SQL Database is a serviced flat, Managed Instance a serviced house, and a VM is a house you **own**. You can add a room, install any appliance and choose your own builder. You also fix the boiler.

Where this comparison stops working: an owner cannot be moved out, but Azure can move a VM to another physical server during maintenance or a hardware fault. Anything on the VM's local temporary disk disappears in that move, including tempdb. It must be created again when the VM starts.

It solves the "**we need the whole machine**" problem:

- **SSRS, SSIS or SSAS** must run on the same server as the database, like HorizonCloud's finance reporting tool;
- a vendor requires agents installed in the OS, or a specific SQL Server version and cumulative update (CU, a bundle of fixes);
- the workload uses features that the managed (PaaS) options do not support;
- you need full control of patch timing for a regulated system.

**SQL Server 2025 (17.x) is GA** (announced 2025-11-18), and Marketplace images let you start on it. Features that matter to architects include:

- a **vector** data type and vector functions (GA). Vector indexes with `VECTOR_SEARCH` are still in preview and need the `PREVIEW_FEATURES` database setting;
- a built-in **json** data type (GA), text pattern functions (regular expressions), and `AI_GENERATE_EMBEDDINGS` with `CREATE EXTERNAL MODEL` (embeddings are number lists that capture meaning);
- **optimized locking**, **ZSTD backup compression** and limits on tempdb space use;
- **Standard edition** now allows 4 sockets or 32 cores and a 256 GB buffer pool (data cache), so many workloads that needed Enterprise can now use Standard. **Express** now allows 50 GB. The **Web edition is discontinued**.

Licensing also has a big effect on cost. You can pay for SQL Server by the hour as part of the VM price, or bring licences you own with Software Assurance (**Azure Hybrid Benefit**). You can combine Hybrid Benefit with reservations and savings plans for the compute.

#### When to use it and when not

Use SQL Server on Azure VMs when:

- you need **OS access** or **other services on the same machine** (SSRS, SSIS, SSAS, third-party agents);
- you need a **specific version or CU**, or full control of patching;
- you are moving many servers quickly without changes ("rehost") and will modernise later;
- the workload uses features that neither SQL Database nor Managed Instance supports.

Do not use it when:

- the only reason is habit. Each VM brings patching, high availability design, backup testing and OS security setup. PaaS does these for you.
- you need to scale quickly or add many read replicas. **Hyperscale** does this much better.
- **Power BI** (including paginated reports) can meet the reporting need, or **Fabric Data Factory** or **Azure Data Factory** can meet the data-loading (ETL) need. Microsoft recommends Fabric Data Factory for new data integration work.

**Compare the similar services.** With SQL Server on VMs instead of Managed Instance, you do more work and get more control. HorizonCloud's rule: a VM must have a **named reason** in the architecture decision record (a short written decision). For example, "SSRS must run on this machine" is a reason. "We've always had a server" isn't. The reason is checked again every year.

**Worked example: the month-end failover practice.** In month 6, Ritu runs a practice failure on the finance server. She picks the most awkward sensible time: 14:00 on the last working day of the month.

1. She stops VM1 to act as if zone 1 is lost.
2. The availability group switches to VM2 in zone 2 within seconds. Commits are copied to both at the same time, so no saved row is lost.
3. The reporting database is fine. But the finance team's SSRS bookmarks use VM1's name, and SSRS was set up only on VM1. Reports are down for 25 minutes while someone sets it up on VM2.
4. The fix goes into the standard build. SSRS is set up on both servers, using a catalogue database that moves with the availability group (AG). The runbook moves one DNS name. (Check the edition and licence rules for running SSRS on both servers in the current docs.)

The database failed over perfectly. The application around it did not. This is what usually happens in a VM practice.

> **Boundary check:** a VM gives you control, not reliability. Azure's VM SLA covers the machine, not SQL Server. Patching, availability group health, checking backups and testing updates are all your job. A single VM with no availability group is a single point of failure, however fast its disks are.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Image and edition** | Developer edition (free when not in production) | SQL Server 2025 image. Standard edition unless you need Enterprise-only features (check the 2025 edition limits first). |
| **VM size** | General purpose | Memory-optimised sizes with high uncached IOPS limits. Compare the VM's disk speed limits with your disks. |
| **Storage** | Premium SSD | Separate disks for data and log. **Premium SSD v2** for data and log where available (no host caching). Or Premium SSD with ReadOnly cache on data and None on log. **Put tempdb on the local temporary SSD.** Premium SSD OS disk. |
| **SQL IaaS Agent extension** | Registered | Registered in full mode, for licence tracking, automatic backup and patching times. |
| **Networking** | Private subnet | No public IP. Access through Azure Bastion (a secure login service) or a private path. NSG allows 1433 only from app subnets. Default outbound internet access was retired on 2026-03-31, so give the VM its own way out (NAT Gateway or firewall) for updates. |
| **Identity and security** | Windows sign-in | Entra sign-in for SQL Server 2022 and later. Managed identity for backup to a URL. Defender for Servers and Defender for Databases (SQL on machines). A security setup standard for the OS. TDE. |
| **HA** | One VM | Always On availability group across **availability zones**. Use a multi-subnet setup or a distributed network name, so you need no internal load balancer (check the current docs for your version). |
| **Backup and DR** | Automatic backup | Automatic backup to Blob with immutable storage, or Azure Backup for SQL in VMs. A disaster copy in a second region through an AG or Site Recovery. |
| **Cost traps** | Enterprise edition on dev machines | Paying again for licences you own (turn on Hybrid Benefit). Enterprise where 2025 Standard is enough. Premium SSD that is too big, bought only for IOPS. Fully licensed DR VMs that do nothing (check the free passive replica benefit of Software Assurance). |

**Edge cases and exceptions:**

- **Both AG servers patched at once.** If automatic patching uses the same time on both VMs, they can restart together. Give each server its own day. Fail over before you patch the primary.
- **The VM limits the disks.** Every VM size has a maximum uncached IOPS and throughput. Disks faster than that are money spent on speed you cannot use. Check the VM limit before you tune disks.
- **No way out for updates.** New subnets no longer get default outbound access. So Windows Update and SQL Server CU downloads time out until the subnet has a NAT Gateway or a route through the firewall.
- **Developer edition is only for development.** It is free because it is not licensed for production. A production server built from a dev template is a licence problem that an auditor will find.

#### Reference architecture

This is the finance reporting server.

1. A nightly job reads from the orders database's Hyperscale named replica.
2. SSIS loads a reporting database.
3. SSRS sends reports to the finance team over a private path.

```mermaid
flowchart LR
    NR["Azure SQL Database<br/>Hyperscale named replica"] -->|"nightly SSIS extract"| VM1
    subgraph zones["Two availability zones"]
        VM1["Virtual Machines<br/>SQL Server 2025, zone 1<br/>SSRS and SSIS"]
        VM2["Virtual Machines<br/>SQL Server 2025, zone 2<br/>AG secondary"]
    end
    VM1 -->|"AG synchronous commit"| VM2
    VM1 --> D1["Premium SSD v2<br/>data and log disks"]
    VM1 --> TMP["Local temp SSD<br/>tempdb"]
    VM1 -->|"backup to URL"| BLOB["Blob Storage<br/>immutable backups"]
    FIN["Users<br/>finance team"] -->|"HTTPS over VPN"| VM1
    BAS["Azure Bastion<br/>admin access"] -.-> VM1
```

#### Configure it

```bash
RG=rg-horizon-finance-prod-uks

# The finance VNet is 10.45.0.0/24 in the address plan (Chapter 2); snet-sql is 10.45.0.0/26
# VM from a SQL Server 2025 Marketplace image (image URN: shape only — list with az vm image list)
# A Windows computer name allows at most 15 characters, so it gets a short one of its own
az vm create -g $RG -n vm-horizon-finrpt01-prod-uks --zone 1 \
  --computer-name hznfinrpt01 \
  --image MicrosoftSQLServer:sql2025-ws2025:standard-gen2:latest \
  --size Standard_E8as_v5 --storage-sku os=Premium_LRS \
  --public-ip-address "" --nsg "" \
  --vnet-name vnet-horizon-finance-prod-uks --subnet snet-sql \
  --admin-username horizonadmin --assign-identity

# Register with the SQL IaaS Agent extension, Azure Hybrid Benefit licence
az sql vm create -g $RG -n vm-horizon-finrpt01-prod-uks -l uksouth \
  --license-type AHUB --sql-mgmt-type Full
```

The image offer and SKU names for SQL Server 2025 show the **shape only**. List the current ones with `az vm image list --publisher MicrosoftSQLServer --all -o table` before you put them in a script.

```bicep
resource sqlvm 'Microsoft.SqlVirtualMachine/sqlVirtualMachines@2023-10-01' = {
  name: 'vm-horizon-finrpt01-prod-uks'
  location: 'uksouth'
  properties: {
    virtualMachineResourceId: vmId
    sqlServerLicenseType: 'AHUB'
    sqlManagement: 'Full'
    autoPatchingSettings: {
      enable: true
      dayOfWeek: 'Sunday'
      maintenanceWindowStartingHour: 2
      maintenanceWindowDuration: 60
    }
  }
}

param vmId string
```

This shows the shape only. Check the current API version for `Microsoft.SqlVirtualMachine`.

**Migration note.** Two retirements change how you move SQL Server into Azure, whichever target you choose.

- **Azure Database Migration Service (classic)** for SQL Server was **retired on 2026-03-15**.
- **Azure Data Studio** with its Azure SQL migration extension was **retired on 2026-02-28**. Microsoft suggests the **MSSQL extension for Visual Studio Code**.

For Managed Instance, the **MI link** and native backup and restore are still the usual ways. Check the current docs for the supported migration tools before you plan a switch.

#### Field notes

**War story.** The finance server's first month-end report run takes four hours instead of forty minutes. The VM has a Premium SSD v2 data disk set for high IOPS. But the installer left tempdb (SQL Server's temporary database) on the data disk, and the reports use tempdb heavily.

The team moves tempdb to the VM's local temporary SSD, with a startup script that creates the folder again after a server move. The run goes back under an hour. The SQL IaaS Agent extension's storage setup can do this at deployment. The team now uses it, not the installer defaults.

**Interview check.** *Name two reasons to run SQL Server on a VM instead of Managed Instance.* In one line: you need OS access or services on the same machine such as SSRS, SSIS or SSAS. Or you need a specific version, CU or feature that the managed services do not offer.

> **Mini-challenge:** A year later, the finance team says, "We moved our data loading to Fabric Data Factory. We only use SSRS now." Does the finance VM still have a named reason?
>
> <details><summary>Answer</summary>
>
> Probably not. SSRS on the machine was half the reason. With SSIS gone, the only need left is making reports. Power BI paginated reports can do that directly against the named replica.
>
> The yearly review should ask three things. Can the reports move? What do the licences cost compared with running and patching the VM? Who owns the move?
>
> If the answer is "not this year", rewrite the reason as "SSRS until the paginated-reports migration in Q3", with a date. Do not leave it as it was.
>
> </details>

> 🔗 **Deep dive:** for how to move a large SQL Server database into Azure with almost no downtime, see two pages. They are [Q50 on moving the order warehouse to Hyperscale](#db-interview-tier3/h-q50-move-the-on-premises-sql-server-order-warehouse-6-tb-plus-a-400-gb-staging-database-to-azure-sql-hyperscale-with-near-zero-downtime-and-an-instant-rollback) and [Ch 10 · Cross-engine and cloud migrations](#db-cloud-migrations). For VM sizes and disk limits, see [Chapter 1](#azs-compute) and [Chapter 3](#azs-storage).

## Relational: the open-source family

Two services, one idea: Microsoft runs the server, and you keep a database that your team or your software already knows.

### Azure Database for PostgreSQL flexible server

#### What it is and the problem it solves

**In plain English:** this is the PostgreSQL your team already knows. Microsoft does the routine jobs: patches, backups, the standby server and monitoring.

Azure Database for PostgreSQL **flexible server** is standard community PostgreSQL run as a managed service. You get a real PostgreSQL server with the versions, extensions (add-ons) and tools your team knows. Microsoft handles setup, patching, backups, high availability and monitoring.

"Flexible" means the control you keep. You choose the maintenance window, the server settings, the HA mode and the network model.

**The everyday analogy:** a managed garden plot. You plant it how you like (extensions, settings, schemas). The garden club mends the fences, supplies water and locks the gate at night.

Where this comparison stops working: in a real garden you can plant anything. Here you can add only extensions on the service's allowed list, and nobody gets the superuser (full admin) key.

**Versions.** According to the November 2026 Learn page, flexible server supports:

| Version | Status on flexible server |
|---|---|
| **19** | **Preview, in 13 regions** (19.0), for example East US and North Europe. Community PostgreSQL 19 was released on 2026-11-19. |
| **18** | GA since November 2025 (Azure installs the minor versions for you). You cannot set `io_method = io_uring`. |
| **17**, **16**, **15** | GA |
| **14** | Listed as supported, but **community support ended on 2026-11-12**. Plan an upgrade now. Check the current docs for Azure's extra support terms. |
| **13**, **12**, **11** | **Extended Support** only |

PostgreSQL 18 added, among other things:

- a new system that reads from disk without waiting (asynchronous IO);
- `uuidv7()` and virtual generated columns;
- B-tree skip scan (the index can skip over parts);
- OAuth 2.0 sign-in;
- query planner statistics that are kept by `pg_upgrade`.

PostgreSQL 19 adds `REPACK (CONCURRENTLY)`, `WAIT FOR LSN` (so you can read your own writes on standby servers) and copying of sequences with logical replication.

For a new HorizonCloud server, use **18** by default. It is the newest GA version, with the longest support ahead.

**Compute tiers.**

- **Burstable**: cheap, saves CPU credits for short busy periods. For dev, test and very light work.
- **General Purpose**: balanced CPU and memory, for most production work.
- **Memory Optimized**: more memory per vCore, for work that relies on caching.

**Built-in PgBouncer.** PostgreSQL starts a whole operating system process for every connection. So thousands of connections use a lot of memory and CPU, and the server has a fixed `max_connections` limit. **PgBouncer** is a connection pooler: many client connections share a few server connections. Flexible server includes it:

- it is **optional**, and you turn it on with server settings;
- clients connect on **port 6432** instead of 5432;
- the default mode is **transaction pooling**: a client borrows a server connection only for one transaction;
- it is available only on **General Purpose and Memory Optimized**, **not Burstable**.

For example, Horizon Learn still runs on a Burstable server. So the team must first change the tier, and only then can it turn on the pooler.

Think of a taxi line outside a station. Thousands of passengers arrive, but the line needs only fifty taxis. Each passenger uses a taxi for one trip and then gets out. PgBouncer is the person who manages the line:

- clients are passengers;
- server connections are taxis;
- a transaction is one trip.

Where this comparison stops working: a passenger who leaves a bag in the taxi (a `SET` setting, a temporary table) will not find it in the next taxi.

Transaction pooling has rules. Session state does not stay with the client between transactions. This includes `SET` settings, temporary tables, advisory locks and (depending on client and PgBouncer version) server-side prepared statements. The Database Internals track explains these problems in detail.

**Elastic clusters** are flexible server's answer to "one server is not enough". They are **managed Citus** (a PostgreSQL extension for spreading data): a group of flexible server nodes that **shards** (splits) tables across the nodes.

- **Row-based sharding** spreads a table's rows by one column, such as `tenant_id` (the customer ID).
- **Schema-based sharding** puts each schema (for example, one per customer) on a node. This is easier for apps that already use one schema per customer.
- **Online rebalancing** moves shards between nodes without downtime when you add nodes.
- Table changes (DDL) run on the **coordinator** node on port 5432.

The Learn page shows no preview label. Microsoft announced GA in late 2025 (the exact date is not confirmed).

#### When to use it and when not

Use PostgreSQL flexible server when:

- the team knows PostgreSQL, or the application is built on it (as Horizon Learn is);
- you want rich SQL plus `jsonb`, PostGIS (map data), `pgvector` or other extensions on the allowed list;
- you want a managed open-source database with no licence cost;
- a SaaS product with many customers will grow past one server, and **elastic clusters** can split it by customer.

Do not use it when:

- the application is written for SQL Server and uses T-SQL, SQL Agent or SQL Server tools. Stay with **Azure SQL**. Microsoft has no tool of its own to convert SQL Server to PostgreSQL, so moving means a rewrite project with other tools or manual work.
- you need **writes** in several regions with automatic conflict handling, and reads of a few milliseconds everywhere. Look at **Cosmos DB**.
- you need an extension that is not on flexible server's allowed list. Check the list before you commit.

**Compare the similar services.**

- **Flexible server or Azure SQL Database:** both are managed relational databases. Choose by team skills, application code and tools around them.
- **Flexible server or Azure Cosmos DB for PostgreSQL:** both offered managed Citus. Microsoft now recommends **elastic clusters** on flexible server for distributed PostgreSQL. So start new sharded designs there, and check the current docs for the status of Cosmos DB for PostgreSQL.
- **Flexible server or PostgreSQL on a VM:** use a VM only when you need superuser access or an extension the service does not allow.

**Worked example: too many connections, in numbers.** The numbers are illustrative, but the calculation shows the real problem:

| | Before | After |
|---|---|---|
| Learn API copies at busiest time | 40 | 40 |
| App pool size per copy | 100 (Npgsql's default maximum) | 10 |
| Connections the apps can open | Up to 4,000, straight to the server | Up to 400, to PgBouncer on 6432 |
| Server connections really used | Every one the apps opened, until `max_connections` refuses the rest | About 50, the `default_pool_size` example |
| What happens on scale-out | New copies fail to connect | New copies wait a short time in PgBouncer |

"4,000 connections," says Amit. "Then we need a much bigger server."

"How many of them work at the same moment?" asks Ritu.

About 50. The server never needed 4,000 connections. It needed 50 busy ones, lent out one transaction at a time.

> **Boundary check:** PgBouncer lets more clients connect. It does not add power. If all 50 server connections are busy with slow queries, clients wait in PgBouncer instead of failing at the server, so delay goes up. Read replicas do not help with writes either. They also copy a bit later, so a replica can be seconds behind the primary.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Version** | 18 | 18 for new servers. Upgrade 14 and older now (you can upgrade the major version in place; test first). |
| **Tier** | Burstable | General Purpose or Memory Optimized (needed for built-in PgBouncer). Elastic clusters for many customers' data split over nodes. |
| **Networking** | Private access | Either **private access** (inside your VNet, in a delegated subnet), or public access with a **Private Endpoint** and public network access off. You choose this at creation, so decide before you build. NAT Gateway StandardV2 is not supported on the delegated subnet. |
| **Identity** | Entra sign-in | **Microsoft Entra sign-in** with managed identities for apps. Turn off password sign-in once every client supports Entra. Each app gets only the rights it needs. |
| **Encryption** | Service-managed keys | Your own key (CMK) in Key Vault for regulated data. TLS 1.2 minimum (`require_secure_transport` on). |
| **Connections** | Direct on 5432 | **PgBouncer on 6432** with transaction pooling. Keep app pools small. Size `max_connections` for the tier. |
| **HA** | None | **Zone-redundant HA** (a standby in another zone) where the region supports it. Otherwise same-zone HA. |
| **Read scale and DR** | — | Read replicas for reports and as a disaster copy in another region. Geo-redundant backup storage. Write down the RPO and RTO, and practise making a replica the primary. |
| **Backup** | 7 days | PITR time set by policy (up to 35 days). Long-term copies through Azure Backup where rules need it (check the current docs). |
| **Maintenance** | Default | Your own maintenance window outside busy hours. Autovacuum (automatic clean-up) tuned for busy tables. |
| **Monitoring** | Metrics | Query Store for PostgreSQL and diagnostic logs to Log Analytics. Alerts on CPU, memory, connections, storage and replication lag (delay). Defender for Databases (open-source relational) on. |
| **Cost traps** | Burstable left in production | Memory Optimized that is too big. Read replicas that nobody queries. Storage auto-grow that nobody checks (storage cannot shrink). HA in dev. |

**Edge cases and exceptions:**

- **Entra tokens expire.** An access token lasts about an hour. Say you build the connection string once at start-up, with a token as the password. It works until the pool needs a new connection after that hour. Use the client library's feature that gets a new password or token regularly (Npgsql has one; check the docs for your version).
- **HA failover is a short outage.** When the standby takes over, open connections drop and the server name points to the new server. Apps that retry a failed transaction get through it. Apps that keep using a dead connection do not.
- **Storage only grows.** A one-time large data load can trigger auto-grow. Then you pay for the bigger disk forever. Set the storage size before big imports, and review auto-grow events.
- **Major upgrades check extensions.** An in-place upgrade from 14 to 18 fails, or leaves you stuck, if an extension you use is not available on 18. List your extensions and test the upgrade on a restored copy first.

#### Reference architecture

This is Horizon Learn's database after the connection problem was fixed.

- Container Apps copies connect through PgBouncer on 6432.
- A zone-redundant standby protects against losing a zone.
- A read replica in another region, UK South, serves reports and is the disaster copy.

Learn runs in both regions (Chapter 2), so its primary must be in one of them. It is in West Europe, because most paying learners are in Germany and the Netherlands, and Learn keeps EU learners' records in the EU. Learn's UK South copies read from the replica and send their writes to West Europe.

```mermaid
flowchart LR
    ACA["Azure Container Apps<br/>learn API, 4 to 40 replicas"] -->|"port 6432, Entra token"| PE["Private Endpoint<br/>postgres"]
    PE --> PGB["PgBouncer<br/>built in, transaction pooling"]
    PGB --> PRI["Azure Database for PostgreSQL<br/>flexible server 18, primary, zone 1"]
    PRI -->|"sync HA"| STBY["Standby<br/>zone 2"]
    PRI -->|"async replica"| RR["Azure Database for PostgreSQL<br/>read replica, UK South"]
    RPT["Azure Container Apps<br/>reporting jobs"] --> RR
    KV["Key Vault<br/>CMK"] -.-> PRI
    PRI -.-> LA["Log Analytics<br/>logs and Query Store"]
```

Horizon Learn will sign its first company customers who need their data kept separate. The plan for that is an elastic cluster with schema-based sharding, one schema per company customer:

```mermaid
flowchart TB
    APP["Azure Container Apps<br/>learn API"] -->|"DDL and queries, 5432"| CO["Coordinator node<br/>elastic cluster"]
    CO --> W1["Worker node 1<br/>tenant schemas A to F"]
    CO --> W2["Worker node 2<br/>tenant schemas G to M"]
    CO --> W3["Worker node 3<br/>added later, online rebalance"]
    W1 -.->|"shard moves"| W3
    W2 -.->|"shard moves"| W3
```

#### Configure it

```bash
RG=rg-horizon-learn-prod-weu
PG=psql-horizon-learn-prod-weu

# General Purpose, PostgreSQL 18, zone-redundant HA, Entra auth only
az postgres flexible-server create -g $RG -n $PG -l westeurope \
  --version 18 --tier GeneralPurpose --sku-name Standard_D4ds_v5 \
  --storage-size 256 --high-availability ZoneRedundant \
  --zone 1 --standby-zone 2 \
  --public-access Disabled \
  --microsoft-entra-auth Enabled --password-auth Disabled \
  --geo-redundant-backup Enabled --backup-retention 35

# Turn on built-in PgBouncer (transaction pooling is the default mode)
az postgres flexible-server parameter set -g $RG -s $PG --name pgbouncer.enabled --value true
az postgres flexible-server parameter set -g $RG -s $PG --name pgbouncer.default_pool_size --value 50

# Entra admin, then a cross-region read replica
az postgres flexible-server microsoft-entra-admin create -g $RG -s $PG \
  --display-name sg-horizon-pg-admins --object-id <group-object-id> --type Group
az postgres flexible-server replica create -g $RG --replica-name psql-horizon-learn-prod-uks \
  --source-server $PG --location uksouth
```

The names of the options for Entra and password sign-in have changed between CLI versions (older versions used `--active-directory-auth`). This shows the shape only, so check `az postgres flexible-server create --help` on your version. The pool size above is an **example**.

```bicep
resource pg 'Microsoft.DBforPostgreSQL/flexibleServers@2024-08-01' = {
  name: 'psql-horizon-learn-prod-weu'
  location: 'westeurope'
  sku: { name: 'Standard_D4ds_v5', tier: 'GeneralPurpose' }
  properties: {
    version: '18'
    storage: { storageSizeGB: 256, autoGrow: 'Enabled' }
    highAvailability: { mode: 'ZoneRedundant', standbyAvailabilityZone: '2' }
    availabilityZone: '1'
    backup: { backupRetentionDays: 35, geoRedundantBackup: 'Enabled' }
    network: { publicNetworkAccess: 'Disabled' }
    authConfig: { activeDirectoryAuth: 'Enabled', passwordAuth: 'Disabled', tenantId: subscription().tenantId }
  }
}

resource pgbouncer 'Microsoft.DBforPostgreSQL/flexibleServers/configurations@2024-08-01' = {
  parent: pg
  name: 'pgbouncer.enabled'
  properties: { value: 'true', source: 'user-override' }
}
```

This shows the shape only. Check the current API version. Whether version `'18'` is accepted depends on the API version you use.

This is an application connection string behind PgBouncer, with an Entra token as the password:

```plaintext
Host=psql-horizon-learn-prod-weu.postgres.database.azure.com;Port=6432;Database=learn;
Username=id-horizon-learn-api-prod-weu;SSL Mode=Require;Max Pool Size=10;
```

#### Field notes

**War story.** On the first day with PgBouncer, one feature breaks: course search. It ran `SET search_path` when the connection opened and relied on it for all later queries. With transaction pooling, the next transaction ran on a different server connection with the default path. Queries failed with "relation does not exist".

The fix was to write the schema name in each query (or set the path in each transaction). Nobody should have had to learn this in month 2. Now it is in the Learn team's PostgreSQL checklist, next to "connect to 6432, not 5432".

**Interview check.** *Your PostgreSQL server runs out of connections when the app scales out. What do you change?* In one line: put a pooler in front and make each copy's app pool smaller. The pooler is flexible server's built-in PgBouncer on port 6432, in transaction mode. First check that the app does not depend on session state.

> **Mini-challenge:** A UK learner finishes lesson 7. The UK South copy of the Learn API writes the progress to the West Europe primary. Then it reads the progress from the UK South read replica at once, and shows "lesson 6 complete". What happened, and what are two fixes?
>
> <details><summary>Answer</summary>
>
> This is replication lag (the replica is behind). The write went to the primary. The read went to a replica that had not received it yet. Two fixes:
>
> - return the new progress from the write call itself, so the page never reads it again; or
> - send this learner's reads to the primary for a few seconds after they write (a "read your own writes" flag in the session).
>
> PostgreSQL 19's `WAIT FOR LSN` will allow a third way later: the replica waits until it has received a given write. But 19 is only in preview.
>
> </details>

> 🔗 **Deep dive:** for PgBouncer's modes and their traps, see [PgBouncer: pool modes and how transaction pooling works](#db-postgres-scale/h-pgbouncer-pool-modes-and-how-transaction-pooling-works) and [Transaction pooling pitfalls: session state doesn't travel](#db-postgres-scale/h-transaction-pooling-pitfalls-session-state-doesn-t-travel). For sharding, see [Elastic clusters: when one server isn't enough](#db-postgres-scale/h-elastic-clusters-when-one-server-isn-t-enough). For read replicas, see [Read replicas: take the reading elsewhere](#db-postgres-scale/h-read-replicas-take-the-reading-elsewhere). For vacuum, bloat and MVCC (keeping old row versions), see [Ch 5 · PostgreSQL MVCC and vacuuming](#db-postgres-mvcc).

### Azure Database for MySQL flexible server

#### What it is and the problem it solves

**In plain English:** MySQL flexible server is the MySQL version of the PostgreSQL service. It works the same way with a different database. It is here because some software runs only on MySQL.

Azure Database for MySQL **flexible server** is community MySQL as a managed service. It works like the PostgreSQL service. You choose the version, tier, HA mode, maintenance window and network model. Microsoft patches, backs up and monitors.

The older **Single Server** option has been retired, so flexible server is the only choice. This track's source facts do not cover MySQL in detail. So treat the details below as a first guide, and **check the current docs** for supported versions, tier names and limits.

**The everyday analogy:** the same managed garden as PostgreSQL, on the next plot, for gardeners who grow a different plant. Where this comparison stops working: the club looks after both plots equally. But HorizonCloud's own gardeners know only one plant well. That is why MySQL is an exception, not a second default.

It solves one problem well: running applications that **require MySQL**, such as many ready-made CMS, online shop and LAMP-stack (Linux, Apache, MySQL, PHP) products. You do not need to run your own MySQL servers.

#### When to use it and when not

Use it when an application **requires** MySQL, as the agency's blog CMS does, or when a team is moving an existing MySQL system.

Do not use it for new applications that can choose any database. HorizonCloud's standard says new open-source relational work uses **PostgreSQL** by default. MySQL is allowed as an exception, and the exception is written down.

"It's only a blog," says Amit. "Why does it need a written exception?"

"Because my team gets the call when it stops," says Ritu. "And we know one open-source database very well, not two a little."

**Worked example: launch day, with and without the cache.** A newspaper mentions the blog. The numbers are illustrative: 30,000 page views in the first hour.

| Point | Without Front Door caching | With public pages cached for five minutes (95% cache hits) |
|---|---|---|
| Pages the CMS builds | Every view | About 1,500 |
| Database queries in the hour | 360,000 (a dozen per page) on a Burstable server | About 18,000 |

The readers are the same, and the database does a twentieth of the work.

> **Boundary check:** edge caching helps only with pages that are the same for every reader. Signed-in editor screens, comment posts and site search still reach the database on every request. So the tier must handle those even with a perfect cache. Also, the managed service limits some rights, so a CMS plugin that expects full control of the server may not install.

#### Production configuration checklist

| Area | Production guidance (check the current docs for names and limits) |
|---|---|
| **Version and tier** | A current long-term version. Burstable for dev. General Purpose or Business Critical for production. |
| **Networking** | Private access (inside your VNet), or a Private Endpoint with public access off. |
| **Identity** | Microsoft Entra sign-in with managed identities where the app supports it. Otherwise a password in Key Vault, changed regularly. |
| **HA and DR** | Zone-redundant HA. A read replica in another region or geo-redundant backup for DR. |
| **Backup** | PITR time set by policy. |
| **Monitoring** | Slow query and audit logs to Log Analytics. Defender for Databases (open-source relational). |
| **Cost traps** | Business Critical for a blog. Replicas that nobody reads. Storage auto-grow that nobody checks. |

**Edge cases and exceptions:**

- **Plugins that need extra rights.** Some CMS plugins expect `SUPER` or server-wide settings that a managed service does not give. Check the plugin list against the service's limits before the agency builds on it.
- **Version upgrades follow the CMS.** Moving MySQL to a newer major version is safe only when the CMS supports it. Check the vendor's support list first, then test on a restored copy.
- **Clearing the cache after a correction.** An article fixed in the CMS still shows the old text at the edge until the cache expires. The agency's publish step should clear (purge) the changed pages.

#### Reference architecture

```mermaid
flowchart LR
    U["Users<br/>blog readers"] --> AFD["Azure Front Door<br/>cache and WAF"]
    AFD --> APP["App Service<br/>blog CMS"]
    APP -->|"VNet integration"| MY["Azure Database for MySQL<br/>flexible server, zone-redundant HA"]
    APP --> BL["Blob Storage<br/>media"]
    KV["Key Vault<br/>CMS secrets"] -.-> APP
```

#### Configure it

This shows the shape only. Check the current CLI for supported versions and tier names.

```bash
# vnet-horizon-blog-prod-weu is 10.55.0.0/24 in the address plan (Chapter 2); snet-mysql is a delegated 10.55.0.0/27
az mysql flexible-server create -g rg-horizon-blog-prod-weu -n mysql-horizon-blog-prod-weu \
  -l westeurope --tier GeneralPurpose --sku-name Standard_D2ds_v4 \
  --version 8.4 --high-availability ZoneRedundant \
  --vnet vnet-horizon-blog-prod-weu --subnet snet-mysql
```

```bicep
resource mysql 'Microsoft.DBforMySQL/flexibleServers@2023-12-30' = {
  name: 'mysql-horizon-blog-prod-weu'
  location: 'westeurope'
  sku: { name: 'Standard_D2ds_v4', tier: 'GeneralPurpose' }
  properties: {
    version: '8.4'   // shape only — check supported versions
    highAvailability: { mode: 'ZoneRedundant' }
    network: { delegatedSubnetResourceId: mysqlSubnetId }
  }
}

param mysqlSubnetId string
```

#### Field notes

**War story.** The agency first runs the CMS database on a Burstable server "because it is only a blog". A newspaper mention brings traffic on launch day. It uses all the CPU credits within an hour, and pages load very slowly.

Putting **Azure Front Door caching** in front of the CMS helps more than any database upgrade, because most blog pages are the same for every reader. The database moves to General Purpose anyway. But the lesson is about the layer above it.

**Interview check.** *When would you pick MySQL flexible server instead of PostgreSQL flexible server for a new app?* In one line: when the application or its vendor requires MySQL. Otherwise, use one open-source database that your platform team supports well.

> 🔗 **Deep dive:** the Database Internals track has no page only about MySQL. But it explains the shadow-table method used by MySQL's online schema change tools in [Shadow tables: when the shape changes too much](#db-schema-migrations/h-shadow-tables-when-the-shape-changes-too-much). Front Door caching is in [Chapter 2](#azs-networking).

## NoSQL

Azure Cosmos DB stores documents and spreads them by a key that you choose.

### Azure Cosmos DB

#### What it is and the problem it solves

**In plain English:** Cosmos DB stores JSON documents. It spreads them over many machines by a key you choose, and copies them to any regions you like. It charges for every read and write in a unit called request units.

Azure Cosmos DB is a **globally distributed, multi-model** database service (it works around the world and offers several data styles).

- You store items (JSON documents, in the main API) in **containers**.
- You spread them across **partitions** by a key you choose.
- You copy the whole account to as many Azure regions as you like.

Reads and writes by key come back in a few milliseconds. Capacity is measured and sold in **request units (RU)**.

**The everyday analogy:** a chain of identical post office sorting rooms, one in every city you serve. Every parcel has an address label (the partition key). Each room knows exactly which shelf holds which address, so finding a parcel by its label is instant. To "find every parcel with a blue jumper", you must open every shelf in every room. That is slow and expensive. Cosmos DB rewards you for knowing the label.

Where this comparison stops working: a real sorting room could split one very big address across two shelves. Cosmos DB cannot split a logical partition. That is why one huge customer needs a key with several levels, not a bigger room.

**APIs.** Cosmos DB offers several APIs on top of its storage engine, so you can use a familiar protocol:

| API | What it is for |
|---|---|
| **NoSQL** | The main API: JSON items, a query language like SQL, and the newest features first (vector search, full-text and hybrid search, hierarchical partition keys, change feed modes). The default for new work. |
| **MongoDB** (RU-based) | The MongoDB protocol on the Cosmos DB engine and RU model, for apps already written for MongoDB. |
| **MongoDB vCore** | A separate MongoDB-compatible service, priced by vCore, sold in the Cosmos DB family. Microsoft has been renaming it, so check the current docs for its name and status. |
| **Apache Cassandra** | The Cassandra query language on Cosmos DB, for Cassandra apps. |
| **Apache Gremlin** | Graph queries (following links between items). |
| **Table** | The Table Storage API, with Cosmos DB's indexing and global copies (see Chapter 3). |
| **PostgreSQL** | PostgreSQL spread over many nodes (Citus). For new sharded PostgreSQL, Microsoft points to **elastic clusters** on PostgreSQL flexible server. Check the current docs. |

You choose the API **once**, when you create the account. Use NoSQL unless you are moving an existing MongoDB, Cassandra or Gremlin application.

**Request units and capacity models.** Every operation costs RUs. A point read of a 1 KB item by its ID and partition key costs about 1 RU. Writes, queries and bigger items cost more. You can pay for RUs in three ways:

- **Provisioned manual.** You set RU/s on a container or a shared database. Easy to predict, and cheapest for steady load.
- **Provisioned autoscale.** You set a **maximum** RU/s. Cosmos DB scales at once between 10% of that maximum and the maximum. For each hour you pay for the highest point. Good for busy work with sudden peaks. **Dynamic scaling** (GA 2024-09-25) scales each region and each physical partition on its own, so a quiet one does not pay for a busy one.
- **Serverless.** You pay for the RUs you use and for storage, and you set up nothing. Good for dev, test and light work that comes and goes. Serverless has tighter limits than provisioned (for example on regions and storage per container). Check the current docs for the numbers.

Two newer features work only with provisioned throughput:

- **Burst capacity** (GA 2023-05-23) lets a partition use capacity it did not use earlier, to handle short peaks. It costs nothing extra and is **not guaranteed**. Not available on serverless.
- **Priority-based execution** (GA November 2025) lets you mark requests as low priority. When a partition is short of RUs, low-priority requests are slowed first. Use it so a night data job cannot slow checkout. Not available on serverless.

**Partitions and limits.** This part decides whether a Cosmos DB design can grow:

| Limit | Value |
|---|---|
| **Logical partition** (all items with one partition key value) | **20 GB** of storage, and in practice **10,000 RU/s** |
| **Physical partition** (the unit Cosmos DB places on servers) | Up to **10,000 RU/s** and **50 GB** |
| **Hierarchical partition keys** (keys with levels) | Up to **3 levels**, set when you create the container (GA 2023-05-23) |

A logical partition can never be split. If one customer, user or device can pass 20 GB or needs more than about 10,000 RU/s, the key is wrong. **Hierarchical partition keys** fix this.

With a key of `/tenantId` then `/learnerId`, one large customer spreads over many physical partitions. Queries that name the customer still go only to that customer's partitions. For example, "what did this learner do yesterday?" goes to one partition. "Who finished lesson 7 this week?", without a customer in it, asks all of them.

Since 2026-06-02, **changing a container's partition key** is GA. So a wrong key no longer means building everything again. It is still a data migration, so treat it as a project, not a setting.

The partitioning documents also describe **global secondary indexes** as an option for queries on other fields. Their GA status is not confirmed, so check the current docs.

**Consistency** (how up to date your reads are). Cosmos DB offers five levels, from strongest to weakest: **Strong**, **Bounded staleness**, **Session** (the default), **Consistent prefix** and **Eventual**. With Session, each client always sees its own writes. For example, you send a chat message, and it's in your list at once. Another reader may see it a moment later. Most applications expect this, and it is cheap.

**Multi-region writes.** By default, an account has one write region and any number of read regions. With **multi-region writes**, every region accepts writes. So users write to the nearest region, and losing a region does not stop writes.

The price is **conflicts**: two regions can change the same item at almost the same time. For example, somebody changes their profile name on a laptop in London and on a phone in Paris, in the same second. By default, Cosmos DB keeps the **last writer wins** version, using a time field. You can also write your own rule. **Strong consistency is not available** with multi-region writes.

**Other features to know:**

- **Change feed**: a saved list of changes for each container, in order. **Latest version** mode is the default. **All versions and deletes** mode (GA for NoSQL on 2026-06-02) also records changes in between and deletes. It needs **continuous backup**, and you can read changes only within the backup period.
- **Vector search** with the **DiskANN** index (GA November 2024), and **full-text (BM25)** and **hybrid search (RRF)** (GA May 2025). So an AI application can search its live data without a separate store.
- **Continuous backup** with point-in-time restore, or backup at set times.

#### When to use it and when not

Use Azure Cosmos DB when:

- you mostly read **by key** or inside one partition, at large and growing scale;
- you need **low delay in several regions**, or writes that keep working when a region fails;
- the data naturally looks like **documents**, such as user profiles, shopping carts, activity events, chat history, sensor data and product lists;
- you want the **change feed** to update other views, search indexes or events;
- an AI feature needs **vector and hybrid search** next to the live data.

Do not use it when:

- the work is **relational**: many joins, transactions over many entities in different partitions, one-off reports. Use **Azure SQL** or **PostgreSQL**;
- most queries **cross partitions**, filtering on fields that are not the key. You pay to search every partition, every time;
- there is little data and the team knows SQL. A relational database with a JSON column is simpler and cheaper;
- you need strict serialisable transactions (as if one at a time) across all data. Cosmos DB transactions work only inside one logical partition.

**Compare the similar services.**

- **Cosmos DB or Table Storage:** the same key-value idea. Cosmos DB adds an index on every property, global copies and SLAs, at a higher cost.
- **Cosmos DB or PostgreSQL with `jsonb`:** Postgres gives you JSON plus joins and transactions in one region. Cosmos DB gives you easy scaling and writes in several regions, designed around keys.
- **Cosmos DB or Azure Managed Redis:** Redis is a cache in memory for values you can build again. Cosmos DB is the permanent main source of truth.

**HorizonCloud's design for Horizon Insights.** Nisha's AI assistant stores two things for each learner:

- activity events (lesson started, quiz answered);
- chat messages with the assistant.

Each learner belongs to a **tenant** (customer group): a company customer, or the consumer tenant for single learners. One company customer has 40,000 learners. Their history could pass 20 GB under one `tenantId` value. So the container uses a **hierarchical key** of `/tenantId` then `/learnerId`.

The assistant's main query, "this learner's recent history", names both levels and goes to one partition. A report for a whole tenant names only the first level, and goes only to that tenant's partitions.

The account runs in **West Europe and UK South** with **multi-region writes**. So UK learners write to UK South and EU learners to West Europe. Chat messages are only added, never changed, and have unique IDs, so they almost never conflict.

Each learner has one item that changes, a "progress summary". It uses last writer wins on `_ts` (the time field). The team agreed this is fine, because the summary is calculated again every hour anyway.

**Worked example: what one question and answer costs.** A learner asks the assistant a question. The numbers are illustrative. Measure your own with the `x-ms-request-charge` response header.

| Step | Operation | Approximate cost |
|---|---|---|
| Load the progress summary | Point read by ID and full key, about 1 KB | 1 RU |
| Load the last 20 messages | Query inside one learner's partition | A few RU |
| Save the learner's message | Insert, about 2 KB, with `turnText` not indexed | About 10 RU |
| Save the assistant's reply | Insert, about 2 KB | About 10 RU |

So one question and answer costs about 25 RU. Say the busiest time has 400 of them a second (illustrative). That is 10,000 RU/s.

So the autoscale maximum is set to 20,000. This leaves room for the job that reads the change feed, and for sudden peaks. Autoscale bills each hour for the highest level it actually reached, never less than 10% of the maximum.

"So we pay for 20,000 all night?" asks Ashok.

"No. In a quiet hour, we pay for 2,000," says Nisha. "But never for zero. That's why the maximum shouldn't be a wish."

> **Boundary check:** the few-millisecond promise is only for point reads and writes in your local region. Queries across partitions, large items and stronger consistency across regions cost more RUs and more time. Transactions (through stored procedures or transactional batch) cover only items in one logical partition. There is no transaction across two learners.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **API** | NoSQL | NoSQL, unless you move a MongoDB, Cassandra or Gremlin app. |
| **Capacity** | **Serverless** | **Autoscale** with a maximum set from load tests. Manual provisioned for flat, steady load. Priority-based execution for background jobs. Burst capacity is a bonus, never a plan. |
| **Partition key** | Same as production | Chosen from the most common queries. Hierarchical where one first-level value can pass 20 GB or 10,000 RU/s. Checked with RU measurements per partition before launch. |
| **Indexing** | Default (all paths) | Do not index large fields you never filter on. Composite indexes (on several fields) for multi-field `ORDER BY`. Vector and full-text indexes only where used. |
| **Networking** | Private Endpoint | A Private Endpoint in each region (`Sql` sub-resource for NoSQL). `publicNetworkAccess: Disabled`. |
| **Identity** | Entra RBAC | `disableLocalAuth: true` (no account keys). **Cosmos DB Built-in Data Reader/Contributor** data roles for managed identities. Management rights are separate. |
| **Encryption** | Service-managed keys | Your own key (CMK) for regulated data. TLS 1.2. |
| **Regions and HA** | One region | Availability zones in each region. A second region for reads, or with **multi-region writes**. Service-managed failover on. A clear rule for conflicts. |
| **Consistency** | Session | Session for most apps. Bounded staleness if you need a stated maximum delay between regions. Strong only with one write region and a clear reason. |
| **Backup** | Periodic | **Continuous** (7, 30 or 35 days) for point-in-time restore. Needed for the all-versions-and-deletes change feed. |
| **Monitoring** | Metrics | Diagnostic logs to Log Analytics (a table per resource type). Alerts on the **429 rate** (too many requests), normalised RU use per partition, delay and availability. |
| **Cost traps** | Provisioned dev containers | Queries across partitions. Indexing every field on containers with many writes. Multi-region writes in regions you do not need (each region adds its RU/s and storage). Autoscale maximums that are too high. Separate throughput on dozens of tiny containers (use shared database throughput). |

**Edge cases and exceptions:**

- **Items have a size limit (2 MB).** A design that adds every chat message to one "conversation" document grows until writes fail. Each addition also rewrites the whole item. Store one item per message.
- **Session consistency works per client session.** The SDK client that wrote can read its own write. The next request for the same learner may reach a different copy of the API. It can read an old version, unless you pass the session token along. Return the token to the caller, or read from the write response.
- **Old history should expire by itself.** Set a TTL (time to live) on chat messages instead of running a delete job every night. Expiry runs in the background on unused capacity, without a sudden cost of delete RUs.
- **Update in one region, delete in another.** With multi-region writes, updating and deleting the same item at the same time is also a conflict. Last writer wins may bring the item back, or remove it, when you do not expect it. Where this matters, use your own rule, or avoid deletes (use a status field plus TTL).

#### Reference architecture

```mermaid
flowchart LR
    subgraph uks["UK South"]
        AIA1["App Service<br/>assistant, UK learners"]
        COS1["Azure Cosmos DB<br/>write region, zone redundant"]
        PE1["Private Endpoint<br/>Sql"]
    end
    subgraph weu["West Europe"]
        AIA2["App Service<br/>assistant, EU learners"]
        COS2["Azure Cosmos DB<br/>write region, zone redundant"]
        PE2["Private Endpoint<br/>Sql"]
    end
    AIA1 --> PE1 --> COS1
    AIA2 --> PE2 --> COS2
    COS1 <-->|"multi-region writes<br/>last writer wins"| COS2
    COS2 -->|"change feed"| FN["Azure Functions<br/>progress summary projector"]
    FN --> COS2
    ENTRA["Microsoft Entra ID<br/>data-plane RBAC, no keys"] -.-> COS1
    ENTRA -.-> COS2
```

This shows how the hierarchical key sends the assistant's two main queries:

```mermaid
flowchart TB
    Q1["Query: one learner's history<br/>tenantId and learnerId"] --> P1["One logical partition<br/>single physical partition"]
    Q2["Query: tenant-wide report<br/>tenantId only"] --> P2["Only that tenant's<br/>physical partitions"]
    Q3["Query: filter on topic<br/>no key"] --> P3["Every physical partition<br/>fan-out, avoid"]
```

#### Configure it

```bash
RG=rg-horizon-insights-prod-uks
ACC=cosmos-horizon-insights-prod

# Account: NoSQL, two write regions with zones, Session consistency, continuous backup
az cosmosdb create -g $RG -n $ACC \
  --locations regionName=uksouth failoverPriority=0 isZoneRedundant=true \
  --locations regionName=westeurope failoverPriority=1 isZoneRedundant=true \
  --enable-multiple-write-locations true \
  --default-consistency-level Session \
  --backup-policy-type Continuous --continuous-tier Continuous30Days \
  --public-network-access Disabled

az cosmosdb sql database create -g $RG -a $ACC -n insights

# Container with a hierarchical partition key and autoscale (shape only — check the current CLI)
az cosmosdb sql container create -g $RG -a $ACC -d insights -n history \
  --partition-key-path "/tenantId" "/learnerId" --partition-key-kind MultiHash --partition-key-version 2 \
  --max-throughput 20000

# Data-plane role: Cosmos DB Built-in Data Contributor for the assistant's managed identity
az cosmosdb sql role assignment create -g $RG -a $ACC \
  --role-definition-id 00000000-0000-0000-0000-000000000002 \
  --principal-id <assistant-mi-object-id> \
  --scope "/"
```

The autoscale maximum of 20,000 RU/s is an **example**. Set it from a load test.

```bicep
resource acc 'Microsoft.DocumentDB/databaseAccounts@2024-05-15' = {
  name: 'cosmos-horizon-insights-prod'
  location: 'uksouth'
  kind: 'GlobalDocumentDB'
  properties: {
    databaseAccountOfferType: 'Standard'
    locations: [
      { locationName: 'uksouth', failoverPriority: 0, isZoneRedundant: true }
      { locationName: 'westeurope', failoverPriority: 1, isZoneRedundant: true }
    ]
    enableMultipleWriteLocations: true
    consistencyPolicy: { defaultConsistencyLevel: 'Session' }
    disableLocalAuth: true
    publicNetworkAccess: 'Disabled'
    minimalTlsVersion: 'Tls12'
    backupPolicy: { type: 'Continuous', continuousModeProperties: { tier: 'Continuous30Days' } }
  }
}

resource db 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases@2024-05-15' = {
  parent: acc
  name: 'insights'
  properties: { resource: { id: 'insights' } }
}

resource history 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-05-15' = {
  parent: db
  name: 'history'
  properties: {
    resource: {
      id: 'history'
      partitionKey: { paths: [ '/tenantId', '/learnerId' ], kind: 'MultiHash', version: 2 }
      conflictResolutionPolicy: { mode: 'LastWriterWins', conflictResolutionPath: '/_ts' }
      indexingPolicy: {
        indexingMode: 'consistent'
        includedPaths: [ { path: '/*' } ]
        excludedPaths: [ { path: '/turnText/?' }, { path: '/"_etag"/?' } ]
      }
    }
    options: { autoscaleSettings: { maxThroughput: 20000 } }
  }
}
```

This shows the shape only. Check the current API version. Vector embedding and full-text policies need a newer API version than shown, so they are left out here.

#### Field notes

**War story.** In the first load test, the assistant's container returns HTTP **429** (too many requests) when it uses only 30% of its total RU/s.

The first version used only `/tenantId` as the partition key. In the load test, as in real life, one company customer made half the traffic. All its writes went to one logical partition.

That partition cannot use more than about 10,000 RU/s, however much the container has. The RU measurement per partition showed one partition at 100% and the others almost idle.

They moved to the hierarchical key `/tenantId` then `/learnerId`. This spread the customer across partitions, and the 429 errors stopped at the same total RU/s. The first choice looked sensible on a whiteboard. The per-partition measurement is now on the launch checklist.

**Interview check.** *Total RU/s use is low, but you see 429 errors. What is wrong?* In one line: a hot partition. One partition key value takes more than its share and is capped at about 10,000 RU/s. Fix the key (hierarchical or synthetic, meaning built from several values). Do not just add RU/s.

> **Mini-challenge:** Nisha suggests a simpler key: only `/learnerId`, because every learner is unique. What gets better, and what gets worse?
>
> <details><summary>Answer</summary>
>
> Writes and the assistant's main query get better, or at least stay very good. Learners spread evenly, and "this learner's history" still goes to one partition.
>
> The report for a whole tenant gets worse. The key has no tenant, so "every learner in tenant X" must ask every physical partition and pay RUs on all of them. The cost grows with the whole account, not with that tenant.
>
> The hierarchical key `/tenantId` then `/learnerId` gives both. Learner queries reach one partition. Tenant queries reach only that tenant's partitions. A big tenant still spreads.
>
> </details>

> 🔗 **Deep dive:** for partition design, RU calculations and hot partitions, see [Ch 7 · Cosmos DB partitioning and RU economics](#db-cosmos-partitioning). Read especially [Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys) and [Throughput modes: manual, autoscale and serverless](#db-cosmos-partitioning/h-throughput-modes-manual-autoscale-and-serverless). For consistency and the change feed, see [Consistency levels in depth](#db-cosmos-modeling/h-consistency-levels-in-depth) and [The change feed: a container's own event log](#db-cosmos-modeling/h-the-change-feed-a-container-s-own-event-log). For the hot partition interview answer, see [Q32](#db-interview-tier2/h-q32-total-ru-usage-is-low-but-you-re-getting-429s-how-do-you-find-and-fix-a-hot-partition). For writes in several regions, see [Q55](#db-interview-tier3/h-q55-shopscale-opens-in-europe-and-the-us-design-the-multi-region-write-strategy-for-carts-catalogue-orders-and-the-ledger).

## Caching

Sometimes the best help for a database is to ask it less often.

### Azure Managed Redis

#### What it is and the problem it solves

**In plain English:** Redis is a very fast memory that all copies of your app share. You keep values there so you do not fetch them from a slower database again and again. You accept that they can disappear.

**Azure Managed Redis** is Microsoft's current managed Redis service, built on Redis Enterprise software. It keeps data in memory (or, on one tier, in memory plus NVMe flash disk). It answers simple requests in well under a millisecond.

Applications use it as a **cache** in front of slower databases. They also use it as a fast shared store for several things. These are **sessions**, **request-limit counters**, **leaderboards** and **distributed locks** (one lock shared by many servers). With the search module, they also use it for **vector** and **semantic caches**.

**The everyday analogy:** sticky notes on your screen. The filing cabinet (your database) holds the truth. But you keep the ten numbers you need every minute on sticky notes in front of you. If a note falls off, you look it up again. Nothing breaks; it is just slower for a moment.

Where this comparison stops working: your sticky notes are only yours. A shared cache is a wall of notes that the whole office reads. So one wrong note misleads everyone at once, until it expires or someone removes it.

**The retirement you must plan for.** HorizonCloud, like many companies, started on the older service, **Azure Cache for Redis**. It is being retired:

| Azure Cache for Redis tier | Retires | Disabled from |
|---|---|---|
| **Enterprise** and **Enterprise Flash** | **2027-03-31** | 2027-04-01 |
| **Basic**, **Standard** and **Premium** | **2028-09-30** | 2028-10-01 |

Some reports say new caches will be blocked for existing customers from 2026-10-01. The main retirement page does not confirm this. So check the retirement FAQ before you plan to create any new Azure Cache for Redis instance. HorizonCloud's rule is simple: **no new Azure Cache for Redis; move existing caches to Azure Managed Redis.**

```mermaid
timeline
    title Azure Cache for Redis retirement and the HorizonCloud plan
    Month 5 : Retirement notice reviewed : Azure Managed Redis becomes the standard
    Month 6 : Sessions and catalogue cache move to Azure Managed Redis
    Month 7 : Semantic cache for the Insights assistant goes live
    2027-03-31 : Enterprise and Enterprise Flash retire
    2028-09-30 : Basic, Standard and Premium retire
    2028-10-01 : Remaining Azure Cache for Redis instances disabled
```

**Tiers.** Azure Managed Redis sizes are grouped by how much memory they have for each vCPU:

| Tier | Memory to vCPU | Good for |
|---|---|---|
| **Memory Optimized** | 8:1 | Large data with medium traffic, such as session stores and big product lists |
| **Balanced** | 4:1 | Most caching work. The sensible default |
| **Compute Optimized** | 2:1 | Many operations on smaller data, such as request limits and busy counters |
| **Flash Optimized** (GA for A250 to A1500) | RAM plus NVMe | Very large data at lower cost per GB, where some keys can live on flash disk |

**Vector search and Flash Optimized.**

- Vector search (through the RediSearch module) is available on the in-memory tiers.
- APIM's (API Management's) AI gateway uses Azure Managed Redis (or another cache that works with RediSearch) behind its **semantic cache** policies.
- **Flash Optimized has no vector search.** It keeps part of the data on flash disk. Do not put a vector index or semantic cache there.

"But Flash costs less per gigabyte," says Ashok. "Let's put the semantic cache there."

"Then it's a cheap place where my cache can't search," says Nisha.

Preview features change, so check the current docs before you plan. HorizonCloud's standard puts every vector and semantic cache workload on **Memory Optimized**, **Balanced** or **Compute Optimized**.

Other things to know:

- **High availability** (a copy of each shard, or data slice) is on by default. You can turn it off for dev and test caches, never in production.
- **Clustering.** Data is split across the instance's vCPUs. With the **OSS cluster** policy, clients must understand clusters and talk to shards directly (fastest). With the **Enterprise** policy, a proxy (middle server) gives one address (simplest for older clients). Check the current docs for a non-clustered option on small sizes.
- **Modules** (add-ons): RediSearch (search and vectors), RedisJSON, RedisTimeSeries and RedisBloom. Support depends on the tier.
- **Active geo-replication** links caches in several regions into one data set that all regions can write.
- **Persistence** (RDB snapshots or AOF, a log of writes) can save data to disk for faster recovery. A cache is still not a database.
- **Microsoft Entra ID sign-in** lets apps connect with managed identities, so you can turn off access keys.
- Clients connect over TLS on port **10000**, not the 6380 of Azure Cache for Redis. Check the current docs, and update firewall rules and connection strings when you move.

#### When to use it and when not

Use Azure Managed Redis when:

- work that mostly reads hits the same data again and again (product pages, course details, feature flags);
- you need a fast store **shared** by many app copies: sessions, request limits, distributed locks, short-lived idempotency keys;
- you need a **semantic cache** for an LLM (large language model) application, through APIM's `llm-semantic-cache-lookup` and `llm-semantic-cache-store` policies or your own code;
- you need **leaderboards**, counters or publish-subscribe messages in under a millisecond.

Do not use it when:

- the data is the **system of record**. A cache can lose data during failover or when it removes old items (eviction). Persistence makes the risk smaller but does not remove it. Keep the truth in SQL, PostgreSQL or Cosmos DB;
- no data is read twice (every request asks for something new). A cache that answers only 2% of requests is a cost, not a speed-up;
- you need complex queries over the cached data. That is a database's job;
- you would put **vector search** on **Flash Optimized**.

**Compare the similar services.**

- **Azure Managed Redis or Azure Cache for Redis:** the first is the future; the second is being retired.
- **Redis or Cosmos DB:** Cosmos DB keeps data safely and around the world, with reads of a few milliseconds. Redis is in memory and takes under a millisecond, but holds data you can build again.
- **Redis or a cache inside your app process:** the in-process cache is fastest and free, but not shared. So it cannot hold sessions or request limits across copies.

Many designs use both: a small in-process cache for very busy keys, in front of Redis.

**Worked example: the product list cache on sale day.** These illustrative numbers come from a practice run for the summer sale:

1. The Shop's copies get 2,000 product page requests a second.
2. The API uses cache-aside: look up `product:{sku}` in Redis. If it is not there, read SQL, then store the result with a five-minute TTL.
3. With a 95% hit ratio (share of requests found in the cache), Azure SQL Database gets about 100 product reads a second instead of 2,000. That free capacity keeps checkout writes fast.
4. When a seller changes a price, the API saves it in SQL and then deletes that product's key. So the next read gets the new price. The TTL is the safety net if a delete is ever lost.

> **Boundary check:** a cache only speeds up reads that repeat. It does nothing while empty ("cold"). After a failover, a flush (emptying) or a migration, the full load hits the database at once. A cache never makes old data correct either. You choose how old each kind of data may be. Price data gets a shorter time than a course description.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Tier** | Smallest Balanced size, HA off | Balanced for general caching. Memory Optimized for large session stores. Compute Optimized for very many operations. **Never Flash Optimized for vector or semantic caches.** HA on. |
| **Clustering** | OSS cluster | OSS cluster policy with a client that understands clusters (StackExchange.Redis and most modern clients). Enterprise policy only for clients that cannot handle clusters. |
| **Networking** | Private Endpoint | Private Endpoint. Public network access off. Firewall and NSG rules updated for port 10000. |
| **Identity** | Entra ID | **Microsoft Entra ID sign-in** with managed identities. **Access keys off.** Access rules for each app. |
| **Encryption** | TLS | TLS only. Your own key (CMK) for regulated data where supported. |
| **HA and DR** | — | Zone redundancy where the region supports it. Active geo-replication only when a second region must see the same cached data (sessions for websites running in two regions at once). |
| **Data safety** | — | A TTL on every key. An eviction policy (rule for removing items) chosen on purpose (`volatile-lru` or `allkeys-lru`). Persistence only where starting with an empty cache would cause harm. |
| **Migration** | — | Create a new Azure Managed Redis next to the old cache. Switch apps through settings. Let the cache fill, or load it first. For sessions, accept that users sign in again once, or read both caches for one session lifetime. |
| **Monitoring** | Metrics | Alerts on memory use, server load, evictions, connected clients and hit ratio. Diagnostic logs to Log Analytics. |
| **Cost traps** | HA left on in dev | A size that is too big "for spare room" (you can scale up while running). Keys with no TTL that grow forever. Active geo-replication where one regional cache is enough. Paying for the old and new services at the same time for months. |

**Edge cases and exceptions:**

- **The stampede.** When a busy key expires, every app copy misses at once, and all rush to the database. Add small random differences to TTLs, refresh busy keys early, or let one caller rebuild while the others wait. The methods are in [the cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd).
- **Multi-key commands on a cluster.** With the OSS cluster policy, one command that uses keys in different hash slots (data groups) fails with a `CROSSSLOT` error. Keep keys used together in one slot with a hash tag, such as `{cart:123}:items` and `{cart:123}:total`.
- **With NoEviction, a full cache is an error.** The semantic cache uses `NoEviction` for RediSearch. So when memory is full, writes fail; old entries do not leave. Put a TTL on every saved answer, and alert on memory well before 100%.
- **One giant key lives on one shard.** A single huge hash or list cannot be spread. Its shard is very busy while others do nothing. Split big values by ID range or date.

#### Reference architecture

```mermaid
flowchart LR
    SAPI["Azure Container Apps<br/>shop API"] --> PE["Private Endpoint<br/>redisEnterprise"]
    LAPI["Azure Container Apps<br/>learn API"] --> PE
    PE --> AMR1["Azure Managed Redis<br/>Balanced, HA, zone redundant<br/>sessions and catalogue"]
    AIA["App Service<br/>Insights assistant"] --> APIM["API Management<br/>AI gateway policies"]
    APIM -->|"semantic cache lookup and store"| AMR2["Azure Managed Redis<br/>Balanced, RediSearch<br/>semantic cache"]
    APIM --> AOAI["Azure OpenAI<br/>in Microsoft Foundry"]
    SAPI -.->|"cache miss"| SQL["Azure SQL Database<br/>orders and catalogue"]
    ENTRA["Microsoft Entra ID<br/>access keys disabled"] -.-> AMR1
    ENTRA -.-> AMR2
```

There are two Redis instances, on purpose. The session and product list cache differs from the semantic cache in eviction policy, size and what breaks if it fails. If you mix them, many saved prompts can push out every learner's session.

They are also in different regions, on purpose:

- The session and product list cache, `amr-horizon-cache-prod-uks`, is in UK South, next to the APIs that read it on every request.
- The semantic cache, `amr-horizon-semcache-prod-weu`, is in West Europe, next to the Foundry resource from [Chapter 8](#azs-ai-data). So saved prompts and answers stay in the same EU data zone as the model calls they replace.

#### Configure it

Azure Managed Redis uses the `Microsoft.Cache/redisEnterprise` resource type and the `az redisenterprise` CLI. The SKU names, the access keys property and the Entra access policy resources are recent. This shows the shape only, so check the current API version and CLI before you run them.

```bash
RG=rg-horizon-shared-prod-weu

# Balanced tier, HA on, zone redundant, OSS clustering, RediSearch for vectors
az redisenterprise create -g $RG -n amr-horizon-semcache-prod-weu -l westeurope \
  --sku Balanced_B10 --zones 1 2 3 \
  --clustering-policy OSSCluster --client-protocol Encrypted \
  --modules name=RediSearch \
  --eviction-policy NoEviction \
  --public-network-access Disabled

# Disable access keys so only Entra ID tokens work (property name: shape only)
az redisenterprise database update -g $RG --cluster-name amr-horizon-semcache-prod-weu \
  --access-keys-auth Disabled
```

In many setups, RediSearch needs the `NoEviction` policy on the database. Check the current docs. The session cache has no search module, so use an LRU (remove least recently used) eviction policy there.

```bicep
resource amr 'Microsoft.Cache/redisEnterprise@2024-09-01-preview' = {
  name: 'amr-horizon-cache-prod-uks'
  location: 'uksouth'
  sku: { name: 'Balanced_B10' }
  zones: [ '1', '2', '3' ]
  properties: {
    minimumTlsVersion: '1.2'
    highAvailability: 'Enabled'
    publicNetworkAccess: 'Disabled'
  }
}

resource amrDb 'Microsoft.Cache/redisEnterprise/databases@2024-09-01-preview' = {
  parent: amr
  name: 'default'
  properties: {
    clientProtocol: 'Encrypted'
    port: 10000
    clusteringPolicy: 'OSSCluster'
    evictionPolicy: 'VolatileLRU'
    accessKeysAuthentication: 'Disabled'
  }
}
```

This connects from .NET with a managed identity. The `Microsoft.Azure.StackExchangeRedis` package adds Entra token handling to StackExchange.Redis:

```csharp
var options = await ConfigurationOptions
    .Parse("amr-horizon-cache-prod-uks.uksouth.redis.azure.net:10000")
    .ConfigureForAzureWithTokenCredentialAsync(new DefaultAzureCredential());
options.Ssl = true;
var redis = await ConnectionMultiplexer.ConnectAsync(options);
```

The host name format and the extension method show the shape only. Check the current client library docs.

#### Field notes

**War story.** There was a first plan to move the session cache. It was: "export an RDB file from the old Premium cache, import it into Azure Managed Redis, and switch at midnight". It worked in test.

In production, the switch took too long, because the old connection strings were in five places:

- two app settings;
- a Key Vault secret;
- a Container Apps secret;
- a forgotten health check script still using port 6380.

Every learner was signed out once, which the team had agreed to accept. The health check paged the on-call engineer twice before someone found it. The new runbook starts by searching every code repository and settings store for the old host name and port.

**Interview check.** *Azure Cache for Redis Premium is being retired. What do you move to, and by when?* In one line: Azure Managed Redis, before 2028-09-30 for Basic, Standard and Premium (2027-03-31 for Enterprise tiers). Choose an in-memory tier if you need vector search.

> **Mini-challenge:** Find the bug. The price update code does: (1) update the price in SQL and commit; (2) delete `product:{sku}` from Redis. The product cache keys have no TTL, "because prices rarely change". During the sale, Redis has a short failover and step 2 times out. What do buyers see, and for how long?
>
> <details><summary>Answer</summary>
>
> They see the old price, with no end. The delete failed, the key has no TTL, and nothing else will replace it until the next price change for that product or a cache flush.
>
> Three fixes, best used together:
>
> - a TTL on every key as a safety net;
> - try the delete again (or put it in a queue) when it fails;
> - keys with versions: the product's version from SQL is part of the key, so an old entry is never read again.
>
> Checkout must also take prices from SQL, never from the cache. Then an old page cannot cause a wrong charge.
>
> </details>

> 🔗 **Deep dive:** for cache-aside, clearing the cache and the risk of showing wrong data, see [Caching: the cheapest speed-up, and the easiest way to show wrong data](#services-data/h-caching-the-cheapest-speed-up-and-the-easiest-way-to-show-wrong-data). Also see [Code: caching with Azure Managed Redis](#services-data/h-code-caching-with-azure-managed-redis). For Redis where consistency really matters, see [Azure Managed Redis for buying power, with care for consistency](#fin-risk-settlement/h-5-azure-managed-redis-for-buying-power-with-care-for-consistency). For the cost side of semantic caching, see [Semantic caching: answering the same question once](#llmops-finops/h-semantic-caching-answering-the-same-question-once). For its risks in RAG (answering from your documents), see [Semantic caching: reusing answers, carefully](#rag-multimodal-latency/h-semantic-caching-reusing-answers-carefully). APIM's AI gateway is set up in [Chapter 5](#azs-integration).

### Elastic pools only work when peaks don't overlap

An elastic pool is a group of databases that share one amount of compute. It saves money when some databases are busy while others are quiet. Then you pay for the combined peak, which is much smaller than all the single peaks added up.

It goes wrong in two ways. First, many databases are busy on the same days, such as payroll week or month end. The combined peak is then almost the sum of all peaks. You buy a large pool that sits idle for most of the month. Second, one large tenant (customer) runs heavy reports and takes most of the pool. The others wait for CPU, and their queries time out.

The per-database maximum limits how much one database can take. The setting applies to every database in the pool, not to one of them. So a low value protects the others but also slows the big one.

What you do:

1. Chart each database's load by hour over a whole month, before you group them.
2. Put databases with different busy times in the same pool.
3. Move a very heavy tenant to its own database or its own pool.
4. Set the per-database maximum below the pool size.

This short example shows the idea, with numbers for illustration. Ten databases each peak at 4 vCores. If they peak at different times, a pool of 8 vCores may be enough. If all peak together, they need close to 40.

To see that it works, watch the pool's CPU and worker use beside each database's share. During the busy days, the pool should stay under its limit and small tenants should keep their normal response times.

### Failures that arrive late: CPU credits and tokens

Some database faults don't show in a short test. They appear only after the system has run for a while.

**Burstable servers run on credits.** A Burstable size guarantees only a share of its processor, called the baseline. Below that share you save CPU credits. Above it you spend them. A short busy period is fine. A long job, such as a month-end run, empties the store. Then the server drops to its baseline and every query waits. CPU may look flat and modest while response time rises sharply. Chart the remaining credits beside response time, and alert well before zero. Use General Purpose for production and for long, heavy work. A connection pooler doesn't add CPU.

**A sign-in token expires.** With Microsoft Entra authentication, your app sends a short-lived access token in place of a password. The database checks it when a connection opens. An open session carries on, but each new connection needs a valid token. So a batch that reads one token at start works for a while, then fails when its pool opens a new connection. Don't put a token into a fixed connection string. Give the driver a function that returns a fresh token, and cache it until shortly before it expires. In .NET with PostgreSQL, the data source builder has a password provider for this. Test with a run that lasts longer than the token's life, and never log the token.

### Who skips a row-level security rule

Row-level security (RLS) is a database rule that hides rows from users who mustn't see them. It's often used to keep customers apart. But not every user obeys it.

A shop rule says staff can't open other people's lockers. The person who holds the master key isn't stopped by the rule.

In PostgreSQL, superusers and roles with `BYPASSRLS` always skip the rules. The table's **owner** normally skips them too. So if your application signs in as the role that created the tables, the policy can look right and protect nothing.

Set it up like this:

1. One role owns the tables and runs schema changes.
2. A different role is used by the application. It gets only read and write rights.
3. Turn RLS on and write the policy.
4. Add `FORCE ROW LEVEL SECURITY`, so the owner is checked too.

Shape only, for an invented orders table where `tenant_id` is a text column. For other types, convert the setting to that type.

```sql
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders FORCE ROW LEVEL SECURITY;
CREATE POLICY one_tenant ON orders
  USING (tenant_id = current_setting('app.tenant_id'));
```

With shared connection pools, set the tenant value inside each transaction, so it can't leak to the next request.

Test as the application role, not as yourself. Ask for another tenant's row and expect none. Check `current_user` in the running application, and add this test to the pipeline.

Other databases have their own rules about who bypasses, so check theirs.


## Decision matrix for this chapter

Read the "Runner-up" column too. When a colleague disagrees with your choice, their answer is often there.

| You need… | Choose | Runner-up | Why |
|---|---|---|---|
| A new app database built like SQL Server | Azure SQL Database, vCore General Purpose | Hyperscale | Fully managed. vCore lets you see and scale each resource |
| A database that will grow large or needs many read replicas | Azure SQL Database **Hyperscale** | Business Critical | Compute keeps no data, page servers, up to 30 named replicas. Cannot go back to DTU |
| SQL work that comes and goes, or dev | Azure SQL Database **serverless** | DTU Basic | Billed per second. Auto-pause in General Purpose |
| Move without changes, with SQL Agent, queries across databases, CLR | Azure SQL **Managed Instance**, next-gen General Purpose | SQL Server on VMs | Server features as a managed service. Elastic SAN storage |
| SSRS, SSIS or SSAS on the machine, or OS access | **SQL Server on Azure VMs** (SQL Server 2025) | Managed Instance plus Power BI or Fabric | Full control. You run it |
| Open-source relational | **PostgreSQL flexible server** 18 | MySQL flexible server | Managed community Postgres. PgBouncer built in |
| Many connections from many app copies | PostgreSQL **built-in PgBouncer** on 6432 | Pooling in the app only | Transaction pooling. GP and Memory Optimized tiers |
| Postgres for many customers, bigger than one server | PostgreSQL **elastic clusters** | Cosmos DB | Split by row or schema, with rebalancing while running |
| An app that requires MySQL | **MySQL flexible server** | — | Single Server is retired. Check current versions |
| Documents read by key, large scale, several regions | **Cosmos DB for NoSQL** | PostgreSQL with `jsonb` | Partitions, multi-region writes, change feed, vector and hybrid search |
| A cache, sessions, request limits | **Azure Managed Redis**, Balanced | Memory or Compute Optimized | Azure Cache for Redis is being retired |
| A semantic cache or vector index in Redis | Azure Managed Redis, **in-memory tier** with RediSearch | Cosmos DB vector search | Flash Optimized has no vector search |

"Twelve rows," says Vikram. "Can I have one question for the SQL Server part?"

"You can have three," you say. "Does it need the whole server? Does it need the operating system? Will it grow very large?"

```mermaid
flowchart TB
    S["Relational workload<br/>on SQL Server"] --> A{"Uses instance features?"}
    A -->|"No"| B{"Large, fast-growing<br/>or many read replicas?"}
    A -->|"Yes"| C{"Needs the OS<br/>or SSRS, SSIS, SSAS?"}
    B -->|"No"| GP["Azure SQL Database<br/>vCore General Purpose"]
    B -->|"Yes"| HS["Azure SQL Database<br/>Hyperscale"]
    C -->|"No"| MI["Azure SQL Managed Instance<br/>next-gen General Purpose"]
    C -->|"Yes"| VM["SQL Server 2025<br/>on Virtual Machines"]
```

### Production checklist

"Ten points, even for the blog?" asks Amit.

"An attacker doesn't care that it's only a blog," says Shweta.

So every HorizonCloud database must pass this list before it serves production traffic:

1. **Right database, right tier, written down:** a decision record that names the database, tier and reason. vCore for Azure SQL. General Purpose or Memory Optimized for PostgreSQL. Autoscale for Cosmos DB. An in-memory tier for Redis with vectors.
2. **No passwords:** Microsoft Entra sign-in with managed identities wherever supported. SQL logins, Postgres passwords, Cosmos DB keys and Redis access keys off.
3. **No public addresses:** Private Endpoints or VNet integration. Public network access off. Private DNS zones linked from the hub.
4. **Encryption:** TLS 1.2 minimum. Your own keys for regulated data.
5. **Zones and regions:** zone-redundant HA in production. A copy in a second region (failover group, read replica, Cosmos DB region or geo-replication), with a stated RPO and RTO and a tested failover.
6. **Backups:** keeping time set by policy. A restore test every three months. Continuous backup for Cosmos DB containers that need point-in-time restore or the all-versions change feed.
7. **Design for growth:** PgBouncer for PostgreSQL apps that add copies. A Cosmos DB partition key checked with per-partition measurements. Hyperscale named replicas for reports, not the primary.
8. **Monitoring and protection:** diagnostic logs and auditing to Log Analytics. Defender for Databases on. Alerts on the resource that limits each database (log IO, connections, 429s, evictions).
9. **Lifecycle:** no new Azure Cache for Redis. A plan to upgrade PostgreSQL 14 and older. Azure Data Studio and DMS (classic) removed from runbooks.
10. **Cost:** Azure Hybrid Benefit where you have licences. Reservations for steady production compute. Serverless for dev. A monthly review with FinOps of replicas, idle databases and tiers that are too big.

## Check your understanding

1. Your Azure SQL Database on the DTU model is at 100% during a sale. What must you find out first, and why does vCore help?

<details><summary>Answer</summary>

Which resource is full: CPU, data IO, log IO or workers. DTU mixes them into one number. On vCore you see each one, and you scale or fix the one that really limits you. At HorizonCloud it was log IO, fixed by putting commits together.

</details>

2. A vendor app uses SQL Agent jobs and a stored procedure across databases, and one job runs `xp_cmdshell`. What is the smallest service that works, and what do you say to the vendor?

<details><summary>Answer</summary>

SQL Agent and queries across databases mean you need at least Managed Instance. `xp_cmdshell` needs the operating system, which would push it to a VM. So ask the vendor if that job can change (for example, to write to Blob Storage).

If it can, use Managed Instance. If not, use a VM with a named reason.

</details>

3. What happens if the Learn API grows from 4 to 40 copies with default pool sizes and no pooler, and which two changes fix it?

<details><summary>Answer</summary>

Each copy opens up to its pool's maximum. The total passes the server's `max_connections`, and new copies fail to connect. Turn on built-in PgBouncer (port 6432, transaction pooling, General Purpose or Memory Optimized) and make each copy's pool smaller.

</details>

4. A Cosmos DB container uses 30% of its total RU/s, but requests get 429 errors. What do you check, and what is the usual fix?

<details><summary>Answer</summary>

The RU measurement per partition. One logical partition is very busy and capped at about 10,000 RU/s. Fix the partition key (hierarchical or synthetic) instead of adding RU/s.

</details>

5. Nisha wants to put the semantic cache on Flash Optimized to save money. What do you say?

<details><summary>Answer</summary>

No. Flash Optimized has no vector search. Semantic caches and vector indexes go on an in-memory tier (Memory Optimized, Balanced or Compute Optimized) with RediSearch.

</details>

6. A team that knows SQL has supplier listings, filtered by category and price, in one region. Cosmos DB or a relational database?

<details><summary>Answer</summary>

A relational database (Azure SQL Database or PostgreSQL), with a `json` column for details that differ. The queries filter on many fields. They are not key lookups across regions.

</details>

## Key takeaways

- Choose first by **data shape and how it is used**, then by **team skills**, then by **how much control** you need. Most HorizonCloud work ends up on Azure SQL Database, PostgreSQL flexible server or Cosmos DB, with Azure Managed Redis in front.
- For Azure SQL Database, **vCore is the recommended model**. DTU hides which resource is full. **Hyperscale** separates compute from storage, gives up to 30 named replicas and cannot move back to DTU. **Serverless** suits load that comes and goes, with auto-pause in General Purpose.
- **SQL Managed Instance** gives server features without running servers. **Next-gen General Purpose** (GA 2025-11-18) moved its storage to Elastic SAN. **SQL Server on VMs** is for when you need the whole machine. SQL Server 2025 is GA, and its Standard edition is much bigger than before.
- **PostgreSQL flexible server** supports 14 to 18 as GA, with 19 in preview in some regions. Version 14 no longer has community support. Turn on **built-in PgBouncer** (port 6432, transaction pooling, not on Burstable) before you add app copies. Use **elastic clusters** when one server is not enough.
- **Cosmos DB** rewards a good partition key and punishes a bad one: **20 GB** and about **10,000 RU/s** per logical partition. Use hierarchical keys (up to 3 levels) for big customers and Session consistency by default. Use multi-region writes only with a clear conflict rule.
- **Azure Cache for Redis is being retired** (Enterprise tiers 2027-03-31; Basic, Standard and Premium 2028-09-30). Move to **Azure Managed Redis**, and keep vector and semantic caches off **Flash Optimized**.
- Every database gets Entra-only identity, private networking, zone redundancy, a tested restore and a named owner.

## Next steps

- [Chapter 5: Messaging, events, APIs and workflows](#azs-integration)
- [Which Azure service should I pick?](#azs-chooser)
- [Interview bank, Tier 1](#azs-interview-tier1)

## Sources

- Azure SQL Database purchasing models (vCore recommended, DTU): https://learn.microsoft.com/azure/azure-sql/database/purchasing-models
- Hyperscale architecture: https://learn.microsoft.com/en-us/azure/azure-sql/database/hyperscale-architecture
- Hyperscale secondary and named replicas: https://learn.microsoft.com/azure/azure-sql/database/service-tier-hyperscale-replicas
- Serverless for Hyperscale GA (2024-02-13): https://techcommunity.microsoft.com/blog/azuresqlblog/general-availability-serverless-for-hyperscale-in-azure-sql-database/4053589
- Optimized locking: https://learn.microsoft.com/sql/relational-databases/performance/optimized-locking
- Automatic tuning: https://learn.microsoft.com/en-us/sql/relational-databases/automatic-tuning
- Vector type GA in Azure SQL: https://devblogs.microsoft.com/azure-sql/announcing-general-availability-of-native-vector-type-functions-in-azure-sql/
- SQL Managed Instance next-gen General Purpose GA: https://techcommunity.microsoft.com/blog/azuresqlblog/generally-available-azure-sql-managed-instance-next-gen-general-purpose/4470970
- What's new in SQL Server 2025: https://learn.microsoft.com/sql/sql-server/what-s-new-in-sql-server-2025
- Azure Data Studio migration extension retirement: https://learn.microsoft.com/en-us/previous-versions/azure-data-studio/extensions/azure-sql-migration-extension
- Azure Database for PostgreSQL supported versions (2026-11-19): https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-supported-versions
- Built-in PgBouncer: https://learn.microsoft.com/azure/postgresql/connectivity/concepts-pgbouncer
- Elastic clusters: https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-elastic-clusters
- PostgreSQL versioning policy: https://www.postgresql.org/support/versioning/
- Azure Database for MySQL flexible server overview: https://learn.microsoft.com/azure/mysql/flexible-server/overview
- Cosmos DB partitioning and limits: https://learn.microsoft.com/azure/cosmos-db/partitioning-overview
- Cosmos DB consistency levels: https://learn.microsoft.com/azure/cosmos-db/consistency-levels
- Change partition keys GA: https://devblogs.microsoft.com/cosmosdb/change-partition-keys-in-azure-cosmos-db-is-now-generally-available/
- Priority-based execution GA: https://devblogs.microsoft.com/cosmosdb/general-availability-priority-based-execution-in-azure-cosmos-db/
- Dynamic scaling GA: https://devblogs.microsoft.com/cosmosdb/announcing-the-ga-of-dynamic-scaling-per-region-and-per-partition-autoscale/
- All versions and deletes change feed GA: https://devblogs.microsoft.com/cosmosdb/azure-cosmos-db-all-versions-and-deletes-change-feed-mode-is-now-generally-available/
- Vector, full-text and hybrid search in Cosmos DB for NoSQL: https://devblogs.microsoft.com/cosmosdb/new-generally-available-and-preview-search-capabilities-in-azure-cosmos-db-for-nosql/
- Azure Managed Redis overview: https://learn.microsoft.com/azure/redis/overview
- Azure Cache for Redis retirement FAQ (updated 2026-08-18): https://learn.microsoft.com/azure/azure-cache-for-redis/retirement-faq
- APIM AI gateway capabilities, including the semantic cache backend: https://learn.microsoft.com/azure/api-management/genai-gateway-capabilities
- PostgreSQL row security policies: https://www.postgresql.org/docs/current/ddl-rowsecurity.html
