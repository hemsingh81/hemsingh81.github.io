---
title: Chapter 4 · Relational, NoSQL and caching databases
track: Azure Services Field Guide
date: 2026-12-02
summary: How HorizonCloud chooses and configures its databases, covering Azure SQL Database (DTU vs vCore, serverless and Hyperscale), SQL Managed Instance with next-gen General Purpose, SQL Server on Azure VMs, Azure Database for PostgreSQL flexible server with PgBouncer and elastic clusters, Azure Database for MySQL, Azure Cosmos DB with its APIs, throughput models, partition keys, multi-region writes and limits, and Azure Managed Redis as Azure Cache for Redis retires.
---

## In short

Azure has more databases than any one team needs, and the catalogue keeps changing. This chapter gives you a way to choose, and a production baseline for each choice.

Start with **three questions**, in this order:

1. **What shape is the data, and how is it queried?** Rows with relationships and transactions point to a **relational** engine. Documents read by key at very high scale, across regions, point to **Azure Cosmos DB**. Values that must come back in under a millisecond and can be rebuilt point to a **cache**.
2. **Which engine does the team already know, or does the application require?** SQL Server code and tools point to the **Azure SQL** family. Open-source code points to **PostgreSQL** (or MySQL where an application insists on it).
3. **How much of the server do you need to control?** The less you need, the further you move towards fully managed **platform as a service (PaaS)**.

The services, and when each is the default:

| Service | Default for |
|---|---|
| **Azure SQL Database** | New SQL Server-shaped applications. **vCore** purchasing (recommended), General Purpose to start, **Hyperscale** when the database will grow large or needs fast scale and many read replicas. **Serverless** for intermittent load. |
| **Azure SQL Managed Instance** | Lifting an existing SQL Server estate that uses instance features: SQL Agent, cross-database queries, CLR, Service Broker, linked servers. **Next-gen General Purpose** (GA 2025-11-18) puts storage on Elastic SAN. |
| **SQL Server on Azure VMs** | When you need the operating system: SSRS, SSIS or SSAS on the box, third-party agents, unusual features, or full control of version and patching. SQL Server 2025 is GA. |
| **Azure Database for PostgreSQL flexible server** | Open-source relational workloads. Versions 14 to 18 are GA, with 19 in preview in one region. Built-in **PgBouncer** on port 6432; **elastic clusters** for sharding. |
| **Azure Database for MySQL flexible server** | Applications that require MySQL, such as some off-the-shelf CMS products. |
| **Azure Cosmos DB** | Globally distributed, low-latency document and key-value data at high scale; multi-region writes; vector and hybrid search beside operational data. |
| **Azure Managed Redis** | Caching, sessions, rate limits, leaderboards and semantic caches. **Azure Cache for Redis is retiring**: Enterprise tiers on **2027-03-31**, Basic, Standard and Premium on **2028-09-30**. |

Three facts to keep in your head through the chapter:

- **vCore is the recommended purchasing model** for Azure SQL Database, and a database that moves to **Hyperscale cannot move back to DTU**.
- **Cosmos DB's partition key** decides your scale ceiling: a **logical partition** holds at most **20 GB** and serves at most about **10,000 RU/s**. Choose the key from the queries, not from the entity.
- **Azure Managed Redis Flash Optimized** (RAM plus NVMe, in preview) is for large, cheaper caches, **not for vector search**. Put semantic caches and vector indexes on the in-memory tiers.

