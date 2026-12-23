---
title: Module 11 answers · Caching and Distributed State Management (Q501–Q550)
track: Solution Architect Interview Encyclopedia
date: 2026-12-11
summary: Full architect answers to the Module 11 questions. They cover moving to Azure Managed Redis, clustering and persistence, eviction, hot and big keys, stampede, avalanche and penetration, write strategies and invalidation, in-process caches, distributed locks and sessions, geo-replicated state and edge caching with Front Door. Each answer gives the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

This page answers 50 interview cases about caching and shared state in busy systems. A cache makes reads fast, but it can serve old, missing or private data if you design it badly.

## Learning objectives

After reading this page, you'll be able to:

- Plan a safe move to Azure Managed Redis, including tiers, clustering and persistence
- Find the cause of eviction, hot key, big key and stampede problems
- Keep cached data in step with the database when both change
- Choose safe designs for locks, sessions and data shared between regions
- Decide what a global edge cache may store, and for how long

## In short

This page has the full answers to Module 11 of the [Solution Architect Interview Encyclopedia](#sa-index-3). All the questions treat a cache as a copy of the truth that can easily break. The topics are:

- moving from Azure Cache for Redis to Azure Managed Redis, clustering and persistence (saving data to disk);
- memory pressure, eviction (removing keys to free memory), hot keys and big keys;
- stampede, avalanche and penetration (three ways a cache stops protecting the database);
- write strategies, invalidation (removing old values) and in-process L1 caches (caches inside the application's own memory);
- distributed locks, sessions and geo-replicated state (data copied between regions);
- edge caching with Front Door.

**All 50 answers are here: Q501–Q550.** The next module is in [Module 12 answers](#sa-m12). The titles are also listed in [Index Part 3](#sa-index-3/h-module-11-caching-and-distributed-state-management-q501-q550).

Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless). [Module 2 answers](#sa-m02) (AKS and containers). [Module 3 answers](#sa-m03) (cloud networking and hybrid). [Module 4 answers](#sa-m04) (edge, load balancing and API gateways). [Module 5 answers](#sa-m05) (microservices and distributed patterns). [Module 6 answers](#sa-m06) (messaging and event streaming). [Module 7 answers](#sa-m07) (GenAI, LLMs and RAG). [Module 8 answers](#sa-m08) (AI agents and Responsible AI). [Module 9 answers](#sa-m09) (.NET runtime and concurrency). [Module 10 answers](#sa-m10) (.NET web APIs and data access).

We checked product behaviour, tiers, limits and retirement dates against Microsoft Learn and the Redis documentation in December 2026. The pages we used are listed under Sources. Azure Managed Redis is still changing:

- Anything we could not confirm is marked "check the current docs".
- Code marked "shape only" shows the idea. It is not a tested API call.
- All companies and numbers in the questions are made up.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening. The hidden limit or link between parts. How to prove it with a metric, log or query. |
| **2. Production architectural fix** | First reduce the harm. Then the lasting fix. Then the guardrail (a rule that stops it happening again). You get the exact Azure settings, and short code where it helps. |
| **3. Key trade-offs** | What the fix costs, and when you would choose something else. |
| **Follow-up** | The bar-raiser's (strict senior interviewer's) next question, with a 2–3 sentence answer. |

> **Interview tip:** Say your answer out loud before you read ours. Spend 30 seconds on the root cause and how you would prove it. Spend two minutes on the fix, in order. Spend 30 seconds on trade-offs. Interviewers notice when you pick a bigger SKU (size you buy) before you name the real limit.

## Azure Managed Redis platform: tiers, migration, clustering and persistence (Q501–Q510)

These cases cover moving to **Azure Managed Redis**. They also cover clustering (splitting data into parts), persistence (saving to disk) and access safety.

### Q501. Sequencing 180 caches before two retirement dates

> **Scenario.** A UK insurer runs 180 Azure Cache for Redis instances across 40 teams. 12 use the Enterprise tier, which retires on 31 March 2027. The rest use Basic, Standard and Premium, which retire in September 2028. In what order do you move them to Azure Managed Redis? What must each team prove before switching?

> **The idea:** A retirement date is a deadline, but the size of each change also matters. Order the moves by risk, and ask each team to prove its client works first.

#### Architectural answer

**1. Root cause / core challenge**

The dates in the question match Learn's retirement FAQ:

- Enterprise and Enterprise Flash retire on 31 March 2027. They are switched off from 1 April 2027.
- Basic, Standard and Premium retire on 30 September 2028. They are switched off from 1 October 2028.

Today is 11 December 2026. So the Enterprise deadline is less than four months away.

The trap is to order the work by number of caches, or by which team volunteers first. The two groups have different risks:

- **The 12 Enterprise caches** have no spare time, but they are the easier move. Azure Managed Redis runs the same Redis Enterprise software. So clients mostly change the hostname (`redisenterprise.cache.azure.net` becomes `redis.azure.net`) and the sign-in details.
- **The 168 Basic, Standard and Premium caches** have time, but much bigger changes:
  - The port moves from 6380 to 10000.
  - Each cache serves TLS (encrypted) or plain text, not both.
  - The cache is clustered (split into parts) by default.
  - There is only database 0.
  - VNet injection (placing the cache inside your own network) and IP firewall rules aren't supported.
  - Keyspace notifications (messages when keys change) aren't available yet.

Use Azure Resource Graph (a query tool across all your Azure resources) to prove where the risk is. Azure Managed Redis uses the same resource type, `Microsoft.Cache/redisEnterprise`, as the retiring Enterprise tier. So separate them by SKU name. Shape only — check the current property paths:

```kusto
resources
| where type in~ ("microsoft.cache/redis", "microsoft.cache/redisenterprise")
| extend skuName = tostring(coalesce(properties.sku.name, sku.name))
| extend family = case(type =~ "microsoft.cache/redis", skuName,
    skuName startswith "Enterprise", "Enterprise (retires 2027-03-31)", "Already AMR")
| extend vnetInjected = isnotempty(properties.subnetId)
| summarize caches = count() by family, vnetInjected, team = tostring(tags.team)
```

Add this information to the result:

- peak used memory and client counts;
- a short survey of each client: library version, use of `SELECT`, keyspace notifications;
- whether the cache holds state (the only copy of data) or only copies.

**2. Production architectural fix**

1. **Wave 0: a landing kit (about four weeks, illustrative).** The platform team builds:
   - a Bicep module (infrastructure code) with a private endpoint, Entra sign-in, access keys off and alerts;
   - a tested client configuration for each programming language;
   - a memtier (load test tool) setup and a runbook (written steps).
2. **Wave 1: the 12 Enterprise caches. Finish one month early.**
   - For geo-replicated groups, add an Azure Managed Redis instance to the existing group. Let it sync, move clients, then remove the Enterprise member. Learn allows six members in a mixed group during migration. But you cannot scale while the group is mixed.
   - For the others, move them yourself: create the new cache, copy or reload the data, and change the configuration.
   - Keep the same clustering policy as the old cache. You can't change it after creation.
   - Use the in-place migration tool only if you can accept no rollback. Learn says Enterprise tooling can't be paused, cancelled or rolled back.
3. **Waves 2 to 4: Basic, Standard and Premium, lowest risk first.**
   - Pilots first: cache-aside caches (the app loads missing data from the database) with cluster-aware clients.
   - Then sessions and caches that hold state.
   - Last, VNet-injected caches and users of keyspace notifications. They need a new design ([Q503](#sa-m11/h-q503-replacing-vnet-injection-with-private-endpoints)), so start that design now.
   - Aim to finish months before September 2028.
4. **What each team must prove before cut-over (the switch):**

| Gate | Evidence |
|---|---|
| Connectivity | New hostname and port 10000 are in configuration, not in code. The name resolves to the private IP from every caller. |
| Authentication | Managed identity (an Azure-managed account for the app) with Entra. Token refresh works for 24 hours. No access keys. |
| Clustering | Cluster-aware client or Enterprise policy. Tests show no `CROSSSLOT` or `MOVED` errors. Only database 0 is used. |
| Sizing | Peak used memory ÷ 0.8 (Learn reserves about 20%). Then a load test at peak with real key sizes. |
| Resilience | A reconnect drill passed outside production. |
| Data and rollback | A plan to reload, import or dual-write (write to both). The old cache is kept for an agreed time. A configuration switch can point back to it. |

There is a cheap reconnect drill outside production. Learn says changing the access-key setting disconnects every client.

5. **Guardrails.**
   - Azure Policy blocks new `Microsoft.Cache/Redis` resources.
   - Each week, leadership gets a Resource Graph report of the caches left, by team.

**3. Key trade-offs**

- **One central kit or each team alone.** The kit costs one month at the start. But then 40 teams do not repeat the same port, sign-in and DNS mistakes.
- **Enterprise first** fills the team's time in early 2027. Basic, Standard and Premium pilots can run at the same time with other people.
- **The in-place tool** saves configuration changes now. But all clients move at once, and you don't choose the moment. The old hostname is deleted later, so every client must change anyway.

#### Follow-up question and quick answer

> **Follow-up:** Why not run the migration tool on all 180 caches in one weekend?
>
> **Quick answer:** You can't choose when the switch happens, and every client moves at once. Learn says the tool does not work for VNet-injected or geo-replicated caches. It won't copy data for caches with private endpoints or clustering. Enterprise tooling has no rollback. You would still have to change every hostname later, because the old one is deleted.

> 🔗 **Go deeper:** [Azure Managed Redis](#sd-caching/h-azure-managed-redis) · [Code: caching with Azure Managed Redis](#services-data/h-code-caching-with-azure-managed-redis) · [Migrating classic Front Door and CDN before retirement](#sa-m04/h-q156-migrating-classic-front-door-and-cdn-before-retirement)

### Q502. Weekend cut-over strands 40 of 70 services

> **Scenario.** A car rental company moves a Premium cache to Azure Managed Redis over a weekend. On Monday, 40 of its 70 services cannot connect, though the new cache reports healthy. What changed in address, port and sign-in? How should the switch have been practised and made easy to undo?

> **The idea:** A healthy server doesn't mean clients can reach it. The host name, port, sign-in and clustering rules are a contract, so rehearse the switch and keep a way back.

#### Architectural answer

**1. Root cause / core challenge**

"Healthy" only describes the server side. The cache was fine. But the connection rules that every client depended on had changed. Learn lists the differences:

- **Hostname.** `name.redis.cache.windows.net` becomes `name.region.redis.azure.net`. Some service may read the old host from a forgotten Key Vault secret or Helm value. It still points at Premium, or at nothing.
- **Port.** TLS moves from 6380 to 10000. Shard ports (ports for each part of the cache) move from 13xxx/15xxx to the 85xx range. A Premium cache could serve TLS and non-TLS together. Azure Managed Redis serves only one of them. Outbound firewall or NSG (network security group) rules that allow only 6380 cause timeouts.
- **Authentication.** On a new instance, Microsoft Entra ID sign-in is on and **access-key sign-in is off by default**. Every service that sent the old key fails to sign in. Entra also needs TLS, the object ID as the user name, and a new token before the old one expires. Groups aren't supported.
- **Clustering.** The default OSS policy gives the client the shard addresses and `MOVED` replies ("go to another shard"). Some clients do not understand clusters, and some networks block 85xx. Then some keys work and others fail.
- **Databases.** Only database 0 exists. Any code that calls `SELECT 3` breaks.

The 30 services that worked were probably newer ones that already used a managed identity.

To prove it, group the 40 failures by their first error:

- DNS failures (the name does not resolve)
- connection timeouts
- sign-in rejections
- `MOVED` or `CROSSSLOT` errors
- database-index errors

Run `az redisenterprise test-connection` from each service's subnet. It uses Entra by default. In a few minutes, you can separate network problems from identity problems.

**2. Production architectural fix**

1. **Reduce the harm first.** Point the 40 services back at the Premium cache, which you kept.
   - For cache-aside data, this is only a configuration change.
   - Some data may have been written only to the new cache since the weekend. Copy and check that data first.
   - Turning access keys back on looks quicker. But Learn says changing that setting disconnects **all** clients, including the 30 that work. It also fixes only one type of failure.
2. **Treat the address as a shared setting, not text in code.** Each service reads host, port, TLS and sign-in mode from one set of App Configuration keys. Code never builds the connection itself. Shape only; the extension method names are from the `Microsoft.Azure.StackExchangeRedis` README:

```csharp
var redis = cfg.GetSection("Redis");          // per-service: Host, Port, ClientId
var opts = new ConfigurationOptions
{
    EndPoints = { { redis["Host"]!, redis.GetValue<int>("Port") } }, // 10000
    Ssl = true,
    AbortOnConnectFail = false
};
await opts.ConfigureForAzureWithUserAssignedManagedIdentityAsync(redis["ClientId"]!);
var mux = await ConnectionMultiplexer.ConnectAsync(opts);
```

3. **Practise for each service, not for each cache.**
   - Build a staging Azure Managed Redis with the same policy, sign-in and private endpoint as production.
   - Add an automatic test to every service's build pipeline. It must:
     - connect and sign in with the service's own identity;
     - write and read keys that fall in different slots (key groups);
     - run the service's Lua scripts;
     - confirm the service never calls `SELECT`.
   - Add a start-up check. The service reports "not ready" on sign-in or redirect errors. So a bad switch never receives traffic.
4. **Switch in waves, and make it easy to undo.**
   - Start with a canary (a small first test): two low-risk services. Then move batches of about ten (illustrative).
   - Keep Premium running and unchanged for an agreed time.
   - Caches with no state can switch either way. Caches with state (sessions, carts) write to both until you can drop the old copy.
   - To roll back, change the same setting. Practise this once on purpose.
5. **Don't hide the change behind DNS.**
   - A private CNAME (DNS alias) to the new host fails the TLS name check, unless every client sets `sslHost`.
   - Learn's migration tool does keep the old hostname working with the same key.
   - But it moves every client at once, at a time you don't choose.
   - It doesn't support VNet-injected caches. It skips the data copy when the old cache has private endpoints or clustering.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Shared connection settings for each service | Waves and rollback are simple setting changes | You must change all 70 services once |
| Entra with managed identity | No keys to leak or change | You must test token refresh. Groups are not supported. |
| Switch everything in one weekend | Only one change window | Monday's outage, with no way to roll back part of it |
| Migration tool | No client change on day one | You do not control the timing. The hostname change only happens later. |

#### Follow-up question and quick answer

> **Follow-up:** Why did some cluster-aware services fail on only some keys?
>
> **Quick answer:** With the OSS policy, the first connection goes to port 10000. Then the client opens direct connections to the shards on 85xx ports, which it learns from the cluster. If outbound rules allow only 10000, keys on the first shard work and the others time out. Allow the whole 85xx range. Don't write fixed port numbers, because Learn says those ports can change.

> 🔗 **Go deeper:** [Azure Managed Redis](#sd-caching/h-azure-managed-redis) · [What a managed identity really is](#sec-managed-identity/h-what-a-managed-identity-really-is) · [Leaked resource key to Entra-only access](#sa-m07/h-q307-leaked-resource-key-to-entra-only-access)

### Q503. Replacing VNet injection with private endpoints

> **Scenario.** A health appointment platform's Premium cache sits inside a locked subnet with forced tunnelling. Azure Managed Redis cannot be placed inside a subnet the same way. How do you redesign the connection with private endpoints and DNS? What changes for firewall rules and on-premises clients?

> **The idea:** A **private endpoint** gives a service a private IP inside your network, but the service itself stays outside. So the network controls, DNS and firewall design all change.

#### Architectural answer

**1. Root cause / core challenge**

Learn says clearly that Azure Managed Redis doesn't support VNet injection or IP firewall rules. If your current cache uses injection, you move to Private Link (a private way to reach an Azure service). The security design turns around:

- **Injection** put the cache's servers in your subnet. So your NSGs, routes and forced tunnel (all traffic sent through your firewall) also controlled what the cache itself needed. That is why you had so many exceptions.
- **A private endpoint** puts only a network card with a private IP in your subnet. The cache runs in Microsoft's network. Before, you protected the cache's subnet. Now you control who can reach one IP, and make the name resolve to that IP.

Three side effects often surprise teams:

- Clients still connect to `name.region.redis.azure.net` on port 10000, never to the privatelink name. Otherwise the TLS check fails. The private DNS zone is `privatelink.redis.azure.net`, and the private endpoint group ID is `redisEnterprise`.
- Learn's private-link FAQ says network policies for private endpoints are off by default. Until you turn them on, NSG and UDR (user-defined route) rules don't apply to private endpoint traffic.
- If you delete every private endpoint, the cache goes back to public network access. Set `publicNetworkAccess` to Disabled yourself.

**2. Production architectural fix**

1. **Build the new cache next to the old one.** Create Azure Managed Redis with `publicNetworkAccess` Disabled. Put its private endpoint in a separate private endpoint subnet in the data spoke (the data network), not in the old injected subnet. Shape only:

```bash
az network private-endpoint create -g rg-appt-net -n pe-appt-redis \
  --vnet-name vnet-appt-data --subnet snet-private-endpoints \
  --private-connection-resource-id "$AMR_ID" \
  --group-ids redisEnterprise --connection-name appt-redis
az network private-endpoint dns-zone-group create -g rg-appt-net \
  --endpoint-name pe-appt-redis -n default --zone-name redis \
  --private-dns-zone "$HUB_ZONE_ID"   # privatelink.redis.azure.net, owned centrally
```

2. **DNS.**
   - Keep one `privatelink.redis.azure.net` zone in the hub (central network). Link it to the VNet of the DNS Private Resolver. The spokes already send their DNS queries to the resolver.
   - Prove it: run `nslookup` on the cache hostname from every client subnet. It must return the private IP.
3. **Firewall and NSG rules.**
   - Remove the old rules that let client subnets reach the cache subnet on 6380 and the 13xxx/15xxx shard ports.
   - Allow client subnets to reach the private endpoint IP on 10000 and the 85xx range used by the OSS policy. Learn says those ports can change, so allow the range, not a list.
   - Turn on `NetworkSecurityGroupEnabled` (or `Enabled`) on the private endpoint subnet. Without this, the NSG does not apply.
4. **Forced tunnelling.**
   - The cache no longer needs anything in your VNet, so you can remove its exceptions.
   - Client traffic is different. The private endpoint adds a /32 system route (a route to one address). It wins over your 0.0.0.0/0 UDR. So cache traffic goes around the firewall without any warning.
   - If your policy says traffic must be inspected:
     - set `RouteTableEnabled` on the private endpoint subnet;
     - add UDRs on the client subnets for the endpoint's address range, pointing to the firewall. Learn's AMR page suggests a /32 route.
   - Use SNAT (the firewall replaces the source address) so replies return the same way (check the current Private Link inspection guidance).
   - Compare the firewall's TCP idle timeout with the client's keepalive setting.
5. **On-premises clients.**
   - On the on-premises DNS servers, add a conditional forwarder for the public zone `redis.azure.net`. Point it to the resolver's inbound endpoint. Forward the public zone, because the lookup starts with the public name and then follows the alias into privatelink.
   - Open 10000 and 85xx to the private endpoint IP across ExpressRoute or VPN.
6. **Switch.** Run both caches side by side. From each spoke and from on-premises, test name resolution and a signed-in `PING`. Then change the configuration. Keep Premium for a while, so you can roll back.
7. **Guardrails.** An Azure Policy blocks `publicNetworkAccess` Enabled. Learn allows at most 84 private links for one cache. So use central hub DNS, not one private endpoint in every spoke.

**3. Key trade-offs**

- **Sending cache traffic through the firewall** gives an audit record. But it adds delay to every operation, and the firewall can limit speed. For a busy cache, NSG filtering with flow logs is often enough.
- **One private endpoint in the hub, or one in each spoke.** One in the hub is simpler for DNS and for the limit of 84. One in each spoke removes a network hop (step), but creates many more DNS records.
- **Forwarding all of `redis.azure.net`** means on-premises lookups for every Azure Managed Redis name go through Azure. This does no harm, but write it down.
- **The Enterprise clustering policy** needs only port 10000 through the firewall. The cost is lower speed, because all traffic goes through a proxy (a middle server).

#### Follow-up question and quick answer

> **Follow-up:** The security team asks for an IP allow-list on the cache itself, as they had on Premium. What do you say?
>
> **Quick answer:** Azure Managed Redis doesn't support IP firewall rules, so we must control the network path instead. Turn off public access and use private endpoints only. Turn on network policies, then filter by source in the NSG of the private endpoint subnet. Add Entra sign-in, so even an IP that can reach the cache still needs an identity.

> 🔗 **Go deeper:** [Azure DNS Private Resolver: inbound, outbound and forwarding rulesets](#az-private-endpoints-dns/h-azure-dns-private-resolver-inbound-outbound-and-forwarding-rulesets) · [Private endpoint network policies: NSGs and UDRs](#az-private-endpoints-dns/h-private-endpoint-network-policies-nsgs-and-udrs) · [Proving SQL private endpoint traffic crosses the firewall](#sa-m03/h-q113-proving-sql-private-endpoint-traffic-crosses-the-firewall)

### Q504. Moving a 90 GB RediSearch cache in 60 seconds

> **Scenario.** A loyalty platform must move a 90 GB Enterprise tier cache with points balances and RediSearch indexes to Azure Managed Redis before Enterprise retires. Writes may stop for at most 60 seconds. Do you export and import, write to both, or rebuild from the main record system? What does each risk?

> **The idea:** First ask whether the cache is a copy or the only record. That answer decides how you move it, how long writes can stop and what you can lose.

#### Architectural answer

**1. Root cause / core challenge**

First ask: is this cache a copy, or is it the only record of the points? Are you moving a cache or a database? Then four limits narrow the choice of new cache:

- **Size.** Learn reserves about 20% of memory, so 90 GB ÷ 0.8 = 112.5 GB. That means you need the 120 GB size. Measure the extra memory for indexes too.
- **Tier.** RediSearch (search inside Redis) runs only on the in-memory tiers, not Flash Optimized.
- **Policy.** RediSearch needs the Enterprise or Non-clustered policy. Non-clustered stops at 25 GB. So you need Enterprise, chosen at creation. On Redis 7.4, you must also choose modules (add-on features) at creation.
- **Deadline.** Enterprise is switched off from 1 April 2027.

The risk of each option:

- **Export and import.** Learn says import makes the new cache unavailable and deletes its data. Writes made after the export are lost. You could stop writes from the start of export to the end of import. For 90 GB that takes minutes, not seconds (measure it). So this option alone cannot meet the 60-second limit. Import also rejects keys over 2 GB. It doesn't support storage accounts with firewalls or Private Link.
- **Dual-write (write to both caches).** Learn says it gives no data loss and no downtime. But that is true only if the two writes stay the same.
  - An `INCRBY` (add to a number) may reach the new cache before the old data is copied. Then the balance is only the added amount.
  - The copy job may write an older value over a newer one.
  - When one write fails and the other works, the two caches slowly differ.
- **The in-place tool with data sync.** It needs the `amr-migration-data-preserve` tag set to true. Learn says the sync is best-effort (not guaranteed). You can't pause, cancel or roll back the migration. That is not acceptable for points balances.
- **Join a geo-replication group.** This gives almost no downtime. Learn supports RediSearch and RedisJSON with active geo-replication. But it works only if the old cache was created in a geo-replication group. You cannot add a cache to a group later.

**2. Production architectural fix**

1. **Create the new cache now.** Use Balanced (or Compute Optimized after a load test), 120 GB, Enterprise policy, RediSearch and RedisJSON, with persistence on. Run `FT.CREATE` (create search index) with the same schemas and key prefixes *before* loading data. Then documents are indexed as they arrive.
2. **If a ledger database (a record of every change) is the main record, rebuild and replay. This is the best option.**
   - Load all balances and searchable documents from one consistent copy of the ledger, taken at position X.
   - Then apply every ledger change after X to the new cache. Write the full new value with a version number, not the change. A Lua script updates the balance only if the incoming version is newer.
   - For the final step, use a fence (a short stop for writes): hold writes, apply the last changes, switch the configuration, and continue.
3. **If Redis is the only record, dual-write the full value with a version.**
   - The application runs `INCRBY` on the old cache. It reads back the new balance. It writes that value and its version to the new cache. Never send only the change.
   - A copy job using RIOT-X (a Redis copy tool) writes with the same version check.
4. **Prove both caches match before the fence.**
   - Compare the document counts from `FT.INFO`. Run real production queries on both and compare.
   - Check every balance key, in batches.
5. **Practise on a copy of production size** and time the fence. If applying the last changes takes more than 60 seconds at peak, switch during the quietest time of the week.

```mermaid
sequenceDiagram
    participant API as Loyalty API
    participant ENT as Enterprise cache
    participant LED as Ledger database
    participant MIG as Migrator
    participant AMR as Managed Redis
    MIG->>LED: Snapshot balances at position X
    MIG->>AMR: Bulk load, FT indexes fill as docs land
    LED-->>MIG: Changes after X
    MIG->>AMR: Versioned absolute writes
    API->>API: Fence starts, queue writes
    MIG->>AMR: Drain tail to last position
    API->>AMR: Config flip, resume writes
    Note over API,AMR: Fence measured in rehearsal, budget 60 s
```

**3. Key trade-offs**

| Option | Write downtime | Main risk |
|---|---|---|
| Export and import | Minutes, unless you also replay the changes | Writes after the export are lost |
| Dual-write | About zero | The caches differ because of increments, timing and partial failures |
| Rebuild and replay | A short fence | You need a ledger you can trust, and a way to read new changes |
| Tool with data sync | A short connection break | Sync is not guaranteed, and there is no rollback |
| Geo-replication join | About zero | Works only if the old cache was created in a geo-replication group |

#### Follow-up question and quick answer

> **Follow-up:** During dual-write, a write to the new cache fails. Do you fail the customer's request?
>
> **Quick answer:** No. The old cache is still the source of truth. Put the key in a repair queue, and let a repair job copy the current value with its version. If you fail the request, a problem in the new cache breaks the live service. Do not switch until the repair queue is empty and the match checks pass.

> 🔗 **Go deeper:** [Versioned set: never let an old value overwrite a newer one](#sd-caching/h-versioned-set-never-let-an-old-value-overwrite-a-newer-one) · [The transactional outbox: the dual-write trap](#services-resilience/h-the-transactional-outbox-the-dual-write-trap) · [Dual writes that lose and invent orders](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)

### Q505. Choosing tiers for 400 GB cold and 25 GB hot

> **Scenario.** A media streaming service needs 400 GB for watch progress that each user touches once a day. Its 25 GB suggestions cache runs 900,000 operations a second at peak. Which Azure Managed Redis tier do you pick for each, including the Flash Optimized preview? What load test proof settles it?

> **The idea:** Data that is large but rarely read runs short of memory. Data that is small but very busy runs short of CPU and network. Each needs a different tier.

#### Architectural answer

**1. Root cause / core challenge**

The watch-progress data runs out of memory first. The recommendations data runs out of CPU and network first. Learn's tiers match these needs:

- Memory Optimized: 8:1 memory to vCPU (virtual processor).
- Balanced: 4:1.
- Compute Optimized: 2:1.
- Flash Optimized: keeps keys in RAM and moves rarely used values to NVMe (fast local disk).

The question needs one correction. On Learn's November 2026 pages, not all of Flash Optimized is in preview. Only its A2000 and A4500 sizes are. What *is* in preview is every in-memory size above 350 GB (M500, B500, X500 and up).

**Watch-progress.** About 20% is reserved. So 400 GB of data needs at least 500 GB of total memory. That means the 720 GB size. In memory, that is a preview SKU. Flash at 720 GB is GA (fully released). But Learn's fit test works in both directions:

- Flash is good for mostly reads, a small busy part of the data, and values that are large compared with their keys.
- It is bad for many writes, even access to all data, and long keys with small values.
- On Flash, only 20% of the capacity is RAM (about 144 GB here). And *every key* stays in RAM.

One key per user per film or show means millions of small values, written during playback. This is the worst case for Flash, because the keys alone can fill the RAM first. Change the model to one hash (one key with many fields) for each user. Then:

- the number of keys equals the number of users;
- values become larger;
- today's active users naturally become the busy part.

**Recommendations.** 25 GB ÷ 0.8 = 31.25 GB, so use the 60 GB size. Learn's reference GET (read) speed at 60 GB is about:

- 810,000 a second on Memory Optimized;
- 1.5 million a second on Balanced;
- 2 million a second on Compute Optimized.

These numbers are for reads only, 1 KB values, pipeline 10 (10 commands sent together), and are not guaranteed. Real mixed traffic without pipelining gets less. So try Balanced first. Compute Optimized is the backup. Memory Optimized is not suitable.

**2. Production architectural fix**

1. **Recommendations: Balanced 60 GB, OSS policy.**
   - Use OSS unless you need RediSearch. The Enterprise proxy limits speed and bandwidth.
   - Check the connection limit: 150,000 on Balanced 60 GB and 200,000 on Compute Optimized 60 GB (Learn). Set client pool sizes so that pods × connections stays well below it.
2. **Watch-progress: decide by testing, not by reading the price list.**
   - Start with Flash Optimized 720 GB and the hash-per-user model.
   - Use Memory Optimized 720 GB (preview) only if Flash fails the speed test.
   - Learn doesn't allow scaling between Flash and the in-memory tiers. So a wrong choice means building a new cache.
3. **The load test that decides.** Follow Learn's method:
   - Run memtier_benchmark from a VM in the same region. The VM needs at least the same compute and bandwidth as the cache. Use `-p 10000 --tls --cluster-mode`.
   - Fill the cache first. An empty cache looks too good. So does a Flash cache where all values still fit in RAM.
   - Use real value sizes, the real read:write ratio, the real key skew (some keys much busier), and the real number of connections. Use pipelining only if your application does.

Shape only — check the memtier flags:

```bash
# Recommendations: target 1.3x peak (illustrative), mixed traffic, skewed keys
memtier_benchmark -h recs.uksouth.redis.azure.net -p 10000 --tls --cluster-mode \
  -a "$TOKEN_OR_KEY" --clients=40 --threads=16 --pipeline=1 \
  --ratio=1:9 -d 800 --key-pattern=G:G --key-maximum=25000000 \
  --test-time=1800 --json-out-file=recs-balanced.json
```

4. **Write the pass rules before the test:**
   - p99 (99% of requests are faster than this) is under the target at 1.3× peak (illustrative);
   - CPU and network have spare room;
   - no timeouts during a forced reconnect;
   - for Flash: p99 is measured at 400 GB, not at 40 GB, and stays steady over a full day of use.
5. **Guardrails.** Alert on used memory, CPU and connected clients. Run the test again after any change to the data model. Learn notes that the VMs underneath change over time.

**3. Key trade-offs**

- **Flash or in-memory for watch-progress.** Flash costs less per gigabyte. But reads of rarely used data are slower, because they come from NVMe. Flash has no active geo-replication, no RediSearch, no Bloom or TimeSeries, and no Non-clustered mode.
- **Preview SKUs** come with preview terms. That is a risk for a production system.
- **Compute Optimized for recommendations** gives more spare speed at peak. Off-peak it is wasted money, and you can't scale down freely (Learn).
- **Do you need a cache at all?** Data read once a day gets about one hit for each write. Cosmos DB point reads (read one item by its key) may be a better home. Then Redis holds only today's active users.

#### Follow-up question and quick answer

> **Follow-up:** The Flash test passes with 50 GB loaded and fails with 400 GB. Why, and what do you do now?
>
> **Quick answer:** Flash fills RAM first, so a small test reads everything from memory. At 400 GB, more values come from NVMe, and keys fill the 20% RAM part. Compare the number of keys with the RAM, change the model to fewer, larger keys, and test again. If it still fails, move the rarely used data to a database. Do not buy a preview in-memory SKU.

> 🔗 **Go deeper:** [Azure Managed Redis: memory first, then throughput](#sd-numbers/h-azure-managed-redis-memory-first-then-throughput) · [Sizing: how big should the cache be?](#sd-caching/h-13-sizing-how-big-should-the-cache-be) · [Flash Optimized Redis has no vector search](#sa-m07/h-q326-flash-optimized-redis-has-no-vector-search)

### Q506. CROSSSLOT fix that created a hot shard

> **Scenario.** A game company moves player matching to a clustered Azure Managed Redis with the OSS cluster policy. Lua scripts that update a player and their team now fail with CROSSSLOT errors. A colleague adds the same hash tag to every key, and one shard (part of the cluster) runs at 95% CPU. What is the right key design?

> **The idea:** A clustered cache splits keys into **hash slots** on different shards. One script can only use keys in one slot, so group only the keys that must change together.

#### Architectural answer

**1. Root cause / core challenge**

Every Azure Managed Redis instance is clustered inside. With the OSS policy, the client talks to the shards directly. Learn says clearly that all keys in a multi-key command must map to the same hash slot (one of the fixed key groups).

A Lua script runs atomically (all or nothing) on one shard. Redis requires every key the script uses to be passed in `KEYS`. So scripts have the same limit.

The slot is `CRC16(key) mod 16384`. There is one exception: a hash tag. Then Redis hashes only the text between the first `{` and the next `}`. `player:42` and `party:7` fall in unrelated slots, so the script fails with CROSSSLOT.

The teammate added `{mm}` to every key. This does make the scripts work. But one slot lives on exactly one primary shard, and it can never be split. That shard runs at 95% CPU while the others do nothing. A bigger size won't help: you get more shards, but still one slot.

Changing the policy would not fix it either. With the Enterprise policy, only `DEL`, `MSET`, `MGET`, `EXISTS`, `UNLINK` and `TOUCH` may use keys in different slots. So scripts still need one slot. Non-clustered removes the rule only for caches of 25 GB or less. Learn says it is the slowest option.

How to prove it:

- The load per shard shows one busy shard and the others flat. Check which of these details your tier shows in Azure Monitor.
- Calculate the slots of sample keys in the client (StackExchange.Redis `HashSlot(key)`; shape only — check the current docs). After the change, every key gives the same number.

```mermaid
flowchart LR
    subgraph bad["One tag for everything"]
        K1["tag mm: player:42"] --> S1["One slot"]
        K2["tag mm: party:7"] --> S1
        K3["tag mm: queue:eu"] --> S1
        S1 --> H["Shard 1 at 95% CPU"]
    end
    subgraph good["Tag by party"]
        P1["tag party:7<br/>state and members"] --> SA["Slot A, shard 2"]
        P2["tag party:9<br/>state and members"] --> SB["Slot B, shard 4"]
    end
```

**2. Production architectural fix**

1. **Reduce the harm first.** Turn off the global tag with a feature flag (a switch in configuration). For a few hours, update parties without atomic scripts. Version checks on each key (step 4) keep this safe.
2. **Choose what must be atomic.** The script needs all-or-nothing updates for one party: its members, ready flags and ticket. So use the party as the hash tag. Keep the player's long-term profile on its own key:
   - `{party:7}:state`: a hash with leader, mode, status and version.
   - `{party:7}:members`: player ids, plus a copy of each player's MMR (skill rating) and region, taken when they join.
   - `player:42`: profile and current party id, with no tag. Its own hash spreads it.

   Now the script uses only `{party:7}` keys, so it stays in one slot. Thousands of parties spread over all 16,384 slots and every shard.
3. **Split the shared lists too.** One global queue in a sorted set (a list kept in score order) is itself a hot key. Split it by region, mode and MMR range, for example `{mmq:eu:ranked:b17}`.
4. **For updates across two owners, use a saga (separate steps with fixes on failure), not one script.** Joining a party changes `player:42` and `{party:7}`:
   - write the party side, checking the expected version;
   - then change the player's party id only if it still has the old value;
   - a TTL (expiry time) on pending joins cleans up unfinished ones.
5. **Guardrails.**
   - Add a unit test that calculates the slot for every key pattern. The build fails if two keys in one script differ.
   - Add a code check that rejects a fixed, constant hash tag.
   - Alert when the busiest and quietest shards differ too much in load.

```csharp
// Shape only — check the current docs. Every key in the script shares {party:id}.
static RedisKey State(string partyId)   => $"{{party:{partyId}}}:state";
static RedisKey Members(string partyId) => $"{{party:{partyId}}}:members";

await db.ScriptEvaluateAsync(SetReadyLua,
    new[] { State(pid), Members(pid) },
    new RedisValue[] { playerId, expectedVersion });
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Tag by party | Atomic party updates. Load spreads across shards. | Player data is copied into the party, so it can be old until you sync again |
| One global tag | Every script works | One shard is the limit for ever, so it can't grow |
| Saga across owners | It scales and never gets CROSSSLOT | Short times when data does not match, plus repair code |
| Non-clustered policy | No slot rules | 25 GB limit and the lowest speed. A poor choice for matchmaking at peak. |

A very large clan or lobby would still be one hot slot. Limit its size, or split its members across several tags.

#### Follow-up question and quick answer

> **Follow-up:** Why not use MULTI/EXEC transactions instead of Lua to avoid the slot problem?
>
> **Quick answer:** MULTI/EXEC also runs on one shard, so its keys must share a slot, like a script's keys. It also can't make decisions from values it reads in the middle. So you would need WATCH and retries. The fix is the key design, not the way you make it atomic.

> 🔗 **Go deeper:** [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem) · [Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key) · [Failure mode 4: hot keys](#sd-caching/h-9-failure-mode-4-hot-keys)

### Q507. OSS or Enterprise policy with mixed clients

> **Scenario.** A trading analytics software company must choose the Enterprise or OSS cluster policy on Azure Managed Redis. The data team says the extra proxy step costs 0.3 ms at p99. But half of its 30 client services use libraries that do not understand clusters. Which policy do you choose, and how do you handle the others?

> **The idea:** A **cluster policy** decides how clients find the shards, and you can't change it later on a clustered cache. Choose with every client library in mind.

#### Architectural answer

**1. Root cause / core challenge**

The real limit is that the choice is permanent. Learn says the OSS and Enterprise policies are set at creation and can't be changed. To change, you delete the cache and create it again. Only a Non-clustered cache (25 GB at most) can later move to a clustered policy.

The two policies are different:

- **OSS** follows the Redis Cluster API. Clients connect to port 10000. They run `CLUSTER NODES` to find the shards. Then they talk to each shard directly on 85xx ports, which can change. Learn says this usually gives the lowest delay and the best speed. The client must understand clusters.
- **Enterprise** gives you one address. A proxy (a middle server) sends each request to the right shard, so any client works. But that one proxy node can become the limit on CPU or network. Only `DEL`, `MSET`, `MGET`, `EXISTS`, `UNLINK` and `TOUCH` may use different slots. The `CLUSTER` discovery commands are blocked.
- **RediSearch** works only with the Enterprise and Non-clustered policies.

The 0.3 ms number is a claim, not proof. Learn publishes no number for the proxy cost. It tells you to test your own SKU and traffic. So answer these questions:

- Does 0.3 ms at p99 matter for the quant (trading maths) service's SLO (speed target)?
- Do the 15 other services use the same quant data, or only the same cluster?

**2. Production architectural fix**

1. **Measure before you decide.** Create two temporary caches of the planned SKU, one for each policy.
   - Fill each to about 75%, as Learn's performance guide suggests. An empty cache looks too good.
   - Run `memtier_benchmark` from a VM or pod in the same region and zone as production. Use TLS and port 10000. Add `--cluster-mode` for OSS only.
   - Use the real mix of commands and the real pipeline depth.
   - Record p50, p99 and p99.9 delay, the highest speed, and the proxy node CPU on the Enterprise cache.

   Then compare the difference with the quant target. If the whole request has 2 ms, 0.3 ms matters. If it has 50 ms, it does not matter.
2. **Sort the 30 services into groups.**
   - **Need low delay and can use a cluster.** Some libraries only need a different constructor: Lettuce `RedisClusterClient`, redis-py `RedisCluster`, go-redis `NewClusterClient`, node-redis `createCluster`. StackExchange.Redis needs no change, because `ConnectionMultiplexer` finds the shards itself.
   - **Really stuck.** These are old copies of libraries, built-in SDKs or agents from vendors.
3. **Default: use OSS for the shared cache, and upgrade the others.** Most current libraries support the Cluster API. So a library that "isn't cluster-aware" is usually just an old version or the wrong constructor. For each such service:
   - upgrade the library and use the cluster client;
   - check every multi-key command and script for CROSSSLOT, and add hash tags where needed (see [Q506](#sa-m11/h-q506-crossslot-fix-that-created-a-hot-shard));
   - run an automatic test against an OSS staging cache.

   Do not switch until all 30 pass in staging.
4. **If you can't upgrade, split by workload.** If the stuck services do not use the quant data, give them their own Enterprise-policy cache, sized for their own load. Don't let them decide the speed of the quant service.
5. **If they must share data and can't change,** choose Enterprise for the shared cache. Keep a small OSS cache for the busiest quant keys, filled from the system of record (the main database). Two caches mean two copies, so make one a read-only copy of the other source.
6. **Guardrails.** In the build pipeline, keep a list of libraries. Block client versions that don't support clusters for OSS caches. Write the policy decision in an ADR (architecture decision record), because you can't undo it.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| OSS for everyone | Best speed, no proxy limit | 15 upgrades, CROSSSLOT work, more connections per client (one per shard) |
| Enterprise for everyone | Any client works. A few multi-key commands may cross slots. | The proxy can limit speed. It adds delay (measure it). |
| Two caches by workload | Each group gets the right policy | More cost. Two copies to keep the same if the data overlaps. |
| Need RediSearch | — | You cannot use OSS for that cache |

#### Follow-up question and quick answer

> **Follow-up:** Can you start with Enterprise so everyone can work, and change to OSS later?
>
> **Quick answer:** Not on the same cache. Learn says the OSS and Enterprise policies are fixed for the life of the cache. So you need a new cache and a migration: export and import, dual-write or rebuild. If you expect to need OSS, pay the upgrade cost now, or clearly plan a second cache.

> 🔗 **Go deeper:** [Azure Managed Redis](#sd-caching/h-azure-managed-redis) · [Distributed cache topology](#sd-caching/h-11-distributed-cache-topology) · [Azure Managed Redis: memory first, then throughput](#sd-numbers/h-azure-managed-redis-memory-first-then-throughput)

### Q508. Reconnect storm after a maintenance failover

> **Scenario.** After a normal maintenance failover, a delivery tracking API on 600 pods takes 9 minutes to recover. Yet Azure Managed Redis was working again in 20 seconds. Logs show every pod reconnecting dozens of connections at once. What in the client setup caused this rush? How do you make reconnecting gentle?

> **The idea:** A failover lasts seconds, but badly built clients can make recovery last minutes. Reuse one connection object and spread reconnect attempts over time.

#### Architectural answer

**1. Root cause / core challenge**

Learn says a planned failover (switch to the standby copy) usually ends in under a second. An unplanned one takes 10 to 15 seconds. So the cache did not cause the 9 minutes.

The clients did. "Dozens of connections per pod" means each pod holds many `ConnectionMultiplexer` (the Redis connection object) objects, not one. Common causes:

- a new multiplexer for every request or every scoped service;
- a home-made "pool" of multiplexers;
- `Lazy<ConnectionMultiplexer>` with `abortConnect=true`. `Lazy` remembers the first error. So the code works around it by creating new multiplexers on every error.

With the OSS policy, each multiplexer also connects to every shard. So the number grows again.

The maths, with illustrative numbers: 600 pods × 30 connections = 18,000 TLS handshakes plus `AUTH` (sign-in) in the same second. Learn warns that new connections are rate limited. Then short connect timeouts cause a "connect, fail, retry" loop, with all pods at the same time.

Three things can make it last for minutes:

- **Probes.** Health checks (readiness or liveness) that call Redis make Kubernetes restart pods. Each restart is another burst of new connections.
- **Linux TCP defaults.** Learn says clients may not notice a dead connection for 13 minutes or more.
- **Retries.** Command retries add to the reconnects.

How to prove it:

- The Connections per Second metric jumps far above normal.
- Count connections by client IP from the connection logs, as below. A healthy pod opens one connection per shard, plus subscriptions. A broken one opens dozens.
- Check pod restarts and failed health checks during that time.

```kusto
REDConnectionEvents
| where TimeGenerated between (datetime(2026-12-01 02:00) .. datetime(2026-12-01 02:15))
| where EventType == "new_conn"
| summarize conns = count() by bin(TimeGenerated, 10s), ClientIP
| top 20 by conns
```

```mermaid
sequenceDiagram
    participant P as 600 pods
    participant R as Azure Managed Redis
    participant K as kubelet
    R-->>P: Shards fail over, connections closed
    P->>R: 18,000 connects at once
    R-->>P: New connections throttled
    P->>R: Short timeout, retry in lockstep
    K->>P: Probe hits Redis, fails, restart pod
    P->>R: Cold start bursts again
    Note over P,R: Minutes of throttling instead of 20 seconds
```

**2. Production architectural fix**

1. **Reduce the harm first.**
   - Remove Redis from liveness probes. Liveness should mean "this process is stuck", never "something it depends on is down". See [Q171](#sa-m04/h-q171-database-coupled-probe-drops-new-connections).
   - Readiness can degrade (work in a limited way) instead: read from the system of record, with a bulkhead (a limit on how many calls run at once).
2. **One multiplexer per process.** Register it as a singleton (one shared object) in DI and connect once at start-up. The StackExchange.Redis docs say it is meant to be "shared and reused", never created for each operation.
3. **Let it reconnect by itself, slowly and at different times.** Learn recommends `abortConnect=false` and a 5-second connect timeout. `ExponentialRetry` already adds a random part to each delay. Make the range wider so 600 pods spread out, for example start at 1 s and stop at 30 s (illustrative).
4. **ForceReconnect, with limits.** Use Learn's pattern:
   - create a new multiplexer only on connection or socket errors;
   - set a generous `ReconnectMinInterval` and `ReconnectErrorThreshold`;
   - close the old multiplexer, and handle `ObjectDisposedException`.
5. **Notice dead connections quickly.** Learn recommends `net.ipv4.tcp_retries2=5` for Linux clients. On AKS, set it as a pod or node system setting that your node pool allows (check AKS custom node configuration).
6. **Limit command retries.** Retry once or twice with jitter (a random delay), behind a circuit breaker (it stops calls when many fail). Then retries do not multiply across layers. See [Q239](#sa-m05/h-q239-retry-amplification-across-five-layers). With Entra ID, also add jitter to the token-refresh `AUTH`, as Learn advises.
7. **Guardrails.**
   - Alert on Connections per Second and on connections per pod.
   - Set maintenance schedules so caches don't update at the same time.
   - Practise in staging. Learn notes that changing access-key sign-in disconnects every client. That is a cheap, repeatable test. Chaos tests (planned failures) on the pods also work.

```csharp
// Shape only — check the current docs.
var opts = ConfigurationOptions.Parse($"{host}:10000,ssl=true");
opts.AbortOnConnectFail = false;
opts.ConnectTimeout = 5000;
opts.ReconnectRetryPolicy = new ExponentialRetry(1000, 30000);
await opts.ConfigureForAzureWithTokenCredentialAsync(new DefaultAzureCredential());
var mux = await ConnectionMultiplexer.ConnectAsync(opts);
builder.Services.AddSingleton<IConnectionMultiplexer>(mux);
```

**3. Key trade-offs**

- **Longer retry delays** stop a storm, but one unlucky pod recovers later. For many pods, spreading out is more important than speed.
- **Removing Redis from liveness** means a really broken pod lives longer. ForceReconnect handles that case.
- **ForceReconnect on timeouts** can overload the server even more. Use it only on connection and socket errors, or with generous limits.
- **A fallback to the database** needs its own limit on parallel calls. Otherwise a Redis outage becomes a database outage.

#### Follow-up question and quick answer

> **Follow-up:** Isn't one multiplexer per pod too slow at high request rates?
>
> **Quick answer:** Rarely. It sends many commands together over each connection. Measure first. If large values or blocking commands really fill it, use a small fixed set of multiplexers (two to four), created once, never per request.

> 🔗 **Go deeper:** [Q240 jittered reconnects](#sa-m05/h-q240-jittered-reconnects-for-50-000-iot-gateways) · [Retry budgets: the multiplication nobody does](#messaging-failures/h-retry-budgets-the-multiplication-nobody-does) · [Code: caching with Azure Managed Redis](#services-data/h-code-caching-with-azure-managed-redis)

### Q509. Rider assignments lost to an hourly snapshot

> **Scenario.** A food delivery platform keeps live rider jobs only in Azure Managed Redis, saved hourly with RDB persistence. After a rare full restart, dispatch continues from hour-old data, and riders are sent to orders already delivered. Was persistence the wrong tool? Where should this data live?

> **The idea:** **Persistence** saves a copy of the cache at intervals, so recent writes can be lost. It helps a cache restart, but it doesn't make Redis a safe main record.

#### Architectural answer

**1. Root cause / core challenge**

Persistence (saving data to disk) did exactly what it promises. The design expected something it does not promise.

On Azure Managed Redis, RDB (a full copy saved to disk) makes a snapshot every 60 minutes, 6 hours or 12 hours. 60 minutes is the shortest choice. Each interval starts only after the previous snapshot finishes.

So the gap is longer than an hour. When a failure takes out both the primary and the replica, the cache rebuilds itself from the latest snapshot. Here that data was up to an hour old. But all of it matched, so nothing looked wrong.

Learn also says persistence "is not a data backup or point in time recovery" feature. You also can't read the files or import them anywhere else.

Changing to AOF (a log of every write) would make the gap smaller, but not remove it:

- AOF saves writes once a second. With HA (high availability) it runs only on replica shards.
- Copying between zones happens a little later, so an unplanned failover can lose a few seconds of writes.
- You can't use persistence together with active geo-replication.

The real fault is this. An assignment is a promise: rider R owns order O until it is delivered. That is official business data with a life cycle. It was kept in a store that can only promise "recent". The dispatch engine had no way to notice it was reading old data.

To prove it, compare the restored assignments with the delivery times in the order service. Every rider sent wrongly matches an order delivered after the last snapshot finished.

**2. Production architectural fix**

1. **Reduce the harm now.** After any restart with an empty or restored cache, put dispatch in safe mode. Before offering a job, check each restored assignment against the order status in the order service. Drop or re-offer the old ones. Rider apps already know what they carry. So a rider's "delivered" event should win over the cache.
2. **Move assignments to a durable (safely stored) system of record.** Use one of these:
   - **Cosmos DB**, with one document for each active order assignment (partition key `/orderId`) and a rider index document (`/riderId`). Use conditional writes with `IfMatchEtag` (write only if nobody changed it).
   - **Azure SQL**, with a filtered unique index that allows one active assignment per order and per rider, and `rowversion` to detect parallel changes.

   Model the life cycle as a state machine (fixed states and allowed moves): Offered → Accepted → PickedUp → Delivered or Cancelled. Only allowed moves succeed. So someone with old data can't move a delivered order backwards.
3. **Keep Redis for data that is really temporary.** Rider GPS positions (`GEOADD`, sent by the app every few seconds) and availability sets rebuild themselves within seconds of a restart. *After* the database commit, write assignments to Redis (write-through). It is a fast read copy for the dispatch loop.
4. **Rebuild; don't trust.** When the cache is empty, a warm-up job loads active assignments from the database, or reads the Cosmos DB change feed (a list of changes). Dispatch stays "not ready" until warm-up ends.
5. **Check every action.** Commands from the rider app carry the assignment's version. The API rejects a command if the version does not match the database. This is a fencing token (a number that blocks old writers).
6. **Persistence is now optional.** Keep RDB if a saved map of positions makes recovery faster, or remove it. Correct results no longer depend on it.

```csharp
// Shape only — check the current docs. The database decides; Redis follows.
var a = await container.ReadItemAsync<Assignment>(orderId, new PartitionKey(orderId));
if (a.Resource.State != AssignState.Offered) return Conflict();
var next = a.Resource with { State = AssignState.Accepted, RiderId = riderId };
await container.ReplaceItemAsync(next, orderId, new PartitionKey(orderId),
    new ItemRequestOptions { IfMatchEtag = a.ETag });       // 412 if someone moved first
await redis.HashSetAsync($"asg:{orderId}", next.ToHashEntries());  // cache after commit
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Database as system of record | Survives any cache loss. State changes are enforced. | A few ms and RU/s or DTUs for each change |
| AOF instead of RDB | About 1 s at risk instead of about an hour | More CPU, still not the official record, no geo-replication |
| Write-through cache | Fast dispatch reads | Two writes. The cache can lag for a moment, so check actions. |
| Rebuild on empty start | Correct restart | Dispatch stops during warm-up |

#### Follow-up question and quick answer

> **Follow-up:** Cosmos DB writes become slow at dinner time. Can dispatch write to Redis first and copy to Cosmos later?
>
> **Quick answer:** That is write-behind, and it brings back the same data loss window you just removed. Anything accepted but not yet copied is lost with the cache. Make the system of record bigger instead (partition by order, autoscale throughput), and keep Redis write-through.

> 🔗 **Go deeper:** [Caching patterns](#sd-caching/h-caching-patterns) · [Keeping the cache consistent with the database](#sd-caching/h-12-keeping-the-cache-consistent-with-the-database) · [Multi-region patterns, RTO and RPO](#services-scale/h-multi-region-patterns-rto-and-rpo)

### Q510. Shared-key flush wipes every leaderboard

> **Scenario.** A fitness app's challenge leaderboards run on a zone-redundant cache with AOF persistence (a log of writes). A clean-up script with a shared access key, pointed at the wrong connection string, deletes every season's scores. Recovery from the AOF repeats the delete. Which access model, backups and safety rules would have prevented and recovered this?

> **The idea:** A replica and a write log copy every command, including a delete. To recover from a bad command you need a separate, older backup and tighter access.

#### Architectural answer

**1. Root cause / core challenge**

Each protection here guards against a different failure from the one that happened:

- **Zone redundancy** copies every write, including `FLUSHALL` (delete everything), to the replica within seconds.
- **AOF** records every write, including the flush. Learn says clearly that persistence "is not a data backup or point in time recovery (PITR) feature". Bad data written to the cache is saved too.
- **The AOF files can't be read or imported elsewhere.** So there was never a "restore to before the flush" button. Persistence only refills the same cache after servers are lost, and it refills it with the flushed (empty) state.

The "recovery from the AOF" in the question was never possible.

The root cause is the access design. A shared access key is a password with all command rights on whatever cache the connection string names. Nothing linked the script's identity to one environment. So the wrong string was enough. And the scores lived only in the cache. That turned a cache command into data loss.

How to prove it:

- `REDConnectionEvents` (connection logs) shows the script's client IP connecting and signing in at the time of the flush. These logs record connections and sign-ins, not single commands.
- The script's pipeline history or shell history shows which connection string it received.

**2. Production architectural fix**

1. **Recover what you can.**
   - Rebuild leaderboards from the system of record: replay the workout or challenge result events in the database into `ZADD`. If there is no such record, that is the first problem to report.
   - If a recent export exists, import it into a **new** cache and add later results. Learn says import deletes existing data and makes the cache unavailable while it runs.
2. **Make Entra ID the only way in.** New Azure Managed Redis caches use Entra ID by default.
   - Give each workload a managed identity that works only on its own environment's cache. A staging identity has no rights on production, so a wrong host name fails to sign in.
   - **Turn off access keys.** This disconnects everyone once, so plan the time.
3. **Give only the commands needed (least privilege).** Custom data access permissions (preview, API `2026-05-01-preview`) set Redis ACL (access control list) rules for each identity:
   - the app: `+@all -flushall -flushdb ~lb:*`;
   - reporting: `+@read ~lb:*`.

   They aren't supported on Redis 8.2 (preview), or on Redis 7.4 with modules, so check your version.
4. **Separate environments fully.** Use separate subscriptions and private endpoints. Then non-production networks can't reach the production cache.
5. **Make clean-up scripts safe.**
   - Scripts run only from a pipeline whose identity works in one environment.
   - They delete only the wanted prefix, using `SCAN` (read keys in small batches) and `UNLINK`. They never use `FLUSHALL`.
   - They start with a dry run that only prints the number of keys.
   - Before deleting, they check a marker key such as `env:name`.
   - Production needs an approval step.
6. **Real backups.**
   - Schedule exports with the CLI or PowerShell, because Learn says there is no built-in scheduler. Exports are RDB files in block blobs.
   - Learn says export doesn't support storage accounts with firewalls or private links. So copy each export to a locked account with versioning or immutability (files cannot be changed). Keep several older copies.
   - Test a restore into a temporary cache every month.
7. **Detect.** Alert when the number of keys drops sharply, and on connections from unexpected IPs.

```http
PUT .../redisEnterprise/fit-prod/databases/default/accessPolicyAssignments/lb-api?api-version=2026-05-01-preview
{ "properties": {
    "accessPolicyName": "default",
    "accessString": "+@all -flushall -flushdb ~lb:*",
    "user": { "objectId": "<lb-api managed identity object id>" } } }
```

**3. Key trade-offs**

- **Entra-only access** means every client must refresh tokens. Turning off keys disconnects clients once.
- **Custom ACLs** are in preview and have version limits. Until they are GA, rely on separate identities per environment and network isolation.
- **Exports** cost storage and automation. The RPO (how much data you can lose) equals the time between exports. The lasting fix is a system of record for scores, with Redis as a copy you can rebuild.
- **Pipeline-only clean-up** makes quick manual fixes slower. That is the goal.

#### Follow-up question and quick answer

> **Follow-up:** Would active geo-replication have saved the scores, because FLUSHALL is blocked there?
>
> **Quick answer:** Learn does list `FLUSHALL` and `FLUSHDB` as blocked for geo-replicated caches. But a script that deletes keys by pattern would copy those deletes to every region. Also, you can't use geo-replication together with persistence. It keeps the service available; it is not a backup.

> 🔗 **Go deeper:** [Least privilege and blast radius](#services-security/h-least-privilege-and-blast-radius) · [Q307 Entra-only access](#sa-m07/h-q307-leaked-resource-key-to-entra-only-access) · [Q4 wrong-environment swap](#sa-m01/h-q4-slot-swap-that-pointed-production-at-staging)

## Memory pressure, eviction, hot keys and big keys (Q511–Q516)

Redis has limited memory and runs each shard's commands one at a time. These cases show what happens when it fills up or one key gets too busy or too big.

### Q511. volatile-lru with no TTLs rejects writes

> **Scenario.** A retail bank's Azure Managed Redis fills up at month end. Instead of removing old entries, it refuses writes with out of memory errors that break customer logins. The eviction policy (removal rule) is volatile-lru. Why was nothing removed? How do you choose the policy and make all teams set TTLs?

> **The idea:** The **eviction policy** says which keys may be removed when memory is full. A `volatile` policy can only remove keys that have an expiry time.

#### Architectural answer

**1. Root cause / core challenge**

`volatile-lru` removes only keys that have a TTL (expiry time). The Redis docs say every `volatile-*` policy acts like `noeviction` (remove nothing) when no keys have an expiry. Learn says the same about Azure Managed Redis: `volatile-lru` is its **default** policy, and "if no keys have a TTL value, then the system doesn't evict any keys".

So nobody chose this policy. The bank just got it by default.

At month end, the statement and report caches grow. They were written with no expiry, for example a plain `StringSet` with no TTL. As memory filled up, Redis removed the only keys it was allowed to remove: the short-lived ones with TTLs, such as one-time passcodes and sign-in nonces (single-use numbers).

When those were gone, every write got an OOM (out of memory) error. Reads still work under `noeviction`, so pages looked fine. Login needs writes (session, passcode, token cache), so login broke first.

How to prove it:

- **Used Memory Percentage** stays near 100% while **Evicted Keys** stays near 0. These two together point to this failure.
- Client logs show `OOM command not allowed when used memory > 'maxmemory'`.
- Run `SCAN` in batches with `TTL` and `MEMORY USAGE`, grouped by key prefix (the start of the key name). A TTL of -1 means the key never expires. The result is a table of memory with no TTL, for each prefix and each team.
- On a clustered cache, **Total Keys** shows only the busiest shard (Learn). Use **Shard Key Count (Preview)** split by `Slots (Range)`.

**2. Production architectural fix**

1. **Reduce the harm first.**
   - Take the biggest prefixes with no TTL (for example the statement caches). Either `UNLINK` (delete) them or add an `EXPIRE`, in batches.
   - Scale up only if the data really belongs there. Learn says Azure Managed Redis can't scale down. So a scale-up in a panic cannot be undone.
2. **Choose the policy by the type of data, not one policy for everything.**
   - For a pure cache, use `allkeys-lru` (remove the least recently used key). Redis calls it a good default when some keys are much busier than others. Use `allkeys-lfu` (remove the least often used) when a few keys are far more popular.
   - Data that must never be removed goes to a separate instance with `noeviction`, with spare memory (see [Q513](#sa-m11/h-q513-allkeys-lru-evicts-the-data-protection-key-ring)). Redis itself advises two instances, not one mixed `volatile-*` instance.
   - Change the policy with `az redisenterprise database update --eviction-policy AllKeysLRU`. Practise outside production first, to see if clients reconnect for a moment.
3. **Require a TTL in code.** Give every team a shared client library where you cannot write without a TTL. Add a list of prefixes. Each prefix has an owner team and a maximum TTL.

```csharp
// Shape only — check the current docs
public sealed class OwnedCache(IDatabase db, PrefixRegistry registry)
{
    public Task<bool> SetAsync(string prefix, string id, RedisValue value, TimeSpan ttl)
    {
        var rule = registry.Get(prefix);  // throws for an unknown prefix
        if (ttl <= TimeSpan.Zero || ttl > rule.MaxTtl)
            throw new ArgumentOutOfRangeException(nameof(ttl));
        return db.StringSetAsync($"{prefix}:{id}", value, ttl);
    }
}
```

4. **Check what gets through anyway.** A nightly job samples keys with `SCAN` and reports "bytes without TTL" for each prefix as a metric. The build fails if any code calls the raw client directly.
5. **Capacity guardrails.**
   - Alert on **Used Memory Percentage**. Learn suggests scaling when it stays above 75%.
   - On a cache that should remove keys, alert when memory is full and **Evicted Keys** is zero.
   - Remember that about 20% of memory is reserved for copying and other work. Used Memory also counts the replica when high availability is on.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| `allkeys-lru` on caches | Never fills up with OOM errors, and works without TTLs | Any key can disappear, even ones a team wrongly thought were permanent |
| `noeviction` for state | Nothing disappears silently | Writes fail when full. You need spare memory, alerts, and a decision: allow or block on failure. |
| Mixed `volatile-lru` | Only one instance | One team that forgets TTLs breaks everyone, as here |
| Required TTL library | The rule is enforced in code | Work to move to it, and a little memory for each key with a TTL |

#### Follow-up question and quick answer

> **Follow-up:** After you change the cache to `allkeys-lru`, what new failure should you expect?
>
> **Quick answer:** The code may treat some keys as permanent, such as feature flags, lock keys or counters. These can now disappear when memory is full, with no error. Before the change, list every prefix without a TTL. Then move it to the state instance, or make its reader rebuild it when it is missing.

> 🔗 **Go deeper:** [Eviction: what to throw away when memory is full](#sd-caching/h-10-eviction-what-to-throw-away-when-memory-is-full) · [TTLs: how long is "fresh enough"?](#sd-caching/h-4-ttls-how-long-is-fresh-enough)

### Q512. Nightly cold scan flushes the working set

> **Scenario.** A travel booking site's cache hit rate falls from 94% to 40% at 06:00 every day and takes three hours to recover. A nightly check job reads 30 million rarely used fare keys through the same cache. What is pushing out the useful data? Which eviction policy and access changes fix it?

> **The idea:** **LRU** keeps the most recently used keys, even if they'll never be used again. A large one-time scan can push out the data real users need.

#### Architectural answer

**1. Root cause / core challenge**

This is **cache pollution** (the cache fills with useless data). The job uses the shared cache-aside helper. So each of its 30 million misses loads a fare from the database and writes it into Redis.

With LRU, each new write counts as the most recently used key. The cache fills with fares nobody will ask for again. The popular routes and dates for the morning are removed.

At 06:00, real users find a cache without their data. The hit ratio (share of reads found in the cache) drops to 40%. The fare database takes all the misses at peak time. Normal traffic needs about three hours to fill the cache again.

There is also a correctness problem. A reconciliation (checking) job that reads through the cache may check old copies. It should read the source of truth.

```mermaid
flowchart LR
    subgraph before["Before"]
        J1["Reconciliation job"] --> H1["Cache-aside helper"]
        H1 -->|"30M misses then fills"| R1["Azure Managed Redis"]
        R1 -->|"LRU evicts hot fares"| X1["Popular data lost"]
    end
    subgraph after["After"]
        J2["Reconciliation job"] -->|"no cache fill"| D2["Fare database replica"]
        U2["Shoppers"] --> R2["Azure Managed Redis<br/>allkeys-lfu"]
    end
```

How to prove it:

- **Evicted Keys** and **Sets** jump during the job, while **Used Memory Percentage** stays at the top.
- **Cache Misses** jumps at 06:00. Hit ratio = hits ÷ (hits + misses).
- A `SCAN` sample at 05:30 finds mostly fare keys that match the job's reading pattern.
- Record the caller of each cache call in your monitoring data. Then the job's writes are easy to see.

**2. Production architectural fix**

1. **Stop the job filling the cache** (the quick fix). If the job must look in the cache, read without writing back. With HybridCache this is a setting on each call:

```csharp
// Flags verified on Learn; wiring is shape only
var bulkRead = new HybridCacheEntryOptions
{
    Flags = HybridCacheEntryFlags.DisableLocalCacheWrite
          | HybridCacheEntryFlags.DisableDistributedCacheWrite
};
var fare = await cache.GetOrCreateAsync(
    $"fare:{route}:{date}:{cls}",
    ct => fareDb.LoadAsync(route, date, cls, ct),
    bulkRead, cancellationToken: ct);
```

2. **Better: take the job off the cache completely.** Check against the database in large pages of rows. Use a read replica or an exported copy, not the primary. Then neither the cache nor the main database pays for it.
3. **Change the shared cache to `allkeys-lfu`.**
   - LFU keeps a count of how often each key is used, and the count slowly drops over time. Fares that shoppers read thousands of times have high counts. A key read once has a low count. So the keys from the one-time scan are removed before the popular ones.
   - LRU can't do this, because it only knows "used recently".
   - Azure Managed Redis offers `AllKeysLFU` as a policy. Learn documents no way to change `lfu-log-factor` or `lfu-decay-time` on the managed service, so keep the defaults.
4. **A batch job may really gain from caching** (it looks up the same item many times in one run). If so, give it its own limited in-process cache that ends with the job, or a small separate cache. Never use the shoppers' cache.
5. **Guardrails.**
   - Add a "bulk read" method to the shared cache library that never writes to the cache. Require it for batch code in code reviews.
   - Alert on **Evicted Keys** during batch times.
   - Set a hit-ratio target and alert when the hit ratio drops by more than an agreed amount.
   - Don't add a 05:55 warm-up. It creates its own stampede (a rush of requests to the database). A clean cache does not need one.

**3. Key trade-offs**

- **No cache writes for batch reads:** simplest and cheapest. The job may be slower if it reads the same fare twice.
- **Reading a replica or a snapshot:** correct and isolated, but the replica costs money and lags behind. The check must accept the time of the snapshot.
- **`allkeys-lfu`:** protects against scans. A newly popular key (a sudden sale) needs a little longer to be kept, and old popularity fades slowly.
- **Separate batch cache:** full isolation, but one more thing to size and pay for. Only worth it when data is really read again.

#### Follow-up question and quick answer

> **Follow-up:** The product team says the job must load tomorrow's popular fares into the cache. How do you allow that without the pollution again?
>
> **Quick answer:** Load only a limited, ranked list (the top N routes from yesterday's usage data). Use short TTLs and a rate limit, through the normal fill path. Watch removed keys during loading. Stop if the popular keys start to be removed.

> 🔗 **Go deeper:** [Eviction: what to throw away when memory is full](#sd-caching/h-10-eviction-what-to-throw-away-when-memory-is-full) · [Sizing: how big should the cache be?](#sd-caching/h-13-sizing-how-big-should-the-cache-be)

### Q513. allkeys-lru evicts the Data Protection key ring

> **Scenario.** An HR software company keeps cache entries, rate limit counters and the ASP.NET Core Data Protection key ring in one Azure Managed Redis with allkeys-lru. During a traffic spike, every user is signed out and antiforgery checks fail everywhere. What was removed? How do you separate throwaway cache from data you cannot lose?

> **The idea:** Eviction can't tell a disposable copy from a vital secret. Data you can't lose needs a different home from data you can rebuild.

#### Architectural answer

**1. Root cause / core challenge**

`allkeys-lru` treats every key as safe to throw away. The key that looked most like rubbish was the Data Protection key ring (the set of secret keys ASP.NET Core uses to encrypt cookies). `PersistKeysToStackExchangeRedis` keeps it in one key.

Apps rarely read it, because each instance keeps the ring in memory and reloads it only sometimes. For LRU, a rarely read key is the perfect one to remove. The traffic rush filled memory, and the ring was removed.

The next instance to reload found no keys and created a new ring.

Sign-in cookies and antiforgery tokens (protection against fake form posts) are encrypted with these keys. Data encrypted with a lost key can never be read again. So every cookie became invalid. Everyone was signed out, and every form post failed the antiforgery check.

The rate-limit counters (counts of attempts) were removed in the same rush, and that fails open (it allows more, not less). A removed counter means the limit starts again. So an attacker trying stolen passwords during the busy time got new attempts.

Learn warns about exactly this. Redis doesn't save data to disk by default, which "can cause Data Protection to issue new keys, invalidating previously protected data". Eviction does the same damage, without even a restart.

How to prove it:

- **Evicted Keys** jumps at the moment of the incident.
- Data Protection logs at `Information` level show several instances creating a new key at the same time.
- `EXISTS` on the key-ring key returns 0, or shows a ring created minutes ago.
- Antiforgery and cookie sign-in failures rise from that same minute.

**2. Production architectural fix**

1. **Reduce the harm first.** The old key is gone. Eviction removed it from the data, so no saved file will bring it back. Accept that everyone must sign in again, and tell customers clearly. Copy the **current** key XML to permanent storage now. Then cookies issued since the incident will still work after the next fix.
2. **Move the key ring to permanent storage.** Learn's Azure pattern is:
   - Blob Storage for the ring;
   - a Key Vault key that encrypts it;
   - a managed identity with the Storage Blob Data Contributor and Key Vault Crypto User roles.

   Set `SetApplicationName` so every instance shares one ring:

```csharp
builder.Services.AddDataProtection()
    .SetApplicationName("hr-portal")
    .PersistKeysToAzureBlobStorage(new Uri(keyBlobUri), credential)
    .ProtectKeysWithAzureKeyVault(new Uri(kvKeyId), credential);
```

   If you rotate (replace) the key, use a Key Vault key identifier without a version. Never delete old Key Vault key versions.

3. **Split your Redis data by what a loss would cost.**

| Data | Store | Policy |
|---|---|---|
| Cache data you can throw away | Cache instance | `allkeys-lru` or `allkeys-lfu` |
| Rate-limit counters, sessions | State instance | `noeviction`, a TTL on every key, spare memory |
| Key ring, anything you can't rebuild | Blob Storage plus Key Vault, or a database | Not a cache |

4. **Decide what happens when the state instance is full or down.** With `noeviction`, writes fail instead of keys disappearing. For each limiter, choose: block the request (fail closed), or use a simple in-process limit. For login, block.
5. **Guardrails.**
   - Alert when **Evicted Keys** is above 0 on the state instance. It should never remove keys.
   - Alert when **Used Memory Percentage** reaches 75%.
   - Add a start-up check that stops the app if Data Protection points at a cache instance.
   - Add a health check for the key ring: decrypt a test value that was encrypted at deploy time.

**3. Key trade-offs**

- **Blob plus Key Vault for the ring:** safe, easy to audit and cheap. It adds Key Vault calls when the ring loads, and the app depends on them at start-up.
- **A separate `noeviction` state instance:** keys never disappear. But writes fail when it is full. So it needs sizing, alerts and a rule for failures. It is one more instance to pay for.
- **One mixed instance with `volatile-lru`:** cheaper, but correct only while every team sets every TTL perfectly (see [Q511](#sa-m11/h-q511-volatile-lru-with-no-ttls-rejects-writes)).
- **Keeping the ring in Redis with persistence on:** it survives restarts but not eviction. Acceptable only on a `noeviction` instance.

#### Follow-up question and quick answer

> **Follow-up:** Why not give the key-ring key no TTL and change to `volatile-lru`, so it is never removed?
>
> **Quick answer:** It would survive eviction. But now, if one team forgets TTLs, the whole instance acts like `noeviction`, and you have the Q511 outage again. Sign-in would still depend on a cache having free memory. Keys that protect security belong in a store built to keep data safe.

> 🔗 **Go deeper:** [C#: one Data Protection key ring for every instance](#sd-scaling/h-c-one-data-protection-key-ring-for-every-instance) · [Eviction: what to throw away when memory is full](#sd-caching/h-10-eviction-what-to-throw-away-when-memory-is-full)

### Q514. One hot inventory key pins one shard

> **Scenario.** During a famous singer's concert ticket sale, one stock key gets 250,000 reads a second. It holds a single shard at 100% CPU while the other 11 shards sit idle, and adding shards changes nothing. How do you spread or absorb this hot (very busy) key? How could you have spotted it before the sale?

> **The idea:** One key lives on one shard, so adding shards can't share its load. A **hot key** needs extra copies, or fewer requests reaching it.

#### Architectural answer

**1. Root cause / core challenge**

Sharding spreads **keys**, not the **load on one key**. A key maps to one of 16,384 slots, and each slot lives on exactly one primary shard. Each shard is one Redis process that runs one command at a time.

Adding shards moves slots around. But the slot with `inventory:{concert}` still has one owner. That shard gets all 250,000 reads a second while 11 shards do nothing.

Replicas don't help. Learn describes replica shards on Azure Managed Redis as copies for high availability. It documents no way to read from them, so don't plan on it.

How to prove it:

- The **CPU** metric split by `InstanceId` shows one node busy and the others quiet. Learn recommends it over **Server Load** for this per-node view.
- Client monitoring that counts reads per key shows one key with a very large share of the traffic.
- `CLUSTER KEYSLOT` (read-only cluster commands are allowed) gives the key's slot. Match the slot to a shard with the `Slots (Range)` split in the shard metrics.

**2. Production architectural fix**

1. **Answer reads inside the process** (the biggest gain, and you can release it during the event). The number shown on screen may be one second old. The reservation step does the real check. Keep the value in each pod for one second. When many callers in one instance ask for the same key, HybridCache sends only one request. So each pod reads Redis at most about once a second. With 400 pods (illustrative), 250,000 reads a second become about 400.

```csharp
// Shape only — check the current docs
var avail = await cache.GetOrCreateAsync(
    $"avail:{concertId}",
    async ct => (int)await redis.StringGetAsync(
        $"avail:{concertId}:r{Random.Shared.Next(16)}"),
    new HybridCacheEntryOptions
    {
        LocalCacheExpiration = TimeSpan.FromSeconds(1),
        Flags = HybridCacheEntryFlags.DisableDistributedCache
    },
    cancellationToken: ct);
```

2. **Spread the reads that still reach Redis.**
   - Keep N read copies, `avail:{id}:r0` to `r15`, with no shared hash tag. Then they fall in different slots and shards.
   - One refresher process writes all copies a few times a second from the official count. Readers pick a copy at random.
3. **Split the writes too.**
   - Keep the stock in several counters, called buckets (for example 12 buckets, each with part of the tickets).
   - A buyer runs `DECR` (subtract one) on a random bucket. If the result is below zero, add it back with `INCR` and try another bucket.
   - The number shown is the sum of all buckets, published by the refresher.
4. **Cache at the edge** (servers close to users). Serve the public availability endpoint with a one-to-two-second cache at Front Door. Then most page refreshes never reach your pods.
5. **Find the problem before tickets go on sale.**
   - Load-test with a realistic uneven load: one event taking most of the traffic, not all keys equal.
   - In the shared client library, count reads per key and keep the top ones (top-K).
   - `redis-cli --hotkeys` works only with an LFU policy (`*lfu`), because it reads `OBJECT FREQ`. Run it in staging with an LFU policy.
   - Mark very popular ("celebrity") events in advance. Then they get read copies and buckets when they are created.

```mermaid
flowchart LR
    P["Pods with 1 s in-process cache"] -->|"random copy"| C["Read copies r0 to r15<br/>spread over shards"]
    W["Refresher"] -->|"writes copies"| C
    B["Buyers"] -->|"DECR random bucket"| K["Stock buckets b0 to b11"]
    K -->|"sum"| W
    K -->|"confirmed sales"| DB["Azure SQL Database"]
```

**3. Key trade-offs**

| Technique | Gain | Cost |
|---|---|---|
| One-second in-process cache | Removes about 99.8% of Redis reads (illustrative) | The screen can be one second old. Never use it to decide a sale. |
| Read copies | Read load spreads over N shards | Copies differ for a moment. You must monitor the refresher. |
| Stock buckets | Write load spreads | "Sold out" is not exact near zero, and you must move stock between buckets |
| Edge cache | Handles many refreshes at once | Purge (delete) and age rules in a second place |

#### Follow-up question and quick answer

> **Follow-up:** Why not just move this one key to its own Redis instance?
>
> **Quick answer:** It is still one key on one shard of that instance, so the limit is the same. You have only moved the other keys away. It helps isolation, not speed. Answering reads earlier and splitting the key are what raise the limit.

> 🔗 **Go deeper:** [Failure mode 4: hot keys](#sd-caching/h-9-failure-mode-4-hot-keys) · [Hot-key fixes](#sd-replication-sharding/h-hot-key-fixes) · [Sharding a hot seat-inventory entity](#sa-m01/h-q30-sharding-a-hot-seat-inventory-entity)

### Q515. Sixty million followers in one sorted set

> **Scenario.** A social shopping app stores each creator's followers in one sorted set, and the largest has 60 million members. Deleting or moving it freezes the shard for seconds, forces a replica to resync and causes a failover. How do you find big keys, split them and remove them without blocking?

> **The idea:** A **big key** holds a huge amount under one name. Because a shard runs one command at a time, deleting or moving it makes everyone else wait.

#### Architectural answer

**1. Root cause / core challenge**

A big key makes cheap operations very slow, on a process that runs one command at a time.

- **Delete.** `DEL` on a collection frees every item on the main thread. With 60 million entries this takes many seconds. All other keys on that shard wait.
- **Moving a slot.** One key can't be split across shards. So when scaling moves its slot, gigabytes move as one block.
- **Replication (copying to the replica).** Learn says big keys are a main cause of broken replication links. They make sync slow. They fill the replica's output buffer. Then the replica does a full copy again and again.
- **Failover.** While the shard is stuck, health checks fail, and the platform switches to the replica.

The real bug is the data model: a list with no size limit, for the most popular creator.

How to prove it:

- **Shard Sorted Sets Items Over 8M Elements (Preview)** above 0, split by `Slots (Range)`, shows the shard.
- `ZCARD` gives the number of members. `MEMORY USAGE key SAMPLES 5` gives an estimated size in bytes.
- On the same shard, **Shard Replication Link Up** drops to 0 and **Shard Memory Clients Replica** rises. This confirms the repeated full copies.

**2. Production architectural fix**

1. **Find every big key before you touch any.**
   - Alert on Learn's big-key metrics. Any "Over 8M" bucket above 0 is a high-priority alert.
   - Run `redis-cli --bigkeys` (number of items) or `--memkeys` (bytes), or `--keystats` for both. They use `SCAN`, so they don't block. `-i 0.01` slows them down more.
   - Learn's advice is to keep values under 512 KB. Investigate any collection with 1M to 8M items.
2. **Delete without blocking.**
   - `UNLINK` removes the key at once and frees the memory on a background thread. Redis documents it as supported on Redis Software, which Azure Managed Redis uses.
   - If you also want to control the replication traffic, first make the key smaller in pieces. Each `ZREMRANGEBYRANK` call costs O(log N + M) (M is the number removed).

```csharp
// Shape only — check the current docs
RedisKey key = "followers:c42";
while (await db.SortedSetLengthAsync(key) > 10_000)
{
    await db.SortedSetRemoveRangeByRankAsync(key, 0, 9_999);
    await Task.Delay(50, ct);   // let the shard and its replica keep up
}
await db.ExecuteAsync("UNLINK", key);
```

   That is 60 million ÷ 10,000 = 6,000 calls, or at least 5 minutes with the pauses. It is slow on purpose. Watch Shard Replication Link Up while it runs.

3. **Redesign the data.**
   - Store who follows whom in the database (Azure SQL Database or Azure Cosmos DB), read page by page with a cursor (a position marker).
   - Redis keeps only what it serves fast: a follower **count** as a simple counter, and a limited "recent followers" sorted set, trimmed with `ZREMRANGEBYRANK` on every write.
   - If you must keep all members in Redis, split them into buckets: `followers:c42:b{hash(follower) mod 128}` with **no** shared hash tag. That gives about 470,000 members per bucket, under 1M, spread over shards.
4. **Migrate safely.**
   - Write to both the old and new layout.
   - Copy the old key page by page with `ZSCAN`. Then switch reads. Then delete the old key as above.
   - Do it at quiet times, one creator at a time.
5. **Guardrails.**
   - The shared client library rejects `ZADD` to a key that has no size limit rule.
   - A build check flags per-user collections with no limit.
   - Keep the big-key alerts on always. Note that they don't yet cover geo-replicated or Flash Optimized caches (Learn).

**3. Key trade-offs**

- **`UNLINK` only:** quick. Freeing memory still uses node CPU, and you don't control its speed.
- **Trimming in pieces:** gentle and easy to watch. But it takes minutes, and the key is partly deleted while it runs.
- **Buckets in Redis:** membership checks stay fast. Reading the whole set now needs 128 keys, and ranking across buckets is lost.
- **Followers in the database:** safe and with no size limit. A membership check costs a database read, unless you cache it.

#### Follow-up question and quick answer

> **Follow-up:** If a key expires by itself instead of being deleted, are you safe from the pause?
>
> **Quick answer:** Not always. Freeing an expired key can also happen on the main thread. It depends on lazy-free settings that the managed service doesn't let you see. Never let a huge key reach its TTL. Trim it, or `UNLINK` it at a time you choose.

> 🔗 **Go deeper:** [The celebrity problem, solved for Anushka](#sd-case-news-feed/h-deep-dive-2-the-celebrity-problem-solved-for-anushka) · [Timeline storage in Redis, and rebuilding it](#sd-case-news-feed/h-deep-dive-3-timeline-storage-in-redis-and-rebuilding-it)

### Q516. Four-megabyte pages saturate bandwidth, not CPU

> **Scenario.** A property website's API caches whole 4 MB search result pages in Redis. At 3,000 RPS, clients report cache timeouts while server CPU is at 20%, and adding shards makes no difference. What is really full? How do you redesign what is cached and how it is converted?

> **The idea:** Commands per second isn't the only limit. Large values fill the network long before the server's CPU gets busy.

#### Architectural answer

**1. Root cause / core challenge**

The limit is bytes, not commands. 3,000 requests a second × 4 MB is about 12 GB/s, or about 96 Gbit/s, if every request is a cache hit. A 4 MB `GET` is one cheap command for Redis.

The costly part is sending 4 MB over TLS. So CPU stays at 20% while the network fills up.

Three limits add up:

- **Cache network.** Learn says different cache sizes have different bandwidth (network speed). Clients time out when the server "can't push data to the client fast enough". On Azure, VM bandwidth is limited on outgoing data, and Redis replies are outgoing data for the cache nodes.
- **More shards don't add network cards.** Shards are Redis processes that share one node's vCPUs and network. Azure Managed Redis doesn't let you choose the number of nodes. With the Enterprise cluster policy, every byte also passes through one proxy node. Learn says this can become a network limit.
- **Small replies wait behind big ones on the client.** StackExchange.Redis sends many requests over one connection. Learn's example shows a small reply timing out behind a large one, "even though the server responded quickly". Then each pod turns 4 MB into objects above 85,000 bytes, which go to the large object heap (memory area for big objects). That causes many Gen2 (most expensive) garbage collections, the pattern in [Q430](#sa-m09/h-q430-loh-churn-from-buffered-photo-uploads).

How to prove it:

- **Cache Read** (server bandwidth) stays flat at a maximum while CPU is idle.
- StackExchange.Redis `TimeoutException` messages show large `in:` values.
- The **Errors** metric, type `UnresponsiveClients`, rises.
- AKS node network bytes peak at the same moment.
- `redis-cli --bigkeys` or `MEMORY USAGE` on some keys confirms the 4 MB values.

**2. Production architectural fix**

1. **Reduce the harm first.**
   - Compress the stored values. JSON listings usually become several times smaller (illustrative, so measure it).
   - Spread requests over a few connection objects, one after another (round-robin), as Learn suggests for large replies.
2. **Cache pieces, not whole pages.** Split the page into two kinds of cache entry:
   - **Query key** (a hash of the cleaned-up search) → an ordered list of listing IDs, with a short TTL. A few hundred IDs is a few KB.
   - **Listing card** for each ID: a small summary with a longer TTL. Every search that returns that listing shares it. Remove it when the listing changes.
   - Build only the requested page of 25. With the OSS cluster policy, `MGET` across slots fails with `CROSSSLOT`, so send single-key reads together (pipelined). The Enterprise policy allows `MGET` across slots.

```csharp
// shape only — check the current docs
var ids = await GetOrBuildIdListAsync(queryHash, ct);        // few KB
var pageIds = ids.Skip(page * 25).Take(25).ToArray();
var reads = pageIds.Select(id => db.StringGetAsync($"card:{id}")).ToArray();
var raw = await Task.WhenAll(reads);                          // pipelined, no CROSSSLOT
var cards = raw.Select((v, i) => v.HasValue
        ? MessagePackSerializer.Deserialize<Card>((byte[])v!)
        : null).ToArray();
await BackfillMissesAsync(pageIds, cards, ct);                // cache-aside per card
```

3. **Use a compact format.** Store `byte[]` in a binary format. Learn's caching guidance says MessagePack is smaller and cheaper than JSON. If you use HybridCache, note that `MaximumPayloadBytes` is 1 MB by default. Larger values are logged and not stored. So the old 4 MB pages would never be cached, with no visible error.
4. **Fix the API.** Return pages with a cursor. The API returns 25 results, not a 4 MB page. This also reduces the data the pods send to callers.
5. **Guardrails.**
   - The cache library logs or rejects values above a limit, for example 100 KB (illustrative). Learn says Redis "works best with smaller values".
   - Alert on Cache Read and on node network bytes, not just CPU.
   - Run a big-key scan during the load test before production.

The result, for example: 3,000 × (5 KB of IDs + 25 × 2 KB of cards) ≈ 165 MB/s, about 1.3 Gbit/s. That is about 70 times less.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| IDs plus card cache | Very small transfers. Searches share cards. | 26 reads per page, code to build the page, two ways to remove old data |
| Compression only | A one-line change | Client CPU, and still megabytes on the network |
| Bigger SKU | No code change | You pay for CPU you don't use, and the client side still fills up |
| Binary format | Smaller and faster | You must manage format versions, and values are harder to read |

#### Follow-up question and quick answer

> **Follow-up:** Why not move to the largest Compute Optimized SKU and keep the pages?
>
> **Quick answer:** A bigger SKU adds vCPUs and some bandwidth. But the need is about 96 Gbit/s, and the pods' network cards and large object heap problem don't change. You would pay for CPU that sits at 20%. Make the data smaller first. Then choose the cache size with a load test.

> 🔗 **Go deeper:** [Sizing: how big should the cache be?](#sd-caching/h-13-sizing-how-big-should-the-cache-be) · [Azure Managed Redis](#sd-caching/h-azure-managed-redis)

## Stampede, avalanche and penetration (Q517–Q525)

A cache protects the database only while requests find what they need in it. These cases show three ways that protection fails: stampede, avalanche and penetration.

### Q517. Homepage stampede on a 1.8-second rebuild

> **Scenario.** A news site's homepage data takes 1.8 seconds of database work to build and is cached for 60 seconds. During a big story, each expiry sends 5,000 misses at once to the database, and CPU hits 100%. Compare request joining, rebuilding under a lock and early random refresh, and pick one.

> **The idea:** A **cache stampede** happens when a popular value expires and many requests rebuild it at once. Let one request rebuild while the others get a usable answer.

#### Architectural answer

**1. Root cause / core challenge**

This is a classic cache stampede (many requests rebuild the same value at once) on one hot key. The key expires. Every request that arrives during the 1.8 s rebuild misses the cache and starts its own rebuild. 5,000 × 1.8 s is about 9,000 seconds of database work.

All of it makes one value that is needed only once.

The problem feeds itself. At 100% CPU, each rebuild takes longer. So more requests arrive while the value is missing. This happens every minute, at peak traffic.

How to prove it:

- Query Store or `sys.dm_exec_query_stats` shows the large summary query running thousands of times, in a pattern that repeats every 60 seconds.
- Application Insights database calls and cache misses for that one key happen at the same time as its expiry.

**2. Production architectural fix**

First compare three options.

| Option | Rebuilds per expiry | Behaviour |
|---|---|---|
| Request coalescing (many callers share one call, inside each process) | One per web instance, so 30 instances (illustrative) gives 30 × 1.8 s | Callers still wait 1.8 s. HybridCache gives you this for each instance. |
| Lock-protected rebuild (`SET NX PX`: set only if missing, with expiry) | One | The requests that lose the lock need something to do: wait, or serve old data |
| Probabilistic early refresh (XFetch: refresh early, at a random time) | Usually one, before expiry | Refresh when `now − Δ·β·ln(rand) ≥ expiry`, where Δ = 1.8 s. No locks. At 5,000 RPS several callers can still win together. There is nothing to serve if the rebuild fails. |

**Our choice: a lock-protected rebuild, where the losers serve old data (stale-while-revalidate), plus coalescing inside each instance.** Readers never wait. The database sees one 1.8 s query for each refresh.

1. **Reduce the harm now.** Put the rebuild inside per-instance coalescing (HybridCache `GetOrCreateAsync`). This alone cuts 5,000 parallel rebuilds to one per instance.
2. **Soft and hard TTL.**
   - Store a `freshUntil` time inside the value (60 s). This is the soft TTL.
   - Give the Redis key a much longer TTL, for example 15 minutes (illustrative). This is the hard TTL.
   - An old value can still be served.
3. **Only one rebuilder.**
   - When a request sees an old value, it tries `SET lock NX PX 10000`.
   - The winner rebuilds in the background. The winner and the losers all return the old copy at once.

```csharp
// shape only — check the current docs
var entry = await ReadAsync(db, "home:v1");                  // value plus freshUntil
if (entry is not null && entry.FreshUntil > now) return entry.Html;
var token = Guid.NewGuid().ToString();
if (await db.LockTakeAsync("lock:home:v1", token, TimeSpan.FromSeconds(10)))
    _ = Task.Run(async () =>
    {
        try { await RebuildAndWriteAsync(db, "home:v1", hardTtl: TimeSpan.FromMinutes(15)); }
        finally { await db.LockReleaseAsync("lock:home:v1", token); }  // token-checked
    });
return entry?.Html ?? await ColdPathAsync(ct);   // coalesced, bounded wait
```

4. **Empty-cache path.** If there is no value at all (a first deploy or a flush), use the per-instance shared rebuild, with a limited wait.
5. **Make expiry not matter for this key.** It is one known hot key. So one refresher process, holding a lease (a time-limited lock), rebuilds it every 30 s. A publish event from the editorial system also starts a rebuild at once. Then requests almost never find an old value, and the lock is only a backup.
6. **Guardrails.**
   - Alert on how many times a minute the large query runs (expected: about 2).
   - Alert on the age of the value being served.
   - Load-test with the key deleted at peak.

```mermaid
flowchart TD
    R["Request reads home key"] --> F{"Fresh?"}
    F -->|"yes"| S1["Serve cached"]
    F -->|"stale"| L{"Won lock?"}
    L -->|"yes"| B["Start background rebuild"]
    B --> S2["Serve stale now"]
    L -->|"no"| S2
    F -->|"missing"| C["One shared rebuild per instance<br/>limited wait"]
    B --> DB["Azure SQL Database<br/>one 1.8 s query"]
```

**3. Key trade-offs**

- **Old data:** values can be older than the soft TTL by up to one rebuild time. Editors must accept "as of" data, or depend on the publish event.
- **Memory:** the hard TTL keeps old values longer. For one key that costs nothing, but for thousands of keys it adds up.
- **The lock depends on Redis.** If Redis is down, per-instance coalescing is the backup. Its cost grows with the number of instances.
- **XFetch** suits many keys with medium traffic where you can't keep an old copy. Coalescing alone suits small numbers of servers.

#### Follow-up question and quick answer

> **Follow-up:** Editors want a breaking news story on the homepage within 5 seconds, not 60. Do you cut the TTL to 5 seconds?
>
> **Quick answer:** No. Then the stampede happens 12 times as often. Start a rebuild from the publish event, and keep the TTL as a backup. Even better, add the new story directly into the cached summary. Then you skip the 1.8 s query completely.

> 🔗 **Go deeper:** [Failure mode 1: the cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd) · [Stale-while-revalidate with probabilistic early refresh](#sd-caching/h-stale-while-revalidate-with-probabilistic-early-refresh) · [Stampede fixes](#sd-caching/h-stampede-fixes)

### Q518. HybridCache stampede protection stops at the pod

> **Scenario.** A price service uses .NET HybridCache for its built-in protection against stampedes (many rebuilds at once). Yet when a popular basket rules key expires, Azure SQL still gets 280 identical queries together. The service has 280 pods. Why did the protection not help? How do you coordinate rebuilds across pods?

> **The idea:** Protection built into one app instance knows nothing about the other instances. With many pods, each one can still run the same rebuild.

#### Architectural answer

**1. Root cause / core challenge**

The protection worked exactly as the docs say, but only inside each pod. Learn says a `HybridCache` instance makes sure "only one concurrent caller for a given key calls the factory" (the function that loads the data).

It adds: "This coordination doesn't extend to other `HybridCache` instances, even if they use the same secondary distributed cache."

There are 280 pods. So there are 280 instances and at most 280 factory calls. That is exactly what Azure SQL saw. HybridCache checks L1 (`MemoryCache` in the process), then L2 (Redis), then runs the factory. It takes no lock shared between pods. So when the L2 entry expires, every pod misses L2 together.

The problem also repeats itself. After the stampede, all 280 L1 copies were filled in the same second. So their local expiry times stay lined up in every cycle.

To prove it: if the number of calls always equals the number of different pods, sharing works perfectly inside each pod and not at all between pods.

```kusto
dependencies
| where type == "SQL" and data has "BasketRules"
| summarize calls = count(), pods = dcount(cloud_RoleInstance) by bin(timestamp, 1s)
| where calls > 10
```

```mermaid
flowchart LR
    subgraph pods["280 pods"]
        P1["Pod 1<br/>HybridCache L1"]
        P2["Pod 2<br/>HybridCache L1"]
        PN["Pod 280<br/>HybridCache L1"]
    end
    P1 --> L2["Azure Managed Redis<br/>L2 entry expired"]
    P2 --> L2
    PN --> L2
    P1 -->|"factory"| SQL["Azure SQL Database"]
    P2 -->|"factory"| SQL
    PN -->|"factory"| SQL
    RF["One refresher<br/>holds lease"] -->|"SetAsync before expiry"| L2
```

**2. Production architectural fix**

1. **Reduce the harm first.**
   - Set `LocalCacheExpiration` much lower than `Expiration` (illustrative: 30 s for L1, 10 minutes for L2). Then most L1 misses go to L2, not to SQL.
   - Add a random delay (jitter) to `LocalCacheExpiration` in each pod, so the L1 copies drift apart.
2. **One refresher, many readers.**
   - One worker holding a lease refreshes hot keys at about 70–80% of their L2 lifetime with `HybridCache.SetAsync`.
   - The lease can be a Redis `SET NX PX` key that the worker renews. Or use Kubernetes leader election (the pods choose one leader), or a separate worker with one replica.
   - While it runs, pods never miss L2 for those keys.
3. **Protect the factory across all servers** for empty caches, evictions and times when the refresher is down:
   - Inside the factory, take a Redis lock. The winner queries Azure SQL. It also writes a last-known-good copy with a long TTL.
   - The losers return the last-known-good copy. Only if there is none do they wait a short, limited time for the main key.

```csharp
// shape only — check the current docs
var rules = await cache.GetOrCreateAsync($"basket-rules:{region}", async ct =>
{
    var token = Guid.NewGuid().ToString();
    if (await redis.LockTakeAsync($"lock:basket-rules:{region}", token, TimeSpan.FromSeconds(15)))
    {
        try
        {
            var fresh = await LoadFromSqlAsync(region, ct);
            await redis.StringSetAsync($"lkg:basket-rules:{region}", Serialize(fresh), TimeSpan.FromHours(6));
            return fresh;
        }
        finally { await redis.LockReleaseAsync($"lock:basket-rules:{region}", token); }
    }
    return await ReadLastKnownGoodAsync(region, ct)       // loser: stale but safe
        ?? await WaitForMainKeyAsync(region, TimeSpan.FromMilliseconds(300), ct);
}, new HybridCacheEntryOptions
{
    Expiration = TimeSpan.FromMinutes(10),
    LocalCacheExpiration = TimeSpan.FromSeconds(30 + Random.Shared.Next(15))
});
```

4. **Think about removing old values.** Learn says entries removed by key or tag are "invalidated in the current server and in the secondary out-of-process storage". They are not removed from the memory caches of other servers. So a rule change reaches the other 279 pods only when their L1 expires. This is another reason to keep L1 short for pricing rules, or to send remove messages to all pods.
5. **Guardrails.**
   - Count factory calls for each key. Alert when one key runs its factory more than a few times a minute.
   - Load-test by deleting the hot L2 key while all pods are running.

**3. Key trade-offs**

- **The refresher** is one more part with a lease to monitor. If it stops, you fall back to the lock path, not to the stampede.
- **The last-known-good copy** means losers can serve rules that are one refresh old. That is fine for display, but checkout must check again.
- **A shared lock** adds one Redis call to every factory call. Factory calls are rare, so the cost is small.
- **A short L1** means more L2 reads. These are cheap compared with SQL, so accept them.

#### Follow-up question and quick answer

> **Follow-up:** 280 identical queries is very little for Azure SQL. Why build all this?
>
> **Quick answer:** For one key that may be true. But the cost grows with the number of pods × the number of hot keys that expire together, not with traffic. Every scale-out makes expiry more costly. A busy hour can turn it into thousands of parallel queries. If the cost of a miss grows with the number of servers, one day it will cause real harm.

> 🔗 **Go deeper:** [.NET: HybridCache as the default](#sd-caching/h-net-hybridcache-as-the-default) · [Leader election](#sd-coordination/h-leader-election)

### Q519. Lock losers that sleep and poll

> **Scenario.** A sports streaming platform protects its match list rebuild with a Redis lock. Requests that do not get the lock sleep and check again for the new value. When the rebuild slows to 8 seconds during a match, 20,000 waiting requests overload the web servers while the database looks fine. What should those requests have done instead?

> **The idea:** A lock protects the database, but the waiting requests still use connections, memory and threads. Plan what they get while they wait, such as the old value.

#### Architectural answer

**1. Root cause / core challenge**

The lock did its job: one rebuild, a healthy database. The outage comes from the requests that wait.

Little's law gives the number: requests in progress = arrival rate × wait time. At 2,500 fixtures (match list) requests a second (illustrative), an 8-second wait means 20,000 requests in progress. Each one holds:

- a connection at the ingress (entry point) and in Kestrel (the .NET web server);
- request memory;
- if the wait uses `Thread.Sleep`, a thread. This leads to the thread shortage in [Q401](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool).

Polling (asking again and again) makes it worse. 20,000 waiting requests that ask every 100 ms (illustrative) make 200,000 `GET`s a second on one key. They all go to one shard, so it becomes a hot key.

Then the gateway times out and clients retry, which adds more waiting requests. When the value finally arrives, all 20,000 requests wake up at once.

There is a second, less visible danger. The lock TTL may be shorter than 8 s. Then the lock expires during the rebuild and a second rebuild starts.

A plain `DEL` to release the lock can then delete the other rebuilder's lock. A slow rebuilder can also write over a newer value. The redis.io lock page says to use fencing tokens (rising numbers that block old writers) for exactly this reason.

How to prove it:

- Requests in progress and open connections rise together with the rebuild time.
- `dotnet-counters` shows the thread pool queue growing if the code sleeps without async.
- Redis operations per second jump on one shard.
- Traces show an 8 s "wait for fixtures" step.

**2. Production architectural fix**

The rule: **a request that loses the lock must never wait longer than its time budget.**

1. **Serve old data first.**
   - Keep the previous fixtures with a soft TTL stored inside the value, and a long hard TTL on the key.
   - Losers return the old copy at once, with an "as of" time.
   - This removes almost all waiting.
2. **If there is no old copy, wait inside the process, not by polling Redis.**
   - Each pod keeps one shared task for each key (coalescing). So one pod makes one read, not thousands of polls.
   - Limit the wait, for example to 300 ms (illustrative).
   - Then fail quickly with a reduced response: the last published fixtures page saved as a file, or `503` with `Retry-After`.

```csharp
// shape only — check the current docs
var stale = await ReadWithSoftTtlAsync("fixtures:today");
if (stale is not null) { if (stale.IsExpired) TryStartRebuild(); return stale.Value; }

var shared = _inflight.GetOrAdd("fixtures:today", _ => WaitForValueAsync("fixtures:today"));
try { return await shared.WaitAsync(TimeSpan.FromMilliseconds(300), ct); }
catch (TimeoutException) { return await DegradedSnapshotAsync(ct); }  // fail fast
```

3. **Limit how many requests get in (admission control).** Add a `ConcurrencyLimiter` from the ASP.NET Core rate-limiting middleware, with a small queue, on the fixtures endpoint. Extra requests are then rejected quickly, not left waiting.
4. **Handle the lock correctly.**
   - Set the lock TTL longer than the p99 rebuild time, and extend it while the rebuild runs.
   - Release it only if the token matches (StackExchange.Redis `LockReleaseAsync`, or a compare-and-delete script).
   - Write the result with a version check, so an older rebuild can't replace a newer one. This is the fencing idea in [Q245](#sa-m05/h-q245-fencing-tokens-for-a-paused-settlement-leader).
5. **Make the rebuild smaller.** During a match, kick-offs and goals are events. Add them to the cached document as they happen. Run the full rebuild in the background.
6. **Guardrails.**
   - Count "requests waiting for a rebuild" and alert above a small number.
   - Run a chaos test (planned failure): make the rebuild take 10 s under match-day load.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Serve old data | No waiting, and web server load stays flat | Fixtures can be one rebuild old |
| Short wait, then reduced response | Predictable speed | Some users see a saved page or must retry |
| Reject with a limiter | Protects all other endpoints | Some requests are rejected during spikes |
| Updates from events | Fresh data without rebuilds | More code paths to keep consistent |

#### Follow-up question and quick answer

> **Follow-up:** The product team says old data during a live match is not acceptable. Scores must be current.
>
> **Quick answer:** Then the score must not be inside the slow summary. Put it in a small key for each match, updated by every match event and pushed to viewers. Then the fixtures summary can safely be a little old. Anything that must be current must be updated by events, not rebuilt when read.

> 🔗 **Go deeper:** [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [Little's Law](#services-scale/h-little-s-law-the-most-useful-equation-you-ll-ever-learn) · [Part B: distributed locks](#sd-coordination/h-part-b-distributed-locks-and-why-they-re-harder-than-they-look)

### Q520. Lockstep expiry of 8 million preloaded keys

> **Scenario.** A grocery app loads 8 million product keys at 02:00, all with a 24-hour TTL. Every night at 02:00 they expire within minutes of each other and overload the catalogue database. What is the root cause? How do you set expiry and refresh so keys never expire together again?

> **The idea:** A **cache avalanche** happens when huge numbers of keys expire together. Keys loaded at the same time with the same TTL will also die together.

#### Architectural answer

**1. Root cause / core challenge**

This is a cache avalanche: a very large number of keys expire together (not just one hot key). All 8 million keys are written during the preload, with the same 24-hour TTL. Redis stores expiry as a fixed clock time. So they all expire in the same short period the next night.

If the preload takes 20 minutes (illustrative), about 6,700 keys expire every second. Every request during that period misses the cache, and cache-aside sends it to the database.

The schedule makes it worse in two ways:

- The preload also starts at 02:00. So the database serves a full reload of 8 million rows on top of the misses.
- Each reload sets the same TTL again. So the same problem repeats every night.

Learn's caching guidance warns about exactly this. Filling a large cache "can impose a sudden, high load on the original data store".

How to prove it:

- Check `TTL` for a sample of keys found with `SCAN` (never `KEYS`). The remaining lifetimes all fall within one 20-minute period.
- The `expired_keys` counter in `INFO stats` jumps at 02:00.
- Cache misses and database CPU rise together, when the preload job starts.

**2. Production architectural fix**

1. **Reduce the harm tonight.**
   - Run a slow, limited script that reads all keys with `SCAN` and sets a new `EXPIRE` with a random lifetime between 20 and 28 hours (illustrative).
   - Move the preload away from the time when keys expire.
   - Limit how many cache misses can call the database at once. Then a burst of misses waits in a queue and does not overload the database.
2. **Add jitter to every TTL.** Add a random amount to each write, in proportion to the base TTL. Then the expiry times never line up again, even after a flush and full reload.

```csharp
// shape only — check the current docs
static TimeSpan Jittered(TimeSpan baseTtl, double spread = 0.2) =>
    baseTtl + TimeSpan.FromSeconds(
        (Random.Shared.NextDouble() * 2 - 1) * spread * baseTtl.TotalSeconds);

await db.StringSetAsync($"product:{sku}", payload, Jittered(TimeSpan.FromHours(24)));
```

3. **Stop preloading 8 million keys.** Preload only the popular ones, for example products viewed in the last seven days (illustrative). Load the rest only when someone asks (cache-aside), with one shared call for each key. Most of the 8 million are probably never read before they expire. Check this with hit counts.
4. **Refresh when data changes, not on expiry.**
   - Each product change publishes an event (saved in an outbox table, then sent to a Service Bus topic). A consumer updates or deletes the affected keys.
   - The TTL becomes a long backup with jitter (illustrative: 3–7 days).
   - For the most popular keys, a worker rewrites them before they expire (refresh-ahead).
5. **If you ever need a full reload, do it slowly.**
   - Read in batches from a read replica, continuing from the last key read (keyset paging).
   - Write each key with `SET … EX`, sending many together (pipelined). With the OSS cluster policy, `MSET` across slots fails.
   - Limit the speed so database CPU stays below a set level.
6. **Keep a TTL on every key.** The default eviction policy on Azure Managed Redis is `volatile-lru`, which removes only keys with a TTL. If you "fix" the avalanche by removing TTLs, you get out-of-memory errors instead.
7. **Guardrails.**
   - A weekly job samples the TTL values. It alerts if more than a few per cent of keys expire within any 10-minute period.
   - Load-test the 02:00 period with traffic like production.

**3. Key trade-offs**

- **Jitter** means one product can be up to 20% older or newer than the planned TTL. This is fine for catalogue data. But checkout must read prices from the source.
- **Loading on demand** makes the first read of a rarely used product slower. Coalescing and a limiter keep that cost small for one key and stop it from hurting the whole system.
- **Refresh from events** adds a pipeline, a consumer and their failures (lost events, wrong order). The backup TTL limits the damage.
- **Preloading only popular items** needs data on what is popular. An old list is still much better than writing 8 million keys without thinking.

#### Follow-up question and quick answer

> **Follow-up:** Why not just spread the preload over four hours instead of adding jitter?
>
> **Quick answer:** Spreading it changes the next expiry, but expiry still depends on how long the job runs. A faster run, a retry or a flush and reload lines everything up again. Jitter needs no memory and fixes itself, because every write gets its own random expiry. Do both, and let change events do most of the refreshing.

> 🔗 **Go deeper:** [Failure mode 3: cache avalanche](#sd-caching/h-8-failure-mode-3-cache-avalanche) · [TTL jitter helper](#sd-caching/h-ttl-jitter-helper) · [Bulkheads, fallbacks and load shedding](#services-resilience/h-bulkheads-fallbacks-and-load-shedding)

### Q521. Cold cache after a zonal loss floods Azure SQL

> **Scenario.** A rewards platform's cache is not zone-redundant. A zone problem removes both main and copy, and it comes back empty, with persistence off. 40,000 RPS of misses then take Azure SQL down for 35 minutes. Do you add persistence, pre-loading or dropping excess load? How do you prove the database survives an empty cache?

> **The idea:** An empty cache sends all its traffic to the database at once. Plan for that moment, and test that the database survives it.

#### Architectural answer

**1. Root cause / core challenge**

Two faults came together. The first is where the cache nodes were. Learn says an Azure Managed Redis cache with high availability, in a region with zones (separate data centres), spreads its nodes across zones by default.

So "non-zone-redundant" means one of these. High availability was off. Or the region has no zones. Or this is an older Azure Cache for Redis created before zone placement became the default. In each case, both nodes failed together.

The second fault is the real one. The database was sized for the normal hit ratio, not for the request rate. At an illustrative 95% hit ratio, Azure SQL gets 2,000 RPS.

With an empty (cold) cache, it gets all 40,000, which is 20 times its design load. Database workers (threads that run queries) run out. New requests fail with error 10928 (Learn notes it really means the worker limit), and clients retry.

That is why the outage lasted 35 minutes, not the few minutes a warm-up needs. As in [Q194](#sa-m04/h-q194-cold-gateway-cache-floods-a-fragile-fare-engine), nothing protected a weak database from an empty cache.

Persistence would not have helped. Learn says the RDB or AOF file is on a managed disk attached to the instance, and the cache reloads it "when it comes back online". That helps after a server failure, not while you wait for a zone to return.

It also needs high availability. And an hourly RDB snapshot can be an hour old.

To prove it, draw Redis calls and SQL calls per minute from Application Insights on one chart. Add the SQL metrics `workers_percent` and `sql_instance_cpu_percent`. The SQL line should jump at the moment the cache came back empty.

**2. Production architectural fix**

1. **First, limit the load that reaches the database.**
   - In every pod, limit how many cache-miss reads run at once. Size this from what Azure SQL can handle. For example, 400 safe parallel requests across 50 pods gives 8 for each.
   - Requests that get no permit receive a reduced answer ("balance updating") or a `503` with `Retry-After`.
   - Share misses for the same key inside each pod, so 1,000 readers of one member cause one query.

```csharp
// One per pod: caps cache-miss reads reaching Azure SQL (shape only)
var sqlGate = new ConcurrencyLimiter(new ConcurrencyLimiterOptions
{
    PermitLimit = 8,                 // illustrative: SQL budget / pod count
    QueueLimit = 16,
    QueueProcessingOrder = QueueProcessingOrder.OldestFirst
});

async Task<Balance?> LoadAsync(string memberId, CancellationToken ct)
{
    using RateLimitLease lease = await sqlGate.AcquireAsync(1, ct);
    if (!lease.IsAcquired) return null;   // caller serves the degraded view
    return await repo.GetBalanceAsync(memberId, ct);
}
```

2. **Make the cache zone redundant.** Deploy Azure Managed Redis with high availability in a region with zones. Learn says it is then zone redundant with no extra setting, and that you can't turn this off later. If the cache already runs busy, make it bigger, because it has less capacity when a zone is down.
3. **Warm up in order of importance, then increase the load slowly.** After a flush, a slow job first loads the most-used keys, such as active members' balances. The request limit starts low and rises over a few minutes. This lets the database fill its own memory cache too.
4. **Add persistence only for what it really does.** RDB makes recovery faster when both nodes fail and come back. It isn't a backup. You can't import it into another cache. Learn says you can't use it together with active geo-replication.
5. **Prove it with a game day (planned failure test).** In a test environment, create production-like load with Azure Load Testing, then flush the cache.
   - Chaos Studio Workspaces has a "Flush database" action for Azure Managed Redis.
   - Its "Cache Stampede" template also restarts MySQL and App Service. So build your own scenario for Azure SQL (its API is in preview, so check the current docs).
   - Pass rules: no 10928 errors; SQL CPU below an agreed limit; p99 within target; hit ratio above 90% within a set time.
   - Run it again after every capacity change.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Limit the load | The database survives any empty-cache start | Some users see reduced answers for minutes |
| Zone redundancy | A zone problem no longer empties the cache | High availability costs more, and you can't undo it |
| RDB persistence | Faster warm-up after both nodes fail and return | Up to one interval old, and no geo-replication |
| Making Azure SQL big enough for an empty cache | Simple | You pay all year for a 35-minute event |

#### Follow-up question and quick answer

> **Follow-up:** Why not keep a full copy in another region with active geo-replication?
>
> **Quick answer:** It protects against losing a region. But you pay for every instance, your application must handle the failover, and you can't use persistence with it. For a zone risk, zone redundancy plus load limits is the right size of fix. Add geo-replication only if your recovery target includes losing a region.

> 🔗 **Go deeper:** [Cache avalanche](#sd-caching/h-8-failure-mode-3-cache-avalanche) · [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [Proving it with Azure Load Testing and Chaos Studio](#dp-resilience/h-proving-it-metrics-azure-load-testing-and-chaos-studio)

### Q522. A sick cache slower than no cache

> **Scenario.** An airline's fare and seat map services cannot work without trying Azure Managed Redis first. When cache latency rises to 800 ms, every request waits for the cache timeout before using the database. That is slower than having no cache. How do you set timeouts and fallbacks so a sick cache fails fast?

> **The idea:** A cache should save time, so a slow one must be given up quickly. Short timeouts and a fallback stop it slowing every request.

#### Architectural answer

**1. Root cause / core challenge**

The cache is on the main path of every request. So when it is slow, its delay is added to every request instead of saving database time.

- Healthy: a hit takes about 1 ms (illustrative).
- Sick: every request waits up to 800 ms, or the full timeout, and then goes to the database anyway.
- Without the cache, the request would take only the database time (for example 40 ms).

Three defaults make it worse:

- **Long timeouts.** In StackExchange.Redis, `syncTimeout` is 5,000 ms by default, and `asyncTimeout` has the same value. Nobody chose a time limit. So the library's last safety limit became the limit.
- **Queuing.** The default `BacklogPolicy` queues commands while a connection is down, and they wait until their timeout. The multiplexer sends many requests over a few connections, so one slow reply delays all the ones behind it.
- **No memory of failure.** Each request finds out again that the cache is sick. Synchronous callers also hold threads while they wait, so the thread pool runs out (see [Q401](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool)).

To prove it, compare the time of the Redis call with the total request time in Application Insights. When things are slow, the Redis call should be most of the time. Then look at the cache's CPU and server-load metrics to find why Redis itself is slow.

```mermaid
sequenceDiagram
    participant API as Fare API
    participant BR as Cache breaker
    participant R as Azure Managed Redis
    participant DB as Fare database
    API->>BR: Get fare key, 50 ms budget
    BR->>R: GET
    R-->>BR: No reply within budget
    BR-->>API: Treat as miss, count failure
    API->>DB: Read through concurrency limit
    Note over BR,R: After enough failures, the breaker opens and calls skip Redis entirely
    API->>BR: Next request
    BR-->>API: Open, miss at once
```

**2. Production architectural fix**

1. **Set a time budget.** Start from the request target (illustrative: p99 of 300 ms). Give the cache a few times its healthy p99, for example 50 ms, not 5 seconds.
2. **Apply the budget where the code calls Redis.**
   - StackExchange.Redis commands don't take a `CancellationToken`, so wrap the task with `WaitAsync(budget)`.
   - This stops the waiting, not the command. The command still finishes in the background (the trap in [Q410](#sa-m09/h-q410-whenany-timeouts-that-never-cancel-the-call)).
   - Keep `asyncTimeout` as a last safety limit of about one second (illustrative).
   - Keep `connectTimeout` at about five seconds, as Learn advises, with `abortConnect=false`.
3. **Add a circuit breaker** (a switch that stops calls when many fail). When too many calls time out, the breaker opens. Requests then skip Redis for a set time. After that, a few test calls check if it has recovered. The Polly v8 defaults (0.1 failure ratio, at least 100 calls, a 30 s window and a 5 s break) are made for HTTP. Set your own values.

```csharp
var breaker = new ResiliencePipelineBuilder()
    .AddCircuitBreaker(new CircuitBreakerStrategyOptions
    {
        FailureRatio = 0.2, MinimumThroughput = 50,          // illustrative
        SamplingDuration = TimeSpan.FromSeconds(10),
        BreakDuration = TimeSpan.FromSeconds(15),
        ShouldHandle = new PredicateBuilder().Handle<TimeoutException>().Handle<RedisException>()
    }).Build();

async Task<RedisValue> TryCacheAsync(string key, CancellationToken ct)
{
    try
    {
        return await breaker.ExecuteAsync(async t =>
            await db.StringGetAsync(key).WaitAsync(TimeSpan.FromMilliseconds(50), t), ct);
    }
    catch (Exception e) when (e is BrokenCircuitException or TimeoutException or RedisException)
    {
        return RedisValue.Null;   // a miss; the database path has its own limit
    }
}
```
Shape only — check the current docs.

4. **Make sure skipping the cache can't flood the database.** When the breaker is open, every read goes to the database. Send these reads through a limit on parallel calls in each pod, with one shared call per key. Add a small in-process cache for seat maps, with a TTL of a few seconds. Fares already shown are priced again at booking anyway.
5. **Fail quickly while disconnected.** Consider `BacklogPolicy.FailFast`, so commands fail at once instead of waiting in a queue until timeout.
6. **Guardrails.** Alert when Redis p99 is above its budget, and when the breaker opens or closes. Run a test before production that adds delay to the cache path, for example with the Chaos Studio extension for AKS (preview).

**3. Key trade-offs**

- **A tight budget** sends more requests to the database on normal short delays. Size the database for the load when the breaker is open, not for the normal hit ratio.
- **`WaitAsync`** stops waiting but does not cancel the work. Those commands still use connection capacity until the safety timeout.
- **A breaker** has one state for everything. If only one shard is slow, an open breaker also skips the healthy shards. One breaker per endpoint is possible, but more complex.
- **An in-process backup cache** can be old, and differ between pods. Keep its TTL short, and never use it for booking.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set `syncTimeout` and `asyncTimeout` to 50 ms?
>
> **Quick answer:** Library timeouts apply to the whole connection and every command, including large values and operations that are slower for good reasons. Learn warns that a very small command timeout makes the connection look unstable. Set the budget on each call, where you know how long it may take. Keep the library timeout as the safety net.

> 🔗 **Go deeper:** [Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation) · [Circuit breakers](#sd-resilience/h-circuit-breakers) · [Circuit breaker for a slow odds validator](#sa-m05/h-q236-circuit-breaker-for-a-slow-odds-validator)

### Q523. Random ID probes bypass the cache into Cosmos DB

> **Scenario.** Bots test a marketplace's product API with 50,000 random IDs a minute. Every lookup misses the cache and reaches Cosmos DB, and RU (database work units) use grows six times with no new customers. Do you cache "not found" answers, add a Bloom filter or limit rates at the edge? What does each cost?

> **The idea:** **Cache penetration** means requests for things that don't exist pass straight to the database. Stop them early, and count what each defence costs.

#### Architectural answer

**1. Root cause / core challenge**

This is cache penetration (requests for things that do not exist pass through the cache). A cache only stores what exists. So a key that does not exist misses every time. 50,000 test requests a minute is about 833 a second, and each one goes straight to Cosmos DB.

A "not found" answer still costs RUs (request units, the Cosmos DB price of a call). Learn says 1 RU for a 1 KB point read, but gives no number for a 404. So read `x-ms-request-charge` on those replies.

If the API looks up products by ID without the partition key, each request becomes a query across all partitions, not a 1 KB point read. That would explain a sixfold rise better than the number of requests does.

To prove it, use Cosmos DB diagnostic logs. Group data requests by status code and add up the request charge per minute. 404s should account for most of the new RUs.

Then join the API logs with the Front Door access logs to see who sends them. Use socket IP, AS number (network owner) and JA4 fingerprint (a signature of the client software).

**2. Production architectural fix**

Start with the cheapest step, from the edge inwards.

```mermaid
flowchart LR
    C["Bot or shopper"] --> AFD["Azure Front Door"]
    AFD --> V{"ID format valid?"}
    V -->|"no"| R400["400, no lookup"]
    V -->|"yes"| BF{"Bloom filter says maybe?"}
    BF -->|"definitely not"| R404["404, no lookup"]
    BF -->|"maybe"| RC["Azure Managed Redis"]
    RC -->|"miss"| CDB["Azure Cosmos DB"]
    CDB -->|"not found"| NEG["Short not-found entry"]
```

1. **Check the ID before any lookup.** Reject any ID with the wrong format (prefix, length, check digit) with a `400`, at zero RU. Random IDs with the right format still get through. The lasting fix is public IDs that cannot be guessed, with a check digit or HMAC (a secret-key signature). Then guessed IDs fail the check.
2. **Limit request rates at the edge.** Front Door WAF (web application firewall) rate-limit rules count requests per socket IP over one or five minutes.
   - Each edge location counts separately, so a client can send several times the limit in total.
   - On Premium you can also group by AS number or JA4 fingerprint (preview). You can use the Bot Manager 1.1 rule set, with a JavaScript challenge for unknown bots.
   - Standard supports custom rules only.
   - Bot networks that spread requests over many IP addresses stay under the limit. Shared IP addresses block real users (see [Q197](#sa-m04/h-q197-rate-limit-keys-behind-cgnat-and-rotating-proxies)).
3. **Put a Bloom filter in front of the cache.** A Bloom filter is a small structure that says "definitely not there" or "maybe there". Load every real product ID into a RedisBloom filter. "Definitely not" returns a `404` without calling Cosmos DB.
   - At a 1% error rate, only 1 bad request in 100 gets through, so 100 times fewer.
   - Redis documents 9.585 bits per item at 1%. So an illustrative 20 million products need about 24 MB (20,000,000 × 9.585 ÷ 8).
   - **On Azure Managed Redis with Redis 7.4**, you must choose RedisBloom when you create the cache. It isn't offered on Flash Optimized, and you can't use it with active geo-replication.
   - **The filter is one key**, so it is also a hot key on one shard. Split it by ID prefix, or keep a copy in each pod.
   - **It must include new products** (see [Q524](#sa-m11/h-q524-nightly-bloom-filter-rejects-products-added-today)).
4. **Cache "not found" for a short time** (illustrative: 60 seconds). Against random IDs this barely helps, because each ID is new. It does help with web crawlers that keep asking for removed products. Limit it, or it becomes [Q525](#sa-m11/h-q525-negative-cache-markers-become-an-eviction-attack).
5. **Make each read cheap.** Look up products with a point read on ID plus partition key, never a query. Add an alert on normalised RU use, so you notice the next rise in minutes, not on the bill.

**3. Key trade-offs**

| Defence | Stops random IDs? | What it costs you |
|---|---|---|
| ID check | Only badly formed ones, unless IDs cannot be guessed | Almost nothing. IDs that cannot be guessed change the API. |
| Edge rate limiting | Only sources that send many requests | Front Door Premium for grouping and bots, and some real users on shared IPs are blocked |
| Bloom filter | About 99% at a 1% error rate | Memory, a module chosen at creation, a way to keep it fresh, and a hot key |
| Negative caching (caching "not found") | Only repeated requests | Memory for each different ID, and a risk of eviction during an attack |

Use all four as layers. If you can afford only one, choose the Bloom filter. It still works when the attacker keeps changing IP addresses.

#### Follow-up question and quick answer

> **Follow-up:** The bots change to real IDs copied from your sitemap. What now?
>
> **Quick answer:** That is no longer penetration. It is scraping (copying your data), and the cache handles it, because real IDs hit. Let Front Door cache public product replies, so those hits never reach the origin (your servers). Then treat it as a bot problem: use Bot Manager, JA4 grouping and limits per client.

> 🔗 **Go deeper:** [Penetration defence: validate, Bloom-filter, cache the "not found"](#sd-caching/h-penetration-defence-validate-bloom-filter-cache-the-not-found) · [Front Door WAF rate-limit rule](#sd-resilience/h-edge-front-door-waf-rate-limit-rule) · [Bloom filters](#sd-storage-engines/h-11-bloom-filters-a-bouncer-with-a-very-good-memory)

### Q524. Nightly Bloom filter rejects products added today

> **Scenario.** A pharmacy ordering platform rejects unknown product IDs with a Bloom filter (a compact "might exist" check) rebuilt each night. Products added during the day show "not found" until morning, and support thinks the catalogue sync is broken. What is the design mistake? How do you keep the filter correct as products change?

> **The idea:** A **Bloom filter** can say "definitely not here", but only about the items it was given. If the data changes and the filter doesn't, it rejects real items.

#### Architectural answer

**1. Root cause / core challenge**

A Bloom filter never says "no" wrongly, but only for the items it was given. Redis says it simply: a "no" answer means the item is not in the set. Here "the set" is last night's copy.

The team then used the filter's "definitely not" as the final answer for the live catalogue. So every product created since the rebuild is wrongly rejected. In pharmacy ordering, that blocks real orders for real medicines.

There are two more faults behind this one:

- **The rebuild has a race (a timing gap).** The job may read the catalogue at 01:00 and put the new filter in use at 01:20. Anything created in those 20 minutes is missing even from the "fresh" filter.
- **Deleted items never leave.** A Bloom filter can't remove an item. So stopped products stay "maybe" until the next rebuild. This direction does no harm, because the lookup goes to the database, which says no.

To prove it:

- Join the rejection logs with each product's `CreatedAt`. Every wrongly rejected ID should have been created after the last rebuild's watermark (the time point it read up to).
- Check 1% of filter rejections against the database. "Filter said no, database said yes" is your false "no" rate, and it should be zero.

**2. Production architectural fix**

1. **Reduce the harm today.** Every minute, run a job that adds products created since the last watermark with `BF.MADD`. Adding an existing item again with `BF.ADD` does no harm, so repeating a time period is safe. For signed-in pharmacy users, who are few and trusted, check the database when the filter says "no". Keep the strict rejection for anonymous users.
2. **Add to the filter when the product is written, before the commit.** A wrong "maybe" is safe, but a wrong "no" is an outage. So call `BF.ADD` before the product row commits. If the commit then fails, the filter has one extra ID, which only costs a database lookup. A consumer of the outbox or change feed adds every new product again, to repair anything the write path missed.
3. **Rebuild without a gap.** Record a watermark, then build into a new key. Apply the changes made since the watermark, then rename the new key over the old one in one step. With the OSS cluster policy, both keys need the same hash tag, or `RENAME` fails with CROSSSLOT.

```shell
# Nightly rebuild (shape only: check the current docs)
BF.RESERVE {cat}:bf:next 0.001 3000000      # capacity = catalogue x headroom
BF.MADD   {cat}:bf:next P-100001 P-100002 ...  # batches from the snapshot at watermark T0
BF.MADD   {cat}:bf:next ...                    # replay: products created since T0
RENAME    {cat}:bf:next {cat}:bf:products      # atomic swap, same hash slot
```

4. **Choose the size so layers never stack up.** When a filter is full, Redis adds a sub-filter (another layer). Adds stay fast, but each check must search every layer. Check `BF.INFO` after the rebuild. Alert well before the number of items reaches capacity.
5. **Know when to use a cuckoo filter.** A cuckoo filter is like a Bloom filter, but you can delete from it with `CF.DEL`. Use it if you often remove products and want the filter to say "no" at once. Its risks:
   - Redis warns that deleting an item you never added can damage the filter and cause wrong "no" answers.
   - Adding the same item twice also fills it.
   - Its lowest false "maybe" rate is about 0.78%.

   For a product recall, block using the database status, not any filter.
6. **Guardrails.**
   - Alert if the check ever finds more than zero false "no" answers.
   - Show the filter's age and the consumer's delay as metrics.
   - Run an automatic test that creates a test product and checks it can be ordered within an agreed time (illustrative: 5 seconds).

**3. Key trade-offs**

- **Writing to the filter on create** makes product creation depend on Redis. If the filter write fails, do not block the catalogue team. Check the database for that ID instead (fail open).
- **The database check for trusted users** costs extra database reads. It is safe because there are few of them and they are signed in.
- **Spare capacity** costs memory at the start. At 0.1%, Redis documents 14.378 bits per item, so 3 million places take about 5.4 MB. That is tiny compared with a blocked order.
- **A cuckoo filter** allows deletes, but it can fill up and fail, and can be damaged. Choose it only if old "maybe" answers really cause harm.

#### Follow-up question and quick answer

> **Follow-up:** Why not just rebuild the filter every five minutes?
>
> **Quick answer:** That makes the gap smaller but never removes it. Every rebuild costs a full catalogue read plus Redis CPU. The timing gap when you swap is still there. Adding on the write path keeps the filter fresh as things happen. The nightly rebuild then only clears deleted items and resets the size.

> 🔗 **Go deeper:** [Bloom filters](#sd-storage-engines/h-11-bloom-filters-a-bouncer-with-a-very-good-memory) · [Cache penetration](#sd-caching/h-7-failure-mode-2-cache-penetration) · [Keeping the cache consistent with the database](#sd-caching/h-12-keeping-the-cache-consistent-with-the-database)

### Q525. Negative cache markers become an eviction attack

> **Scenario.** A classified ads site caches empty search results to stop repeated misses. Attackers now send millions of different nonsense searches. Memory fills with "no results" entries, real listings are removed, and the hit rate drops from 90% to 35%. How do you keep caching empty results without giving attackers a way to flush the cache?

> **The idea:** If callers choose the key names, they choose how much memory you use. Caching "not found" answers needs limits, so rubbish can't push out real data.

#### Architectural answer

**1. Root cause / core challenge**

The attacker decides how many keys you create. Each new query string becomes a new "no results" key. Learn says each key has an extra cost of about 50 to 100 bytes, before the key name and the TTL records. So millions of markers soon use real memory.

Then eviction works against you. With an LRU policy, a marker written one second ago is the most recently used key. A listing last read ten minutes ago looks less used.

So the listing is removed, not the rubbish. The markers are also useless. A unique nonsense query is never asked again, so caching it saves nothing.

Negative caching (caching "nothing found") helps only with queries that repeat.

The numbers show the damage. Misses rose from 10% to 65%. So the search backend now gets 6.5 times its normal load from real users alone.

To prove it:

- Watch `evicted_keys` and the hit ratio in `INFO stats`, with the Azure Managed Redis evicted-keys and Used Memory Percentage metrics.
- Sample the keys with `SCAN` and `MEMORY USAGE`, and group them by key prefix.
- Add an application metric for hits on "no results" markers. Near zero means the markers give nothing.

**2. Production architectural fix**

1. **Never cache anything that fails the checks.**
   - First clean up the query: lowercase, trim, join extra spaces, sort filters, remove unknown parameters and limit the length.
   - Reject nonsense (too long, no letters, forbidden characters) with a `400`, and cache nothing for it.
   - Use a hash of the cleaned query as the key, so key size is fixed.
   - Cleaning also joins almost-identical queries, the method from [Q483](#sa-m10/h-q483-random-query-parameters-bust-the-output-cache).
2. **Cache "no results" only when the query repeats.** Store it only after the cleaned query has been seen at least twice in a time window. Count with a count-min sketch (a small fixed-size counting structure), in the process or with `CMS.INCRBY` from RedisBloom. Then the counter can't grow without limit. Unique rubbish is never stored. Real searches with no results, such as a new model that nobody has listed yet, are still cached.
3. **Keep these markers away from the listings' memory.** Azure Managed Redis supports one database per instance, and `SELECT` is off. So you cannot separate them with another database. Instead:
   - Keep "no results" markers in a size-limited in-process cache in each pod, so they never reach Redis.
   - Or put them in a small separate cache. Its size is the memory budget.

```csharp
// Shape only — check the current docs
var negatives = new MemoryCache(new MemoryCacheOptions { SizeLimit = 100_000 });

async Task<SearchResult> SearchAsync(string raw, CancellationToken ct)
{
    if (!QueryRules.TryNormalise(raw, out var q)) return SearchResult.Invalid; // never cached
    if (negatives.TryGetValue(q, out _)) return SearchResult.Empty;
    var cached = await redis.StringGetAsync("search:" + Hash(q));
    if (cached.HasValue) return Deserialize(cached);
    var result = await search.QueryAsync(q, ct);
    if (result.Count > 0)
        await redis.StringSetAsync("search:" + Hash(q), Serialize(result), TimeSpan.FromMinutes(10));
    else if (sketch.Increment(q) >= 2)                // admit repeats only
        negatives.Set(q, true, new MemoryCacheEntryOptions
            { Size = 1, AbsoluteExpirationRelativeToNow = TimeSpan.FromSeconds(60) });
    return result;
}
```

4. **Pick an eviction policy that protects listings.** The default on Azure Managed Redis is `volatile-lru`.
   - If the markers must stay in Redis, give them much shorter TTLs and use `volatile-ttl` (remove the key closest to expiry), so they go first.
   - Or use `allkeys-lfu`, so listings that are read often live longer than keys hit once. LFU helps, but it doesn't limit memory.
   - The CLI offers `--eviction-policy` on `az redisenterprise database update`. The command is in preview, so check the current docs.
5. **Limit each client.** Add a Front Door WAF rate-limit rule on the search path. Add a partitioned rate limiter in ASP.NET Core, keyed by user or IP address. Be careful with shared IP addresses (see [Q197](#sa-m04/h-q197-rate-limit-keys-behind-cgnat-and-rotating-proxies)).
6. **Guardrails.** Alert on any eviction among listing keys, and on the share of memory used by markers. Count unique cleaned queries per minute, and set a target for the hit ratio.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Cache only after two sightings | Rubbish is never stored | The first repeat still reaches search, and the sketch counts a little too high |
| Markers in process | Redis memory is not touched | Each pod learns alone, and memory grows with the number of pods |
| Separate small cache | A fixed memory limit shared by all pods | One more instance to pay for and run |
| `volatile-ttl` or `allkeys-lfu` | Listings survive floods | Needs careful TTLs, and neither one limits memory |
| Strict checks | Cheapest filter | Some unusual but real queries are rejected |

#### Follow-up question and quick answer

> **Follow-up:** Why not store "known empty" queries in a fixed-size Bloom filter? Memory would never grow.
>
> **Quick answer:** Because a wrong "yes" from the filter hides real results. A query that does have listings would show "no results" until the filter is replaced. The error goes the wrong way. A filter is safe for "definitely not valid", never for "definitely empty".

> 🔗 **Go deeper:** [Penetration defence: validate, Bloom-filter, cache the "not found"](#sd-caching/h-penetration-defence-validate-bloom-filter-cache-the-not-found) · [Bot defence basics](#sd-resilience/h-bot-defence-basics) · [Sizing the cache](#sd-caching/h-13-sizing-how-big-should-the-cache-be)

## Write strategies, invalidation and in-process L1 caches (Q526–Q534)

The database and the cache are two separate copies. These cases are about the order of writes and how old values get removed.

### Q526. Cache-aside race that oversells stock

> **Scenario.** An online shop's stock service uses cache-aside (read cache, else database). It updates Azure SQL, then deletes the Redis key. Under load, about one product in 20,000 shows old stock for the full 30-minute TTL, and too many items are sold. Explain the read and write race that causes it, and how you close it.

> **The idea:** With **cache-aside**, a slow reader can write an old value back after you deleted it. The order of reads and writes decides what stays cached.

#### Architectural answer

**1. Root cause / core challenge**

The team used the order that Learn's Cache-Aside pattern recommends: update the database, then remove the cached item. That order fixes the race where you delete first. It does not fix the race with a slow reader. Learn says clearly that cache-aside doesn't guarantee consistency (that cache and database always match).

1. A reader misses, because the key expired or was removed.
2. It reads stock 5 from Azure SQL.
3. Before it writes to the cache, it pauses: a garbage collection pause, a waiting thread-pool task, or a retry.
4. A writer saves stock 0 and deletes the key. There is nothing to delete yet.
5. The reader continues and stores stock 5 with a 30-minute TTL.

Nothing deletes the key again, so it stays wrong until it expires. If the cache is filled from a readable replica that lags behind, the time gap grows by that lag. One in 20,000 fits this: rare, depends on load and hard to reproduce.

Selling more than the stock is a second, separate design fault: checkout trusted a cached number. A cache can only ever give a hint about stock.

```mermaid
sequenceDiagram
    participant R as Reader pod
    participant C as Redis
    participant DB as Azure SQL
    participant W as Writer pod
    R->>C: GET stock key
    C-->>R: Miss
    R->>DB: SELECT qty and version
    DB-->>R: qty 5, version 900
    Note over R: Stalled by GC or thread-pool queueing
    W->>DB: UPDATE qty 0, version 901
    W->>C: DEL stock key
    R->>C: SET qty 5, TTL 30 minutes
    Note over C: Stale until the TTL expires
```

How to prove it:

- Record the row version with every cache SET and DEL.
- Every minute, a checker compares the cached and database versions for a random set of SKUs (products).
- For each mismatch, the traces show a SET whose database read started before the DEL.

**2. Production architectural fix**

1. **Never let the cache decide stock.** Checkout subtracts in Azure SQL with `UPDATE ... SET Qty = Qty - @n WHERE Sku = @sku AND Qty >= @n`. If no row is updated, the item is out of stock. Now overselling is impossible, whatever the cache says. Cut the TTL for displayed stock to about 30–60 seconds (illustrative), with jitter.
2. **Give every cached value a version.** Add a `rowversion` column. Learn describes it as a number that increases automatically and is unique in the database. Read it together with the quantity.
3. **Make writes conditional.** Never SET without checking. Use a Lua script, which Redis runs as one step, that writes only if the new version is newer than the stored one.
4. **The writer should write the new value, not just delete.** After commit, the writer stores the committed quantity at version 901. Then the slow reader's SET with version 900 is rejected. A plain DEL can't do this, because a missing key accepts any version.
5. **Extra protection.** Fill the cache from the primary, not a replica. A reader that takes longer than a set time between read and SET throws its value away.

```csharp
// Shape only — check the current docs. Versions are zero-padded 16-char hex
// strings from rowversion, so string comparison orders them correctly.
const string SetIfNewer = """
local cur = redis.call('HGET', KEYS[1], 'v')
if cur and cur >= ARGV[1] then return 0 end
redis.call('HSET', KEYS[1], 'v', ARGV[1], 'qty', ARGV[2])
redis.call('PEXPIRE', KEYS[1], ARGV[3])
return 1
""";

await redis.ScriptEvaluateAsync(SetIfNewer,
    new RedisKey[] { $"stock:{sku}" },
    new RedisValue[] { versionHex, qty, ttlMs });
```

The script compares hex strings. This avoids Lua's floating-point numbers, which lose accuracy on large whole numbers.

6. **Guardrails.** Alert on any mismatch older than one TTL. Count how often the conditional subtract rejects an order. This is your "would have oversold" metric. Add a chaos test that adds a delay between the read and the SET.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Delayed second delete | Very easy to add | Only lowers the chance. A reader paused longer than the delay still wins. |
| Version check on write | Always correct, no locks | Database change, a script on every write, and tests for it |
| Short TTL only | No code | More database reads. Old data gets shorter but never goes away. |
| Conditional subtract in SQL | Overselling is impossible | Very busy rows for sale items. Needs short transactions, see [Q460](#sa-m10/h-q460-anti-cheat-call-inside-a-transaction-drains-the-pool). |

#### Follow-up question and quick answer

> **Follow-up:** Why not take a shared lock on the key while you read and fill?
>
> **Quick answer:** A lock adds one call to every miss and a new way to fail. It also has the same fault: a lock holder that pauses longer than its time limit writes late, unless every write carries a fencing token. That token is the version. So use the version directly and skip the lock.

> 🔗 **Go deeper:** [Versioned set: never let an old value overwrite a newer one](#sd-caching/h-versioned-set-never-let-an-old-value-overwrite-a-newer-one) · [Drop stock: a strongly consistent conditional decrement in Azure SQL](#sd-consistency/h-drop-stock-a-strongly-consistent-conditional-decrement-in-azure-sql) · [Flash-sale checkout](#sd-case-flash-sale)

### Q527. Write-through dual write shows unsaved tariffs

> **Scenario.** A telecom's price plan service writes to both Redis and Azure SQL in app code. When the SQL write times out after the Redis write worked, customers see a plan that was never saved. A check finds 300 mismatches a week. Why is this a dual write (two separate saves), and how do you redesign it?

> **The idea:** A **dual write** saves to two systems with no shared transaction. One can succeed while the other fails, so only the main record should decide the truth.

#### Architectural answer

**1. Root cause / core challenge**

Two systems get two separate writes, and no transaction covers both. The code writes Redis first. So the cache can hold a value that the system of record never accepted. Three kinds of failure cause the 300 mismatches:

- **Cache ahead of the database.** Redis works and SQL fails. Customers see a tariff that doesn't exist.
- **A timeout tells you nothing.** A SQL timeout in the client doesn't say whether the command was rolled back or saved. The code may "fix" this by putting the old value back in Redis. If SQL had in fact saved, you get the opposite mismatch.
- **Edits at the same time mix up.** Admin A writes Redis, B writes Redis, B saves to SQL, then A saves. Now Redis has B's tariff and SQL has A's.

Learn's write-through reference design for Azure Managed Redis and Azure SQL names the rule this code breaks. If the SQL write fails, don't write the value to Redis as if it were saved. It also says the pattern gives no atomic (all or nothing) transaction across the two stores.

This is the same trap as [Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders), with a cache instead of a message broker.

How to prove it:

- Have the matching job put each mismatch in a group: value only in cache, older version in cache, or newer version in cache.
- Join the "only in cache" cases to failed SQL calls in Application Insights by operation ID. Expect most of them to be timeouts.

**2. Production architectural fix**

1. **Reduce the harm today.** Change the order, and stop writing values to the cache. Save to SQL, then delete the key, and let the next read load it. On any SQL error or timeout, delete the key and never put back an "old" value. Shorten the tariff TTL as a backup.
2. **Make SQL the only place that decides what is saved, with an outbox** (a table of work to do). In one transaction:
   - write the tariff, whose `rowversion` becomes the version;
   - store the request's idempotency key (an ID that makes repeats harmless);
   - add an outbox row: "refresh tariff X at version V".
3. **Update the cache after the commit, with a version check.** Write the tariff to Redis only if the version is newer, as in Q526. Then mark the outbox row as done.
4. **If Redis fails, repair later.** Leave the outbox row open, and let a repair worker retry it safely. The API returns `202 Accepted` or an error that can be retried, as the reference design suggests. It never returns a normal success.
5. **Solve unclear timeouts with the idempotency key.** The client retries with the same key. If the first attempt was saved, the server finds the key and returns the stored result, without writing twice ([Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit)).
6. **Another way to feed the cache.** Instead of your own outbox, the Azure Functions SQL trigger reads SQL change tracking. Learn notes that it combines several changes to one row into one change. That is fine for a cache, which only needs the latest state. But you still need the version check.
7. **Guardrails.**
   - Only the identity of the write path may change the tariff tables.
   - Keep the matching job running all the time. Alert on any mismatch older than one TTL.
   - Alert on the age of the oldest open outbox row.

```csharp
// Shape only — check the current docs.
await using var tx = await db.Database.BeginTransactionAsync(ct);
if (await db.Idempotency.AnyAsync(i => i.Key == cmd.Key, ct))
    return await StoredResultAsync(cmd.Key, ct);
var tariff = await db.Tariffs.SingleAsync(t => t.Id == cmd.TariffId, ct);
tariff.Apply(cmd);
db.Idempotency.Add(new(cmd.Key, tariff.Id));
db.Outbox.Add(OutboxRow.RefreshCache($"tariff:{tariff.Id}"));
await db.SaveChangesAsync(ct);   // rowversion assigned here
await tx.CommitAsync(ct);
await cache.SetIfNewerAsync(tariff);  // failure leaves the outbox row pending
```

**3. Key trade-offs**

- **Delete after commit** is the simplest fix. The cost is a miss on the next read. The Q526 race stays unless you add versions when filling.
- **Outbox plus versioned write-through** shows new data right after a write. The cost is a table, a worker and a "pending" state that clients must understand.
- **Change tracking** removes the outbox code. But it adds polling delay (the trigger checks every 1,000 ms by default) and one more part to run.
- **Two-phase commit across SQL and Redis** is not available. Don't design as if it were.

#### Follow-up question and quick answer

> **Follow-up:** After the new design, an operator fixes a tariff directly in SQL with a script. What happens to the cache?
>
> **Quick answer:** Nothing writes to the outbox, so the cache serves the old tariff until the TTL expires. That is why you keep a TTL backup and a change-tracking or CDC (change data capture) feed next to the outbox. Better still, ban direct writes. Send fixes through the same command path, so the outbox and audit record are always written.

> 🔗 **Go deeper:** [The transactional outbox: the dual-write trap](#services-resilience/h-the-transactional-outbox-the-dual-write-trap) · [Keeping the cache consistent with the database](#sd-caching/h-12-keeping-the-cache-consistent-with-the-database) · [Two systems, one promise](#messaging-outbox/h-two-systems-one-promise)

### Q528. Write-behind inventory and the real-money line

> **Scenario.** A mobile game's architects want write-behind for player items: save changes in Azure Managed Redis first, then copy to Azure SQL every 30 seconds. Some items cost real money. Which data may be written later? How much can be lost on failover, and where do you draw the line?

> **The idea:** **Write-behind** saves to the cache first and the database later. Until that copy happens, the cache holds the only record, so ask what losing it costs.

#### Architectural answer

**1. Root cause / core challenge**

With write-behind (write to the cache first, save to the database later), Redis holds the only copy of a change until it is saved. So the real question is not "is Redis reliable?". It is "how old is the oldest unsaved change, and what happens to it in each failure?"

- **Replica failover.** Learn's reliability guide says Azure Managed Redis copies to replicas a little later (asynchronously). In a zone failure, data not yet copied may be lost. That loss is "typically measured in seconds". Buffered changes inside that delay disappear.
- **Losing both primary and replica.** Persistence needs high availability. AOF is saved once a second, and RDB runs every 1, 6 or 12 hours. With persistence off, the whole unsaved buffer is lost. Learn also says you can't use persistence with active geo-replication.
- **Bugs in the flusher** (the job that saves to the database). If it takes a batch and crashes before saving, the batch is lost. If it saves and crashes before confirming, it writes it twice.
- **Backlog.** The real loss window is not 30 seconds. It is the flush interval, plus the flush backlog, plus the replica delay. If SQL slows down and the backlog reaches 5 minutes (illustrative), losing the cache loses 5 minutes of player progress.

For paid items, each lost change is a customer who paid and received nothing. That means support tickets, refunds and chargebacks, and possibly consumer-law and accounting duties (confirm these with legal).

**2. Production architectural fix**

1. **Decide by money and duty, not by data type.**

```mermaid
flowchart TD
    A["Inventory change"] --> B{"Bought with real money<br/>or can be changed into it?"}
    B -->|"Yes"| C["Synchronous SQL transaction<br/>with receipt ID, then cache"]
    B -->|"No"| D{"Would losing it need<br/>a refund or an apology?"}
    D -->|"Yes"| E["Durable log first<br/>Event Hubs or outbox"]
    D -->|"No"| F["Write-behind via Redis<br/>flushed every 30 s"]
    C --> G["Azure SQL Database"]
    E --> G
    F --> G
```

2. **Paid path: save at once.**
   - Purchases, premium currency, paid rewards, trades between players and anything that can be sold for premium currency go straight to SQL in one short transaction.
   - Put a unique constraint on the store receipt or transaction ID, so a repeated receipt can't give the item twice.
   - Update the cache only after the commit.
   - Purchases are rare compared with inventory reads, so a few milliseconds of SQL per purchase is not noticeable.
3. **Earned items with value: a safe log, not memory.**
   - Items won in play, crafting results and soft (free) currency that can't be bought go to an append-only safe log such as Event Hubs. Use the player ID as the key, so each player's events stay in order ([Q299](#sa-m06/h-q299-ordered-inventory-events-and-failover-for-two-million-players)).
   - A consumer writes them to SQL, safe to repeat, using a sequence number for each player.
   - You still save in batches, without making memory the only copy.
4. **Cosmetic data and data you can calculate again: write-behind is fine.** For example, equipment sets, last position, tutorial flags and screen settings.
   - Buffer in a Redis Stream (a log inside Redis) for each shard.
   - The flusher reads with a consumer group and confirms with `XACK` only after the SQL commit.
   - Writes check the version, so repeats do no harm.
5. **Measure the real loss window.**
   - Report the age of the oldest unsaved change as a metric. That is your real RPO for this group of data.
   - Alert when it goes above an agreed limit. When the backlog grows, reject or slow non-essential writes.
6. **Choose cache protection to match.** Use zone redundancy. Use AOF if the write-behind data must survive losing both nodes. Accept the speed cost Learn describes for AOF, and remember that AOF rules out active geo-replication.

**3. Key trade-offs**

| Group | Write delay | Worst possible loss | Cost |
|---|---|---|---|
| Save to SQL at once | Highest | None after success is confirmed | SQL capacity sized for purchase peaks |
| Safe log | Low | None after the event is accepted | One more service, plus ordering and repeat-safe work |
| Redis write-behind | Lowest | Flush interval plus backlog plus replica delay | Must be stated in the product's terms |

If premium currency can buy everything, almost nothing is cosmetic. Review the groups whenever the game's economy changes.

#### Follow-up question and quick answer

> **Follow-up:** Azure SQL is down for 10 minutes during a sale. Do you stop selling items?
>
> **Quick answer:** You stop giving out items, not taking orders. Save the checked receipt in a safe queue with its idempotency key, show "purchase pending", and give the item when SQL returns. The store's receipt proves the purchase. So nothing is lost and nothing is given twice.

> 🔗 **Go deeper:** [The five caching patterns](#sd-caching/h-3-the-five-caching-patterns) · [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless) · [Azure Managed Redis: fast, and only as consistent as you design it](#sd-consistency/h-azure-managed-redis-fast-and-only-as-consistent-as-you-design-it)

### Q529. Out-of-order change feed updates leave availability stale

> **Scenario.** A hotel booking platform updates its availability cache from the Cosmos DB change feed, writing each event's value into Redis. In a burst, workers process events for one room out of order, and the cache becomes older than the database. How do you make event-driven cache updates safe in any order?

> **The idea:** Events can be processed in a different order from the changes. Give each value a version, so an older update can't replace a newer one.

#### Architectural answer

**1. Root cause / core challenge**

The change feed (the list of changes in Cosmos DB) is in order where it matters. Learn says items come in order of change time. This is guaranteed for each partition key, but not across different partition key values.

The change feed processor gives each lease (a share of the work) to one instance at a time. So the wrong order is created later in your pipeline, or by the data model. The SET has no condition.

So the last write to arrive wins, even if it is not the newest.

The usual causes:

- **Parallel work inside the handler.** This can be `Task.WhenAll` or `Parallel.ForEach` over a batch. It can also be sending events to a queue read by several consumers. Each one runs two updates for one room at the same time.
- **One room is not one partition key.** Availability may be keyed by date. Or each room-night may be a separate item under different keys. Then "the same room" has no order across those keys.
- **Zombie workers.** A worker pauses longer than the lease time (60 seconds by default). Another instance takes the lease and reads again from the checkpoint (saved position). Then the first worker wakes up and writes its old batch.
- **Early checkpoints.** Learn warns that async work you don't await in the handler can be marked as done before it finishes.
- **Separate retries.** A retry queue for failed Redis writes writes old values after newer ones have arrived.

To prove it, log the room, document version, lease token and instance name with every Redis write. A checker finds keys whose cached version is older than the one in Cosmos DB. Lease taken and released messages show handovers during the burst.

**2. Production architectural fix**

1. **Make the order of writes not matter.** Store a version with each cached value. Write through a Lua script that accepts only newer versions (the script in Q526). Then order does not matter. Repeated events (at-least-once delivery means one or more times) also do no harm.
2. **Choose a version that really only goes up for each item.** Learn describes `_lsn` as a batch ID that many items can share. `_ts` is in whole seconds, so two writes in one second get the same value. Add your own `version` field that goes up on every write. Protect it with an `_etag` check, so two writers can't both write version 8.
3. **Still keep each room in order in the pipeline.**
   - In the handler, group the batch by room.
   - Process different rooms in parallel, but each room's changes one by one.
   - Await everything before you return.
   - If you must send to Service Bus, use sessions with `SessionId` set to the room ID.
4. **Or delete instead of set.** If you delete the key on every event, order does not matter. The cost is a point read on the next miss, and the fill race from Q526. Use set-if-newer for busy rooms and delete for the rest.
5. **Handle deletes.** Latest version mode doesn't report deletes. So removed rooms or expired holds stay in the cache. Either mark items as deleted with a flag and a TTL, or read in all versions and deletes mode, which needs continuous backup.
6. **Guardrails.**
   - Write failed changes to a store for errors, as Learn recommends. Do not retry them on a separate path.
   - Watch the change feed estimator for delay.
   - Keep a TTL backup on availability, short enough to limit the damage.

```csharp
// Shape only — check the current docs.
async Task HandleChangesAsync(ChangeFeedProcessorContext ctx,
    IReadOnlyCollection<RoomAvailability> changes, CancellationToken ct)
{
    var perRoom = changes.GroupBy(c => c.RoomId);
    await Parallel.ForEachAsync(perRoom, ct, async (room, token) =>
    {
        foreach (var c in room.OrderBy(c => c.Version))   // sequential per room
            await cache.SetIfNewerAsync($"avail:{c.RoomId}", c.Version, c, token);
    });   // returns only when every write has finished, then the lease checkpoints
}
```

**3. Key trade-offs**

- **Versioned set** handles every cause of wrong order. It costs one data field and a script on every write.
- **Processing each room in order** means less parallel work for busy rooms. A burst on one popular room is handled one at a time. This is the large-customer problem from [Q251](#sa-m06/h-q251-whale-customer-serialised-on-one-session).
- **Delete only** is simplest. The cost is extra Cosmos DB reads after every change. This matters during exactly the bursts that caused the problem.
- **New partition keys** so each room has one key fixes the model but needs a migration. Do it only if order for each room matters elsewhere too.

#### Follow-up question and quick answer

> **Follow-up:** The account adds a second write region. Does your version method still work?
>
> **Quick answer:** Then the change feed follows the timestamp after conflicts are solved, `crts`. In latest version mode, a change can be dropped if a newer one arrived from another region. The cache still ends up correct, if you only accept higher versions. But the version must survive conflict solving. So use it as the path of a custom last-writer-wins conflict policy, or do not let two regions write the same room at the same time.

> 🔗 **Go deeper:** [A safety net: make consumers tolerant of disorder](#messaging-delivery/h-a-safety-net-make-consumers-tolerant-of-disorder) · [Why a key gives you ordering](#messaging-delivery/h-why-a-key-gives-you-ordering) · [Versioned set: never let an old value overwrite a newer one](#sd-caching/h-versioned-set-never-let-an-old-value-overwrite-a-newer-one)

### Q530. Bulk repricing floods invalidation and the database

> **Scenario.** A wholesaler changes prices for 2 million products in one batch, and its event-driven clearing sends 2 million delete events. The hit rate drops to zero, the database is overloaded for 40 minutes and the clearing queue falls further behind. How do you redesign cache clearing for bulk changes?

> **The idea:** Clearing a few keys is cheap, but clearing millions turns into a flood of work and misses. Bulk changes need their own way to switch to new data.

#### Architectural answer

**1. Root cause / core challenge**

Removing keys one by one costs work in proportion to the size of the change. That is fine for one edit and very bad for a large batch.

- **The queue becomes the limit.** At 1,000 deletes a second (illustrative), 2 million events take about 33 minutes to clear. During that time, some SKUs show new prices and others old ones. Mixed prices for 40 minutes are a correctness bug by themselves.
- **Every delete causes a miss.** Soon every catalogue read misses, and popular SKUs miss on dozens of instances at once. Each miss is filled by a one-row query. So the database gets up to 2 million random single reads, plus a stampede on the popular ones.
- **A loop that feeds itself.** A slow database makes fills slow, and slow fills keep the hit ratio low. If the invalidation consumer reads prices again, or shares the database, it slows too, so the delay grows.

To prove it, put these on one timeline from the start of the batch. Use queue depth, age of the oldest message, cache misses a second, hit ratio, and database CPU or log rate. The miss line should follow the delete line.

**2. Production architectural fix**

1. **Reduce the harm first.**
   - Empty the remaining queue. One logical removal (step 2) replaces it.
   - Limit how many cache fills run at once in each instance (a bulkhead).
   - Turn on request coalescing. `HybridCache` lets only one caller per key, per instance, run the factory.
   - Serve the old value while one caller refreshes it.
2. **Remove by generation (version of the whole price list), not by key.**
   - The batch publishes a new price-list version N+1 in SQL.
   - Price keys include it: `price:v{N}:{sku}`.
   - One small key, `price:current`, holds N. Instances keep this pointer in memory and refresh it within seconds, or on one event.
   - Changing the pointer makes all 2 million entries invalid with one write. Old-generation keys just expire by their TTL.
   - `HybridCache`'s `RemoveByTagAsync` works the same way. Learn calls it a logical "ignore anything created before this point" rule, not a real delete. Learn also notes that other servers' memory copies don't change, so the in-process layer must also watch the pointer.
3. **Warm the cache before you switch, so the hit ratio never falls sharply.**
   - A warm-up job reads new prices in large sets, for example 10,000 SKUs per query (illustrative). That is 200 queries instead of 2 million single reads.
   - It writes them to `price:v{N+1}:*` in pipelined batches at a limited speed.
   - Only then does it change the pointer. So the hit ratio never drops.
   - Plan memory for both generations at the same time: 2 million × 300 bytes is about 600 MB (illustrative).
4. **Handle bulk changes and single edits differently.**
   - Single-SKU edits keep one event per key, with versioned set-if-newer.
   - Batches send one "price list published" event.
   - The event pipeline groups changes. If more than a set number of keys change within a time window, it switches to bulk mode automatically.
5. **Guardrails.**
   - Limit the speed of invalidation consumers.
   - Alert on the age of queued messages and on the hit ratio for each key prefix.
   - Before each busy season, run a load test that replays a 2-million-SKU price change.

```csharp
// Shape only — check the current docs.
long gen = await priceGen.CurrentAsync(ct);          // in-memory, refreshed every few seconds
return await hybrid.GetOrCreateAsync($"price:v{gen}:{sku}",
    async t => await prices.LoadAsync(sku, t),
    new HybridCacheEntryOptions { Expiration = TimeSpan.FromHours(6) },
    cancellationToken: ct);
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Switch the generation | One write makes everything invalid, all at once | Also removes SKUs that did not change, and needs double memory for a while |
| Warm up, then switch | No sudden drop in hit ratio | A warm-up job, and new prices go live later |
| One event per key | Exact | Work grows with batch size. Keep it for small changes. |
| Refresh early for popular SKUs only | Protects the busiest keys cheaply | All other keys still miss once |

#### Follow-up question and quick answer

> **Follow-up:** Only 300,000 of the 2 million SKUs really changed price. Isn't changing the whole generation wasteful?
>
> **Quick answer:** A little. But the warm-up reads all 2 million in a few hundred set queries. That costs far less than 300,000 random misses. If the waste matters, give each category or supplier its own generation, so a batch changes only the parts it touched. The in-memory form of this problem, where a removal reaches only one instance, is [Q482](#sa-m10/h-q482-price-evictions-reach-only-one-instance).

> 🔗 **Go deeper:** [Invalidation: the hard part](#sd-caching/h-5-invalidation-the-hard-part) · [The cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd) · [.NET: HybridCache as the default](#sd-caching/h-net-hybridcache-as-the-default)

### Q531. Regulated tariff freshness beyond CDC lag

> **Scenario.** A regulated energy company must show a new price within 60 seconds of a change. But its cache clearing from Azure SQL change capture (CDC) is 6 to 12 minutes late during night loads. Do you shorten TTLs, clear at write time or change how prices are read? How do you prove this to the regulator?

> **The idea:** A promise about freshness can't rest on a feed with no time guarantee. Find every delay between the change and what the customer sees.

#### Architectural answer

**1. Root cause / core challenge**

A legal promise about freshness depended on a pipeline that only does its best. In Azure SQL Database, CDC (change data capture, a feed of changed rows) runs its scan every 20 seconds, and you can't change that.

Learn says clearly that "No Service Level Agreement (SLA) is provided for when changes are populated to the change tables". The scan reads the transaction log in order. During the nightly load, millions of load rows, plus an old copy of each updated row, are in the log before a two-row tariff change.

Then the program that turns change rows into cache deletes adds its own delay. So the 60-second promise depends on how big an unrelated batch job is.

To prove it:

- `sys.dm_cdc_log_scan_sessions` shows a latency column rising during the load.
- `cdc.lsn_time_mapping` gives the save time of each tariff change.
- Compare that save time with the time the delete was sent, and with the first reply that showed the new tariff. The gap matches the 6–12 minutes.

**2. Production architectural fix**

1. **Reduce the harm tonight.** Stop using CDC for tariffs. Give tariff cache entries a TTL well under 60 seconds (illustrative: 20 s). Fill them from the primary, not from a replica or a read copy fed by CDC. There are few tariffs, so the extra database reads are very small.
2. **Change the read path: check the version.**
   - Keep a one-row `TariffVersion` for each region. Increase it in the same transaction that publishes the tariff.
   - Each request reads the version with a primary-key lookup, and the cache key includes the version.
   - So a new tariff means a new key, and nothing needs to be removed.
   - Each pod can remember the version for a few seconds (illustrative: 5 s) to limit load. Then the oldest a value can be is that time, whatever CDC does.

```csharp
// Shape only — check the current docs
public async Task<Tariff> GetTariffAsync(string region, CancellationToken ct)
{
    long v = await versions.GetAsync(region, ct);   // PK read on primary, memoised ~5 s per pod
    return await cache.GetOrCreateAsync(
        $"tariff:{region}:v{v}",                   // new version means new key, no delete needed
        async c => await LoadTariffAsync(region, v, c),
        new HybridCacheEntryOptions { Expiration = TimeSpan.FromHours(1) },
        cancellationToken: ct);
}
```

3. **Use start dates.** Most tariff changes are planned. Store `EffectiveFrom` and cache the whole schedule. Then the clock decides which tariff applies at request time. A change planned for midnight is correct at midnight, with no removal at all.
4. **Add a direct delete to make it faster, not as the guarantee.** After the commit, the publishing service (which has little traffic) also deletes the old Redis keys. If that call fails, the version check still protects you.
5. **Keep CDC for analytics and search,** which can wait minutes.
6. **Proof for the regulator.**
   - Define the SLI (the measured number) as the time from saving the tariff to the first reply that shows the new version, across every pod and region.
   - Put the tariff version on every quote reply and in Application Insights.
   - After each publish, a test client asks every pod until all report the new version. It records how long this took, compared with the save time in an audit table.
   - Alert at 45 seconds. Keep the result of each change in storage that can't be changed, as the audit record. Report the worst time, not the average.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Short TTL only | Simple, and works today | Data can be as old as the TTL. More database reads. No proof for each change. |
| Version in the cache key | The limit is the memory time, and you can prove it for each change | One database read per pod every few seconds. Old versions stay until they expire. |
| Start dates | Planned changes are exact at the moment they start | Clocks must be accurate, and it does not cover urgent unplanned changes |
| Direct delete | Fastest | A second write that can fail silently, so it can't be the only method |
| Faster CDC (bigger tier, move the loads) | No app change | Still no SLA, so it can't prove you follow the rule |

#### Follow-up question and quick answer

> **Follow-up:** Isn't reading a version from the database on every request exactly what the cache was meant to avoid?
>
> **Quick answer:** The costly part was building and pricing the tariff, not one primary-key lookup. With a 5-second memory per pod, 40 pods make about 8 version reads a second (illustrative). For that, you get a time limit that you can prove to a regulator for each change. In a regulated path, a cache you cannot prove is a risk.

> 🔗 **Go deeper:** [Keeping the cache consistent with the database](#sd-caching/h-12-keeping-the-cache-consistent-with-the-database) · [Versioned set: never let an old value overwrite a newer one](#sd-caching/h-versioned-set-never-let-an-old-value-overwrite-a-newer-one) · [Q482](#sa-m10/h-q482-price-evictions-reach-only-one-instance)

### Q532. Missed pub/sub invalidation strands 150 L1 caches

> **Scenario.** A software feature flag service keeps an in-memory (L1) cache on 150 pods and clears it using Redis publish/subscribe. After a short network problem, a few pods serve a switched-off flag for hours, and one customer sees a removed feature. Why did the message never arrive? How do you make clearing reliable?

> **The idea:** Redis **pub/sub** sends a message once and doesn't keep it. A subscriber that is disconnected misses it, so you need a second way to catch up.

#### Architectural answer

**1. Root cause / core challenge**

Redis pub/sub (publish and subscribe messaging) promises much less than the design expected. The Redis docs say it delivers each message at most once. They say: "If the subscriber is unable to handle the message (for example, due to an error or a network disconnect) the message is forever lost." Nothing is saved for a subscriber that is away.

During the short network problem, a few pods lost their subscription connections. The flag change was published during that gap. When the client reconnected and subscribed again, there was nothing to send again. Those pods' L1 entries had a long TTL, or none. So nothing else corrected them for hours.

Moving the L1 to `HybridCache` would not fix this by itself. Learn notes that removing by key or tag clears the local server and the shared store, but "the in-memory cache in other servers isn't affected".

```mermaid
sequenceDiagram
    participant FS as Flag service
    participant R as Redis
    participant P1 as Pod 1
    participant P9 as Pod 9
    Note over P9,R: Network blip, subscription dropped
    FS->>R: PUBLISH flags, tenant-42 disabled
    R-->>P1: Delivered, L1 entry removed
    Note over R,P9: No subscriber, message discarded
    P9->>R: Reconnect and resubscribe
    Note over P9: L1 still says enabled, no TTL, stale for hours
```

To prove it, compare the times of the StackExchange.Redis `ConnectionFailed` and `ConnectionRestored` events on the affected pods with the time the flag change was published. Then show each pod's flag version on a debug endpoint, and count the pods for each version.

**2. Production architectural fix**

1. **Reduce the harm first.** Clear L1 on every pod now, for example with a rolling restart or an admin endpoint. Give flag entries in L1 a short TTL (illustrative: 30 s). Then the worst case is limited while you build the real fix.
2. **Clear the cache on disconnect.** The Redis client-side caching guide says to empty the local cache when the invalidation connection is lost. It also says to ping that connection regularly, and to close it and empty the cache if pings stop returning. On `ConnectionFailed`, stop trusting L1 and read from Redis. On `ConnectionRestored`, clear L1.
3. **Add version polling (regular checking) as the guarantee.** The flag store increases a version number on every change. Each pod checks that version every few seconds, and reloads when it changes. 150 pods checking every 5 s is 30 cheap reads a second. Pub/sub becomes the fast path, and the check sets the maximum delay. This is the same idea as the version check in [Q531](#sa-m11/h-q531-regulated-tariff-freshness-beyond-cdc-lag).

```csharp
// Shape only — check the current docs
mux.ConnectionFailed   += (_, _) => l1.Bypass = true;              // stop trusting L1 immediately
mux.ConnectionRestored += (_, _) => { l1.Clear(); l1.Bypass = false; };

using var timer = new PeriodicTimer(TimeSpan.FromSeconds(5));
while (await timer.WaitForNextTickAsync(ct))
{
    long v = (long)await redis.StringGetAsync("flags:version");
    if (v != l1.Version) await l1.ReloadAsync(v, ct);              // missed messages can't strand a pod
}
```

4. **If you need ordered changes that can be read again, use a durable log.** Redis Streams keep messages.
   - To send every change to every pod, each pod reads with its own last-seen ID, not through a shared consumer group. A consumer group splits the messages between consumers.
   - If the stream has been cut past a pod's ID, the pod reloads everything.
   - Or use Azure App Configuration feature flags. It refreshes only when requests arrive, with a default interval of 30 seconds. An idle pod doesn't refresh, but it also serves nobody.
5. **Make turning a feature off safe.** Turning off a customer's paid feature is a business or legal decision, not a screen setting. Check those flags against a source with a short TTL, and use "off" when in doubt.
6. **Guardrails.** Alert when pods have different flag versions for longer than two check intervals. In a test environment, cut one pod's network during a publish. Check that it catches up within the limit.

**3. Key trade-offs**

- **Version polling** adds a small, steady load and a few seconds of old data. But it can't miss a change.
- **Streams** let you read again in order. The costs are a rule for cutting old entries, a position for each pod and more code.
- **App Configuration** removes your own code but adds a dependency. Its refresh interval is the shortest delay you can get.
- **Short L1 TTLs** add Redis traffic in proportion to the number of pods. Use them for flags that matter, not for everything.

#### Follow-up question and quick answer

> **Follow-up:** Why not use Redis's built-in client-side caching with `CLIENT TRACKING` and let the server send the remove messages?
>
> **Quick answer:** It chooses the keys to remove for you, but it has the same gap. The Redis docs tell you to empty the local cache when the invalidation connection is lost, and to ping that connection. It also needs support from the client library and the service, so check both first. You still want the version check to set the maximum delay.

> 🔗 **Go deeper:** [At-most-once: ack first](#messaging-delivery/h-at-most-once-ack-first) · [Invalidation: the hard part](#sd-caching/h-5-invalidation-the-hard-part) · [Q482](#sa-m10/h-q482-price-evictions-reach-only-one-instance)

### Q533. Shared mutable L1 entry leaks member prices

> **Scenario.** A shop price API's in-memory cache gives the same object to every request. A discount handler changes the cached price list to apply a member discount. Non-members on that pod then see member prices for minutes. What is the root cause, and how do you make cached objects safe to share?

> **The idea:** An in-memory cache hands every caller the same object, not a copy. If one request changes it, everyone sees the change.

#### Architectural answer

**1. Root cause / core challenge**

An in-process cache is shared memory, not a store of copies. Learn says it simply about `IMemoryCache`: "The cache stores references to objects, not copies. If code changes an object after reading it from the cache, every caller that reads that entry sees the change."

The promotion code read the price list and wrote the discounted prices back into the same object. Every later request on that pod, member or not, read the changed list until the entry expired. Only one pod was affected, because each pod has its own L1.

There are two further risks:

- **Discounts add up.** Two member requests can apply the discount twice.
- **The object isn't thread-safe.** Writes to a `List<T>` at the same time can break reads, so you can see half-updated prices.

`HybridCache` would have hidden the bug by default. Learn explains that it keeps the `IDistributedCache` behaviour: each caller gets its own copy, built from the stored bytes. It reuses the same object only when the type is `sealed` and marked `[ImmutableObject(true)]` (it can never change).

If someone adds these marks to a type that can change, the bug comes back.

To prove it:

- Write a unit test that reads the entry twice and checks that `ReferenceEquals` is true.
- Write a test that sends a member request, then a non-member request, to the same instance. Check that the non-member price is unchanged. Today it fails.
- Search the code for writes to any object that came from the cache.

**2. Production architectural fix**

1. **Reduce the harm first.** Remove the entry, or restart the affected pods. Quickly fix the code so it calculates a discounted copy instead of changing the original.
2. **Make pricing a pure function** (it changes nothing; it only returns a result). The cached list is only read. Member pricing returns a new result for each request.

```csharp
// Before: mutates the shared cached instance
var list = await cache.GetOrCreateAsync("prices:uk", LoadAsync);
foreach (var p in list.Items) p.Price *= 0.9m;          // every caller on this pod now sees this

// After: deeply immutable entry, per-request result
public sealed record PriceList(ImmutableArray<PriceItem> Items, long Version);
public sealed record PriceItem(string Sku, decimal Price);

var list = await cache.GetOrCreateAsync("prices:uk", LoadAsync);
var quote = list.Items.Select(i => i with { Price = i.Price * member.Rate }).ToImmutableArray();
```

3. **Make the types unchangeable at every level.**
   - Use `sealed record` types with `init`-only members (set only when created).
   - Use `ImmutableArray<T>` or `FrozenDictionary<TKey,TValue>` for collections, never `List<T>` or arrays.
   - A record only protects the top level. A `List<T>` property inside a record can still be changed.
   - When this is done, mark the types `sealed` and `[ImmutableObject(true)]`, so `HybridCache` can safely reuse objects.
4. **Copy on read where you can't change the code yet.** Put a typed wrapper around the cache that copies on every read. Or use `HybridCache`'s default of building a new object for each call. It costs memory and CPU, but it is safe while you change the code.
5. **Keep different versions out of shared entries.** If member prices are worth caching, cache them under their own key, such as `prices:uk:member:v{version}`. Never make one entry that changes its content depending on who asked.
6. **Guardrails.**
   - Add an automatic design test: every type stored through the cache library must be sealed, with no public setters and no changeable collections.
   - In debug and test builds, calculate a hash of the entry when you store it and check it when you read it. If it differs, throw an error that names the caller.
   - Keep the member-then-non-member test in the build pipeline.

**3. Key trade-offs**

| Approach | Gain | Cost |
|---|---|---|
| Unchangeable types plus reuse | Fastest hits, no copying, thread-safe | Work to change the code, and `with` creates a new object on each change |
| Copy on read | Safe with no model change | More memory use and garbage collection on busy paths |
| HybridCache default (new object per call) | Safe by default | CPU on every hit, and unsafe if someone marks a changeable type as unchangeable |
| Only a team rule ("don't change it") | Free | Fails the first time someone forgets |

#### Follow-up question and quick answer

> **Follow-up:** The team suggests `MemoryCache` with a full (deep) copy on every read. Is that the right default?
>
> **Quick answer:** It is a safe temporary fix. But it hides the design fault and creates a very large amount of new objects on the busiest path. Fix the type: unchangeable records with unchangeable collections make sharing free and correct. Then keep copying only for old types that you can't change yet.

> 🔗 **Go deeper:** [.NET: HybridCache as the default](#sd-caching/h-net-hybridcache-as-the-default) · [Where to cache: the layers](#sd-caching/h-2-where-to-cache-the-layers)

### Q534. Thirty-minute timetable caching hides cancellations

> **Scenario.** A rail company's API sends Cache-Control headers that let its mobile app keep timetables for 30 minutes. During a signal failure, travellers see cancelled trains as running and crowd the wrong platforms. How do you combine device caching, "has it changed" requests and push updates so the app is fast and correct?

> **The idea:** A cache header tells the phone it may skip the server for that long. Data that can change suddenly needs a short life or a way to check.

#### Architectural answer

**1. Root cause / core challenge**

`Cache-Control: max-age=1800` is a promise you can't take back. Under RFC 9111 (the HTTP caching standard), a response is only stale (too old) "after its age is greater than the specified number of seconds". Until then, the app uses it without contacting the server at all.

So during the incident, the operator fixed the data, but phones never asked for it. No server-side purge (delete) can reach a cache on a phone. One header covered two very different things:

- the planned timetable, which changes weekly;
- live running status, which changes within seconds and affects safety.

The app also didn't show how old its data was. So travellers trusted a board that was 25 minutes old.

To prove it:

- Compare the `Date` and `Age` of the responses the app showed (from app monitoring data) with the incident timeline.
- Check the origin (server) logs. App requests fell during the incident, because phones were using their caches.
- Repeat it with the app's HTTP client: change a train's status, then read the board within 30 minutes.

**2. Production architectural fix**

1. **Reduce the harm first.** You can't take back the 30-minute responses that phones already have. So:
   - Release the header change at once, so each next fetch lasts only a short time.
   - Send a disruption alert by push notification. Azure Notification Hubs supports targeted and silent pushes. So you can make phones tagged with the affected stations refresh.
   - Put a banner on station screens and on the website.
2. **Separate data by how often it changes.**
   - **Planned timetable:** a URL with a version, such as `/timetable/2026-12-14`, with a long `max-age`. When the plan changes, the URL changes.
   - **Live status:** a separate small resource, `/live/departures/{station}`, with `max-age=0, must-revalidate`. The phone must check with the server on every use, and must not show old data without checking.
   - Add `s-maxage` (max age for shared caches) of a few seconds, so a shared cache can take some load.
3. **Make checking cheap with conditional requests.** Give each departure board an `ETag` (a version tag) based on its version. ASP.NET Core output caching returns 304 Not Modified automatically when `If-None-Match` matches a fresh entry. So most checks cost only a few hundred bytes. Be careful at the edge:
   - Learn says Azure Front Door checks with `Last-Modified` only (no `ETag`).
   - It uses `s-maxage` before `max-age`.
   - It won't cache `no-cache` responses.

   So send `Last-Modified` too, and test the whole chain.

```csharp
// Shape only — check the current docs
app.MapGet("/live/departures/{station}", async (string station, HttpContext ctx, IBoards boards) =>
{
    var b = await boards.GetAsync(station);                 // carries Version and AsOf
    ctx.Response.Headers.ETag = $"\"{b.Version}\"";
    ctx.Response.Headers.LastModified = b.AsOf.ToString("R");
    ctx.Response.Headers.CacheControl = "max-age=0, s-maxage=5, must-revalidate";
    return Results.Ok(b);
}).CacheOutput(p => p.Expire(TimeSpan.FromSeconds(5)).Tag("departures"));
```

4. **Push changes, but treat push as only a hint.**
   - While the app is open, keep a live connection such as SSE (server-sent events) or SignalR for the stations on screen.
   - When the app is closed, use silent push for journeys the user follows.
   - Push delivery isn't guaranteed. So the app still checks whenever a screen opens. That check is the guarantee.
5. **Be honest on screen.**
   - Show "updated 14:02:31" from the `AsOf` time in the data, not the time the phone received it.
   - If the data is older than a limit (illustrative: 2 minutes), show the platform numbers in grey and show a warning.
   - The data can also carry a `validUntil` time for each status.
6. **Guardrails.**
   - Add automatic tests that fix the `Cache-Control` value for each route.
   - In a test environment, every few minutes a test job cancels a test train and measures how long it takes to show on an emulator.

**3. Key trade-offs**

- **Checking on every view** costs one network round trip and some server load, although 304 replies are small. A short `s-maxage` at the edge takes much of the load.
- **`stale-while-revalidate`** (show old data while checking; RFC 5861, which is informational) is fine for the planned timetable. It is wrong for live status, because it shows the old board first.
- **Push** costs work to register devices and manage tags, and delivery is not guaranteed.
- **A long `max-age`** on versioned data that never changes is safe and cheap. It is only dangerous on URLs whose content changes.

#### Follow-up question and quick answer

> **Follow-up:** 2 million app users check on every screen open. Won't the origin fail during exactly the incident when everyone looks?
>
> **Quick answer:** Let the edge take the rush. With `s-maxage=5`, each edge site gets a board from the origin at most about once every 5 seconds, and serves everyone else from its cache. Add output caching's request locking at the origin. Then incident load grows with the number of stations, not users. Push and SSE also reduce repeated asking.

> 🔗 **Go deeper:** [Q3. What does a CDN do, and how do Cache-Control headers decide what it caches?](#sd-interview-tier1/h-q3-what-does-a-cdn-do-and-how-do-cache-control-headers-decide-what-it-caches) · [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages) · [Q498](#sa-m10/h-q498-choosing-a-one-way-push-transport-for-200-000-browsers)

## Distributed locks, sessions and geo-replicated state (Q535–Q543)

A lock or a session in Redis is real state, not a throwaway copy. These cases show what can go wrong with it, inside one region and across regions.

### Q535. Plain DEL release triples a payroll run

> **Scenario.** A payroll software company releases its Redis lock with a simple DEL. A run goes past its 60-second TTL and deletes the lock now held by a second worker. A third starts, and a test region pays salaries three times. What is wrong with the release, and what else must the job do to be safe?

> **The idea:** A lock with an expiry time can pass to another worker while you're still busy. Release only a lock you still own, and make the job safe to repeat.

#### Architectural answer

**1. Root cause / core challenge**

The release doesn't check who owns the lock. The Redis docs say clearly: "Using just DEL is not safe as a client may remove another client's lock." This is what happened:

1. Worker 1's run took more than 60 s, so the key expired.
2. Worker 2 took the lock correctly.
3. Worker 1 finished, and its `DEL` removed Worker 2's lock.
4. Worker 3 took the free lock while Worker 2 was still paying.

That gives three runs, and three payments to each employee.

Fixing the release is needed but not enough. A lock with a TTL protects only while the holder finishes within the TTL. A garbage collection pause, a slow call, or a failover with delayed copying can still give two holders.

The Redis docs themselves recommend fencing tokens (rising numbers that block old writers) for long work. The real fault is that nothing at the money end refused a second payment.

```mermaid
sequenceDiagram
    participant W1 as Worker 1
    participant R as Redis
    participant W2 as Worker 2
    participant W3 as Worker 3
    W1->>R: SET lock NX PX 60000
    Note over W1: Run overruns 60 s
    Note over R: Key expires
    W2->>R: SET lock NX PX 60000, acquired
    W1->>R: DEL lock, removes the lock W2 holds
    W3->>R: SET lock NX PX 60000, acquired
    Note over W1,W3: Three runs, three payments per employee
```

To prove it, put these on one timeline. First, the three payment batches for one period in the ledger, from three worker IDs. Second, Worker 1's run time (over 60 s). Third, the time of its `DEL`. That time falls between Worker 2 taking the lock and Worker 3 taking it.

**2. Production architectural fix**

1. **Stop the harm.** Pause the scheduler and reverse the test payments.
2. **Release only your own lock (compare-and-delete).**
   - Take the lock with a new unique token for each attempt (`SET key token NX PX 60000`). Delete it only if the value is still your token.
   - Redis 8.4 adds `DELEX key IFEQ token`. But Learn lists Redis 7.4 (default) and 8.2 (preview) for Azure Managed Redis, so use the documented Lua script.
   - StackExchange.Redis `LockRelease` also checks the value. It uses `DELEX` where supported, and a conditional transaction otherwise.

```csharp
// Shape only — check the current docs
const string Release = """
    if redis.call('get', KEYS[1]) == ARGV[1] then
        return redis.call('del', KEYS[1])
    end
    return 0
    """;
var token = Guid.NewGuid().ToString("N");
if (!await db.StringSetAsync(key, token, TimeSpan.FromSeconds(60), When.NotExists)) return;
try   { await RunPayrollAsync(runId, ct); }
finally { await db.ScriptEvaluateAsync(Release, new RedisKey[] { key }, new RedisValue[] { token }); }
```

3. **Extend the lock, and stop if extending fails.** A watchdog (helper task) extends the TTL every third of the TTL with a compare-and-extend such as `LockExtend`. If an extension fails, cancel the run's `CancellationToken`. A lost lock means stop working.
4. **Fence at the database.**
   - When the lock is taken, claim the run in Azure SQL with a conditional update. It increases an epoch (a turn number): `WHERE Status = 'Pending' OR Epoch < @epoch`.
   - Every write and every payment instruction carries that epoch, and the payments store rejects a lower one.
   - Create the fence number in the durable store, not in a Redis counter that a failover could move backwards. This is the pattern in [Q245](#sa-m05/h-q245-fencing-tokens-for-a-paused-settlement-leader).
5. **Make payment safe to repeat (idempotent).**
   - Give every instruction a key built from the same facts each time, such as tenant, pay period and employee.
   - Put a unique constraint on that key in the payments table. Also pass it as the payment provider's idempotency key, as in [Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit).
   - Then a repeated run does nothing, instead of paying a second salary.
6. **Guardrails.** Alert on failed extensions, and when the run time (p99) gets close to the TTL. Ban plain `DEL` on lock keys. A chaos test pauses a worker longer than the TTL and checks there is one payment per employee.

**3. Key trade-offs**

| Layer | What it gives | Cost |
|---|---|---|
| Token plus compare-and-delete | One worker cannot free another's lock | Very small, so always do it |
| Watchdog renewal | Long runs keep the lock | More parts, and a pause can still last longer than the TTL |
| Fencing epoch in SQL | The database rejects old lock holders | Database change, and every write path must carry it |
| Idempotency keys | Repeats can't move money | A unique index and key design. The provider must support it. |

The Redis lock only protects **efficiency**: it saves repeated work. **Correctness** lives in the database and the payment keys.

#### Follow-up question and quick answer

> **Follow-up:** Would Redlock (a lock method across five separate Redis servers) have stopped the triple payment?
>
> **Quick answer:** No. The bugs were an unsafe release and a run longer than its TTL. Redlock is still a time-limited lock, and a long pause defeats it. The Redis docs' own warning says to use fencing tokens. With a fenced claim in SQL and idempotent payment keys, even two runs at the same time pay once.

> 🔗 **Go deeper:** [Part B: distributed locks, and why they're harder than they look](#sd-coordination/h-part-b-distributed-locks-and-why-they-re-harder-than-they-look) · [An efficiency lock with Azure Managed Redis](#sd-coordination/h-an-efficiency-lock-with-azure-managed-redis) · [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works)

### Q536. Double-assigned trips after a lock failover

> **Scenario.** A taxi platform uses a single Redis key as a lock to stop two drivers getting one trip. After a failover, a few trips get two drivers, because the lock had not reached the copy. Would Redlock fix it, or do you move the guarantee to another system? Why?

> **The idea:** Redis copies data to the replica a moment later, so a failover can lose a new lock. If being wrong is costly, the main record system must enforce the rule.

#### Architectural answer

**1. Root cause / core challenge**

The lock is one key (`SET trip:{id} token NX PX ...`) on one primary shard. Azure Managed Redis copies data from shards to replicas **asynchronously** (a little later). Learn's reliability page says data not yet copied "might be lost" in a zone failure.

The delay is "typically" measured in seconds, and failover downtime is typically 10 to 15 seconds. The redis.io distributed-locks page describes exactly this race:

1. Client A takes the lock on the primary.
2. The primary dies before the key reaches the replica.
3. The replica becomes the primary.
4. Client B takes the same lock.

The deeper fault is that the trip table accepted the second assignment. A cache was the only protection for a business rule.

```mermaid
sequenceDiagram
    participant DA as Dispatcher A
    participant P as Primary shard
    participant R as Replica shard
    participant DB as Trips database
    participant DBB as Dispatcher B
    DA->>P: SET lock NX, OK
    Note over P,R: Primary fails before async replication
    R->>R: Promoted to primary, no lock key
    DBB->>R: SET lock NX, OK
    DA->>DB: Assign driver 1
    DBB->>DB: Assign driver 2, overwrites or duplicates
```

To prove it, compare the double-assigned trip IDs with the failover time in Resource Health. Both dispatchers' logs show a successful lock on the same key during the copy delay. The trips table shows two assignment writes that nothing rejected.

**Would Redlock fix it?** Not by itself.

- Redlock needs N **independent primary servers** with no replication. redis.io uses N = 5. One Azure Managed Redis instance is one cluster with replicas, so you would need to run five separate caches.
- The redis.io page's own warning says to "implement fencing tokens". It also notes that TTL expiry doesn't use a monotonic clock (a clock that only moves forward).
- Martin Kleppmann's analysis argues that a garbage collection pause or network delay can last longer than the lock while the holder still acts. antirez (the creator of Redis) replies that the timing assumptions are reasonable in practice. Either way, a lock service can't stop an old holder from writing. Only the database can.
- `WAIT 1` after taking the lock makes the gap smaller. redis.io says `WAIT` "does not make Redis a strongly consistent store", and that a copied write can still be lost.

**2. Production architectural fix**

1. **Reduce the harm first.** Find trips with two assignment events and drivers with two active trips. Give them to the operations team.
2. **Move the guarantee into the system of record.** Make assignment a conditional write, so the database decides who wins:

   ```sql
   UPDATE dbo.Trips
   SET DriverId = @driverId, Status = 'Assigned',
       Version = Version + 1, AssignedAtUtc = SYSUTCDATETIME()
   WHERE TripId = @tripId AND DriverId IS NULL AND Status = 'Requested';
   -- @@ROWCOUNT = 0: another dispatcher won. Offer this driver the next trip.
   ```

   Protect the other direction too: a filtered unique index on active assignments for each `DriverId`, so one driver can't hold two trips. On Cosmos DB, the same rule is a replace with `IfMatchEtag`, or a patch with a filter condition. A failed condition means you lost the race.
3. **Keep Redis only as an efficiency lock.** It still reduces competition. Release it with compare-and-delete, never a plain `DEL`. After a failover, the worst case is one wasted database attempt, not a double assignment.
4. **Protect the actions that follow.** Push notifications and payment holds carry the trip `Version`. The driver app and payment service reject commands with an older version, as in [Q245](#sa-m05/h-q245-fencing-tokens-for-a-paused-settlement-leader).
5. **Guardrails.**
   - A query checks the rules every minute. It alerts on any trip with two drivers, or any driver with two active trips. The target is zero.
   - A game day forces a cache failover in a test environment under dispatch load (check the current docs for how to trigger one on your tier). It checks that the rule still holds.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Single-key Redis lock | Less than 1 ms, cheap | Unsafe during failover. Fine for efficiency only. |
| Redlock on five caches | Survives the loss of one or two caches | Five instances to pay for and run, still depends on timing, still needs fencing |
| Conditional update in the database | The rule holds whatever the cache does | One database call per attempt, and competition on busy rows |
| Cosmos DB ETag or conditional patch | Same guarantee, grows by partition | 412 (condition failed) retries under competition, and RU cost |

#### Follow-up question and quick answer

> **Follow-up:** The database now decides. Why keep the Redis lock at all?
>
> **Quick answer:** For speed, not safety. Without it, every dispatcher that sees a new trip goes to the same row, and most attempts fail at the database. The lock cheaply stops most of them. If you can split dispatch so that one owner handles each zone, remove the lock and keep only the conditional write.

> 🔗 **Go deeper:** [Distributed locks, and why they're harder than they look](#sd-coordination/h-part-b-distributed-locks-and-why-they-re-harder-than-they-look) · [A strongly consistent conditional decrement in Azure SQL](#sd-consistency/h-drop-stock-a-strongly-consistent-conditional-decrement-in-azure-sql)

### Q537. Spinning lock waiters saturate one shard

> **Scenario.** A warehouse robot company's 8,000 workers check one Redis lock key every 10 ms while waiting for a slot. This makes 800,000 operations a second on one shard and pushes p99 for every other key to 50 ms. How do you redesign so waiting is cheap?

> **The idea:** Asking again and again is work, even when the answer is always "no". Make waiters wait to be told, or wait longer between tries.

#### Architectural answer

**1. Root cause / core challenge**

Waiting has become work. 8,000 workers × (1,000 ms ÷ 10 ms) = 800,000 attempts a second. Almost all of them fail, because only one worker can hold the lock at a time.

One key maps to one slot, and one slot lives on one shard. Each Azure Managed Redis shard is a single Redis server process. So all these requests queue on one process.

Every other key on that shard, and every connection sharing that node, waits behind them. That is why p99 for other keys reached 50 ms.

Spinning (trying again and again very fast) has two more costs:

- **A rush on release.** When the lock is free, thousands of workers compete, and the winner is random. Some robots never get it while others win many times.
- **Competition for the lock itself.** The lock protects the allocator (the part that hands out slots). So only one worker at a time can use it, however many wait.

To prove it, record two client counters: lock attempts and lock wins. Thousands of attempts for each win shows this problem. Compare it with the cache's CPU and operations metrics. Then, in a test, slow down the polling and show that p99 for other keys falls.

**2. Production architectural fix**

1. **Reduce the harm today with backoff and jitter.** Replace the fixed 10 ms loop with exponential backoff (each wait is longer). Add full jitter (a random wait), with a maximum of about 1 to 2 seconds (illustrative). Take an average wait of 1 second. Then 8,000 waiting workers make about 8,000 attempts a second, a hundredth of today's load. [Q240](#sa-m05/h-q240-jittered-reconnects-for-50-000-iot-gateways) explains the jitter maths.

   ```csharp
   // Shape only: jittered wait, woken early by a notification
   var delay = TimeSpan.FromMilliseconds(50);
   while (!await TryAcquireAsync(ct))
   {
       var jittered = TimeSpan.FromMilliseconds(Random.Shared.NextDouble() * delay.TotalMilliseconds);
       await Task.WhenAny(slotFreed.WaitAsync(ct), Task.Delay(jittered, ct));
       delay = TimeSpan.FromMilliseconds(Math.Min(delay.TotalMilliseconds * 2, 2000));
   }
   ```

2. **Wake workers on events, not on a timer.**
   - StackExchange.Redis on purpose does not offer blocking pops (`BLPOP`, `BRPOPLPUSH`), because one caller would block the shared multiplexer. Its docs suggest pub/sub instead.
   - Publish `slot-freed` when a slot is released. Waiting workers retry once when told.
   - Redis pub/sub delivers at most once, so keep the random timer as a backup.
   - Telling 8,000 waiting workers still causes a small rush. That is why step 3 changes the design.
3. **Replace the lock with a queue that hands out slots.**
   - Workers send a `SlotRequest` to a Service Bus queue, with the worker ID as the reply address (reply-to).
   - One allocator for each warehouse zone owns the slot data and gives slots in first-in, first-out order. It replies on a session-enabled queue with `SessionId` set to the worker ID. This is Learn's request-response pattern with sessions.
   - A worker waits on its own session. That is a long wait on Service Bus and costs Redis nothing.
   - Redis traffic now grows with slots given, not with waiting workers × time. Waiting is also fair.
4. **Split the allocator.**
   - Give each zone its own allocator. If any data stays in Redis, give each zone its own keys with different hash tags. Then a flood in one zone can't affect another.
   - Run one owner for each allocator: a Service Bus session per zone gives one owner. Another instance takes over when the session lock ends.
5. **Separate coordination from caching.** If coordination keys stay in Redis, move them to a separate instance. Then a coordination bug can't raise p99 for the product cache.
6. **Guardrails.**
   - Alert on attempts per win (illustrative limit: above 10).
   - Add a code review rule against polling at a fixed time shorter than 1 second.
   - Before each release, load-test with 8,000 simulated workers.

**3. Key trade-offs**

- **Backoff and jitter.** A one-line change. It adds delay before a worker gets the lock (a slot can stay free up to the maximum wait), and it is still unfair.
- **Pub/sub wake-up.** Fast handover. Messages can be lost, and it wakes everyone, so it works best with few waiting workers per channel.
- **Allocator with a request queue.** Fair, waiting is cheap, and the queue length shows the problem. You add a part that must have only one owner, plus about one message round trip for each slot.
- **Redis list as a semaphore** (tokens moved with `LMOVE` to limit how many work at once). Simple. But the blocking `BLMOVE` needs separate connections outside the multiplexer, and 8,000 blocked connections are a load of their own.

#### Follow-up question and quick answer

> **Follow-up:** The zone allocator crashes while it holds the list of given slots in memory. What happens to robots that already have slots?
>
> **Quick answer:** Store each given slot as a lease (with an expiry time) in a durable store, not only in memory. The store can be an Azure SQL table or the session state. The next owner loads the leases. It keeps those that have not expired and takes back expired ones. Robots renew their leases and send the lease version with every action. So a slot taken back can't be used twice.

> 🔗 **Go deeper:** [A single writer per key with Service Bus sessions](#sd-coordination/h-a-single-writer-per-key-with-service-bus-sessions) · [Hot keys](#sd-caching/h-9-failure-mode-4-hot-keys)

### Q538. Two tabs lose basket items in Redis session

> **Scenario.** A clothing shop moves ASP.NET Core session data from server memory with sticky sessions to Azure Managed Redis. Now shoppers with two tabs open lose basket items at random, with no errors logged. What does the session provider not do that the old setup hid? Where should the basket live?

> **The idea:** ASP.NET Core session isn't locked, so the last request to save wins. Data that two tabs can change needs a store that handles changes to single items.

#### Architectural answer

**1. Root cause / core challenge**

Learn says clearly: "Session state is *non-locking*". If two requests change a session at the same time, "the last request overrides the first". All session values are stored together as one record. Two tabs share one cookie, so they share one session ID.

Each request loads the whole session when it first uses it, and writes the whole session back at the end. Tab A adds a dress, tab B adds shoes. Both started from the same basket. So the one that saves last removes the other's item. Nothing compares versions, so there is no error.

```mermaid
sequenceDiagram
    participant TA as Tab A
    participant TB as Tab B
    participant S as Session in Redis
    TA->>S: Load session, basket has 2 items
    TB->>S: Load session, basket has 2 items
    TA->>S: Commit basket with dress, 3 items
    TB->>S: Commit basket with shoes, 3 items
    Note over S: Dress lost, last write wins
```

The old design did not lock either. It only made the race rare.

- In memory, loading and saving are local copies that take microseconds.
- Now every request makes network calls and converts the whole session to and from bytes. So the time between read and write is longer.
- Without sticky sessions (one user always going to one server), the two tabs' requests really run at the same time on different instances.

There is a second, silent way to lose data. If saving to Redis fails, Learn says the middleware logs the error and "the request continues normally". The shopper is told an item was added when it was not.

To prove it:

- Log a hashed session ID, request ID, instance ID and basket count before and after each request.
- Find requests in one session that overlap, where the count goes down.
- Repeat it with two add-to-basket calls at the same time that share a cookie.

**2. Production architectural fix**

1. **Reduce the harm first.**
   - Call `LoadAsync` before reading and `CommitAsync` yourself, so store failures show as errors.
   - As a temporary fix, move basket lines out of the session blob (one block of data) into a Redis hash for each basket (`HSET basket:{id} sku qty`). Then each add changes one field in one step.
2. **Make the basket its own resource.** Learn says important data belongs in the user database, with session used "only as a performance optimization".
   - Store `/baskets/{basketId}` in Azure Cosmos DB (partition key `/basketId`), or in an Azure SQL `BasketLines` table where each add inserts or updates one row.
   - An anonymous basket ID goes in its own long-lived cookie. A session times out after 20 idle minutes by default, which is shorter than many shoppers take. On sign-in, merge the basket into the customer's basket.
3. **Use optimistic concurrency, and apply the user's action again, not an old copy.** Optimistic concurrency means save only if nobody else changed it, otherwise retry. (Shape only: check the current Cosmos DB SDK docs for exact names.)

   ```csharp
   for (var attempt = 0; attempt < 3; attempt++)
   {
       var read = await baskets.ReadItemAsync<Basket>(id, new PartitionKey(id), cancellationToken: ct);
       var basket = read.Resource;
       basket.AddLine(sku, qty);                       // the intent, applied to the latest version
       try
       {
           await baskets.ReplaceItemAsync(basket, id, new PartitionKey(id),
               new ItemRequestOptions { IfMatchEtag = read.ETag }, ct);
           return;
       }
       catch (CosmosException e) when (e.StatusCode == HttpStatusCode.PreconditionFailed) { }
   }
   throw new BasketConflictException(id);
   ```

   You can also use Cosmos DB patch operations (`add`, `incr`, `remove`) with a filter condition, instead of read-change-replace.
4. **Keep session for screen data you can lose.** For example, form steps and the last filter. Never money or stock.
5. **Guardrails.**
   - Run a test that sends 20 adds at the same time with one cookie, and checks that all 20 lines exist.
   - Alert on errors when saving a session.
   - Add a review rule: no business data in `ISession`.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Turn sticky sessions back on | No code change | Doesn't fix the race. Scaling and releases get harder ([Q10](#sa-m01/h-q10-arr-affinity-pins-traffic-to-one-instance)). |
| Redis hash per basket | Each line added in one step, fast | Still only as safe as a cache: eviction or failover loses baskets |
| Cosmos DB with ETags | Safe, no lost updates, lasts longer than the session | 412 retries under competition, RU cost, one more dependency |
| Azure SQL basket lines | Writes by row, easy reports | Database load on a busy path. You need to cache reads. |

#### Follow-up question and quick answer

> **Follow-up:** Why not put a Redis lock on each session ID?
>
> **Quick answer:** Then every request from a shopper runs one at a time, even reads, and each page needs one more lock call. A lock that expires in the middle of a request brings the lost update back. Smaller pieces of data, each with its own version check, fix the cause.

> 🔗 **Go deeper:** [Optimistic concurrency with ETags: no lost updates](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates) · [Caching: the cheapest speed-up, and the easiest way to show wrong data](#services-data/h-caching-the-cheapest-speed-up-and-the-easiest-way-to-show-wrong-data)

### Q539. Bloated 1.5 MB sessions saturate cache bandwidth

> **Scenario.** A travel agency's session objects have grown to 1.5 MB as developers added search results and suggestions. Every request reads and rewrites the whole session. Cache network capacity fills at 2,000 users at once, and p95 doubles. How do you make sessions smaller and decide what belongs in them?

> **The idea:** Session data is read and written as one block. Every extra item makes every request heavier, so keep only small, necessary values there.

#### Architectural answer

**1. Root cause / core challenge**

ASP.NET Core stores all session values together in one `IDistributedCache` entry. Reading one value loads all 1.5 MB, and changing one value writes all 1.5 MB back. Every feature put its data in session. The cost grows with everything in it, on every request.

The numbers, with illustrative traffic:

- 2,000 users at the same time, each making a request every 2 seconds = 1,000 requests a second.
- Each request moves about 3 MB (read plus write).
- That is about 3 GB/s, about 24 Gbit/s through the cache network.

The network fills up long before CPU or memory does.

Big values cause two more problems:

- **The connection.** A large reply can be a problem on a shared (pipelined) connection. Learn's Azure Managed Redis guide warns that it "can consume most of the timeout" for the requests waiting behind it. Small reads on the same multiplexer time out, and p95 rises.
- **The app.** Each request converts a 1.5 MB blob back into objects. Buffers over 85,000 bytes go to the large object heap, so gen 2 (most expensive) garbage collections rise too.

To prove it:

- Record the sizes of stored sessions and count the requests that change session.
- Draw cache network bytes against the request rate.
- Find the code that writes to session on every request. The usual cause is recommendations refreshed on each page view.

**2. Production architectural fix**

1. **Stop the harm.**
   - Remove session writes from read-only requests.
   - Call `LoadAsync`, so loading stays asynchronous.
   - Remove search results and recommendations from session at once. You can calculate them again.
2. **Decide what belongs there, with four tests.** A value belongs in session only if it is:
   - small (bytes to a few KB);
   - only for this user's visit;
   - safe to lose, because Learn says the site "should continue to function without the session data";
   - not shared between users.

   That keeps the user ID, the basket ID, the current search ID and the form step. Everything else moves out.
3. **Give big data its own keys and lifetimes.**
   - Store search results under `search:{searchId}:p{n}`, one entry for each page of result IDs, with their own TTL of 10 minutes (illustrative).
   - Get hotel and flight details by ID through HybridCache, where all users share them.
   - Calculate recommendations for each user group or user, under their own key with their own TTL, and only on pages that show them.

   ```csharp
   // Shape only: session carries an identifier, results carry their own TTL
   var searchId = Guid.NewGuid().ToString("N");
   await hybridCache.SetAsync($"search:{searchId}:p1", firstPageIds,
       new HybridCacheEntryOptions { Expiration = TimeSpan.FromMinutes(10) },
       cancellationToken: ct);
   HttpContext.Session.SetString("searchId", searchId);
   ```

4. **Set a session size budget and enforce it.** Wrap `ISession`, or add middleware that measures the size before saving. Log above 4 KB and fail integration tests above 16 KB (illustrative). After the change, 1,000 requests a second × about 4 KB is about 4 MB/s, about 1,000 times less.
5. **Compression comes last.** Compress only what must still be large. It costs CPU on every request, and the whole blob is still rewritten.
6. **Guardrails.**
   - Alert on p95 and maximum session size, and on cache network bandwidth.
   - Load-test with 2,000 users at the same time, plus spare capacity.
   - Add a review rule: a new session key needs a size estimate and an owner.

**3. Key trade-offs**

- **Separate keys.** Each page adds a cache read, but only pages that need the data pay for it.
- **Calculate again or cache.** A new search costs supplier calls and money. Caching costs memory and may show old data, so keep the TTL for prices short.
- **Shared detail cache.** Many more cache hits, but you must remove entries when stock changes.
- **Enforcing the budget.** It makes work harder for developers, and that is intended.
- **Compression only.** The cheapest change, but the design fault stays.

#### Follow-up question and quick answer

> **Follow-up:** A product owner wants "back to results" to show the exact same list, even an hour later. Session expires after 20 minutes. What now?
>
> **Quick answer:** Make the search its own resource. Save the search filters (small) under a search ID in the URL. When the user returns, run the search or page it again, and show a message if prices changed. Don't make session live longer just for a navigation feature.

> 🔗 **Go deeper:** [Sizing: how big should the cache be?](#sd-caching/h-13-sizing-how-big-should-the-cache-be) · [.NET: HybridCache as the default](#sd-caching/h-net-hybridcache-as-the-default)

### Q540. Citizen emails in key names and plain sessions

> **Scenario.** A government licence website uses people's email addresses in Redis key names and stores session data as plain text. A privacy review finds addresses in exported logs and support tickets, and a deletion request cannot be completed with confidence. How do you redesign key names, encryption, TTLs and access?

> **The idea:** Key names travel into logs, errors and backups, even when values are protected. Keep personal data out of names, and limit how long values live.

#### Architectural answer

**1. Root cause / core challenge**

Key names are metadata (data about data), and metadata travels further than the data. Every tool that helps you debug Redis copies key names:

- `IncludeDetailInExceptions` in StackExchange.Redis is `true` by default, which puts key names in error messages. These reach Application Insights and get copied into tickets.
- Each Redis slow-log entry holds the command's arguments, including the key.
- Detailed OpenTelemetry Redis statements, if someone turned them on, record keys.
- RDB exports to Blob Storage contain every key and every plain-text value.

Plain-text values mean that anyone with data access can read everything. Learn says an Entra user added to Azure Managed Redis gets all commands and keys by default.

Deleting a person's data fails because nothing links a citizen to their data. Keys differ by email capital letters and format. Other keys contain the address. Nothing lists them, and copies are in logs and exports.

To prove it:

- Run a KQL search for an email pattern across the `exceptions`, `traces` and `dependencies` tables.
- List the key patterns with a `SCAN` script that prints only patterns and counts, never names.
- List every place that receives exports and diagnostic data.

**2. Production architectural fix**

1. **Stop the spread.**
   - Set `IncludeDetailInExceptions = false`, and add a step to logging that removes personal data.
   - Delete or limit access to the affected log data (check the current docs for Log Analytics purge).
   - Remove addresses from tickets.
   - Turn off access-key sign-in, so only Entra identities can connect.
2. **Use keys that reveal nothing.**
   - Sessions get `sess:{128-bit random}`. Data for one citizen uses the internal ID from the sign-in system, never the email.
   - If you must look up by email, use a **keyed** HMAC with a secret in Key Vault. A plain SHA-256 of an email can be reversed by testing a list of known addresses.

   ```csharp
   // Shape only
   static string SubjectKey(byte[] hmacKey, string email)
   {
       var normalised = email.Trim().ToLowerInvariant();
       var mac = HMACSHA256.HashData(hmacKey, Encoding.UTF8.GetBytes(normalised));
       return "subj:" + Convert.ToHexString(mac);
   }
   ```

3. **Encrypt values in the application.**
   - Protect values with ASP.NET Core Data Protection, with its key ring encrypted by a Key Vault key.
   - Or use envelope encryption (data encrypted with a data key, which is itself encrypted) with one data key per citizen.
   - Per-citizen keys allow crypto-shredding: destroy the key, and the copies in exports can no longer be read ([Q223](#sa-m05/h-q223-crypto-shredding-erasure-across-projections-and-a-lake)).
4. **Give everything a TTL.**
   - The session idle timeout is 20 minutes by default. Add a maximum total lifetime.
   - Every citizen key has a TTL that matches its purpose.
   - Alert on keys with no expiry.
   - Keep exports short-lived and encrypted.
5. **Keep a list for deletion.**
   - Keep a set `idx:{subjectId}` that lists the citizen's keys. Put a `{subjectId}` hash tag on all of them, so one multi-key `DEL` works with the OSS cluster policy.
   - The deletion job reads the set, unlinks the keys, destroys the citizen's data key and records proof.
   - For backups, the ICO (the UK data protection regulator) expects data to be put "beyond use" until it is overwritten.
   - Reply within one month. Take legal advice on UK GDPR details. [Q450](#sa-m09/h-q450-resumable-and-provable-gdpr-erasure-across-stores) shows how to make the job able to continue after a failure.
6. **Give only the access needed.**
   - Give each app a managed identity, and reach the cache only through a private endpoint.
   - Custom data access permissions can limit the support role to read only, or to key patterns such as `~sess:*`. They are in preview through API version `2026-05-01-preview`, on Redis 7.4 without modules, and not on Redis 8.2 (preview).
   - Support staff follow written steps (runbooks) and don't browse raw keys.
7. **Guardrails.**
   - A build test fails on key names that look like emails.
   - Update the DPIA (data protection impact assessment).
   - Give diagnostic exports an owner and a time limit for keeping them.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Keys that reveal nothing | Nothing personal in metadata | Support needs a tool to find a citizen's keys |
| Keyed HMAC | Always gives the same lookup, hard to reverse | Changing the secret means making all keys again |
| Encryption in the app | Protects against people with data access, and exports | CPU for each request. Redis can't work on encrypted values. |
| Per-citizen keys | Provable deletion by crypto-shredding | Managing keys for every citizen |
| Short TTLs | Less to delete, less to leak | More cache misses and repeated sign-ins |

#### Follow-up question and quick answer

> **Follow-up:** Azure already encrypts the cache at rest (on disk). Isn't that enough?
>
> **Quick answer:** No. Encryption at rest protects disks. It does not protect against anyone who can run `GET`, read an export or open a log. Encryption in the app and keys that reveal nothing protect against the problems this review really found.

> 🔗 **Go deeper:** [Deleting a customer across services (privacy requests)](#services-data/h-deleting-a-customer-across-services-privacy-requests) · [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings)

### Q541. Stake limits lost to last-writer-wins

> **Scenario.** A betting company runs Azure Managed Redis active geo-replication (both regions take writes). It stores each customer's remaining bet limit as text, subtracts in code and writes back. During a big match, both regions accept bets and customers pass their limits. Why did conflict resolution not save them, and what does?

> **The idea:** With two regions taking writes, merge rules decide what survives. "Read, change, write back" can lose an update, and a shared limit needs one owner.

#### Architectural answer

**1. Root cause / core challenge**

The conflict solving worked exactly as designed. It just solved the wrong thing. Learn says active geo-replication uses conflict-free replicated data types (CRDTs). These are data types that merge changes by fixed rules. Learn also says sync "follows eventual consistency" (all copies match later). There is no SLA on sync time. Redis documents what this means for each type:

- A **string written with SET** is solved by **last write wins**, using the clock time recorded with the operation.
- A **string used as a counter** (`INCRBY`, `DECRBY`) is merged by meaning: each region's adds and subtracts all count.

The code did GET, subtract, SET. Each region's SET was a complete, valid value. So the CRDT kept one and silently threw away the other. The losing subtraction disappeared.

```mermaid
sequenceDiagram
    participant A as Region A API
    participant RA as Redis region A
    participant RB as Redis region B
    participant B as Region B API
    A->>RA: GET limit, reads 100
    B->>RB: GET limit, reads 100
    A->>RA: SET limit 20 after an 80 bet
    B->>RB: SET limit 30 after a 70 bet
    RA-->>RB: Sync, last write wins on timestamp
    Note over RA,RB: Both converge to 30, yet 150 was staked against 100
```

The numbers are illustrative. There is also a second, local race: two pods in one region doing GET then SET also lose updates. But fixing that with a Lua script or `WATCH`/`MULTI` fixes only the race inside one region. The conflict between regions happens at sync time, after both regions have already said yes.

How to prove it:

- Compare the bet ledger (the system of record) with the limits. Add up accepted stakes for each customer and limit period, and list customers over the limit.
- For each broken limit, check if bets arrived in both regions within a few seconds. Expect almost every case to involve two regions.

**2. Production architectural fix**

1. **Stop the harm now.** At the API, send each customer's bets to one region only (chosen by a hash of the customer ID). Then only one region writes each limit. Limits stop being broken, even before the code changes.
2. **Decide what kind of limit it is.** If it is a hard rule that the business must never break, no cache with several writers can enforce it. A check on a local copy is always done before the other region's subtraction arrives.
3. **Give the hard limit to a single writer with a check in one step.** Put the limit next to the bet ledger in one strongly consistent store (every read sees the latest write). Subtract from the limit in the same transaction that inserts the bet:

```sql
-- Shape only: one transaction with the bet insert
UPDATE dbo.StakeLimit
SET    Remaining = Remaining - @stake
WHERE  CustomerId = @customerId
  AND  PeriodId   = @periodId
  AND  Remaining >= @stake;
-- @@ROWCOUNT = 0 means reject the bet and roll back
```

   Azure SQL with a failover group, or Cosmos DB with one write region, both give you one writer. Each customer's home region does the write, and the other region passes requests to it.

4. **Keep Redis for what it does well.** Cache the remaining limit that you *show*, with a short TTL. Or, for soft limits where going a little over is acceptable, change to `DECRBY`. Then counters merge correctly. You can go over only by the bets accepted during the copy delay.
5. **Use escrow if both regions must say yes locally** (each region holds its own share). Split each customer's limit into a share for each region (illustrative: 50/50). Each region subtracts only from its own share, in one step. A service in the home region moves unused amounts between shares. The limit is never exceeded. The cost is that a bet is sometimes refused while the other region still has room.
6. **Guardrail.** Compare the ledger with the limits every few minutes and alert on any broken limit. Test the routing in a game day that sends one customer's bets to both regions.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Single-writer store with conditional update | Never goes over the limit | Slower for customers far from their home region |
| `DECRBY` counters in active geo-replication | Local speed, correct totals after sync | Can go over for a short time, without limit if sync stops |
| Share per region (escrow) | Local speed and never over | Code to move shares, and some wrong refusals |
| Region pinning only | Quick fix | If that region fails, its customers can't bet until you move them |

#### Follow-up question and quick answer

> **Follow-up:** Why not keep SET but make the clocks very accurate, so the right write wins?
>
> **Quick answer:** Because there is no right write. Both SETs were calculated from the same old value. So whichever wins, the other bet's subtraction is lost. Better clocks change which update you lose, not whether you lose one.

> 🔗 **Go deeper:** [Conflicts: when two regions disagree](#sd-multi-region/h-conflicts-when-two-regions-disagree) · [Azure Managed Redis: fast, and only as consistent as you design it](#sd-consistency/h-azure-managed-redis-fast-and-only-as-consistent-as-you-design-it) · [A G-Counter in C#](#sd-multi-region/h-a-g-counter-in-c)

### Q542. Replicated malformed sessions break every region

> **Scenario.** A software sign-in service copies sessions across three regions with active geo-replication. A bad release writes broken session data in one region. Within seconds every region returns errors, so failover makes it worse. What did the team wrongly expect from replication, and how do you limit the damage?

> **The idea:** Replication copies bad writes as quickly as good ones. It protects you from losing a region, not from a faulty release.

#### Architectural answer

**1. Root cause / core challenge**

The team thought replication was protection. In fact it spreads data. Active geo-replication copies every write to every linked instance, bad ones too.

Learn describes it as an active-active group where writes to one instance "are automatically reflected in the other instances". It protects against losing a *region*. It does nothing against a *bad writer*.

It spreads that writer's mistakes as fast as it copies.

Three beliefs were wrong at the same time:

- **"A failover gives us a clean copy."** There was no clean copy. The other two regions had the same badly formed data, and their healthy code crashed on it too.
- **"We can restore."** Active geo-replication doesn't support data persistence. Learn's persistence page also warns that persistence "is not a data backup": bad data is saved too. The only copy from a point in time is an export you scheduled yourself.
- **"Readers will cope."** The readers accepted only the exact format and threw errors. So bad data became a 500 error on every request with a session cookie.

The release was in one region, but the data was global. That turned a small test release into a global incident.

How to prove it:

- Draw the error rate by region next to the release timeline. All three regions should rise within seconds of the bad release reaching its first region.
- Group the data-reading errors in Application Insights by the build that *wrote* the session. That is why you put the writer's build number in the data.

**2. Production architectural fix**

1. **Stop the harm.**
   - Roll back the writer.
   - Then handle a session that readers can't read as "signed out". Throw it away and sign the user in again silently with the identity provider (the sign-in service).
   - Don't use **Flush Cache(s)**. Learn warns it removes data from *all* linked caches, which signs out every user in every region.
2. **Make readers accept bad data safely.** A session is a temporary copy of a signed-in state that you can throw away. Put a version in the data and check it when reading:

```csharp
// Shape only — check the current docs
SessionData? TryRead(byte[]? bytes)
{
    if (bytes is null) return null;
    try
    {
        var s = JsonSerializer.Deserialize<SessionData>(bytes);
        return s is { SchemaVersion: >= 1 and <= SessionData.MaxReadable }
            && s.IsValid() ? s : null;
    }
    catch (JsonException)
    {
        unreadableSessions.Add(1);   // metric, alert on rate
        return null;                 // treat as signed out, never 500
    }
}
```

3. **Give each data format its own key names.** Write `sess:v8:{id}` instead of writing over `sess:{id}`. Then a bad v8 writer cannot damage v7 sessions. Rollback is a feature flag that makes readers use the undamaged v7 keys again. Use expand then contract: first release readers that understand v8 to every region, then turn on v8 writes.
4. **Release region by region, and check the data before you continue.** Release to one region first (canary), with v8 writes behind a feature flag. Continue only if the count of unreadable sessions stays flat in the *other* regions. That is where copied bad data appears.
5. **Ask if sessions need global replication at all.** Keep users on one region with Front Door session affinity (the same user goes to the same place). Use a session store in each region. On failover, users sign in again silently with the identity provider's own single sign-on session. That is a few redirects, not a global outage.
6. **Know what you can't easily undo.** You can force-unlink a cache during a region outage. Adding it back means deleting it and creating it again, so it is not a quick firewall against bad data. Take scheduled exports if you need a restore point.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Global replicated sessions | Failover without the user noticing | One bad writer breaks every region |
| Sessions per region plus silent sign-in | Damage limited to one region | A redirect on failover, and more load on the identity provider |
| Key names with versions | Cheap rollback, nothing is overwritten | Memory for two versions for a while |
| Readers that accept bad data | Errors become sign-outs | Can hide a bug, unless the metric raises an alert |

#### Follow-up question and quick answer

> **Follow-up:** If you keep geo-replication, how do you test this before production?
>
> **Quick answer:** Run a chaos test that writes badly formed data on purpose in one region of a staging group. Check that the other regions show more signed-out sessions and no 5xx (server) errors. If the test can't pass, replication makes the damage wider.

> 🔗 **Go deeper:** [Failover and failback: runbooks, split brain, and who presses the button](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button) · [C#: sessions in Redis](#sd-scaling/h-c-sessions-in-redis)

### Q543. What a DR cache must replicate

> **Scenario.** A UK retail bank's two-region recovery plan includes a geo-replicated cache. Finance questions the cost, because the cache could be rebuilt from Azure SQL in about 20 minutes. Which cached data is worth copying, which can be rebuilt after failover, and how does the recovery time target (RTO) decide it?

> **The idea:** Sort cached data by whether you can rebuild it. Copies of the database can be reloaded; data that lives only in the cache may need replication.

#### Architectural answer

**1. Root cause / core challenge**

The finance team asks a good question about the wrong thing. "The cache" is not one thing. It mixes data that is a *copy* of Azure SQL with data that exists *only* in Redis. The 20-minute rebuild covers only the copies.

Three facts shape the answer:

- **Active geo-replication needs a full second instance.** Learn requires every cache in a group to have the same SKU, capacity, eviction policy and clustering policy. So the cost is a second cache of the same size, always running. Learn also says the service currently pays the cross-region bandwidth charges, and that this "can change".
- **The other options don't cover losing a region.** Persistence writes RDB or AOF files to a managed disk attached to the same cache. It is there to restore that cache after a server failure. You can't use persistence with active geo-replication. Export is the only copy you can move, and it is only as new as your last export.
- **The 20 minutes was measured on a good day.** After a regional failover, the Azure SQL secondary has just taken over. Every app instance starts with an empty cache at once. A rebuild takes 20 minutes on a quiet day. It can take far longer while the database also serves full production traffic.

So decide for each type of data, compared with the RTO (the time you are allowed to be down). Measure the rebuild time under failover conditions.

How to prove it:

- List key prefixes from a sample `SCAN`, and measure the size of each with `MEMORY USAGE`.
- For each prefix, answer one question: can we calculate it again from Azure SQL, and if so, how long does it take under load?
- Time the rebuild in a DR (disaster recovery) practice, against the new primary database.

**2. Production architectural fix**

1. **Put every prefix in a group.**

| Type of data | Source of truth | Decision |
|---|---|---|
| Product and rate tables, branch data, reference lists | Azure SQL | Rebuild, if it fits the RTO |
| Account summary views | Azure SQL | Rebuild on the first read |
| Web sessions and extra sign-in check state | Redis only | Copy to the other region, or accept that users sign in again |
| Fraud speed counters (how often something happens), rate limits | Redis only | Copy. Resetting them opens a chance for fraud. |
| Payment idempotency keys | Redis only | Move to Azure SQL. Losing them risks paying twice. |

2. **Apply the RTO rule.** Rebuild must create the cache, warm it to a safe hit ratio and check it. It is acceptable only if all of that fits inside the RTO, with spare time, *after* the database failover itself. For example, the RTO is 60 minutes (illustrative) and SQL failover plus app switch take 25. Then a 20-minute rebuild leaves 15 spare minutes. If the measured rebuild takes 40 minutes under load, it doesn't fit.
3. **Split the cache.** Put the small data you can't recreate (sessions, speed counters) in a geo-replicated pair sized only for that data. Put the large copied data in a cache in each region without replication. The costly replicated size shrinks to only the data that needs it.
4. **Make rebuilds safe.** Use `HybridCache` in the apps. Learn says it lets only one caller per key at a time run the factory. This stops a stampede inside each instance on empty keys. Add a warm-up job with a speed limit for the top keys, ordered by traffic. Then Azure SQL is not asked for the whole catalogue at once.
5. **Decide if the standby cache should exist at all.** If region 2 keeps a running cache anyway, replication adds little extra cost in size. Creating it during failover with Bicep is the cheapest choice, but the creation time counts against the RTO. Measure it in the practice; don't guess.
6. **Guardrail.** A DR practice every three months records the rebuild time and how fast the hit ratio recovers. Decide again whenever a new key prefix appears.

**3. Key trade-offs**

- **Copy everything:** simplest failover, but the largest replicated size. It also copies bad writes ([Q542](#sa-m11/h-q542-replicated-malformed-sessions-break-every-region)).
- **Rebuild everything:** cheapest, but sessions are lost, fraud counters reset and Azure SQL is flooded when it is weakest.
- **Split by type of data:** the best fit. The cost is two caches to run and a list to keep up to date.
- **Choose differently** when the RTO is only minutes. Then rebuilding can't fit, so copy what the user needs on the first page.

#### Follow-up question and quick answer

> **Follow-up:** The finance team asks for one number: what does replication buy us?
>
> **Quick answer:** Turn it into minutes of outage and their business cost. Replication buys the difference between zero and the measured rebuild time under load. It also means no forced sign-in and no reset fraud counters. If that difference fits inside the RTO, the copied data doesn't need replication.

> 🔗 **Go deeper:** [RPO and RTO: the two numbers that design everything](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything) · [6. Failure mode 1: the cache stampede (thundering herd)](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd)

## Edge caching with Front Door and CDN (Q544–Q550)

An **edge cache** stores replies close to users, around the world. These cases show how to cache safely and how long to keep things.

### Q544. Web cache deception through an extension rule

> **Scenario.** A clothing marketplace adds a Front Door rule that caches any reply whose path ends in .css or .js. A researcher shows that a link to /account/orders/x.css returns the victim's order page, which the edge then serves to anyone. What is this attack? How do you fix both the rule and the origin?

> **The idea:** The edge and your server can read the same URL differently. If the edge thinks a private page is a public file, it will share it.

#### Architectural answer

**1. Root cause / core challenge**

This is **web cache deception** (tricking a cache into storing a private page). It needs the edge and the origin to read one URL in different ways:

- **The edge decides from the request.** The rule saw `.css` and treated the reply as a public static file.
- **The origin decides from its routes.** It matched `/account/orders/x.css` to the orders page. A route such as `account/orders/{id}` happily takes `id = "x.css"`, or a loose fallback ignores the unknown ending. It then built the page with the signed-in victim's orders.

The attacker sends the link to a signed-in victim. The victim's request puts their page into the edge cache. Then the attacker asks for the same URL and gets the cached page.

```mermaid
sequenceDiagram
    participant V as Signed-in victim
    participant FD as Front Door edge
    participant O as Origin
    participant X as Attacker
    V->>FD: GET /account/orders/x.css with session cookie
    FD->>O: Cache miss, forward
    O-->>FD: 200 order page, no Cache-Control
    FD-->>V: Page, now cached under the .css URL
    X->>FD: GET /account/orders/x.css, no cookie
    FD-->>X: Cache hit, victim's order page
```

Front Door's documented protections did not apply:

- Replies with `Cache-Control: private`, `no-cache` or `no-store` are never cached, "even if you override the caching behavior by using the Rules Engine". The origin sent none of these.
- Requests with an `Authorization` header aren't cached unless the reply allows it. The marketplace signs users in with a cookie.
- If the origin sends no `Cache-Control`, Front Door caches for one to three days.

The access log holds `RequestUri`, `RouteName` and the cache status (`HIT` or `REMOTE_HIT` for cache hits). Each edge location has its own cache, so check every PoP (point of presence: an edge location):

```kusto
// Shape only: column names depend on your diagnostic table
AzureDiagnostics
| where Category == "FrontDoorAccessLog"
| where requestUri_s matches regex @"/account/.*\.(css|js)"
| summarize hits = countif(cacheStatus_s in ("HIT","REMOTE_HIT")),
            pops = dcount(pop_s) by requestUri_s
```

**2. Production architectural fix**

1. **Stop the harm.** Turn off the rule, then purge (delete from the cache) `/account/*` and any other personal paths. Learn says purges can take up to 10 minutes to reach every PoP, and that they ignore the query string. Treat every cache hit on a personal path as a personal data incident. The query above shows how large the breach is.
2. **Fix the rule: cache by location, not by file ending.** Serve static files from one path (`/static/`) or a separate Blob Storage origin. Put a hash of the content in each file name. Give them their own route with caching on. Turn caching off on the default route. Learn recommends exactly this split between static and dynamic routes. Use **Honor origin**, not **Override always**.
3. **Fix the origin: personal replies must say so.** Every signed-in reply sends `Cache-Control: no-store`, and Front Door obeys it even under a careless future rule. Make this the default, so an endpoint must choose to be cached, not choose not to be:

```csharp
// After UseAuthentication
app.Use(async (ctx, next) =>
{
    ctx.Response.OnStarting(() =>
    {
        if (ctx.User.Identity?.IsAuthenticated == true)
            ctx.Response.Headers.CacheControl = "no-store, private";
        return Task.CompletedTask;
    });
    await next();
});

// Strict routes: x.css can't bind as an order ID, so it returns 404
app.MapGet("/account/orders/{orderId:guid}", GetOrder).RequireAuthorization();
```

4. **Remove loose matching.** Avoid catch-all or SPA (single-page app) fallbacks under signed-in paths, and return 404 for unknown endings. Static files come only from the static-file middleware, never from a controller.
5. **Guardrails.**
   - A build pipeline rule rejects Front Door changes that turn on caching outside the static route.
   - An automatic test asks for signed-in pages with `.css` and `.js` added at the end. It expects a 404, or `Cache-Control: no-store` and an `X-Cache` value that is not a hit.
   - An alert fires on any cache hit under `/account/`.

**3. Key trade-offs**

| Control | Gain | Cost |
|---|---|---|
| Static route or origin only | The cache can't see personal paths | Asset URLs and build output must move |
| Origin `no-store` by default | Still safe if a future rule is wrong | Endpoints that are safe to cache must ask for it |
| Strict route rules | The trick URL just gets a 404 | You must review routes across the app |
| Rules by file ending | Easy to set up | They trust the attacker's URL, so remove them |

#### Follow-up question and quick answer

> **Follow-up:** Isn't setting the `Vary: Cookie` header enough?
>
> **Quick answer:** No. Learn lists `Vary` among the request headers Front Door doesn't forward when caching is on. Its documented cache key settings cover only the path and query string. Mark personal data `no-store` at the origin, and keep it off cached routes.

> 🔗 **Go deeper:** [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages) · [Code: telling caches what to do](#sd-networking/h-code-telling-caches-what-to-do) · [Q193. Cached quotes leak between brokers](#sa-m04/h-q193-cached-quotes-leak-between-brokers)

### Q545. Unkeyed header poisons the cached homepage

> **Scenario.** A news site's origin builds page links from a request header that Front Door does not include in its cache key. An attacker sends one special request. The cached homepage then points 2 million readers to a harmful script website for an hour. How do you find such unkeyed inputs and close them?

> **The idea:** A **cache key** decides which requests share a saved reply. Anything that changes the reply must be in the key, or the server must ignore it.

#### Architectural answer

**1. Root cause / core challenge**

This is **web cache poisoning through an unkeyed input** (an input that changes the reply but is not part of the cache key). The rule it breaks is simple. Anything that changes a cacheable reply must be part of its cache key, or the origin must ignore it.

Front Door builds its cache key from the path and query string. Learn documents options for the query string (ignore, use, include or exclude chosen parameters), but no option to use request headers in the key.

So the cache cannot see a header that changes the reply. One request with the header creates a page whose script links point somewhere else. That page is stored under the normal homepage key until its TTL (here, an hour) ends.

The header was probably not `X-Forwarded-Host`. Learn says Front Door replaces any earlier value of that header. Look instead for non-standard host or URL headers that the CMS (content management system) or a framework part obeys, or a `ForwardedHostHeaderName` changed to a custom header.

One request rarely reaches every reader. Each edge location keeps its own cache. So read the access log to see which PoPs served the poisoned page (cache status `HIT` or `REMOTE_HIT`). Don't guess, and purge everywhere anyway.

How to prove it:

- In the Front Door access log, find the first `MISS` for the poisoned page. Match it, by tracking reference (`X-Azure-Ref`), to the origin's request log. The origin log must record request header names.
- Send that request again to staging with a query string that avoids the cache, and compare the output.

**2. Production architectural fix**

1. **Stop the harm.**
   - Purge the homepage and section front pages. A purge can take up to 10 minutes to reach everywhere.
   - Add a Front Door WAF custom rule that blocks requests carrying the bad header. `RequestHeader` is a supported match variable.
   - Lower the HTML TTL until the origin fix is released.
2. **Fix the origin.** Never build links from request headers. Build full URLs from configured values, and use relative URLs for your own files:

```csharp
// Shape only — check the current docs
var site = new Uri(builder.Configuration["Site:PublicBaseUrl"]!);
builder.Services.AddSingleton(new SiteUrls(site));   // views use this, not Request
// appsettings.json: "AllowedHosts": "www.news.example"  (host filtering)
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    o.AllowedHosts = ["www.news.example"];  // restricts X-Forwarded-Host
});
```

   Learn warns that not limiting allowed hosts "might allow a cyberattacker to spoof links generated by the service".

3. **Remove headers at the edge.** Use a rule set **Modify request header** action with **Delete** for every non-standard forwarding header the origin might read. Rules can't change reserved headers such as `Forwarded`, `Host` and the `X-Forwarded-*` group. If the origin reads `Forwarded`, fix that in the origin.
4. **Don't try to put the header in the key.** Front Door can't do it, and the attacker chooses the value anyway. If content really differs (by edition or language), put the difference in the path or in an included query parameter ([Q153](#sa-m04/h-q153-utm-tags-and-a-consent-cookie-collapse-the-hit-ratio)).
5. **Limit the damage of future poisoning in the browser.**
   - Send a `Content-Security-Policy` whose `script-src` lists only your domains.
   - Add Subresource Integrity (a hash check) to third-party scripts.
   - Then a poisoned link fails to load instead of running.
6. **Find other inputs that are not in the key.**
   - Search the origin code for every read of `Request.Headers`, `Request.Host` and `Request.Scheme` on cached routes.
   - Run an approved header discovery scan (in the style of the Param Miner tool) against staging, with its own Front Door profile, never against the live cache.
   - Allow only your Front Door profile to reach the origin ([Q155](#sa-m04/h-q155-locking-an-app-service-origin-to-one-front-door-profile)).
7. **Detect in minutes, not an hour.** A test client gets the homepage from several regions and checks every script and link host against an allowed list.

**3. Key trade-offs**

| Control | Gain | Cost |
|---|---|---|
| Base URL from configuration | Removes the root cause | Settings to manage in each environment |
| Removing headers at the edge | Fast, in one place | Only for headers that are not reserved, and a list to keep up to date |
| CSP with SRI (browser script rules and hash checks) | Limits damage from any future injection | Rules to maintain, and pages break when scripts change |
| Shorter HTML TTL | Poisoned page lives a shorter time | More origin load during big news |

#### Follow-up question and quick answer

> **Follow-up:** The scan finds a header that is meant to switch the page to a mobile layout. What now?
>
> **Quick answer:** Move the difference into the URL (a path or an included query parameter), so it becomes part of the key. Or build one page that fits all screen sizes and remove the header. A reply that changes with an input outside the key is a poisoning bug waiting for an attacker.

> 🔗 **Go deeper:** [CDN and edge](#sd-networking/h-cdn-and-edge) · [OWASP Top 10 for web and APIs](#sec-owasp-web-api)

### Q546. Empty category lists cached for a day

> **Scenario.** An online furniture shop adds a Front Door rule that sets cache time to 24 hours on its category API. During a 3-minute database problem, the origin returned HTTP 200 with empty product lists. The edge then showed empty categories for a day. How do you stop these soft failures being cached?

> **The idea:** A failure that returns "success" looks like a real answer to a cache. Return a proper error, and let only good replies be stored.

#### Architectural answer

**1. Root cause / core challenge**

Two decisions came together.

- The API turned a failure into a success. When the database call failed, a `catch` block returned an empty list with HTTP 200.
- The rule set took control of the TTL away from the origin. Learn describes **Override always** as caching "for the cache duration ignoring the values from origin response directives", whenever the reply can be cached.

A `GET` that returns 200 can be cached. So every PoP that missed during the short database error stored an empty list for 24 hours.

Learn also says each edge site manages its own cache. So the damage was patchy. Only PoPs that refreshed during those 3 minutes became empty, so the fault looked random and regional. No alert fired, because the origin's error rate never changed.

How to prove it:

- In the access log, filter the category route for `MISS` during the error period. `ResponseBytes` falls to a few hundred bytes, and every reply has status 200.
- `MatchedRulesSetName` on those rows names the override rule.
- In Application Insights, failed database calls happen at the same time as 200 replies from the category endpoint.

**2. Production architectural fix**

1. **Reduce the harm first.** Fix the origin, then purge `/api/categories/*` on every domain on the route. A purge can take up to 10 minutes to reach all PoPs, so tell the support team.
2. **Make failure look like failure.** When a dependency fails, return **503 with `Retry-After` and `Cache-Control: no-store`**, never an empty 200. Learn says Front Door obeys `private`, `no-cache` and `no-store` "even if you override the caching behavior by using the Rules Engine". So `no-store` is the one header that beats the bad rule. Learn also notes that Front Door "might be able to serve data from the cache" when the origin returns errors. So an honest 503 can leave the last good list in place.

```csharp
// Shape only — check the current docs
app.MapGet("/api/categories/{id}", async (int id, ICatalog catalog, HttpContext ctx) =>
{
    try
    {
        var items = await catalog.GetCategoryAsync(id, ctx.RequestAborted);
        ctx.Response.Headers.CacheControl = items.Count == 0
            ? "public, s-maxage=30, max-age=0"      // empty may be real, but keep it short
            : "public, s-maxage=600, max-age=60";   // illustrative TTLs
        return Results.Ok(items);
    }
    catch (Exception ex) when (ex is DbException or TimeoutException)
    {
        ctx.Response.Headers.CacheControl = "no-store";
        ctx.Response.Headers.RetryAfter = "5";
        return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
    }
});
```

3. **Give control of the TTL back to the origin.** Change the rule to **Honor origin**, or to **Override if origin missing** as a backup only. Front Door reads `s-maxage` before `max-age`, so the API can set edge and browser lifetimes separately. Data APIs get minutes, not days.
4. **Do not cache a suspicious empty result.** If the category index says a category has 140 products and the query returns none, that is a failure, not data. Return 503 and log it.
5. **Check error caching yourself.** Learn's caching page doesn't say which status codes Front Door caches. Don't depend on a default. Send `no-store` on every 4xx and 5xx that you don't want cached, and prove it in a test environment.
6. **Guardrails:**
   - An automatic build test forces each dependency to fail and checks for a 5xx with `no-store`.
   - A policy check in code rejects **Override always** on any `/api/*` route.
   - A test client checks from several regions that known categories are not empty.
   - An alert on the median `ResponseBytes` for each route from the access log.
   - Don't let Front Door's health probe check the database. Otherwise one database problem can mark every origin unhealthy at once.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Obey origin TTLs | Each reply states its own lifetime | Every endpoint must set headers correctly. Without headers, caching lasts 1–3 days unless there is a backup rule. |
| 503 plus `no-store` on failure | Nothing broken is cached | During an outage, PoPs without a good copy show errors |
| Short TTL on empty results | A truly empty category is still cached for a short time | More origin traffic for categories with few products |
| Serving the last good copy from an app cache | Users see slightly old lists, not nothing | Needs `HybridCache` or Redis, and a "data is old" flag |

#### Follow-up question and quick answer

> **Follow-up:** The marketing team wants the 24-hour edge TTL back, for speed. What do you give them?
>
> **Quick answer:** Long edge TTLs only on versioned or rarely changing replies, set by the origin with `s-maxage`, plus `no-store` on every failure path. Then a bad reply can't live longer than the fault. A good reply can still be cached as long as the business accepts.

> 🔗 **Go deeper:** [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages) · [TTLs: how long is "fresh enough"?](#sd-caching/h-4-ttls-how-long-is-fresh-enough) · [Q171. Database-coupled probe drops new connections](#sa-m04/h-q171-database-coupled-probe-drops-new-connections)

### Q547. Chunk-load errors after every SPA release

> **Scenario.** A software dashboard serves its single-page app through Front Door. After each release, about 10% of users see a blank screen with file load errors for hours, and purging only sometimes fixes it. What caching rules between index.html and hashed files were broken? How do you release without needing purges?

> **The idea:** The file that points to other files must be checked every time. Files with a hash in their names never change, so keep them available for a long time.

#### Architectural answer

**1. Root cause / core challenge**

The rule is simple. `index.html` is the **pointer that changes**: the browser must always check it again. Files with a hash in the name, such as `app.3f9a1c.js`, are **content that never changes**.

They can be cached for a year. They must stay available as long as any cached pointer refers to them. The release broke both parts.

- **The pointer was cached.** The origin sent no `Cache-Control` on `index.html`. Learn says Front Door then picks a random time between one and three days. Each PoP has its own copy and its own expiry. So some PoPs serve the old `index.html` long after the release. Browsers also guess their own caching time.
- **The old content was deleted.** The pipeline replaced the whole build folder, so the old chunks (pieces of JavaScript) no longer exist.
- **The SPA fallback made it worse.** The host sends unknown paths to `index.html` so that routing inside the app works. A request for a missing `app.3f9a1c.js` returns HTML with status 200. The browser can't read it as JavaScript, which is the chunk-load error. Front Door can cache that HTML under the chunk's URL, for one to three days.

```mermaid
sequenceDiagram
    participant B as Browser
    participant E as Front Door PoP
    participant O as Origin
    B->>E: GET index.html
    E-->>B: old index.html from cache, refers to app.3f9a1c.js
    B->>E: GET app.3f9a1c.js
    E->>O: cache miss
    O-->>E: 200 index.html via SPA fallback, old chunk deleted
    E-->>B: HTML served as script, chunk-load error
    Note over E: HTML now cached under the chunk URL
```

Purging helps "only sometimes" for several reasons:

- A purge takes up to 10 minutes to reach every PoP.
- It can't reach browser caches or service workers (scripts that cache files in the browser).
- If it runs while a rolling release still has old servers, the next miss can fill a PoP with the old pointer or another fallback page.

To prove it: in the access log, find `.js` paths whose reply is HTML, or whose `ResponseBytes` matches `index.html`. Then compare `index.html` from several regions.

**2. Production architectural fix**

1. **Reduce the harm first.** Upload the previous release's files again. Purge `/index.html`, `/` and the poisoned chunk paths.
2. **Set the headers yourself:**

| Resource | `Cache-Control` | Why |
|---|---|---|
| `index.html` and other entry pages | `no-cache` | Front Door doesn't cache it, and browsers check it on every load |
| `/assets/*` with a content hash | `public, max-age=31536000, immutable` | The URL changes when the content changes |
| `version.json` | `no-store` | Lets the client find a new release |

3. **Make releases only add files.** Upload new hashed files first, and never delete during a release. Change `index.html` last, so it never points to files that don't exist yet. Keep old files for longer than the longest user session. Then delete them with a separate job (illustrative: the last 5 releases or 30 days).
4. **Limit the fallback.** Send `index.html` only for page navigation requests: paths with no file extension that accept `text/html`. A missing `/assets/*` path returns a real 404 with `no-store`.
5. **Make the client recover.** On a chunk-load error, reload once, with a session flag to stop loops. Check `version.json` regularly, so tabs that are open for a long time offer a refresh. If there is a service worker, its update process must follow the same rules.
6. **Switch the origin in one step.** Swap App Service deployment slots or switch storage path prefixes, so a PoP can't see half a release.
7. **Guardrail.** After every release, a quick test gets `index.html` through Front Door from several regions. It reads every file URL and checks that each returns 200 with a JavaScript or CSS content type.

**3. Key trade-offs**

- **`no-cache` on `index.html`:** every page load reaches the origin. But the file is small and the cost is predictable. An `s-maxage` of a minute (illustrative) is a fair compromise if origin load matters.
- **Keeping old files:** some extra storage, and in return no broken sessions. This is cheap.
- **Limiting the fallback:** one routing rule to maintain, and links to inner pages need tests.
- **Purge as a release step:** it takes time and can't reach browsers. Use it for incidents only.

#### Follow-up question and quick answer

> **Follow-up:** A new release changes how the API works, so old tabs running old JavaScript now fail. Does caching fix that?
>
> **Quick answer:** No. That is an API versioning problem. Keep the API working for old clients for at least as long as you keep old files. Or have the API return a "client too old" message that makes the app ask the user to refresh.

> 🔗 **Go deeper:** [Code: telling caches what to do](#sd-networking/h-code-telling-caches-what-to-do) · [Deploy is not release](#services-deployments/h-deploy-is-not-release) · [Q152. Stale European prices after a successful purge](#sa-m04/h-q152-stale-european-prices-after-a-successful-purge)

### Q548. Firmware rollout to 2 million cars from a cold edge

> **Scenario.** A connected car maker sends a 4 GB software update to 2 million vehicles in one time window. Every edge location is empty, and hundreds pull the file from Blob Storage at once in parts, so data transfer costs jump. How do you protect the origin, stagger the rollout and version the URLs?

> **The idea:** An empty edge asks your storage for every piece in many places at once. Separate the bytes you can't avoid from the extra origin traffic you can.

#### Architectural answer

**1. Root cause / core challenge**

First, find the size of the job. 4 GB × 2,000,000 = **8 PB** delivered to cars. No cache design removes that, so most of the delivery bill is real. The avoidable extra is between the edge and the origin.

Front Door object chunking gets large files in **8 MB chunks**, so one image is about 500 chunk requests. Suppose 300 PoPs each fill once (illustrative). That is about 1.2 TB from the origin, which is very small next to 8 PB.

When origin traffic is much larger than that, look for these causes:

- **A split cache key.** Each car has its own SAS token (temporary access signature) or query parameter, and the route has **Use Query String**. Then each car is a different cache key, and every car gets 4 GB from Blob Storage.
- **Everyone starts together with an empty cache.** Each PoP gets many misses on the same chunks at the same time. Learn doesn't say whether these misses at one PoP are joined into one origin request, so assume they are not.
- **Files written over.** Learn warns that different `Last-Modified` values on content over 8 MB cause check failures, partial downloads and 5xx errors. Uploading the same file name again during the campaign does exactly that, and cars retry.
- **Going around the edge.** Learn says Front Door pricing removes the separate charge for data from Azure regions to Front Door. So if the **storage account** shows internet traffic out, cars are reaching Blob Storage directly, for example through a backup URL in the manifest (the list of files).

Learn's current targets allow up to 5,500 read requests per second for one blob on the hot tier. Hundreds of PoPs filling ahead, plus retries, can pass that and cause 503 errors.

How to prove it:

- Access log: count the different `RequestUri` values for each firmware path. More than one means a split key.
- Look at the share of `MISS` and `PARTIAL_HIT` by `Pop`.
- Storage metrics: data out and transactions, split by response type.

**2. Production architectural fix**

1. **Reduce the harm first.** Stop adding new cars at the campaign service. Set the route's cache key to **Ignore Query String**, or **Include Specified** with only the version parameter.
2. **Use URLs with versions that never change**, for example `/fw/{model}/{version}/{sha256}.bin`, served with `Cache-Control: public, max-age=31536000, immutable`. Never write over a file: a fix gets a new version. Then `Last-Modified` stays the same, and checking again never matters.
3. **Separate permission from the file.** The campaign API checks the car's identity and returns the URL and the signed manifest. The image itself is code-signed, and encrypted if it is secret. So the edge can keep one copy for everyone. Learn warns that SAS tokens in the cache key force a request to the origin for each token.
4. **Protect the origin:**
   - Use Front Door Premium with **Private Link** to the storage account, and block public network access. Premium request charges are higher, so check the pricing page.
   - Add a second storage account in another region as a lower-priority origin in the origin group, filled by object replication (automatic copying).
   - Learn's log guide shows a parent cache layer (`REMOTE_HIT`, origin shield). You have no setting to control it, so don't depend on it.
5. **Roll out in stages.**
   - Add groups of 1%, then 5%, 25% and 100% of cars (illustrative). Continue only if installs succeed and the origin is healthy.
   - Spread the first 1% (canary) over every market, so it fills the PoPs that later groups will use.
   - I found no documented way to load files into the cache in advance for Standard or Premium.
   - Each car also adds a random delay to its start time within its slot.
6. **Make clients able to resume.** Cars continue from the last checked chunk with `Range` requests (ask for part of a file). They wait a random, growing time on 5xx errors, obey `Retry-After`, and check the hash before installing.
7. **Send fewer bytes.** Send compressed delta images (only the changes) for each source version. This is the only method that makes 8 PB smaller. Serve them from a separate download hostname and profile.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Public, signed and optionally encrypted image | One cached copy serves every car | You must manage encryption keys, and you can't cancel a URL |
| Staged groups | Edges already filled, less damage if something fails, and places to stop | The campaign takes days, not hours |
| Delta updates | Far fewer bytes | One file for each source version, and more build and test work |

#### Follow-up question and quick answer

> **Follow-up:** A safety recall needs the update on every car within 48 hours. What changes?
>
> **Quick answer:** Make the stages shorter, but keep them. Update the affected models and markets first. Accept a higher peak on the origin, and plan for it in advance with storage copies. Check install results every hour before the next stage, not every day.

> 🔗 **Go deeper:** [CDNs and the edge: bringing the far end closer](#sd-networking/h-cdns-and-the-edge-bringing-the-far-end-closer) · [Strategy 4: Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting) · [Q158. Patch downloads starve a latency-sensitive login API](#sa-m04/h-q158-patch-downloads-starve-a-latency-sensitive-login-api)

### Q549. UK-only personal data behind a global edge

> **Scenario.** A health insurer's claims website wants member documents and API replies cached at the edge for speed. Its data protection officer says personal data must not be stored outside the UK. What may Front Door cache, what must skip the edge, and how do you prove this to an auditor?

> **The idea:** A global edge may store copies in other countries. Decide per type of response what may be cached, and keep personal data away from it.

#### Architectural answer

**1. Root cause / core challenge**

Front Door is a global service, not tied to a region. Microsoft's EU Data Boundary documentation says Front Door and Azure CDN "cache data at global edge locations on behalf of the customer", and transfer customer data. Learn documents no setting that keeps a profile to UK PoPs only.

The PoP for a request is chosen during DNS lookup. Learn warns that when the user's location isn't known, routing uses the location of the **DNS resolver** (the server that does the lookup). Traffic also moves to the next best PoP if one fails.

So a member on holiday, using a foreign resolver, or caught in a failover, is served from a PoP outside the UK. If caching is on, that PoP stores the reply.

That gives you the rule. Anything Front Door caches must be content you would be happy to publish to the world. Personal data must never be cacheable at the edge.

The DPO (data protection officer) must also answer a second question: **transit** (data passing through). Even with caching off, TLS ends at the PoP. So personal data is decrypted and processed there in memory. Whether that counts is a legal decision. Get sign-off from the DPO and legal team, and record it in the DPIA.

**2. Production architectural fix**

1. **Sort content by route, not by file type:**

| Content | Edge behaviour |
|---|---|
| JS, CSS, fonts, public images and help pages | Cache on a `/static/*` route |
| Member documents, claims API, anything after sign-in | Route with **caching disabled** |
| Downloads of personal documents | Short-lived links served from UK storage, or through the route without cache |

Learn recommends exactly this: separate routes for static and dynamic content, with caching turned off on the dynamic one. With caching off, Front Door doesn't cache "irrespective of the origin response directives".

2. **Add a second layer of protection at the origin.** Every signed-in reply has `Cache-Control: private, no-store`. Front Door obeys these even when a rules engine override says something else. **Watch out:** Learn says requests with an `Authorization` header aren't cached *unless* the reply says `public`, `s-maxage` or `must-revalidate`. A shared middleware that adds `public` would make signed-in replies cacheable as soon as someone turns on caching on that route.
3. **Keep personal data out of URLs and logs.** Front Door access logs record `ClientIp` and the full `RequestUri`, including the query string. Use IDs that reveal nothing in paths, and send diagnostic logs to a Log Analytics workspace in UK South.
4. **If the DPO does not allow transit,** put the signed-in portal behind Application Gateway with WAF in UK South, with UK West for DR. Keep Front Door only for the public static site.
5. **Proof for the auditor:**
   - Routes defined in Bicep, with pull request review and an owner for each route.
   - A build pipeline check (PSRule or a script on `az afd route list`) that fails if any route serving `/api/*` or `/documents/*` has a cache setting.
   - Automatic signed-in tests from several regions. They check for `Cache-Control: private, no-store` and an `X-Cache` of `CONFIG_NOCACHE` or `PRIVATE_NOSTORE`.
   - A monthly KQL report showing zero cache hits on sensitive routes, plus activity log records of every profile change.

```kusto
// Shape only — column names vary between AzureDiagnostics and resource-specific tables
AzureDiagnostics
| where Category == "FrontDoorAccessLog" and TimeGenerated > ago(30d)
| where routeName_s in ("claims-api", "member-docs")
| summarize hits = countif(cacheStatus_s in ("HIT", "REMOTE_HIT", "PARTIAL_HIT")),
            total = count() by routeName_s, pop_s
| where hits > 0   // must return no rows
```

**3. Key trade-offs**

- **No caching on personal routes:** every call goes to the UK origin. Split TCP (the edge handles the connection setup near the user) and Front Door's own network still reduce delay. Redis or `HybridCache` at the origin can take the load.
- **Front Door for static files only:** the full edge benefit for most of the bytes, and no personal data stored at the edge.
- **UK-only Application Gateway entry:** the strongest data location position. But you lose the global PoPs, and DDoS (attack flood) and WAF protection work only in the region.
- **Automatic proof:** some pipeline work, but an audit becomes a query, not an argument.

#### Follow-up question and quick answer

> **Follow-up:** Could you cache personal documents encrypted, with the keys kept in the UK?
>
> **Quick answer:** Technically yes: the edge would hold only encrypted data. But the DPO and legal team must decide if encrypted personal data stored abroad meets the rule. Sending keys to browsers also adds risk. For claims documents, the speed gain is rarely worth it.

> 🔗 **Go deeper:** [Azure Front Door (Standard or Premium)](#sd-networking/h-azure-front-door-standard-or-premium) · [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages) · [Q180. Routing EU tenants to EU regions only](#sa-m04/h-q180-routing-eu-tenants-to-eu-regions-only)

### Q550. Two-second live scores at 200,000 RPS

> **Scenario.** A sports data API at 200,000 RPS of live scores must show changes within 2 seconds. Do you cache for 1 second at Front Door, cache in Azure Managed Redis behind the API, or both? How do very short TTLs behave across many edge locations, and what does each option cost?

> **The idea:** A **freshness budget** is the oldest the data may be when the user sees it. Every cache layer and polling gap spends part of it.

#### Architectural answer

**1. Root cause / core challenge**

The 2 seconds is a **freshness budget** (the maximum age of the data), and every layer uses some of it:

- receiving the data feed;
- the edge TTL;
- any cache TTL at the origin;
- how often the client asks (polling interval).

With 1-second edge TTLs and clients asking every second, the worst case is already about 2 seconds, before the feed delay. So polling alone can't meet the target. Each caching layer gives up some freshness to reduce load, and the budget has room for only one of them.

Very short TTLs (micro-TTLs) at the edge don't make one global cache. Learn says each Front Door edge site manages its own cache. With a 1-second TTL, **each active PoP gets each hot key again about once a second**.

Origin load is about active PoPs × hot keys per second. For example, 150 PoPs × 50 live matches gives 7,500 RPS: 96% less than 200,000.

That is the best case. Learn doesn't say whether misses at one PoP at the same moment are joined into one origin request. A busy PoP serving 20,000 RPS on one key, with a 20 ms origin fetch, could send about 400 requests in each refresh.

Measure the real number from the access log: `MISS` counts per `Pop` per second.

Learn also says Front Door makes no promise about how long content stays cached. Expect extra misses as entries are removed.

**2. Production architectural fix**

Use both caches, but give them different jobs, and use push for the busiest path.

```mermaid
flowchart LR
    F["Score feed"] --> I["Ingestion service"]
    I -->|"write-through, versioned"| R["Azure Managed Redis"]
    I -->|"publish change"| P["Azure Web PubSub"]
    P -->|"push"| B["Browsers and apps"]
    C["Pollers and partners"] --> E["Azure Front Door<br/>s-maxage 1"]
    E --> A["Score API<br/>HybridCache L1 0.5 s"]
    A --> R
```

1. **Push to open screens.** The ingestion (data input) service writes each change once and sends it through Azure Web PubSub or Azure SignalR Service. The delay is input plus sending to all clients, with no TTL in the path. Most of the 200,000 RPS is usually the same screens asking again, and push removes that.
2. **Write-through to Redis, not cache-aside.** The ingestion service writes the latest score of each match, with a version, into Azure Managed Redis. The API never reads the database on the busy path, so there is no stampede behind the cache.
3. **An L1 cache in front of Redis.** Each match is one hot key on one shard. `HybridCache` with a 0.5-second `LocalCacheExpiration` (illustrative) makes the Redis load about instances × matches × 2 per second. It also allows only one factory call at a time for each key in each instance.

```csharp
// Shape only — check the current docs
var opts = new HybridCacheEntryOptions
{
    Expiration = TimeSpan.FromSeconds(2),
    LocalCacheExpiration = TimeSpan.FromMilliseconds(500)
};
app.MapGet("/scores/{matchId}", async (string matchId, HybridCache cache, HttpContext ctx) =>
{
    var score = await cache.GetOrCreateAsync($"score:{matchId}",
        async ct => await redisReader.GetLatestAsync(matchId, ct), opts, cancellationToken: ctx.RequestAborted);
    ctx.Response.Headers.CacheControl = "public, s-maxage=1, max-age=0";
    return Results.Ok(score);
});
```

4. **A very short edge cache for clients that still ask, and for partners.** The origin sends `s-maxage=1`, and the route obeys it. Put only the match ID in the cache key, so extra parameters can't split it.
5. **Check the time budget from start to end.** A test client compares the feed timestamp with what clients see, through both push and the edge. It alerts at 1.5 seconds.

**3. Key trade-offs**

| Option | Effect on origin | What costs money (check the pricing pages) |
|---|---|---|
| Very short edge cache only | About PoPs × keys per second, if misses are joined | Front Door still charges for every request and byte sent. The cache saves origin compute, not edge charges. |
| Redis behind the API only | All 200,000 RPS reach the API servers | API instances, plus Redis throughput and spare room on the hot shard |
| Both, plus L1 | Origin and Redis load limited by PoPs, instances and keys | Two caches to run, and freshness time used twice |
| Push | Requests become open connections plus change events | Connection units and messages. Sending grows with subscribers × rate of change. |

#### Follow-up question and quick answer

> **Follow-up:** A goal is scored. How do you stop clients that poll from seeing the score go backwards between PoPs?
>
> **Quick answer:** Put a version number that only goes up in every reply. Clients ignore anything older than the version they already have. Different PoPs will differ for a moment, but no client ever goes back.

> 🔗 **Go deeper:** [Real-time on Azure: Web PubSub vs SignalR Service](#sd-networking/h-real-time-on-azure-web-pubsub-vs-signalr-service) · [A caching stack that survives match night](#services-scale/h-2-a-caching-stack-that-survives-match-night) · [Q498. Choosing a one-way push transport for 200,000 browsers](#sa-m10/h-q498-choosing-a-one-way-push-transport-for-200-000-browsers)


> **Module 11 is complete.** The answers continue in [Module 12 answers · Azure SQL and SQL Server at Scale](#sa-m12).

## Summary

- A cache is usually a copy. Know which data exists only there, and protect it differently.
- Memory, CPU and network are separate limits, so find which one is full before you scale.
- Plan for misses: rebuild once, spread expiry times and protect the database from an empty cache.
- Writes to a cache and a database aren't one transaction. Design for failures and wrong order.
- Replication and persistence aren't backups, and a Redis lock alone can't guarantee money is safe.
- At the edge, cache only what is safe for everyone who could receive it.

## Next steps

- [Module 12 answers](#sa-m12)
- [Module 10 answers](#sa-m10)

## Sources

- [Azure Cache for Redis retirement FAQ](https://learn.microsoft.com/azure/azure-cache-for-redis/retirement-faq)
- [Migrate Basic, Standard and Premium to Azure Managed Redis: understand the differences](https://learn.microsoft.com/azure/redis/migrate/migrate-basic-standard-premium-understand)
- [Migrate Basic, Standard and Premium: migration options](https://learn.microsoft.com/azure/redis/migrate/migrate-basic-standard-premium-options)
- [Migrate Basic, Standard and Premium: plan execution](https://learn.microsoft.com/azure/redis/migrate/migrate-basic-standard-premium-self-service)
- [Migrate Enterprise to Azure Managed Redis: understand the differences](https://learn.microsoft.com/azure/redis/migrate/migrate-redis-enterprise-understand)
- [Migrate Enterprise: migration options](https://learn.microsoft.com/azure/redis/migrate/migrate-redis-enterprise-options)
- [Migrate Enterprise: plan execution and geo-replication path](https://learn.microsoft.com/azure/redis/migrate/migrate-redis-enterprise-self-service)
- [Migrate Enterprise with tooling](https://learn.microsoft.com/azure/redis/migrate/migrate-redis-enterprise-with-tooling)
- [What is Azure Managed Redis? (tiers, sizes, connection limits)](https://learn.microsoft.com/azure/redis/overview)
- [Azure Managed Redis architecture (cluster policies, Flash Optimized, reserved memory)](https://learn.microsoft.com/azure/redis/architecture)
- [Scale an Azure Managed Redis instance](https://learn.microsoft.com/azure/redis/how-to-scale)
- [Redis modules with Azure Managed Redis](https://learn.microsoft.com/azure/redis/redis-modules)
- [Import and export data in Azure Managed Redis](https://learn.microsoft.com/azure/redis/how-to-import-export-data)
- [Azure Managed Redis with Azure Private Link](https://learn.microsoft.com/azure/redis/private-link)
- [Private endpoint DNS zone values](https://learn.microsoft.com/azure/private-link/private-endpoint-dns)
- [Manage private endpoint network policies](https://learn.microsoft.com/azure/private-link/disable-private-endpoint-network-policy)
- [Azure DNS Private Resolver overview](https://learn.microsoft.com/azure/dns/dns-private-resolver-overview)
- [Microsoft Entra authentication for Azure Managed Redis](https://learn.microsoft.com/azure/redis/entra-for-authentication)
- [Quickstart: create an Azure Managed Redis instance (defaults)](https://learn.microsoft.com/azure/redis/quickstart-create-managed-redis)
- [Best practices for client libraries with Azure Managed Redis](https://learn.microsoft.com/azure/redis/best-practices-client-libraries)
- [Best practices for performance testing Azure Managed Redis](https://learn.microsoft.com/azure/redis/best-practices-performance)
- [Microsoft.Azure.StackExchangeRedis (Entra extension) README](https://github.com/Azure/Microsoft.Azure.StackExchangeRedis)
- [StackExchange.Redis configuration options (sslHost)](https://stackexchange.github.io/StackExchange.Redis/Configuration)
- [Choose a clustering policy for Azure Managed Redis](https://learn.microsoft.com/en-us/azure/redis/choose-clustering-policy)
- [Best practices for connection resilience for Azure Managed Redis](https://learn.microsoft.com/en-us/azure/redis/best-practices-connection)
- [Failover and patching for Azure Managed Redis](https://learn.microsoft.com/en-us/azure/redis/failover)
- [Configure data persistence for Azure Managed Redis](https://learn.microsoft.com/en-us/azure/redis/how-to-persistence)
- [Configure custom data access permissions in Azure Managed Redis (preview)](https://learn.microsoft.com/en-us/azure/redis/configure-access-permissions)
- [Monitor Azure Managed Redis with diagnostic settings: connection logs](https://learn.microsoft.com/en-us/azure/redis/monitor-diagnostic-settings)
- [Reliability in Azure Managed Redis](https://learn.microsoft.com/en-us/azure/reliability/reliability-managed-redis)
- [Redis cluster specification: hash slots and hash tags](https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/)
- [Scripting with Lua in Redis](https://redis.io/docs/latest/develop/programmability/eval-intro/)
- [StackExchange.Redis configuration options](https://github.com/StackExchange/StackExchange.Redis/blob/main/docs/Configuration.md)
- [StackExchange.Redis basic usage: share and reuse the multiplexer](https://github.com/StackExchange/StackExchange.Redis/blob/main/docs/Basics.md)
- [Azure Managed Redis: memory management best practices](https://learn.microsoft.com/azure/redis/best-practices-memory-management)
- [Azure Managed Redis: configure (advanced settings, blocked commands)](https://learn.microsoft.com/azure/redis/configure)
- [Azure Managed Redis: monitoring data reference (CPU, shard and big-key metrics)](https://learn.microsoft.com/azure/redis/monitor-cache-reference)
- [Azure Managed Redis: active geo-replication](https://learn.microsoft.com/azure/redis/how-to-active-geo-replication)
- [az redisenterprise database (update --eviction-policy)](https://learn.microsoft.com/cli/azure/redisenterprise/database)
- [ASP.NET Core Data Protection: key storage providers](https://learn.microsoft.com/aspnet/core/security/data-protection/implementation/key-storage-providers)
- [ASP.NET Core Data Protection: configuration](https://learn.microsoft.com/aspnet/core/security/data-protection/configuration/overview)
- [HybridCache library in ASP.NET Core](https://learn.microsoft.com/aspnet/core/performance/caching/hybrid)
- [HybridCacheEntryFlags enum](https://learn.microsoft.com/dotnet/api/microsoft.extensions.caching.hybrid.hybridcacheentryflags)
- [Redis: key eviction policies](https://redis.io/docs/latest/develop/reference/eviction/)
- [Redis: redis-cli (bigkeys, memkeys, keystats, hotkeys)](https://redis.io/docs/latest/develop/tools/cli/)
- [Redis: UNLINK](https://redis.io/docs/latest/commands/unlink/)
- [Redis: ZREMRANGEBYRANK](https://redis.io/docs/latest/commands/zremrangebyrank/)
- [Redis: OBJECT FREQ](https://redis.io/docs/latest/commands/object-freq/)
- [Redis Software: command compatibility](https://redis.io/docs/latest/operate/rs/references/compatibility/commands/)
- [Azure Managed Redis: best practices for development (large values, large responses)](https://learn.microsoft.com/azure/redis/best-practices-development)
- [Azure Managed Redis: troubleshoot latency and timeouts (bandwidth, Cache Read, UnresponsiveClients)](https://learn.microsoft.com/azure/redis/troubleshoot-timeouts)
- [Azure VM network throughput and bandwidth (egress metered)](https://learn.microsoft.com/azure/virtual-network/virtual-machine-network-throughput)
- [Output caching middleware in ASP.NET Core (resource locking)](https://learn.microsoft.com/aspnet/core/performance/caching/output)
- [Caching guidance (seeding load, serialisation formats)](https://learn.microsoft.com/azure/architecture/best-practices/caching)
- [redis.io: Distributed locks with Redis (SET NX PX, token-checked release, fencing tokens)](https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/)
- [redis.io: EXPIRE (absolute expiry, passive and active expiry)](https://redis.io/docs/latest/commands/expire/)
- [Vattani, Chierichetti and Lowenstein: Optimal Probabilistic Cache Stampede Prevention, PVLDB 8(8), 2015 (XFetch)](https://doi.org/10.14778/2757807.2757813)
- [Azure Cache for Redis high availability (retiring service)](https://learn.microsoft.com/azure/azure-cache-for-redis/cache-high-availability)
- [Azure Managed Redis development FAQ (one database per instance)](https://learn.microsoft.com/azure/redis/development-faq)
- [Chaos Studio Workspaces supported resources and actions](https://learn.microsoft.com/azure/chaos-studio/chaos-studio-workspaces-supported-resources)
- [Chaos Studio Workspaces scenarios](https://learn.microsoft.com/azure/chaos-studio/chaos-studio-scenarios)
- [Chaos Studio fault library (classic)](https://learn.microsoft.com/azure/chaos-studio/chaos-studio-fault-library)
- [Azure SQL Database resource management (workers, error 10928)](https://learn.microsoft.com/azure/azure-sql/database/resource-limits-logical-server)
- [Front Door WAF rate limiting](https://learn.microsoft.com/azure/web-application-firewall/afds/waf-front-door-rate-limit)
- [WAF on Azure Front Door overview (Standard vs Premium, Bot Manager)](https://learn.microsoft.com/azure/web-application-firewall/afds/afds-overview)
- [Cosmos DB: optimise request cost for reads and writes](https://learn.microsoft.com/azure/cosmos-db/optimize-cost-reads-writes)
- [StackExchange.Redis BacklogPolicy source](https://github.com/StackExchange/StackExchange.Redis/blob/main/src/StackExchange.Redis/BacklogPolicy.cs)
- [Polly circuit breaker strategy](https://www.pollydocs.org/strategies/circuit-breaker.html)
- [Polly timeout strategy](https://www.pollydocs.org/strategies/timeout.html)
- [Redis Bloom filter](https://redis.io/docs/latest/develop/data-types/probabilistic/bloom-filter/)
- [Redis Cuckoo filter](https://redis.io/docs/latest/develop/data-types/probabilistic/cuckoo-filter/)
- [Redis CF.DEL](https://redis.io/docs/latest/commands/cf.del/)
- [Cache-Aside pattern](https://learn.microsoft.com/azure/architecture/patterns/cache-aside)
- [Write-through caching with Azure Managed Redis and Azure SQL Database](https://learn.microsoft.com/azure/architecture/databases/architecture/write-through-caching-azure-sql-managed-redis)
- [rowversion (Transact-SQL)](https://learn.microsoft.com/sql/t-sql/data-types/rowversion-transact-sql)
- [Azure SQL trigger for Functions](https://learn.microsoft.com/azure/azure-functions/functions-bindings-azure-sql-trigger)
- [Cosmos DB change feed](https://learn.microsoft.com/azure/cosmos-db/change-feed)
- [Cosmos DB change feed modes](https://learn.microsoft.com/azure/cosmos-db/change-feed-modes)
- [Cosmos DB change feed processor](https://learn.microsoft.com/azure/cosmos-db/change-feed-processor)
- [Cosmos DB dates and the _ts property](https://learn.microsoft.com/cosmos-db/query/dates)
- [Azure SQL Database: change data capture (scheduler, no SLA, monitoring DMVs)](https://learn.microsoft.com/en-us/azure/azure-sql/database/change-data-capture-overview)
- [SQL Server: what is change data capture](https://learn.microsoft.com/en-us/sql/relational-databases/track-changes/about-change-data-capture-sql-server)
- [ASP.NET Core: cache in-memory (references, not copies)](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/memory)
- [Azure App Configuration: dynamic configuration in ASP.NET Core (refresh interval)](https://learn.microsoft.com/en-us/azure/azure-app-configuration/enable-dynamic-configuration-aspnet-core)
- [Azure Front Door: caching (expiry precedence, validators)](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-caching)
- [Azure Notification Hubs overview](https://learn.microsoft.com/en-us/azure/notification-hubs/notification-hubs-push-notification-overview)
- [Redis: Pub/Sub delivery semantics](https://redis.io/docs/latest/develop/pubsub/)
- [Redis: client-side caching reference](https://redis.io/docs/latest/develop/reference/client-side-caching/)
- [StackExchange.Redis source: LockTake, LockRelease, LockExtend](https://github.com/StackExchange/StackExchange.Redis/blob/main/src/StackExchange.Redis/RedisDatabase.cs)
- [RFC 9111: HTTP Caching](https://www.rfc-editor.org/rfc/rfc9111.html)
- [RFC 5861: HTTP Cache-Control Extensions for Stale Content](https://www.rfc-editor.org/rfc/rfc5861)
- [Redis WAIT command (redis.io)](https://redis.io/docs/latest/commands/wait/)
- [Redis BLMOVE command (redis.io)](https://redis.io/docs/latest/commands/blmove/)
- [Redis SLOWLOG GET (redis.io)](https://redis.io/docs/latest/commands/slowlog-get/)
- [Session in ASP.NET Core (Learn)](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/app-state)
- [Azure Cosmos DB partial document update (Learn)](https://learn.microsoft.com/en-us/azure/cosmos-db/partial-document-update)
- [Service Bus message sessions and request-response (Learn)](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-sessions)
- [StackExchange.Redis pipelines and multiplexers](https://github.com/StackExchange/StackExchange.Redis/blob/main/docs/PipelinesMultiplexers.md)
- [OpenTelemetry StackExchange.Redis instrumentation](https://github.com/open-telemetry/opentelemetry-dotnet-contrib/blob/main/src/OpenTelemetry.Instrumentation.StackExchangeRedis/README.md)
- [How to do distributed locking (Martin Kleppmann)](http://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html)
- [Is Redlock safe? (antirez)](http://antirez.com/news/101)
- [Right to erasure (ICO)](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/individual-rights/right-to-erasure/)
- [Redis: strings and counters in Active-Active databases](https://redis.io/docs/latest/operate/rs/databases/active-active/develop/data-types/strings/)
- [Azure Front Door: rule set actions](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-rules-engine-actions)
- [Azure Front Door: protocol support for HTTP headers](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-http-headers-protocol)
- [Azure Front Door: purge cache](https://learn.microsoft.com/en-us/azure/frontdoor/cache-purge)
- [Azure Front Door: monitoring and access log](https://learn.microsoft.com/en-us/azure/frontdoor/monitor-front-door)
- [Azure WAF on Front Door: custom rules](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/waf-front-door-custom-rules)
- [ASP.NET Core: proxy servers and load balancers (forwarded headers)](https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/proxy-load-balancer)
- [Front Door traffic acceleration (unicast and split TCP)](https://learn.microsoft.com/azure/frontdoor/front-door-traffic-acceleration)
- [Front Door overview](https://learn.microsoft.com/azure/frontdoor/front-door-overview)
- [Front Door with Azure Storage blobs](https://learn.microsoft.com/azure/frontdoor/scenario-storage-blobs)
- [Blob Storage scalability targets](https://learn.microsoft.com/azure/storage/blobs/scalability-targets)
- [Services excluded from the EU Data Boundary](https://learn.microsoft.com/privacy/eudb/eu-data-boundary-excluded-services)
