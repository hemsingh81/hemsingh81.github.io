---
title: Module 11 answers · Caching and Distributed State Management (Q501–Q550)
track: Solution Architect Interview Encyclopedia
date: 2026-12-11
summary: Full architectural answers to the Module 11 scenarios on moving to Azure Managed Redis, clustering and persistence, eviction, hot and big keys, stampede, avalanche and penetration, write strategies and invalidation, in-process caches, distributed locks and sessions, geo-replicated state and edge caching with Front Door, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 11 of the [Solution Architect Interview Encyclopedia](#sa-index-3). The questions treat a cache as a fragile copy of the truth: moving from Azure Cache for Redis to Azure Managed Redis, clustering and persistence; memory pressure, eviction, hot keys and big keys; stampede, avalanche and penetration; write strategies, invalidation and in-process L1 caches; distributed locks, sessions and geo-replicated state; and edge caching with Front Door.

**All 50 answers are here: Q501–Q550.** The titles are also listed in [Index Part 3](#sa-index-3/h-module-11-caching-and-distributed-state-management-q501-q550). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid), [Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns), [Module 6 answers](#sa-m06) (messaging and event streaming), [Module 7 answers](#sa-m07) (GenAI, LLMs and RAG), [Module 8 answers](#sa-m08) (AI agents and Responsible AI), [Module 9 answers](#sa-m09) (.NET runtime and concurrency) and [Module 10 answers](#sa-m10) (.NET web APIs and data access).

Product behaviour, tiers, limits and retirement dates were checked against Microsoft Learn and the Redis documentation in December 2026, and the pages relied on are listed under Sources. Azure Managed Redis is still changing: anything that could not be confirmed is marked "check the current docs", and code snippets marked "shape only" show the idea rather than a tested API call. All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, the hidden limit or coupling, and how to prove it with a metric, log or query. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail, with the exact Azure settings and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs and when you would choose differently. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## Azure Managed Redis platform: tiers, migration, clustering and persistence (Q501–Q510)

### Q501. Sequencing 180 caches before two retirement dates

> **Scenario.** A UK insurer runs 180 Azure Cache for Redis instances across 40 teams: 12 on the Enterprise tier, which retires on 31 March 2027, and the rest on Basic, Standard and Premium, which retire in September 2028. How do you sequence the move to Azure Managed Redis, and what must each team prove before cut-over?

#### Architectural answer

**1. Root cause / core challenge**

The dates in the title match Learn's retirement FAQ. Enterprise and Enterprise Flash retire on 31 March 2027 and are disabled from 1 April 2027. Basic, Standard and Premium retire on 30 September 2028 and are disabled from 1 October 2028. From today, 11 December 2026, the Enterprise deadline is under four months away.

The trap is to sequence by count, or by whichever team volunteers first. The two groups carry different risks:

- **The 12 Enterprise caches** have no slack, but they are the easier move. Azure Managed Redis runs the same Redis Enterprise stack, so clients mostly change hostname (`redisenterprise.cache.azure.net` becomes `redis.azure.net`) and credentials.
- **The 168 Basic, Standard and Premium caches** have time, but much bigger changes. The port moves from 6380 to 10000, and each cache serves TLS or plain text, not both. The cache is clustered by default. There is only database 0. VNet injection and IP firewall rules aren't supported, and keyspace notifications aren't available yet.

Prove where the risk sits with Azure Resource Graph. Azure Managed Redis shares the `Microsoft.Cache/redisEnterprise` resource type with the retiring Enterprise tier, so split them by SKU name. Shape only — check the current property paths:

```kusto
resources
| where type in~ ("microsoft.cache/redis", "microsoft.cache/redisenterprise")
| extend skuName = tostring(coalesce(properties.sku.name, sku.name))
| extend family = case(type =~ "microsoft.cache/redis", skuName,
    skuName startswith "Enterprise", "Enterprise (retires 2027-03-31)", "Already AMR")
| extend vnetInjected = isnotempty(properties.subnetId)
| summarize caches = count() by family, vnetInjected, team = tostring(tags.team)
```

Join that with peak used memory, client counts and a client survey: library version, `SELECT` use, keyspace notifications, and whether the cache holds state or only copies.

**2. Production architectural fix**

1. **Wave 0: a landing kit (about four weeks, illustrative).** A platform-owned Bicep module (private endpoint, Entra authentication, access keys off, alerts), golden client configurations per language, a memtier harness and a runbook.
2. **Wave 1: the 12 Enterprise caches, finished with a month's buffer.**
   - For geo-replicated groups, add an Azure Managed Redis instance to the existing group, let it sync, move clients, then remove the Enterprise member. Learn allows six members in a mixed group during migration, but blocks scaling while it's mixed.
   - For the rest, use self-service: create the target, move or rehydrate the data, and switch the configuration.
   - Keep the source's clustering policy. It can't be changed after creation.
   - Use the in-place tooling only where losing rollback is acceptable. Learn says Enterprise tooling can't be paused, cancelled or rolled back.
3. **Waves 2 to 4: Basic, Standard and Premium, in order of risk.**
   - Pilots first: cache-aside caches with cluster-aware clients.
   - Then sessions and stateful caches.
   - Last, VNet-injected caches and keyspace-notification users. They need redesign ([Q503](#sa-m11/h-q503-replacing-vnet-injection-with-private-endpoints)), so start their design now.
   - Aim to finish months before September 2028.
4. **Per-team exit criteria (the gate):**

| Gate | Evidence |
|---|---|
| Connectivity | New hostname and port 10000 in configuration, not code; resolves to the private IP from every caller |
| Authentication | Managed identity with Entra; token refresh survives 24 hours; no access keys |
| Clustering | Cluster-aware client or Enterprise policy; test suite clean of `CROSSSLOT` and `MOVED`; only database 0 |
| Sizing | Peak used memory ÷ 0.8 (Learn reserves about 20%), then a load test at peak with real key sizes |
| Resilience | Reconnect drill passed in non-production |
| Data and rollback | Rehydrate, import or dual-write plan; old cache kept for an agreed window behind a configuration switch |

A cheap reconnect drill in non-production: Learn says changing the access-key setting terminates every client connection.

5. **Guardrails.** Azure Policy denies new `Microsoft.Cache/Redis` resources, and a weekly Resource Graph burn-down by team goes to leadership.

**3. Key trade-offs**

- **Central kit vs each team alone.** A month up front, but 40 teams stop rediscovering the same port, authentication and DNS mistakes.
- **Enterprise first** squeezes early-2027 capacity; Basic, Standard and Premium pilots can overlap with other people.
- **In-place tooling** saves configuration changes now. But all clients move at once, you don't choose the moment of cut-over, and the old hostname is deleted later, so every client changes anyway.

#### Follow-up question and quick answer

> **Follow-up:** Why not run the migration tooling on all 180 caches in one weekend?
>
> **Quick answer:** You can't pick when cut-over happens, and every client moves at once. Learn excludes VNet-injected and geo-replicated caches, and won't copy data for caches with private endpoints or clustering. Enterprise tooling has no rollback. You'd still have to change every hostname later, because the old one is deleted.

> 🔗 **Go deeper:** [Azure Managed Redis](#sd-caching/h-azure-managed-redis) · [Code: caching with Azure Managed Redis](#services-data/h-code-caching-with-azure-managed-redis) · [Migrating classic Front Door and CDN before retirement](#sa-m04/h-q156-migrating-classic-front-door-and-cdn-before-retirement)

### Q502. Weekend cut-over strands 40 of 70 services

> **Scenario.** A car-rental platform moves a Premium cache to Azure Managed Redis over a weekend, and on Monday 40 of its 70 services cannot connect, although the new cache reports healthy. What changed in endpoint, port and authentication, and how should the cut-over have been rehearsed and made reversible?

#### Architectural answer

**1. Root cause / core challenge**

"Healthy" is a server-side view. The cache was fine, but the contract every client relied on had changed. Learn lists the differences:

- **Hostname.** `name.redis.cache.windows.net` becomes `name.region.redis.azure.net`. Any service that read the old host from a forgotten Key Vault secret or Helm value still points at Premium, or at nothing.
- **Port.** TLS moves from 6380 to 10000. Shard ports move from 13xxx/15xxx to the 85xx range. A Premium cache could serve TLS and non-TLS at once, but Azure Managed Redis serves only one mode. Egress NSGs or firewalls that allow only 6380 time out.
- **Authentication.** On a new instance, Microsoft Entra ID is on and **access-key authentication is off by default**. Every service that sent the old key fails authentication. Entra also needs TLS, the object ID as the user name, and a token refresh before expiry. Groups aren't supported.
- **Clustering.** The default OSS policy hands the client shard addresses and `MOVED` redirects. A client that isn't cluster-aware, or a network that blocks 85xx, fails on some keys but not others.
- **Databases.** Only database 0 exists. Anything that calls `SELECT 3` breaks.

The 30 that worked were probably newer services already using a managed identity.

To prove it, bucket the 40 failures by their first error:

- DNS failures
- connect timeouts
- authentication rejections
- `MOVED` or `CROSSSLOT` errors
- database-index errors

Run `az redisenterprise test-connection` (it uses Entra by default) from each service's subnet. That separates network problems from identity problems in minutes.

**2. Production architectural fix**

1. **Mitigate.** Point the 40 services back at the Premium cache, which you kept. For cache-aside data that's a configuration flip. For state written to the new cache since the weekend, reconcile it first. Re-enabling access keys looks quicker, but Learn says changing that setting terminates **all** connections, including the 30 that work, and it fixes only one failure bucket.
2. **Make the endpoint a contract, not a string.** Each service reads host, port, TLS and authentication mode from one App Configuration key set, and code never builds the connection itself. Shape only; the extension method names are from the `Microsoft.Azure.StackExchangeRedis` README:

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

3. **Rehearse per service, not per cache.**
   - Build a staging Azure Managed Redis with the same policy, authentication and private endpoint as production.
   - Add a CI contract test to every service: connect, authenticate with its own identity, write and read keys that hash to different slots, run its Lua scripts, and confirm it never calls `SELECT`.
   - Add a start-up probe that fails readiness on authentication or redirect errors, so a bad cut-over never takes traffic.
4. **Cut over in waves, reversibly.**
   - Go canary first: two low-risk services, then batches of about ten (illustrative).
   - Keep Premium running and unchanged for an agreed window.
   - Stateless caches can switch either way. State-bearing ones (sessions, carts) dual-write until the old copy can be dropped.
   - Rollback is the same configuration flip, rehearsed once on purpose.
5. **Don't hide the change behind DNS.** A private CNAME to the new host fails TLS name checks unless every client sets `sslHost`. Learn's migration tooling does keep the old hostname working with the same key. But it moves every client at once, at a time you don't choose. It doesn't support VNet-injected caches, and it skips the data copy when the source has private endpoints or clustering.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Configuration contract per service | Waves and rollback become flips | Touches all 70 services once |
| Entra with managed identity | No keys to leak or rotate | Token refresh to test; groups unsupported |
| Big-bang weekend | One change window | Monday's outage, with no partial rollback |
| Migration tooling | No client change on day one | No control of timing; the hostname change is only deferred |

#### Follow-up question and quick answer

> **Follow-up:** Why did some cluster-aware services fail on only some keys?
>
> **Quick answer:** With the OSS policy, the first connection goes to port 10000, and the client then opens direct shard connections on 85xx ports it learns from the cluster. If egress rules allow only 10000, keys on the first shard work and the rest time out. Allow the 85xx range, and don't hard-code it, because Learn says those ports can change.

> 🔗 **Go deeper:** [Azure Managed Redis](#sd-caching/h-azure-managed-redis) · [What a managed identity really is](#sec-managed-identity/h-what-a-managed-identity-really-is) · [Leaked resource key to Entra-only access](#sa-m07/h-q307-leaked-resource-key-to-entra-only-access)

### Q503. Replacing VNet injection with private endpoints

> **Scenario.** A healthcare-style appointment platform's Premium cache is VNet-injected into a locked-down subnet with forced tunnelling, and its Azure Managed Redis target has no like-for-like injection model. How do you redesign connectivity with private endpoints and DNS, and what changes for firewall rules and on-premises clients?

#### Architectural answer

**1. Root cause / core challenge**

Learn is explicit: Azure Managed Redis doesn't support VNet injection or IP-based firewall rules. If the current cache uses injection, you move to Private Link. The security model flips:

- **Injection** put the cache's nodes in your subnet, so your NSGs, routes and forced tunnel governed its platform dependencies too. Hence all the exceptions.
- **A private endpoint** puts only a NIC with a private IP in your subnet; the cache runs in Microsoft's network. Controls move from "protect the cache's subnet" to "control who reaches one IP, and make the name resolve to it".

Three side effects catch teams out:

- Clients still connect to `name.region.redis.azure.net` on port 10000, never to the privatelink name, or TLS validation fails. The private DNS zone is `privatelink.redis.azure.net`, and the private endpoint group ID is `redisEnterprise`.
- Learn's private-link FAQ says private endpoint network policies are disabled by default. Until you enable them, NSG and UDR rules don't apply to private endpoint traffic.
- If you delete every private endpoint, the cache falls back to public network access. Set `publicNetworkAccess` to Disabled explicitly.

**2. Production architectural fix**

1. **Build the target alongside.** Create Azure Managed Redis with `publicNetworkAccess` Disabled. Put its private endpoint in a dedicated private endpoint subnet in the data spoke, not in the old injected subnet. Shape only:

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
   - Keep one `privatelink.redis.azure.net` zone in the hub, linked to the DNS Private Resolver's VNet. Spokes already forward to the resolver.
   - Prove it: `nslookup` of the cache hostname returns the private IP from every client subnet.
3. **Firewall and NSG rules.**
   - Retire the old rules that opened client subnets to the cache subnet on 6380 and the 13xxx/15xxx shard ports.
   - Allow client subnets to the private endpoint IP on 10000 and the 85xx range used by the OSS policy. Learn says those ports can change, so allow the range, not a list.
   - Enable `NetworkSecurityGroupEnabled` (or `Enabled`) on the private endpoint subnet so the NSG actually applies.
4. **Forced tunnelling.**
   - The cache no longer has dependencies in your VNet, so its exceptions can go.
   - Client traffic is different. The private endpoint's /32 system route beats your 0.0.0.0/0 UDR, so cache traffic silently bypasses the firewall.
   - If policy requires inspection, set `RouteTableEnabled` on the private endpoint subnet and add UDRs on client subnets for the endpoint's prefix, pointing to the firewall. Learn's AMR page suggests a /32 route.
   - SNAT at the firewall to keep return traffic symmetric (check the current Private Link inspection guidance).
   - Check the firewall's TCP idle timeout against the client keepalive.
5. **On-premises clients.**
   - Add a conditional forwarder on the on-premises DNS servers for the public zone `redis.azure.net`, pointing to the resolver's inbound endpoint. Forward the public zone, because resolution starts at the public name and follows the CNAME into privatelink.
   - Open 10000 and 85xx to the private endpoint IP across ExpressRoute or VPN.
6. **Cut over.** Run both caches side by side, test resolution and an authenticated `PING` from each spoke and from on-premises, then switch the configuration. Keep Premium for a rollback window.
7. **Guardrails.** An Azure Policy denies `publicNetworkAccess` Enabled. Learn caps a cache at 84 private links, so prefer hub DNS over one private endpoint per spoke.

**3. Key trade-offs**

- **Firewall inspection of cache traffic** gives an audit trail, but adds latency to every operation and a throughput dependency. For a hot cache, NSG filtering plus flow logs is often enough.
- **One private endpoint in the hub vs one per spoke.** The hub is simpler for DNS and the 84 limit. Per-spoke endpoints cut a peering hop but multiply records.
- **Forwarding all of `redis.azure.net`** sends on-premises lookups for every Azure Managed Redis name through Azure. Harmless, but document it.
- **The Enterprise clustering policy** needs only port 10000 through the firewall, at the cost of proxy throughput.

#### Follow-up question and quick answer

> **Follow-up:** Security asks for an IP allow-list on the cache itself, as they had on Premium. What do you say?
>
> **Quick answer:** Azure Managed Redis doesn't support IP firewall rules, so the control moves to the network path. Disable public access, use private endpoints only, and filter by source on the private endpoint subnet's NSG once network policies are on. Add Entra authentication, so a reachable IP still needs an identity.

> 🔗 **Go deeper:** [Azure DNS Private Resolver: inbound, outbound and forwarding rulesets](#az-private-endpoints-dns/h-azure-dns-private-resolver-inbound-outbound-and-forwarding-rulesets) · [Private endpoint network policies: NSGs and UDRs](#az-private-endpoints-dns/h-private-endpoint-network-policies-nsgs-and-udrs) · [Proving SQL private endpoint traffic crosses the firewall](#sa-m03/h-q113-proving-sql-private-endpoint-traffic-crosses-the-firewall)

### Q504. Moving a 90 GB RediSearch cache in 60 seconds

> **Scenario.** A loyalty platform must move a 90 GB Enterprise-tier cache that holds points balances and RediSearch indexes to Azure Managed Redis before the Enterprise retirement, with at most 60 seconds of write downtime. Do you export and import, dual-write or rebuild from the system of record, and what does each option risk?

#### Architectural answer

**1. Root cause / core challenge**

The first question is whether this cache is a copy or the only record of points: are you moving a cache or a database? Then four constraints narrow the target:

- **Size.** Learn reserves about 20% of memory, so 90 GB ÷ 0.8 = 112.5 GB. That means the 120 GB size. Measure the index overhead too.
- **Tier.** RediSearch runs only on the in-memory tiers, not Flash Optimized.
- **Policy.** RediSearch needs the Enterprise or Non-clustered policy, and Non-clustered stops at 25 GB. So it's Enterprise, fixed at creation. Modules must also be chosen at creation on Redis 7.4.
- **Deadline.** Enterprise is disabled from 1 April 2027.

What each option risks:

- **Export and import.** Learn says import makes the target unavailable and deletes its data. Writes made after the snapshot are lost. Freezing writes from export through import for 90 GB takes minutes, not seconds (measure it), so on its own this fails the 60-second budget. Import also rejects keys over 2 GB, and doesn't support storage accounts with firewalls or Private Link.
- **Dual-write.** Learn calls it no data loss and no downtime, but that holds only if the two writes stay consistent. An `INCRBY` that lands on the target before backfill reaches that key creates a balance equal to the delta alone. A backfill that copies an older value can overwrite a newer one. Partial failures make the two sides drift apart.
- **In-place tooling with data sync.** It needs the `amr-migration-data-preserve` tag set to true. Learn calls the sync best-effort, and the migration can't be paused, cancelled or rolled back. That's not acceptable for balances.
- **Geo-replication join.** This is near-zero downtime, and Learn supports RediSearch and RedisJSON with active geo-replication. But it works only if this cache was created in a geo-replication group. A cache can't join one later.

**2. Production architectural fix**

1. **Create the target now.** Balanced (or Compute Optimized after a load test), 120 GB, Enterprise policy, RediSearch and RedisJSON, with persistence on. Run `FT.CREATE` with the same schemas and prefixes *before* loading, so documents index as they arrive.
2. **If a ledger database is the system of record, rebuild and replay (preferred).**
   - Bulk-load balances and searchable documents from a consistent ledger snapshot at position X.
   - Tail ledger changes after X into the target as **absolute, versioned writes**: a Lua script sets the balance only if the incoming version is newer.
   - Fence for the final step: queue writes briefly, drain the tail, flip the configuration, and resume.
3. **If Redis is the only record, dual-write with versioned absolute values.**
   - The writer applies `INCRBY` on the source, reads back the new balance, and writes that value with its version to the target. Never send the delta.
   - A RIOT-X backfill writes with the same version gate.
4. **Prove parity before the fence.**
   - Compare `FT.INFO` document counts, and replay sample production queries against both.
   - Reconcile every balance key in batches.
5. **Rehearse on a production-sized copy** and time the fence. If the drain overruns 60 seconds at peak, cut over at the weekly low.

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
| Export and import | Minutes unless paired with a delta replay | Lost writes after the snapshot |
| Dual-write | About zero | Divergence from increments, races and partial failures |
| Rebuild and replay | Short fence | Needs a trustworthy ledger and a tailing mechanism |
| Tooling with data sync | A connection blip | Best-effort sync, no rollback |
| Geo-replication join | About zero | Only if the source was created geo-replicated |

#### Follow-up question and quick answer

> **Follow-up:** During dual-write, a target write fails. Do you fail the customer's request?
>
> **Quick answer:** No. The source is still authoritative, so record the key in a repair queue and let the reconciler copy the current versioned value. Failing the request couples availability to a migration target. Block the cut-over until the repair queue is empty and parity checks pass.

> 🔗 **Go deeper:** [Versioned set: never let an old value overwrite a newer one](#sd-caching/h-versioned-set-never-let-an-old-value-overwrite-a-newer-one) · [The transactional outbox: the dual-write trap](#services-resilience/h-the-transactional-outbox-the-dual-write-trap) · [Dual writes that lose and invent orders](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)

### Q505. Choosing tiers for 400 GB cold and 25 GB hot

> **Scenario.** A media streaming service needs 400 GB for watch-progress data that each user touches once a day, while its 25 GB recommendations cache runs 900,000 operations a second at peak. Which Azure Managed Redis tier do you pick for each, including the Flash Optimized preview, and what load-test evidence settles it?

#### Architectural answer

**1. Root cause / core challenge**

Watch-progress runs out of memory; recommendations run out of CPU and network. Learn's tiers map to that: Memory Optimized (8:1 memory to vCPU), Balanced (4:1), Compute Optimized (2:1), and Flash Optimized, which keeps keys in RAM and tiers cold values to NVMe.

The title needs a correction. As of Learn's November 2026 pages, Flash Optimized isn't wholly in preview. Only its A2000 and A4500 sizes are. What *is* in preview is every in-memory size above 350 GB (M500, B500, X500 and up).

**Watch-progress.** With about 20% reserved, 400 GB of data needs at least 500 GB of total memory. So the 720 GB size. In memory, that's a preview SKU. Flash at 720 GB is GA, but Learn's fit test cuts both ways:

- Flash suits read-heavy work, a hot subset, and values large compared with their keys. It suits write-heavy work, uniform access, and long keys with small values badly.
- On Flash, only 20% of the capacity is RAM (about 144 GB here), and *every key* lives in RAM.

One key per user per title means millions of small values written during playback: the worst shape for Flash, because key overhead can fill RAM first. Remodel as one hash per user. That cuts keys to the user count, makes values larger, and makes today's active users the natural hot set.

**Recommendations.** 25 GB ÷ 0.8 = 31.25 GB, so the 60 GB size. Learn's reference GET throughput at 60 GB is about 810,000 a second on Memory Optimized, 1.5 million on Balanced and 2 million on Compute Optimized. Those are all-GET, 1 KB, pipeline 10 and not guaranteed; real mixed, unpipelined traffic gets less. So Balanced is the candidate, Compute Optimized is the fallback, and Memory Optimized is out.

**2. Production architectural fix**

1. **Recommendations: Balanced 60 GB, OSS policy.**
   - Use OSS unless you need RediSearch, because the Enterprise proxy caps throughput and bandwidth.
   - Check the connection limit: 150,000 on Balanced 60 GB and 200,000 on Compute Optimized 60 GB (Learn). Size client pools so pods × connections stays well under it.
2. **Watch-progress: decide by test, not by catalogue.**
   - Flash Optimized 720 GB with the per-user hash model.
   - Fall back to Memory Optimized 720 GB (preview) only if Flash fails the latency gate.
   - Learn doesn't allow scaling between Flash and the in-memory tiers, so a wrong guess means a rebuild.
3. **Load-test evidence that settles it.** Follow Learn's method:
   - Run memtier_benchmark from a same-region VM with at least the cache's compute and bandwidth, using `-p 10000 --tls --cluster-mode`.
   - Fill the cache first. An empty cache, and on Flash a cache whose values all still fit in RAM, flatters every result.
   - Replay real value sizes, real read:write ratio, real key skew, real connection count, and pipelining only if the application pipelines.

Shape only — check the memtier flags:

```bash
# Recommendations: target 1.3x peak (illustrative), mixed traffic, skewed keys
memtier_benchmark -h recs.uksouth.redis.azure.net -p 10000 --tls --cluster-mode \
  -a "$TOKEN_OR_KEY" --clients=40 --threads=16 --pipeline=1 \
  --ratio=1:9 -d 800 --key-pattern=G:G --key-maximum=25000000 \
  --test-time=1800 --json-out-file=recs-balanced.json
```

4. **Pass criteria, written before the test:** p99 under budget at 1.3× peak (illustrative), CPU and network headroom, and no timeouts through a forced reconnect.
   - For Flash: p99 measured at 400 GB, not at 40 GB, and stable over a full daily access cycle.
5. **Guardrails.** Alert on used memory, CPU and connected clients, and re-run the test after any data-model change (Learn notes that the underlying VMs change over time).

**3. Key trade-offs**

- **Flash vs in-memory for watch-progress.** Flash costs less per gigabyte, but adds NVMe latency on cold reads. It has no active geo-replication, no RediSearch, no Bloom or TimeSeries, and no Non-clustered mode.
- **Preview SKUs** carry preview terms for a production dependency.
- **Compute Optimized for recommendations** buys p99 headroom at peak. It's idle money off-peak, and you can't scale down freely (Learn).
- **Is it a cache at all?** Data touched once a day gets about one hit per write. Cosmos DB point reads may be the better home, with only today's active users in Redis.

#### Follow-up question and quick answer

> **Follow-up:** The Flash test passes at 50 GB loaded and fails at 400 GB. Why, and what now?
>
> **Quick answer:** Flash fills RAM first, so a small test reads everything from memory. At 400 GB, more values come from NVMe and keys crowd the 20% RAM share. Check key count against RAM, remodel to fewer, larger keys, and re-test. If it still fails, move the long tail to a database rather than buying a preview in-memory SKU.

> 🔗 **Go deeper:** [Azure Managed Redis: memory first, then throughput](#sd-numbers/h-azure-managed-redis-memory-first-then-throughput) · [Sizing: how big should the cache be?](#sd-caching/h-13-sizing-how-big-should-the-cache-be) · [Flash Optimized Redis has no vector search](#sa-m07/h-q326-flash-optimized-redis-has-no-vector-search)

### Q506. CROSSSLOT fix that created a hot shard

> **Scenario.** After a gaming studio moves matchmaking to a clustered Azure Managed Redis with the OSS cluster policy, Lua scripts that update a player and their party fail with CROSSSLOT errors. A teammate adds the same hash tag to every key, and one shard now runs at 95% CPU. What is the right key design?

#### Architectural answer

**1. Root cause / core challenge**

Every Azure Managed Redis instance is clustered internally. Under the OSS policy the client talks to shards directly, and Learn is explicit: all keys in a multi-key command must map to the same hash slot. A Lua script runs atomically on one shard, and Redis requires every key it touches to be passed in `KEYS`, so it hits the same wall.

The slot is `CRC16(key) mod 16384`, unless the key holds a hash tag. Then only the text between the first `{` and the next `}` is hashed. `player:42` and `party:7` land in unrelated slots, so the script fails with CROSSSLOT.

The teammate's fix, `{mm}` on every key, does make the scripts legal. But a slot lives on exactly one primary shard and can never be split. That shard runs at 95% CPU while the others idle, and scaling up won't help: more shards, same single slot.

Switching policy wouldn't fix it either. Under the Enterprise policy only `DEL`, `MSET`, `MGET`, `EXISTS`, `UNLINK` and `TOUCH` may cross slots, so scripts still need one slot. Non-clustered lifts the rule only for caches of 25 GB or less, and Learn calls it the least performant option.

How to prove it:

- Per-shard load shows one hot shard and flat others. Check which dimensions your tier exposes in Azure Monitor.
- Compute slots for sample keys client-side (StackExchange.Redis `HashSlot(key)`; shape only — check the current docs): after the change, every key gives the same number.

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

1. **Mitigate.** Roll back the global tag behind a feature flag, and route party updates through a non-atomic path for a few hours. Optimistic version checks per key (step 4) keep that path safe.
2. **Choose the unit of atomicity.** The script needs atomicity for one party: its members, ready flags and ticket. Make the party the hash-tag owner, and keep the player's durable profile on its own key:
   - `{party:7}:state`: a hash holding leader, mode, status and version.
   - `{party:7}:members`: player ids plus a snapshot of each player's MMR and region, copied in at join time.
   - `player:42`: profile and current party id, with no tag. It spreads by its own hash.

   The script now touches only `{party:7}` keys, so it stays on one slot. Thousands of parties spread across all 16,384 slots and every shard.
3. **Partition the shared structures too.** A single global queue sorted set is itself a hot key. Split it by region, mode and MMR band, for example `{mmq:eu:ranked:b17}`.
4. **Make cross-entity updates sagas, not scripts.** Joining a party touches `player:42` and `{party:7}`: write the party side with the expected version, then compare-and-set the player's party id. A TTL on pending joins repairs orphans.
5. **Guardrails.**
   - Add a unit test that computes slots for every key template and fails the build if two keys in one script differ.
   - Add a lint that rejects a constant hash tag.
   - Alert on the gap between the busiest and quietest shard's load.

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
| Tag by party | Atomic party updates, load spread across shards | Player data is copied into the party, so it can drift until resync |
| One global tag | Every script works | One shard is the ceiling forever, so it doesn't scale |
| Saga across entities | Scales and never hits CROSSSLOT | Brief inconsistent windows, plus repair logic |
| Non-clustered policy | No slot rules | 25 GB cap, the least throughput; a poor fit for peak matchmaking |

A very large clan or lobby would still be one hot slot. Cap its size, or shard its members across several tags.

#### Follow-up question and quick answer

> **Follow-up:** Why not just use MULTI/EXEC transactions instead of Lua to avoid the slot problem?
>
> **Quick answer:** MULTI/EXEC runs on one shard too, so its keys must share a slot just like a script's. It also can't branch on values it reads mid-transaction, so you would need WATCH and retries. The fix is the key design, not the atomicity mechanism.

> 🔗 **Go deeper:** [Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem) · [Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key) · [Failure mode 4: hot keys](#sd-caching/h-9-failure-mode-4-hot-keys)

### Q507. OSS or Enterprise policy with mixed clients

> **Scenario.** A trading-analytics SaaS must choose between the Enterprise and OSS cluster policies on Azure Managed Redis. The quant team says the proxy hop costs 0.3 ms at p99, but half of its 30 client services use libraries that are not cluster-aware. Which policy do you choose, and how do you handle the stragglers?

#### Architectural answer

**1. Root cause / core challenge**

The choice is permanent, which is the real constraint. Learn states that OSS and Enterprise policies are set at creation and can't be changed: you delete and re-create the cache. Only a Non-clustered cache, which is capped at 25 GB, can later move to a clustered policy.

The two policies differ like this:

- **OSS** implements the Redis Cluster API. Clients connect to port 10000, run `CLUSTER NODES` to discover the shards, then talk to each shard directly on 85xx ports, which can change. Learn says this generally gives the lowest latency and the best throughput. The client must be cluster-aware.
- **Enterprise** gives you one endpoint. A proxy routes each request to the right shard, so any client works. But that single proxy node can become the compute or network bottleneck. Only `DEL`, `MSET`, `MGET`, `EXISTS`, `UNLINK` and `TOUCH` may cross slots, and the `CLUSTER` discovery commands are blocked.
- **RediSearch** works only with the Enterprise and Non-clustered policies.

The 0.3 ms figure is a claim, not evidence. Learn publishes no proxy-cost number and tells you to benchmark your own SKU and traffic. So the questions to answer are:

- Does 0.3 ms at p99 matter against the quant path's SLO?
- Do the 15 stragglers share the quant data, or only the cluster?

**2. Production architectural fix**

1. **Measure before you decide.** Create two throwaway caches of the target SKU, one per policy. Load each to about 75% full, as Learn's performance guide suggests, because an empty cache flatters results. Run `memtier_benchmark` from a VM or pod in the same region and zone as production, with TLS, on port 10000, adding `--cluster-mode` for OSS only. Replay the real command mix and pipeline depth, and record:
   - p50, p99 and p99.9 latency;
   - throughput at saturation;
   - proxy-node CPU on the Enterprise cache.

   Then compare the difference with the quant SLO. If the budget for the whole request is 2 ms, 0.3 ms matters. If it is 50 ms, it is noise.
2. **Classify the 30 services.**
   - **Latency-critical and cluster-capable.** Some libraries need only a different constructor: Lettuce `RedisClusterClient`, redis-py `RedisCluster`, go-redis `NewClusterClient`, node-redis `createCluster`. StackExchange.Redis needs no change, because `ConnectionMultiplexer` discovers the topology itself.
   - **Truly stuck.** These are old forks, embedded SDKs or vendor agents.
3. **Default: OSS for the shared cache, and upgrade the stragglers.** Most current libraries support the Cluster API, so a library that "isn't cluster-aware" is usually a version or constructor problem. For each straggler:
   - upgrade the library and switch to the cluster client;
   - check every multi-key command and script for CROSSSLOT, and add hash tags where needed (see [Q506](#sa-m11/h-q506-crossslot-fix-that-created-a-hot-shard));
   - run a contract test against an OSS staging cache.

   Make the cut-over gate "all 30 green in staging".
4. **When you can't upgrade, split by workload.** If the stuck services don't share the quant dataset, give them their own Enterprise-policy cache, sized for their own load. Don't let them hold the quant path's latency hostage.
5. **If they must share data and can't move,** choose Enterprise for the shared cache. Keep a small OSS cache for the hottest quant keys, refreshed from the system of record. Two caches mean two copies, so make one the derived view.
6. **Guardrails.** Keep a library inventory in CI that blocks client versions without cluster support for OSS caches. Record the policy decision in an ADR, since it can't be undone.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| OSS for everyone | Best throughput, no proxy bottleneck | 15 upgrades, CROSSSLOT work, more connections per client (one per shard) |
| Enterprise for everyone | Any client works, a few multi-key commands cross slots | Proxy can cap throughput; measured latency added |
| Two caches by workload | Each group gets the right policy | More cost, and two copies to keep consistent if data overlaps |
| Need RediSearch | — | Rules out OSS for that cache |

#### Follow-up question and quick answer

> **Follow-up:** Can you start on Enterprise to unblock everyone and switch to OSS later?
>
> **Quick answer:** Not in place. Learn says the OSS and Enterprise policies are fixed for the life of the cache, so switching means a new cache plus a migration: export and import, dual-write or rebuild. If you expect to need OSS, pay the upgrade cost now, or plan the second cache explicitly.

> 🔗 **Go deeper:** [Azure Managed Redis](#sd-caching/h-azure-managed-redis) · [Distributed cache topology](#sd-caching/h-11-distributed-cache-topology) · [Azure Managed Redis: memory first, then throughput](#sd-numbers/h-azure-managed-redis-memory-first-then-throughput)

### Q508. Reconnect storm after a maintenance failover

> **Scenario.** After a routine maintenance failover, a logistics tracking API on 600 pods takes 9 minutes to recover, although Azure Managed Redis was serving again in 20 seconds. Logs show every pod reconnecting dozens of connections at once. What in the client set-up caused the storm, and how do you make reconnection graceful?

#### Architectural answer

**1. Root cause / core challenge**

Learn says a planned failover usually finishes in under a second and an unplanned one in 10 to 15 seconds. So the cache was never the 9-minute problem; the clients were. "Dozens of connections per pod" means the pod holds many `ConnectionMultiplexer` objects, not one. Common causes:

- a multiplexer per request or per scoped service;
- a home-made "pool" of multiplexers;
- `Lazy<ConnectionMultiplexer>` with `abortConnect=true`. `Lazy` caches the first exception, so code works around it by creating new multiplexers on every error.

Under the OSS policy each multiplexer also connects to every shard, which multiplies the count again.

The arithmetic, with illustrative numbers: 600 pods × 30 connections is 18,000 TLS handshakes plus `AUTH` in the same second. Learn warns that new connections are rate limited, and that short connect timeouts then cause a "connect, fail, retry" loop in lockstep.

Three things can stretch it to minutes:

- **Probes.** Readiness or liveness probes that ping Redis make kubelet restart pods, and each restart is another cold burst.
- **Linux TCP defaults.** Learn says these can stop clients noticing a dead connection for 13 minutes or more.
- **Retries.** Command retries pile on top of reconnects.

How to prove it:

- The Connections per Second metric spikes far past steady state.
- Count connections by client IP from the connection logs, as below. A healthy pod opens one connection per shard, plus subscriptions; a broken one opens dozens.
- Check pod restart counts and probe failures during the window.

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

1. **Mitigate.**
   - Remove Redis from liveness probes. Liveness should mean "this process is stuck", never "a dependency is down". See [Q171](#sa-m04/h-q171-database-coupled-probe-drops-new-connections).
   - Readiness can degrade instead: serve from the system of record with a bulkhead.
2. **One multiplexer per process.** Register it as a singleton in DI and connect once at startup. The StackExchange.Redis docs say it is meant to be "shared and reused", never created per operation.
3. **Let it reconnect by itself, slowly and spread out.** Learn recommends `abortConnect=false` and a 5-second connect timeout. `ExponentialRetry` already randomises each delay. Widen it so 600 pods spread out, for example a 1 s base and a 30 s cap (illustrative).
4. **ForceReconnect, with brakes.** Use Learn's pattern: recreate the multiplexer only on connection or socket exceptions. Set a generous `ReconnectMinInterval` and `ReconnectErrorThreshold`, close the old multiplexer, and handle `ObjectDisposedException`.
5. **Detect dead sockets quickly.** Learn recommends `net.ipv4.tcp_retries2=5` for Linux clients. On AKS, apply it as a pod or node sysctl that your node pool allows (check AKS custom node configuration).
6. **Retry commands with a budget.** Retry once or twice with jitter, behind a circuit breaker, so retries don't multiply across layers. See [Q239](#sa-m05/h-q239-retry-amplification-across-five-layers). With Entra ID, jitter the token-refresh `AUTH` too, as Learn advises.
7. **Guardrails.**
   - Alert on Connections per Second and on connections per pod.
   - Set maintenance schedules so caches don't patch together.
   - Rehearse in staging. Learn notes that toggling access-key authentication drops every client connection, which makes a cheap, repeatable connection-break test. Chaos faults on the pods work too.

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

- **Longer backoff caps** clear a storm but delay recovery for a pod that was just unlucky. Spread beats speed for a fleet.
- **Removing the liveness dependency** means a truly broken pod survives longer. ForceReconnect covers that case.
- **ForceReconnect on timeouts** can cascade into an overloaded server. Use it only on connection and socket errors, or with generous thresholds.
- **A fallback to the database** must have its own concurrency limit, or the Redis outage becomes a database outage.

#### Follow-up question and quick answer

> **Follow-up:** Isn't one multiplexer per pod a throughput bottleneck at high request rates?
>
> **Quick answer:** Rarely. It pipelines many concurrent commands over each connection. Measure first: if large values or blocking commands really saturate it, use a small fixed set of multiplexers (two to four), created once, never per request.

> 🔗 **Go deeper:** [Q240 jittered reconnects](#sa-m05/h-q240-jittered-reconnects-for-50-000-iot-gateways) · [Retry budgets: the multiplication nobody does](#messaging-failures/h-retry-budgets-the-multiplication-nobody-does) · [Code: caching with Azure Managed Redis](#services-data/h-code-caching-with-azure-managed-redis)

### Q509. Rider assignments lost to an hourly snapshot

> **Scenario.** A food-delivery platform keeps live rider assignments only in Azure Managed Redis with hourly RDB persistence; after a rare full restart, dispatch resumes from hour-old state and riders are sent to orders already delivered. Was persistence the wrong tool, and where should this state live instead?

#### Architectural answer

**1. Root cause / core challenge**

Persistence did exactly what it promises. The design asked it to be something it is not.

On Azure Managed Redis, RDB writes a snapshot at 60 minutes, 6 hours or 12 hours. 60 minutes is the most frequent. Each interval starts only after the previous snapshot finishes, so gaps run longer than an hour. When a failure takes out both the primary and the replica, the cache rebuilds automatically from the latest snapshot. Here that state was up to an hour stale, and internally consistent, so nothing looked wrong.

Learn also states that persistence "is not a data backup or point in time recovery" feature, and the files can't be read or imported anywhere else.

Switching to AOF would narrow the gap but not close it:

- AOF logs writes once a second, and with HA it runs on replica shards only.
- Replication between zones is asynchronous, so an unplanned failover can lose seconds of writes.
- Persistence can't be combined with active geo-replication.

The real fault is that an assignment is a commitment: rider R owns order O until it is delivered. That is authoritative business state with a lifecycle. It was held in a store whose best guarantee is "recent", and the dispatch engine had no way to notice it was reading the past.

How to prove it: compare restored assignments with the order service's delivered timestamps. Every misdirected rider maps to an order delivered after the last snapshot's completion time.

**2. Production architectural fix**

1. **Mitigate now.** After any cold start, put dispatch in safe mode. Before offering a job, check each restored assignment against the order service's status, and drop or re-offer the stale ones. Rider apps already know what they're carrying, so let a rider's "delivered" event override cache state.
2. **Move assignments to a durable system of record.** Use either:
   - **Cosmos DB**, with one document per active order assignment (partition key `/orderId`) and a rider index document (`/riderId`). Use conditional writes with `IfMatchEtag`.
   - **Azure SQL**, with a filtered unique index enforcing one active assignment per order and per rider, and `rowversion` for concurrency.

   Model the lifecycle as a state machine: Offered → Accepted → PickedUp → Delivered or Cancelled. Only valid transitions succeed, so a stale reader can't move a delivered order backwards.
3. **Keep Redis for what is truly ephemeral.** Rider GPS positions (`GEOADD`, refreshed every few seconds by the app) and availability sets rebuild themselves within seconds of a restart. Assignments go to Redis write-through, *after* the database commit, as a read cache for the dispatch loop.
4. **Rebuild, don't trust.** On a cold or flushed cache, a warm-up job loads active assignments from the database, or tails the Cosmos DB change feed. Dispatch's readiness gate stays closed until warm-up completes.
5. **Fence every action.** Rider app commands carry the assignment's version. The API rejects any command whose version doesn't match the database, which is the fencing token.
6. **Persistence is now optional.** Keep RDB if a warm geo index shortens recovery, or drop it. Correctness no longer depends on it.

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
| Database as system of record | Survives any cache loss; transitions are enforced | A few ms and RU/s or DTUs per transition |
| AOF instead of RDB | About 1 s exposure instead of about an hour | More CPU, still not authoritative, no geo-replication |
| Write-through cache | Fast dispatch reads | Two writes; the cache can briefly lag, so fence actions |
| Rebuild on cold start | Correct restart | Dispatch pauses for the warm-up time |

#### Follow-up question and quick answer

> **Follow-up:** If Cosmos DB write latency spikes at dinner peak, can dispatch write to Redis first and sync to Cosmos asynchronously?
>
> **Quick answer:** That is write-behind, and it reintroduces the exact loss window you just removed. Anything acknowledged but not yet flushed dies with the cache. Scale the system of record instead (partition by order, autoscale throughput), and keep Redis write-through.

> 🔗 **Go deeper:** [Caching patterns](#sd-caching/h-caching-patterns) · [Keeping the cache consistent with the database](#sd-caching/h-12-keeping-the-cache-consistent-with-the-database) · [Multi-region patterns, RTO and RPO](#services-scale/h-multi-region-patterns-rto-and-rpo)

### Q510. Shared-key flush wipes every leaderboard

> **Scenario.** A fitness app's challenge leaderboards run on a zone-redundant cache with AOF persistence, yet a clean-up script run with a shared access key against the wrong connection string flushes every season's scores, and recovery from the AOF replays the flush. Which access model, backups and guardrails would have prevented and recovered this?

#### Architectural answer

**1. Root cause / core challenge**

Each protection in place guards against a different failure than the one that happened:

- **Zone redundancy** replicates every write, including `FLUSHALL`, to the replica within seconds.
- **AOF** logs every write, including the flush. Learn is blunt: persistence "is not a data backup or point in time recovery (PITR) feature", and corrupted data written to the cache is persisted too.
- **The AOF files can't be read or imported elsewhere**, so there was never a "restore to before the flush" button. Persistence only rehydrates the same cache after node loss, and it rehydrates the flushed state.

The scenario's "recovery from the AOF" was never possible.

The access model is the root cause. A shared access key is a password with full command rights on whichever cache the connection string names. Nothing tied the script's identity to an environment, so the wrong string was enough. And the scores existed only in the cache, which made a cache operation a data-loss event.

How to prove it:

- `REDConnectionEvents` (connection logs) shows the script's client IP connecting and authenticating at the time of the flush. Connection logs record connections and authentication, not individual commands.
- The script's pipeline or shell history shows which connection string it was given.

**2. Production architectural fix**

1. **Recover what you can.**
   - Rebuild leaderboards from the system of record: workout or challenge result events in the database, replayed into `ZADD`. If none exists, that is finding number one.
   - If a recent export exists, import it into a **new** cache and merge in later results. Learn says import deletes existing data and makes the cache unavailable while it runs.
2. **Make Entra ID the only door.** New Azure Managed Redis caches use Entra ID by default.
   - Give each workload a managed identity on its own environment's cache only. A staging identity has no assignment on production, so a wrong host name fails to authenticate.
   - **Disable access keys.** This drops all connections, so schedule it.
3. **Least privilege on commands.** Custom data access permissions (preview, API `2026-05-01-preview`) take Redis ACL access strings per identity:
   - the app: `+@all -flushall -flushdb ~lb:*`;
   - reporting: `+@read ~lb:*`.

   They aren't supported on Redis 8.2 (preview), or on Redis 7.4 with modules, so check your version.
4. **Separate environments physically.** Use separate subscriptions and private endpoints, so non-production networks can't reach the production cache.
5. **Make clean-up safe by design.**
   - Scripts run only from a pipeline with an environment-scoped identity.
   - They delete by pattern with `SCAN` and `UNLINK` over the intended prefix, never `FLUSHALL`.
   - They start with a dry run that prints the key count.
   - They check a sentinel key such as `env:name` before deleting.
   - Production needs an approval step.
6. **Real backups.**
   - Schedule exports with the CLI or PowerShell, because Learn says there is no built-in scheduler. Exports are RDB files in block blobs.
   - Learn says export doesn't support storage accounts with firewalls or private links, so copy each export onward to a locked-down account with versioning or immutability. Keep several generations.
   - Test a restore into a scratch cache every month.
7. **Detect.** Alert when keys drop sharply, and on connection events from unexpected IPs.

```http
PUT .../redisEnterprise/fit-prod/databases/default/accessPolicyAssignments/lb-api?api-version=2026-05-01-preview
{ "properties": {
    "accessPolicyName": "default",
    "accessString": "+@all -flushall -flushdb ~lb:*",
    "user": { "objectId": "<lb-api managed identity object id>" } } }
```

**3. Key trade-offs**

- **Entra-only access** adds token refresh to every client, and disabling keys drops connections once.
- **Custom ACLs** are in preview with version limits. Until they are GA, environment-scoped identities and network isolation carry the load.
- **Exports** cost storage and automation, and the RPO equals the export interval. The durable fix is a scores system of record, with Redis as a rebuildable view.
- **Pipeline-only clean-up** slows ad-hoc fixes. That is the point.

#### Follow-up question and quick answer

> **Follow-up:** Would active geo-replication have saved the scores, since FLUSHALL is blocked there?
>
> **Quick answer:** Learn does list `FLUSHALL` and `FLUSHDB` as blocked for geo-replicated caches. But a script deleting keys by pattern would replicate the deletes to every region, and geo-replication can't be combined with persistence. It is an availability feature, not a backup.

> 🔗 **Go deeper:** [Least privilege and blast radius](#services-security/h-least-privilege-and-blast-radius) · [Q307 Entra-only access](#sa-m07/h-q307-leaked-resource-key-to-entra-only-access) · [Q4 wrong-environment swap](#sa-m01/h-q4-slot-swap-that-pointed-production-at-staging)

## Memory pressure, eviction, hot keys and big keys (Q511–Q516)

### Q511. volatile-lru with no TTLs rejects writes

> **Scenario.** A retail bank's Azure Managed Redis fills up at month-end and, instead of evicting old entries, rejects writes with out-of-memory errors that break customer logins. The eviction policy is volatile-lru. Why did nothing get evicted, and how do you choose the policy and enforce TTL discipline across teams?

#### Architectural answer

**1. Root cause / core challenge**

`volatile-lru` only evicts keys that have a TTL. The Redis docs say every `volatile-*` policy behaves like `noeviction` when no keys have an expiration. Learn says the same of Azure Managed Redis: `volatile-lru` is its **default** policy, and "if no keys have a TTL value, then the system doesn't evict any keys". So nobody chose this policy. The bank inherited it.

At month-end, statement and report caches grow, and they were written with no expiry, for example a raw `StringSet` with no TTL. As memory filled, Redis evicted the only keys it was allowed to touch: the short-lived ones with TTLs, such as one-time passcodes and sign-in nonces. When those ran out, every write got an OOM error. Reads still work under `noeviction`, so pages looked fine. Login is a write path (session, passcode, token cache), so login broke first.

How to prove it:

- **Used Memory Percentage** sits near 100% while **Evicted Keys** stays near 0. That pairing is the signature of this failure.
- Client logs show `OOM command not allowed when used memory > 'maxmemory'`.
- Run `SCAN` in batches with `TTL` and `MEMORY USAGE`, grouped by key prefix. A TTL of -1 means the key never expires. The result is a table of memory with no TTL, per prefix and per team.
- On a clustered cache, **Total Keys** reports the busiest shard only (Learn). Use **Shard Key Count (Preview)** split by `Slots (Range)`.

**2. Production architectural fix**

1. **Mitigate.**
   - Take the biggest prefixes with no TTL (the statement caches, say) and either `UNLINK` them or add an `EXPIRE`, in pipelined batches.
   - Scale up only if the data really belongs there. Learn says Azure Managed Redis can't scale down, so a panic scale-up is a one-way door.
2. **Choose the policy by class of data, not one policy for everything.**
   - For a pure cache, use `allkeys-lru`. Redis calls it the sensible default when some keys are much hotter than others. Use `allkeys-lfu` when popularity is very skewed.
   - State that must never be evicted goes to a separate instance with `noeviction`, sized with headroom (see [Q513](#sa-m11/h-q513-allkeys-lru-evicts-the-data-protection-key-ring)). Redis itself advises two instances, not a mixed `volatile-*` instance.
   - Change the policy with `az redisenterprise database update --eviction-policy AllKeysLRU`. Rehearse in non-production first to see whether clients briefly reconnect.
3. **Make a TTL compulsory in code.** Give every team a shared client wrapper with no write overload that lacks a TTL. Add a prefix registry that gives each prefix an owning team and a maximum TTL.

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

4. **Audit what slips through.** A nightly job samples keys with `SCAN` and emits "bytes without TTL" per prefix as a metric. CI fails any build that calls the raw client directly.
5. **Capacity guardrails.**
   - Alert on **Used Memory Percentage**. Learn suggests scaling when it stays above 75%.
   - On a cache that should evict, alert when **Evicted Keys** is zero while memory is full.
   - Remember that about 20% of memory is reserved for replication and other non-cache work. Used Memory counts the replica too when high availability is on.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| `allkeys-lru` on caches | Never fills up with OOM errors, and needs no TTL to work | Any key can disappear, including ones a team wrongly assumed were permanent |
| `noeviction` for state | Nothing vanishes silently | Writes fail when full, so you need headroom, alerts and a fail-open or fail-closed decision |
| Mixed `volatile-lru` | One instance | One team that forgets TTLs breaks everyone, as here |
| Compulsory TTL wrapper | Discipline enforced in code | Migration effort, and a small memory cost for each key with a TTL |

#### Follow-up question and quick answer

> **Follow-up:** After you switch the cache to `allkeys-lru`, what new failure should you expect?
>
> **Quick answer:** Keys that code treated as permanent, such as feature flags, lock keys or counters, now vanish under pressure, without errors. Before the switch, list every prefix without a TTL and either move it to the state instance or make its reader rebuild on a miss.

> 🔗 **Go deeper:** [Eviction: what to throw away when memory is full](#sd-caching/h-10-eviction-what-to-throw-away-when-memory-is-full) · [TTLs: how long is "fresh enough"?](#sd-caching/h-4-ttls-how-long-is-fresh-enough)

### Q512. Nightly cold scan flushes the working set

> **Scenario.** A travel-booking site's cache hit ratio falls from 94% to 40% at 06:00 every day and takes three hours to recover. A nightly reconciliation job reads 30 million cold fare keys through the same cache. What is pushing out the working set, and which eviction policy and access-path changes fix it?

#### Architectural answer

**1. Root cause / core challenge**

This is **cache pollution**. The job uses the shared cache-aside helper, so each of its 30 million misses loads a fare from the database and writes it into Redis. Under LRU, every one of those writes is the most recently used key in the cache. The cache fills with fares nobody will ask for again, and the morning's hot routes and dates are what get evicted. At 06:00 real users arrive to a cache of cold keys. The hit ratio drops to 40%, the fare database takes the miss load at peak, and organic traffic needs about three hours to rebuild the working set.

There is a correctness smell too. A reconciliation job that reads through the cache is checking against copies that may be stale. It should read the source of truth.

```mermaid
flowchart LR
    subgraph before["Before"]
        J1["Reconciliation job"] --> H1["Cache-aside helper"]
        H1 -->|"30M misses then fills"| R1["Azure Managed Redis"]
        R1 -->|"LRU evicts hot fares"| X1["Working set lost"]
    end
    subgraph after["After"]
        J2["Reconciliation job"] -->|"no cache fill"| D2["Fare database replica"]
        U2["Shoppers"] --> R2["Azure Managed Redis<br/>allkeys-lfu"]
    end
```

How to prove it:

- **Evicted Keys** and **Sets** spike during the job window, while **Used Memory Percentage** sits at its ceiling.
- **Cache Misses** jumps at 06:00. Compute hit ratio as hits divided by hits plus misses.
- A `SCAN` sample at 05:30 finds mostly fare keys with the job's access pattern.
- Tag cache calls with their caller in telemetry. The job's fill rate then stands out.

**2. Production architectural fix**

1. **Stop the job filling the cache** (the immediate fix). If the job must look in the cache, read without writing back. With HybridCache that is a per-call flag:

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

2. **Better still, take the job off the cache path.** Reconcile against the database in set-based pages, on a read replica or an exported snapshot rather than the primary, so neither the cache nor the OLTP primary pays for it.
3. **Move the shared cache to `allkeys-lfu`.**
   - LFU keeps a decaying access-frequency counter for each key. Fares that shoppers hit thousands of times have high counters, and a key touched once has a low one. So a one-off scan's keys are evicted before the hot set.
   - LRU can't make that distinction, because it only knows "touched recently".
   - Azure Managed Redis offers `AllKeysLFU` as a policy. Learn documents no way to tune `lfu-log-factor` or `lfu-decay-time` on the managed service, so accept the defaults.
4. **If a batch really benefits from caching** (repeated lookups within one run), give it its own bounded in-process cache that dies with the job, or a separate small cache. Never the shoppers' cache.
5. **Guardrails.**
   - Expose a "bulk read" method in the shared cache library that never fills, and require it in batch code reviews.
   - Alert on **Evicted Keys** during batch windows.
   - Set a hit-ratio SLO and alert when the hit ratio drops by more than an agreed margin.
   - Don't add a 05:55 warm-up: it creates a stampede of its own, and an unpolluted cache doesn't need one.

**3. Key trade-offs**

- **No fill for batch reads:** simplest and cheapest. The job may run slower if it reads the same fare twice.
- **Reading a replica or snapshot:** correct and isolated, but adds replica cost and lag. Reconciliation must tolerate the snapshot point.
- **`allkeys-lfu`:** resists scans. A newly hot key (a sudden flash sale) takes a little longer to earn its place, and old popularity decays slowly.
- **Separate batch cache:** full isolation, but another resource to size and pay for. Only worth it when there is real reuse.

#### Follow-up question and quick answer

> **Follow-up:** Product insists the job must warm tomorrow's popular fares. How do you allow that without repeating the pollution?
>
> **Quick answer:** Warm only a bounded, ranked list (the top N routes from yesterday's access telemetry), with short TTLs and a rate limit, through the normal fill path. Measure evictions during warming, and stop if the hot set starts to churn.

> 🔗 **Go deeper:** [Eviction: what to throw away when memory is full](#sd-caching/h-10-eviction-what-to-throw-away-when-memory-is-full) · [Sizing: how big should the cache be?](#sd-caching/h-13-sizing-how-big-should-the-cache-be)

### Q513. allkeys-lru evicts the Data Protection key ring

> **Scenario.** An HR SaaS keeps its cache entries, rate-limit counters and ASP.NET Core Data Protection key ring in one Azure Managed Redis with allkeys-lru. During a traffic spike, every user is signed out and antiforgery checks fail across the estate. What was evicted, and how do you separate disposable cache from state you cannot lose?

#### Architectural answer

**1. Root cause / core challenge**

`allkeys-lru` treats every key as disposable. The most disposable-looking key in the cache was the Data Protection key ring: `PersistKeysToStackExchangeRedis` keeps it under a single key that apps read rarely, because each instance holds the ring in memory and reloads it only now and then. To LRU, a rarely read key is the ideal victim. The spike filled memory, the ring was evicted, and the next instance to reload found no keys and created a new one.

Authentication cookies and antiforgery tokens are encrypted with Data Protection keys. A payload protected under the lost key can never be unprotected again. So every cookie became invalid: everyone was signed out, and every form post failed antiforgery validation.

The rate-limit counters were evicted in the same spike, and that fails open. An evicted counter is a reset window, so an attacker doing credential stuffing during a busy period got fresh attempts.

Learn warns about exactly this: Redis doesn't persist data by default, which "can cause Data Protection to issue new keys, invalidating previously protected data". Eviction does the same damage without even needing a restart.

How to prove it:

- **Evicted Keys** spikes at the moment of the incident.
- Data Protection logs at `Information` level show a new key being created on several instances at once.
- `EXISTS` on the key-ring key returns 0, or shows a ring created minutes ago.
- Antiforgery and cookie-authentication failures climb from that same minute.

**2. Production architectural fix**

1. **Mitigate.** The old key is gone; eviction removed it from the dataset, so no persistence file will bring it back. Accept the forced sign-out and say so plainly to customers. Copy the **current** key XML into durable storage now, so that cookies issued since the incident survive the next fix.
2. **Move the key ring to durable storage.** Learn's Azure pattern is Blob Storage for the ring, wrapped by a Key Vault key, using a managed identity with Storage Blob Data Contributor and Key Vault Crypto User roles. Set `SetApplicationName` so every instance shares one ring:

```csharp
builder.Services.AddDataProtection()
    .SetApplicationName("hr-portal")
    .PersistKeysToAzureBlobStorage(new Uri(keyBlobUri), credential)
    .ProtectKeysWithAzureKeyVault(new Uri(kvKeyId), credential);
```

   Use a versionless Key Vault key identifier if you rotate the key, and never delete old Key Vault key versions.
3. **Split the Redis estate by what a loss costs.**

| Data | Store | Policy |
|---|---|---|
| Disposable cache | Cache instance | `allkeys-lru` or `allkeys-lfu` |
| Rate-limit counters, sessions | State instance | `noeviction`, a TTL on every key, headroom |
| Key ring, anything you can't rebuild | Blob Storage plus Key Vault, or a database | Not a cache |

4. **Decide what happens when the state instance is full or down.** With `noeviction`, writes fail rather than keys vanishing. Choose per limiter whether to fail closed or fall back to a coarse in-process limit. For login, fail closed.
5. **Guardrails.**
   - Alert on **Evicted Keys** above 0 on the state instance; it should never evict.
   - Alert on **Used Memory Percentage** at 75%.
   - Run a startup check that refuses to boot if Data Protection points at a cache instance.
   - Add a key-ring health probe: unprotect a canary payload protected at deploy time.

**3. Key trade-offs**

- **Blob plus Key Vault for the ring:** durable, auditable and cheap. It adds Key Vault calls when the ring loads, and a dependency at startup.
- **A separate `noeviction` state instance:** keys never vanish. Writes fail when it's full, so it needs sizing, alerts and a fail-open or fail-closed policy. It's another instance to pay for.
- **One mixed instance with `volatile-lru`:** cheaper, but correct only while every team sets TTLs perfectly (see [Q511](#sa-m11/h-q511-volatile-lru-with-no-ttls-rejects-writes)).
- **Keeping the ring in Redis with persistence on:** survives restarts but not eviction. Acceptable only on a `noeviction` instance.

#### Follow-up question and quick answer

> **Follow-up:** Couldn't you just give the key-ring key no TTL and switch to `volatile-lru`, so it is never evicted?
>
> **Quick answer:** It would survive eviction, but now one team's missing TTLs turn the whole instance into `noeviction`, and you're back to the Q511 outage. Sign-in would still depend on a cache's memory health. Security-critical keys belong in a store whose job is durability.

> 🔗 **Go deeper:** [C#: one Data Protection key ring for every instance](#sd-scaling/h-c-one-data-protection-key-ring-for-every-instance) · [Eviction: what to throw away when memory is full](#sd-caching/h-10-eviction-what-to-throw-away-when-memory-is-full)

### Q514. One hot inventory key pins one shard

> **Scenario.** During a celebrity concert on-sale, one inventory key takes 250,000 reads a second and pins a single shard at 100% CPU while the other 11 shards idle, and scaling the cluster out changes nothing. How do you spread or absorb the hot key, and how would you have spotted it before the on-sale?

#### Architectural answer

**1. Root cause / core challenge**

Sharding spreads **keys**, not **load on one key**. A key hashes to one of 16,384 slots, and each slot lives on exactly one primary shard. Each shard is a Redis process that executes commands one at a time. Scaling out adds shards and moves slots around, but the slot holding `inventory:{concert}` still has one owner. That owner takes all 250,000 reads a second while 11 shards sit idle.

Replicas don't save you. Learn describes replica shards on Azure Managed Redis as high-availability copies and documents no way to read from them, so don't plan on it.

How to prove it:

- The **CPU** metric split by `InstanceId` shows one node hot and the rest cool. Learn recommends it over **Server Load** for exactly this per-node view.
- Client-side telemetry counting reads per key shows one key with a vast share of the traffic.
- `CLUSTER KEYSLOT` (read-only cluster commands are allowed) maps the key to its slot. Match the slot to a shard through the `Slots (Range)` dimension of the shard-level metrics.

**2. Production architectural fix**

1. **Absorb reads in process** (the biggest win, and you can ship it during the event). Displayed availability can be a second stale; the reservation itself is the authoritative check. Cache the value in each pod for one second. HybridCache coalesces concurrent callers for the same key within an instance, so each pod makes at most about one Redis read a second. With 400 pods (illustrative), 250,000 reads a second become about 400.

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

2. **Spread what still reaches Redis.**
   - Keep N read copies, `avail:{id}:r0` to `r15`, with no shared hash tag, so they hash to different slots and shards.
   - One refresher writes all copies a few times a second from the authoritative count, and readers pick a copy at random.
3. **Split the writes too.**
   - Hold stock in bucketed counters (for example 12 buckets, each with a share of the tickets).
   - A buyer does `DECR` on a random bucket. If the result is negative, `INCR` it back and try another bucket.
   - Displayed availability is the sum, which the refresher publishes.
4. **Cache at the edge.** Serve the public availability endpoint with a one-to-two-second cache at Front Door, so most page refreshes never reach your pods.
5. **Find it before the on-sale.**
   - Load-test with the real skew: one event taking most of the traffic, not a uniform key spread.
   - Keep per-key read counters (top-K) in the shared client wrapper.
   - `redis-cli --hotkeys` works only when the policy is LFU (`*lfu`), because it reads `OBJECT FREQ`. Run it in staging under an LFU policy.
   - Declare "celebrity" events in advance, so they get read copies and buckets on creation.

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
| One-second in-process cache | Removes about 99.8% of Redis reads (illustrative) | Display is up to a second stale. Never use it to make the sell decision |
| Read copies | Read load spreads over N shards | Copies briefly disagree. The refresher becomes a component to monitor |
| Stock buckets | Write load spreads | "Sold out" is fuzzy near zero, and buckets need rebalancing |
| Edge cache | Absorbs refresh storms | Purge and staleness rules at a second layer |

#### Follow-up question and quick answer

> **Follow-up:** Why not just move this one key to its own dedicated Redis instance?
>
> **Quick answer:** It is still one key on one shard of that instance, so the ceiling stays the same; you have only removed the neighbours. It helps isolation, not throughput. Absorbing reads and splitting the key are what raise the ceiling.

> 🔗 **Go deeper:** [Failure mode 4: hot keys](#sd-caching/h-9-failure-mode-4-hot-keys) · [Hot-key fixes](#sd-replication-sharding/h-hot-key-fixes) · [Sharding a hot seat-inventory entity](#sa-m01/h-q30-sharding-a-hot-seat-inventory-entity)

### Q515. Sixty million followers in one sorted set

> **Scenario.** A social-commerce app stores each creator's followers in one sorted set, and the largest has reached 60 million members. Deleting or resharding it stalls the shard for seconds, triggers a replica resync and causes a failover. How do you find big keys, break them up and remove them without blocking?

#### Architectural answer

**1. Root cause / core challenge**

A big key turns cheap operations into long ones on a process that runs one command at a time.

- **Delete.** `DEL` on a collection frees every element on the main thread: 60 million entries, many seconds, during which every other key on that shard waits.
- **Moving a slot.** A key can't be split across shards, so when scaling moves its slot, gigabytes move as one unit.
- **Replication.** Learn names big keys as a major cause of replication link failures. They make sync slow, grow the replica output buffer, and push the replica into repeated full resyncs.
- **Failover.** While the shard is stalled, health checks fail and the platform fails over.

The data model is the real bug: an unbounded collection keyed by the most popular creator.

How to prove it:

- **Shard Sorted Sets Items Over 8M Elements (Preview)** above 0, split by `Slots (Range)`, names the shard.
- `ZCARD` gives the member count. `MEMORY USAGE key SAMPLES 5` gives an estimated byte size.
- **Shard Replication Link Up** dropping to 0 and **Shard Memory Clients Replica** climbing on the same shard confirm the resync chain.

**2. Production architectural fix**

1. **Find every big key before you touch any.**
   - Alert on Learn's big-key metrics: any "Over 8M" bucket at more than 0 is high severity.
   - Run `redis-cli --bigkeys` (element counts) or `--memkeys` (bytes), or `--keystats` for both. They use `SCAN`, so they don't block, and `-i 0.01` throttles them further.
   - Learn's best-practice target is values under 512 KB. Treat any collection in the 1M to 8M bucket as an investigation.
2. **Remove without blocking.**
   - `UNLINK` drops the key in constant time and reclaims memory on a background thread. Redis documents it as supported on Redis Software, which Azure Managed Redis runs on.
   - Where you want to throttle the replication stream as well, trim it down first in chunks: `ZREMRANGEBYRANK` costs O(log N + M) per call.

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

   That is 60 million ÷ 10,000 = 6,000 calls, or at least 5 minutes with the pauses: slow on purpose. Watch Shard Replication Link Up while it runs.
3. **Redesign the data.**
   - The follower graph belongs in the database (Azure SQL Database or Azure Cosmos DB), paged by cursor.
   - Redis keeps only what it serves fast: a follower **count** as a plain counter, and a bounded "recent followers" sorted set, trimmed with `ZREMRANGEBYRANK` on every write.
   - If you must keep full membership in Redis, bucket it: `followers:c42:b{hash(follower) mod 128}` with **no** shared hash tag. That gives about 470,000 members per bucket, under the 1M line, spread across shards.
4. **Migrate safely.**
   - Dual-write to the new layout.
   - Backfill by paging the old key with `ZSCAN`, switch reads, then drain the old key as above.
   - Do it off-peak, one creator at a time.
5. **Guardrails.**
   - The shared client wrapper rejects `ZADD` to a key without a cap policy.
   - A CI rule flags collections keyed by user without bounds.
   - The big-key alerts stay on permanently. Note that they don't yet cover geo-replicated or Flash Optimized caches (Learn).

**3. Key trade-offs**

- **`UNLINK` alone:** quick to run. The reclaim still uses node CPU, and you don't control its pace.
- **Chunked trimming:** gentle and observable, but takes minutes and leaves a partial key while it runs.
- **Bucketing in Redis:** keeps fast membership checks. Whole-set reads now fan out over 128 keys, and cross-bucket ranking is gone.
- **Graph in the database:** durable and unbounded. A membership check costs a database read unless you cache it.

#### Follow-up question and quick answer

> **Follow-up:** If a key expires naturally instead of being deleted, are you safe from the stall?
>
> **Quick answer:** Not necessarily. Freeing an expired key can also happen on the main thread, depending on lazy-free settings that the managed service doesn't expose to you. Never let a huge key reach its TTL. Trim it, or `UNLINK` it on your own schedule.

> 🔗 **Go deeper:** [The celebrity problem, solved for Anushka](#sd-case-news-feed/h-deep-dive-2-the-celebrity-problem-solved-for-anushka) · [Timeline storage in Redis, and rebuilding it](#sd-case-news-feed/h-deep-dive-3-timeline-storage-in-redis-and-rebuilding-it)

### Q516. Four-megabyte pages saturate bandwidth, not CPU

> **Scenario.** A property-listing API caches whole 4 MB search-result pages in Redis. At 3,000 RPS clients report cache timeouts while server CPU sits at 20%, and adding shards makes no difference. What is really saturating, and how do you redesign what gets cached and how it is serialised?

#### Architectural answer

**1. Root cause / core challenge**

The bottleneck is bytes, not commands. 3,000 requests a second × 4 MB is about 12 GB/s, or roughly 96 Gbit/s, if every request is a hit. A 4 MB `GET` is one cheap command for Redis. The expensive part is pushing 4 MB over TLS, so CPU stays at 20% while the network fills up.

Three limits stack up:

- **Cache network.** Learn says different cache sizes have different bandwidth, and that clients time out when the server "can't push data to the client fast enough". On Azure, VM bandwidth is metered on egress, and Redis replies are the cache nodes' egress.
- **Shards don't add a NIC.** Shards are Redis processes that share a node's vCPUs and network. Azure Managed Redis doesn't let you choose the node count. Under the Enterprise cluster policy, every byte also passes through one proxy node, which Learn names as a possible network-throughput bottleneck.
- **Client head-of-line blocking.** StackExchange.Redis pipelines many requests over one connection. Learn's example shows a small response timing out behind a large one, "even though the server responded quickly". Each pod then deserialises 4 MB into objects above the 85,000-byte large object heap threshold. That causes Gen2 churn, which is the pattern in [Q430](#sa-m09/h-q430-loh-churn-from-buffered-photo-uploads).

How to prove it:

- **Cache Read** (server bandwidth) sits flat at a ceiling while CPU idles.
- StackExchange.Redis `TimeoutException` messages show large `in:` values.
- The **Errors** metric, type `UnresponsiveClients`, rises.
- AKS node network bytes peak at the same moment.
- `redis-cli --bigkeys` or `MEMORY USAGE` on sample keys confirms the 4 MB values.

**2. Production architectural fix**

1. **Mitigate.**
   - Compress the stored values. JSON listings usually shrink several-fold (illustrative, so measure it).
   - Spread requests over a few connection objects, round-robin, as Learn suggests for large responses.
2. **Cache pieces, not pages.** Split the page into two cached shapes:
   - **Query key** (a normalised query hash) → ordered list of listing IDs, with a short TTL. A few hundred IDs is a few KB.
   - **Listing card** per ID: a small summary with a longer TTL, shared by every search that returns that listing and invalidated when the listing changes.
   - Assemble only the requested page of 25. Under the OSS cluster policy, `MGET` across slots fails with `CROSSSLOT`, so send pipelined single-key reads. The Enterprise policy allows `MGET` across slots.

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

3. **Serialise compactly.** Store `byte[]` in a binary format. Learn's caching guidance lists MessagePack as smaller and cheaper than JSON. If you adopt HybridCache, its `MaximumPayloadBytes` defaults to 1 MB, and larger values are logged and not stored. The old 4 MB pages would silently never cache.
4. **Fix the contract.** Make the API paged with a cursor. It returns 25 results, not a 4 MB page, which also cuts the pods' own egress to callers.
5. **Guardrails.**
   - The cache wrapper logs or rejects values over a budget, say 100 KB (illustrative). Learn: Redis "works best with smaller values".
   - Alert on Cache Read and on node network bytes, not just CPU.
   - Run a big-key scan in the pre-production load test.

The result, illustratively: 3,000 × (5 KB of IDs + 25 × 2 KB of cards) ≈ 165 MB/s, about 1.3 Gbit/s. That is a reduction of about 70 times.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| IDs plus card cache | Tiny transfers, and cards shared across queries | 26 reads per page, assembly code, two invalidation paths |
| Compression only | One-line change | Client CPU, and still megabytes on the wire |
| Bigger SKU | No code change | Pays for CPU you don't use, and the client side still saturates |
| Binary format | Smaller and faster | Schema versioning, and values are harder to inspect |

#### Follow-up question and quick answer

> **Follow-up:** Why not scale up to the largest Compute Optimized SKU and keep the pages?
>
> **Quick answer:** A bigger SKU adds vCPUs and some bandwidth, but the demand is around 96 Gbit/s, and the pods' NICs and LOH churn don't change. You would pay for CPU sitting at 20%. Shrink the payload first, then size the cache from a load test.

> 🔗 **Go deeper:** [Sizing: how big should the cache be?](#sd-caching/h-13-sizing-how-big-should-the-cache-be) · [Azure Managed Redis](#sd-caching/h-azure-managed-redis)

## Stampede, avalanche and penetration (Q517–Q525)

### Q517. Homepage stampede on a 1.8-second rebuild

> **Scenario.** A news site's homepage aggregate takes 1.8 seconds of database work to build and is cached for 60 seconds; during a breaking story, each expiry sends 5,000 concurrent misses to the database and CPU hits 100%. Compare request coalescing, a lock-guarded rebuild and probabilistic early refresh, and pick one.

#### Architectural answer

**1. Root cause / core challenge**

This is a classic cache stampede on one hot key. When the key expires, every request that arrives during the 1.8 s rebuild misses and starts its own rebuild. 5,000 × 1.8 s is about 9,000 seconds of database work to produce one value that is needed once.

The loop feeds itself. At 100% CPU each rebuild takes longer, the miss window widens and more requests pile in, every minute, at peak traffic.

How to prove it:

- Query Store or `sys.dm_exec_query_stats` shows the aggregate query's executions jumping into the thousands on a 60-second sawtooth.
- Application Insights dependency counts and cache misses for that one key line up with its expiry.

**2. Production architectural fix**

Compare the three options first.

| Option | Rebuilds per expiry | Behaviour |
|---|---|---|
| Request coalescing (single-flight per process) | One per web instance, so 30 instances (illustrative) gives 30 × 1.8 s | Callers still wait 1.8 s; HybridCache gives you this per instance |
| Lock-guarded rebuild (`SET NX PX`) | One | Losers need something to do: wait, or serve stale |
| Probabilistic early refresh (XFetch) | Usually one, before expiry | Refresh when `now − Δ·β·ln(rand) ≥ expiry`, where Δ = 1.8 s. No locks. At 5,000 RPS several callers can still win together, and there's nothing to serve if the rebuild fails |

**Pick: a lock-guarded rebuild in which losers serve stale data (stale-while-revalidate), with per-instance coalescing underneath.** Readers never wait, and the database sees one 1.8 s query per refresh.

1. **Mitigate now.** Wrap the rebuild in per-instance coalescing (HybridCache `GetOrCreateAsync`). That alone cuts 5,000 concurrent rebuilds to one per instance.
2. **Soft and hard TTL.**
   - Store the aggregate with a `freshUntil` timestamp inside the value (60 s): the soft TTL.
   - Give the Redis key a much longer TTL, say 15 minutes (illustrative): the hard TTL.
   - A stale value is still servable.
3. **One rebuilder.**
   - When a request sees a stale value, it tries `SET lock NX PX 10000`.
   - The winner rebuilds in the background. The winner and the losers all return the stale copy at once.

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

4. **Cold path.** With no value at all (a first deploy or a flush), fall back to the per-instance coalesced rebuild with a bounded wait.
5. **Make expiry irrelevant for this key.** Because it is one known hot key, a single refresher on a lease rebuilds every 30 s. A publish event from the editorial system also triggers an immediate rebuild. Requests then almost never find a stale value, and the lock remains the safety net.
6. **Guardrails.**
   - Alert on executions per minute of the aggregate query (expected: about 2).
   - Alert on the age of the served value.
   - Load-test with the key deleted at peak.

```mermaid
flowchart TD
    R["Request reads home key"] --> F{"Fresh?"}
    F -->|"yes"| S1["Serve cached"]
    F -->|"stale"| L{"Won lock?"}
    L -->|"yes"| B["Start background rebuild"]
    B --> S2["Serve stale now"]
    L -->|"no"| S2
    F -->|"missing"| C["Coalesced rebuild per instance<br/>bounded wait"]
    B --> DB["Azure SQL Database<br/>one 1.8 s query"]
```

**3. Key trade-offs**

- **Staleness** grows by up to one rebuild time beyond the soft TTL. Editors must accept "as of" freshness, or rely on the publish trigger.
- **Memory:** the hard TTL keeps old values longer. That costs nothing for one key, but adds up across thousands.
- **The lock depends on Redis.** If Redis is down, per-instance coalescing is the fallback, and its cost grows with the instance count.
- **XFetch** fits better across many medium-traffic keys where you can't hold a stale copy. Coalescing alone fits small fleets.

#### Follow-up question and quick answer

> **Follow-up:** Editors want a breaking story on the homepage within 5 seconds, not 60. Do you cut the TTL to 5 seconds?
>
> **Quick answer:** No. That makes the stampede 12 times as frequent. Trigger a rebuild from the publish event and keep the TTL as the safety net. Better still, insert the new story into the cached aggregate incrementally, so you skip the 1.8 s query entirely.

> 🔗 **Go deeper:** [Failure mode 1: the cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd) · [Stale-while-revalidate with probabilistic early refresh](#sd-caching/h-stale-while-revalidate-with-probabilistic-early-refresh) · [Stampede fixes](#sd-caching/h-stampede-fixes)

### Q518. HybridCache stampede protection stops at the pod

> **Scenario.** A pricing service adopts .NET HybridCache for its built-in stampede protection, yet when a popular basket-rules key expires, Azure SQL still receives 280 identical queries at once. The service runs on 280 pods. Why did the protection not help, and how do you coordinate rebuilds across nodes?

#### Architectural answer

**1. Root cause / core challenge**

The protection worked exactly as documented, but only within each pod. Learn says a `HybridCache` instance ensures "only one concurrent caller for a given key calls the factory". It adds: "This coordination doesn't extend to other `HybridCache` instances, even if they use the same secondary distributed cache."

There are 280 pods, so there are 280 instances and at most 280 factory calls. That is precisely what Azure SQL saw. HybridCache checks L1 (in-process `MemoryCache`), then L2 (Redis), then runs the factory. It takes no distributed lock, so when the L2 entry expires, every pod misses L2 together.

The fault also perpetuates itself. After the stampede, all 280 L1 copies were filled in the same second, so their local expiries stay aligned on every cycle.

How to prove it: if calls equal distinct pods every time, coalescing is perfect locally and absent globally.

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
    RF["Single refresher<br/>holds lease"] -->|"SetAsync before expiry"| L2
```

**2. Production architectural fix**

1. **Mitigate.**
   - Set `LocalCacheExpiration` well below `Expiration` (illustrative: 30 s for L1, 10 minutes for L2). Most L1 misses then land on L2, not on SQL.
   - Add per-pod jitter to `LocalCacheExpiration` so the L1 copies drift apart.
2. **One refresher, many readers.**
   - A single worker holding a lease refreshes hot keys at about 70–80% of their L2 lifetime with `HybridCache.SetAsync`.
   - The lease can be a Redis `SET NX PX` key that the worker renews, Kubernetes leader election, or a separate one-replica worker.
   - While it lives, pods never see an L2 miss on those keys.
3. **Guard the factory across nodes** for cold starts, evictions and refresher outages:
   - Inside the factory, take a Redis lock. The winner queries Azure SQL and also writes a last-known-good copy with a long TTL.
   - Losers return the last-known-good copy. Only if none exists do they wait, briefly and with a bound, for the main key.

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

4. **Mind invalidation.** Learn notes that entries removed by key or tag are "invalidated in the current server and in the secondary out-of-process storage", but not in other servers' in-memory caches. A rule change therefore reaches the other 279 pods only when their L1 expires. That is another reason to keep L1 short for pricing rules, or to broadcast evictions.
5. **Guardrails.**
   - Emit a factory-invocation counter tagged by key, and alert when one key runs its factory more than a few times a minute.
   - Load-test by deleting the hot L2 key with the full pod count running.

**3. Key trade-offs**

- **The refresher** is one more component with a lease to monitor. If it dies, you fall back to the lock path, not to the stampede.
- **The last-known-good copy** means losers can serve rules up to one refresh old. That is acceptable for display, but checkout must re-validate.
- **A distributed lock** adds a Redis round trip to every factory call. Factory calls are rare, so the cost is small.
- **A short L1** means more L2 reads, which are cheap compared with SQL. Accept them.

#### Follow-up question and quick answer

> **Follow-up:** 280 identical queries is trivial for Azure SQL. Why engineer all this?
>
> **Quick answer:** For one key it might be. But the cost scales with pod count × hot keys expiring together, not with traffic. Every scale-out makes expiry more expensive, and a busy hour can turn it into thousands of concurrent queries. A design whose miss cost grows with fleet size will eventually meet the one day it matters.

> 🔗 **Go deeper:** [.NET: HybridCache as the default](#sd-caching/h-net-hybridcache-as-the-default) · [Leader election](#sd-coordination/h-leader-election)

### Q519. Lock losers that sleep and poll

> **Scenario.** A sports-streaming platform guards its fixtures rebuild with a Redis lock, and requests that lose the race sleep and poll for the new value. When the rebuild slows to 8 seconds during a match, 20,000 waiting requests exhaust the web tier while the database looks healthy. What should those requests have done instead?

#### Architectural answer

**1. Root cause / core challenge**

The lock did its job: one rebuild, a healthy database. The outage is the waiters.

Little's law gives the size: concurrency = arrival rate × wait. At 2,500 fixtures requests a second (illustrative), an 8-second wait means 20,000 requests in flight. Each one holds:

- a connection at the ingress and in Kestrel;
- request memory;
- if the sleep is `Thread.Sleep`, a thread, which is the starvation spiral in [Q401](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool).

Polling makes it worse. 20,000 waiters polling every 100 ms (illustrative) means 200,000 `GET`s a second on one key, all landing on one shard, so it becomes a hot key. Gateway timeouts then fire and clients retry, which adds waiters. When the value finally lands, 20,000 requests wake in one burst.

There is a second, quieter hazard. If the lock TTL is shorter than 8 s, the lock expires mid-rebuild and a second rebuild starts. A plain `DEL` release can then delete the other rebuilder's lock, and a slow rebuilder can overwrite a newer value. The redis.io lock page says to implement fencing tokens for exactly this reason.

How to prove it:

- In-flight requests and current connections climb in step with rebuild duration.
- `dotnet-counters` shows thread pool queue length rising if the code sleeps synchronously.
- Redis operations per second spike on one shard.
- Traces show an 8 s "wait for fixtures" span.

**2. Production architectural fix**

The rule: **a request that loses the race must never wait longer than its latency budget.**

1. **Serve stale first.**
   - Keep the previous fixtures with a soft TTL stored in the value and a long hard TTL on the key.
   - Losers return the stale copy immediately, with an "as of" timestamp.
   - This removes almost all waiters.
2. **If there's no stale copy, wait in process, not in Redis.**
   - Each pod keeps one shared task per key (coalescing), so one pod issues one read, not thousands of polls.
   - Bound the wait to, say, 300 ms (illustrative).
   - Then fail fast with a degraded response: a static last-published fixtures snapshot, or `503` with `Retry-After`.

```csharp
// shape only — check the current docs
var stale = await ReadWithSoftTtlAsync("fixtures:today");
if (stale is not null) { if (stale.IsExpired) TryStartRebuild(); return stale.Value; }

var shared = _inflight.GetOrAdd("fixtures:today", _ => WaitForValueAsync("fixtures:today"));
try { return await shared.WaitAsync(TimeSpan.FromMilliseconds(300), ct); }
catch (TimeoutException) { return await DegradedSnapshotAsync(ct); }  // fail fast
```

3. **Admission control.** Put a `ConcurrencyLimiter` from the ASP.NET Core rate-limiting middleware, with a small queue, on the fixtures endpoint. Excess load is then shed quickly, not parked.
4. **Lock hygiene.**
   - Lock TTL above p99 rebuild time, with an extension watchdog while the rebuild runs.
   - Release only if the token matches (StackExchange.Redis `LockReleaseAsync`, or a compare-and-delete script).
   - Write the result with a version check, so an older rebuild can't overwrite a newer one. This is the fencing idea in [Q245](#sa-m05/h-q245-fencing-tokens-for-a-paused-settlement-leader).
5. **Make the rebuild smaller.** During a match, kick-offs and goals are events. Apply them to the cached document as they happen, and run the full rebuild in the background.
6. **Guardrails.**
   - Track "requests waiting on rebuild" and alert above a small number.
   - Chaos-test with an injected 10 s rebuild at match-day load.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Serve stale | No waiting, and web tier load stays flat | Fixtures can be one rebuild old |
| Bounded wait then degrade | Predictable latency | Some users see a snapshot or a retry |
| Shed with a limiter | Protects every other endpoint | Rejected requests during spikes |
| Event-driven updates | Freshness without rebuilds | More code paths to keep consistent |

#### Follow-up question and quick answer

> **Follow-up:** Product says stale data during a live match is unacceptable. Scores must be current.
>
> **Quick answer:** Then the score must not live in the slow aggregate. Split it into a small per-match key, updated by each match event and pushed to viewers. The fixtures aggregate can then be stale safely. Anything that must be current has to be updated by events, not rebuilt on read.

> 🔗 **Go deeper:** [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [Little's Law](#services-scale/h-little-s-law-the-most-useful-equation-you-ll-ever-learn) · [Part B: distributed locks](#sd-coordination/h-part-b-distributed-locks-and-why-they-re-harder-than-they-look)

### Q520. Lockstep expiry of 8 million preloaded keys

> **Scenario.** A grocery app preloads 8 million product keys at 02:00 with the same 24-hour TTL, and every night at 02:00 the catalogue database is flattened as they expire within minutes of each other. What is the root cause, and how do you design expiry and refresh so keys never expire in lockstep again?

#### Architectural answer

**1. Root cause / core challenge**

This is a cache avalanche: mass expiry, not one hot key. All 8 million keys are written inside the preload window with an identical 24-hour TTL. Redis stores expiry as an absolute timestamp, so they all die in the same window the next night.

If the preload takes 20 minutes (illustrative), about 6,700 keys expire every second. Every request in that window misses, and cache-aside sends it to the database.

The schedule makes it worse in two ways:

- The preload starts at 02:00 too, so the database serves a full 8-million-row reload on top of the miss traffic.
- Each reload restamps the same TTL, so the lockstep repeats itself nightly.

Learn's caching guidance warns about exactly this. Seeding a large cache "can impose a sudden, high load on the original data store".

How to prove it:

- Sample `TTL` across a `SCAN` of keys (never `KEYS`). Remaining lifetimes cluster inside one 20-minute band.
- The `expired_keys` counter in `INFO stats` jumps at 02:00.
- Cache misses and database CPU spike together, aligned with the preload job's start.

**2. Production architectural fix**

1. **Mitigate tonight.**
   - Run a throttled script that walks the keyspace with `SCAN` and re-applies `EXPIRE` with a random lifetime between 20 and 28 hours (illustrative).
   - Move the preload off the expiry boundary.
   - Put a concurrency limiter on the cache-miss path, so a miss storm queues instead of flattening the database.
2. **Jitter every TTL.** Add a random spread to each write, proportional to the base TTL. The schedule then never re-synchronises, even after a flush and full reload.

```csharp
// shape only — check the current docs
static TimeSpan Jittered(TimeSpan baseTtl, double spread = 0.2) =>
    baseTtl + TimeSpan.FromSeconds(
        (Random.Shared.NextDouble() * 2 - 1) * spread * baseTtl.TotalSeconds);

await db.StringSetAsync($"product:{sku}", payload, Jittered(TimeSpan.FromHours(24)));
```

3. **Stop preloading 8 million keys.** Preload only the hot set, for example products viewed in the last seven days (illustrative). Lazy-load the long tail through cache-aside with per-key coalescing. Most of the 8 million are probably never read before they expire. Check that with hit counts.
4. **Refresh on change, not on expiry.**
   - Catalogue writes publish a change event (an outbox to a Service Bus topic), and a consumer updates or deletes the affected keys.
   - The TTL becomes a long, jittered safety net (illustrative: 3–7 days).
   - For the hottest keys, a refresh-ahead worker rewrites them before they expire.
5. **If a full reload is ever needed, pace it.**
   - Read in keyset-paginated batches from a read replica.
   - Write with pipelined per-key `SET … EX`. Under the OSS cluster policy, multi-key `MSET` across slots fails.
   - Cap the rate so database CPU stays below a set ceiling.
6. **Keep a TTL on every key.** The default eviction policy on Azure Managed Redis is `volatile-lru`, which only evicts keys that have a TTL. "Fixing" the avalanche by removing TTLs swaps it for out-of-memory errors.
7. **Guardrails.**
   - A weekly job samples the TTL distribution and alerts if more than a few per cent of keys expire within any 10-minute band.
   - Load-test the 02:00 window with production-like traffic.

**3. Key trade-offs**

- **Jitter** means individual products can be up to 20% staler or fresher than the nominal TTL. That is fine for catalogue data, but prices must come from the source at checkout.
- **Lazy loading** makes the first read of a cold product slower. Coalescing and a limiter keep that cost per key, not systemic.
- **Event-driven refresh** adds a pipeline, a consumer and its failure modes (lost events, ordering). The TTL safety net bounds the damage.
- **Hot-set preload** needs a popularity signal. A stale list is still far better than 8 million blind writes.

#### Follow-up question and quick answer

> **Follow-up:** Why not just stretch the preload over four hours instead of adding jitter?
>
> **Quick answer:** Stretching spreads the next expiry, but the schedule is still coupled to the job's run time. A faster run, a retry or a flush-and-reseed re-synchronises everything. Jitter is stateless and self-healing, because every write randomises its own expiry. Do both, and let change events do most of the refreshing.

> 🔗 **Go deeper:** [Failure mode 3: cache avalanche](#sd-caching/h-8-failure-mode-3-cache-avalanche) · [TTL jitter helper](#sd-caching/h-ttl-jitter-helper) · [Bulkheads, fallbacks and load shedding](#services-resilience/h-bulkheads-fallbacks-and-load-shedding)

### Q521. Cold cache after a zonal loss floods Azure SQL

> **Scenario.** A rewards platform's non-zone-redundant cache loses both primary and replica in a zonal incident and returns empty with persistence off; 40,000 RPS of misses then take down Azure SQL for 35 minutes. Do you add persistence, warm-up or load shedding, and how do you prove the database survives a cold cache?

#### Architectural answer

**1. Root cause / core challenge**

Two defects lined up. The first is placement. Learn says an Azure Managed Redis cache with high availability, in a region with zones, spreads its nodes across zones by default. So "non-zone-redundant" means high availability was off, the region has no zones, or this is an older Azure Cache for Redis created before zonal placement became the default. Either way, both nodes shared one fate.

The second defect is the real one. The database was sized for the hit ratio, not for the request rate. At an illustrative 95% hit ratio, Azure SQL sees 2,000 RPS. Cold, it sees all 40,000, which is 20 times its design load. Workers run out, new requests fail with error 10928 (Learn notes it is really the worker limit), and clients retry. That is why the outage lasted 35 minutes, not the few minutes a warm-up needs. As in [Q194](#sa-m04/h-q194-cold-gateway-cache-floods-a-fragile-fare-engine), nothing stood between a cold cache and a fragile origin.

Persistence would not have saved you. Learn says the RDB or AOF file sits on a managed disk mounted to the instance, and the cache rehydrates "when it comes back online". That helps after node failure, not while you wait on a zone. It also requires high availability, and an hourly RDB snapshot can be an hour stale.

To prove it, plot per-minute Redis dependency calls against SQL calls from Application Insights, alongside the SQL metrics `workers_percent` and `sql_instance_cpu_percent`. The SQL line should jump at the moment the cache returned empty.

**2. Production architectural fix**

1. **Shed load in front of the database first.** Cap concurrent cache-miss reads in every pod, sized from what Azure SQL can run: an illustrative 400 safe concurrent requests across 50 pods gives 8 each. Requests that can't get a permit get a degraded answer ("balance updating") or a `503` with `Retry-After`. Coalesce misses per key inside each pod so 1,000 readers of one member cause one query.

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

2. **Make the cache zone redundant.** Deploy Azure Managed Redis with high availability in a region with zones. Learn says it is then zone redundant with no extra configuration, and that you can't turn this off later. Overprovision if the cache already runs hot, because a zone-down cache has less capacity.
3. **Warm up in priority order, then ramp.** After a flush, a throttled job loads a list of the hottest keys first, such as active members' balances. The admission limit starts low and rises over a few minutes, so the database warms its own buffer pool too.
4. **Add persistence only for what it does.** RDB shortens recovery when both nodes fail and come back. It isn't a backup, it can't be imported into another cache, and Learn says it can't be combined with active geo-replication.
5. **Prove it with a game day.** In pre-production, drive production-shaped load with Azure Load Testing, then flush the cache. Chaos Studio Workspaces has a "Flush database" action for Azure Managed Redis. Its "Cache Stampede" template pairs the flush with MySQL and App Service restarts, so build a custom scenario for Azure SQL (its API is in preview, so check the current docs). Pass criteria: no 10928 errors, SQL CPU below an agreed ceiling, p99 within SLO, and the hit ratio above 90% within a set time. Rerun after every capacity change.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Load shedding | The database survives any cold start | Some users see degraded answers for minutes |
| Zone redundancy | A zonal incident no longer empties the cache | High availability costs more, and it can't be undone |
| RDB persistence | Faster warmth after both nodes fail and return | Up to one interval stale, and no geo-replication |
| Scaling Azure SQL for cold load | Simple | You pay all year for a 35-minute event |

#### Follow-up question and quick answer

> **Follow-up:** Why not keep a warm copy in another region with active geo-replication instead?
>
> **Quick answer:** It protects against a regional outage, but you pay for every instance, your application owns the failover, and it can't be combined with persistence. For a zonal risk, zone redundancy plus shedding is the proportionate fix. Add geo-replication only if losing a region is inside your recovery objective.

> 🔗 **Go deeper:** [Cache avalanche](#sd-caching/h-8-failure-mode-3-cache-avalanche) · [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [Proving it with Azure Load Testing and Chaos Studio](#dp-resilience/h-proving-it-metrics-azure-load-testing-and-chaos-studio)

### Q522. A sick cache slower than no cache

> **Scenario.** An airline's fare and seat-map services treat Azure Managed Redis as mandatory; when cache latency rises to 800 ms, every request waits for the cache timeout before reaching the database, and end-to-end latency is worse than with no cache at all. How do you set timeouts and fallbacks so a sick cache fails fast?

#### Architectural answer

**1. Root cause / core challenge**

The cache sits in series on the critical path, so its latency adds to every request instead of replacing database time. Healthy, a hit costs about 1 ms (illustrative). Sick, every request pays up to 800 ms, or the full timeout, and then goes to the database anyway. Without the cache, the request would have cost only the database's time (illustratively 40 ms).

Three defaults make it worse:

- **Long timeouts.** In StackExchange.Redis, `syncTimeout` defaults to 5,000 ms, and `asyncTimeout` defaults to the same value. Nobody chose a budget, so the library's backstop became the budget.
- **Queuing.** The default `BacklogPolicy` queues commands while a connection is down, and they wait until their timeout. The multiplexer pipelines many requests over a few connections, so one slow response delays everything behind it.
- **No memory of failure.** Each request rediscovers that the cache is sick. Synchronous callers also hold threads while they wait, which starves the thread pool (see [Q401](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool)).

To prove it, compare the Redis dependency duration with the total request duration in Application Insights. When latency is bad, the Redis span should account for most of it. Then read the cache's CPU and server-load metrics to find out why Redis itself is slow.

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

1. **Set a latency budget.** Start from the request SLO (illustrative: p99 of 300 ms). Give the cache a few multiples of its healthy p99, for example 50 ms, not 5 seconds.
2. **Enforce the budget at the call site.** StackExchange.Redis commands don't take a `CancellationToken`, so wrap the task with `WaitAsync(budget)`. This stops the wait, not the command, which still completes in the background (the trap in [Q410](#sa-m09/h-q410-whenany-timeouts-that-never-cancel-the-call)). Keep `asyncTimeout` as a backstop of about one second, illustratively. Keep `connectTimeout` at about five seconds, as Learn advises, with `abortConnect=false`.
3. **Add a circuit breaker.** When timeouts pass a failure ratio, the breaker opens and requests skip Redis for the break duration, then a few probe calls test recovery. Polly v8 defaults (a 0.1 ratio, 100 calls minimum, a 30 s window and a 5 s break) are tuned for HTTP. Set your own values.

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

4. **Make sure the bypass can't stampede the database.** With the breaker open, every read becomes a database read. Route them through a per-pod concurrency limiter and per-key coalescing. Add a small in-process cache for seat maps with a few seconds' TTL. Fares already shown are re-priced at booking anyway.
5. **Fail fast while disconnected.** Consider `BacklogPolicy.FailFast`, so commands fail at once instead of queuing until their timeout.
6. **Guardrails.** Alert on Redis p99 against its budget and on breaker state changes. Run a pre-production test that adds latency to the cache path, for example with the Chaos Studio extension for AKS (preview).

**3. Key trade-offs**

- **A tight budget** sends more requests to the database on ordinary blips. Size the database for the miss rate while the breaker is open, not for the normal hit ratio.
- **`WaitAsync`** abandons work without cancelling it. Abandoned commands still use connection capacity until the backstop timeout.
- **A breaker** sees one global state. If only one shard is slow, an open breaker also bypasses the healthy shards. Per-endpoint breakers are possible but add complexity.
- **An in-process fallback cache** is stale per pod. Keep its TTL short, and keep it out of the booking path.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set `syncTimeout` and `asyncTimeout` to 50 ms?
>
> **Quick answer:** Library timeouts are a connection-wide backstop. They apply to every command, including large values and legitimately slower operations, and Learn warns that a command timeout set too small makes the connection look unstable. Enforce the budget per call where you know what the call is worth, and keep the library timeout as the safety net.

> 🔗 **Go deeper:** [Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation) · [Circuit breakers](#sd-resilience/h-circuit-breakers) · [Circuit breaker for a slow odds validator](#sa-m05/h-q236-circuit-breaker-for-a-slow-odds-validator)

### Q523. Random ID probes bypass the cache into Cosmos DB

> **Scenario.** Bots probe a marketplace's product API with 50,000 random IDs a minute; every lookup misses the cache and reaches Cosmos DB, and RU consumption rises sixfold with no new customers. Do you add negative caching, a Bloom filter or edge rate limiting, and what does each cost you?

#### Architectural answer

**1. Root cause / core challenge**

This is cache penetration. A cache only stores what exists, so a key that doesn't exist misses every time. 50,000 probes a minute is about 833 a second, and each one goes straight to Cosmos DB.

The "not found" still costs RUs. Learn quotes 1 RU for a 1 KB point read but gives no figure for a 404, so read `x-ms-request-charge` on those responses. If the API looks products up by ID without the partition key, each probe becomes a cross-partition query, not a 1 KB point read. That would explain a sixfold rise better than the request count alone.

To prove it, use Cosmos DB diagnostic logs: group data-plane requests by status code and sum the request charge per minute. 404s should carry most of the new RUs. Then join the API logs with Front Door access logs to see who is sending them, by socket IP, AS number and JA4 fingerprint.

**2. Production architectural fix**

Work cheapest first, from the edge inward.

```mermaid
flowchart LR
    C["Bot or shopper"] --> AFD["Azure Front Door"]
    AFD --> V{"ID format valid?"}
    V -->|"no"| R400["400, no lookup"]
    V -->|"yes"| BF{"Bloom filter says maybe?"}
    BF -->|"definitely not"| R404["404, no lookup"]
    BF -->|"maybe"| RC["Azure Managed Redis"]
    RC -->|"miss"| CDB["Azure Cosmos DB"]
    CDB -->|"not found"| NEG["Short negative entry"]
```

1. **Validate the ID before any lookup.** Reject anything that fails the format (prefix, length, check digit) with a `400`, at zero RU. Random but well-formed IDs still get through. The durable version is opaque public IDs with a check digit or HMAC, so guessed IDs fail validation.
2. **Rate-limit at the edge.** Front Door WAF rate-limit rules count per socket IP over a one- or five-minute window. Each edge location counts on its own, so a client can get several times the threshold in total. On Premium you can also group by AS number or JA4 fingerprint (preview), and use the Bot Manager 1.1 rule set with a JavaScript challenge for unknown bots. Standard supports custom rules only. Botnets that spread thinly across IP addresses slip under per-IP limits, and shared IP addresses catch real users (see [Q197](#sa-m04/h-q197-rate-limit-keys-behind-cgnat-and-rotating-proxies)).
3. **Put a Bloom filter in front of the cache.** Load every valid product ID into a RedisBloom filter. "Definitely not" returns a `404` without touching Cosmos DB. At a 1% error rate only 1 probe in 100 gets through, a 100-fold cut. Redis documents 9.585 bits per item at 1%, so an illustrative 20 million products need about 24 MB (20,000,000 × 9.585 ÷ 8).
   - **On Azure Managed Redis with Redis 7.4**, you must choose RedisBloom when you create the cache. It isn't offered on Flash Optimized, and it can't be combined with active geo-replication.
   - **The filter is one key**, so it is also a hot key on one shard. Shard it by ID prefix, or keep a copy in each pod.
   - **It must track new products** (see [Q524](#sa-m11/h-q524-nightly-bloom-filter-rejects-products-added-today)).
4. **Cache "not found" briefly** (illustrative: 60 seconds). Against random IDs it barely helps, because each ID is new. It does help with crawlers that keep revisiting delisted products. Bound it, or it becomes [Q525](#sa-m11/h-q525-negative-cache-markers-become-an-eviction-attack).
5. **Make the read itself cheap.** Look products up with a point read on ID plus partition key, never a query. Add an alert on normalised RU consumption so the next rise is caught in minutes, not on the invoice.

**3. Key trade-offs**

| Defence | Stops random IDs? | What it costs you |
|---|---|---|
| ID validation | Only malformed ones, unless IDs are unguessable | Almost nothing. Opaque IDs are a contract change |
| Edge rate limiting | High-volume sources only | Front Door Premium for grouping and bots, plus false positives on shared IP addresses |
| Bloom filter | About 99% at a 1% error rate | Memory, a module chosen at creation, a freshness pipeline and a hot key |
| Negative caching | Repeated probes only | Memory per unique ID, and an eviction risk under attack |

Use all four in layers. If you can afford only one, the Bloom filter is the one that holds when the attacker rotates IP addresses.

#### Follow-up question and quick answer

> **Follow-up:** The bots switch to valid IDs scraped from your sitemap. Now what?
>
> **Quick answer:** That isn't penetration any more. It's scraping, and the cache absorbs it, because valid IDs hit. Let Front Door cache public product responses so those hits never reach the origin. Then treat it as a bot problem: use Bot Manager, JA4 grouping and per-client quotas.

> 🔗 **Go deeper:** [Penetration defence: validate, Bloom-filter, cache the "not found"](#sd-caching/h-penetration-defence-validate-bloom-filter-cache-the-not-found) · [Front Door WAF rate-limit rule](#sd-resilience/h-edge-front-door-waf-rate-limit-rule) · [Bloom filters](#sd-storage-engines/h-11-bloom-filters-a-bouncer-with-a-very-good-memory)

### Q524. Nightly Bloom filter rejects products added today

> **Scenario.** A pharmacy-ordering platform rejects unknown product IDs with a Bloom filter rebuilt every night. Products added during the day return "not found" until the next morning, and support assumes the catalogue sync is broken. What is the design flaw, and how do you keep the filter correct as the catalogue changes?

#### Architectural answer

**1. Root cause / core challenge**

A Bloom filter has no false negatives only for the items it was given. Redis puts it plainly: a negative answer means the item is not in the set. "The set" here is last night's snapshot. The team then used the filter's "definitely not" as the final answer for the live catalogue. Every product created since the rebuild is therefore a guaranteed false negative, and in pharmacy ordering that blocks real orders for real medicines.

Two more defects hide behind it:

- **The rebuild has a race.** If the job reads the catalogue at 01:00 and swaps the filter in at 01:20, anything created in those 20 minutes is missing even from the "fresh" filter.
- **Deletions never leave.** A Bloom filter can't remove an item, so discontinued products stay "maybe" until the next rebuild. That direction is harmless, because the lookup falls through to the database, which says no.

To prove it:

- Join the rejection logs with each product's `CreatedAt`. Every wrongly rejected ID should have been created after the last rebuild watermark.
- Shadow-check a 1% sample of filter rejections against the database. The count of "filter said no, database said yes" is your false-negative rate, and it should be zero.

**2. Production architectural fix**

1. **Mitigate today.** Run a top-up job every minute that adds products created since the last watermark with `BF.MADD`. `BF.ADD` on an existing item is harmless, so replaying a window is safe. For signed-in pharmacy users, who are low-volume and trusted, fall through to the database on a filter "no". Keep the hard reject for anonymous traffic.
2. **Add to the filter on the write path, before the commit.** Errors towards "maybe" are safe, and errors towards "no" are outages. So call `BF.ADD` before the product row commits. If the commit then fails, the filter holds one extra ID, which costs only a database lookup. An outbox or change-feed consumer adds every created product again, to repair anything the write path missed.
3. **Rebuild without a gap.** Record a watermark, then build into a new key. Replay changes since the watermark, then swap the new key in atomically. Under the OSS cluster policy, both keys need the same hash tag, or `RENAME` fails with CROSSSLOT.

```shell
# Nightly rebuild (shape only: check the current docs)
BF.RESERVE {cat}:bf:next 0.001 3000000      # capacity = catalogue x headroom
BF.MADD   {cat}:bf:next P-100001 P-100002 ...  # batches from the snapshot at watermark T0
BF.MADD   {cat}:bf:next ...                    # replay: products created since T0
RENAME    {cat}:bf:next {cat}:bf:products      # atomic swap, same hash slot
```

4. **Size it so it never stacks.** When a filter reaches capacity, Redis adds a sub-filter. Adds stay as fast, but each existence check has to search every layer. Check `BF.INFO` after the rebuild, and alert well before the item count nears capacity.
5. **Know when to use a cuckoo filter.** If delisting is frequent and you want the filter to say "no" straight away, a cuckoo filter supports `CF.DEL`. Redis warns that deleting an item you never added can corrupt the filter and cause false negatives. Adding the same item twice also fills it, and its lowest false-positive rate is about 0.78%. For a product recall, block on the database status, not on any filter.
6. **Guardrails.**
   - Alert if the shadow-check false-negative count is ever above zero.
   - Expose filter age and consumer lag as metrics.
   - Run a synthetic probe that creates a test product and checks it can be ordered within an agreed time (illustrative: 5 seconds).

**3. Key trade-offs**

- **Writing to the filter on create** puts Redis in the product-creation path. If the filter write fails, fail open to the database for that ID rather than blocking the catalogue team.
- **The trusted-user fall-through** costs database reads for those users. It is safe because their volume is small and they are authenticated.
- **Sizing for headroom** costs memory up front. At 0.1%, Redis documents 14.378 bits per item, so 3 million slots take about 5.4 MB, which is trivial next to a blocked order.
- **A cuckoo filter** buys deletes, at the price of fill-up failures and a corruption risk. Choose it only if stale "maybe" answers really hurt.

#### Follow-up question and quick answer

> **Follow-up:** Why not just rebuild the filter every five minutes?
>
> **Quick answer:** It shrinks the window but never closes it, and every rebuild costs a full catalogue scan plus Redis CPU. The race at the swap is still there too. Adding on the write path makes freshness event-driven. The nightly rebuild then only clears deletions and resets the sizing.

> 🔗 **Go deeper:** [Bloom filters](#sd-storage-engines/h-11-bloom-filters-a-bouncer-with-a-very-good-memory) · [Cache penetration](#sd-caching/h-7-failure-mode-2-cache-penetration) · [Keeping the cache consistent with the database](#sd-caching/h-12-keeping-the-cache-consistent-with-the-database)

### Q525. Negative cache markers become an eviction attack

> **Scenario.** A classifieds site caches empty search results to stop penetration, and attackers now send millions of unique nonsense queries. Memory fills with "no results" markers, real listings are evicted, and the hit ratio falls from 90% to 35%. How do you keep negative caching without turning it into an eviction attack?

#### Architectural answer

**1. Root cause / core challenge**

The attacker controls how many keys you create. Each new raw query string becomes a new "no results" key. Learn puts per-key overhead at about 50 to 100 bytes, before the key name and the TTL bookkeeping, so millions of markers soon take real memory.

Eviction then works against you. Under an LRU policy, a marker written a second ago is the most recently used key in the cache. A listing last read ten minutes ago looks colder, so the listing is evicted, not the junk. The markers are also worthless: a unique nonsense query is never asked again, so caching it saves nothing. Negative caching pays only for queries that repeat.

The arithmetic shows the damage. Misses rose from 10% to 65%, so the search backend now carries 6.5 times its normal load from real users alone.

To prove it:

- Watch `evicted_keys` and the hit ratio in `INFO stats`, alongside the Azure Managed Redis evicted-keys and Used Memory Percentage metrics.
- Sample the keyspace with `SCAN` and `MEMORY USAGE`, grouping by key prefix.
- Add an application metric for negative-marker hits. Near zero means the markers buy nothing.

**2. Production architectural fix**

1. **Never cache what fails validation.** Normalise first: lowercase, trim, collapse spaces, sort filters, drop unknown parameters and cap the length. Reject nonsense (too long, no letters, forbidden characters) with a `400`, and cache nothing for it. Key the cache on a hash of the normalised query, so key size is fixed. Normalising also merges near-duplicates, the trick from [Q483](#sa-m10/h-q483-random-query-parameters-bust-the-output-cache).
2. **Admit negatives only when they repeat.** Cache "no results" only after the normalised query has been seen at least twice in a window. Count with a fixed-size count-min sketch, either in process or with `CMS.INCRBY` from RedisBloom, so the counter can't grow without limit. Unique junk is never stored. Real empty searches, such as a newly announced model nobody has listed yet, still get cached.
3. **Take negatives out of the listings' memory.** Azure Managed Redis supports one database per instance, and `SELECT` is disabled, so there is no logical database to separate them in. Instead:
   - Keep negatives in a size-capped in-process cache in each pod, so they never reach Redis.
   - Or put them in a small separate cache whose size is the memory budget.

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

4. **Pick an eviction policy that protects listings.** The Azure Managed Redis default is `volatile-lru`. If negatives must stay in Redis, give them much shorter TTLs and use `volatile-ttl`, so they are evicted first. Alternatively, use `allkeys-lfu`, so frequently read listings outlast one-hit keys. LFU helps, but it doesn't cap memory. The CLI exposes `--eviction-policy` on `az redisenterprise database update`; the command is in preview, so check the current docs.
5. **Limit per client.** Add a Front Door WAF rate-limit rule on the search path, and a partitioned rate limiter in ASP.NET Core keyed by user or IP address. Treat shared IP addresses with care (see [Q197](#sa-m04/h-q197-rate-limit-keys-behind-cgnat-and-rotating-proxies)).
6. **Guardrails.** Alert on any evictions in the listings keyspace and on the share of memory held by negatives. Track unique normalised queries per minute, and set an SLO on the hit ratio.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Admission after two sightings | Junk is never stored | The first repeat still reaches search, and the sketch overcounts a little |
| In-process negatives | Redis memory is untouched | Each pod learns on its own, and memory grows with pod count |
| Separate small cache | A hard budget shared by all pods | Another instance to pay for and run |
| `volatile-ttl` or `allkeys-lfu` | Listings survive floods | Needs TTL discipline, and neither one bounds memory |
| Strict validation | Cheapest filter | Some odd but genuine queries get rejected |

#### Follow-up question and quick answer

> **Follow-up:** Why not store negatives in a fixed-size Bloom filter of "known empty" queries? Memory would be constant.
>
> **Quick answer:** Because its false positive hides real results. A query that does have listings would show "no results" until the filter rotates. The asymmetry runs the wrong way: a filter is safe for "definitely not valid", never for "definitely empty".

> 🔗 **Go deeper:** [Penetration defence: validate, Bloom-filter, cache the "not found"](#sd-caching/h-penetration-defence-validate-bloom-filter-cache-the-not-found) · [Bot defence basics](#sd-resilience/h-bot-defence-basics) · [Sizing the cache](#sd-caching/h-13-sizing-how-big-should-the-cache-be)

## Write strategies, invalidation and in-process L1 caches (Q526–Q534)

### Q526. Cache-aside race that oversells stock

> **Scenario.** An online retailer's stock service uses cache-aside: it updates Azure SQL, then deletes the Redis key. Under load, about one product in 20,000 shows stale stock for the full 30-minute TTL, and orders oversell. Walk through the read-write race that causes it, and show how you close it.

#### Architectural answer

**1. Root cause / core challenge**

The team followed the order Learn's Cache-Aside pattern recommends: update the data store, then remove the cached item. That order closes the delete-first race. It does not close the slow-reader race, and Learn says plainly that cache-aside doesn't guarantee consistency.

1. A reader misses, because the key expired or was evicted.
2. It reads stock 5 from Azure SQL.
3. Before it writes back, it stalls: a GC pause, a queued thread-pool continuation, or a retry.
4. A writer commits stock 0 and deletes the key. There is nothing to delete yet.
5. The reader wakes up and sets stock 5 with a 30-minute TTL.

Nothing ever deletes the key again, so it stays wrong until it expires. If cache fills read from a lagging readable replica, the window widens to the replica lag. One in 20,000 fits: rare, load-dependent and hard to reproduce.

The oversell is a second, separate design flaw: checkout trusted a cached number. A cache can only ever be a hint about stock.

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

- Log the row version with every cache SET and DEL.
- A sampler compares cached and database versions for a random set of SKUs every minute.
- For each mismatch, the traces show a SET whose source read started before the DEL.

**2. Production architectural fix**

1. **Take stock off the cache's critical path.** Checkout decrements in Azure SQL with `UPDATE ... SET Qty = Qty - @n WHERE Sku = @sku AND Qty >= @n`. If no row is updated, the item is out of stock. Oversell is now impossible whatever the cache says. Cut the display TTL for stock to something like 30–60 seconds (illustrative), with jitter.
2. **Version every cached value.** Add a `rowversion` column, which Learn describes as an automatically incrementing number, unique within the database. Read it with the quantity.
3. **Make writes conditional.** Never SET blindly. Use a Lua script, which Redis runs atomically, that writes only if the incoming version is newer than the stored one.
4. **Have the writer publish, not just delete.** After commit, the writer sets the committed quantity at version 901. The stalled reader's version-900 SET is then rejected. A bare DEL cannot do this, because a missing key accepts any version.
5. **Belt and braces.** Fill from the primary, not a replica. A reader that stalls past a read-to-set timeout discards its value.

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

Comparing hex strings avoids Lua's floating-point numbers, which lose precision on large integers.

6. **Guardrails.** Alert on any sampler mismatch older than one TTL. Treat the count of conditional-decrement rejections as the "would have oversold" metric. Add a chaos test that injects a delay between read and SET.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Delayed double delete | Trivial to add | Probabilistic: a reader stalled longer than the delay still wins |
| Versioned compare-and-set | Deterministic, no locks | Schema change, a script on every write, and tests for it |
| Short TTL only | No code | More database reads, and staleness shrinks but never ends |
| Conditional decrement in SQL | Oversell impossible | Hot rows on sale items. Needs short transactions, see [Q460](#sa-m10/h-q460-anti-cheat-call-inside-a-transaction-drains-the-pool) |

#### Follow-up question and quick answer

> **Follow-up:** Why not take a distributed lock on the key while you read and refill?
>
> **Quick answer:** A lock adds a round trip to every miss and a new failure mode. It also has the same flaw: a holder paused past its lease writes late, unless every write carries a fencing token. That token is the version, so use the version directly and skip the lock.

> 🔗 **Go deeper:** [Versioned set: never let an old value overwrite a newer one](#sd-caching/h-versioned-set-never-let-an-old-value-overwrite-a-newer-one) · [Drop stock: a strongly consistent conditional decrement in Azure SQL](#sd-consistency/h-drop-stock-a-strongly-consistent-conditional-decrement-in-azure-sql) · [Flash-sale checkout](#sd-case-flash-sale)

### Q527. Write-through dual write shows unsaved tariffs

> **Scenario.** A telecom's plan-catalogue service writes through to Redis and Azure SQL in application code. When the SQL write times out after the Redis write succeeded, customers see a tariff that was never saved, and reconciliation finds 300 mismatches a week. Why is this a dual write, and how do you redesign it?

#### Architectural answer

**1. Root cause / core challenge**

Two systems take two separate writes, and no transaction spans them. The code writes Redis first, so the cache can hold a value that the system of record never accepted. Three failure modes produce the 300 mismatches:

- **Cache ahead of the database.** Redis succeeds and SQL fails, so customers see a tariff that doesn't exist.
- **The timeout is ambiguous.** A client-side SQL timeout doesn't tell you whether the command rolled back or committed. If the code "compensates" by restoring the old Redis value, and SQL had in fact committed, you get the mirror-image mismatch.
- **Concurrent edits interleave.** Admin A writes Redis, B writes Redis, B commits, then A commits. Redis now holds B's tariff and SQL holds A's.

Learn's write-through reference architecture for Azure Managed Redis and Azure SQL names the rule this code breaks: don't write a value to Redis as if it were committed when the SQL write fails. It also states that the pattern doesn't provide atomic distributed transactions across the two stores. This is the same trap as [Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders), with a cache in place of a broker.

How to prove it:

- Have reconciliation classify each mismatch: cache-only value, older cache version, or newer cache version.
- Join the cache-only cases to SQL dependency failures in Application Insights by operation ID. Expect most of them to sit on timeouts.

**2. Production architectural fix**

1. **Mitigate today.** Reverse the order, and stop writing values. Commit to SQL, then delete the key, and let the next read reload it. On any SQL error or timeout, delete the key and never restore an "old" value. Shorten the tariff TTL as the backstop.
2. **Make SQL the only commit authority, with an outbox.** In one transaction:
   - write the tariff, whose `rowversion` becomes the version;
   - store the request's idempotency key;
   - add an outbox row: "refresh tariff X at version V".
3. **Update the cache after commit, with a version check.** Write the tariff to Redis with a compare-and-set that accepts only newer versions, as in Q526. Then mark the outbox row done.
4. **If Redis fails, repair.** Leave the outbox row pending, and let a repair worker retry it idempotently. The API returns `202 Accepted` or a retryable error, as the reference architecture suggests, never a normal success.
5. **Resolve ambiguous timeouts with the idempotency key.** The client retries with the same key. If the first attempt committed, the server finds the key and returns the stored result instead of writing twice ([Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit)).
6. **Alternative feed.** Instead of your own outbox, the Azure Functions SQL trigger reads SQL change tracking. Learn notes that it batches several changes to one row into a single change. That suits a cache, which only needs the latest state, but the versioned write is still required.
7. **Guardrails.**
   - Give only the write path's identity write access to the tariff tables.
   - Keep reconciliation as a continuous sampler with an alert at more than zero mismatches older than one TTL.
   - Alert on the age of the oldest pending outbox row.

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

- **Delete after commit** is the simplest fix. The cost is a miss on the next read, and the Q526 race remains unless you version the fill.
- **Outbox plus versioned write-through** gives read-after-write freshness. The cost is a table, a worker and a pending state that clients must understand.
- **Change tracking** removes outbox code but adds polling delay (the trigger's default polling interval is 1,000 ms) and another component to run.
- **Two-phase commit across SQL and Redis** isn't available. Don't design as if it were.

#### Follow-up question and quick answer

> **Follow-up:** After the redesign, an operator fixes a tariff directly in SQL with a script. What happens to the cache?
>
> **Quick answer:** Nothing writes the outbox, so the cache serves the old tariff until the TTL expires. That is why a TTL backstop and a change-tracking or CDC feed exist alongside the outbox. Better still, ban direct writes and route fixes through the same command path, so the outbox and audit trail are always written.

> 🔗 **Go deeper:** [The transactional outbox: the dual-write trap](#services-resilience/h-the-transactional-outbox-the-dual-write-trap) · [Keeping the cache consistent with the database](#sd-caching/h-12-keeping-the-cache-consistent-with-the-database) · [Two systems, one promise](#messaging-outbox/h-two-systems-one-promise)

### Q528. Write-behind inventory and the real-money line

> **Scenario.** A mobile game's architects want write-behind for player inventory, buffering changes in Azure Managed Redis and flushing to Azure SQL every 30 seconds, but some items cost real money. Which state may be written behind, what is the loss window on failover, and where do you draw the line?

#### Architectural answer

**1. Root cause / core challenge**

Write-behind makes Redis the only copy of a change until the flush commits. So the question is less "is Redis reliable?" and more "what is the age of the oldest unflushed change, and what happens to it in each failure?"

- **Replica failover.** Learn's reliability guide says Azure Managed Redis replicates shards asynchronously. In a zone failure, data not yet replicated may be lost, and that loss is "typically measured in seconds". Buffered changes inside that lag vanish.
- **Losing both primary and replica.** Persistence requires high availability. AOF is logged once per second, and RDB runs every 1, 6 or 12 hours. With persistence off, the whole unflushed buffer is gone. Learn also says persistence can't be combined with active geo-replication.
- **Flusher bugs.** A flusher that pops a batch and crashes before commit loses it. One that commits and crashes before acknowledging writes it twice.
- **Backlog.** The real loss window is not 30 seconds. It is the flush interval plus the flush backlog plus the replication lag. If SQL throttles and the backlog reaches 5 minutes (illustrative), a cache loss costs 5 minutes of player progress.

For paid items, each lost change is a customer who paid and received nothing: support tickets, refunds and chargebacks, and possibly consumer-protection and accounting obligations (confirm these with legal).

**2. Production architectural fix**

1. **Draw the line by money and obligation, not by data type.**

```mermaid
flowchart TD
    A["Inventory change"] --> B{"Bought with real money<br/>or convertible to it?"}
    B -->|"Yes"| C["Synchronous SQL transaction<br/>with receipt ID, then cache"]
    B -->|"No"| D{"Would losing it need<br/>a refund or an apology?"}
    D -->|"Yes"| E["Durable log first<br/>Event Hubs or outbox"]
    D -->|"No"| F["Write-behind via Redis<br/>flushed every 30 s"]
    C --> G["Azure SQL Database"]
    E --> G
    F --> G
```

2. **Paid path: synchronous.**
   - Purchases, premium currency, paid grants, player-to-player trades and anything sellable for premium currency go straight to SQL in one short transaction.
   - Put a unique constraint on the store receipt or transaction ID, so a replayed receipt can't grant twice.
   - Update the cache only after commit.
   - A purchase is rare compared with an inventory read, so a few milliseconds of SQL per purchase costs nothing noticeable.
3. **Earned but valued state: durable log, not memory.**
   - Earned drops, crafting results and soft currency that can't be bought go to an append-only durable log such as Event Hubs, keyed by player ID so each player's events stay ordered ([Q299](#sa-m06/h-q299-ordered-inventory-events-and-failover-for-two-million-players)).
   - A consumer upserts SQL idempotently with a per-player sequence number.
   - You keep batching efficiency without making memory the only copy.
4. **Cosmetic and recomputable state: write-behind is fine.** Loadouts, last position, tutorial flags and UI settings can be written behind.
   - Buffer as a Redis Stream per shard.
   - The flusher reads with a consumer group and acknowledges with `XACK` only after the SQL commit.
   - Upserts are conditional on version, so replays are harmless.
5. **Measure the real loss window.**
   - Emit the age of the oldest unflushed change as a metric. That is your actual RPO for this tier.
   - Alert when it exceeds an agreed bound, and shed or slow non-essential writes when the backlog grows.
6. **Choose cache resilience to match.** Use zone redundancy, and AOF if the written-behind tier must survive losing both nodes. Accept the throughput cost Learn describes for AOF, and remember that AOF rules out active geo-replication.

**3. Key trade-offs**

| Tier | Write latency | Worst-case loss | Cost |
|---|---|---|---|
| Synchronous SQL | Highest | None once acknowledged | SQL capacity sized for purchase peaks |
| Durable log | Low | None once the event is accepted | Another service, plus ordering and idempotency work |
| Redis write-behind | Lowest | Flush interval plus backlog plus replication lag | Must be declared in the product's terms |

If premium currency can buy everything, almost nothing is cosmetic. Revisit the classification whenever the economy changes.

#### Follow-up question and quick answer

> **Follow-up:** Azure SQL is down for 10 minutes during a sale. Do you stop selling items?
>
> **Quick answer:** You stop granting them, not taking them. Record the verified receipt in a durable queue with its idempotency key, show "purchase pending", and grant it when SQL returns. The store's receipt is the proof of purchase, so nothing is lost and nothing is granted twice.

> 🔗 **Go deeper:** [The five caching patterns](#sd-caching/h-3-the-five-caching-patterns) · [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless) · [Azure Managed Redis: fast, and only as consistent as you design it](#sd-consistency/h-azure-managed-redis-fast-and-only-as-consistent-as-you-design-it)

### Q529. Out-of-order change feed updates leave availability stale

> **Scenario.** A hotel-booking platform refreshes its availability cache from Cosmos DB change feed events, writing each event's value into Redis. During a burst, events for the same room are processed out of order across workers, and the cache ends up older than the database. How do you make event-driven cache updates order-safe?

#### Architectural answer

**1. Root cause / core challenge**

The change feed itself is ordered where it matters. Learn says items come in order of modification time, guaranteed per partition key, with no guaranteed order across partition key values. The change feed processor gives each lease to one instance at a time. The disorder is therefore introduced downstream, or by the data model. Combined with an unconditional SET, whichever write arrives last wins, whether or not it is the newest.

The usual causes:

- **Fan-out inside the delegate.** `Task.WhenAll` or `Parallel.ForEach` over a batch, or forwarding events to a queue read by competing consumers, runs two updates for one room in parallel.
- **The room isn't one partition key.** If availability is keyed by date, or each room-night is its own item under different keys, "the same room" has no order across those keys.
- **Zombie workers.** A worker pauses past lease expiry (60 seconds by default), and another instance takes the lease and replays from the checkpoint. The first worker then wakes up and writes its stale batch.
- **Early checkpoints.** Learn warns that unawaited async work in the delegate can be checkpointed before it finishes.
- **Side retries.** A retry queue for failed Redis writes replays old values after newer ones have landed.

To prove it, log the room, document version, lease token and instance name with every Redis write. A sampler finds keys whose cached version is behind Cosmos DB, and lease acquire and release notifications show handovers during the burst.

**2. Production architectural fix**

1. **Make the write order-independent.** Store a version with each cached value, and write through a Lua compare-and-set that accepts only newer versions (the script in Q526). Order then stops mattering, and duplicates from at-least-once replay become harmless.
2. **Choose a version that is really monotonic per item.** Learn describes `_lsn` as a batch ID that many items can share, and `_ts` is in epoch seconds, so two writes in one second tie. Add an application `version` field that increments on every write, guarded by an `_etag` optimistic-concurrency check so two writers can't both write version 8.
3. **Keep per-room order in the pipeline anyway.** In the delegate, group the batch by room. Process rooms in parallel, but each room's changes in sequence, and await everything before returning. If you must fan out to Service Bus, use sessions with `SessionId` set to the room ID.
4. **Or invalidate instead of set.** Deleting the key on every event makes order irrelevant for content, at the cost of a point read on the next miss and the fill race from Q526. Use set-if-newer for hot rooms and delete for the long tail.
5. **Handle deletes.** Latest version mode doesn't capture deletes, so removed rooms or expired holds linger in the cache. Either soft-delete with a flag and a TTL, or read in all versions and deletes mode, which needs continuous backup.
6. **Guardrails.**
   - Write failed changes to an errored-change store, as Learn recommends, instead of retrying out of band.
   - Watch the change feed estimator for lag.
   - Keep a TTL backstop on availability, short enough to bound the damage.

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

- **Versioned set** is robust to every reorder source. It costs a schema field and a script on every write.
- **Per-room sequencing** reduces parallelism for hot rooms. A burst on one popular room is serialised, which is the whale problem from [Q251](#sa-m06/h-q251-whale-customer-serialised-on-one-session).
- **Invalidate-only** is simplest. The cost is extra Cosmos DB reads after every change, which matters during exactly the bursts that caused this.
- **Repartitioning** so each room has one key fixes the model but needs a migration. Do it only if room-level order matters elsewhere too.

#### Follow-up question and quick answer

> **Follow-up:** The account adds a second write region. Does your version scheme still hold?
>
> **Quick answer:** Change feed then follows the conflict-resolved timestamp, `crts`, and in latest version mode a change can be dropped if a newer one arrived from another region. The cache converges as long as you only ever accept the higher version. But the version must survive conflict resolution, so make it the path of a custom last-writer-wins conflict policy, or avoid concurrent writes to one room from two regions.

> 🔗 **Go deeper:** [A safety net: make consumers tolerant of disorder](#messaging-delivery/h-a-safety-net-make-consumers-tolerant-of-disorder) · [Why a key gives you ordering](#messaging-delivery/h-why-a-key-gives-you-ordering) · [Versioned set: never let an old value overwrite a newer one](#sd-caching/h-versioned-set-never-let-an-old-value-overwrite-a-newer-one)

### Q530. Bulk repricing floods invalidation and the database

> **Scenario.** A wholesaler reprices 2 million SKUs in one batch, and its event-driven invalidation publishes 2 million delete events. The hit ratio drops to zero, the database is swamped for 40 minutes and the invalidation queue lags further behind. How do you redesign invalidation for bulk changes?

#### Architectural answer

**1. Root cause / core challenge**

Per-key invalidation costs work in proportion to the size of the change. That is fine for one edit and ruinous for a batch.

- **The queue becomes the bottleneck.** At an illustrative 1,000 deletes a second, 2 million events take about 33 minutes to drain. During that time some SKUs show new prices and others old ones. Mixed prices for 40 minutes are themselves a correctness bug.
- **Every delete makes a miss.** Every catalogue read soon misses, and hot SKUs miss on dozens of instances at once. Each cache-miss fill becomes a single-row query, so the database receives up to 2 million random point reads plus a stampede on the hot ones.
- **Feedback loop.** A slow database slows fills, and slow fills keep the hit ratio low. If the invalidation consumer re-reads prices or shares the database, it slows too, so the lag grows.

How to prove it: overlay queue depth and oldest-message age, cache misses a second, hit ratio and database CPU or log rate on one timeline from the batch start. The miss curve should follow the delete curve.

**2. Production architectural fix**

1. **Mitigate.**
   - Purge the remaining backlog: one logical invalidation, below, replaces it.
   - Cap concurrent cache fills per instance with a bulkhead.
   - Turn on request coalescing. `HybridCache` lets only one caller per key, per instance, run the factory.
   - Serve the stale value while one caller refreshes.
2. **Invalidate by generation, not by key.**
   - The batch publishes a new price-list version N+1 in SQL.
   - Price keys embed it: `price:v{N}:{sku}`.
   - One small key, `price:current`, holds N. Instances cache that pointer in memory and refresh it within seconds or on a single event.
   - Flipping the pointer invalidates all 2 million entries with one write. Old-generation keys simply age out on their TTL.
   - This is the mechanism `HybridCache`'s `RemoveByTagAsync` uses. Learn calls it a logical "ignore anything created before this point" rule, not a physical delete. Learn also notes that other servers' in-memory copies aren't affected, so the in-process layer must also watch the pointer.
3. **Pre-warm before you flip, so there is no cold cliff.**
   - A warm-up job reads new prices set-wise, say 10,000 SKUs per query (illustrative). That is 200 queries instead of 2 million point reads.
   - It writes them into `price:v{N+1}:*` with pipelined batches at a throttled rate.
   - Only then does it flip the pointer, so the hit ratio never drops.
   - Size memory for both generations during the overlap: 2 million × 300 bytes is about 600 MB (illustrative).
4. **Separate bulk from interactive changes.**
   - Single-SKU edits keep per-key events, with versioned set-if-newer.
   - Batches emit one "price list published" event.
   - The event pipeline coalesces, so if more than a threshold of keys change within a window, it switches to bulk mode automatically.
5. **Guardrails.**
   - Rate-limit invalidation consumers.
   - Alert on queue age and on the hit ratio by key prefix.
   - Run a load test that replays a 2-million-SKU reprice before each peak season.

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
| Generation flip | One write invalidates everything, consistently | Invalidates unchanged SKUs too, and needs double memory during the overlap |
| Pre-warm then flip | No hit-ratio cliff | A warm-up job, and a delay before new prices go live |
| Per-key events | Precise | Scales with batch size. Keep them for small changes |
| Refresh-ahead for hot SKUs only | Protects the head cheaply | The long tail still misses once |

#### Follow-up question and quick answer

> **Follow-up:** Only 300,000 of the 2 million SKUs actually changed price. Isn't flipping the whole generation wasteful?
>
> **Quick answer:** Somewhat, but the pre-warm reads all 2 million in a few hundred set-based queries, which costs far less than 300,000 random misses. If waste matters, scope generations by category or supplier, so a batch flips only the segments it touched. The in-memory version of this problem, where an eviction reaches only one instance, is [Q482](#sa-m10/h-q482-price-evictions-reach-only-one-instance).

> 🔗 **Go deeper:** [Invalidation: the hard part](#sd-caching/h-5-invalidation-the-hard-part) · [The cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd) · [.NET: HybridCache as the default](#sd-caching/h-net-hybridcache-as-the-default)

### Q531. Regulated tariff freshness beyond CDC lag

> **Scenario.** A regulated energy supplier must show the tariff in force within 60 seconds of a change, but its CDC-driven invalidation from Azure SQL lags 6 to 12 minutes during nightly loads. Do you shorten TTLs, invalidate synchronously or change the read path for tariffs, and how do you evidence compliance to the regulator?

#### Architectural answer

**1. Root cause / core challenge**

A legal freshness promise was hung on a best-effort pipeline. In Azure SQL Database, the CDC scheduler runs the capture scan every 20 seconds, and you can't change that frequency. Learn is explicit that "No Service Level Agreement (SLA) is provided for when changes are populated to the change tables". The scan reads the transaction log in order. During the nightly load, millions of load rows, plus a before-image for every update, sit in the log ahead of a two-row tariff change. Then the consumer that turns change rows into cache deletes adds its own lag. So the 60-second promise depends on how big an unrelated batch job is.

To prove it:

- `sys.dm_cdc_log_scan_sessions` shows a latency column climbing during the load window.
- `cdc.lsn_time_mapping` gives the commit time of each tariff change.
- Join that commit time to the time the invalidation fired and to the first response that served the new tariff. The gap matches the 6–12 minutes.

**2. Production architectural fix**

1. **Mitigate tonight.** Take tariffs off the CDC path. Cap tariff cache entries at a TTL well under 60 seconds (illustrative: 20 s), filled from the primary, not from a replica or a CDC-fed read model. Tariffs are a small reference set, so the extra database reads are trivial.
2. **Change the read path: a version check.** Keep a one-row `TariffVersion` per region and bump it in the same transaction that publishes the tariff. Each request reads the version with a primary-key lookup, and the cache key carries the version. A new tariff therefore means a new key, and nothing needs invalidating. Memoise the version per pod for a few seconds (illustrative: 5 s) to bound load. Worst-case staleness is then that memo interval, whatever CDC is doing.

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

3. **Use effective dating.** Most tariff changes are scheduled. Store `EffectiveFrom` and cache the whole schedule, so the tariff in force is chosen by the clock at request time. A change planned for midnight is then correct at midnight with no invalidation at all.
4. **Add synchronous invalidation as an accelerator, not the guarantee.** After commit, the low-volume publishing service also deletes the old Redis keys. If that call fails, the version check still holds the line.
5. **Leave CDC for analytics and search,** which tolerate minutes.
6. **Evidence for the regulator.**
   - Define the SLI as the time from tariff commit to the first response that serves the new version, across every pod and region.
   - Stamp the tariff version on every quote response and in Application Insights.
   - After each publish, a synthetic probe polls every pod until all of them report the new version, then records the convergence time against the commit time from an audit table.
   - Alert at 45 seconds. Keep per-change results in immutable storage as the audit trail, and report the worst case, not the average.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Short TTL only | Simple, and works today | Staleness up to the TTL; more DB reads; gives no per-change evidence |
| Version-keyed cache | Bound set by the memo interval, provable per change | A DB read per pod every few seconds; old versions linger until they expire |
| Effective dating | Scheduled changes are exact at the boundary | Needs clock discipline, and doesn't cover urgent unscheduled changes |
| Synchronous invalidation | Fastest convergence | A dual write that can fail silently, so it can't stand alone |
| Faster CDC (scale up, move loads) | No app change | Still no SLA, so it can't evidence compliance |

#### Follow-up question and quick answer

> **Follow-up:** Isn't reading the database for a version on every request exactly what the cache was meant to avoid?
>
> **Quick answer:** The expensive part was building and pricing the tariff, not one primary-key lookup. With a 5-second memo per pod, 40 pods make about 8 version reads a second (illustrative), and that buys a staleness bound you can prove to a regulator per change. A cache you can't evidence is a liability in a regulated path.

> 🔗 **Go deeper:** [Keeping the cache consistent with the database](#sd-caching/h-12-keeping-the-cache-consistent-with-the-database) · [Versioned set: never let an old value overwrite a newer one](#sd-caching/h-versioned-set-never-let-an-old-value-overwrite-a-newer-one) · [Q482](#sa-m10/h-q482-price-evictions-reach-only-one-instance)

### Q532. Missed pub/sub invalidation strands 150 L1 caches

> **Scenario.** A SaaS feature-flag service keeps an in-process L1 cache on 150 pods and invalidates it with Redis pub/sub. After a brief network blip, a few pods serve a disabled flag for hours, and one tenant sees a withdrawn feature. Why was the message never delivered, and how do you make L1 invalidation reliable?

#### Architectural answer

**1. Root cause / core challenge**

Redis pub/sub promises much less than the design assumed. The Redis docs say it has at-most-once delivery semantics: "If the subscriber is unable to handle the message (for example, due to an error or a network disconnect) the message is forever lost." Nothing is stored for a subscriber that is away.

During the blip, a few pods' subscription connections dropped. The flag change was published inside that gap. When the client reconnected and resubscribed, there was nothing to replay. Those pods' L1 entries had a long TTL, or none, so nothing else corrected them for hours.

Moving the L1 to `HybridCache` would not fix this by itself. Learn notes that removing by key or tag clears the local server and the distributed store, but "the in-memory cache in other servers isn't affected".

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

To prove it, line up the StackExchange.Redis `ConnectionFailed` and `ConnectionRestored` events on the affected pods with the flag change's publish time. Then expose each pod's flag-set version on a debug endpoint and count the pods per version.

**2. Production architectural fix**

1. **Mitigate.** Clear L1 on every pod now, for example with a rolling restart or an admin endpoint. Cap flag entries in L1 at a short TTL (illustrative: 30 s) so the worst case is bounded while you build the real fix.
2. **Flush on disconnect.** The Redis client-side caching guidance says to flush the local cache when the invalidation connection is lost, and to ping that connection periodically, closing it and flushing if pings stop coming back. On `ConnectionFailed`, stop trusting L1 and read through to Redis. On `ConnectionRestored`, clear L1.
3. **Add a version poll as the guarantee.** The flag store bumps a monotonic version on every change. Each pod polls that version every few seconds, and reloads when it moves. 150 pods polling every 5 s is 30 cheap reads a second. Pub/sub becomes the fast path and the poll becomes the bound. This is the same idea as the version check in [Q531](#sa-m11/h-q531-regulated-tariff-freshness-beyond-cdc-lag).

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

4. **If you need ordered, replayable changes, use a durable log.** Redis Streams persist messages. For a broadcast, each pod reads with its own last-seen ID, not through a shared consumer group, because a consumer group shares messages out between consumers. If the stream has been trimmed past a pod's ID, the pod does a full reload. Alternatively, use Azure App Configuration feature flags. Its refresh is request-driven, with a default refresh interval of 30 seconds. An idle pod doesn't refresh, but it isn't serving anyone either.
5. **Make withdrawal fail safe.** A tenant-entitlement "off" is a commercial or legal decision, not a UI toggle. Evaluate those flags against a short-TTL source and default to off on doubt.
6. **Guardrails.** Alert when flag-version skew across pods lasts longer than two poll intervals. In pre-production, cut one pod's network during a publish and assert it converges within the bound.

**3. Key trade-offs**

- **Version polling** adds steady, small load and a few seconds of staleness, but it can't miss a change.
- **Streams** give replay and ordering, at the cost of trimming policy, per-pod offsets and more code.
- **App Configuration** removes custom plumbing but adds a dependency, and its refresh interval sets your floor.
- **Short L1 TTLs** raise Redis traffic in proportion to the number of pods. Keep them for flags that matter, not for everything.

#### Follow-up question and quick answer

> **Follow-up:** Why not use Redis's built-in client-side caching with `CLIENT TRACKING` and let the server send invalidations?
>
> **Quick answer:** It automates which keys to invalidate, but it has the same hole: the Redis docs tell you to flush the local cache when the invalidation connection is lost, and to ping that connection. It also depends on client-library and service support, so check both before you rely on it. You still want the version poll as the bound.

> 🔗 **Go deeper:** [At-most-once: ack first](#messaging-delivery/h-at-most-once-ack-first) · [Invalidation: the hard part](#sd-caching/h-5-invalidation-the-hard-part) · [Q482](#sa-m10/h-q482-price-evictions-reach-only-one-instance)

### Q533. Shared mutable L1 entry leaks member prices

> **Scenario.** A retail pricing API's in-memory L1 cache hands the same object to every request. A promotion handler applies a member discount by modifying the cached price list, and non-members on that pod see member prices for minutes. What is the root cause, and how do you make L1 entries safe to share?

#### Architectural answer

**1. Root cause / core challenge**

An in-process cache is shared memory, not a store of copies. Learn says it plainly for `IMemoryCache`: "The cache stores references to objects, not copies. If code changes an object after reading it from the cache, every caller that reads that entry sees the change."

The promotion handler read the price list and wrote the discounted prices back into the same instance. Every later request on that pod, whether from a member or not, read the mutated list until the entry expired. Only one pod was affected because each pod has its own L1.

There are two second-order risks:

- **Discounts compound.** Two member requests can apply the discount twice.
- **The object isn't thread-safe.** Concurrent writes to a `List<T>` can tear reads, so you can see prices that are half updated.

`HybridCache` would have hidden the bug by default. Learn explains that it keeps the `IDistributedCache` behaviour of giving each caller a separate deserialised instance. It reuses instances only when the type is `sealed` and marked `[ImmutableObject(true)]`. If someone adds those markers to a type that isn't really immutable, the bug comes back.

To prove it:

- Write a unit test that reads the entry twice and asserts `ReferenceEquals` is true.
- Write a test that sends a member request, then a non-member request, to the same instance, and asserts the non-member price is unchanged. Today it fails.
- Search the code for writes to any object that came out of the cache.

**2. Production architectural fix**

1. **Mitigate.** Evict the entry, or restart the affected pods. Hotfix the handler so it computes a discounted copy instead of editing in place.
2. **Make pricing a pure function.** The cached list is input only. Member pricing returns a new result for each request.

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

3. **Make the types deeply immutable.**
   - Use `sealed record` types with `init`-only members.
   - Use `ImmutableArray<T>` or `FrozenDictionary<TKey,TValue>` for collections, never `List<T>` or arrays.
   - A record is only shallowly immutable. A `List<T>` property inside a record can still be changed.
   - Once that is true, mark the types `sealed` and `[ImmutableObject(true)]` so `HybridCache` can safely reuse instances.
4. **Use copy-on-read where you can't refactor yet.** Put a typed wrapper at the cache boundary that clones on every get, or use `HybridCache`'s default per-call deserialisation. It costs allocations and CPU, but it is safe while you migrate.
5. **Keep per-request variants out of shared entries.** If member prices are worth caching, cache them under their own key, such as `prices:uk:member:v{version}`. Never make one entry that changes shape depending on who asked.
6. **Guardrails.**
   - Add an architecture test: every type stored through the cache wrapper must be sealed, with no public setters and no mutable collection types.
   - In debug and test builds, hash the entry on insert and check the hash again on read. A mismatch throws and names the caller.
   - Keep the member-then-non-member test in CI.

**3. Key trade-offs**

| Approach | Gain | Cost |
|---|---|---|
| Deeply immutable types plus reuse | Fastest hits, no copying, and thread-safe | Refactoring work, and with-expressions allocate on each change |
| Copy-on-read | Safe with no model change | Allocation and GC pressure on hot paths |
| HybridCache default (deserialise per call) | Safe by default | CPU on every hit, and becomes unsafe if someone marks a mutable type immutable |
| Discipline only ("don't mutate") | Free | Fails the first time someone forgets |

#### Follow-up question and quick answer

> **Follow-up:** The team proposes `MemoryCache` with a deep clone on every read. Is that the right default?
>
> **Quick answer:** It is a safe stopgap, but it hides the design flaw and costs an allocation storm on the hottest path. Fix the type: deeply immutable records with immutable collections make sharing free and correct. Then keep copying only for legacy types you can't change yet.

> 🔗 **Go deeper:** [.NET: HybridCache as the default](#sd-caching/h-net-hybridcache-as-the-default) · [Where to cache: the layers](#sd-caching/h-2-where-to-cache-the-layers)

### Q534. Thirty-minute timetable caching hides cancellations

> **Scenario.** A rail operator's API sends Cache-Control headers that let its mobile app keep timetable responses for 30 minutes. During a signalling failure, travellers see cancelled trains as running and crowd the wrong platforms. How do you combine device caching, conditional requests and push updates so the app stays fast and honest?

#### Architectural answer

**1. Root cause / core challenge**

`Cache-Control: max-age=1800` is a promise you can't take back. Under RFC 9111, a response is only stale "after its age is greater than the specified number of seconds". Until then, the app's HTTP stack serves it without contacting the server at all.

So during the incident, the operator fixed the data, but devices never asked for it. No server-side purge can reach a cache on a phone. One header covered two very different things:

- the planned timetable, which changes weekly;
- live running status, which changes within seconds and is safety-relevant.

The app also didn't show how old its data was, so travellers trusted a 25-minute-old board.

To prove it:

- Compare the `Date` and `Age` of the responses the app displayed, from client telemetry, with the incident timeline.
- Look at origin logs: app request volume dropped while the incident was live, because devices were serving from cache.
- Reproduce it with the app's HTTP client: change a train's status, then read the board within 30 minutes.

**2. Production architectural fix**

1. **Mitigate.** Devices that already hold the 30-minute responses can't be recalled, so:
   - Ship the header change straight away, so each next fetch is short-lived.
   - Send a disruption alert by push. Azure Notification Hubs supports targeted and silent pushes, so you can trigger a refresh for devices tagged with the affected stations.
   - Put a banner on station screens and on the web.
2. **Split resources by volatility.**
   - **Planned timetable:** a versioned URL, such as `/timetable/2026-12-14`, with a long `max-age`. When the plan changes, the URL changes.
   - **Live status:** a separate small resource, `/live/departures/{station}`, with `max-age=0, must-revalidate`. The device must revalidate on every use and must not show it stale without asking.
   - Add `s-maxage` of a few seconds so a shared cache can absorb load.
3. **Make revalidation cheap with conditional requests.** Give each departure board a version-based `ETag`. ASP.NET Core output caching returns 304 Not Modified automatically when `If-None-Match` matches a fresh entry, so most checks cost a few hundred bytes. Watch the edge, though. Learn says Azure Front Door validates with `Last-Modified` only (no `ETag`), takes `s-maxage` before `max-age`, and won't cache `no-cache` responses. Send `Last-Modified` as well, and test the chain end to end.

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

4. **Push changes, but treat push as a hint.**
   - While the app is open, keep a live channel such as SSE or SignalR for the stations being viewed.
   - When it is closed, use silent push for subscribed journeys.
   - Push delivery isn't guaranteed, so the app still revalidates whenever a screen opens. The revalidation is the guarantee.
5. **Be honest in the UI.**
   - Show "updated 14:02:31" from the payload's `AsOf`, not from the time the device received it.
   - If the data is older than a threshold (illustrative: 2 minutes), grey out the platform numbers and show a warning.
   - The payload can also carry a `validUntil` for each status.
6. **Guardrails.**
   - Add contract tests that pin the `Cache-Control` for each route.
   - Every few minutes in pre-production, a synthetic job flips a test train to cancelled and measures the time until it shows on an emulator.

**3. Key trade-offs**

- **Revalidate on every view** costs a round trip and some origin load, though 304s are small. A short `s-maxage` at the edge absorbs much of the load.
- **`stale-while-revalidate`** (RFC 5861, which is informational) is fine for the planned timetable, but wrong for live status, because it shows the stale board first.
- **Push** costs device registration and tag management, and its delivery is best effort.
- **Long `max-age`** on versioned static data is safe and cheap. It is only dangerous on mutable URLs.

#### Follow-up question and quick answer

> **Follow-up:** With 2 million app users revalidating on every screen open, won't the origin fall over during exactly the incident when everyone checks?
>
> **Quick answer:** Let the edge take the herd. With `s-maxage=5`, each edge site fetches a board from the origin at most about once every 5 seconds, and the rest are served from its cache. Pair that with output caching's request locking at the origin, and incident load scales with the number of stations, not users. Push and SSE also cut blind polling.

> 🔗 **Go deeper:** [Q3. What does a CDN do, and how do Cache-Control headers decide what it caches?](#sd-interview-tier1/h-q3-what-does-a-cdn-do-and-how-do-cache-control-headers-decide-what-it-caches) · [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages) · [Q498](#sa-m10/h-q498-choosing-a-one-way-push-transport-for-200-000-browsers)

## Distributed locks, sessions and geo-replicated state (Q535–Q543)

### Q535. Plain DEL release triples a payroll run

> **Scenario.** A payroll SaaS releases its Redis lock with a plain DEL. When a run overruns its 60-second TTL, it deletes the lock now held by a second worker, a third starts, and a test region pays salaries three times. What is wrong with the release, and what else must the job do to be safe?

#### Architectural answer

**1. Root cause / core challenge**

The release doesn't check who owns the lock. The Redis docs are direct: "Using just DEL is not safe as a client may remove another client's lock." Here is the chain:

1. Worker 1's run overran 60 s, so the key expired.
2. Worker 2 acquired the lock legitimately.
3. Worker 1 finished and its `DEL` removed Worker 2's lock.
4. Worker 3 acquired a free lock while Worker 2 was still paying.

That gives three runs, and three payments per employee.

Fixing the release is necessary but not enough. A TTL lock only excludes while the holder finishes inside the TTL; a GC pause, a slow call or an asynchronous-replication failover can still give two holders. The Redis docs themselves recommend fencing tokens for long-running work. The real defect is that nothing at the money end refused a duplicate.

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

To prove it, line up the payment ledger's three batches for one period, from three worker IDs, with Worker 1's run duration (over 60 s) and its `DEL` timestamp, which falls between Worker 2's and Worker 3's acquisitions.

**2. Production architectural fix**

1. **Contain.** Pause the scheduler and reverse the test payments.
2. **Release with compare-and-delete.** Acquire with a unique token per attempt (`SET key token NX PX 60000`) and delete only if the value is still your token. Redis 8.4 adds `DELEX key IFEQ token`, but Learn lists Redis 7.4 (default) and 8.2 (preview) for Azure Managed Redis, so use the documented Lua script. StackExchange.Redis `LockRelease` also checks the value, using `DELEX` where supported and a conditional transaction otherwise.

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

3. **Renew, and stop if renewal fails.** A watchdog extends the TTL every third of the TTL with a compare-and-extend such as `LockExtend`. If an extension fails, cancel the run's `CancellationToken`: a lost lock means stop work.
4. **Fence at the resource.**
   - On acquisition, claim the run in Azure SQL with a conditional update that increments an epoch (`WHERE Status = 'Pending' OR Epoch < @epoch`).
   - Every write and every payment instruction carries that epoch, and the payments store rejects a lower one.
   - Issue the fence from the durable store, not from a Redis counter that a failover could roll back. This is the pattern in [Q245](#sa-m05/h-q245-fencing-tokens-for-a-paused-settlement-leader).
5. **Make payment idempotent.**
   - Give every instruction a deterministic key, such as tenant, pay period and employee.
   - Put a unique constraint on that key in the payments table, and pass it as the provider's idempotency key, as in [Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit).
   - A duplicate run then becomes a no-op, not a second salary.
6. **Guardrails.** Alert on failed extensions and on run p99 nearing the TTL. Ban raw `DEL` on lock keys. A chaos test pauses a worker beyond the TTL and asserts one payment per employee.

**3. Key trade-offs**

| Layer | What it buys | Cost |
|---|---|---|
| Token plus compare-and-delete | Stops one holder freeing another's lock | Trivial, so always do it |
| Watchdog renewal | Long runs keep the lock | More moving parts, and a pause can still outlive the TTL |
| Fencing epoch in SQL | Rejects stale holders at the resource | Schema work, and every write path must carry it |
| Idempotency keys | Duplicates can't move money | A unique index and key design; the provider must support it |

The Redis lock is an **efficiency** guard that saves duplicate work. **Correctness** lives in the database and the payment keys.

#### Follow-up question and quick answer

> **Follow-up:** Would switching to Redlock across five independent Redis nodes have prevented the triple payment?
>
> **Quick answer:** No. The bug was an unsafe release plus a run that outlived its TTL, and Redlock is still a timing-based lease that a long pause defeats. The Redis docs' own disclaimer says to implement fencing tokens. With a fenced claim in SQL and idempotent payment keys, even two concurrent runs pay once.

> 🔗 **Go deeper:** [Part B: distributed locks, and why they're harder than they look](#sd-coordination/h-part-b-distributed-locks-and-why-they-re-harder-than-they-look) · [An efficiency lock with Azure Managed Redis](#sd-coordination/h-an-efficiency-lock-with-azure-managed-redis) · [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works)

### Q536. Double-assigned trips after a lock failover

> **Scenario.** A ride-hailing platform uses a single-key Redis lock to stop two drivers being assigned one trip; after a failover, a handful of trips are double-assigned because the lock had not reached the replica. Would Redlock fix it, or do you move the guarantee to another system, and why?

#### Architectural answer

**1. Root cause / core challenge**

The lock is one key (`SET trip:{id} token NX PX ...`) on one primary shard. Azure Managed Redis replicates shards to their replicas **asynchronously**. Learn's reliability page says data not yet replicated "might be lost" in a zone failure, with lag "typically" measured in seconds and failover downtime of typically 10 to 15 seconds. The redis.io distributed-locks page describes this exact race. Client A takes the lock on the primary. The primary dies before the key reaches the replica. The replica is promoted, and client B takes the same lock.

The deeper fault is that the trip table accepted the second assignment. A cache was the only guard on a business invariant.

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

To prove it, line up the double-assigned trip IDs with the failover time in Resource Health. Both dispatchers' logs show a successful acquire for the same key inside the replication-lag window, and the trips table shows two assignment writes that nothing rejected.

**Would Redlock fix it?** Not on its own.

- Redlock needs N **independent masters** with no replication; redis.io uses N = 5. One Azure Managed Redis instance is one cluster with replicas, so you would run five separate caches.
- The redis.io page's own disclaimer says to "implement fencing tokens", and notes that TTL expiry doesn't use a monotonic clock.
- Martin Kleppmann's analysis argues that a GC pause or network delay can outlast the lock while the holder still acts. antirez's reply argues that the timing assumptions are reasonable in practice. Either way, a lock service can't stop a stale holder from writing. Only the resource can.
- `WAIT 1` after acquiring narrows the window. redis.io says `WAIT` "does not make Redis a strongly consistent store", and that a replicated write can still be lost.

**2. Production architectural fix**

1. **Mitigate.** Query for trips with two assignment events and drivers with two active trips, and hand them to operations.
2. **Move the guarantee into the system of record.** Make assignment a conditional write, so the database decides the winner:

   ```sql
   UPDATE dbo.Trips
   SET DriverId = @driverId, Status = 'Assigned',
       Version = Version + 1, AssignedAtUtc = SYSUTCDATETIME()
   WHERE TripId = @tripId AND DriverId IS NULL AND Status = 'Requested';
   -- @@ROWCOUNT = 0: another dispatcher won. Offer this driver the next trip.
   ```

   Guard the other direction too: a filtered unique index on active assignments per `DriverId`, so one driver can't hold two trips. On Cosmos DB, the same rule is a replace with `IfMatchEtag`, or a patch with a filter predicate. A failed precondition means you lost the race.
3. **Keep Redis as an efficiency lock only.** It still cuts contention. Release it with compare-and-delete, never a plain `DEL`. After a failover, the worst case is a wasted database attempt, not a double assignment.
4. **Fence the side effects.** Push notifications and payment holds carry the trip `Version`. The driver app and payment service reject commands with an older version, as in [Q245](#sa-m05/h-q245-fencing-tokens-for-a-paused-settlement-leader).
5. **Guardrails.**
   - An invariant query runs every minute and alerts on any trip with two drivers, or any driver with two active trips. The target is zero.
   - A game day forces a cache failover in a test environment under dispatch load (check the current docs for how to trigger one on your tier) and asserts that the invariant holds.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Single-key Redis lock | Sub-millisecond, cheap | Unsafe across failover. Fine for efficiency only |
| Redlock on five caches | Survives one or two cache failures | Five instances to pay for and run, still timing-dependent, still needs fencing |
| Conditional update in the database | The invariant holds whatever the cache does | One database round trip per attempt, and contention on hot rows |
| Cosmos DB ETag or conditional patch | Same guarantee, scales by partition | 412 retries under contention, and RU cost |

#### Follow-up question and quick answer

> **Follow-up:** The database is now the arbiter. Why keep the Redis lock at all?
>
> **Quick answer:** For throughput, not safety. Without it, every dispatcher that sees a new trip hits the same row, and most attempts fail at the database. The lock filters that herd cheaply. If you can partition dispatch so that one owner handles each zone, drop the lock and keep only the conditional write.

> 🔗 **Go deeper:** [Distributed locks, and why they're harder than they look](#sd-coordination/h-part-b-distributed-locks-and-why-they-re-harder-than-they-look) · [A strongly consistent conditional decrement in Azure SQL](#sd-consistency/h-drop-stock-a-strongly-consistent-conditional-decrement-in-azure-sql)

### Q537. Spinning lock waiters saturate one shard

> **Scenario.** A warehouse-robotics firm's 8,000 workers poll one Redis lock key every 10 ms while waiting for a slot allocator, generating 800,000 operations a second on a single shard and pushing p99 for every other key to 50 ms. How do you redesign the coordination so waiting is cheap?

#### Architectural answer

**1. Root cause / core challenge**

Waiting has been turned into work. 8,000 workers × (1,000 ms ÷ 10 ms) = 800,000 attempts a second. Almost all of them fail, because only one worker can hold the lock at a time.

One key hashes to one slot, and one slot lives on one shard. Each Azure Managed Redis shard is a single Redis server process, so the whole storm queues on one process. Every unrelated key on that shard, and every connection sharing that node, waits behind it. That is why p99 for other keys reached 50 ms.

Spinning has two more costs:

- **A herd on release.** When the lock frees, thousands of workers race, and the winner is random. Some robots starve while others win repeatedly.
- **Contention on the lock itself.** The lock guards the allocator, so the allocator's throughput is capped at one critical section at a time, however many workers queue.

To prove it, emit two client counters: lock attempts and lock grants. An attempts-per-grant ratio in the thousands is the signature. Match it against the cache's CPU and operations metrics. Then show that p99 for other keys falls when you throttle the pollers in a test.

**2. Production architectural fix**

1. **Mitigate today with backoff and jitter.** Replace the fixed 10 ms loop with exponential backoff and full jitter, capped at about 1 to 2 seconds (illustrative). At an average wait of 1 second, 8,000 waiters make about 8,000 attempts a second, a hundredth of today's load. [Q240](#sa-m05/h-q240-jittered-reconnects-for-50-000-iot-gateways) covers the jitter maths.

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

2. **Wake on events, not on a clock.** StackExchange.Redis deliberately offers no blocking pops (`BLPOP`, `BRPOPLPUSH`), because one caller would stall the shared multiplexer. Its docs suggest pub/sub instead. Publish `slot-freed` on release and let waiters retry once when notified. Redis pub/sub is at-most-once, so keep the jittered timer as the fallback. Broadcasting to 8,000 waiters still makes a small herd, though. That is why step 3 changes the shape.
3. **Replace the lock with a queue that hands out slots.**
   - Workers send a `SlotRequest` to a Service Bus queue, with the worker ID as reply-to.
   - One allocator per warehouse zone owns the slot state and grants in FIFO order. It replies on a session-enabled queue with `SessionId` set to the worker ID, which is Learn's request-response pattern with sessions.
   - A worker waits on its own session. That is a long-poll on Service Bus, and costs Redis nothing.
   - Redis traffic now scales with grants, not with waiters × time, and waiting is fair.
4. **Shard the allocator.** Give each zone its own allocator, and its own Redis keys with distinct hash tags if any state stays in Redis. A storm in one zone then can't touch another. Run each allocator as a single owner: a Service Bus session per zone gives exclusive ownership, and another instance takes over when the session lock lapses.
5. **Isolate coordination from caching.** If coordination keys stay in Redis, move them to a separate instance, so a coordination bug can't raise p99 for the product cache.
6. **Guardrails.**
   - Alert on attempts per grant (illustrative threshold: above 10).
   - Add a code-review rule against fixed-interval polling under 1 second.
   - Load-test with 8,000 simulated workers before each release.

**3. Key trade-offs**

- **Backoff and jitter.** A one-line change. It adds latency to acquisition (a slot can sit free for up to the cap) and remains unfair.
- **Pub/sub wake-up.** Fast hand-off. Messages can be lost, and broadcast wakes everyone, so it works best with few waiters per channel.
- **Allocator with a request queue.** Fair, cheap to wait, and observable as queue depth. You add a component that must be single-owner, plus about one messaging round trip per grant.
- **Redis list as a semaphore** (tokens moved with `LMOVE`). Simple, but blocking `BLMOVE` needs dedicated connections outside the multiplexer, and 8,000 blocked connections is its own load.

#### Follow-up question and quick answer

> **Follow-up:** The zone allocator crashes holding the grant table in memory. What happens to robots that already have slots?
>
> **Quick answer:** Keep grants as leases with expiry in a durable store (an Azure SQL table or the session state), not only in memory. The next owner reloads them, honours unexpired leases and reclaims expired ones. Robots renew their leases and carry the lease version on every action, so a reclaimed slot can't be used twice.

> 🔗 **Go deeper:** [A single writer per key with Service Bus sessions](#sd-coordination/h-a-single-writer-per-key-with-service-bus-sessions) · [Hot keys](#sd-caching/h-9-failure-mode-4-hot-keys)

### Q538. Two tabs lose basket items in Redis session

> **Scenario.** After a fashion retailer moves ASP.NET Core session state from in-process memory with sticky sessions to Azure Managed Redis, shoppers with two tabs open lose basket items at random, and nothing logs an error. What does the session provider not do that the old model hid, and where should the basket live?

#### Architectural answer

**1. Root cause / core challenge**

Learn is explicit: "Session state is *non-locking*". If two requests modify a session at once, "the last request overrides the first". Session is a *coherent session*: all values are stored together as one record. Two tabs share one cookie, so they share one session ID.

Each request loads the whole session at first access and writes the whole of it back at the end. Tab A adds a dress, tab B adds shoes. Both started from the same basket, so whichever commits last erases the other's item. Nothing compares versions, so no error is raised.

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

The old model never locked either. It only made the race rare.

- In memory, loading and committing are local copies that take microseconds.
- Now every request makes network round trips and serialises the whole session at both ends, so the read-modify-write window is wider.
- Without stickiness, the two tabs' requests run truly in parallel on different instances.

There is a second silent path. If the commit to Redis fails, Learn says the middleware logs the exception and "the request continues normally". The shopper is told an item was added when it wasn't.

To prove it:

- Log a hashed session ID, request ID, instance ID and basket count before and after each request.
- Find overlapping requests in one session where the count goes down.
- Reproduce with two concurrent add-to-basket calls that share a cookie.

**2. Production architectural fix**

1. **Mitigate.**
   - Call `LoadAsync` before reading and `CommitAsync` explicitly, so store failures surface as errors.
   - As a stopgap, move basket lines out of the session blob into a Redis hash per basket (`HSET basket:{id} sku qty`). Each add then touches one field atomically.
2. **Make the basket its own resource.** Learn says critical data belongs in the user database, with session used "only as a performance optimization".
   - Store `/baskets/{basketId}` in Azure Cosmos DB (partition key `/basketId`), or in an Azure SQL `BasketLines` table where each add is a row-level upsert.
   - An anonymous basket ID goes in its own long-lived cookie. Session's idle timeout defaults to 20 minutes, which is shorter than a shopper's patience. On sign-in, merge the basket into the customer's basket.
3. **Use optimistic concurrency, and reapply the intent rather than a stale copy.** (Shape only: check the current Cosmos DB SDK docs for exact names.)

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

   Cosmos DB patch operations (`add`, `incr`, `remove`) with a filter predicate are an alternative to read-modify-replace.
4. **Keep session for throwaway UI state.** That means wizard steps and the last filter, never money or stock.
5. **Guardrails.**
   - Run a concurrency test that fires 20 parallel adds with one cookie and asserts that all 20 lines exist.
   - Alert on session commit exceptions.
   - Add a review rule: no business entities in `ISession`.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Sticky sessions back on | No code change | Doesn't fix the race. Scaling and deployments get harder ([Q10](#sa-m01/h-q10-arr-affinity-pins-traffic-to-one-instance)) |
| Redis hash per basket | Atomic per-line adds, fast | Still cache durability: an eviction or failover loses baskets |
| Cosmos DB with ETags | Durable, no lost updates, survives the session | 412 retries under contention, RU cost, one more dependency |
| Azure SQL basket lines | Row-level writes, easy reporting | Database load on a hot path. Needs caching of reads |

#### Follow-up question and quick answer

> **Follow-up:** Why not wrap session access in a Redis lock per session ID?
>
> **Quick answer:** It serialises every request a shopper makes, reads included, and adds a lock round trip to each page. A lock that expires mid-request brings the lost update straight back. Smaller units of state, each with its own concurrency check, fix the cause.

> 🔗 **Go deeper:** [Optimistic concurrency with ETags: no lost updates](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates) · [Caching: the cheapest speed-up, and the easiest way to show wrong data](#services-data/h-caching-the-cheapest-speed-up-and-the-easiest-way-to-show-wrong-data)

### Q539. Bloated 1.5 MB sessions saturate cache bandwidth

> **Scenario.** A travel agency's session objects have grown to 1.5 MB as developers added search results and recommendations. Every request reads and rewrites the whole session, cache network bandwidth saturates at 2,000 concurrent users, and p95 doubles. How do you slim the session and decide what belongs in it?

#### Architectural answer

**1. Root cause / core challenge**

ASP.NET Core session is coherent: all values are stored together in one `IDistributedCache` entry. Touching one value loads all 1.5 MB, and changing one value writes all 1.5 MB back. Session became the place where every feature parked its data, and its cost scales with the sum of everything in it, on every request.

The arithmetic, with illustrative traffic: 2,000 concurrent users each making a request every 2 seconds is 1,000 requests a second. Each moves about 3 MB (read plus write), which is about 3 GB/s, roughly 24 Gbit/s through the cache's network. Bandwidth saturates long before CPU or memory does.

Big values hurt in two more ways:

- **The connection.** Learn's Azure Managed Redis guidance warns that a large response on a pipelined connection "can consume most of the timeout" for the requests queued behind it. Small reads on the same multiplexer time out, and p95 rises.
- **The app.** Each request deserialises a 1.5 MB blob. Buffers over 85,000 bytes land on the large object heap, so gen 2 collections climb too.

To prove it:

- Log a histogram of serialised session size and count the requests that modify session.
- Plot cache network bytes against request rate.
- Find the code that writes session on every request. Recommendations refreshed on each page view is the usual culprit.

**2. Production architectural fix**

1. **Stop the bleeding.**
   - Remove session writes from read-only requests.
   - Call `LoadAsync` so loads stay asynchronous.
   - Evict the search-results and recommendations entries from session immediately: they can be recomputed.
2. **Decide what belongs, with four tests.** A value belongs in session only if it is:
   - small (bytes to a few KB);
   - scoped to this user's browsing session;
   - safe to lose, because Learn says the site "should continue to function without the session data";
   - not shared across users.

   That keeps the user ID, the basket ID, the current search ID and wizard step. Everything else moves out.
3. **Give big data its own keys and lifetimes.**
   - Store search results under `search:{searchId}:p{n}`, as one entry per page of result IDs, with their own 10-minute TTL (illustrative).
   - Fetch hotel and flight details by ID through HybridCache, where they are shared across all users.
   - Compute recommendations per segment or per user, under their own key with their own TTL, and only on pages that show them.

   ```csharp
   // Shape only: session carries an identifier, results carry their own TTL
   var searchId = Guid.NewGuid().ToString("N");
   await hybridCache.SetAsync($"search:{searchId}:p1", firstPageIds,
       new HybridCacheEntryOptions { Expiration = TimeSpan.FromMinutes(10) },
       cancellationToken: ct);
   HttpContext.Session.SetString("searchId", searchId);
   ```

4. **Set a session budget and enforce it.** Wrap `ISession`, or add middleware that measures the serialised size before commit. Log above 4 KB and fail integration tests above 16 KB (illustrative). After slimming, 1,000 requests a second × about 4 KB is about 4 MB/s, three orders of magnitude less.
5. **Compression comes last.** Compress only what still has to be large after slimming. It spends CPU on every request and does nothing about whole-blob rewrites.
6. **Guardrails.**
   - Alert on p95 and maximum session size, and on cache network bandwidth.
   - Load-test at 2,000 concurrent users, plus headroom.
   - Add a review rule: new session keys need a size estimate and an owner.

**3. Key trade-offs**

- **Separate keys.** Each page fetch adds a cache read, but only pages that need the data pay for it.
- **Recompute versus cache.** Recomputing search costs supplier calls and money. Caching it costs memory and staleness, so keep the TTL short for prices.
- **Shared detail cache.** Far better hit rates, but you must invalidate it when inventory changes.
- **Budget enforcement.** It adds friction for developers, and that friction is the point.
- **Compression only.** The cheapest change, but it leaves the design flaw in place.

#### Follow-up question and quick answer

> **Follow-up:** A product owner wants "back to results" to show the exact list even an hour later. Session expires after 20 minutes. What now?
>
> **Quick answer:** Make the search a resource. Persist the search criteria (small) against a search ID in the URL, and re-run or re-page it on return, with a banner if prices changed. Don't stretch session lifetime to cover a navigation feature.

> 🔗 **Go deeper:** [Sizing: how big should the cache be?](#sd-caching/h-13-sizing-how-big-should-the-cache-be) · [.NET: HybridCache as the default](#sd-caching/h-net-hybridcache-as-the-default)

### Q540. Citizen emails in key names and plain sessions

> **Scenario.** A public-sector licensing portal names its Redis keys by citizens' email addresses and stores session payloads in plain text. A privacy review finds addresses in exported diagnostics and support tickets, and an erasure request cannot be fulfilled with confidence. How do you redesign key naming, encryption, TTLs and access?

#### Architectural answer

**1. Root cause / core challenge**

Key names are metadata, and metadata travels further than data. Every tool that helps you debug Redis carries key names with it:

- StackExchange.Redis's `IncludeDetailInExceptions` defaults to `true`, which puts key names in exception messages. Those land in Application Insights and get pasted into tickets.
- Each Redis slow-log entry holds the command's arguments, key included.
- Verbose OpenTelemetry Redis statements, if someone enabled them, record keys.
- RDB exports to Blob Storage contain every key and plain-text value.

Plain-text payloads mean that anyone with data-plane access reads everything. Learn says an Entra user added to Azure Managed Redis gets full access to all commands and keys by default.

Erasure fails because nothing maps a citizen to their data. Keys vary by email case and format, other keys embed the address, nothing indexes them, and copies sit in logs and exports.

To prove it:

- Run a KQL search for an email regex across the `exceptions`, `traces` and `dependencies` tables.
- Inventory key patterns with a `SCAN` script that outputs only patterns and counts, never names.
- List every export and diagnostic destination.

**2. Production architectural fix**

1. **Contain.**
   - Set `IncludeDetailInExceptions = false`, and add a redaction processor to logging.
   - Purge or restrict the affected log data (check the current docs for Log Analytics purge).
   - Pull addresses out of tickets.
   - Disable access-key authentication, so only Entra identities connect.
2. **Use opaque keys.**
   - Sessions get `sess:{128-bit random}`. Citizen-scoped data uses the internal subject ID from the identity provider, never the email.
   - If you must look up by email, use a **keyed** HMAC with a secret in Key Vault. A plain SHA-256 of an email can be reversed with a dictionary of known addresses.

   ```csharp
   // Shape only
   static string SubjectKey(byte[] hmacKey, string email)
   {
       var normalised = email.Trim().ToLowerInvariant();
       var mac = HMACSHA256.HashData(hmacKey, Encoding.UTF8.GetBytes(normalised));
       return "subj:" + Convert.ToHexString(mac);
   }
   ```

3. **Encrypt payloads in the application.** Protect values with ASP.NET Core Data Protection, with its key ring wrapped by a Key Vault key, or with envelope encryption under a data key per citizen. Per-citizen keys enable crypto-shredding: destroy the key, and copies in exports become unreadable ([Q223](#sa-m05/h-q223-crypto-shredding-erasure-across-projections-and-a-lake)).
4. **Give everything a TTL.**
   - Session idle timeout is 20 minutes by default. Add an absolute cap.
   - Every citizen key carries a TTL tied to its purpose.
   - Alert on keys with no expiry.
   - Keep exports short-lived and encrypted.
5. **Index for erasure.** Keep a set `idx:{subjectId}` listing the citizen's keys. Put a `{subjectId}` hash tag on all of them, so one multi-key `DEL` works under the OSS cluster policy. The erasure job reads the set, unlinks the keys, destroys the citizen's data key and records evidence. For backups, the ICO's test is to put data "beyond use" until it is overwritten. Respond within one month. Take legal advice on UK GDPR specifics. [Q450](#sa-m09/h-q450-resumable-and-provable-gdpr-erasure-across-stores) covers making it resumable.
6. **Use least-privilege access.**
   - Give each app a managed identity, and reach the cache only through a private endpoint.
   - Custom data access permissions can restrict the support role to read-only or key patterns such as `~sess:*`. They are in preview through API version `2026-05-01-preview`, on Redis 7.4 without modules, and not on Redis 8.2 (preview).
   - Support works from runbooks, not raw key browsing.
7. **Guardrails.**
   - A CI test fails on email-shaped key names.
   - The DPIA is updated.
   - Diagnostic exports get an owner and a retention period.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Opaque keys | Nothing personal in metadata | Support needs a lookup tool to find a citizen's keys |
| Keyed HMAC | Deterministic lookup, resists dictionary reversal | Rotating the key means re-keying |
| App-level encryption | Protects against data-plane readers and exports | CPU per request. No server-side operations on ciphertext |
| Per-citizen keys | Provable erasure by crypto-shredding | Key management at citizen scale |
| Short TTLs | Less to erase, less to leak | More cache misses and re-authentication |

#### Follow-up question and quick answer

> **Follow-up:** Azure already encrypts the cache at rest. Isn't that enough?
>
> **Quick answer:** No. Encryption at rest protects disks, not anyone who can run `GET`, read an export or open a log. Application-level encryption and opaque keys protect against the paths this review actually found.

> 🔗 **Go deeper:** [Deleting a customer across services (privacy requests)](#services-data/h-deleting-a-customer-across-services-privacy-requests) · [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings)

### Q541. Stake limits lost to last-writer-wins

> **Scenario.** A sports-betting operator runs Azure Managed Redis active geo-replication in two regions and stores each customer's remaining stake limit as a string it reads, decrements in code and writes back. During a derby, both regions accept bets and customers exceed their limits. Why did conflict resolution not save them, and what does?

#### Architectural answer

**1. Root cause / core challenge**

Conflict resolution worked exactly as designed. It just resolved the wrong thing. Learn says active geo-replication uses conflict-free replicated data types (CRDTs), and that sync "follows eventual consistency" with no SLA on sync time. Redis documents what that means per type:

- A **string written with SET** is resolved by **last write wins**, using the wall-clock timestamp in the operation's metadata.
- A **string used as a counter** (`INCRBY`, `DECRBY`) is resolved semantically: each region's increments and decrements accumulate.

The code did GET, subtract, SET. Each region's SET was a complete, valid value, so the CRDT kept one and silently dropped the other. The losing decrement vanished.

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

Numbers are illustrative. There is a second, local race too: two pods in one region doing GET then SET also lose updates. But fixing that with a Lua script or `WATCH`/`MULTI` only fixes the in-region race. The cross-region conflict happens at sync time, after both regions have already said yes.

How to prove it:

- Reconcile the bet ledger (the system of record) against limits. Sum accepted stakes per customer per limit period and list customers over the limit.
- For each breach, check whether bets landed in both regions within a few seconds. Expect almost every breach to be cross-region.

**2. Production architectural fix**

1. **Contain now.** Pin each customer's bet placement to one region (by customer ID hash) at the API layer, so only one region writes each limit. Breaches stop even before the code changes.
2. **Decide what kind of limit it is.** If the limit is a hard rule the business must never exceed, no multi-writer cache can enforce it. A check made against a local copy is always made before the other region's decrement arrives.
3. **Move the hard limit to a single writer with an atomic check.** Put the limit next to the bet ledger in one strongly consistent store, and decrement it in the same transaction that inserts the bet:

```sql
-- Shape only: one transaction with the bet insert
UPDATE dbo.StakeLimit
SET    Remaining = Remaining - @stake
WHERE  CustomerId = @customerId
  AND  PeriodId   = @periodId
  AND  Remaining >= @stake;
-- @@ROWCOUNT = 0 means reject the bet and roll back
```

   Azure SQL with a failover group, or Cosmos DB with a single write region, both give you one writer. Each customer's home region owns the write, and the other region forwards to it.
4. **Keep Redis for what it is good at.** Cache the *displayed* remaining limit with a short TTL. Or, for soft limits where a brief overshoot is acceptable, switch to `DECRBY`. Counters then merge correctly, and the overshoot is bounded by the bets accepted during replication lag.
5. **Escrow if you need both regions to say yes locally.** Split each customer's limit into per-region allowances (illustrative: 50/50). Each region atomically decrements only its own share, and a home-region service rebalances unused allowance. Nothing ever overshoots, at the cost of occasional refusals while the other region still holds headroom.
6. **Guardrail.** Run the ledger reconciliation every few minutes, alert on any breach, and test the routing with a game-day that sends one customer's bets to both regions.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Single-writer store with conditional update | Never exceeds the limit | Cross-region latency for customers away from their home region |
| `DECRBY` counters in active geo-replication | Local latency, correct totals after sync | Brief overshoot, unbounded if sync stalls |
| Per-region escrow | Local latency and no overshoot | Rebalancing logic and false refusals |
| Region pinning only | Quick containment | A regional outage strands those customers until you re-home them |

#### Follow-up question and quick answer

> **Follow-up:** Why not keep SET but make the clocks very accurate, so the right write wins?
>
> **Quick answer:** Because there is no right write. Both SETs were computed from the same stale read, so either winner loses the other bet's decrement. Better clocks change which update you lose, not whether you lose one.

> 🔗 **Go deeper:** [Conflicts: when two regions disagree](#sd-multi-region/h-conflicts-when-two-regions-disagree) · [Azure Managed Redis: fast, and only as consistent as you design it](#sd-consistency/h-azure-managed-redis-fast-and-only-as-consistent-as-you-design-it) · [A G-Counter in C#](#sd-multi-region/h-a-g-counter-in-c)

### Q542. Replicated malformed sessions break every region

> **Scenario.** A SaaS identity front end replicates sessions across three regions with active geo-replication. A bad release writes malformed session payloads in one region, and within seconds every region serves errors, so failing over makes it worse. What did the team assume replication gave them, and how do you limit the blast radius?

#### Architectural answer

**1. Root cause / core challenge**

The team treated replication as protection. It is distribution. Active geo-replication copies every write to every linked instance, the bad ones included. Learn describes it as an active-active group where writes to one instance "are automatically reflected in the other instances". It protects against losing a *region*. It does nothing against a *bad writer*, and it spreads that writer's mistakes at replication speed.

Three assumptions failed together:

- **"A failover gives us a clean copy."** There was no clean copy. The other two regions held the same malformed payloads, and their healthy code crashed on them too.
- **"We can restore."** Active geo-replication doesn't support data persistence. Learn's persistence page also warns that persistence "is not a data backup": corrupted data is persisted too. The only point-in-time copy is an export you scheduled yourself.
- **"Readers will cope."** The readers deserialised strictly and threw, so a data fault became a 500 on every request that carried a session cookie.

The release was regional, but the data was global. That turned a canary into a global incident.

How to prove it:

- Error rate by region against the deployment timeline. All three regions should rise within seconds of the bad release reaching its first region.
- Deserialisation exceptions in Application Insights, grouped by the build that *wrote* the session. Stamp the writer's build number in the payload for exactly this reason.

**2. Production architectural fix**

1. **Stop the bleeding.** Roll the writer back. Then make readers treat an unreadable session as "signed out": discard it and send the user through a silent re-authentication with the identity provider. Don't use **Flush Cache(s)**. Learn warns it removes data from *all* linked caches, which logs out every user in every region.
2. **Make readers tolerant.** A session is a disposable cache of an authenticated state. Version the payload and validate it on read:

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

3. **Put each schema in its own keyspace.** Write `sess:v8:{id}` rather than overwriting `sess:{id}`. A bad v8 writer then cannot corrupt v7 sessions, and rollback is a flag flip that makes readers fall back to the intact v7 keys. Use expand–contract: ship readers that understand v8 to every region first, then enable v8 writes.
4. **Release by region, and gate on data.** Canary in one region with v8 writes behind a feature flag. Promote only after the unreadable-session metric stays flat in the *other* regions, because that is where replicated bad data shows up.
5. **Question whether sessions need global replication at all.** Keep users on one region with Front Door session affinity and use region-local session stores. On failover, users re-authenticate silently against the identity provider's own SSO session. That is a few redirects, not a global outage.
6. **Know the one-way doors.** Force-unlink exists for region outages. Re-adding an instance means deleting and recreating it, so it is not a quick firebreak. Take scheduled exports if you need a restore point.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Global replicated sessions | Seamless failover | One bad writer breaks every region |
| Region-local sessions plus silent re-auth | Blast radius of one region | A redirect on failover, and the identity provider takes extra load |
| Versioned keyspaces | Cheap rollback, no overwrites | Memory for two versions during the overlap |
| Tolerant readers | Errors become sign-outs | Can hide a bug unless the metric alerts |

#### Follow-up question and quick answer

> **Follow-up:** If you keep geo-replication, how do you test this before production?
>
> **Quick answer:** Run a chaos test that writes deliberately malformed payloads in one region of a staging group, and assert that the other regions show a rise in signed-out sessions and no 5xx. If that test can't pass, replication is widening your blast radius.

> 🔗 **Go deeper:** [Failover and failback: runbooks, split brain, and who presses the button](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button) · [C#: sessions in Redis](#sd-scaling/h-c-sessions-in-redis)

### Q543. What a DR cache must replicate

> **Scenario.** A UK retail bank's two-region DR plan includes a geo-replicated cache, and finance questions the cost because the cache could be rebuilt from Azure SQL in about 20 minutes. Which cached data justifies replication, which can be rebuilt after failover, and how does the RTO decide it?

#### Architectural answer

**1. Root cause / core challenge**

Finance is asking the right question about the wrong unit. "The cache" isn't one thing. It mixes data that is a *copy* of Azure SQL with data that exists *only* in Redis. The 20-minute rebuild covers only the first kind.

Three facts frame the answer:

- **Active geo-replication needs a full second instance.** Learn requires every cache in a group to have the same SKU, capacity, eviction policy and clustering policy. So the cost is a second cache of identical capacity, always running. Learn also says cross-region bandwidth charges are currently absorbed by the service, and that this "can change".
- **The alternatives don't cover region loss.** Persistence writes RDB or AOF files to a managed disk attached to the same cache, to restore that cache after node failures. Persistence and active geo-replication can't be combined. Export is the only portable copy, and its recovery point is whenever you last ran it.
- **20 minutes was measured on a good day.** After a regional failover, the Azure SQL secondary has just been promoted, and every app instance is cold at once. A quiet 20-minute rebuild can take far longer while the database also serves full production traffic.

So the decision is per data class, against the RTO, with the rebuild time measured under failover conditions.

How to prove it:

- Inventory key prefixes with a sampled `SCAN`, and size each prefix with `MEMORY USAGE`.
- For each prefix, answer one question: can it be recomputed from Azure SQL, and if so, in how long under load?
- Time the rebuild during a DR drill, against the promoted secondary.

**2. Production architectural fix**

1. **Classify every prefix.**

| Data class | Source of truth | Decision |
|---|---|---|
| Product and rate tables, branch data, reference lists | Azure SQL | Rebuild, if it fits the RTO |
| Account summary views | Azure SQL | Rebuild lazily on first read |
| Web sessions and step-up authentication state | Redis only | Replicate, or accept a forced re-login |
| Fraud velocity counters, rate limits | Redis only | Replicate. Resetting them opens a fraud window |
| Payment idempotency keys | Redis only | Move to Azure SQL. Losing them risks duplicate payments |

2. **Apply the RTO rule.** Rebuild is acceptable only if provisioning, warm-up to a safe hit ratio and validation all fit within the RTO, with margin, *after* the database failover itself. If the RTO is 60 minutes (illustrative) and SQL failover plus app cut-over take 25, a 20-minute rebuild leaves 15 minutes of margin. If the rebuild is measured at 40 minutes under load, it doesn't fit.
3. **Split the cache.** Put the small, irreplaceable set (sessions, velocity counters) in a geo-replicated pair sized for that data only. Put the large, derived set in a non-replicated cache in each region. Replicated capacity, the expensive part, shrinks to the data that needs it.
4. **Make rebuilds safe.** Use `HybridCache` in the apps. Learn says it lets only one concurrent caller per key run the factory, which stops a per-instance stampede on cold keys. Add a rate-limited warmer for the top keys, ordered by traffic, so Azure SQL isn't hit by the whole catalogue at once.
5. **Decide whether the standby cache exists at all.** If region 2 keeps a running cache anyway, replication adds little extra capacity. If you provision it on failover through Bicep, that is the cheapest option, but provisioning time counts against the RTO. Measure it in the drill rather than guessing.
6. **Guardrail.** A quarterly DR drill records rebuild time and hit-ratio recovery. Re-run the decision whenever a new key prefix appears.

**3. Key trade-offs**

- **Replicate everything:** simplest failover, but the most replicated capacity, and it also replicates bad writes ([Q542](#sa-m11/h-q542-replicated-malformed-sessions-break-every-region)).
- **Rebuild everything:** cheapest, but sessions are lost, fraud counters reset and Azure SQL is stormed at its weakest moment.
- **Split by data class:** best fit, at the cost of two caches to operate and a classification to maintain.
- **Choose differently** when the RTO is short (minutes). Rebuilding then can't fit, so replicate what the user journey needs on its first page.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks for a single number: what does replication buy us?
>
> **Quick answer:** Convert it to minutes of outage and their business impact. Replication buys the difference between the measured rebuild-under-load time and zero, plus no forced re-login and no fraud-counter reset. If that gap is inside the RTO, the derived data doesn't need replication.

> 🔗 **Go deeper:** [RPO and RTO: the two numbers that design everything](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything) · [6. Failure mode 1: the cache stampede (thundering herd)](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd)

## Edge caching with Front Door and CDN (Q544–Q550)

### Q544. Web cache deception through an extension rule

> **Scenario.** A fashion marketplace adds a Front Door rule that caches every response whose path ends in .css or .js. A researcher shows that a link to /account/orders/x.css returns the victim's order page, which the edge then serves to anyone. What is this attack, and how do you fix both the rule and the origin?

#### Architectural answer

**1. Root cause / core challenge**

This is **web cache deception**. It needs two disagreements about one URL:

- **The edge decides by the request.** The rule saw `.css` and treated the response as a public static file.
- **The origin decides by its routes.** It matched `/account/orders/x.css` to the orders page. A route such as `account/orders/{id}` happily binds `id = "x.css"`, or a lenient fallback ignores the unknown suffix. It then rendered the signed-in victim's orders.

The attacker sends a signed-in victim the link. The victim's request fills the edge cache with their page, and the attacker then requests the same URL and gets a cache hit.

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

Front Door's documented safeguards didn't apply:

- Responses with `Cache-Control: private`, `no-cache` or `no-store` are never cached, "even if you override the caching behavior by using the Rules Engine". The origin sent none of these.
- Requests with an `Authorization` header aren't cached unless the response allows it. The marketplace authenticates with a cookie.
- If the origin sends no `Cache-Control`, Front Door caches for one to three days.

The access log carries `RequestUri`, `RouteName` and the cache status (`HIT` or `REMOTE_HIT` for cache hits). Each edge location has its own cache, so check every PoP:

```kusto
// Shape only: column names depend on your diagnostic table
AzureDiagnostics
| where Category == "FrontDoorAccessLog"
| where requestUri_s matches regex @"/account/.*\.(css|js)"
| summarize hits = countif(cacheStatus_s in ("HIT","REMOTE_HIT")),
            pops = dcount(pop_s) by requestUri_s
```

**2. Production architectural fix**

1. **Contain.** Disable the rule, then purge `/account/*` and any other personal paths. Learn says purges can take up to 10 minutes to reach every PoP, and that they're query-string agnostic. Treat every cache hit on a personal path as a personal-data incident. The query above is your breach scope.
2. **Fix the rule: cache by location, not by suffix.** Serve static assets from one prefix (`/static/`) or a separate Blob Storage origin, with content-hashed file names, on their own route with caching enabled. Disable caching on the default route. Learn recommends exactly this split between static and dynamic routes. Use **Honor origin**, not **Override always**.
3. **Fix the origin: personal responses say so.** Every authenticated response sends `Cache-Control: no-store`, and Front Door honours it even under a careless future rule. Make it the default, so endpoints opt in to caching, not out:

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

4. **Remove lenient matching.** Avoid catch-all or SPA fallbacks under authenticated paths, and return 404 for unknown suffixes. Static files come only from the static-file middleware, never from a controller.
5. **Guardrails.**
   - A CI policy rejects Front Door changes that enable caching outside the static route.
   - A synthetic test requests authenticated pages with appended `.css` and `.js` suffixes. It asserts a 404, or `Cache-Control: no-store` and an `X-Cache` value that isn't a hit.
   - An alert fires on any cache hit under `/account/`.

**3. Key trade-offs**

| Control | Gain | Cost |
|---|---|---|
| Static route or origin only | The cache can't see personal paths | Asset URLs and build output must move |
| Origin `no-store` default | Survives future rule mistakes | Endpoints that are safe to cache must opt in |
| Strict route constraints | The deception URL simply 404s | Route review across the app |
| Extension rules | Easy to configure | They trust the attacker's URL, so drop them |

#### Follow-up question and quick answer

> **Follow-up:** Isn't setting the `Vary: Cookie` header enough?
>
> **Quick answer:** No. Learn lists `Vary` among the request headers Front Door doesn't forward when caching is enabled, and its documented cache-key controls cover only the path and query string. Personal data must be marked `no-store` at the origin and kept off cached routes.

> 🔗 **Go deeper:** [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages) · [Code: telling caches what to do](#sd-networking/h-code-telling-caches-what-to-do) · [Q193. Cached quotes leak between brokers](#sa-m04/h-q193-cached-quotes-leak-between-brokers)

### Q545. Unkeyed header poisons the cached homepage

> **Scenario.** A news publisher's origin builds page links from a request header that Front Door does not include in its cache key. An attacker sends one crafted request, and the cached homepage then points 2 million readers at a hostile script domain for an hour. How do you find unkeyed inputs and close them?

#### Architectural answer

**1. Root cause / core challenge**

This is **web cache poisoning through an unkeyed input**. The rule it breaks is simple: anything that changes a cacheable response must be part of its cache key, or must be ignored by the origin.

Front Door builds its cache key from the path and query string. Learn documents query-string behaviours (ignore, use, include or exclude specified parameters), but no option to key on request headers. So a header that changes the response is invisible to the cache. One request with the header produces a page whose script links point elsewhere, and that page is stored under the plain homepage key until its TTL (here, an hour) expires.

It probably wasn't `X-Forwarded-Host`. Learn says Front Door overrides any previous value of that header. Look instead at non-standard host or URL headers that the CMS or a framework component honours, or at a `ForwardedHostHeaderName` remapped to a custom header.

One request rarely reaches every reader. Each edge location keeps its own cache, so read the access log for which PoPs served the poisoned page (cache status `HIT` or `REMOTE_HIT`). Don't assume, and purge globally anyway.

How to prove it:

- Join the poisoned page's first `MISS` in the Front Door access log, by tracking reference (`X-Azure-Ref`), to the origin's request log. Origin logging must record request header names.
- Replay that request against staging with a cache-busting query string, and diff the output.

**2. Production architectural fix**

1. **Contain.**
   - Purge the homepage and section fronts. Purges can take up to 10 minutes to propagate.
   - Add a Front Door WAF custom rule that blocks requests carrying the offending header. `RequestHeader` is a supported match variable.
   - Lower the HTML TTL until the origin fix ships.
2. **Close the origin.** Never build links from request headers. Generate absolute URLs from configured values, and use relative URLs for your own assets:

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

   Learn warns that failing to restrict allowed hosts "might allow a cyberattacker to spoof links generated by the service".
3. **Strip at the edge.** Use a rule set **Modify request header** action with **Delete** for every non-standard forwarding header the origin might read. Reserved headers such as `Forwarded`, `Host` and the `X-Forwarded-*` family can't be modified by rules. If the origin reads `Forwarded`, fix that in the origin.
4. **Don't try to key on the header.** Front Door can't do it, and the attacker controls the value anyway. If content legitimately varies (by edition or language), put the variation in the path or in an included query parameter ([Q153](#sa-m04/h-q153-utm-tags-and-a-consent-cookie-collapse-the-hit-ratio)).
5. **Contain future poisoning in the browser.**
   - Send a `Content-Security-Policy` whose `script-src` lists only your domains.
   - Add Subresource Integrity to third-party scripts.
   - A poisoned link then fails to load instead of running.
6. **Find the remaining unkeyed inputs.**
   - Grep the origin for every read of `Request.Headers`, `Request.Host` and `Request.Scheme` on cacheable routes.
   - Run an authorised header-discovery scan (Param Miner-style) against staging, with its own Front Door profile, never against the live cache.
   - Lock the origin to your Front Door profile ([Q155](#sa-m04/h-q155-locking-an-app-service-origin-to-one-front-door-profile)).
7. **Detect in minutes, not an hour.** A synthetic probe fetches the homepage from several regions and checks every script and link host against an allow-list.

**3. Key trade-offs**

| Control | Gain | Cost |
|---|---|---|
| Canonical base URL in config | Removes the root cause | Per-environment configuration to manage |
| Edge header stripping | Fast, central | Only for non-reserved headers, and a list to maintain |
| CSP with SRI | Limits damage from any future injection | Policy upkeep, and breakage when scripts change |
| Shorter HTML TTL | Smaller poisoning window | More origin load during big stories |

#### Follow-up question and quick answer

> **Follow-up:** The scan finds a header that legitimately switches the page to a mobile layout. What now?
>
> **Quick answer:** Move the variation into the URL (a path or an included query parameter) so that it becomes part of the key. Or render one responsive page and drop the header. A response that varies by an unkeyed input is a poisoning bug waiting for a payload.

> 🔗 **Go deeper:** [CDN and edge](#sd-networking/h-cdn-and-edge) · [OWASP Top 10 for web and APIs](#sec-owasp-web-api)

### Q546. Empty category lists cached for a day

> **Scenario.** An online furniture retailer adds a Front Door rule that overrides cache duration to 24 hours on its category API. During a 3-minute database blip, the origin returned HTTP 200 with empty product lists, and the edge served empty categories for a day. How do you stop soft failures being cached?

#### Architectural answer

**1. Root cause / core challenge**

Two decisions combined. The API turned a failure into a success: when the database call failed, a `catch` returned an empty list with HTTP 200. And the rule set took the TTL away from the origin. Learn describes **Override always** as caching "for the cache duration ignoring the values from origin response directives", applied whenever the response is cacheable. A `GET` that returns 200 is cacheable, so every PoP that missed during the blip stored an empty list for 24 hours.

Learn also says each edge site manages its own cache. The damage was therefore patchy: only PoPs that refreshed during those 3 minutes went empty, so the fault looked random and regional. Nothing alerted, because the origin's error rate never moved.

How to prove it:

- In the access log, filter the category route for `MISS` during the blip window. `ResponseBytes` collapses to a few hundred bytes, and every response has status 200.
- `MatchedRulesSetName` on those rows names the override rule.
- In Application Insights, database dependency failures line up with 200 responses on the category endpoint.

**2. Production architectural fix**

1. **Mitigate.** Fix the origin first, then purge `/api/categories/*` on every domain on the route. Purge can take up to 10 minutes to reach all PoPs, so tell support.
2. **Make failure look like failure.** A dependency failure returns **503 with `Retry-After` and `Cache-Control: no-store`**, never an empty 200. Learn states that Front Door honours `private`, `no-cache` and `no-store` "even if you override the caching behavior by using the Rules Engine". So `no-store` is the one header that beats the bad rule. Learn also notes that Front Door "might be able to serve data from the cache" when the origin returns errors, so an honest 503 can leave the last good list in place.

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

3. **Give the TTL back to the origin.** Change the rule to **Honor origin**, or to **Override if origin missing** as a safety net only. Front Door reads `s-maxage` before `max-age`, so the API can set edge and browser lifetimes separately. Data APIs get minutes, not days.
4. **Treat suspicious emptiness as uncacheable.** If the category index says a category has 140 products and the query returns none, that's a failure, not data. Return 503 and log it.
5. **Check error caching yourself.** Learn's caching page doesn't publish which status codes Front Door caches. Don't rely on a default: send `no-store` on every 4xx and 5xx you don't want cached, and prove it in a test environment.
6. **Guardrails:**
   - A contract test in CI that forces each dependency to fail and asserts a 5xx with `no-store`.
   - Policy-as-code review that rejects **Override always** on any `/api/*` route.
   - A synthetic probe that asserts known categories are non-empty, run from several regions.
   - An alert on median `ResponseBytes` per route from the access log.
   - Keep Front Door's health probe off the database: a dependency-coupled probe can mark every origin unhealthy at once.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Honour origin TTLs | Each response states its own freshness | Every endpoint must set headers correctly; missing headers fall back to 1–3 days unless a fallback rule exists |
| 503 plus `no-store` on failure | Nothing broken is cached | During an outage, PoPs without a good copy show errors |
| Short TTL on empty results | A real empty category still caches briefly | More origin traffic for sparse categories |
| Serving last good from an app cache | Users see slightly stale furniture, not nothing | Needs `HybridCache` or Redis and a staleness flag |

#### Follow-up question and quick answer

> **Follow-up:** Marketing wants the 24-hour edge TTL back for speed. What do you give them?
>
> **Quick answer:** Long edge TTLs only on versioned or rarely changing responses, set by the origin with `s-maxage`, plus `no-store` on every failure path. Then a bad response can't outlive the fault, and a good one can still be cached for as long as the business accepts.

> 🔗 **Go deeper:** [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages) · [TTLs: how long is "fresh enough"?](#sd-caching/h-4-ttls-how-long-is-fresh-enough) · [Q171. Database-coupled probe drops new connections](#sa-m04/h-q171-database-coupled-probe-drops-new-connections)

### Q547. Chunk-load errors after every SPA release

> **Scenario.** A SaaS analytics dashboard serves its single-page app through Front Door. After each release, about 10% of users see a blank screen with chunk-load errors for hours, and purging fixes it only sometimes. What caching contract between index.html and hashed bundles was broken, and how do you release without relying on purges?

#### Architectural answer

**1. Root cause / core challenge**

The contract is simple. `index.html` is the **mutable pointer**: it must always be revalidated. Hashed bundles such as `app.3f9a1c.js` are **immutable content**: they can be cached for a year, and must stay available as long as any cached pointer refers to them. The release broke both halves.

- **The pointer was cached.** The origin sent no `Cache-Control` on `index.html`. Learn says Front Door then picks a random duration between one and three days. Each PoP has its own copy and its own expiry, so some PoPs serve the old `index.html` long after the release. Browsers apply their own heuristic caching on top.
- **The old content was deleted.** The pipeline replaced the whole build folder, so the old chunks no longer exist.
- **The SPA fallback made it worse.** The host rewrites unknown paths to `index.html` for client-side routing. A request for a missing `app.3f9a1c.js` returns HTML with status 200. The browser fails to parse it as JavaScript, which is the chunk-load error. Front Door can cache that HTML under the chunk's URL, for one to three days.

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

- Purge takes up to 10 minutes to reach every PoP.
- It can't reach browser caches or service workers.
- If it runs while a rolling deployment still has old instances, the next miss can refill a PoP with the old pointer or another fallback page.

How to prove it: in the access log, find `.js` paths whose response is HTML, or whose `ResponseBytes` matches `index.html`. Then compare `index.html` from several regions.

**2. Production architectural fix**

1. **Mitigate.** Re-upload the previous release's assets. Purge `/index.html`, `/` and the poisoned chunk paths.
2. **Set the headers explicitly:**

| Resource | `Cache-Control` | Why |
|---|---|---|
| `index.html` and other entry documents | `no-cache` | Front Door doesn't cache it, and browsers revalidate every load |
| `/assets/*` with a content hash | `public, max-age=31536000, immutable` | The URL changes when the bytes change |
| `version.json` | `no-store` | Lets the client detect a new release |

3. **Make deployments additive.** Upload new hashed assets first and never delete on deploy. Switch `index.html` last, so the pointer never refers to assets that don't exist yet. Keep old assets for a retention window longer than the longest session, then delete them with a separate job (illustrative: the last 5 releases or 30 days).
4. **Fence the fallback.** Rewrite to `index.html` only for navigation requests: paths with no file extension that accept `text/html`. A missing `/assets/*` path returns a real 404 with `no-store`.
5. **Make the client forgiving.** On a chunk-load error, reload once, with a session flag to prevent loops. Poll `version.json` so long-open tabs offer a refresh. If there is a service worker, its update flow must follow the same contract.
6. **Use one atomic origin switch.** Swap App Service deployment slots or switch storage prefixes, so a PoP can't see half a release.
7. **Guardrail.** After every deploy, a smoke test fetches `index.html` through Front Door from several regions. It parses every asset URL and checks each one returns 200 with a JavaScript or CSS content type.

**3. Key trade-offs**

- **`no-cache` on `index.html`:** every page load reaches the origin, but the file is small and the cost is predictable. An `s-maxage` of a minute (illustrative) is a reasonable compromise if origin load matters.
- **Keeping old assets:** some extra storage, in exchange for no broken sessions. This is cheap.
- **Fencing the fallback:** a routing rule to maintain, and deep links need tests.
- **Purge as a release step:** asynchronous and blind to browsers. Keep it for incidents.

#### Follow-up question and quick answer

> **Follow-up:** A new release changes an API contract, so old tabs running old JavaScript now fail. Does caching fix that?
>
> **Quick answer:** No: that is an API versioning problem. Keep the API backward compatible for at least the asset retention window, or have the API return a "client too old" signal that the app turns into a refresh prompt.

> 🔗 **Go deeper:** [Code: telling caches what to do](#sd-networking/h-code-telling-caches-what-to-do) · [Deploy is not release](#services-deployments/h-deploy-is-not-release) · [Q152. Stale European prices after a successful purge](#sa-m04/h-q152-stale-european-prices-after-a-successful-purge)

### Q548. Firmware rollout to 2 million cars from a cold edge

> **Scenario.** A connected-car maker pushes a 4 GB firmware image to 2 million vehicles in one window. Every edge location is cold, hundreds of them pull the image from the Blob Storage origin at once with range requests, and egress costs spike. How do you design origin protection, staggered rollout and URL versioning?

#### Architectural answer

**1. Root cause / core challenge**

First, size the job. 4 GB × 2,000,000 = **8 PB** delivered to vehicles. No cache design removes that, so the delivery bill is mostly honest. The avoidable spike sits between the edge and the origin. Front Door object chunking fetches large files in **8 MB chunks**, so one image is about 500 chunk requests. If, illustratively, 300 PoPs each fill once, that is about 1.2 TB from the origin, which is trivial next to 8 PB. When origin traffic is far larger than that, look for these causes:

- **A fragmented cache key.** Per-vehicle SAS tokens or query parameters, with **Use Query String** on the route, make each car a unique cache key. Then every car pulls 4 GB from Blob Storage.
- **The cold-start herd.** Every car starts at once, so each PoP sees simultaneous misses on the same chunks. Learn doesn't document whether concurrent misses at one PoP are merged into one origin fetch, so assume they aren't.
- **Overwritten blobs.** Learn warns that inconsistent `Last-Modified` values on content over 8 MB cause validator mismatches, partial downloads and 5xx errors. Re-uploading the same name mid-campaign does exactly that, and cars retry.
- **Bypass.** Learn says Front Door's pricing removes the separate egress charge from Azure regions to Front Door. If the **storage account** shows internet egress, cars are reaching Blob Storage directly, for example through a fallback URL in the manifest.

Learn's current targets list up to 5,500 read requests per second for a single blob on the hot tier. Hundreds of prefetching PoPs plus retries can exceed that and trigger 503s.

How to prove it:

- Access log: count distinct `RequestUri` values per firmware path. More than one means a fragmented key.
- Look at the `MISS` and `PARTIAL_HIT` share by `Pop`.
- Storage metrics: egress and transactions split by response type.

**2. Production architectural fix**

1. **Mitigate.** Pause cohort admission at the campaign service. Set the route's cache key to **Ignore Query String**, or **Include Specified** with the version parameter only.
2. **Use immutable, versioned URLs**, for example `/fw/{model}/{version}/{sha256}.bin`, served with `Cache-Control: public, max-age=31536000, immutable`. Never overwrite a blob: a fix ships as a new version. That keeps `Last-Modified` stable, so revalidation never matters.
3. **Separate authorisation from bytes.** The campaign API authenticates the vehicle and returns the URL and the signed manifest. The image itself is code-signed, and encrypted if it is confidential, so the edge can cache one copy for everyone. Learn warns that SAS tokens in the cache key force a fetch from origin for each token.
4. **Protect the origin:**
   - Use Front Door Premium with **Private Link** to the storage account, and deny public network access. Premium request charges are higher, so check the pricing page.
   - Add a second storage account in another region as a lower-priority origin in the origin group, filled by object replication.
   - Learn's log reference shows a parent-cache tier (`REMOTE_HIT`, origin shield). It has no setting you control, so don't count on it.
5. **Stagger the rollout.** Admit cohorts of 1%, then 5%, 25% and 100% (illustrative), gated on install success and origin health. The 1% canary is spread across every market, so it warms the PoPs that the larger cohorts will use. I found no documented pre-load for Standard or Premium. Each car also adds random jitter to its start time within its slot.
6. **Make clients resumable.** Cars resume from the last verified chunk with `Range` requests, back off with jitter on 5xx, honour `Retry-After`, and verify the hash before install.
7. **Cut the bytes.** Ship delta images per source version, compressed. This is the only lever that shrinks 8 PB. Serve them from a dedicated download hostname and profile.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Public, signed and optionally encrypted image | One cache copy serves every car | Key management for encryption, and you can't revoke a URL |
| Staggered cohorts | Warm edges, a smaller blast radius and rollback points | The campaign takes days, not hours |
| Delta updates | Far fewer bytes | One artefact per source version, and more build and test effort |

#### Follow-up question and quick answer

> **Follow-up:** A safety recall needs the update on every car within 48 hours. What changes?
>
> **Quick answer:** Compress the cohorts but keep them. Prioritise affected models and markets, and accept a higher origin peak sized in advance with storage replicas. The gate becomes install telemetry per hour, not per day.

> 🔗 **Go deeper:** [CDNs and the edge: bringing the far end closer](#sd-networking/h-cdns-and-the-edge-bringing-the-far-end-closer) · [Strategy 4: Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting) · [Q158. Patch downloads starve a latency-sensitive login API](#sa-m04/h-q158-patch-downloads-starve-a-latency-sensitive-login-api)

### Q549. UK-only personal data behind a global edge

> **Scenario.** A health insurer's claims portal wants member documents and API responses cached at the edge for speed, but its data protection officer says personal data must not be stored outside the UK. What may Front Door cache, what must bypass the edge, and how do you evidence the control to an auditor?

#### Architectural answer

**1. Root cause / core challenge**

Front Door is a global, non-regional service. Microsoft's EU Data Boundary documentation says Front Door and Azure CDN "cache data at global edge locations on behalf of the customer", and transfer customer data. Learn documents no setting that pins a profile to UK PoPs.

Which PoP serves a request is decided during DNS resolution. Learn warns that when the user's location isn't available, routing uses the **resolver's** location. Traffic also fails over to the next optimal PoP. So a member on holiday, on a foreign resolver, or caught in a failover is served from a non-UK PoP. If caching is on, that PoP stores the response.

That gives you the rule. Anything Front Door caches must be content you would publish to the world. Personal data must never be cacheable at the edge.

There is a second question the DPO must answer: **transit**. Even with caching off, TLS ends at the PoP, so personal data is decrypted and processed there in memory. Whether that counts is a legal call. Get DPO and legal sign-off, and record it in the DPIA.

**2. Production architectural fix**

1. **Classify by route, not by file type:**

| Content | Edge behaviour |
|---|---|
| JS, CSS, fonts, public images and help pages | Cache on a `/static/*` route |
| Member documents, claims API, anything after sign-in | Route with **caching disabled** |
| Downloads of personal documents | Short-lived links served from UK storage, or through the no-cache route |

Learn recommends exactly this: separate routes for static and dynamic content, with caching disabled on the dynamic one. With caching disabled, Front Door doesn't cache "irrespective of the origin response directives".

2. **Add defence in depth at the origin.** Every authenticated response carries `Cache-Control: private, no-store`. Front Door honours these even when a rules-engine override says otherwise. **Watch out:** Learn says requests with an `Authorization` header aren't cached *unless* the response says `public`, `s-maxage` or `must-revalidate`. A shared middleware that stamps `public` would make authenticated responses cacheable as soon as someone enables caching on that route.
3. **Keep personal data out of URLs and logs.** Front Door access logs record `ClientIp` and the full `RequestUri`, including the query string. Use opaque IDs in paths, and send diagnostic logs to a Log Analytics workspace in UK South.
4. **If the DPO rules out transit,** put the authenticated portal behind Application Gateway with WAF in UK South, with UK West for DR. Keep Front Door for the public static site only.
5. **Evidence for the auditor:**
   - Routes defined in Bicep, with pull request review and an owner for each route.
   - A CI gate (PSRule or a script on `az afd route list`) that fails if any route serving `/api/*` or `/documents/*` has a cache configuration.
   - Synthetic authenticated tests from several regions. They assert `Cache-Control: private, no-store` and an `X-Cache` of `CONFIG_NOCACHE` or `PRIVATE_NOSTORE`.
   - A monthly KQL report showing zero cache hits on sensitive routes, plus activity-log extracts of every profile change.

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

- **No caching on personal routes:** every call goes to the UK origin. Split TCP and Front Door's backbone still help latency, and Redis or `HybridCache` at the origin can absorb the load.
- **Front Door for static only:** the full edge benefit for the bulk of the bytes, and no personal data stored at the edge.
- **UK-only Application Gateway entry:** the strongest residency story. But you lose global PoPs, and DDoS and WAF protection become regional.
- **Evidence automation:** some pipeline work, but audits become a query, not a debate.

#### Follow-up question and quick answer

> **Follow-up:** Could you cache personal documents encrypted, with keys held in the UK?
>
> **Quick answer:** Technically, yes: the edge would hold only ciphertext. But the DPO and legal team must decide whether encrypted personal data stored abroad meets the rule. Key distribution to browsers also adds risk. For claims documents, the latency gain rarely justifies it.

> 🔗 **Go deeper:** [Azure Front Door (Standard or Premium)](#sd-networking/h-azure-front-door-standard-or-premium) · [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages) · [Q180. Routing EU tenants to EU regions only](#sa-m04/h-q180-routing-eu-tenants-to-eu-regions-only)

### Q550. Two-second live scores at 200,000 RPS

> **Scenario.** A sports-data API serving 200,000 RPS of live scores must reflect changes within 2 seconds. Do you micro-cache at Front Door with 1-second TTLs, cache in Azure Managed Redis behind the API, or both? How do micro-TTLs behave across many edge locations, and what does each option cost?

#### Architectural answer

**1. Root cause / core challenge**

The 2 seconds is a **freshness budget**, and every layer spends some of it:

- feed ingestion;
- the edge TTL;
- any origin cache TTL;
- the client's polling interval.

With 1-second edge TTLs and clients polling every second, the worst case is already about 2 seconds before ingestion lag. So polling alone can't meet the target. Caching layers trade freshness for load, and the budget only covers one of them.

Micro-TTLs at the edge don't make one global cache. Learn says each Front Door edge site manages its own cache. With a 1-second TTL, **each active PoP refetches each hot key about once a second**. Origin load is roughly active PoPs × hot keys per second. Illustratively, 150 PoPs × 50 live matches gives 7,500 RPS: a 96% cut from 200,000.

That is the best case. Learn doesn't document whether simultaneous misses at one PoP are collapsed into one origin request. A busy PoP serving 20,000 RPS on one key, with a 20 ms origin fetch, could send about 400 requests in each refresh window. Measure the real figure from the access log: `MISS` counts per `Pop` per second.

Learn also says Front Door makes no guarantee about how long content stays cached. Expect extra misses as entries are evicted.

**2. Production architectural fix**

Use both caches, but split the jobs and make the hot path push.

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

1. **Push for open screens.** The ingestion service writes each change once and publishes it through Azure Web PubSub or Azure SignalR Service. Latency is ingestion plus fan-out, with no TTL in the path. Most of the 200,000 RPS is usually the same screens polling, and push removes it.
2. **Write-through Redis, not cache-aside.** The ingestion service writes the latest score per match, with a version, into Azure Managed Redis. The API never reads the database on the hot path, so there is no stampede behind the cache.
3. **An L1 in front of Redis.** Each match is one hot key on one shard. `HybridCache` with a 0.5-second `LocalCacheExpiration` (illustrative) makes Redis load roughly instances × matches × 2 per second. It also allows only one concurrent factory call per key per instance.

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

4. **Edge micro-cache for pollers and partners.** Use `s-maxage=1` from the origin, honoured by the route. Include only the match ID in the cache key, so stray parameters can't fragment it.
5. **Check the budget end to end.** A probe compares the feed timestamp with what clients see, through both push and the edge, and alerts at 1.5 seconds.

**3. Key trade-offs**

| Option | Origin effect | Cost drivers (check the pricing pages) |
|---|---|---|
| Edge micro-cache only | About PoPs × keys per second, if misses collapse | Front Door still bills every request and byte delivered; the cache saves origin compute, not edge charges |
| Redis behind the API only | All 200,000 RPS reach API compute | API instances, plus Redis throughput and hot-shard headroom |
| Both, plus L1 | Origin and Redis load bounded by PoPs, instances and keys | Two caches to run, and freshness spent twice |
| Push | Requests fall to connections plus change events | Connection units and messages; fan-out grows with subscribers × change rate |

#### Follow-up question and quick answer

> **Follow-up:** A goal is scored. How do you stop polling clients seeing the score go backwards between PoPs?
>
> **Quick answer:** Put a monotonic version in every payload, and have clients ignore anything older than the version they hold. Different PoPs will briefly disagree, but no client ever regresses.

> 🔗 **Go deeper:** [Real-time on Azure: Web PubSub vs SignalR Service](#sd-networking/h-real-time-on-azure-web-pubsub-vs-signalr-service) · [A caching stack that survives match night](#services-scale/h-2-a-caching-stack-that-survives-match-night) · [Q498. Choosing a one-way push transport for 200,000 browsers](#sa-m10/h-q498-choosing-a-one-way-push-transport-for-200-000-browsers)


> **Module 11 is complete.** Module 12 (Azure SQL and SQL Server at scale, Q551–Q600) comes next; its titles are in [Index Part 3](#sa-index-3/h-module-12-relational-databases-azure-sql-sql-server-at-scale-q551-q600).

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