> 🔗 **Deep dive:** this chapter is breadth and configuration. How each engine stores, indexes, locks and plans is in the Database Internals track, starting at [The ShopScale story and cross-link map](#db-story) and the [Database internals and latency cheat sheet](#db-cheatsheet).

## The business problem

It is **month 5** at HorizonCloud, and the spring sale has just ended. It was the company's best weekend for revenue and its worst for the database.

At 10:12 on the Saturday, Jeevan Pawaskar has the revenue dashboard on one screen and the checkout latency graph on the other. Both lines are climbing, and only one of them is good news: 1 second per order, then 3, then 8. In the team channel, a support agent pastes the same customer message three times in five minutes: "Has my order gone through? It's just spinning." Mangesh opens the database blade and finds one number, **DTU 100%**, and nothing that says why. "Do we scale it?" he asks. Rasika remembers that the last resize dropped every open connection for a moment. With buyers halfway through paying, nobody presses the button.

On Saturday morning Horizon Shop's checkout slowed to more than eight seconds per order for forty minutes. The orders database is an Azure SQL Database that Mangesh Ingle created in month 1. He picked the **DTU** model and the **Standard S3** size because the portal showed it first and it was cheap. It ran well for four months. During the sale, the DTU percentage sat at 100%. The team could see that the database was saturated but not **which** resource had run out: CPU, data IO or log IO all blend into one DTU number. Scaling up during the sale took a few minutes and dropped connections, so the team waited it out.

Pushpa Hardikar wants three things from the incident review: no repeat at the summer sale, a design that holds when order volume is ten times today's, and no surprise on the bill.

Kaustubh Dhavale adds the rest of the data backlog. You, as principal architect, now own it:

1. **The back-office connector.** Horizon Shop is buying a warehouse management product from a vendor. Its database needs **SQL Agent jobs**, **cross-database queries** and a **CLR assembly**. None of those work in Azure SQL Database.
2. **The finance reporting tool.** The finance team's reporting tool ships as SSRS reports and SSIS packages that must run **on the same server as the database**.
3. **Horizon Learn's catalogue and progress data.** The Learn team chose **PostgreSQL** in month 2 because they know it well. They are on a Burstable server. When Azure Container Apps scales the Learn API from 4 to 40 replicas, each replica opens its own pool of connections and the server runs out of connection slots.
4. **A partner blog.** A marketing agency is building Horizon's public blog on an off-the-shelf CMS that only supports **MySQL**.
5. **Horizon Insights.** Manasi Gore, the data and AI lead, is building the Insights AI assistant. It needs to store each learner's activity events and chat history for learners in the UK and across the EU, with low latency from both UK South and West Europe, and it needs vector search over that history.
6. **The cache.** Every product uses an **Azure Cache for Redis Premium** instance that Mangesh created in month 1 for sessions and the product catalogue. Rasika Patwardhan has just forwarded the retirement notice. Manasi also wants a **semantic cache** for the AI assistant, which needs vector search.

Sanika Barve adds a security requirement that applies to every database: no passwords in application settings, no public endpoints, and an audit trail of who changed what.

Jeevan Pawaskar adds a cost one: every database must have a named owner, a tier that matches its load, and a reason for every replica.

Here is the target estate, which the rest of this chapter builds and justifies.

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

Before the service sections, one decision diagram for the first five minutes of any design review. It covers the **default** route; each service section below covers the exceptions.

**In plain English:** every database makes some questions cheap and others expensive. Choosing one means deciding which questions your application asks most often, and buying the engine that makes *those* cheap.

**The everyday analogy:** moving house. Papers that refer to each other (deeds, bills, bank letters) go in a filing cabinet with cross-referenced folders: that's relational. The forty boxes of belongings go to a storage warehouse, where you fetch a box by its number in seconds but searching every box for "the blue jumper" takes all day: that's a key-based document store. The milk goes on the fridge door, where you can grab it without thinking and buy more if it spills: that's a cache. Where the analogy breaks: Cosmos DB indexes every property by default, so it *can* search inside the boxes. It just charges you for opening every one.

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

Two notes on that diagram. First, "the team prefers it" is a legitimate reason to choose PostgreSQL over Azure SQL Database, or the reverse. Skills and tooling matter more than a feature list. Second, the arrow from "No" on global scale back to PostgreSQL is deliberate: many teams reach for a document database because the schema "might change". A relational engine with a `jsonb` or `json` column handles that well, and you keep transactions and joins.

**Worked example: four HorizonCloud stores through the diagram.**

| Requirement | First question | Second question | Lands on |
|---|---|---|---|
| Shop orders, lines and payments | Rows and multi-row transactions: yes | SQL Server code already: yes; instance features or OS: neither | Azure SQL Database, vCore |
| Learn courses and progress | Rows and joins: yes | Open source, the team knows PostgreSQL | PostgreSQL flexible server |
| Insights activity and chat history | Rows and joins: no; rebuildable: no | Global scale and key access from two regions: yes | Azure Cosmos DB |
| Sessions and catalogue pages | Rows: no | Rebuildable, read in under a millisecond: yes | Azure Managed Redis |

Notice that the Shop ends up with two stores (orders in SQL, catalogue pages in Redis). The diagram picks the **system of record**; a cache is a second decision on top of it.

> **Boundary check:** the diagram is the default route, not a ruling. It doesn't know about data residency, a vendor's support statement, licences you already own or a team's on-call skills, and any of those can overturn it. It also doesn't cover analytics: none of these engines is a warehouse, and reporting at scale belongs on the data platform in [Chapter 8](#azs-ai-data).

**Edge cases and exceptions:**

- **The vendor decides.** The WMS needs SQL Agent and the blog CMS needs MySQL. When software you buy names an engine, the diagram only chooses the tier.
- **"It might need global scale one day."** Decide on today's evidence. Changing a Cosmos DB partition key is now possible, but moving from PostgreSQL to Cosmos DB is a migration either way, and paying for global distribution you don't use is certain.
- **Polyglot creep.** Every extra engine adds backups, alerts, patching knowledge and an on-call runbook. HorizonCloud asks for a written reason before a product team adds a second engine of its own.

There is also a spectrum of **control versus management** across the SQL family. It explains most "why not just use…" questions:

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

> **Mini-challenge:** The marketplace team needs a store for supplier listings: about 2 million products, read by SKU, but mostly *filtered* by category, price band and supplier, all from UK South. The team knows SQL. Mangesh says "Cosmos DB, because it's catalogue data." Which way does the diagram point, and why?
>
> <details><summary>Answer</summary>
>
> Towards a relational engine: Azure SQL Database (the Shop already runs it) or PostgreSQL. The listings have rows and relationships (supplier, category, price), the dominant queries filter and sort on several fields, and everything lives in one region. In Cosmos DB, filters on category and price would cross partitions unless one of them were the partition key, and then the other queries would fan out. Supplier-specific attributes that vary by product fit a `json` column. "Catalogue" describes the data's *name*, not its *access pattern*.
>
> </details>

## Relational: the SQL Server family

### Azure SQL Database

#### What it is and the problem it solves

**In plain English:** Azure SQL Database is SQL Server's engine without the server. You get a database, Microsoft runs everything underneath it, and you choose how much horsepower to rent.

Azure SQL Database is a **single database** (or a pool of databases) running on the latest SQL Server engine, fully managed by Microsoft. You do not see a server, an operating system or a SQL Server version. Microsoft patches, backs up, monitors and keeps it highly available. You connect to a logical server name such as `sql-horizon-shop-prod-uks.database.windows.net`, which is really a gateway in front of your database.

**The everyday analogy:** a serviced flat. You choose the size of flat and the level of service; the landlord deals with the boiler, the locks and the building insurance. You cannot knock down walls (there is no OS access and no instance-level features), but you never get a call at 3 a.m. about the roof.

Where the analogy breaks: a flat's size is fixed by the lease, but this one can be resized in place. The catch is the move itself: most scale operations end with a short switchover that drops open connections, which is why the team hesitated during the sale. Schedule resizes before known peaks, and make sure the app retries a dropped connection.

There are **two purchasing models**, and the choice matters more than it looks:

- **DTU** (database transaction unit). A **blended** measure of CPU, memory and IO, sold in fixed bundles in **Basic**, **Standard** and **Premium** tiers. Simple to buy, but you cannot see or scale one resource on its own. That is exactly what hurt HorizonCloud in the sale: 100% DTU told the team nothing about whether log IO or CPU was the bottleneck.
- **vCore**. You choose the number of virtual cores and a hardware generation; memory scales with cores, and storage is chosen separately. Microsoft Learn marks vCore as **recommended**. It offers three service tiers, provisioned or serverless compute, **Azure Hybrid Benefit** for existing SQL Server licences, and **reservations**.

The three vCore service tiers:

| Tier | Architecture in one line | Use it for |
|---|---|---|
| **General Purpose** | Compute separated from remote premium storage; HA by restarting compute on another node | Most business workloads |
| **Business Critical** | Local SSD storage with several synchronous replicas (an Always On availability group under the hood); one readable secondary included | Low-latency IO, fastest failover, read scale-out |
| **Hyperscale** | Stateless compute, page servers, a log service and Azure Storage; up to 30 named replicas | Large and fast-growing databases, fast scaling, many read replicas |

Within vCore you also choose a **compute tier**:

- **Provisioned.** A fixed number of vCores, billed per hour whether used or not.
- **Serverless.** Compute scales automatically between a minimum and maximum vCore setting and is billed per second for what is used. In General Purpose, a serverless database can **auto-pause** after a period of inactivity, so you pay only for storage while it sleeps. The first connection after a pause waits while it resumes. **Serverless Hyperscale is GA** (announced 2024-02-13); there, the primary, HA replicas and named replicas each autoscale independently. Whether Hyperscale serverless can auto-pause is not confirmed in current documentation, so check the current docs before you count on it.

**Hyperscale** deserves its own paragraph, because it is the answer to "what happens at ten times the load?". In a traditional database, compute and storage are welded together: a big database means slow backups, slow restores, slow scaling and a long time to seed a replica. Hyperscale breaks them apart:

- **Compute nodes** (the primary, HA replicas and named replicas) are effectively stateless, so scaling compute does not move data.
- **Page servers** each own a slice of the data, serve pages on demand and keep them current.
- The **log service** receives the primary's log records and sends them to secondaries and page servers.
- **Azure Storage** holds the durable data files and snapshots, which makes backups near-instant and restores fast regardless of size.

You can attach up to **30 named replicas** to a primary, and each can have up to **4 HA replicas**. Named replicas have their own compute size and can serve different read workloads, such as reporting, search indexing or a partner API. Sources disagree on Hyperscale's maximum database size (100 TB and 128 TB are both quoted), so check the current docs for the limit.

One rule to remember: **Hyperscale cannot move back to DTU.** A limited reverse migration to General Purpose exists, under conditions; check the current docs before you rely on it.

Recent engine features you get without asking, because Azure SQL Database runs the newest engine:

- **Optimized locking** is always on. It reduces lock memory and blocking with transaction ID locking and **lock after qualification**, which relies on **RCSI**, also on by default.
- The **vector** data type and vector functions are GA (announced 2025-06-19), as are the native **json** type and JSON aggregates (announced 2025-05-19). The status of vector indexes in Azure SQL Database is not confirmed; check the current docs.
- **Automatic plan correction** is on by default (`FORCE_LAST_GOOD_PLAN = ON`), with automatic index creation and dropping off by default. **Query Store hints** and **parameter-sensitive plan optimization** (compatibility level 160 or higher) are available.

#### When to use it and when not

Use Azure SQL Database when:

- you are building a **new** application on SQL Server technology, or modernising one that uses only database-scoped features;
- you want Microsoft to own HA, patching and backups;
- you need **elastic pools** to share capacity across many small databases, such as one database per tenant;
- you expect growth that would make a traditional database slow to back up, restore or scale (**Hyperscale**).

Do not use it when:

- the application needs **instance-scoped** features: SQL Agent, cross-database queries with three-part names, CLR, Service Broker across databases, linked servers or Database Mail. Use **SQL Managed Instance**.
- you need the **operating system** or components such as SSRS, SSIS or SSAS on the same machine. Use **SQL Server on Azure VMs**.
- the team is an open-source shop with no SQL Server skills. **PostgreSQL** is the better fit.

**DTU or vCore?** For anything that matters, **vCore**. DTU is acceptable for small, steady, low-stakes databases where simplicity wins. HorizonCloud's standard says: vCore for all production databases; DTU Basic or Standard only for dev and test databases under a stated size.

**Which vCore tier?** Start on **General Purpose**. Choose **Business Critical** when you measure IO latency as the bottleneck, need the fastest failover or want a free readable secondary. Choose **Hyperscale** when the database will grow large, when you need fast scale-up and scale-down, or when you need many read replicas. Microsoft increasingly positions Hyperscale as a general default for new databases; it is HorizonCloud's choice for orders.

**Sibling comparison.** Azure SQL Database versus **SQL Managed Instance** is "database-scoped versus instance-scoped". If the application only ever talks to one database, SQL Database is simpler and scales further. If it needs the instance (Agent jobs, cross-database queries), Managed Instance.

**Worked example: sizing orders for ten times the load.** Pushpa's target is ten times today's order volume. Here is how the replayed sale turns that into a tier, with illustrative numbers:

1. **Measure on vCore, not DTU.** The replay at today's peak shows log IO at its limit, CPU at 55% and data IO comfortable. The limit is the log, not the cores.
2. **Fix the write pattern first.** A six-line basket wrote seven separate commits (one per audit row plus the order). Folding the audit rows into the order transaction makes it one commit, so log flushes per order drop by about seven times before any money is spent.
3. **Pick the tier for the growth curve.** At ten times today's volume, General Purpose's log throughput would be the next wall. Hyperscale's log service is built for high write rates and its compute scales without moving data, so it wins.
4. **Move reporting off the primary.** The finance extract moves to a named replica, so a month-end query can't steal the primary's log or CPU during a sale.
5. **Rehearse.** The replay at ten times volume holds under 400 ms per order. The scale-up for the summer sale goes in the calendar a day before, not during.

> **Boundary check:** Azure SQL Database's built-in HA protects you from a failed node or, with zone redundancy, a failed zone. It doesn't protect you from a bad deployment that deletes rows (that's point-in-time restore), a regional outage (that's the failover group, with asynchronous replication and therefore a small data-loss window) or a workload that needs more log throughput than the tier has. And serverless is only cheap when idle if auto-pause is on and nothing keeps waking it.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Model and tier** | DTU Basic or Standard, or vCore General Purpose **serverless** with auto-pause | vCore. General Purpose provisioned or **Hyperscale** for growth; Business Critical for IO-latency-bound workloads. |
| **Networking** | Private Endpoint; public access disabled | Private Endpoint for `sqlServer`; `publicNetworkAccess: Disabled`; connection policy `Redirect` from inside Azure for lower latency (requires the client to reach the node ports, check the current docs). |
| **Identity** | Microsoft Entra-only authentication | **Entra-only authentication** on (no SQL logins); app connects with a managed identity mapped to a contained database user with least-privilege roles; an Entra group as the server admin. |
| **Encryption** | TDE with service-managed keys | TDE with a **customer-managed key** in Key Vault for regulated data; TLS 1.2 minimum; Always Encrypted for columns the DBAs must not read. |
| **HA and zones** | — | **Zone redundancy** on; for Hyperscale, at least one HA replica in production. |
| **DR** | — | **Failover group** to the paired or chosen secondary region, with a read-write listener endpoint the app uses; geo-redundant backup storage. Write down the RPO and RTO you accept and test a failover each quarter. |
| **Backup** | Default | Point-in-time restore retention set to the business need (up to 35 days); long-term retention policy for monthly and yearly backups where regulation needs it. |
| **Scaling** | Serverless | Hyperscale named replicas for reporting and search; scale changes scheduled ahead of known peaks such as sales. |
| **Monitoring** | Basic | Query Store on (default); database watcher or Azure Monitor diagnostics to Log Analytics; alerts on CPU, log IO, data IO and worker percentage; **auditing** to Log Analytics; **Defender for Databases** (SQL) on. |
| **Cost traps** | Forgotten provisioned dev databases | Business Critical bought "to be safe"; serverless with a high minimum vCore that never pauses; named replicas left running after a project; no Azure Hybrid Benefit where licences exist; long-term retention kept longer than policy requires. |

**Edge cases and exceptions:**

- **Serverless that never sleeps.** A health probe or monitoring query that connects every minute keeps a serverless database awake forever. Point probes at the app, not the database, or accept that it's really provisioned.
- **The first connection after auto-pause waits** while the database resumes. A connect timeout tuned for a warm database fails that first call; give dev clients a longer connect timeout and a retry.
- **Failover groups need the listener.** An app that connects to the server name, not the failover group listener, keeps talking to the old primary's name after a failover. Every connection string uses the listener from day one.
- **Redirect needs node ports.** With the `Redirect` connection policy, clients connect straight to the database node on a range of ports (11000 to 11999 at the time of writing; check the current docs). An NSG or firewall that only allows 1433 breaks it in a way that looks like a timeout.
- **Turning on Entra-only authentication breaks forgotten SQL logins.** An old reporting job or a vendor tool using a SQL login fails the moment you flip it. Inventory logins and their last use first.

#### Reference architecture

Horizon Shop's orders database after the incident review. The shop API writes to a Hyperscale primary through a failover group listener. A named replica serves the back-office reporting extract. A failover group keeps a geo-secondary in West Europe. The primary sits in UK South because that is where Horizon Shop's compute runs: a database in another region would add a cross-region round trip to every query.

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

Map the app's managed identity to a database user, from a session authenticated as the Entra admin:

```sql
CREATE USER [id-horizon-shop-api-prod-uks] FROM EXTERNAL PROVIDER;
ALTER ROLE db_datareader ADD MEMBER [id-horizon-shop-api-prod-uks];
ALTER ROLE db_datawriter ADD MEMBER [id-horizon-shop-api-prod-uks];
GRANT EXECUTE ON SCHEMA::orders TO [id-horizon-shop-api-prod-uks];
```

The Bicep version. Shape only — check the current API version for `Microsoft.Sql`.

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

**War story.** The spring sale incident ends well. Moving from DTU to vCore makes the problem visible: in the replayed load test, the dashboard shows **log IO** at its limit while CPU sits at 55%. The checkout wrote an audit row per basket line in a separate transaction, and every commit waited on the log. Batching those writes into the order transaction and moving to Hyperscale, where the log service is built for high write rates, gets the replayed sale under 400 ms per order. The DTU model did not cause the problem; it hid it. Mangesh's S3 choice was reasonable for month 1, and the review says so.

**Interview check.** *Your Azure SQL Database shows 100% DTU. What do you do first?* One line: find which resource is saturated (CPU, data IO, log IO or workers) with Query Store and resource stats, then fix the query or move to vCore so you can scale and observe that resource on its own.

> **Mini-challenge:** At 03:00 UK South has a regional outage. The failover group's policy is `Manual`, and Rasika fails over to West Europe at 03:20. The shop API's connection string points at `sql-horizon-shop-prod-uks.database.windows.net`. What do buyers see, and what should the string have said?
>
> <details><summary>Answer</summary>
>
> Buyers keep seeing errors after the failover, because the API is still connecting to the UK South server's name, which is down. The string should use the failover group's read-write listener (`fog-horizon-shop.database.windows.net`), whose DNS record follows whichever server is primary. Two more things to say in the review: a manual policy means someone must be awake to press the button, so the runbook and alert matter; and geo-replication is asynchronous, so a forced failover can lose the last few seconds of committed orders. Reconcile those against the payment partner's records afterwards.
>
> </details>

> 🔗 **Deep dive:** DTU versus vCore as an interview answer is [Q16 on Azure SQL purchasing models](#db-interview-tier1/h-q16-dtu-vs-vcore-how-do-you-choose-an-azure-sql-database-purchasing-model); optimized locking in [Optimized locking: TID locking and lock after qualification](#db-concurrency/h-optimized-locking-tid-locking-and-lock-after-qualification); Query Store and plan correction in [Query Store: the flight recorder](#db-execution-plans/h-query-store-the-flight-recorder); failover groups as code in [Terraform: zone-redundant storage and a SQL failover group](#az-bcdr/h-terraform-zone-redundant-storage-and-a-sql-failover-group).

### Azure SQL Managed Instance

#### What it is and the problem it solves

**In plain English:** Managed Instance is a whole SQL Server, with its Agent, its system databases and its cross-database tricks, run by Microsoft inside your own network.

SQL Managed Instance (SQL MI) is a **whole SQL Server instance** as a managed service. Where Azure SQL Database gives you one database behind a gateway, Managed Instance gives you an instance with many databases, a `master` and `msdb`, SQL Agent and nearly every instance-level feature of SQL Server, while Microsoft still patches, backs up and keeps it highly available.

**The everyday analogy:** if Azure SQL Database is a serviced flat, Managed Instance is a serviced **house**. You get the whole building with its garage and garden shed (SQL Agent, cross-database queries, linked servers), and the landlord still fixes the roof. You still cannot pour new foundations: there is no OS access.

Where the analogy breaks: you can move into a house in an afternoon. Creating or resizing a Managed Instance builds infrastructure inside your subnet and can take far longer than a database operation, so treat it as scheduled work (check the current docs for typical durations).

It solves the **lift-and-shift** problem. Most SQL Server estates use instance features somewhere: an Agent job that runs a nightly purge, a stored procedure that joins across two databases, a CLR function for string parsing, Database Mail for alerts. Rewriting those to fit Azure SQL Database can take longer than the rest of the migration. Managed Instance runs them as they are.

What you get that Azure SQL Database does not offer:

- **SQL Agent**, with jobs, schedules and alerts;
- **cross-database queries** and transactions within the instance;
- **CLR** assemblies, **Service Broker**, **linked servers** and **Database Mail**;
- **native backup and restore** of `.bak` files to and from Blob Storage, which makes migration and copies familiar;
- the **Managed Instance link**, which replicates from SQL Server to MI with a distributed availability group, for near-zero-downtime migration or a hybrid DR copy. SQL Server 2025's cumulative updates are adding more here; extending an availability group to SQL MI is in preview per the SQL Server 2025 notes.

Service tiers:

- **General Purpose**, with compute separated from remote storage. **Next-gen General Purpose went GA on 2025-11-18.** It is an **upgrade of the General Purpose tier**, not a new SKU, and it moves the storage layer to **Azure Elastic SAN**, which brings more IOPS, more flexible storage and better performance than the original remote-storage design. **Flexible memory** (choosing more memory per vCore) is GA with it. A later Microsoft post says **zone redundancy** for next-gen General Purpose is GA too; the date of that post is not confirmed, so check the current docs for zone support in your region.
- **Business Critical**, with local SSD and Always On replicas, the lowest IO latency and a readable secondary.

Managed Instance has an **update policy** that decides which engine feature set it follows: one that matches a SQL Server release, such as **SQL Server 2025**, or **Always-up-to-date**, which gets new engine features as Azure SQL Database does. The policy affects what you can restore back to SQL Server on premises, so choose it with your exit plan in mind. Whether **optimized locking** is available on SQL MI, and under which policy, is not settled across sources; check the current docs.

Managed Instance lives **inside your VNet**, in a **delegated subnet**. That gives it private IPs and native VNet routing, and it brings two constraints. The subnet must be sized for the instances it will ever hold. And some network features do not work on delegated subnets: for example, **NAT Gateway StandardV2 is not supported on SQL MI's delegated subnet**, so use the Standard SKU if the subnet needs a NAT Gateway (check the current docs).

#### When to use it and when not

Use SQL Managed Instance when:

- you are migrating an existing SQL Server application that uses **instance-scoped features**;
- you want a managed service but cannot change the application's database code;
- you need near-zero-downtime migration with the **MI link**;
- a vendor product supports "SQL Server 2019 or later" and needs Agent jobs, as HorizonCloud's warehouse management product does.

Do not use it when:

- the application uses only database-scoped features. **Azure SQL Database** is simpler, scales further (Hyperscale) and is quicker to create.
- you need **SSRS, SSIS or SSAS** on the same host, or any OS-level access. Use **SQL Server on Azure VMs** (or the managed alternatives: Power BI paginated reports for SSRS, Azure Data Factory's SSIS integration runtime or Fabric Data Factory for SSIS).
- you need **FILESTREAM** or other features that MI does not support; check the feature comparison in the current docs.

**Sibling comparison.** Managed Instance versus Azure SQL Database: instance versus database. Managed Instance versus SQL Server on VMs: managed versus self-run. A practical test is to list every feature the application uses; if any is instance-scoped, Managed Instance is the floor; if any needs the OS, a VM is the floor.

**Worked example: the WMS feature inventory.** Before signing off the target, you and Rasika walk the vendor's installer and database scripts and list every feature they touch:

| Feature the WMS uses | Scope | Lowest home that runs it |
|---|---|---|
| Agent jobs for the nightly purge and the Sunday index rebuild | Instance | Managed Instance |
| A stored procedure joining `wms` and `wms_archive` | Instance (cross-database) | Managed Instance |
| A CLR assembly for barcode parsing | Instance | Managed Instance (it must be loaded from its binary, not a file path) |
| Database Mail for stock alerts | Instance | Managed Instance |
| `xp_cmdshell` writing a nightly CSV to a local folder | Operating system | A VM, unless the job changes |

One line needs the OS. The vendor confirms the CSV export is optional and can write to Blob Storage instead, so Managed Instance stays the floor and nobody has to own a Windows server for one file.

> **Boundary check:** Managed Instance removes the operating system, not the planning. Its subnet must be sized for every instance it will ever hold, and growing it later is slow and awkward. It still has no OS access, so anything shelling out, reading local files or needing FILESTREAM fails. And an instance-level feature set means instance-level blast radius: one runaway Agent job can slow every database on it.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Tier** | General Purpose, small vCore count | **Next-gen General Purpose** for most workloads; Business Critical for IO-latency-sensitive or read-scale needs. Instance pools for many small instances (check the current docs). |
| **Networking** | Dedicated subnet | Dedicated, delegated subnet sized for growth; public endpoint off; Private Endpoint for access from other VNets where needed; NSG and route table managed by the service's network intent policy. |
| **Identity** | Entra admin | Entra-only authentication where the vendor app allows; managed identity for the app; Windows authentication for Entra principals through Kerberos if legacy apps need it. |
| **Encryption** | Service-managed TDE | TDE with CMK for regulated data; TLS 1.2. |
| **HA and DR** | — | Zone redundancy where supported; **failover group** to a second region; MI link to an on-premises or VM replica if the exit plan needs it. |
| **Backup** | Default | PITR retention set to policy; long-term retention for regulated data; copy-only backups to Blob for vendor upgrades. |
| **Update policy** | Always-up-to-date | Match it to your downgrade needs: SQL Server 2025 policy if you must restore back to SQL Server 2025; Always-up-to-date otherwise. |
| **Monitoring** | Basic | Diagnostic logs and auditing to Log Analytics; Defender for Databases (SQL); alerts on storage percentage, CPU and IO latency. |
| **Cost traps** | Instances left running in dev | Paying for Business Critical "to be safe"; no Azure Hybrid Benefit; an under-sized subnet, which forces a painful move later. |

**Edge cases and exceptions:**

- **The update policy decides your exit.** An instance on Always-up-to-date gets features no boxed SQL Server has, so its backups can't be restored to an older SQL Server on premises. If the contract says "we can leave", pick the SQL Server 2025 policy.
- **Agent jobs owned by a person.** Installers create jobs owned by whoever ran them. When that login is disabled, the jobs stop silently. Re-own them to a dedicated principal and alert on job failures.
- **Maintenance still happens.** Microsoft patches with a short failover. Without a maintenance window set, it can land during the warehouse's morning pick; set the window and make the WMS reconnect cleanly.
- **Linked servers need a network path.** A linked server to the Milton Keynes site needs routing and DNS through the hub, as described in [Chapter 2](#azs-networking); the feature works, but only if the network does.

#### Reference architecture

The vendor warehouse management system (WMS) on a next-gen General Purpose instance. The WMS application servers run on VMs in the same spoke; the instance sits in its own delegated subnet.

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

Shape only — check the current CLI and API version for next-gen General Purpose properties, which were added recently.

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

`licenseType: 'BasePrice'` applies Azure Hybrid Benefit and assumes you hold eligible SQL Server licences with Software Assurance. Use `LicenseIncluded` otherwise.

#### Field notes

**War story.** The WMS vendor's installer creates its Agent jobs with the instance's default owner and runs a weekly index rebuild across every table at 02:00 on Sunday. On General Purpose, that job saturates storage IO for three hours and slows the Monday morning warehouse pick lists, which run before the job's tail has finished. Next-gen General Purpose's higher storage performance helps, but the real fix is the boring one: replace the blanket rebuild with a maintenance job that only touches fragmented indexes, and move it to a quieter window. Nobody at the vendor did anything wrong; the job was written for a dedicated on-premises server with its own disks.

**Interview check.** *A vendor app needs SQL Agent and cross-database queries. Azure SQL Database or Managed Instance?* One line: Managed Instance, because both are instance-scoped features that Azure SQL Database does not offer.

> 🔗 **Deep dive:** choosing between Hyperscale and Managed Instance as a migration target, with the trade-offs in full, is in [Choosing the target: Hyperscale or Managed Instance?](#db-cloud-migrations/h-choosing-the-target-hyperscale-or-managed-instance). Elastic SAN, the storage under next-gen General Purpose, is in [Chapter 3](#azs-storage).

### SQL Server on Azure VMs

#### What it is and the problem it solves

**In plain English:** this is SQL Server the way you've always run it, on a machine you patch and look after. The only difference is that you rent the machine from Azure.

SQL Server on Azure VMs is exactly what it sounds like: a Windows or Linux VM with SQL Server installed, from a Marketplace image or your own media. You own the operating system, the SQL Server instance and everything on it. Azure provides the VM, the disks and, through the **SQL IaaS Agent extension**, a set of helpers: licence management, automated patching windows, automated backup, storage configuration and a portal view of the instance.

**The everyday analogy:** Azure SQL Database is a serviced flat, Managed Instance a serviced house, and a VM is a house you **own**. You can build an extension, install any appliance and choose your own builder. You also fix the boiler.

Where the analogy breaks: owners can't be evicted, but a VM can be moved to another host during maintenance or a hardware fault. Anything on the VM's local temporary disk, tempdb included, vanishes in that move and must be recreated at boot.

It solves the "**we need the box**" problem:

- **SSRS, SSIS or SSAS** must run on the same server as the engine, as with HorizonCloud's finance reporting tool;
- a vendor requires OS-level agents or a specific SQL Server version and cumulative update;
- the workload uses features that the PaaS options do not support;
- you need full control of the patch schedule for a regulated system.

**SQL Server 2025 (17.x) is GA** (announced 2025-11-18), and Marketplace images let you start on it. Features relevant to architects include:

- a **vector** data type and vector functions (GA); vector indexes with `VECTOR_SEARCH` are still in preview and need the `PREVIEW_FEATURES` database-scoped configuration;
- a native **json** data type (GA), regular expression functions, and `AI_GENERATE_EMBEDDINGS` with `CREATE EXTERNAL MODEL`;
- **optimized locking**, **ZSTD backup compression** and tempdb space resource governance;
- **Standard edition** raised to 4 sockets or 32 cores and a 256 GB buffer pool, which makes Standard viable for many workloads that used to need Enterprise; **Express** raised to 50 GB; and the **Web edition discontinued**.

Licensing is the other big lever. You can pay for SQL Server by the hour in the VM price, or bring licences you own with Software Assurance (**Azure Hybrid Benefit**). Hybrid Benefit stacks with reservations and savings plans for the compute.

#### When to use it and when not

Use SQL Server on Azure VMs when:

- you need **OS access** or **co-located services** (SSRS, SSIS, SSAS, third-party agents);
- you need a **specific version or CU**, or full control of patching;
- you are doing a fast **rehost** of a server estate and will modernise later;
- the workload uses features that neither SQL Database nor Managed Instance supports.

Do not use it when:

- the only reason is habit. Each VM brings patching, HA design, backup testing and OS hardening, which PaaS does for you.
- you need elastic scale or many read replicas quickly. **Hyperscale** does that far better.
- the reporting need could be met by **Power BI** (including paginated reports) or the ETL need by **Fabric Data Factory** or **Azure Data Factory**. Microsoft recommends Fabric Data Factory for new data integration work.

**Sibling comparison.** SQL Server on VMs versus Managed Instance: you trade operational effort for control. HorizonCloud's rule: a VM must have a **named reason** in the architecture decision record, and that reason is reviewed every year.

**Worked example: the month-end failover drill.** In month 6, Rasika runs a drill on the finance server at the worst sensible moment: 14:00 on the last working day of the month.

1. She stops VM1 to simulate the loss of zone 1.
2. The availability group fails over to VM2 in zone 2 within seconds. Synchronous commit means no committed row is lost.
3. The reporting database is fine, but the finance team's SSRS bookmarks point at VM1's name, and SSRS was only configured on VM1. Reports are down for 25 minutes while someone configures it on VM2.
4. The fix goes into the build: SSRS configured on both nodes against a catalogue database that follows the AG, and a DNS name the runbook moves (check the edition and licensing rules for running SSRS on both nodes in the current docs).

The database failed over perfectly. The application around it didn't. That's the usual shape of a VM drill.

> **Boundary check:** a VM buys you control, not resilience. Azure's VM SLA covers the machine, not SQL Server: patching, AG health, backup verification and cumulative update testing are all yours. A single VM with no availability group is a single point of failure however fast its disks are.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Image and edition** | Developer edition (free for non-production) | SQL Server 2025 image; Standard edition unless you need Enterprise-only features (check the 2025 edition limits first). |
| **VM size** | General purpose | Memory-optimised sizes with high uncached IOPS limits; check the VM's disk throughput caps against your disks. |
| **Storage** | Premium SSD | Separate disks for data and log; **Premium SSD v2** for data and log where available (no host caching), or Premium SSD with ReadOnly cache on data and None on log; **tempdb on the local temporary SSD**; Premium SSD OS disk. |
| **SQL IaaS Agent extension** | Registered | Registered in full mode for licence tracking, automated backup and patching windows. |
| **Networking** | Private subnet | No public IP; access through Azure Bastion or a private path; NSG allowing 1433 only from app subnets. Default outbound access retired on 2026-03-31, so give the VM explicit egress (NAT Gateway or firewall) for updates. |
| **Identity and security** | Windows auth | Entra authentication for SQL Server 2022 and later; managed identity for backup to URL; Defender for Servers and Defender for Databases (SQL on machines); OS hardening baseline; TDE. |
| **HA** | Single VM | Always On availability group across **availability zones**; multi-subnet configuration or a distributed network name to avoid an internal load balancer (check the current docs for your version). |
| **Backup and DR** | Automated backup | Automated backup to Blob with immutable storage, or Azure Backup for SQL in VMs; a DR replica in a second region through an AG or Site Recovery. |
| **Cost traps** | Enterprise edition on dev boxes | Paying for licences you own (enable Hybrid Benefit); Enterprise where 2025 Standard would do; over-sized Premium SSD bought for IOPS; idle DR VMs fully licensed (check the free passive replica benefit for Software Assurance). |

**Edge cases and exceptions:**

- **Both AG nodes patched at once.** Automated patching with the same window on both VMs can restart them together. Give each node its own day, and fail over before patching the primary.
- **The VM caps the disks.** Every VM size has an uncached IOPS and throughput ceiling. Disks faster than that ceiling are money spent on speed you can't use; check the VM limit before tuning disks.
- **No way out for updates.** Default outbound access is gone for new subnets, so Windows Update and SQL Server CU downloads time out until the subnet has a NAT Gateway or a route through the firewall.
- **Developer edition is for development.** It's free because it isn't licensed for production. A prod box built from a dev template is a licensing finding waiting for an auditor.

#### Reference architecture

The finance reporting server. A nightly extract reads from the orders database's Hyperscale named replica; SSIS loads a reporting database; SSRS serves reports to the finance team through a private path.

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

The image offer and SKU names for SQL Server 2025 are **shape only**: list current ones with `az vm image list --publisher MicrosoftSQLServer --all -o table` before you script them.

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

Shape only — check the current API version for `Microsoft.SqlVirtualMachine`.

**Migration note.** Two retirements change how you move SQL Server into Azure, whichever target you pick. **Azure Database Migration Service (classic)** for SQL Server scenarios was **retired on 2026-03-15**, and **Azure Data Studio** with its Azure SQL migration extension was **retired on 2026-02-28**; Microsoft points to the **MSSQL extension for Visual Studio Code**. For Managed Instance, the **MI link** and native backup and restore remain the familiar paths. Check the current docs for the supported migration tooling before you plan a cut-over.

#### Field notes

**War story.** The finance server's first month-end report run takes four hours instead of forty minutes. The VM has a Premium SSD v2 data disk tuned for high IOPS, but tempdb was left on the data disk by the installer, and the reports spill heavily to tempdb. Moving tempdb to the VM's local temporary SSD (with a startup script that recreates the folder after a host move) brings the run back under an hour. The SQL IaaS Agent extension's storage configuration can set this up at deployment; the team now uses it rather than the installer defaults.

**Interview check.** *Name two reasons to run SQL Server on a VM instead of Managed Instance.* One line: you need OS access or co-located services such as SSRS, SSIS or SSAS, or you need a specific version, CU or feature that the managed services do not offer.

> **Mini-challenge:** A year later, the finance team says, "We've moved our extracts to Fabric Data Factory. We only use SSRS now." Does the finance VM still have a named reason?
>
> <details><summary>Answer</summary>
>
> Probably not. SSRS on the box was half the reason; with SSIS gone, the remaining need is report rendering, which Power BI paginated reports can do against the named replica directly. The annual review should ask whether the reports can move, what the licences cost against the VM's running and patching effort, and who owns the migration. If the answer is "not this year", the reason is rewritten as "SSRS until the paginated-reports migration in Q3", with a date, rather than left as it was.
>
> </details>

> 🔗 **Deep dive:** how to move a large SQL Server database into Azure with near-zero downtime is [Q50 on moving the order warehouse to Hyperscale](#db-interview-tier3/h-q50-move-the-on-premises-sql-server-order-warehouse-6-tb-plus-a-400-gb-staging-database-to-azure-sql-hyperscale-with-near-zero-downtime-and-an-instant-rollback) and [Ch 10 · Cross-engine and cloud migrations](#db-cloud-migrations). VM sizing and disk limits are in [Chapter 1](#azs-compute) and [Chapter 3](#azs-storage).

## Relational: the open-source family

### Azure Database for PostgreSQL flexible server

#### What it is and the problem it solves

**In plain English:** it's the PostgreSQL your team already knows, with Microsoft doing the chores: patches, backups, the standby server and the monitoring.

Azure Database for PostgreSQL **flexible server** is community PostgreSQL run as a managed service. You get a real PostgreSQL server with the versions, extensions and tools your team already knows, and Microsoft handles provisioning, patching, backups, high availability and monitoring. "Flexible" refers to the control you keep: you choose the maintenance window, the server parameters, the HA mode and the network model.

**The everyday analogy:** a managed allotment. The plot is yours to plant how you like (extensions, parameters, schemas); the allotment society mends the fences, runs the water and locks the gate at night.

Where the analogy breaks: on a real allotment you can plant anything. Here you can only add extensions from the service's allow-list, and nobody gets the superuser key to the shed.

**Versions.** As of the November 2026 Learn page, flexible server supports:

| Version | Status on flexible server |
|---|---|
| **19** | **Preview, East Asia only** (19.0). Community PostgreSQL 19 was released on 2026-11-19. |
| **18** | GA since November 2025 (minor 18.6 on Azure). `io_method = io_uring` cannot be configured. |
| **17**, **16**, **15** | GA |
| **14** | Listed as supported, but **community support ended on 2026-11-12**. Plan an upgrade now and check the current docs for Azure's extended support terms. |
| **13**, **12**, **11** | **Extended Support** only |

PostgreSQL 18 brought, among other things, a new asynchronous IO subsystem, `uuidv7()`, virtual generated columns, B-tree skip scan, OAuth 2.0 authentication and planner statistics that survive `pg_upgrade`. PostgreSQL 19 adds `REPACK (CONCURRENTLY)`, `WAIT FOR LSN` for read-your-writes on standbys and logical replication of sequences. For a new HorizonCloud server, **18** is the default: the newest GA version, with the longest runway.

**Compute tiers.**

- **Burstable**: cheap, CPU credits, for dev, test and very light workloads.
- **General Purpose**: balanced CPU and memory for most production workloads.
- **Memory Optimized**: more memory per vCore for caching-heavy workloads.

**Built-in PgBouncer.** PostgreSQL creates a whole operating-system process for every connection, so thousands of connections cost real memory and CPU, and the server has a hard `max_connections` limit. **PgBouncer** is a connection pooler: many client connections share a small number of server connections. Flexible server includes it:

- it is **optional**, turned on with server parameters;
- clients connect on **port 6432** instead of 5432;
- the default mode is **transaction pooling**, where a server connection is lent to a client only for the length of a transaction;
- it is available on **General Purpose and Memory Optimized** tiers only, **not Burstable**.

Think of a taxi rank outside a station. Thousands of passengers arrive, but the rank only needs fifty taxis, because each passenger holds a taxi for one journey and then gets out. PgBouncer is the rank marshal: clients are passengers, server connections are taxis, and a transaction is a journey. Where the analogy breaks: a passenger who leaves a bag in the taxi (a `SET` parameter, a temporary table) won't find it in the next taxi.

Transaction pooling has rules: session state such as `SET` parameters, temporary tables, advisory locks and (depending on client and PgBouncer version) server-side prepared statements does not travel with the client between transactions. The Database Internals track covers those pitfalls in depth.

**Elastic clusters** are flexible server's answer to "one server is not enough". They are **managed Citus**: a cluster of flexible server nodes that **shards** tables across nodes.

- **Row-based sharding** distributes a table's rows by a distribution column, such as `tenant_id`.
- **Schema-based sharding** places each schema (for example, one per tenant) on a node, which is easier for apps that already use a schema per tenant.
- **Online rebalancing** moves shards between nodes without downtime when you add nodes.
- DDL runs on the **coordinator** on port 5432.

The Learn page carries no preview banner, and Microsoft announced GA in late 2025 (exact date not confirmed).

#### When to use it and when not

Use PostgreSQL flexible server when:

- the team knows PostgreSQL or the application is built on it (as Horizon Learn is);
- you want rich SQL plus `jsonb`, PostGIS, `pgvector` or other extensions on the allow-list;
- you want a managed open-source database without licence costs;
- a multi-tenant SaaS will outgrow one server, and **elastic clusters** can shard it by tenant.

Do not use it when:

- the application is written for SQL Server and uses T-SQL, SQL Agent or SQL Server tools. Stay in the **Azure SQL** family; Microsoft has no first-party SQL Server to PostgreSQL conversion tool, so a move is a rewrite project with third-party or manual tooling.
- you need multi-region **writes** with automatic conflict handling and single-digit millisecond reads everywhere. Look at **Cosmos DB**.
- you need an extension that is not on the flexible server allow-list. Check the list before you commit.

**Sibling comparison.** Flexible server versus **Azure SQL Database**: both are managed relational engines; choose by team skills, application code and ecosystem. Flexible server versus **Azure Cosmos DB for PostgreSQL**: both offered managed Citus; Microsoft's current direction for distributed PostgreSQL is **elastic clusters** on flexible server, so start new sharded designs there and check the current docs for Cosmos DB for PostgreSQL's status. Flexible server versus **PostgreSQL on a VM**: only when you need superuser access or an extension the service does not allow.

**Worked example: the connection storm, in numbers.** The numbers are illustrative, but the arithmetic is the real failure:

| | Before | After |
|---|---|---|
| Learn API replicas at peak | 40 | 40 |
| App pool size per replica | 100 (Npgsql's default maximum) | 10 |
| Connections the apps can open | Up to 4,000, straight to the server | Up to 400, to PgBouncer on 6432 |
| Server connections actually used | Every one the apps opened, until `max_connections` refuses the rest | About 50, the `default_pool_size` example |
| What a scale-out does | New replicas fail to connect | New replicas queue briefly in PgBouncer |

The server never needed 4,000 connections. It needed about 50 busy ones, lent out per transaction.

> **Boundary check:** PgBouncer multiplies connections; it doesn't add capacity. If all 50 server connections are busy with slow queries, the clients queue in PgBouncer instead of failing at the server, and latency climbs instead. Read replicas don't help with writes either, and they're asynchronous: a replica can be seconds behind the primary.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Version** | 18 | 18 for new servers; upgrade 14 and older now (in-place major version upgrade is supported; test first). |
| **Tier** | Burstable | General Purpose or Memory Optimized (needed for built-in PgBouncer). Elastic clusters for sharded multi-tenant data. |
| **Networking** | Private access | Either **private access** (VNet integration in a delegated subnet) or public access with **Private Endpoint** and public network access disabled. The model is chosen at creation, so decide before you build. NAT Gateway StandardV2 is not supported on the delegated subnet. |
| **Identity** | Entra auth | **Microsoft Entra authentication** with managed identities for apps; password authentication disabled once every client supports Entra; least-privilege roles per app. |
| **Encryption** | Service-managed keys | CMK in Key Vault for regulated data; TLS 1.2 minimum (`require_secure_transport` on). |
| **Connections** | Direct on 5432 | **PgBouncer on 6432** with transaction pooling; app-side pools kept small; `max_connections` sized for the tier. |
| **HA** | None | **Zone-redundant HA** (standby in another zone) where the region supports it; same-zone HA otherwise. |
| **Read scale and DR** | — | Read replicas for reporting and as a cross-region DR copy; geo-redundant backup storage. Write down the RPO and RTO and test a promotion. |
| **Backup** | 7 days | PITR retention set to policy (up to 35 days); long-term copies through Azure Backup where regulation needs it (check the current docs). |
| **Maintenance** | Default | Custom maintenance window outside peak; autovacuum tuned for hot tables. |
| **Monitoring** | Metrics | Query Store for PostgreSQL and diagnostic logs to Log Analytics; alerts on CPU, memory, connections, storage and replication lag; Defender for Databases (open-source relational) on. |
| **Cost traps** | Burstable left in production | Over-sized Memory Optimized; read replicas nobody queries; storage auto-grow without review (storage cannot shrink); HA in dev. |

**Edge cases and exceptions:**

- **Entra tokens expire.** An access token lasts about an hour. A connection string built once at start-up with a token as the password works until the pool needs a new connection after that. Use the client library's periodic password or token provider (Npgsql has one; check the docs for your version).
- **HA failover is a short outage.** When the standby takes over, open connections drop and the server name moves with it. Apps that retry a failed transaction ride through it; apps that cache a dead connection don't.
- **Storage only grows.** A one-off bulk load that triggers auto-grow leaves you paying for the larger disk for good. Size storage before big imports, and review auto-grow events.
- **Major upgrades check extensions.** An in-place upgrade from 14 to 18 fails, or leaves you stuck, if an extension in use isn't available on 18. List extensions and test the upgrade on a restored copy first.

#### Reference architecture

Horizon Learn's database after the connection-storm fix. Container Apps replicas connect through PgBouncer on 6432. A zone-redundant standby protects against zone loss; a cross-region read replica in UK South serves reporting and is the DR copy. Learn runs in both regions (Chapter 2), so its primary has to live in one of them: West Europe, because most paying learners are in Germany and the Netherlands and Learn keeps EU learners' records in the EU. Learn's UK South instances read from the replica and send their writes to West Europe.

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

When Horizon Learn signs its first enterprise customers with their own isolated data, the plan is an elastic cluster with schema-based sharding, one schema per enterprise tenant:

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

Flag names for Entra and password authentication have changed between CLI versions (older versions used `--active-directory-auth`); shape only — check `az postgres flexible-server create --help` on your version. The pool size above is an **example**.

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

Shape only — check the current API version; whether version `'18'` is accepted depends on the API version you target.

An application connection string behind PgBouncer, with an Entra token as the password:

```plaintext
Host=psql-horizon-learn-prod-weu.postgres.database.azure.com;Port=6432;Database=learn;
Username=id-horizon-learn-api-prod-weu;SSL Mode=Require;Max Pool Size=10;
```

#### Field notes

**War story.** The first day PgBouncer is on, one feature breaks: the course search, which ran `SET search_path` at connection open and relied on it for every later query. Under transaction pooling, the next transaction ran on a different server connection with the default path, and queries failed with "relation does not exist". The fix was to schema-qualify the queries (or set the path per transaction). Nobody should have needed to know this in month 2; now it is in the Learn team's PostgreSQL checklist, right next to "connect to 6432, not 5432".

**Interview check.** *Your PostgreSQL server runs out of connections when the app scales out. What do you change?* One line: put a pooler in front (flexible server's built-in PgBouncer on port 6432, in transaction mode) and shrink the per-replica app pools, after checking the app does not depend on session state.

> **Mini-challenge:** A UK learner finishes lesson 7. The UK South instance of the Learn API writes the progress to the West Europe primary, then immediately reads the learner's progress from the UK South read replica and shows "lesson 6 complete". What happened, and what are two fixes?
>
> <details><summary>Answer</summary>
>
> Replication lag. The write went to the primary; the read went to an asynchronous replica that hadn't applied it yet. Two fixes: return the new progress from the write call itself, so the page never re-reads it; or route this learner's reads to the primary for a few seconds after they write (a read-your-writes flag in the session). PostgreSQL 19's `WAIT FOR LSN` makes a third option possible later, letting the replica wait until it has caught up to a given write, but 19 is only in preview.
>
> </details>

> 🔗 **Deep dive:** PgBouncer's modes and their traps are in [PgBouncer: pool modes and how transaction pooling works](#db-postgres-scale/h-pgbouncer-pool-modes-and-how-transaction-pooling-works) and [Transaction pooling pitfalls: session state doesn't travel](#db-postgres-scale/h-transaction-pooling-pitfalls-session-state-doesn-t-travel); sharding in [Elastic clusters: when one server isn't enough](#db-postgres-scale/h-elastic-clusters-when-one-server-isn-t-enough); read replicas in [Read replicas: take the reading elsewhere](#db-postgres-scale/h-read-replicas-take-the-reading-elsewhere); and vacuum, bloat and MVCC in [Ch 5 · PostgreSQL MVCC and vacuuming](#db-postgres-mvcc).

### Azure Database for MySQL flexible server

#### What it is and the problem it solves

**In plain English:** MySQL flexible server is the MySQL version of the PostgreSQL service: the same operating model, a different engine, and here because some software won't run on anything else.

Azure Database for MySQL **flexible server** is community MySQL as a managed service, with the same operating model as the PostgreSQL service: you choose the version, tier, HA mode, maintenance window and network model; Microsoft patches, backs up and monitors. The older **Single Server** deployment option has been retired; flexible server is the only path. This track's fact base does not cover MySQL in detail, so treat the specifics below as orientation and **check the current docs** for supported versions, tier names and limits.

**The everyday analogy:** the same managed allotment as PostgreSQL, on the plot next door, for gardeners who grow a different crop. Where the analogy breaks: the society tends both plots equally, but HorizonCloud's own gardeners only know one crop well, which is why MySQL is an exception rather than a second default.

It solves one problem well: running applications that **require MySQL**, such as many off-the-shelf CMS, e-commerce and LAMP-stack products, without running your own MySQL servers.

#### When to use it and when not

Use it when an application **requires** MySQL, as the agency's blog CMS does, or when a team is migrating an existing MySQL estate.

Do not use it for new applications that have a free choice of engine. HorizonCloud's standard says new open-source relational workloads default to **PostgreSQL**, so the platform team supports one open-source engine deeply rather than two thinly. MySQL is allowed by exception, with the exception recorded.

**Worked example: launch day, with and without the cache.** Using illustrative numbers from the press mention: 30,000 page views in the first hour. Without Front Door caching, every view renders a page from the CMS, and every render runs a dozen database queries: 360,000 queries in an hour on a Burstable server. With Front Door caching public pages for five minutes, and a cache hit ratio of 95%, the CMS renders about 1,500 pages, and the database sees about 18,000 queries. Same readers, a twentieth of the database work.

> **Boundary check:** edge caching only helps pages that are identical for every reader. Logged-in editor screens, comment posts and site search still reach the database on every request, so the tier must survive those even with a perfect cache. And the managed service limits some privileges, so a CMS plugin that expects full control of the server may not install.

#### Production configuration checklist

| Area | Production guidance (check the current docs for names and limits) |
|---|---|
| **Version and tier** | A current long-term version; Burstable for dev; General Purpose or Business Critical for production. |
| **Networking** | Private access (VNet integration) or Private Endpoint with public access disabled. |
| **Identity** | Microsoft Entra authentication with managed identities where the application supports it; otherwise a password in Key Vault, rotated. |
| **HA and DR** | Zone-redundant HA; a cross-region read replica or geo-redundant backup for DR. |
| **Backup** | PITR retention set to policy. |
| **Monitoring** | Slow query and audit logs to Log Analytics; Defender for Databases (open-source relational). |
| **Cost traps** | Business Critical for a blog; replicas nobody reads; storage auto-grow without review. |

**Edge cases and exceptions:**

- **Plugins that need privileges.** Some CMS plugins expect `SUPER` or server-wide settings that a managed service doesn't grant. Check the plugin list against the service's limits before the agency builds on it.
- **Version upgrades follow the CMS.** Moving MySQL to a newer major version is only safe when the CMS supports it. Check the vendor's support matrix first, then test on a restored copy.
- **Purging the cache after a correction.** An article fixed in the CMS still shows the old text at the edge until the cache expires. The agency's publish step should purge the changed paths.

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

Shape only — check the current CLI for supported versions and tier names.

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

**War story.** The agency's first deployment runs the CMS's database on a Burstable server "because it is only a blog". Launch-day traffic from a press mention drains the CPU credits within an hour and page loads crawl. Putting **Azure Front Door caching** in front of the CMS does more than any database upgrade: most blog pages are the same for every reader. The database moves to General Purpose anyway, but the lesson is about the layer above it.

**Interview check.** *When would you pick MySQL flexible server over PostgreSQL flexible server for a new app?* One line: when the application or its vendor requires MySQL; otherwise default to one open-source engine your platform team supports well.

> 🔗 **Deep dive:** the Database Internals track does not cover MySQL on its own, but the shadow-table technique that MySQL's online schema change tools use is explained in [Shadow tables: when the shape changes too much](#db-schema-migrations/h-shadow-tables-when-the-shape-changes-too-much), and Front Door caching is in [Chapter 2](#azs-networking).

## NoSQL

### Azure Cosmos DB

#### What it is and the problem it solves

**In plain English:** Cosmos DB stores JSON documents, spreads them across many machines by a key you choose, copies them to whichever regions you like, and charges for every read and write in a currency called request units.

Azure Cosmos DB is a **globally distributed, multi-model** database service. You store items (JSON documents, in the main API) in **containers**, spread them across **partitions** by a key you choose, and replicate the whole account to as many Azure regions as you like. Reads and writes by key come back in single-digit milliseconds, and capacity is measured and sold in **request units (RU)**.

**The everyday analogy:** a chain of identical post-office sorting rooms, one in every city you serve. Every parcel has an address label (the partition key); each room knows exactly which pigeonhole holds which address, so finding a parcel by its label is instant. Asking "find every parcel containing a blue jumper" means opening every pigeonhole in every room, which is slow and expensive. Cosmos DB rewards you for knowing the label.

Where the analogy breaks: a real sorting room could split one enormous address across two pigeonholes. Cosmos DB can't split a logical partition, which is exactly why one huge tenant needs a hierarchical key rather than a bigger room.

**APIs.** Cosmos DB offers several APIs over its storage engine, so you can use a familiar wire protocol:

| API | What it is for |
|---|---|
| **NoSQL** | The native API: JSON items, a SQL-like query language, the newest features first (vector search, full-text and hybrid search, hierarchical partition keys, change feed modes). The default for new work. |
| **MongoDB** (RU-based) | MongoDB wire protocol on the Cosmos DB engine and RU model, for apps already written against MongoDB. |
| **MongoDB vCore** | A separate, vCore-based MongoDB-compatible service sold under the Cosmos DB family; Microsoft has been rebranding it, so check the current docs for its name and status. |
| **Apache Cassandra** | Cassandra Query Language over Cosmos DB, for Cassandra apps. |
| **Apache Gremlin** | Graph traversals. |
| **Table** | The Table Storage API with Cosmos DB's indexing and global distribution (see Chapter 3). |
| **PostgreSQL** | Distributed PostgreSQL (Citus). For new sharded PostgreSQL, Microsoft's direction is **elastic clusters** on PostgreSQL flexible server; check the current docs. |

Choose the API **once**, at account creation. Use NoSQL unless you are bringing an existing MongoDB, Cassandra or Gremlin application.

**Request units and capacity models.** Every operation costs RUs: a point read of a 1 KB item by its ID and partition key costs about 1 RU; writes, queries and larger items cost more. You pay for RUs in one of three ways:

- **Provisioned manual.** You set RU/s on a container or a shared database. Predictable, and cheapest for steady load.
- **Provisioned autoscale.** You set a **maximum** RU/s; Cosmos DB scales between 10% of that maximum and the maximum, per hour. Right for spiky but busy workloads. **Dynamic scaling** (GA 2024-09-25) scales each region and each physical partition independently, so a quiet region or partition does not pay for a busy one.
- **Serverless.** You pay per RU consumed and for storage, with no provisioning. Right for dev, test and light, intermittent workloads. Serverless has narrower limits than provisioned (for example on regions and per-container storage); check the current docs for the numbers.

Two newer features apply to provisioned throughput only:

- **Burst capacity** (GA 2023-05-23) lets a partition use idle capacity it accumulated earlier to absorb short spikes. It costs nothing extra and is **not guaranteed**. Not available on serverless.
- **Priority-based execution** (GA November 2025) lets you mark requests as low priority; when a partition is short of RUs, low-priority requests are throttled first. Use it so a nightly backfill cannot throttle checkout. Not available on serverless.

**Partitions and limits.** This is the part that decides whether a Cosmos DB design scales:

| Limit | Value |
|---|---|
| **Logical partition** (all items with one partition key value) | **20 GB** of storage, and effectively **10,000 RU/s** |
| **Physical partition** (the unit Cosmos DB places on servers) | Up to **10,000 RU/s** and **50 GB** |
| **Hierarchical partition keys** | Up to **3 levels**, set when the container is created (GA 2023-05-23) |

A logical partition can never be split. If one tenant, user or device can exceed 20 GB or needs more than about 10,000 RU/s, that key is wrong. **Hierarchical partition keys** fix this: with a key of `/tenantId` then `/learnerId`, one large tenant spreads across many physical partitions, while queries that name the tenant still go only to that tenant's partitions. And since 2026-06-02, **changing a container's partition key** is GA, so a wrong key is no longer a full rebuild. It is still a data migration, so treat it as a project, not a setting. The partitioning documentation also describes **global secondary indexes** as an option for queries on other fields; their GA status is not confirmed, so check the current docs.

**Consistency.** Cosmos DB offers five levels, from strongest to weakest: **Strong**, **Bounded staleness**, **Session** (the default), **Consistent prefix** and **Eventual**. Session gives each client read-your-own-writes, which is what most applications expect, at low cost.

**Multi-region writes.** By default an account has one write region and any number of read regions. With **multi-region writes**, every region accepts writes, so users write to the nearest region and a region failure does not stop writes. The price is **conflicts**: two regions can update the same item at nearly the same time. Cosmos DB resolves them with **last writer wins** on a timestamp property by default, or a custom policy. **Strong consistency is not available** with multi-region writes.

**Other capabilities worth knowing:**

- **Change feed**: a persistent, ordered log of changes per container. **Latest version** mode is the default. **All versions and deletes** mode (GA for NoSQL on 2026-06-02) also captures intermediate updates and deletes; it requires **continuous backup**, and changes are readable only within the backup window.
- **Vector search** with the **DiskANN** index (GA November 2024) and **full-text (BM25)** and **hybrid search (RRF)** (GA May 2025), so an AI application can search its operational data without a separate store.
- **Continuous backup** with point-in-time restore, or periodic backup.

#### When to use it and when not

Use Azure Cosmos DB when:

- access is mostly **by key** or within a partition, at high and growing scale;
- you need **low latency in several regions**, or writes that keep working when a region fails;
- the data is naturally **document-shaped**, such as user profiles, carts, activity events, chat history, IoT telemetry and catalogues;
- you want **change feed** to drive projections, search indexes or events;
- an AI feature needs **vector and hybrid search** next to the operational data.

Do not use it when:

- the workload is **relational**: many joins, multi-entity transactions across partitions, ad hoc reporting. Use **Azure SQL** or **PostgreSQL**;
- most queries **cross partitions** with filters on non-key fields. You will pay for scanning every partition, every time;
- the data is small and the team knows SQL. A relational database with a JSON column is simpler and cheaper;
- you need strict serialisable transactions across the whole dataset. Cosmos DB transactions are scoped to one logical partition.

**Sibling comparison.** Cosmos DB versus **Table Storage**: same key-value idea; Cosmos DB adds indexing on every property, global distribution and SLAs, at a higher cost. Cosmos DB versus **PostgreSQL with `jsonb`**: Postgres gives you JSON plus joins and transactions in one region; Cosmos DB gives you elastic scale and multi-region writes with a key-first model. Cosmos DB versus **Azure Managed Redis**: Redis is a cache in memory for values you can rebuild; Cosmos DB is the durable system of record.

**HorizonCloud's design for Horizon Insights.** Manasi's AI assistant stores two things per learner: activity events (lesson started, quiz answered) and chat turns with the assistant. Learners belong to a **tenant**: an enterprise customer, or the consumer tenant for individual learners. One enterprise customer has 40,000 learners, which could exceed 20 GB of history under a single `tenantId` value. So the container uses a **hierarchical key** of `/tenantId` then `/learnerId`. The assistant's main query, "this learner's recent history", names both levels and goes to one partition. A tenant-wide report names only the first level and goes only to that tenant's partitions.

The account runs in **West Europe and UK South** with **multi-region writes**, so UK learners write to UK South and EU learners to West Europe. Chat turns are append-only inserts with unique IDs, so they almost never conflict. The one updatable item per learner, a "progress summary", uses last writer wins on `_ts`, which the team has agreed is acceptable for a summary that is recomputed every hour anyway.

**Worked example: what one assistant exchange costs.** A learner asks the assistant a question. The numbers are illustrative; measure your own with the `x-ms-request-charge` response header.

| Step | Operation | Approximate cost |
|---|---|---|
| Load the progress summary | Point read by ID and full key, about 1 KB | 1 RU |
| Load the last 20 turns | Query within one learner's partition | A few RU |
| Save the learner's turn | Insert, about 2 KB, `turnText` excluded from the index | About 10 RU |
| Save the assistant's reply | Insert, about 2 KB | About 10 RU |

Call it about 25 RU per exchange. At an illustrative peak of 400 exchanges a second, that's 10,000 RU/s, which is why the autoscale maximum is set to 20,000: headroom for the change feed projector and for spikes, while autoscale bills each hour for the highest throughput it actually scaled to, never less than 10% of the maximum.

> **Boundary check:** single-digit millisecond latency is a promise about point reads and writes in your local region. Cross-partition queries, large items and stronger consistency across regions cost more RUs and more time. Transactions, through stored procedures or transactional batch, only cover items in one logical partition: there is no transaction across two learners.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **API** | NoSQL | NoSQL unless migrating a MongoDB, Cassandra or Gremlin app. |
| **Capacity** | **Serverless** | **Autoscale** with a maximum sized from load tests; manual provisioned for flat, predictable load; priority-based execution for background jobs; burst capacity as a bonus, never a plan. |
| **Partition key** | Same as production | Chosen from the top queries; hierarchical where one first-level value can exceed 20 GB or 10,000 RU/s; checked against per-partition RU metrics before go-live. |
| **Indexing** | Default (all paths) | Exclude large paths you never filter on; composite indexes for multi-field `ORDER BY`; vector and full-text index policies only where used. |
| **Networking** | Private Endpoint | Private Endpoint per region (`Sql` sub-resource for NoSQL); `publicNetworkAccess: Disabled`. |
| **Identity** | Entra RBAC | `disableLocalAuth: true` (no account keys); **Cosmos DB Built-in Data Reader/Contributor** data-plane roles for managed identities; control-plane RBAC separate. |
| **Encryption** | Service-managed keys | CMK for regulated data; TLS 1.2. |
| **Regions and HA** | One region | Availability zones on each region; a second region as a read region or with **multi-region writes**; service-managed failover on; an explicit conflict policy. |
| **Consistency** | Session | Session for most apps; Bounded staleness if you need a stated lag bound across regions; Strong only with a single write region and a clear reason. |
| **Backup** | Periodic | **Continuous** (7 or 30 days) for point-in-time restore; required for all-versions-and-deletes change feed. |
| **Monitoring** | Metrics | Diagnostic logs to Log Analytics (resource-specific tables); alerts on **429 rate**, normalised RU consumption per partition, latency and availability. |
| **Cost traps** | Provisioned dev containers | Cross-partition queries; indexing every path on write-heavy containers; multi-region writes in regions you do not need (each region adds its RU/s and storage); over-sized autoscale maximums; per-container throughput on dozens of tiny containers (use shared database throughput). |

**Edge cases and exceptions:**

- **Items have a size limit (2 MB).** A design that appends every chat turn to one "conversation" document grows until writes fail, and every append rewrites the whole item. Store one item per turn.
- **Session consistency is per client session.** Read-your-own-writes holds for the SDK client that wrote. When the next request for the same learner lands on a different API replica, it can read an older version unless you pass the session token along. Return it to the caller, or read from the write response.
- **Old history should expire on its own.** Set a time to live on chat turns instead of running a nightly delete job; expiry runs in the background on spare throughput, without a burst of delete RUs.
- **Update in one region, delete in the other.** With multi-region writes, a concurrent update and delete of the same item is a conflict too. Last writer wins may resurrect or remove it unexpectedly; for items where that matters, use a custom policy or avoid deletes (a status flag plus TTL).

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

How the hierarchical key routes the assistant's two main queries:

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

The autoscale maximum of 20,000 RU/s is an **example**; size it from a load test.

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

Shape only — check the current API version; vector embedding and full-text policies need a newer API version than shown and are left out here.

#### Field notes

**War story.** In the first load test, the assistant's container returns HTTP **429** (too many requests) at only 30% of its total provisioned RU/s. The first version used `/tenantId` alone as the partition key, and the load test, like real life, had one enterprise tenant generating half the traffic. All of that tenant's writes landed on one logical partition, which cannot use more than about 10,000 RU/s however much the container has. The per-partition RU metric showed one partition at 100% and the rest nearly idle. Moving to the hierarchical `/tenantId` then `/learnerId` key spread the tenant across partitions, and the 429s disappeared at the same total RU/s. The original choice looked sensible on a whiteboard; the per-partition metric is now on the go-live checklist.

**Interview check.** *Total RU/s use is low, but you see 429s. What is wrong?* One line: a hot partition: one logical partition key value is taking more than its share, capped at about 10,000 RU/s; fix the key (hierarchical or synthetic) rather than adding RU/s.

> **Mini-challenge:** Manasi suggests a simpler key: `/learnerId` on its own, since every learner is unique. What improves, and what gets worse?
>
> <details><summary>Answer</summary>
>
> Writes and the assistant's main query improve, or at least stay excellent: learners spread evenly, and "this learner's history" still goes to one partition. The tenant-wide report gets worse: with no tenant in the key, "every learner in tenant X" is a fan-out to every physical partition, paying RUs on all of them, and it grows with the whole account rather than with that tenant. The hierarchical key `/tenantId` then `/learnerId` gives both: learner queries hit one partition, tenant queries hit only that tenant's partitions, and a big tenant still spreads.
>
> </details>

> 🔗 **Deep dive:** partition design, RU maths and hot partitions are in [Ch 7 · Cosmos DB partitioning and RU economics](#db-cosmos-partitioning), especially [Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys) and [Throughput modes: manual, autoscale and serverless](#db-cosmos-partitioning/h-throughput-modes-manual-autoscale-and-serverless). Consistency and the change feed are in [Consistency levels in depth](#db-cosmos-modeling/h-consistency-levels-in-depth) and [The change feed: a container's own event log](#db-cosmos-modeling/h-the-change-feed-a-container-s-own-event-log). The hot-partition interview answer is [Q32](#db-interview-tier2/h-q32-total-ru-usage-is-low-but-you-re-getting-429s-how-do-you-find-and-fix-a-hot-partition), and multi-region write strategy is [Q55](#db-interview-tier3/h-q55-shopscale-opens-in-europe-and-the-us-design-the-multi-region-write-strategy-for-carts-catalogue-orders-and-the-ledger).

## Caching

### Azure Managed Redis

#### What it is and the problem it solves

**In plain English:** Redis is a very fast memory that every copy of your app shares. You keep values in it that you'd otherwise fetch from a slower database again and again, and you accept that they can vanish.

**Azure Managed Redis** is Microsoft's current managed Redis service, built on Redis Enterprise software. It keeps data in memory (or, on one tier, in memory plus NVMe flash) and answers simple operations in well under a millisecond. Applications use it as a **cache** in front of slower stores, and as a fast shared store for **sessions**, **rate-limit counters**, **leaderboards**, **distributed locks** and, with the search module, **vector** and **semantic caches**.

**The everyday analogy:** the sticky notes on your monitor. The filing cabinet (your database) holds the truth, but you keep the ten numbers you look up every minute on sticky notes in front of you. If a note falls off, you look it up again. Nothing breaks; it is just slower for a moment.

Where the analogy breaks: your sticky notes are yours alone. A shared cache is a wall of sticky notes the whole office reads, so one wrong note misleads everyone at once, until it expires or someone takes it down.

**The retirement you must plan for.** HorizonCloud, like many companies, started on the older service, **Azure Cache for Redis**. It is retiring:

| Azure Cache for Redis tier | Retires | Disabled from |
|---|---|---|
| **Enterprise** and **Enterprise Flash** | **2027-03-31** | 2027-04-01 |
| **Basic**, **Standard** and **Premium** | **2028-09-30** | 2028-10-01 |

There are reports that new caches will be blocked for existing customers from 2026-10-01; this is not confirmed on the main retirement page, so check the retirement FAQ before you plan to create any new Azure Cache for Redis instance. HorizonCloud's standard is simple: **no new Azure Cache for Redis; migrate existing caches to Azure Managed Redis.**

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

**Tiers.** Azure Managed Redis sizes are grouped by their ratio of memory to vCPU:

| Tier | Memory to vCPU | Good for |
|---|---|---|
| **Memory Optimized** | 8:1 | Large datasets with modest throughput, such as session stores and big catalogues |
| **Balanced** | 4:1 | Most caching workloads; the sensible default |
| **Compute Optimized** | 2:1 | High operation rates on smaller datasets, such as rate limiting and hot counters |
| **Flash Optimized** (public preview) | RAM plus NVMe | Very large datasets at lower cost per GB, where some keys can live on flash |

**Vector search and Flash Optimized.** Vector search (through the RediSearch module) is available on the in-memory tiers, and APIM's AI gateway uses Azure Managed Redis (or another RediSearch-compatible cache) as the backend for its **semantic cache** policies. **Flash Optimized has no vector search.** It is in preview, keeps part of the data on flash, and is not where you put a vector index or a semantic cache. Preview features move, so check the current docs before you plan; HorizonCloud's standard puts every vector and semantic-cache workload on **Memory Optimized**, **Balanced** or **Compute Optimized**.

Other things to know:

- **High availability** (a replica for each shard) is on by default. You can turn it off for dev and test caches; never in production.
- **Clustering.** Data is sharded across the vCPUs of the instance. With the **OSS cluster** policy, clients must be cluster-aware and talk to shards directly (fastest); with the **Enterprise** policy, a proxy presents a single endpoint (simplest for older clients). Check the current docs for a non-clustered option on small sizes.
- **Modules**: RediSearch (search and vectors), RedisJSON, RedisTimeSeries and RedisBloom, with support depending on tier.
- **Active geo-replication** links caches in several regions into one active-active dataset.
- **Persistence** (RDB snapshots or AOF) can write data to disk for faster recovery; a cache is still not a database.
- **Microsoft Entra ID authentication** lets apps connect with managed identities, so you can disable access keys.
- Clients connect over TLS on port **10000** rather than the 6380 of Azure Cache for Redis; check the current docs, and update firewall rules and connection strings when you migrate.

#### When to use it and when not

Use Azure Managed Redis when:

- a read-heavy workload hits the same data again and again (catalogue pages, course metadata, feature flags);
- you need a fast **shared** store across many app instances: sessions, rate limits, distributed locks, idempotency keys with a short life;
- you need a **semantic cache** for an LLM application, through APIM's `llm-semantic-cache-lookup` and `llm-semantic-cache-store` policies or your own code;
- you need sub-millisecond **leaderboards**, counters or pub/sub fan-out.

Do not use it when:

- the data is the **system of record**. A cache can lose data on failover or eviction; persistence narrows that risk, it does not remove it. Keep the truth in SQL, PostgreSQL or Cosmos DB;
- the read pattern has no reuse (every request asks for something new). A cache with a 2% hit rate is a cost, not a speed-up;
- you need complex queries over the cached data. That is a database's job;
- you would put **vector search** on **Flash Optimized**.

**Sibling comparison.** Azure Managed Redis versus **Azure Cache for Redis**: the first is the future, the second is retiring. Versus **Cosmos DB**: Cosmos DB is durable and globally distributed with single-digit millisecond reads; Redis is in-memory and sub-millisecond but holds data you can rebuild. Versus an **in-process memory cache**: in-process is fastest and free but not shared, so it cannot hold sessions or rate limits across replicas. Many designs use both: a small in-process cache for very hot keys in front of Redis.

**Worked example: the catalogue cache on sale day.** Illustrative numbers from the summer sale rehearsal:

1. Product pages are requested 2,000 times a second across the Shop's replicas.
2. The API uses cache-aside: look up `product:{sku}` in Redis; on a miss, read SQL, then store the result with a five-minute TTL.
3. With a 95% hit ratio, Azure SQL Database sees about 100 catalogue reads a second instead of 2,000. That headroom is what keeps checkout writes fast.
4. When a merchant changes a price, the API deletes that product's key after the SQL commit, so the next read fetches the new price. The TTL is the safety net if the delete is ever lost.

> **Boundary check:** a cache only speeds up reads that repeat, and it does nothing while it's cold: after a failover, a flush or a migration, the full load hits the database at once. It never makes stale data correct either. You choose how stale each kind of key may be, and price data gets a shorter leash than a course description.

#### Production configuration checklist

| Area | Dev and test | Production |
|---|---|---|
| **Tier** | Smallest Balanced size, HA off | Balanced for general caching; Memory Optimized for large session stores; Compute Optimized for high operation rates; **never Flash Optimized for vector or semantic caches**. HA on. |
| **Clustering** | OSS cluster | OSS cluster policy with a cluster-aware client (StackExchange.Redis and most modern clients); Enterprise policy only for clients that cannot handle clustering. |
| **Networking** | Private Endpoint | Private Endpoint; public network access disabled; firewall and NSG rules updated for port 10000. |
| **Identity** | Entra ID | **Microsoft Entra ID authentication** with managed identities; **access keys disabled**; access policies scoped per app. |
| **Encryption** | TLS | TLS only; CMK for regulated data where supported. |
| **HA and DR** | — | Zone redundancy where the region supports it; active geo-replication only where a second region must serve the same cached state (sessions in active-active web tiers). |
| **Data safety** | — | TTLs on every key; eviction policy chosen deliberately (`volatile-lru` or `allkeys-lru`); persistence only where a cold start would be harmful. |
| **Migration** | — | New Azure Managed Redis instance alongside the old cache; switch apps by configuration; let caches warm or pre-load; for sessions, accept a one-off re-login or dual-read for one session lifetime. |
| **Monitoring** | Metrics | Alerts on memory use, server load, evictions, connected clients and cache hit ratio; diagnostic logs to Log Analytics. |
| **Cost traps** | HA left on in dev | Over-sizing "for headroom" (scale up is online); keys with no TTL growing forever; active geo-replication where a regional cache would do; paying for an old Azure Cache for Redis and the new service in parallel for months. |

**Edge cases and exceptions:**

- **The stampede.** When a hot key expires, every replica misses at once and stampedes the database. Add jitter to TTLs, refresh hot keys early, or let one caller rebuild while the others wait; the patterns are in [the cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd).
- **Multi-key commands on a cluster.** With the OSS cluster policy, a command touching keys in different hash slots fails with a `CROSSSLOT` error. Keep keys that are used together in one slot with a hash tag, such as `{cart:123}:items` and `{cart:123}:total`.
- **NoEviction means full is an error.** The semantic cache runs with `NoEviction` for RediSearch, so when memory fills, writes fail instead of old entries leaving. Put a TTL on every cached answer and alert on memory well before 100%.
- **One giant key lives on one shard.** A single huge hash or list can't be spread, so its shard runs hot while the others idle. Split big values by ID range or date.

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

Two instances, on purpose. The sessions and catalogue cache has a different eviction policy, size and blast radius from the semantic cache; mixing them means a flood of cached prompts can evict every learner's session. They also live in different regions on purpose. The sessions and catalogue cache, `amr-horizon-cache-prod-uks`, sits in UK South next to the APIs that read it on every request. The semantic cache, `amr-horizon-semcache-prod-weu`, sits in West Europe next to the Foundry resource from [Chapter 8](#azs-ai-data), so cached prompts and answers stay in the same EU data zone as the model calls they replace.

#### Configure it

Azure Managed Redis uses the `Microsoft.Cache/redisEnterprise` resource type and the `az redisenterprise` CLI. SKU names, the access-keys property and the Entra access policy resources are recent; shape only — check the current API version and CLI before you run them.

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

RediSearch needs the `NoEviction` policy on the database in many configurations; check the current docs. For the sessions cache, which has no search module, use an LRU eviction policy instead.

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

Connecting from .NET with a managed identity (the `Microsoft.Azure.StackExchangeRedis` package adds Entra token handling to StackExchange.Redis):

```csharp
var options = await ConfigurationOptions
    .Parse("amr-horizon-cache-prod-uks.uksouth.redis.azure.net:10000")
    .ConfigureForAzureWithTokenCredentialAsync(new DefaultAzureCredential());
options.Ssl = true;
var redis = await ConnectionMultiplexer.ConnectAsync(options);
```

The host name format and extension method are shape only — check the current client library docs.

#### Field notes

**War story.** The first migration plan for the sessions cache was "export an RDB file from the old Premium cache, import it into Azure Managed Redis, switch over at midnight". It worked in test. In production, the cut-over window ran long because the old connection strings were in five places: two app settings, a Key Vault secret, a Container Apps secret and a forgotten health-check script still pointing at port 6380. Every learner was logged out once, which the team had agreed to accept, and the health check paged the on-call engineer twice before someone found it. The new runbook starts with a search of every repository and configuration store for the old host name and port.

**Interview check.** *Azure Cache for Redis Premium is retiring. What do you migrate to, and by when?* One line: Azure Managed Redis, before 2028-09-30 for Basic, Standard and Premium (2027-03-31 for Enterprise tiers), choosing an in-memory tier if you need vector search.

> **Mini-challenge:** Spot the bug. The price-update handler does: (1) update the price in SQL and commit; (2) delete `product:{sku}` from Redis. The catalogue cache keys are written without a TTL "because prices rarely change". During the sale, Redis has a brief failover and step 2 times out. What do buyers see, and for how long?
>
> <details><summary>Answer</summary>
>
> They see the old price, indefinitely. The delete failed, the key has no TTL, and nothing else will ever replace it, until the next price change for that product or a cache flush. Three fixes, best used together: a TTL on every key as a safety net; a retry of the delete (or a queued invalidation) when it fails; and versioned keys, where the product's version from SQL is part of the key, so an old entry is simply never read again. Checkout must also price from SQL, never from the cache, so a stale page can't become a wrong charge.
>
> </details>

> 🔗 **Deep dive:** cache-aside, invalidation and the risk of showing wrong data are in [Caching: the cheapest speed-up, and the easiest way to show wrong data](#services-data/h-caching-the-cheapest-speed-up-and-the-easiest-way-to-show-wrong-data) and [Code: caching with Azure Managed Redis](#services-data/h-code-caching-with-azure-managed-redis); Redis where consistency really matters in [Azure Managed Redis for buying power, with care for consistency](#fin-risk-settlement/h-5-azure-managed-redis-for-buying-power-with-care-for-consistency); semantic caching economics in [Semantic caching: answering the same question once](#llmops-finops/h-semantic-caching-answering-the-same-question-once); and its risks for RAG in [Semantic caching: reusing answers, carefully](#rag-multimodal-latency/h-semantic-caching-reusing-answers-carefully). APIM's AI gateway is configured in [Chapter 5](#azs-integration).

## Decision matrix for this chapter

| You need… | Choose | Runner-up | Why |
|---|---|---|---|
| A new SQL Server-shaped app database | Azure SQL Database, vCore General Purpose | Hyperscale | Fully managed; vCore lets you see and scale each resource |
| A database that will grow large or needs many read replicas | Azure SQL Database **Hyperscale** | Business Critical | Stateless compute, page servers, up to 30 named replicas; cannot go back to DTU |
| Intermittent or dev workloads on SQL | Azure SQL Database **serverless** | DTU Basic | Per-second billing; auto-pause in General Purpose |
| Lift-and-shift with SQL Agent, cross-database queries, CLR | Azure SQL **Managed Instance**, next-gen General Purpose | SQL Server on VMs | Instance features as a managed service; Elastic SAN storage |
| SSRS, SSIS or SSAS on the box, or OS access | **SQL Server on Azure VMs** (SQL Server 2025) | Managed Instance plus Power BI or Fabric | Full control; you run it |
| Open-source relational | **PostgreSQL flexible server** 18 | MySQL flexible server | Managed community Postgres; PgBouncer built in |
| Many connections from scaling app replicas | PostgreSQL **built-in PgBouncer** on 6432 | App-side pooling only | Transaction pooling; GP and Memory Optimized tiers |
| Multi-tenant Postgres beyond one server | PostgreSQL **elastic clusters** | Cosmos DB | Row or schema sharding with online rebalancing |
| An app that requires MySQL | **MySQL flexible server** | — | Single Server is retired; check current versions |
| Key-based documents at scale, several regions | **Cosmos DB for NoSQL** | PostgreSQL with `jsonb` | Partitioned, multi-region writes, change feed, vector and hybrid search |
| A cache, sessions, rate limits | **Azure Managed Redis**, Balanced | Memory or Compute Optimized | Azure Cache for Redis is retiring |
| A semantic cache or vector index in Redis | Azure Managed Redis, **in-memory tier** with RediSearch | Cosmos DB vector search | Flash Optimized has no vector search |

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

Every HorizonCloud database passes this list before it serves production traffic:

1. **Right engine, right tier, written down:** an architecture decision record that names the engine, tier and the reason; vCore for Azure SQL; General Purpose or Memory Optimized for PostgreSQL; autoscale for Cosmos DB; an in-memory tier for Redis with vectors.
2. **No passwords:** Microsoft Entra authentication with managed identities everywhere it is supported; SQL logins, Postgres passwords, Cosmos DB keys and Redis access keys disabled.
3. **No public endpoints:** Private Endpoints or VNet integration; public network access disabled; Private DNS zones linked from the hub.
4. **Encryption:** TLS 1.2 minimum; customer-managed keys for regulated data.
5. **Zones and regions:** zone-redundant HA in production; a second-region copy (failover group, read replica, Cosmos DB region or geo-replication) with a stated RPO and RTO and a tested failover.
6. **Backups:** retention set to policy; a restore test each quarter; continuous backup for Cosmos DB containers that need point-in-time restore or the all-versions change feed.
7. **Scale design:** PgBouncer for PostgreSQL apps that scale out; a Cosmos DB partition key checked against per-partition metrics; Hyperscale named replicas for reporting instead of reporting on the primary.
8. **Observability and protection:** diagnostic logs and auditing to Log Analytics; Defender for Databases on; alerts on the resource that limits each engine (log IO, connections, 429s, evictions).
9. **Lifecycle:** no new Azure Cache for Redis; PostgreSQL 14 and older on an upgrade plan; Azure Data Studio and DMS (classic) removed from runbooks.
10. **Cost:** Azure Hybrid Benefit where licences exist; reservations for steady production compute; serverless for dev; a monthly review with FinOps of replicas, idle databases and over-sized tiers.

## Check your understanding

1. Your Azure SQL Database on the DTU model sits at 100% during a sale. What's the first thing you need to find out, and why does vCore help?

<details><summary>Answer</summary>

Which resource is saturated: CPU, data IO, log IO or workers. DTU blends them into one number. On vCore you can see each one, and scale or fix the one that's actually limiting; at HorizonCloud it was log IO, fixed by batching commits.

</details>

2. A vendor app uses SQL Agent jobs and a cross-database stored procedure, and one job runs `xp_cmdshell`. Which service is the floor, and what's the conversation with the vendor?

<details><summary>Answer</summary>

SQL Agent and cross-database queries make Managed Instance the floor. `xp_cmdshell` needs the operating system, which would push it to a VM, so you ask the vendor whether that job can change (for example, to write to Blob Storage). If it can, Managed Instance; if not, a VM with a named reason.

</details>

3. What happens if the Learn API scales from 4 to 40 replicas with default pool sizes and no pooler, and which two changes fix it?

<details><summary>Answer</summary>

Each replica opens up to its pool's maximum, the total passes the server's `max_connections`, and new replicas fail to connect. Turn on built-in PgBouncer (port 6432, transaction pooling, General Purpose or Memory Optimized) and shrink each replica's pool.

</details>

4. Total RU/s on a Cosmos DB container is at 30%, yet requests get 429s. What do you look at, and what's the usual fix?

<details><summary>Answer</summary>

The per-partition RU metric: one logical partition is hot and capped at about 10,000 RU/s. Fix the partition key (hierarchical or synthetic) rather than raising RU/s.

</details>

5. Manasi wants the semantic cache on Flash Optimized to save money. What do you say?

<details><summary>Answer</summary>

No: Flash Optimized has no vector search and is in preview. Semantic caches and vector indexes go on an in-memory tier (Memory Optimized, Balanced or Compute Optimized) with RediSearch.

</details>

6. Which would you choose for supplier listings filtered by category and price in one region, by a SQL-skilled team: Cosmos DB or a relational engine?

<details><summary>Answer</summary>

A relational engine (Azure SQL Database or PostgreSQL), with a `json` column for attributes that vary. The access pattern is multi-field filtering, not key lookups across regions.

</details>

## Key takeaways

- Choose by **data shape and access pattern** first, then **team skills**, then **how much control** you need. Most HorizonCloud workloads land on Azure SQL Database, PostgreSQL flexible server or Cosmos DB, with Azure Managed Redis in front.
- For Azure SQL Database, **vCore is the recommended model**. DTU hides which resource is saturated. **Hyperscale** separates compute from storage, gives up to 30 named replicas and cannot move back to DTU. **Serverless** suits intermittent load, with auto-pause in General Purpose.
- **SQL Managed Instance** is for instance features without running servers; **next-gen General Purpose** (GA 2025-11-18) moved its storage to Elastic SAN. **SQL Server on VMs** is for when you need the box; SQL Server 2025 is GA and its Standard edition is much larger than before.
- **PostgreSQL flexible server** supports 14 to 18 GA, with 19 in preview in East Asia only; 14 is out of community support. Turn on **built-in PgBouncer** (port 6432, transaction pooling, not on Burstable) before scaling app replicas, and use **elastic clusters** when one server is not enough.
- **Cosmos DB** rewards a good partition key and punishes a bad one: **20 GB** and about **10,000 RU/s** per logical partition. Use hierarchical keys (up to 3 levels) for big tenants, Session consistency by default, and multi-region writes only with an explicit conflict policy.
- **Azure Cache for Redis is retiring** (Enterprise tiers 2027-03-31, Basic, Standard and Premium 2028-09-30). Move to **Azure Managed Redis**, and keep vector and semantic caches off **Flash Optimized**.
- Every database gets Entra-only identity, private networking, zone redundancy, a tested restore and a named owner.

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
