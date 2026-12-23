---
title: Module 20 answers · HA, Observability and Live Debugging (Q951–Q1000)
track: Solution Architect Interview Encyclopedia
date: 2026-12-12
summary: Full architecture answers to the Module 20 scenarios. They are about keeping a live system recoverable and easy to explain. Topics are multi-region DR, RTO and RPO and chaos engineering, OpenTelemetry, sampling and telemetry cost, SLOs, burn-rate alerting and KQL correlation, live debugging of .NET 10 services with crash, hang and memory dumps, CPU traces, packet captures and socket problems, blocking chains and race reproduction, and incident command with blameless post-mortems. Each answer gives the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

This page answers the last 50 interview cases, on staying available, seeing what your system does and debugging it live. When something fails at night, clear evidence matters more than guesses.

## Learning objectives

After reading this page, you'll be able to:

- Plan recovery across regions with realistic time and data loss targets
- Collect traces and logs at a sensible cost without losing the evidence
- Set alerts on service goals that match what users experience
- Capture and read dumps, traces and packet captures safely
- Run an incident and a blameless review that lead to real change

## In short

This page holds the full answers to Module 20. It is the last module of the [Solution Architect Interview Encyclopedia](#sa-index-4).

The questions ask you to keep a live system recoverable and easy to explain. They also ask you to prove a cause before you change anything. The topics are:

- multi-region DR (disaster recovery), RTO/RPO and chaos engineering (breaking things on purpose to test them). RTO is how long you may be down. RPO is how much data you may lose;
- OpenTelemetry, Application Insights, sampling and telemetry cost;
- SLOs (reliability targets), burn-rate alerting and KQL correlation;
- live debugging with crash, hang and memory dumps;
- CPU traces, packet captures and socket exhaustion (no free network connections);
- blocking chains, race reproduction, incident command and blameless post-mortems.

**All 50 answers are here: Q951–Q1000.** The titles are also listed in [Index Part 4](#sa-index-4/h-module-20-high-availability-observability-live-production-debugging-q951-q1000).

Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid).

[Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns), [Module 6 answers](#sa-m06) (messaging and event streaming).

[Module 7 answers](#sa-m07) (GenAI, LLMs and RAG), [Module 8 answers](#sa-m08) (AI agents and Responsible AI), [Module 9 answers](#sa-m09) (.NET runtime and concurrency).

[Module 10 answers](#sa-m10) (.NET web APIs and data access), [Module 11 answers](#sa-m11) (caching and distributed state), [Module 12 answers](#sa-m12) (Azure SQL and SQL Server).

[Module 13 answers](#sa-m13) (PostgreSQL at scale), [Module 14 answers](#sa-m14) (NoSQL and globally distributed databases), [Module 15 answers](#sa-m15) (cloud data warehouses, Snowflake and analytics).

[Module 16 answers](#sa-m16) (vector databases and hybrid search), [Module 17 answers](#sa-m17) (data engineering and lakehouse pipelines), [Module 18 answers](#sa-m18) (identity protocols) and [Module 19 answers](#sa-m19) (zero trust and DevSecOps).

We checked product behaviour, defaults, limits, versions and dates in December 2026. The sources were Microsoft Learn, the .NET diagnostics documentation, the OpenTelemetry, Kubernetes, PostgreSQL and SQL Server documentation and the EU regulatory texts. The pages we used are listed under Sources.

- Where a scenario assumes something the documentation does not confirm, the answer says so.
- Anything we could not confirm is marked "check the current docs".
- KQL, SQL, shell, debugger or C# snippets marked "shape only" show the idea. They are not tested scripts.
- The live-debugging answers say what to capture, with which tool, what you expect to see and how you prove the cause.
- The post-mortem answers are blameless and name no individual.
- Timings and volumes not in a scenario are illustrative.
- No prices are given apart from the scenarios' own figures.
- All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, and the hidden limit or link. Also how to prove it with a metric, log or query. |
| **2. Production architectural fix** | First reduce the harm, then the lasting fix, then the guardrail. It has the exact Azure settings and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs and when you would choose differently. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it. Then spend two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you pick a bigger SKU (size tier) before you name the real limit.

## Multi-region DR, RTO/RPO and chaos engineering (Q951–Q958)

**DR** means disaster recovery, getting service back after a big failure. These cases show what hides behind a test that passed.

### Q951. Hidden regional dependencies behind a four-hour DR test

> **Scenario.** A UK car insurer's recovery test brings up the Azure SQL failover group and second AKS cluster in 12 minutes. But the service is unusable for four hours, because images, secrets and build agents exist only in the main region. How do you find every hidden regional need and prove a one-hour RTO?

> **The idea:** Starting the platform isn't the same as serving users. List everything the second region needs, including images, secrets and build tools.

#### Architectural answer

**1. Root cause / core challenge**

The test measured **infrastructure** RTO (time to start the platform). It did not measure **service** RTO (time until users can work again). The database and the cluster came up. But the cluster could not pull a single image, read a secret or receive a fix:

- **Container Registry.** The registry (the store for container images) was in one region only. New pods in the second cluster sat in `ImagePullBackOff` (cannot download the image).
- **Key Vault.** Microsoft can fail a vault over to its paired region. This is best effort and "likely to occur after a significant delay". After that the vault is read-only. So the workloads were waiting for a recovery that the insurer does not control.
- **Build agents.** The self-hosted agents were in the primary VNet (private network). So nobody could rebuild, redeploy or ship a fix from the DR region.

Learn's failover group page states the rule. Every component must be "resilient to the same failures" and recover within the application's RTO. The three that failed here are rarely the only ones. Expect more of the same kind:

- Terraform state;
- private endpoints and DNS links;
- federated credentials tied to the primary cluster's OIDC issuer (its identity server address);
- certificates;
- partner IP allowlists that only know the primary NAT Gateway addresses.

**How to prove it:** build the dependency list in three ways and compare them.

- **Declared:** your infrastructure code (IaC) plus Azure Resource Graph, grouped by region.
- **Observed:** `AppDependencies` targets, and Container Insights events such as `ErrImagePull`.
- **Tested:** cut the DR region off from the primary and see what breaks.

**2. Production architectural fix**

1. **Registry.** Move to Premium and add a copy (geo-replica) in the DR region. Geo-replication requires Premium. The copies are active-active, and they catch up with each other after a short delay (eventual consistency). Learn gives two warnings:
   - A pull straight after a push can fail with `manifest unknown`. Make deployments wait for the replication webhook.
   - ACR Tasks and registry configuration changes depend on the **home** region. So build images in your pipeline, not in ACR Tasks.
2. **Secrets.** Create one vault per region, with soft delete and purge protection. The pipeline (or the rotation job) writes every secret to both vaults. Each cluster's Secrets Store CSI driver reads its **local** vault through a private endpoint in its own VNet. For an RTO of one hour, never rely on Microsoft-managed vault failover.
3. **Delivery path.** Run an agent pool in both regions. Keep IaC state in geo-zone-redundant storage. Point the DR cluster's GitOps agent at the same repository. Every release deploys to both regions, so DR runs the current version.
4. **Identity and network.** Do this before the drill. On each workload identity, create a federated credential for the DR cluster's OIDC issuer. Grant role assignments on the DR resources. Partners must allow the DR outgoing IP addresses.
5. **Prove it with isolation.** In a game day (a planned practice of failure), add deny rules from the DR subnets to the primary region's address ranges. The Chaos Studio NSG Security Rule fault can apply these rules and remove them. Then run the runbook. Start the clock when you declare the disaster. Stop it when the synthetic (scripted test) "quote and bind a policy" journey passes, not when the pods are Running. A sensible target is three drills in a row under 45 minutes with no manual hotfixes (illustrative). Keep the timeline as evidence.
6. **Guardrail.** Fail CI when a resource tagged for the workload has no DR copy and no recorded exception:

```kusto
// Azure Resource Graph - shape only, check tag names in your estate
resources
| where tags['workload'] =~ 'motor-quote'
| where location !~ 'global'
| summarize regions = make_set(location) by type
| where array_length(regions) < 2
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| ACR geo-replica | Pulls still work if a region is lost | Premium tier, and you pay for storage per copy |
| Vault per region | No waiting for Microsoft-managed failover | You write the secret sync code, so test it |
| Isolation game day | Finds dependencies nobody wrote down | Needs a quiet time and a fast way to undo |
| Deploy to both regions | DR always runs the current release | Every release gets slower and costs more |

#### Follow-up question and quick answer

> **Follow-up:** Six months after you fix this, how do you know the DR region has not slowly become different again?
>
> **Quick answer:** Run the DR copy of the system all the time, not once a quarter. Each day, send a synthetic journey through a private Front Door route to the DR origin, and run the Resource Graph check in every pipeline. Treat a failed DR test like a production alert, because one day DR will be production.

> 🔗 **Go deeper:** [The hidden regional dependencies](#az-bcdr/h-the-hidden-regional-dependencies) · [DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days) · [Q187. Primary region outage freezes the management plane](#sa-m04/h-q187-primary-region-outage-freezes-the-management-plane)

### Q952. One business RPO across SQL, blobs and search

> **Scenario.** After a regional failover, a delivery marketplace's Azure SQL second copy is seconds behind, and its copied blob storage minutes behind. Its search index must be rebuilt. 3,000 shipments point to proof-of-delivery files that do not exist. How do you set one data loss limit (RPO) across stores and fix data after failover?

> **The idea:** Each data store copies on its own delay. After failover they disagree, so set one target and plan how to repair gaps.

#### Architectural answer

**1. Root cause / core challenge**

Each store has its own recovery point (the moment its copy is up to date to). The application assumed they all had the same one.

- **Azure SQL.** The failover group copies data asynchronously (after the write is done). Its RPO is "equal to or greater than 0". `replication_lag_sec` in `sys.dm_geo_replication_link_status` measures the gap, usually seconds.
- **Blob storage (GRS, copy to a second region).** It also copies asynchronously. **Last Sync Time** (LST) marks the newest data that is sure to be on the second copy. Plain GRS has no promised limit (SLA) on the delay. An unplanned failover loses everything written after LST, for good. It also changes the account to LRS (one region only). The point-in-time restore window for blobs starts again from the failover.
- **AI Search** does not copy between regions. Learn's page for the service (now branded Foundry IQ) says a search service is single-region. So you rebuild the index from the source data. That costs recovery time (RTO), not data (RPO).

The app uploaded each proof-of-delivery (POD) photo, and then saved the shipment row that points to it. Inside the primary region, this order was correct. Across regions, SQL was faster.

The row reached the second region in seconds, but the photo was still waiting to be copied. Those are the 3,000 rows that point to nothing.

**One business RPO:** pick one business item, such as a shipment. Its recovery point is the latest time T where **every** store has every write made before T. At failover, the safe cut-off time is:

T_cut = min(SQL `last_commit` on the new primary, storage LST, search watermark)

Tell the business the RPO per item. For example: "a delivered shipment never loses its POD; at most N minutes of uploads need capturing again". Report it as a number of records, not only minutes.

**2. Production architectural fix**

**During the incident (match the stores before you reopen):**

```shell
# Capture watermarks BEFORE an unplanned failover (it disables geo-replication)
az storage account show -n podstore -g rg-pod \
  --expand geoReplicationStats \
  --query geoReplicationStats.lastSyncTime -o tsv
```

```sql
-- shape only: on the new primary, find rows newer than the cut
DECLARE @cut datetime2 = '2026-12-12T09:41:07';  -- min of the watermarks
SELECT ShipmentId, PodBlobUri, PodUploadedUtc
FROM dbo.Shipment
WHERE PodUploadedUtc > @cut AND PodState <> 'GeoDurable';
```

Check that each listed blob exists. Mark missing ones `MissingAfterFailover`. Ask the driver app or carrier to capture them again. Show customers "proof of delivery re-syncing". Rebuild the search index from SQL **after** this matching.

```mermaid
flowchart LR
    A["Failover declared"] --> B["Capture LST and<br/>SQL last commit"]
    B --> C["Work out the safe cut-off time"]
    C --> D{"Rows after cut?"}
    D -->|"yes"| E["Check blob exists"]
    E --> F["Re-capture or mark missing"]
    D -->|"no"| G["Rebuild search from SQL"]
    F --> G
    G --> H["Reopen writes"]
```

**Lasting design:**

1. **Record when data is safe in both regions.** A POD row starts as `Uploaded`. It moves to `GeoDurable` once LST passes its upload time. The driver app keeps its local copy until the API reports `GeoDurable`. The device works as an outbox (a safe holding place for resending). So the business RPO for PODs becomes zero.
2. **Limit the gap.** Turn on **geo priority replication** for the POD account. Its SLA keeps LST at 15 minutes or less for 99% of the billing month, for block blobs only. It has exclusions: append or page blob use in the last 30 days, and backlogs above 35 Gbps or 100 CopyBlob requests per second. An unplanned failover turns it off until you turn it on again. Billing began on 1 January 2026.
3. **For small, high-value files,** think about writing to a storage account in the DR region at the same time (synchronous dual write).
4. **Search.** Feed a second search service in the DR region from the same pipeline. Record an index watermark (the highest `rowversion` indexed).
5. **Guardrail.** Alert when rows stay `Uploaded` for longer than 15 minutes (illustrative). Every DR drill runs the matching step, and the business approves the RPO for each store.

**3. Key trade-offs**

- **Device outbox:** POD RPO is zero. You pay with device storage and a more complex app.
- **Geo priority replication:** the delay has a limit backed by an SLA, at a cost per GB. It is still minutes, not zero.
- **Match before reopening:** recovery takes longer, but there are no silent data errors. Reopen reads first if allowed.
- **Second search service:** pay for standby capacity, or include the rebuild time in your RTO.

#### Follow-up question and quick answer

> **Follow-up:** Why not make the SQL commit wait until the blob is copied to the other region?
>
> **Quick answer:** LST is one marker for the whole account. It can be minutes behind, and you get no confirmation per write. So every POD upload would wait for minutes. Record the safety state and confirm it later. If a file truly cannot be lost, write it to two regions at the same time.

> 🔗 **Go deeper:** [Storage redundancy and what failover actually does](#az-bcdr/h-storage-redundancy-and-what-failover-actually-does) · [Databases and messaging: DR is a data problem first](#az-bcdr/h-databases-and-messaging-dr-is-a-data-problem-first) · [Q268. Geo-DR failover strands 400,000 in-flight messages](#sa-m06/h-q268-geo-dr-failover-strands-400-000-in-flight-messages)

### Q953. Active-active, warm standby or pilot light per capability

> **Scenario.** A global ticket site peaking at 40,000 RPS during ticket sales wants both of two regions live, and finance estimates 2.1 times today's cost. Orders need a 15-minute RTO and almost no data loss. The catalogue can lose an hour. Do you choose active-active, warm standby or pilot light per feature, and why?

> **The idea:** Recovery targets belong to each business feature, not the whole system. Give each one only the standby it needs.

#### Architectural answer

**1. Root cause / core challenge**

"Active-active or not" is the wrong thing to decide. RTO and RPO belong to each **capability** (each thing the business does). And active-active does not give you the hardest one, an RPO near zero for orders:

- **Azure SQL** geo-replication is asynchronous, with an RPO of zero or more.
- **Cosmos DB with multi-region writes** gives an RPO under 15 minutes at session, consistent prefix and eventual consistency. Strong consistency **cannot** be used with more than one write region.
- **Only Cosmos DB with one write region and strong consistency** gives an RPO of 0. The price: in 99% of cases (p99), a write takes up to twice the round trip between the farthest regions plus 10 ms. Accounts spanning more than 5,000 miles need support to turn it on.

Active-active writes also create a bug with seats. Two regions can each accept a hold on seat K-14. Then "last writer wins" sells the seat twice.

**Where the 2.1 comes from:** each region must handle the full 40,000 RPS when the other fails. That means 2 × peak compute, plus replication and data leaving the region (egress).

**2. Production architectural fix**

Put the capabilities into tiers:

| Capability | Pattern | Why |
|---|---|---|
| Edge, waiting room, static content | Active-active | Keeps no state and is cheap. It protects the on-sale itself. |
| Seat inventory and orders | Warm standby, one home region per event | One writer per event, with a 15-minute RTO |
| Payments | Provider-side idempotency (a repeat has no extra effect) | Safe to send again after a failover |
| Catalogue and search | Pilot light (only a minimum is running), with reads served from the edge | An RPO of one hour allows geo-restore or a rebuild |

1. **Give each event one home region.** All seat and order writes for that event go to its home region. So one place decides the order of writes for each on-sale, and no seat is sold twice. A failover moves the event's home. It never merges two histories.
2. **Make "near-zero" a number.** If the business means zero, use Cosmos DB with one write region and strong consistency. Pick two regions close enough to keep write time acceptable. If it means seconds, use an Azure SQL failover group with customer-managed failover (you decide when). Then compare the missing seconds with the payment provider's records.
3. **Use idempotency keys** (a unique ID per request) on order submit and payment capture. Then clients that retry after a failover cannot charge twice.
4. **Warm compute, scaled up on a schedule.** Normally keep the standby at about 30% capacity (illustrative). For announced on-sales, scale it to full size before the sale window. You pay active-active prices only for the hours that need it. Reserve capacity in the standby region for big on-sales. On-demand capacity reservations are one option; check current AKS support.
5. **Catalogue.** Use geo-redundant storage or geo-restore. The CDN serves cached pages. The search index is rebuilt or fed by a second pipeline.
6. **Prove the 15 minutes** with a game day during a fake on-sale. Move one event's home region while load is running.

**Cost, illustrative only:** assume the data tier is 35% of today's spend and compute is 65%.

- Copied data tier: +0.35
- Warm compute at 30%: 0.65 × 0.3 ≈ +0.20
- Edge active-active and replication traffic: about +0.05
- **Total: about 1.6×** before the extra scaling for on-sales, compared with finance's 2.1×.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Full active-active | Lowest RTO everywhere | About 2.1×, and seat conflicts unless each event has a home |
| Warm standby with a home per event | No double selling, 15-minute RTO | A failover moves events, so you need a practised runbook |
| Strong consistency for orders | RPO of 0 | Every order waits for a write across regions |
| Scheduled scale-up | Full capacity only when needed | You must know when the peaks are |

Choose full active-active only when the on-sale itself cannot pause for 15 minutes, and the home-per-event logic is proven.

#### Follow-up question and quick answer

> **Follow-up:** Why not use Cosmos DB multi-region writes for seats with a custom conflict resolver?
>
> **Quick answer:** A resolver runs after both regions have already accepted the write. By then both buyers have a confirmation. Seats need one place that decides for each event before the confirmation. So send each event to one home region, and on failover move the home instead of merging.

> 🔗 **Go deeper:** [The DR ladder: five strategies from cheap to bulletproof](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof) · [Conflicts: when two regions disagree](#sd-multi-region/h-conflicts-when-two-regions-disagree) · [Q682. Multi-region writes or failover for an EU CRM](#sa-m14/h-q682-multi-region-writes-or-failover-for-an-eu-crm)

### Q954. Grey failure triggers and partial failover for payments

> **Scenario.** During a partial regional problem, a UK retail bank's payments API runs 40% slower and 3% of storage calls fail, but nothing is down. The recovery guide covers only "region lost", and the incident call debates failover for 50 minutes. How do you define partial failure triggers, who decides and partial failover?

> **The idea:** A **grey failure** is slow or partly broken rather than down. Health checks miss it, so define triggers and a decision owner in advance.

#### Architectural answer

**1. Root cause / core challenge**

This is a **grey failure**: the service works badly, but it is not down. Several gaps came together:

- **Every health check said "up".** Front Door probes and the failover group only see up or down. So a slow 200 OK counts as healthy.
- **Retries made it worse** by adding more load.
- **The runbook had only one trigger,** "region lost". It had no limits, no owner and no smaller actions. So the incident call argued instead of acting.

The waiting had a hidden cost. While the primary can still be reached, you can still fail over **without losing data**:

- A planned failover of an Azure SQL failover group copies everything first, then switches. It works only while the primary can be reached.
- A storage account's customer-managed planned failover expects no data loss. Learn lists the case "another service is preventing your workloads from functioning properly".

Every minute of debate risks turning a safe move into a forced failover with data loss. A UK bank also has a legal time limit. Since 31 March 2025, firms must be able to stay within the impact tolerance (the most harm allowed) of each important business service. Payments is one of them.

**How to prove it:** compare user-facing SLIs (measures of what users get) with each region's dependency telemetry. Measure the SLIs from **outside** the region, using Front Door logs and synthetic payments from the DR region. Storage failure rate and latency should be different between regions, with the other region staying clean.

**2. Production architectural fix**

1. **Trigger on symptoms.** Alert on burn rate (how fast the error budget is used) over two time windows, as the Google SRE workbook advises:
   - a burn rate of 14.4 over 1 hour with a 5-minute short window;
   - a burn rate of 6 over 6 hours with a 30-minute short window.

   Add a **difference between regions** trigger. For example, a storage failure rate above 1% for 10 minutes in one region while the other region stays below 0.1% (illustrative).
2. **Decision rights.** The accountable executive gives the decision to the incident commander (IC) before any incident. When a trigger fires, the default action runs after a 10-minute limit, unless the IC records a reason to stop (illustrative). The question changes from "should we fail over?" to "is there a reason not to?".
3. **A failover ladder, from the easiest to undo to the hardest:**
   - **L1 Degrade.** Lower retry budgets. Open circuit breakers (stop calling for a while) on storage calls. Read from the RA-GZRS second copy. Switch off features that are not payments.
   - **L2 Drain.** Move Front Door weights to the DR copy of the system in steps: 10%, then 50%, then 100%. Weights only apply to origins within the origin group's latency sensitivity. The default of 0 ms ignores weights unless latencies are equal, so set it early. A full regional copy (stamp) moves as one unit: app, cache, database role and storage. If the database fails over alone, every call crosses regions and gets slower.
   - **L3 Lossless switch.** Run the SQL failover group's planned failover and the storage account's planned failover while the primary still answers.
   - **L4 Forced failover.** Only the IC can order it, and only after seeing the data-loss estimate: `replication_lag_sec` and Last Sync Time.

```mermaid
flowchart TD
    S["SLO burn or regional<br/>differential trigger"] --> IC["IC time limit 10 min"]
    IC -->|"no stop reason"| L1["L1 degrade and<br/>cut retries"]
    L1 --> Q1{"SLI recovered?"}
    Q1 -->|"no"| L2["L2 drain via<br/>Front Door weights"]
    Q1 -->|"yes"| W["Watch and review"]
    L2 --> Q2{"Primary still<br/>reachable?"}
    Q2 -->|"yes"| L3["L3 planned failover<br/>SQL and storage"]
    Q2 -->|"no"| L4["L4 forced failover<br/>with loss estimate"]
```

4. **Practise the grey failure, not only the total one.** Add delay and packet loss on storage calls with Chaos Studio's AKS Chaos Mesh network chaos fault. This is an Experiments (classic) fault; Workspaces is now the current model. Measure the time to a decision.
5. **Blameless review.** The 50 minutes came from a missing policy, not from the people on the call.

**3. Key trade-offs**

- **Act by default** sometimes fails over for a short problem. The ladder makes the early steps cheap to undo.
- **Stamps** (full regional copies) cost double capacity and drills. But they avoid the slowness of an app and database in different regions.
- **Planned failover** loses no data but is slower, because it waits for the copy to finish. Forced failover is fast and loses data.
- **Difference triggers** miss problems that hit both regions. So keep the SLO burn alert as the backup.

#### Follow-up question and quick answer

> **Follow-up:** What if the DR region is also a bit unhealthy? Do you still move?
>
> **Quick answer:** Compare the measurements, not the region names. Move 10% and watch the burn rate on the DR copy. If it is no better, stop at L1. Protect payments by rejecting less important work (load shedding), instead of moving traffic to a region that is just as sick.

> 🔗 **Go deeper:** [Multiple burn rates: page fast, page slow, ticket the leak](#sre-burn-rate/h-multiple-burn-rates-page-fast-page-slow-ticket-the-leak) · [Failover and failback: runbooks, split brain, and who presses the button](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button) · [Q595. Customer-managed failover for a 15-minute RTO](#sa-m12/h-q595-customer-managed-failover-for-a-15-minute-rto)

### Q955. Backup and DR that survive a malicious admin

> **Scenario.** An attacker with a stolen admin account at an online clothing shop deletes the production databases, then the geo-replicas and backup recovery points. All are in one subscription under one admin group, and replication copied the damage. How do you redesign backup and recovery to survive a harmful insider?

> **The idea:** Copies don't help if one admin can delete them all. Keep backups where production rights can't reach.

#### Architectural answer

**1. Root cause / core challenge**

Production, its copies and its backups could all be damaged from **one place**. They were in one subscription, one tenant and one admin group with permanent rights over all three. A replica copies a delete just as faithfully as an insert.

Some deletions go further than they seem. In Azure SQL Database, deleting a logical server deletes all its databases **and their point-in-time restore backups**. You cannot restore a deleted server. Only long-term retention (LTR, backups kept for a long time) backups survive.

The scenario needs one correction, and it is also the first recovery step. In Azure public regions, Azure Backup now **enforces soft delete** (deleted items are kept for a while) on Recovery Services and Backup vaults.

No client or API version can turn it off. Deleted items and recovery points can be recovered for 14 days by default, and you can extend this to 180. So check the soft-deleted items before you assume they are lost. The real gaps are:

- **Operational backups.** Disk and VM snapshots can be deleted directly before the soft-delete period ends. Operational blob backups are not covered at all.
- **Data deleted at the source.** Learn says Resource Guard does not cover operations "directly on the data source".

**How to prove it:** the activity log shows every delete and who did it. Entra sign-in logs show how the identity was used. List who had rights over production **and** over recovery. One name on both lists is the problem.

**2. Production architectural fix**

**Recover safely first.** Lock out the attacker's identity before you restore anything. Cancel sessions, and use break-glass accounts (emergency accounts).

- Restore vault items from the soft-deleted state.
- Restore SQL from LTR backups. Once the server is deleted, list them with the CLI or PowerShell.
- Restore deleted Cosmos DB accounts from continuous backup within its 7-, 30- or 35-day window.
- Rebuild into a clean subscription, not the hacked one.

**Then separate the recovery side:**

| Layer | Control | What it stops |
|---|---|---|
| Boundary | Vaults in a separate **recovery tenant**, with its own admins. Production admins have no roles there. | One identity deleting both production and backups |
| Approval | Multi-user authorisation (MUA, a second person must approve): a Resource Guard in another tenant, with Backup MUA Operator given only when needed through PIM | Turning off soft delete or MUA, deleting protection, cutting retention |
| Immutability (cannot be changed) | Vault immutability **enabled and locked** (cannot be undone, WORM-backed: write once, read many), and soft-delete retention raised above 14 days | Deleting recovery points before they expire |
| SQL | LTR with **locked time-based immutability**. Since 17 February 2026 it also blocks deleting the logical server while immutable backups exist. | Losing all SQL history with the server |
| Blobs | Vaulted backup, or locked immutability policies in the recovery account | Mass deletion of blobs |
| Identity | Roles you must activate through PIM, no permanent Owner, phishing-resistant MFA, Conditional Access, separate admin accounts | Quiet use of a stolen session |
| Speed bumps | Delete locks, deployment-stack deny settings and Azure Policy `denyAction` on deletes, set at a management group owned by another team | Quick scripted deletes. An Owner can still remove these, so they slow an attacker down but do not stop one. |
| Evidence | Activity and Entra logs sent to a workspace in the recovery tenant | Attackers removing their tracks |

For MUA to mean anything, the backup admin must **not** have Contributor, Backup MUA Admin or Backup MUA Operator on the Resource Guard.

**Guardrail.** Every quarter, run a drill that assumes "the production tenant is hacked". Restore the shop platform into a clean subscription, using only identities from the recovery tenant, within the agreed RTO. Alert on mass deletes and on any change to backup settings.

**3. Key trade-offs**

- **Locked immutability cannot be undone.** A mistake in retention costs storage for years. So test it unlocked for a while before you lock it.
- **MUA and a second tenant** add approvals to normal changes. They also need their own break-glass accounts.
- **Keeping soft-deleted items longer than 14 days** is billed at normal backup rates.
- **Immutable LTR blocks server deletion,** so plan how you will retire servers.
- For data that is easy to rebuild, a separate subscription with MUA may be enough.

#### Follow-up question and quick answer

> **Follow-up:** With locked, immutable backups, how do you handle a GDPR erasure request for one customer?
>
> **Quick answer:** You cannot edit a WORM backup. So record the legal reason for keeping it, and keep a list of erased people that is applied after every restore. Better still, encrypt personal data with a key per customer. Destroying the key then erases the customer from every copy.

> 🔗 **Go deeper:** [Bicep: a Recovery Services vault with immutability, soft delete and cross-region restore](#az-bcdr/h-bicep-a-recovery-services-vault-with-immutability-soft-delete-and-cross-region-restore) · [Azure Backup: vaults, policies and the four locks](#az-ops-hybrid/h-azure-backup-vaults-policies-and-the-four-locks) · [Q691. Evidencing erasure across backups and a lakehouse copy](#sa-m14/h-q691-evidencing-erasure-across-backups-and-a-lakehouse-copy)

### Q956. Zone shutdown chaos misses grey failure

> **Scenario.** A telecom's quarterly chaos test (deliberate failure) shuts down every VM in one availability zone and always passes. A real zone problem brings slow disks and lost packets, not clean shutdowns. Health checks stay green and the outage lasts 40 minutes. What did the test miss, and how do you match real failures?

> **The idea:** A clean shutdown is the easy kind of failure. Real faults are often slow disks and lost packets, so test those.

#### Architectural answer

**1. Root cause / core challenge**

The experiment tests **fail-stop** (something stops completely). VMs disappear, load balancer probes fail within seconds, and traffic moves to the other zones. The platform was built for exactly that.

Real zone incidents are often **grey failures**: the parts are alive but slow. A VM with disk delays of seconds still answers a cheap `/healthz`. A probe with 3% packet loss still succeeds after a TCP resend.

So the balancer keeps sending a third of the traffic into the sick zone. Requests there hold threads and shared connections for seconds. The connection pools fill up and retries add more load.

Callers in healthy zones then wait for services in the sick one. Nothing named the zone, so people spent 40 minutes finding it.

**How to prove it:** replay the incident by zone. Split request latency and errors by the `cloud.availability_zone` resource attribute. Put them next to probe success and VM disk and network metrics. Expect probes at 100% while the p99 (slowest 1% of requests) in one zone rises, and the other zones get worse later.

```mermaid
flowchart LR
  INC["Incident history<br/>and zonal post-mortems"] --> FM{"Which failure mode?"}
  FM --> STOP["Fail-stop<br/>VMs disappear"]
  FM --> SLOW["Fail-slow<br/>disk latency"]
  FM --> LOSS["Lossy network<br/>latency and packet loss"]
  FM --> PART["Partial partition<br/>zone cut from one dependency"]
  STOP --> WS["Workspaces<br/>Compute Zone Down"]
  SLOW --> CL["Experiments classic<br/>agent DiskIO, Chaos Mesh IOChaos"]
  LOSS --> CL2["Experiments classic<br/>agent latency and packet loss"]
  PART --> NSG["NSG Security Rule fault"]
  WS --> PASS["Pass only if user SLIs hold<br/>and the zone is evacuated"]
  CL --> PASS
  CL2 --> PASS
  NSG --> PASS
```

**2. Production architectural fix**

1. **Build the list of fault types from your own incidents, not from the tool's menu.** Label each zone incident and near miss. Use fail-stop, fail-slow, lossy (drops packets), partial partition (some parts cannot talk) or flapping (up and down). Record the size you saw, for example 3% loss and disk latency of seconds. Those numbers become the fault settings.
2. **Match each type to a fault, and know which Chaos Studio model has it.** In Chaos Studio Workspaces, the only agent-based Scenarios are CPU Pressure and Physical Memory Pressure. Network faults and disk pressure are **not available**. So grey-failure experiments need **Experiments (classic)**:
   - **VMs:** agent-based Network Latency, Network Packet Loss and Linux DiskIO Pressure. On Linux, latency and loss affect **outbound traffic only**, and packet loss takes at most three destination filters.
   - **AKS:** Chaos Mesh NetworkChaos and IOChaos.
   - **Partitions:** the NSG Security Rule fault.

   DiskIO Pressure overloads the disk with stress-ng or diskspd. It does not add a fixed delay to each operation. Tune it until the latency you measure matches the incident. Pod network latency and loss in the AKS extension are in public preview, which Learn says is not meant for production.
3. **Target the zone, only part of it, with faults combined.** Select only that zone's VMs, for example with a classic dynamic (query) selector (shape only — check the current docs). Run packet loss and disk pressure side by side. Keep each fault running long enough for connection pools to fill.
4. **Write the expected result from the user's view.** For example: "With zone 2 at 3% loss and slow disks, checkout stays within SLO, and the zone is emptied automatically within five minutes" (illustrative). The faults may work while nobody watches the SLI. Such a run proves nothing.
5. **Build what the experiment will test:**
   - SLIs per zone, and an alert when one zone's p99 or error rate differs from the others.
   - Simple liveness probes. In the service mesh or client, remove slow instances based on latency (outlier ejection), with short timeouts and retry budgets.
   - A scripted zone evacuation. Cordon and drain nodes by `topology.kubernetes.io/zone`. Set that zone's gateway backends to zero weight. Move the database primary out of the zone.
   - Fewer frequent small calls between zones.
6. **Keep the shutdown test,** but alternate it with fail-slow runs, using the stop conditions from Q957.

**3. Key trade-offs**

- **Classic for grey faults:** you depend on a model that only gets critical fixes. Keep experiments as code, so you can move them when Workspaces adds the faults.
- **Realistic faults use up error budget** and need an automatic stop. Fail-stop tests are cheaper, but they test the easy case.
- **Automatic evacuation** can fire wrongly on a jumpy metric. Use different on and off limits (hysteresis), and require several signals to agree.

#### Follow-up question and quick answer

> **Follow-up:** Why not just make the load balancer probe check disk and network latency?
>
> **Quick answer:** When a shared dependency slows down, a deep probe fails every instance at once. That turns a partly slow service into a full outage. Keep liveness simple. Use latency to remove slow instances and to decide on zone evacuation, with hysteresis, where one sick zone stands out from the healthy ones.

> 🔗 **Go deeper:** [Steady state, hypothesis, blast radius and abort conditions](#sre-postmortems-chaos/h-steady-state-hypothesis-blast-radius-and-abort-conditions) · [Failure domains: rack, datacentre, zone, region, geography](#az-bcdr/h-failure-domains-rack-datacentre-zone-region-geography) · [Q171. Database-coupled probe drops new connections](#sa-m04/h-q171-database-coupled-probe-drops-new-connections)

### Q957. Production CPU fault hits every AKS node pool

> **Scenario.** A digital bank's first production chaos test, CPU pressure meant for one AKS node pool, hit every pool and took checkout down for 12 minutes. Leaders want chaos banned. How do you limit damage, stop on SLO breaches and approve tests? Do you use Chaos Studio's preview workspaces or classic experiments?

> **The idea:** A fault test needs limits on what it can hit and a way to stop. Start small and tie the stop to service goals.

#### Architectural answer

**1. Root cause / core challenge**

First, correct an assumption in the question. Learn's comparison page (updated 2026-11-19) says **both models are generally available** (GA, fully released). The AKS extension page repeats that Workspaces is generally available.

Workspaces is the current model. Experiments (classic) is the old one: no new features, only critical fixes. What is in **public preview** is the Chaos Studio extension for AKS, which runs pod faults. Learn says it "isn't meant for production use".

The outage came from **how the targets were chosen**. A Workspace Action applies to every discovered resource of its type in scope, unless resource targeting narrows it. Suppose a Workspace is scoped to the cluster's `MC_` infrastructure resource group.

Then it finds **every node pool's scale set**, including the system pool. Classic fails the same way with a wide dynamic query, or with a Chaos Mesh spec that has no node selector. CPU pressure on the system pool left CoreDNS and the ingress controller without CPU.

So checkout failed even though its own pool was healthy. Three controls were missing: nobody reviewed the final target list, the identity could reach every pool, and nothing stopped the run.

**How to prove it:** the Scenario report lists the affected resources for each Action. In classic, `getExecutionDetails` shows the same. Compare these with CPU per pool and the checkout SLI.

**2. Production architectural fix**

1. **Answer the ban with safety evidence, not a promise.** Show leadership three separate limits. Any one of them would have kept this run to one pool.
2. **Limit 1: the identity decides how far damage can go (blast radius).** Give the Workspace identity a role on **one** scale set only. A wrong selector then fails validation instead of reaching other pools.
3. **Limit 2: narrow the target, and review it before every run.**
   - **Node level (Workspaces):** use resource targeting to include that scale set by resource ID. This needs the `2026-08-01-preview` API. The current `az chaos scenario config` commands use the earlier `filters` and `exclusions` model. Run `validate`, then attach the `resources` and `excludedResources` lists to the approval.
   - **Pod level in production:** until the extension is GA, use a classic Chaos Mesh StressChaos with namespace, label and node-pool selectors:

```yaml
# Chaos Mesh StressChaos jsonSpec, as YAML (shape only - check the current docs)
mode: one
selector:
  namespaces: [checkout]
  labelSelectors:
    app: checkout-api
  nodeSelectors:
    kubernetes.azure.com/agentpool: userpool2
stressors:
  cpu:
    workers: 2
    load: 80
duration: 5m
```

4. **Limit 3: stop automatically based on the SLO.** I found no built-in "stop on alert" in either model's docs, so build one. A fast-burn checkout alert (for example, success below 99.5% over two minutes, illustrative) fires an action group. The action group calls a Function whose identity can only cancel: `az chaos scenario run cancel` for Workspaces, or `Microsoft.Chaos/experiments/cancel/action` for classic. Measure the time to cancel before production. Agent CPU pressure may not stop cleanly if the agent process is killed, so keep runs short.
5. **Approvals and order of steps:**
   - Definitions live in Git, and only a pipeline identity has `Microsoft.Chaos/workspaces/scenarios/run/action`.
   - Each production run needs approval from the workload owner and on-call, plus a change record.
   - Run only when some error budget remains and outside busy trading hours.
   - Go up step by step: pre-production, then one production node, then a pool, then a zone.
6. **Choosing the model:** use Workspaces for node, zone and dependency Scenarios, because it checks permissions before the run and produces reports you can use as evidence. Keep the classic Chaos Mesh experiment for production pod faults until the extension is GA, and move it then.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Identity on one resource | A wrong selector cannot spread | Each new test needs a role assignment |
| Resource targeting by ID | Exact targets | Preview API version; CLI support is behind |
| Classic for pod faults | Production-grade Chaos Mesh today | Old model, critical fixes only |
| Home-built stop | Stops based on the SLO | Code you must own and test |

#### Follow-up question and quick answer

> **Follow-up:** Why not run CPU pressure only in staging and skip production?
>
> **Quick answer:** Staging does not have production's mix of traffic, autoscaler state or busy neighbouring workloads. Those are what the bank needs to learn about. Run most tests in staging. Keep one small production test that costs a known part of the error budget, has a tested stop and can damage only one node.

> 🔗 **Go deeper:** [8. Automatic abort: alert, action group, Function, cancel](#sre-postmortems-chaos/h-8-automatic-abort-alert-action-group-function-cancel) · [Error-budget maths for chaos](#sre-postmortems-chaos/h-error-budget-maths-for-chaos) · [Q52. Tenant storm starves CoreDNS on one pool](#sa-m02/h-q52-tenant-storm-starves-coredns-on-one-pool)

### Q958. Chaos identity with subscription Contributor

> **Scenario.** A government agency's Chaos Studio tests run under a managed identity given Contributor on the whole subscription "so faults would work". An auditor notes anyone who edits a test can now stop production VMs and fail over databases. How do you limit rights, approvals and records for fault testing?

> **The idea:** A test tool's identity limits what a test can damage. Give it only the rights the planned faults need.

#### Architectural answer

**1. Root cause / core challenge**

Chaos Studio is safe because of **two layers**: who may write and start an experiment, and what the running identity may touch. Learn calls the Workspace identity "a blast-radius control" (a limit on damage). Classic adds a third layer: targets and capabilities must be turned on for each resource.

Giving the identity Contributor on the subscription **removes the second layer**. Now the first layer is the only control, and it is wide too. Contributor includes `*/write`.

So every Contributor in the subscription has `Microsoft.Chaos/experiments/write` and the start action. Anyone who can edit an experiment can point its selector at any VM or database. Chaos Studio then acts for them, with more rights than they have (a **confused deputy**).

If the identity is user-assigned and shared, the risk is even wider: anyone who can attach it to compute they control gets Contributor.

This is a gap in the system, not one engineer's mistake. The portal asks you to add missing roles, and one wide grant makes it stop asking.

**How to prove it:** run `az role assignment list --assignee <principalId> --all`. Then list who has `Microsoft.Chaos/*` or `*` at subscription scope. Compare every experiment's selectors with the approved target list.

**2. Production architectural fix**

1. **Contain it now.** Remove the subscription-wide role and pause runs. Search the Activity log for every chaos operation and every role assignment that involves the identity:

```kusto
// shape only - check column names in your workspace
let chaosPrincipal = "00000000-0000-0000-0000-000000000000";
AzureActivity
| where TimeGenerated > ago(90d)
| where OperationNameValue startswith "MICROSOFT.CHAOS/"
    or (OperationNameValue has "ROLEASSIGNMENTS/WRITE"
        and tostring(Properties) has chaosPrincipal)
| project TimeGenerated, Caller, OperationNameValue,
          ActivityStatusValue, _ResourceId
| order by TimeGenerated desc
```

2. **Least privilege per Scenario (only the rights needed).** Validation returns `requiredPermissions` for each target `resourceId`. Build custom roles from those, and assign them at the resource level. Note that "Fix Permissions" assigns built-in roles. For SQL and PostgreSQL failover, the recommended role is **Contributor on the database**, so build a custom role instead. In classic, agent faults need only Reader on the target. Service-direct faults list their actions in `azureRbacActions`.
3. **One identity per area.** Give production and non-production separate Workspaces and identities. Do not share a user-assigned identity between them, and limit who can assign it.
4. **Separate the duties:**
   - **Writing** experiments (`write`): engineers, in non-production only.
   - **Running** (`Microsoft.Chaos/workspaces/scenarios/run/action`, or Chaos Studio Operator in classic): the pipeline identity, plus a role people activate through PIM with approval for game days.
   - **Granting:** Fix Permissions needs Owner or User Access Administrator, so keep those roles away from experiment authors.

   Production definitions come only from Git, through a reviewed pull request and an environment approval.
5. **Guardrails:**
   - An Azure Policy blocks role assignments to chaos identities above resource-group level, and any Owner or Contributor assignment to them (shape only).
   - Production Scenarios include only resources tagged `chaos-ready=true`, and policy stops people changing that tag casually.
   - In classic, only the platform team may write targets and capabilities.
6. **Keep audit evidence:**
   - Send the Activity log to Log Analytics and keep it as long as the audit requires.
   - Alert on any chaos start outside an approved time window, and on any role change for the identity.
   - Keep Scenario reports as evidence that each run touched only what was approved.

**3. Key trade-offs**

- **Custom roles built from validation** are exact. But you must validate again when a Scenario or its targets change.
- **Pipeline-only runs** slow down unplanned game days. The PIM route keeps them possible, with a record.
- **One identity per area** means more role assignments to manage. That is the point: each one is a fence.
- **Including resources by tag** is only as strong as the controls on who can write tags.

#### Follow-up question and quick answer

> **Follow-up:** Is Contributor not fine if only the platform team can edit experiments?
>
> **Quick answer:** No. Contributor anywhere above the chaos resource group already allows writing and starting experiments, so "only the platform team" is not true. One hacked account, or one wrongly edited selector, could also reach every resource. Limit the identity so that the worst edit fails validation.

> 🔗 **Go deeper:** [Safety controls](#sre-postmortems-chaos/h-safety-controls) · [Azure Chaos Studio](#azs-observability-devops/h-azure-chaos-studio) · [Q898. Recreated scale set loses its managed identity](#sa-m18/h-q898-recreated-scale-set-loses-its-managed-identity)

## OpenTelemetry, Application Insights, sampling and telemetry cost (Q959–Q966)

**Telemetry** is the data a system sends about itself. These cases cover collecting it with OpenTelemetry without huge bills or gaps.

### Q959. Application Insights bill triples after OpenTelemetry

> **Scenario.** A media streaming platform's Application Insights bill tripled after moving to OpenTelemetry. Finance wants a 90% cut, and SREs insist every failed and slow request must be kept. Compare fixed-rate sampling (keeping a share), sampling at intake and tail sampling in an OpenTelemetry Collector. Which do you choose, and what does each break?

> **The idea:** **Sampling** keeps only part of the telemetry to cut cost. Where you decide what to keep affects which errors survive.

#### Architectural answer

**1. Root cause / core challenge**

The old (classic) SDK had a hidden limit. Adaptive sampling (keeping only some of the data) at five items per second per host was on by default. The Microsoft OpenTelemetry Distro for .NET also samples by default, limited to five traces per second.

So a bill that is three times bigger usually means the team turned that off. Often they set `TracesPerSecond = null` and `SamplingRatio = 1` "to stop broken traces".

Three more things add to the bill:

- logs with no trace context (no link to a request), which trace-based log sampling never drops;
- Information-level `ILogger` output;
- a dependency span (a record of one outgoing call) for every segment and manifest fetch.

The limit also works inside each process, with no coordination across the servers. So the total limit grows with the number of pods.

**How to prove it:** add up `_BilledSize` by table and `AppRoleName`, and check `100/avg(ItemCount)` for each table. Expect `AppDependencies` and `AppTraces` to be the biggest, with 100% of data kept.

```mermaid
flowchart LR
  SVC["Service with distro<br/>A: fixed-rate or rate-limited"] --> LB["Collector tier 1<br/>route by trace ID"]
  LB --> TS["Collector tier 2<br/>C: tail sampling"]
  TS --> ING["Azure Monitor ingestion<br/>B: ingestion sampling"]
  SVC -.-> ING
  ING --> AI["Application Insights"]
  AI --> LAW["Log Analytics"]
```

**2. Production architectural fix**

**The three options and what each one breaks:**

| Option | Decides | Keeps every failure? | Breaks |
|---|---|---|---|
| A. Distro fixed-rate | Inside the process, when a span ends, by a hash of the trace ID | No: keeps 10% of them at 0.1 | Rare failures disappear; one rate for all types |
| B. Ingestion sampling | At the receiving endpoint | No | Random drops break traces; no network saving |
| C. Collector tail sampling | After holding the whole trace | Yes, by policy | Adjusted counts; memory; a new layer to run |

- **A, rate-limited mode:** the share of traces kept **falls during busy peaks**, exactly when you need them. Fixed-rate is consistent only if every service uses the same ratio.
- **B, ingestion sampling:** Learn's OpenTelemetry FAQ says the SDK rate and ingestion rate **multiply** (20% × 50% ≈ 10% stored). The older classic-SDK page says ingestion sampling is ignored once the SDK samples. Check which applies to your setup. Learn calls ingestion sampling a fallback.
- **C, Collector tail sampling** (decide after the whole trace is seen; the Collector is a separate service that processes telemetry):
  - The processor is **beta**. Every span of a trace must reach the same Collector copy, so you need a layer in front that routes by trace (a load-balancing exporter).
  - Learn's FAQ says downstream tail sampling "isn't currently supported".
  - Adjusted counts (how many items each kept one stands for) are behind an alpha feature flag that is off by default. So kept spans do not record the rate they were sampled at. Request counts and error rates computed from traces in Application Insights will be wrong, and error rates will look far too high.

**What I would choose, in layers:**

1. **Cut waste first:** drop health-check spans, log at `Warning` and above, and filter or combine the very frequent fetch calls.
2. **Base SLOs and rates on metrics.** The distro adds up standard metrics inside the SDK, and metrics are never sampled. Never compute rates from traces.
3. **Tail-sample traces at a central Collector (gateway):** keep 100% of errors, 100% of requests slower than the latency SLO, and a 5% baseline.

   An illustrative sum: if 1% of traces fail or are slow, you keep about 1% + 5% × 99% ≈ 6% of the trace volume. That is a 94% cut. Together with step 1, it meets the 90% target.

   Send the data through Azure Monitor OTLP ingestion (Entra authentication, Collector 0.132.0 or later; generally available since June 2026 per Azure Updates).

```yaml
# tier-2 Collector (shape only - check the current docs)
processors:
  tail_sampling:
    decision_wait: 30s
    num_traces: 200000
    policies:
      - name: errors
        type: status_code
        status_code: {status_codes: [ERROR]}
      - name: slow
        type: latency
        latency: {threshold_ms: 800}
      - name: baseline
        type: probabilistic
        probabilistic: {sampling_percentage: 5}
```

4. **If you cannot run a Collector,** use distro fixed-rate 0.1 with the same ratio in every service, and accept that 90% of failures are dropped.
5. **Guardrails:** an alert on the volume of data coming in, the sampling policy stored as code, and a daily cap only as a last choice.

**3. Key trade-offs**

- **Tail sampling** costs Collector compute and a part that someone must be on call for. It also changes which views you can trust.
- **The distro alone** is simplest. It keeps Live Metrics working (Live Metrics needs the Azure Monitor sampler) and keeps counts correct. But it cannot promise to keep every failure.
- **Ingestion sampling** needs no redeploy. Use it only as a short-term fix.

#### Follow-up question and quick answer

> **Follow-up:** After tail sampling, the Failures blade shows a 40% error rate. Is production on fire?
>
> **Quick answer:** Probably not. You kept every error but only 5% of successes. Without adjusted counts, each stored span counts as one. Read error rates from the request metrics that were added up before sampling. Treat sampled traces as examples, not as a full count.

> 🔗 **Go deeper:** [Head sampling vs tail sampling](#sre-otel/h-head-sampling-vs-tail-sampling) · [The load-balancing exporter: tail sampling at scale](#sre-otel/h-the-load-balancing-exporter-tail-sampling-at-scale) · [Sampling: in the SDK or in the Collector](#sre-azure-monitor/h-sampling-in-the-sdk-or-in-the-collector)

### Q960. Sampled custom events fake an 80 percent funnel drop

> **Scenario.** The day after sampling is turned on, a travel site's booking funnel, built in KQL from custom events, shows 80% fewer conversions. Marketing pauses a campaign, but bookings are actually flat. What went wrong in queries and dashboards? How do you make business numbers safe from sampling, or move them elsewhere?

> **The idea:** After sampling, one stored row can stand for many events. Counting rows or joining steps then gives wrong answers.

#### Architectural answer

**1. Root cause / core challenge**

Three mistakes add up.

- **They counted rows.** After sampling, each row stands for `ItemCount` items. So `count()` and `dcount(SessionId)` count too low, and `dcount` cannot be corrected at all.
- **The funnel (the steps from search to booking) joined steps by session.** Sampling decides per trace, not per session. A session with ten searches almost always keeps at least one search event. Its one `BookingCompleted` event survives only with the chance of being kept, p. At p ≈ 0.2 (illustrative), "sessions with a booking divided by sessions with a search" falls by about 80%. That is the drop marketing saw, from the maths alone.
- **The two sides were sampled differently.** The .NET distro sends custom events through `ILogger` with the `microsoft.custom_event.name` attribute. Trace-based log sampling is on by default in the .NET distro. It **drops log records that belong to traces that were not kept**. Booking events are logged inside a request, so most of them were dropped. Search counts came from browser page views or from logs with no trace context, which are not dropped.

The default sampler limits by rate, so p also changes minute by minute with traffic.

**How to prove it:** work out the percentage kept for each event name. Then compare the telemetry estimate of bookings with the bookings database for the same hours.

```kusto
// shape only - check event names in your workspace
AppEvents
| where TimeGenerated > ago(2d)
| where Name in ("SearchPerformed", "BookingCompleted")
| summarize Rows = count(), Estimated = sum(ItemCount),
            RetainedPct = 100.0 / avg(ItemCount),
            InTrace = countif(isnotempty(OperationId))
    by Name, bin(TimeGenerated, 1h)
| order by TimeGenerated asc
```

Expect `BookingCompleted` to be about 20% kept, the searches about 100%, and `Estimated` bookings to roughly match the database.

**2. Production architectural fix**

1. **Right away:** mark the dashboard as wrong, tell marketing which figures to trust, and redo the campaign decision with database numbers. Run a blameless review. The dashboard had no data contract (no agreed rules about the data), so nothing warned anyone.
2. **Fix the queries:**
   - Estimate each step with `sum(ItemCount)`. Work out conversion as one estimate divided by another, not a join on session.
   - Never use `dcount` of users or sessions on sampled tables for decisions.
   - Put a "percentage kept" tile on every dashboard built on logs.
3. **Stop using sampled telemetry for decision numbers:**
   - **Bookings and revenue:** take them from the system of record (the official database). The orders database feeds CDC or an outbox into the analytics store (Fabric or the warehouse). Marketing's funnel reads only from there.
   - **A near-live view for operations:** use OpenTelemetry counters such as `bookings.completed` and `searches.performed`. Metrics are never sampled, and the distro adds them up inside the SDK. Keep labels with few values (market, channel), and never put session IDs on them.
   - **If custom events must stay:** you can keep them by sending them outside a sampled trace, or by setting `EnableTraceBasedLogsSampler = false`. But the second option sends every log written during a request and brings the cost back. Prefer the counters.
4. **Guardrails:**
   - A daily alert compares telemetry estimates with the database. It fires if they differ by more than an agreed limit.
   - A sampling change is a real change: the owners of dashboards that depend on it approve it first.
   - Only approved data sources can drive spending or campaign decisions.

**3. Key trade-offs**

- **Counters** are cheap and exact, but lose detail about each session. Paths through the funnel per session belong in product analytics or the warehouse, not in application monitoring (APM).
- **Warehouse funnels** are correct but arrive after minutes or hours. Live counters fill the gap.
- **Unsampled custom events** keep the old queries working but remove the cost saving. Use them only for events that happen rarely.

#### Follow-up question and quick answer

> **Follow-up:** Can you not just divide every count by the sampling rate?
>
> **Quick answer:** For simple counts, yes: that is `sum(ItemCount)`. But you cannot reliably correct distinct users, distinct sessions, or joins of steps that were sampled separately. And with rate-limited sampling the rate changes every minute. Decisions about money need counts that were never sampled.

> 🔗 **Go deeper:** [Sampling, ItemCount and why count() lies](#sre-kql/h-sampling-itemcount-and-why-count-lies) · [Metrics before sampling](#sre-otel/h-metrics-before-sampling) · [Q395. Chargeback zeros after a telemetry upgrade](#sa-m08/h-q395-chargeback-zeros-after-a-telemetry-upgrade)

### Q961. Independent sampling ratios fragment payroll traces

> **Scenario.** An HR software company's 14 services in three languages each set their own trace sampling rate. 70% of traces in Application Insights are pieces missing later steps, and on-call cannot follow one failed payroll run. Why do separate rates break traces, and how do you make sampling decisions match?

> **The idea:** A trace stays whole only if every service makes the same keep decision. Different rates leave gaps.

#### Architectural answer

**1. Root cause / core challenge**

A trace is complete only if every service that touched it kept its spans. Here 14 services decide on their own, and three things make them disagree:

- **The Azure Monitor sampler ignores the parent (the calling service).** The Microsoft OpenTelemetry Distro and the Java agent have a custom sampler. It "always makes an independent sampling decision" (Application Insights FAQ). It hashes the trace ID. So with the **same** rate, every service reaches the same answer.

With **different** rates, a service at 10% keeps a part of what a service at 50% keeps. So 1 − 0.1 ÷ 0.5 = **80%** of the upstream service's kept traces have no downstream half (illustrative sum).
- **A limit per second is not a percentage.** The .NET distro and SDK 3.x use **rate-limited** sampling by default, at five traces per second. The Java agent does too since 3.4.0. The limit applies to each process. A busy payroll pod keeps 2%, a quiet one 100%, and the rate changes with load.
- **Different methods.** A Python service using the upstream `traceidratio` uses a different trace-ID rule from the Azure sampler. So both halves survive only p1 × p2 of the time.

If ingestion sampling is on, it multiplies on top and ignores where traces begin and end.

**How to prove it:** `ItemCount` records how many items each kept item stands for. Compare the real rate for each service. It should be one number.

```kusto
// shape only - check column names in your workspace
union AppRequests, AppDependencies
| where TimeGenerated > ago(1h)
| summarize RetainedPct = round(100.0 / avg(ItemCount), 1),
            Items = count() by AppRoleName
| order by RetainedPct asc
```

Then count the payroll operations that contain every expected role (`dcount(AppRoleName)` per `OperationId`).

```mermaid
flowchart LR
  T["Trace 7c1e<br/>hash bucket 0.30"] --> G["API gateway<br/>fixed 50 percent: kept"]
  G --> P["Payroll engine<br/>fixed 10 percent: dropped"]
  P --> X["Tax service<br/>5 traces per second: depends on load"]
  G --> AI["Application Insights<br/>shows the gateway half only"]
```

*Same hash, different limits: the trace survives only where the limit is above its bucket.*

**2. Production architectural fix**

1. **Stop the harm first.** Turn ingestion sampling off. Put every service on the payroll path on **fixed-percentage** sampling with one shared ratio: `TracesPerSecond = null` plus `SamplingRatio` in .NET, `OTEL_TRACES_SAMPLER=microsoft.fixed_percentage` in Python, `APPLICATIONINSIGHTS_SAMPLING_PERCENTAGE` in Java. Payroll runs are few and valuable, so keeping 100% there is usually affordable.
2. **Choose one way of deciding for all services:**
   - **A. Azure sampler everywhere, one ratio.** Same hash, same rate, same decision. You keep `ItemCount` scaling and Live Metrics (which needs the Azure Monitor sampler). But it does not look at results: at 10% you keep 10% of failures.
   - **B. The first service decides (root).** Use `parentbased_traceidratio` everywhere, so later services follow the sampled flag in `traceparent`. This works across languages, but loses the Azure sampler's features.
   - **C. Tail sampling.** Services record everything. A central Collector routes by trace ID with the load-balancing exporter. `tail_sampling` keeps every failed or slow trace plus a share of the rest.

   For this system: use A at one ratio for most services, and C for the payroll pipeline, where every failed run must be kept.
3. **Carry the decision across the queues.** Payroll spreads work through Service Bus. Check that `traceparent` and `Diagnostic-Id` survive in the message's application properties, or the receiving side starts new traces.
4. **Make sampling a platform setting.** The sampler variables live in the shared Helm chart, and CI rejects a service that sets its own. A scheduled query alerts when any role's `RetainedPct` moves away from the policy, or when broken payroll operations are more than 5%.
5. **Count with metrics, not traces.** Metrics are never sampled, so SLOs and run counts come from them.

OpenTelemetry has a method called consistent probability sampling (an `ot=th:` value in `tracestate`). It will allow different rates without breaking traces, but its specification is still marked **Development**.

**3. Key trade-offs**

| Model | Gain | Cost |
|---|---|---|
| A: one ratio, Azure sampler | Simple, keeps `ItemCount` and Live Metrics | Does not see errors; one rate for busy and quiet services |
| B: parent-based | Works across languages and vendors | Loses Azure sampler features; a wrongly set first service decides for all |
| C: tail sampling | Keeps every failed run | A Collector layer to run, size and scale; counts need metrics taken before sampling |

#### Follow-up question and quick answer

> **Follow-up:** Can you mix rates on purpose, say 100% for payroll and 10% for the noisy notification service?
>
> **Quick answer:** Yes, if notification is at the end of the chain and you accept that 90% of payroll traces lack its spans. With the same hash, its kept traces are a part of payroll's. So you get expected gaps at the end, not holes in the middle. Never lower the rate in the middle of the path.

> 🔗 **Go deeper:** [Head sampling vs tail sampling](#sre-otel/h-head-sampling-vs-tail-sampling) · [KQL: is the sampler doing what the policy says?](#sre-otel/h-kql-is-the-sampler-doing-what-the-policy-says) · [Azure Service Bus: Diagnostic-Id and traceparent](#sre-async-tracing/h-azure-service-bus-diagnostic-id-and-traceparent-in-application-properties)

### Q962. Collector gateway drops telemetry during incidents

> **Scenario.** An airline's OpenTelemetry Collector gateway on AKS drops spans and logs during peak incidents, as the memory limit refuses data and export queues fill. This leaves a 20-minute gap. Do you scale the gateway, add saved queues or send directly to Azure Monitor's OTLP intake, and what do you lose?

> **The idea:** Incidents create the most data just as the backend slows. Plan what queues, what's dropped and where it's saved.

#### Architectural answer

**1. Root cause / core challenge**

The gateway is sized for a normal day, but incidents create a flood. Errors bring retries, error logs and longer traces. A tail sampler that keeps every error lets all of it through.

At the same time the backend (where data is stored) often slows down. The result is a chain of back pressure (each full step pushes back on the one before):

1. The exporter's **sending queue** fills. By default it is in memory, holds `queue_size` 1,000 batches, and rejects new data when full (`block_on_overflow: false`). Batches that keep failing are retried for `max_elapsed_time` (300 s) and then dropped.
2. The waiting batches use memory, so the **memory_limiter** passes its soft limit. It then refuses data with a temporary (retryable) error. Its README says clearly: if the sender does not retry, that data is lost.
3. The SDKs' batch processors have limited queues (`OTEL_BSP_MAX_QUEUE_SIZE` is 2,048 by default). So they drop spans once the gateway refuses them.
4. If a pod is OOM-killed (killed for using too much memory), everything in its memory queue is lost.

A CPU-based HPA (autoscaler) reacts late, because the gateway is limited by memory and is waiting on the backend.

**How to prove it:** collect the Collector's own metrics on port 8888 and compare them with the gap in the data:

- `otelcol_receiver_refused_spans` and `otelcol_receiver_refused_log_records` rising;
- `otelcol_exporter_queue_size` reaching `otelcol_exporter_queue_capacity`;
- `otelcol_exporter_enqueue_failed_spans` above zero.

Add `kubectl get events` for `OOMKilled`, and check whether logs and traces share one exporter. Managed Prometheus metrics that did **not** go missing show that the loss happened in the pipeline, not in the apps.

```mermaid
flowchart LR
  SDK["App SDKs<br/>batch queue 2048"] --> RCV["Gateway receiver"]
  RCV --> ML["memory_limiter<br/>refuses above soft limit"]
  ML --> TS["Tail sampler<br/>keeps every error"]
  TS --> Q["Sending queue<br/>full: enqueue fails"]
  Q --> AM["Azure Monitor"]
  Q -.->|"disk-backed when storage is set"| PV["Persistent volume"]
```

**2. Production architectural fix**

The three options are layers that work together, not choices between them.

1. **Separate the signal types.** Give logs, traces and metrics their own pipelines and exporters, so a flood of logs cannot block traces. Drop debug logs and health-probe spans with a `filter` processor. Put `memory_limiter` first in every pipeline. Set `GOMEMLIMIT` to 80% of the hard limit, as its README advises.
2. **Size for the incident, not the average.** Set the minimum number of copies to handle a tenfold flood (illustrative). Scale on memory or on how full the queue is, not on CPU. Protect the gateway with a PodDisruptionBudget.
3. **Save the queue to disk.** Point `sending_queue.storage` at a `file_storage` extension. Run the gateway as a StatefulSet with an Azure Disk volume per copy. Size the queue in bytes: peak bytes per second × the length of backend outage you want to survive.

```yaml
# shape only - check the current Collector docs
extensions:
  file_storage: { directory: /var/lib/otelcol/queue }
processors:
  memory_limiter:
    check_interval: 1s
    limit_percentage: 80
    spike_limit_percentage: 20
exporters:
  otlphttp/azuremonitor:
    auth: { authenticator: azure_auth }
    sending_queue:
      enabled: true
      storage: file_storage
      sizer: bytes
      queue_size: 2147483648   # 2 GiB, illustrative
    retry_on_failure: { max_elapsed_time: 1800s }
```

4. **Send to direct OTLP ingestion.** It became generally available in June 2026. The Collector (0.132.0 or later, with the Azure authentication extension) sends OTLP straight to a data collection rule. That removes an Azure-specific exporter, not the gateway.
5. **Give the most important services a second path.** Their SDKs can send straight to Azure Monitor through the distro, which saves data while offline and retries automatically. Then the gateway is not their single point of loss.
6. **Monitor the monitor.** Alert on refused and failed-to-queue counts. Keep metrics collected by managed Prometheus, so every post-mortem timeline still has a base, even when traces are lost.

**3. Key trade-offs**

| Option | Gain | What you lose |
|---|---|---|
| Scale out | Simple; takes the floods | Cost when idle; adding tail-sampling copies splits traces that are in progress |
| Queue saved to disk | Survives backend outages and restarts | Disk work and a disk tied to one zone per pod. A clean shutdown does not empty the queue, so scaling down leaves data stuck until a pod with that name returns |
| SDKs send directly | No gateway in the way | Tail sampling, central removal of sensitive data, sending to several backends and one place to change policy |

#### Follow-up question and quick answer

> **Follow-up:** Why not set `block_on_overflow: true`, so the queue never drops anything?
>
> **Quick answer:** Blocking only moves the loss earlier in the chain. Receivers stop, the memory limiter refuses data, and the SDKs' limited queues drop spans inside the apps, where you cannot see it. A limited queue that drops data and reports `enqueue_failed` metrics fails in a safer way.

> 🔗 **Go deeper:** [The Collector: a programmable post office](#sre-otel/h-the-collector-a-programmable-post-office) · [Agent and gateway tiers](#sre-cheatsheet/h-agent-and-gateway-tiers) · [Getting it into Azure: the distros, SDK 3.x and direct OTLP](#sre-otel/h-getting-it-into-azure-the-distros-sdk-3-x-and-direct-otlp)

### Q963. Client email in baggage leaks to a partner

> **Scenario.** A wealth manager puts each client's email and segment into W3C baggage (values passed between services) so logs can show them. A partner's security team then reports receiving these values in headers on outgoing API calls. How did they leak, and how do you control context passing at trust borders?

> **The idea:** **Baggage** is extra data passed along with every outgoing call. Don't put personal data in it, and remove it at your borders.

#### Architectural answer

**1. Root cause / core challenge**

Baggage (extra key-value data that travels with a request) is passed on by design. It is not limited to "our services":

- OpenTelemetry's docs say instrumentation "propagates Baggage automatically". Downstream services "can also pass Baggage on to third-party APIs". The `HttpClient` that calls the partner adds the `baggage` header, just as it does for internal calls.
- Nothing at the exit point removed the header, and baggage is not encrypted or protected against changes.
- The W3C Baggage specification (a Candidate Recommendation) tells owners to keep secret data out of baggage, or make sure it is not sent outside their trusted area.
- A .NET 10 detail can explain the timing. `DistributedContextPropagator.Current` now uses the W3C propagator by default. It writes the standard `baggage` header instead of `Correlation-Context`. So a runtime upgrade can make the values appear under the name that the partner's tools notice.

So this is a **disclosure of personal data** to another company. There may also be copies in your own logs, if a processor copies baggage into span attributes.

**How to prove it, without touching the partner's systems:**

- Point a test copy of the partner client at an internal echo endpoint (it returns what it receives) and record the headers it sends.
- Search the code for `Baggage.SetBaggage` and `Activity.AddBaggage`.
- Check `customDimensions`, or `Properties` in the workspace tables, for keys that came from baggage.

**2. Production architectural fix**

**Stop it right away:**

1. **Remove it at the boundary today.** Every partner call leaves through the exit (egress) gateway, usually API Management. Add `set-header name="baggage" exists-action="delete"`, and the same for `tracestate`, in the inbound section of the egress APIs.
2. **Treat it as an incident.** Bring in the DPO (data protection officer) to decide about notification. Ask the partner to delete what they have and to confirm it. Find and remove the copies in your telemetry.

**The lasting fix:**

3. **Take personal data out of baggage completely.** Pass on only a random key that cannot be turned back, such as `wm.client_ref`. Do this only if a service really needs it. A service may want the customer segment for logging. It looks it up, or gets it in its API contract.
4. **Allow only listed items in the code too.** Partner `HttpClient`s get their own handler that sends no context, or only `traceparent`. That is a random ID and shows nothing:

```csharp
// shape only - check the current docs; verify the headers with a contract test
builder.Services.AddHttpClient("partner-payments")
    .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler
    {
        // null disables trace-context and baggage propagation on this client
        ActivityHeadersPropagator = null,
        PooledConnectionLifetime = TimeSpan.FromMinutes(5)
    });
```

5. **Copy baggage to spans by name only.** Never copy "all baggage" into attributes. Keep the list of allowed keys in a shared library.
6. **Do not trust incoming baggage either.** Remove `baggage` from partner and internet traffic at the entry gateway. Then outsiders cannot add values that your services log or act on.

**Guardrails:**

- A **propagation contract test** in CI calls each outgoing client against a capture endpoint. It fails if `baggage` appears on a partner route.
- A code analyser or text search in CI flags `SetBaggage` keys that are not on the list.
- A data classification review is required before anyone adds a new baggage key.

**3. Key trade-offs**

- **Removing at the gateway** protects every service at once. It only covers traffic that goes through the gateway, so keep the control in code as well.
- **Removing `traceparent` too** is the most private choice. But then the partner's support team cannot quote your trace ID during a shared incident. Keeping it is usually safe.
- **Random references** add a lookup, or a cache, to services that wanted the segment. That cost is small compared with a data leak.
- **The contract test** adds a capture endpoint and test time for each outgoing client.

#### Follow-up question and quick answer

> **Follow-up:** The team says they will just hash the email before putting it in baggage. Is that enough?
>
> **Quick answer:** No. Email addresses can be guessed, so a hash with no salt can be broken by trying many addresses (dictionary attack). The hash is also a lasting identifier of the client, and it leaves your boundary. Use a random reference that only your systems can turn back, and still remove it at the exit.

> 🔗 **Go deeper:** [Baggage: useful, and a privacy hazard](#sre-otel/h-baggage-useful-and-a-privacy-hazard) · [Strip baggage at the egress gateway](#sre-otel/h-5-strip-baggage-at-the-egress-gateway) · [Q659. Email partition keys leak into Log Analytics](#sa-m14/h-q659-email-partition-keys-leak-into-log-analytics)

### Q964. Auxiliary plan silences sign-in and firewall alerts

> **Scenario.** To cut a £35,000 monthly Log Analytics bill, a government agency moves sign-in and firewall tables to the Auxiliary (Lake) plan. Weeks later an attack exercise goes unnoticed, because those tables' alerts silently stopped, and a plan can change once a week. How do you choose plans by use without losing detection?

> **The idea:** A cheaper table plan changes what you can do with the data. Choose by use, including which alerts depend on it.

#### Architectural answer

**1. Root cause / core challenge**

The team chose table tiers by **volume**. But a table plan is really a decision about how the data is **used**. Learn's table-plan page confirms all three facts in the scenario:

- **Analytics to Auxiliary:** "Alerts stop working for that table." Summary rules that use resource query scope also break.
- **Basic:** it supports only **simple log alerts**, which became generally available in June 2026 and check one row at a time. Auxiliary supports none.
- **Switch limit:** "Table plan updates are limited to one switch per table per week."

Two more facts make recovery slower:

- Moving back from Auxiliary to Analytics **does not** make the data from the Auxiliary period available for normal queries. You need a search job or the `search` API. Auxiliary queries are also slower and charged per scan.

Microsoft Sentinel's guidance had already drawn this line. **Sign-in logs** are primary security data and belong in the analytics tier. **Firewall logs** are secondary data.

They can live in the data lake if you summarise them for detection. `SigninLogs` and the `AZFW*` resource-specific tables both support Auxiliary. So the portal allowed the move without any warning about detections.

**How to prove it:**

- The Activity log shows the table `write` operations and their dates.
- The alert rules that query those tables show failed or empty checks from that point on.
- Sentinel analytics rule health shows the same.
- A list of table plans shows every Auxiliary table next to the rules that use it.

**2. Production architectural fix**

1. **Bring detection back now.** The switch was weeks ago, so the weekly limit has passed and each table can change again. Move `SigninLogs` (and `AADNonInteractiveUserSignInLogs`, if you collect it) back to Analytics. Run a **search job** over the red-team (practice attack) period. Then the defenders can search the data that arrived while the table was on Auxiliary.
2. **Split the firewall data; do not move all of it.** Use a DCR transformation (a rule that filters data as it arrives). Send blocked traffic, threat-intelligence hits and IDPS events to an Analytics table. Send the large volume of allowed traffic to Auxiliary. Check that your firewall tables support sending to more than one destination. Detection rules run on the small Analytics part.
3. **Summarise the data lake for slow detections.** Summary rules can read Basic and Auxiliary tables (one table, KQL only). They write to an Analytics `_CL` table every 20 to 1,440 minutes, after a default delay of 3.5 minutes up to 10% of the time window. Use them to spot regular call-home traffic (beaconing) and unusual volume. Never use them for sign-in attacks that need detection in minutes.
4. **Use Basic where checking one row at a time is enough.** A simple log alert on a Basic table can catch one known bad pattern. Remember that dashboards on Basic pay for each query.
5. **Control plan changes.** Keep a **table register** that lists each table's plan, owner and readers: alert rules, Sentinel rules and workbooks. A pipeline check blocks a plan change while any rule uses the table:

```kusto
// Azure Resource Graph - shape only, check property paths
resources
| where type =~ "microsoft.insights/scheduledqueryrules"
| mv-expand c = properties.criteria.allOf
| where tostring(c.query) has_any ("SigninLogs", "AZFWNetworkRule")
| project name, resourceGroup, enabled = properties.enabled
```

   Sentinel analytics rules need their own list through the Sentinel API.

6. **Test detection all the time.** A scheduled test event, such as a known bad sign-in pattern from a test account, must create an incident within its SLO. If it does not, you are alerted about the silence.
7. **Save money by reducing data, not detection:** transformations that drop columns and wordy rows, retention set per table, and commitment tiers.

**3. Key trade-offs**

| Choice | Saves | Costs |
|---|---|---|
| Split the data in the DCR | Most of the volume stays cheap | Filters need upkeep; a wrong filter hides events |
| Summary rules on Auxiliary | Cheap storage of the raw rows | Detection is 20 or more minutes late; a charge per scan |
| Basic plus simple log alerts | Lower ingestion cost | Only one-row logic; charges per query |
| Keep sign-ins on Analytics | Detection in real time | The highest ingestion price for that table |

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why sign-ins cannot stay on Auxiliary with a summary rule every 20 minutes, which would still be "near real time".
>
> **Quick answer:** A summary rule groups data after a delay. So an alert for a stolen token or password spraying arrives at least 20 minutes plus the delay after the event, and only on totals. Sign-in detections also need joins and lookups, and summary rules on Basic and Auxiliary do not fully support them. The register should show that cost, so finance can approve it, or not, knowing the risk.

> 🔗 **Go deeper:** [Table plans: three shelves in the warehouse](#sre-azure-monitor/h-table-plans-three-shelves-in-the-warehouse) · [The once-a-week switch](#sre-azure-monitor/h-the-once-a-week-switch) · [The table register](#sre-azure-monitor/h-the-table-register)

### Q965. SDK 3.x and the distro double every request

> **Scenario.** A B2B software company must move 120 .NET services off the classic Application Insights 2.x SDK. One team installed SDK 3.x and the Microsoft OpenTelemetry Distro together, so every request appears twice and data rose 80%. Which path do you choose per service, and how do you move custom telemetry code?

> **The idea:** Two libraries that both collect the same requests record them twice. Pick one path for each service.

#### Architectural answer

**1. Root cause / core challenge**

The two products look like layers that stack, but they are **alternatives**:

- **Application Insights .NET SDK 3.x** (3.0.0 was released in February 2026, and 3.2.0 is current) is the classic API rebuilt on OpenTelemetry. It keeps most of `TelemetryClient` and `TelemetryConfiguration`. It passes `Track*` calls through a mapping layer, and contains the Azure Monitor exporter.
- **The Microsoft OpenTelemetry Distro** (`Microsoft.OpenTelemetry`, `UseMicrosoftOpenTelemetry`) builds its own OpenTelemetry pipeline with its own Azure Monitor export.

If you install both, two providers listen to the same ASP.NET Core `Activity`, and both send it. Learn says clearly: "Don't initialize an OpenTelemetry distro alongside Application Insights .NET SDK 3.x." The data rose 80%, not 100%. This is because not every signal is collected twice, and the two samplers keep different amounts. That part is reasoning; measure it.

**How to prove it:** run `AppRequests | summarize n = count(), sdks = make_set(SDKVersion) by Id | where n > 1`. Duplicate rows share an `Id` and show two SDK versions. Compare the data volume per role from `Usage` before and after the release.

There is a second trap. I found **no published end date** for the .NET 2.x SDK. Microsoft's support guidance says updates become *required* once a newer GA release has been out for more than a year. 3.0.0 became GA in February 2026. So plan to finish within 2027, but do not invent a deadline.

**2. Production architectural fix**

1. **Fix the doubled service now.** Remove one of the two from that service. Keep 3.x if it uses `TelemetryClient` a lot. Release again, and check that the duplicate-`Id` query returns nothing.
2. **Choose a path for each service from a list of facts, not by taste.** Search the 120 repos for `TrackEvent`, `TrackMetric` and `GetMetric` calls, `ITelemetryInitializer`, `ITelemetryProcessor` and modules.
   - **SDK 3.x:** for many custom `Track*` calls and a few extension hooks. It needs the least code change. `TrackPageView` and the per-event metrics dictionaries are removed.
   - **The distro:** for little use of the classic API, new services, or teams that want plain OpenTelemetry APIs. Custom events move to `ILogger` or `Meter`.
   - **Never both in one process, and never a mix of 2.x and 3.x packages.** Remove the packages that 3.x drops, such as `DependencyCollector`, `PerfCounterCollector` and `Microsoft.Extensions.Logging.ApplicationInsights`. Check that third-party log outputs support 3.x.
3. **Move the extension points.** The 2.x initializers and processors do not run in 3.x. Replace each one:

| 2.x hook | Replacement |
|---|---|
| Initializer that sets the cloud role | `service.name` resource attribute |
| Initializer that adds a property to everything | `GlobalProperties` (3.x) or an enrichment processor |
| Initializer that adds data to requests | `BaseProcessor<Activity>`, `OnEnd` |
| Processor that drops health probes | A filtering processor, or do not create the span |
| Adding data to log entries | Log record processor |

```csharp
// shape only - check the current docs
public sealed class TenantEnricher : BaseProcessor<Activity>
{
    public override void OnEnd(Activity a) =>
        a.SetTag("tenant.tier", TenantContext.Current?.Tier);
}
public sealed class ProbeFilter : BaseProcessor<Activity>
{
    public override void OnEnd(Activity a)
    {
        if (a.Kind == ActivityKind.Server && a.DisplayName.EndsWith("/healthz"))
            a.ActivityTraceFlags &= ~ActivityTraceFlags.Recorded; // not exported
    }
}
// Same registration for SDK 3.x (ASP.NET Core) and for the distro:
builder.Services.ConfigureOpenTelemetryTracerProvider((sp, t) =>
    t.AddProcessor<TenantEnricher>().AddProcessor<ProbeFilter>());
```

   Register processors **before** the exporter; they run in the order you register them.

4. **Set sampling on purpose.** Adaptive sampling is gone. Both paths use five traces per second by default, and they do not support separate rates for requests and dependencies. Choose `SamplingRatio` or `TracesPerSecond` for all services, or traces will break into pieces.
5. **Move in groups (5, then 30, then the rest).** For each service, compare before and after: request counts weighted by `ItemCount`, the dependency map and custom event names. A build rule fails any project that references both `Microsoft.ApplicationInsights` 3.x and `Microsoft.OpenTelemetry`.

**3. Key trade-offs**

- **SDK 3.x** gives the fastest migration and keeps dashboards built on `customEvents`. It still has the classic API shape, so you can move to the distro later.
- **The distro** is Microsoft's recommended path for new apps and uses OpenTelemetry APIs that work anywhere. It needs more code change, and events and metrics are stored in different shapes.
- **Changes in how data is added** can move properties from each item to the resource. Check your KQL before you switch dashboards.

#### Follow-up question and quick answer

> **Follow-up:** Could you remove the duplicates with an ingestion-time transformation instead of a new release?
>
> **Quick answer:** Only as a short-term fix. A transformation could drop rows from one SDK version, if the table supports it. But you still pay the app's CPU and network cost, and two samplers still decide separately. Remove the second pipeline from the process.

> 🔗 **Go deeper:** [Which SDK or distro](#sre-cheatsheet/h-which-sdk-or-distro) · [Getting it into Azure: the distros, SDK 3.x and direct OTLP](#sre-otel/h-getting-it-into-azure-the-distros-sdk-3-x-and-direct-otlp) · [Q961. Independent sampling ratios fragment payroll traces](#sa-m20/h-q961-independent-sampling-ratios-fragment-payroll-traces)

### Q966. Continuous profiling for a .NET 10 brokerage fleet

> **Scenario.** An online stock broker wants always-on profiling of its .NET 10 services to catch CPU slowdowns. Options are the OpenTelemetry eBPF profiler while its Profiles signal is alpha, Application Insights Profiler, or timed dotnet-trace runs through dotnet-monitor. Which do you choose, and what overhead, data exposure and control does each carry?

> **The idea:** **Profiling** shows where code spends its time. Compare maturity, overhead and what data each tool sends out.

#### Architectural answer

**1. Root cause / core challenge**

The status claim is correct. The OpenTelemetry Profiles signal (data about where code spends time) entered **public Alpha in March 2026**. The specification status page still lists the profiles protocol as "development".

The project says it should not be used for critical production work, and that backends ready for production have not appeared yet. Azure Monitor's native OTLP ingestion accepts traces, logs and metrics, not profiles.

The real problem is that the three options are not three versions of one tool:

- **eBPF profiler** (eBPF runs small safe programs inside the Linux kernel). One agent with high rights per node samples the CPU call stacks of every process, with no code change. The alpha added .NET 9 and 10 support. It needs Linux kernel 5.10 or later. Its README gives "1% CPU and 250MB memory" as the upper limits seen in testing.
- **Application Insights Profiler.** This runs inside the app's process. By default it starts a short session about once an hour at a random time, plus when CPU or memory passes 80%. Learn says it adds **5–15% CPU and memory overhead while it runs**. For apps based on OpenTelemetry it ships as `Azure.Monitor.OpenTelemetry.Profiler`. That package is **preview** and needs .NET 8 or later.
- **dotnet-monitor.** A helper container (sidecar) reads EventPipe over the diagnostic port. EventPipe's sampler measures **thread time**. Learn removed dotnet-trace's old `cpu-sampling` profile name because it "sampled all threads regardless of their CPU usage". So a raw trace mixes waiting with real CPU work.

**How to prove which one fits:** add a known slowdown on purpose, such as a slow serialiser, to a test build on a few pods (canary) under load. See which tool finds it, at what overhead, and where the data goes.

**2. Production architectural fix**

1. **In production today: dotnet-monitor, in two modes.**
   - A collection rule on the `cpu-usage` counter records a 30-second trace when CPU stays high.
   - A CronJob calls `GET /trace` on a sample of canary pods after every release, to build a baseline.

   dotnet-monitor cannot start on a timer, so the CronJob does the scheduling. Traces are sent to a storage account the brokerage owns. It is in the same region, behind a private endpoint, and encrypted with its own key. Traces are deleted automatically after a set time.

```json
{ "CollectionRules": { "HighCpu": {
    "Trigger": { "Type": "EventCounter", "Settings": {
        "ProviderName": "System.Runtime", "CounterName": "cpu-usage",
        "GreaterThan": 70, "SlidingWindowDuration": "00:01:00" } },
    "Actions": [ { "Type": "CollectTrace", "Settings": {
        "Profile": "Cpu", "Duration": "00:00:30",
        "Egress": "profilesBlob" } } ],
    "Limits": { "ActionCount": 2,
        "ActionCountSlidingWindowDuration": "01:00:00" } } } }
```
   *Shape only: check the current docs. Property names follow dotnet-monitor's collection-rule reference.*

2. **Make slowdowns measurable.** In the pipeline, run `dotnet-trace report <file> topN` on the baseline and new traces. Fail the canary when a method's own share of time grows past an agreed limit. Count only threads that are running, not waiting.
3. **Application Insights Profiler on a few pods.** Turn it on for a few pods to find slow code paths per request, once the OpenTelemetry package is GA. If the Application Insights resource uses Private Link or customer-managed keys, Learn says **BYOS (bring your own storage) is required**. Without BYOS, traces stay in Microsoft-managed storage and are deleted after 15 days. Code Optimizations does not work with BYOS.
4. **eBPF profiler as a trial.** Run it in the performance test cluster only, with a backend you host yourself. Look at it again when Profiles reaches beta or stable and a backend supported by Azure exists.
5. **Rules for every option:**
   - The dotnet-monitor API requires an API key. Learn strongly advises against `--no-auth` in production.
   - Allow only the `CollectTrace` action. Dumps contain account data and secrets.
   - The eBPF DaemonSet (a copy on every node) needs root. So it needs a Pod Security exception and its own node pool.
   - Log every capture: who, which pod, why.

**3. Key trade-offs**

| Option | Overhead | Data exposure | Control needed |
|---|---|---|---|
| eBPF profiler | Lowest; covers the whole node | Call stacks from every process on the node | An agent with high rights, an alpha signal and no production backend |
| App Insights Profiler | 5–15% while sampling | Microsoft-managed storage unless BYOS | Preview package for OpenTelemetry apps |
| dotnet-monitor | Only while capturing | Your storage; dumps are risky | You build the schedule and the comparison |

Move to the eBPF profiler once the signal is stable: only it is truly always on.

#### Follow-up question and quick answer

> **Follow-up:** Is `dotnet-trace collect-linux` in .NET 10 not a true CPU profiler you could just schedule?
>
> **Quick answer:** It does use perf_events for CPU sampling in the kernel, with native frames. But it needs root and a kernel of 6.4 or later with user_events, and it traces every process by default. So it is an emergency tool with high rights for an engineer during an incident, not a scheduled job.

> 🔗 **Go deeper:** [Continuous profiling: where the code spends its time](#sre-pillars/h-continuous-profiling-where-the-code-spends-its-time) · [Q425. Card data and API keys in crash dumps](#sa-m09/h-q425-card-data-and-api-keys-in-crash-dumps)

## SLOs, burn-rate alerting and KQL correlation (Q967–Q973)

An **SLO** is a target for how well a service should work. These cases cover alerting on it and using KQL queries to find causes.

### Q967. From 40 static pages to multiwindow burn-rate alerts

> **Scenario.** A payments platform alerts on-call 40 times a week for "error rate above 1% for 5 minutes", yet missed a 0.5% failure. It used a month's error budget (allowed failures) in three days. How do you redesign alerts around SLOs with multiwindow, multi-burn-rate rules? What wakes someone and what opens a ticket?

> **The idea:** An **error budget** is how much failure your target allows. Alert on how fast you're using it, not on one fixed line.

#### Architectural answer

**1. Root cause / core challenge**

A fixed threshold measures how bad things are right now. It does not measure how fast you are using up your promise. So it fails in both directions:

- **Too sensitive.** At night, five minutes may have only a few hundred payments, so a few failures pass 1%. If declined cards count as errors, a normal business result wakes someone up.
- **Too blind.** 0.5% never passes 1%, however long it lasts.

**Do the sum.** Using 30 days of error budget (the failures you are allowed) in 3 days is a **burn rate of 10**. A 0.5% failure rate at burn rate 10 means the allowed error rate is 0.05%. So the SLO is **99.95%**. Nothing in the alert knew that.

**How to prove it:** replay 30 days of `AppRequests`, weighted by `ItemCount`, against both sets of rules. Count the pages (wake-up alerts) each one fires, and whether each catches the three-day leak.

**2. Production architectural fix**

1. **Fix the SLI (the measure of good service) first.**
   - Good events are payments that complete or are correctly declined.
   - Bad events are 5xx responses, timeouts and results still missing after their deadline.
   - Leave out health probes and client errors that are correct behaviour.
2. **Use the SRE workbook's three rules** for a 30-day window. The short window is 1/12 of the long one.

| Response | Long / short window | Burn rate | Error rate at 99.95% | Budget used when it fires |
|---|---|---|---|---|
| Page | 1 h / 5 m | 14.4 | 0.72% | 2% |
| Page | 6 h / 30 m | 6 | 0.30% | 5% |
| Ticket | 3 d / 6 h | 1 | 0.05% | 10% |

   **Replaying the incident:** at 0.5%, the fast page stays quiet. The 6-hour window passes 0.30% after 6 h × 6/10 = **3.6 hours**. So the slow page fires with about 5% of the budget used, not 100%. Requiring both windows stops a five-minute blip from paging, and lets the alert clear quickly after a fix.

3. **Build it where the data is.** Use a log search alert on the request table for the two paging rules:

```kusto
// Fast-burn page, 99.95% SLO - shape only, check the current docs
let budget = 0.0005;
AppRequests
| where TimeGenerated > ago(1h) and AppRoleName == "payments-api"
| where Name !startswith "GET /health"
| extend bad = toint(ResultCode) >= 500
| summarize
    longRate  = todouble(sumif(ItemCount, bad)) / sum(ItemCount),
    shortRate = todouble(sumif(ItemCount, bad and TimeGenerated > ago(5m)))
                / sumif(ItemCount, TimeGenerated > ago(5m))
| where longRate > 14.4 * budget and shortRate > 14.4 * budget
```

   Learn notes two limits:
   - Log alert queries accept `ago()` only with fixed timespan values.
   - A rule looks back at most two days.

   So the 3-day ticket rule runs as a Prometheus recording and alert rule on Azure Monitor managed service for Prometheus, fed by the OpenTelemetry request metrics. Azure Monitor's built-in SLIs, with fast and slow burn-rate alerts on service groups, have been in public preview since April 2026. Try them, but do not page from a preview yet.
4. **Decide what pages and what opens a ticket:**
   - **Page:** only the two burn-rate rules on customer-facing SLOs, plus a few "cannot measure" alerts, such as telemetry stopping.
   - **Ticket:** the 3-day burn-rate rule; signs of causes such as CPU, queue length and pod restarts; certificates close to expiry.
   - **Dashboards only:** everything else.
5. **Guardrails:**
   - Every page names an owner and a runbook.
   - A weekly review lowers any rule that needed no action twice.

**3. Key trade-offs**

- **Slower detection of small leaks.** A 0.5% leak pages after hours, not minutes. That is the aim: it costs 5% of the budget, not your sleep.
- **SLI work at the start.** Agreeing which declines are good events takes time from product and risk teams.
- **Two alerting systems** until the built-in SLIs are GA.
- **Very low traffic breaks percentages.** Add a minimum number of events or synthetic (test) traffic (see Q968).
- **Keep a fixed alert** only where the cost does not grow with the number of requests, such as a settlement file that misses its deadline.

#### Follow-up question and quick answer

> **Follow-up:** The leak hit only one card scheme, 3% of traffic, failing at 15%. Overall that is 0.45%. Would your rules catch it?
>
> **Quick answer:** Overall it burns at 9, so the 6-hour page fires within about four hours. To find it faster, add SLIs for the few groups you can act on, such as card scheme or acquirer. Alert on their burn rate with a minimum number of events, so a small group cannot page on two failures.

> 🔗 **Go deeper:** [Multiple burn rates: page fast, page slow, ticket the leak](#sre-burn-rate/h-multiple-burn-rates-page-fast-page-slow-ticket-the-leak) · [Alert hygiene: actionable, runbook, owner](#sre-burn-rate/h-alert-hygiene-actionable-runbook-owner)

### Q968. Low-traffic customs API trips its burn-rate page

> **Scenario.** A customs filing API gets about 300 requests an hour at night. So two failures trigger its 99.9% burn rate alert, and on-call silently muted it. How do you set SLOs and alerts for quiet services, using fake test traffic, minimum event counts or longer windows, without going blind?

> **The idea:** With few requests, one failure looks like a large percentage. Require enough events, or longer windows, before waking anyone.

#### Architectural answer

**1. Root cause / core challenge**

Percentages need enough requests.

- **The short window.** At 300 requests an hour, the 5-minute window holds about 25 requests. One failure is 4%. Against a 0.1% error budget, that is a burn rate of 40.
- **The long window.** A correct 1-hour fast-burn rule needs 14.4 × 0.1% = 1.44% of 300. That is **five failures in the hour**. Two failures should not wake anyone.

**If two failures send a page, the rule is broken.** Usually the windows are joined with OR, or the long window is missing. Fix that first.

**The deeper point.** Even the correct rule pages on five failures, and one customer (filer) retrying in a loop can produce five failures. The SRE workbook says it directly: at very low traffic, a single failure "would page immediately".

**The worst thing has already happened.** A muted page means there is no paging at all, for a service with legal filing deadlines.

**How to prove it:**

1. Export the rule definition and check how the two windows are combined.
2. Replay a month of night-time data and count the pages.
3. For each page, count the different filers and error codes involved.

**2. Production architectural fix**

1. **Unmute, with a temporary minimum.** Until the new rules ship, require at least five failures in the hour from at least two filers.
2. **Fix the SLI.**
   - Count only server errors and timeouts.
   - A rejected declaration is a correct answer, not a failure.
   - Measure per filing, not per HTTP attempt. If the client SDK retries and the filing succeeds, it is a good event. The workbook calls this a product change: more requests must fail before one incident counts as a failure.
3. **Add synthetic (test) traffic that does real work.**
   - Run a scheduled job, for example a Container Apps job, every minute. It sends a dry-run filing for a test trader through the same edge and API path. Each run must use the database and the customs authority adapter in fake (stub) mode.
   - Mark the probe requests with the `SyntheticSource` column or a header, so they form a **separate probe SLI**. Never mix them into the real user budget, or the probes will hide real failures.
   - Application Insights standard availability tests can add a check from the edge to the API. By default they run every five minutes from five locations, about one a minute. But they only check one URL.
4. **Page only on enough evidence, not on percentages alone:**

```kusto
// Overnight fast-burn page - shape only, check the current docs
let budget = 0.001;
AppRequests
| where TimeGenerated > ago(1h) and AppRoleName == "customs-api"
| where isempty(SyntheticSource)
| extend bad = toint(ResultCode) >= 500
| summarize total = sum(ItemCount), failed = sumif(ItemCount, bad),
    filers = dcountif(tostring(Properties.filerId), bad)
| where failed >= 5 and filers >= 2
    and todouble(failed) / total > 14.4 * budget
```

   A second rule pages if the probe fails from three of five locations in two runs in a row.

5. **Use longer windows for the slow rules.** Keep the 6-hour page but require at least 10 failures. The ticket rule uses a 2-day window, the longest a log alert looks back. Or change the SLI to "the last 1,000 filings", so each check always has enough requests.
6. **Group APIs where it is honest.** The filing API, the status API and the document upload API can share one "trader filing" SLO. For a trader, they are one journey.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Synthetic probes | A constant signal and a page within minutes | Runs every minute; tests one path; needs a test trader |
| Minimum event counts | Stops two-failure pages | A full outage at 3 a.m. with almost no traffic still needs the probe to page |
| Longer windows | Fewer false pages | Slower detection; budget is used before you know |
| Grouped SLO | Enough requests | One busy member hides another's slow leak |

Lower the SLO only if the business truly accepts more failures at night. If so, write it down as a separate SLO, not as a muted alert.

#### Follow-up question and quick answer

> **Follow-up:** The probe passes all night, but real filers using one software supplier fail with 500s. Who finds out?
>
> **Quick answer:** The real user rule does. Five failures from two filers sends a page. Repeated failures for one software supplier open a ticket, through a rule for each supplier with its own minimum count. The probe shows the path works. Only real traffic shows it works for everyone.

> 🔗 **Go deeper:** [Low-traffic services](#sre-burn-rate/h-low-traffic-services) · [Q25. How do you set and alert on SLOs for low-traffic services?](#sre-interview-tier2/h-q25-how-do-you-set-and-alert-on-slos-for-low-traffic-services)

### Q969. Checkout SLO green while the edge and clients failed

> **Scenario.** An online grocer's checkout SLO dashboard showed 99.97% on an evening when support was flooded. The measure (SLI) counted only requests reaching the API, while Front Door returned 5xx errors and phones gave up first. Where should you measure, and how do you match server, edge and user views?

> **The idea:** A measure taken at the server misses requests that never arrived. Measure close to the user too.

#### Architectural answer

**1. Root cause / core challenge**

A server-side SLI counts only the requests that arrived. Three kinds of failure never reach it, or reach it looking like successes:

1. **Front Door's own errors.** If the origin (your server) took too long, Learn's access log reference says `HttpStatusCode` is recorded as **0**. The shopper got a 504. The API logged nothing, or a 200 much later.
2. **Shoppers who gave up first.** Suppose the mobile app's time limit is shorter than Front Door's wait for the origin. Then the app gives up first. Front Door's default is 30 seconds (you can set 16 to 240). Front Door logs **499** (client closed the connection). The API finishes with a 200 that counts as good.
3. **Requests that never reach the edge:** DNS failures, TLS failures, or a mobile network losing the request.

So 99.97% was true, but only for requests that reached the API.

**How to prove it:** count the same five minutes at three places: app attempts, Front Door's `FrontDoorAccessLog` (in `AzureDiagnostics`) and `AppRequests`. Then group the edge records by `HttpStatusCode` and `ErrorInfo`, such as `OriginTimeout` and `OriginConnectionError`.

**2. Production architectural fix**

```mermaid
flowchart LR
  App["Mobile and web clients<br/>OpenTelemetry RUM"] --> AFD["Azure Front Door<br/>access log, SLO of record"]
  AFD --> API["Checkout API<br/>server SLI, diagnosis"]
  App -. "attempts minus edge count" .-> Gap1["Never reached the edge"]
  AFD -. "edge count minus API count" .-> Gap2["Edge or origin failures"]
  API --> LA["Log Analytics"]
  AFD --> LA
  App --> LA
```

1. **Make the edge the official place to measure the SLO.** It is the closest point you control that sees every request, with complete logs. A request is good only if all of these are true:
   - the status is 2xx or an expected 4xx;
   - the status is not 0, 5xx or 499;
   - `TimeTaken` is under the speed limit.

```kusto
// Edge SLI for checkout - shape only; check column suffixes
AzureDiagnostics
| where Category == "FrontDoorAccessLog" and routeName_s == "checkout"
| extend status = toint(httpStatusCode_s), secs = todouble(timeTaken_s)
| extend outcome = case(status == 0 or status >= 500, "edge-or-origin-error",
                        status == 499, "client-gave-up",
                        secs > 4.0, "too-slow", "good")
| summarize n = count() by outcome, bin(TimeGenerated, 5m)
```

   Count a 499 as bad only when `TimeTaken` was longer than the app's own time limit. Otherwise a shopper leaving the page would use up budget.

2. **Keep the server SLI as an internal SLO** for the checkout team, and use it to find where failures come from. Use the Front Door metrics `Percentage5XX` and `OriginHealthPercentage` for fast detection.
3. **Add measurements from the client:**
   - The web app uses the Application Insights JavaScript SDK.
   - For mobile apps, App Center Analytics ends on **31 March 2027**. Learn's migration guide (preview) uses community OpenTelemetry Android and iOS SDKs. They send OTLP to a gateway you run, either an OpenTelemetry Collector or API Management. Microsoft supports the data only once it reaches Azure Monitor.

   Treat the client view as a **diagnostic SLI** that finds gaps, not as the error budget. It is sampled, delayed and affected by the user's network.
4. **Link the views for each request.** Front Door sends the `X-Azure-Ref` tracking ID to the origin and to the client. Record it in API spans and client data. Then you can follow one failed checkout across all three logs.
5. **Put the time limits in the right order.** The client limit should be longer than the edge limit. The edge limit should be longer than the server's own deadline. The API should cancel work it can no longer deliver, so no 200 arrives after the shopper has left.
6. **Run a daily comparison report:**
   - client attempts minus edge requests gives the "never reached" count;
   - edge requests minus API requests gives the "failed at edge or origin" count.

   Alert if either gap grows.

**3. Key trade-offs**

- **Edge logs cost money.** Access logs are off by default, and every request is a record. Keep only the routes that matter.
- **Client SLIs** include shoppers' bad Wi-Fi. They are good for trends, but weak as a formal promise.
- **Counting 499s** needs a careful rule, or impatient users become "unavailability".
- **The stricter SLI** will show worse numbers on bad nights. Agree the new starting level with leadership before you switch.

#### Follow-up question and quick answer

> **Follow-up:** Front Door itself had a problem in one region and logged nothing for some requests. What catches that?
>
> **Quick answer:** Only something outside it. The client data shows the gap between attempts and edge requests, and test requests from several places fail. That is why the client view stays as the check for coverage, even though the SLO is measured at the edge.

> 🔗 **Go deeper:** [Where you measure decides what you can see](#sre-slos/h-where-you-measure-decides-what-you-can-see) · [Q159. Slow mobile uploads time out at the edge](#sa-m04/h-q159-slow-mobile-uploads-time-out-at-the-edge)

### Q970. KQL proves timeouts come from two un-upgraded nodes

> **Scenario.** A parcel company's tracking API on AKS has 2% database timeouts at peak, hidden by dashboard averages. Explain the KQL you would write: failed dependencies by instance, joined with Container Insights inventory. Prove that every failure comes from pods on two nodes that a half-done node image upgrade missed.

> **The idea:** Averages can hide failures that all come from a few machines. Group by instance and join with where each runs.

#### Architectural answer

**1. Root cause / core challenge**

Averages hide the pattern. 2% across 40 pods can mean every pod failing a little, or six pods failing a lot. Only the second points to the infrastructure. Nothing in the telemetry named the node (server), so dashboards could not show it.

**Three data sources make the chain:**

- **`AppDependencies`** records each outgoing call. Its `AppRoleInstance` comes from the OpenTelemetry resource attribute `service.instance.id`. By default that is the machine name, which in a pod is usually the pod name.
- **`KubePodInventory`** links the pod `Name` to its node, in the `Computer` column.
- **`KubeNodeInventory`** holds each node's `Labels`, including `kubernetes.azure.com/node-image-version`.

**What you must prove:** every failure comes from pods on two nodes whose image (operating system version) differs from the rest of the pool. It must be true at the same time, for the same code version and against the same database.

**2. Production architectural fix**

```mermaid
flowchart TB
  A["AppDependencies<br/>failures by AppRoleInstance"] --> B["KubePodInventory<br/>pod to node"]
  B --> C["KubeNodeInventory<br/>node to image version"]
  C --> D{"All failures on<br/>the old image?"}
  D -->|"yes"| E["Cordon and drain<br/>the two nodes"]
  E --> F["Failure rate drops<br/>proves the cause"]
  D -->|"no"| G["Split by zone, version<br/>or database target"]
```

**Step 1. Count failures by instance.** Weight every count by `ItemCount`, because sampling is on.

```kusto
// Shape only - check the Labels format in your workspace
let t0 = datetime(2026-12-10 17:00); let t1 = datetime(2026-12-10 19:00);
let deps = AppDependencies
  | where TimeGenerated between (t0 .. t1) and AppRoleName == "tracking-api"
  | where DependencyType == "SQL"
  | summarize calls = sum(ItemCount), failed = sumif(ItemCount, Success == false)
      by Pod = AppRoleInstance, AppVersion;
let podNode = KubePodInventory
  | where TimeGenerated between (t0 .. t1) and Namespace == "tracking"
  | summarize arg_max(TimeGenerated, Computer) by Name
  | project Pod = Name, Node = Computer;
let nodeImage = KubeNodeInventory
  | where TimeGenerated between (t0 .. t1)
  | summarize arg_max(TimeGenerated, Labels) by Computer
  | extend L = parse_json(Labels)
  | extend Image = tostring(L[0]["kubernetes.azure.com/node-image-version"])
  | project Node = Computer, Image;
deps
| join kind=leftouter podNode on Pod
| join kind=leftouter nodeImage on Node
| summarize calls = sum(calls), failed = sum(failed), pods = dcount(Pod)
    by Node, Image, AppVersion
| extend failPct = round(100.0 * failed / calls, 2)
| order by failed desc
```

**Step 2. Check the result before you believe it:**

- **Rows with no match.** An empty `Node` means `AppRoleInstance` is not the pod name. Fix the attribute; do not guess.
- **The expected picture** (illustrative): two nodes on the older image with failure rates near 25%; every other node near 0%; the same `AppVersion` everywhere.
- **The sum.** If those two nodes handle 8% of the calls with 25% failure, that alone gives the 2% across all pods.

**Step 3. Rule out the other likely causes:**

- Split by zone label and by `Target`. If one zone or one database replica were the cause, the story would be different.
- Run `make-series` of failures per node. The failures should start when the upgrade stopped, not at the last release.
- Pods moved off a bad node should stop failing.

**Step 4. Confirm the upgrade state:**

```shell
kubectl get nodes -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{.metadata.labels.kubernetes\.azure\.com\/node-image-version}{"\n"}{end}'
az aks nodepool show -g rg-track --cluster-name aks-track -n apps --query nodeImageVersion
```

The Activity log shows the failed or cancelled upgrade.

**Step 5. Capture how it fails, then act:**

- On one bad node, run `kubectl debug node/<node>`. Capture TCP resends and connection states towards the database port. Compare the release notes of the two images.
- Then cordon and drain both nodes (stop new pods and move the old ones away). If the failure rate returns to normal within minutes, that proves the cause.

**Finish the job:** run `az aks nodepool upgrade --node-image-only` again, and find out why it stopped. A PodDisruptionBudget that blocks the drain is the usual reason.

**Guardrails:**

- Add `k8s.node.name` as a resource attribute, so future investigations do not need the join.
- Alert when a node pool runs more than one image version for over 24 hours.
- Split dashboards by node, not just by service.
- Move to the `NodeImage` auto-upgrade channel with a maintenance window.

**3. Key trade-offs**

- **Inventory tables are snapshots.** `arg_max` can put a pod on the wrong node if it moved during the window. Make the window smaller, or join on time buckets.
- **Draining two nodes** removes capacity during busy times; add nodes first.
- **With managed Prometheus and node labels,** the same split is one PromQL query.

#### Follow-up question and quick answer

> **Follow-up:** What if the join shows failures spread evenly across all nodes, but only at busy times?
>
> **Quick answer:** Then the node is not the cause. Look at shared limits that grow with load. These are waiting for a free database connection, SNAT ports (ports used for outgoing connections) on the way out, or full database vCores. Split by `Target` and connection wait metrics instead.

> 🔗 **Go deeper:** [Joins: the kinds and the traps](#sre-kql/h-joins-the-kinds-and-the-traps) · [G. Kubernetes and platform](#sre-cheatsheet/h-g-kubernetes-and-platform) · [Q61. Crash-looping pods stall a node image upgrade](#sa-m02/h-q61-crash-looping-pods-stall-a-node-image-upgrade)

### Q971. Late-ingesting agent misleads the incident timeline

> **Scenario.** A betting company's timeline from Log Analytics showed errors starting four minutes after a deployment. Rolling back changed nothing, because one node's agent sent logs late. Explain how you build a trustworthy incident timeline in KQL with TimeGenerated, `ingestion_time()` and checks between sources.

> **The idea:** A log has two times: when it happened and when it arrived. Late arrival can make the timeline look wrong.

#### Architectural answer

**1. Root cause / core challenge**

Every Log Analytics row has two times:

- `TimeGenerated` is when the source says the event happened. For `ContainerLogV2` it is the time written on the log line.
- `ingestion_time()` is when you could first query it. `_TimeReceived` is when the Azure endpoint received it.

The incident call (bridge) took `min(TimeGenerated)` over the errors visible **at that moment**. But the Container Insights agent on one node was behind with its work. For example (illustrative): the release finished at 20:14.

At 20:31 the earliest visible error was from 20:18, "four minutes after". The slow node's rows arrived at 20:40 with `TimeGenerated` values from 20:06, **before** the release. The timeline was built from data that was not yet complete.

Three more traps cause the same mistake:

- **Sources that do not set `TimeGenerated`.** Learn says Azure Monitor then uses `_TimeReceived`, so a late arrival makes the event look later. Values more than two days old or a day in the future are also replaced with the receive time.
- **Wrong clocks.** `TimeGenerated` is only as good as the clock that wrote it.
- **Slow markers.** If "the release happened at" comes from the Activity log, Learn says that log takes 3 to 20 minutes to arrive. Front Door's resource logs take 3 to 10.

Learn puts the average delay before data arrives at under 10 seconds. So minutes of delay is a problem with the agent.

**How to prove it:** run the query as it looked when the incident team ran it, and measure the delay for each source.

```kusto
// shape only - check columns in your workspace
let t0 = datetime(2026-11-28 19:50); let t1 = datetime(2026-11-28 21:00);
let asOf = datetime(2026-11-28 20:31);   // when the bridge ran its query
union
  (ContainerLogV2 | where LogLevel == "ERROR"
     | project TimeGenerated, Src = "pod log", Who = Computer),
  (AppRequests | where Success == false
     | project TimeGenerated, Src = "app", Who = AppRoleInstance),
  (KubeEvents | where Reason in ("Killing", "Started")
     | project TimeGenerated, Src = "k8s", Who = Name)
| where TimeGenerated between (t0 .. t1)
| extend Ingested = ingestion_time()
| summarize FirstEvent = min(TimeGenerated),
            FirstKnownAtAsOf = minif(TimeGenerated, Ingested <= asOf),
            MaxLagSec = max(datetime_diff("second", Ingested, TimeGenerated))
    by Src, Who
| order by FirstEvent asc
```

Expect one node with `FirstEvent` before the release, an empty `FirstKnownAtAsOf` and minutes of delay. Application Insights rows from pods on that node are a second, separate witness. They do not use the node agent, so they show failures from 20:06.

**2. Production architectural fix**

1. **During the incident:** rebuild the timeline with the delay columns. Follow the earliest real event, not the release. Once the release is found innocent, release it again.
2. **Timeline rules.** Every entry written by the note taker (scribe) records the event time, its source and when it became visible. Nobody concludes "X started after Y" until each source has **settled**. That means its newest `ingestion_time()` is past the end of the window plus that source's p95 delay (95% of rows arrive within it). Save the query as a function.
3. **Record changes with a trusted clock.** The pipeline writes its own release start and end events, for example as an Application Insights annotation or a custom event. Check them against `KubeEvents` for the rollout. The Activity log is the audit record, not the clock.
4. **Fix the late agent.** Check its pod's limits and restarts, and the amount of logs on the node. Cut noise with a DCR transformation. For custom text logs, read the event's own time into `TimeGenerated`.
5. **Guardrails:**
   - An alert per node when data arrives late. Use the pattern Learn advises: filter on `ingestion_time()` over the last few minutes, plus a wider `TimeGenerated` range.
   - An alert for nodes that stop sending altogether.
   - Dashboards that shade the newest few minutes.
   - A "data as of" field in the incident form.

Keep the post-mortem blameless. The team reasoned correctly from data that the system never marked as incomplete.

**3. Key trade-offs**

- **Waiting for data to settle slows the first conclusion** by a few minutes. That is cheaper than rolling back the wrong release.
- **Delay columns and joining several tables cost query time.** Keep them in saved functions limited to the incident period.
- **Higher agent limits use node capacity.** Writing fewer logs is often the better fix.

#### Follow-up question and quick answer

> **Follow-up:** Your log alerts work on TimeGenerated. Did the late rows also slip past the alerts?
>
> **Quick answer:** Almost certainly. A row that arrives after its time window has been checked is never counted by that rule. Either delay the check by the measured p95 delay, or filter alert queries on `ingestion_time()` over the last N minutes with a wider `TimeGenerated` range. Then late rows are counted when they arrive.

> 🔗 **Go deeper:** [The forensics funnel](#sre-kql/h-the-forensics-funnel) · [Template 2: incident timeline (the Scribe's document)](#sre-incident-command/h-template-2-incident-timeline-the-scribe-s-document) · [Data collection rules and the Azure Monitor Agent](#sre-azure-monitor/h-data-collection-rules-and-the-azure-monitor-agent)

### Q972. Trace breaks at the Service Bus queue

> **Scenario.** A car claims platform's full request view in Application Insights stops at a Service Bus queue. The worker's spans start new operation IDs, so a failed claim cannot be traced from website to worker. Explain how you find the break with KQL, what you expect in message properties, and how you fix it.

> **The idea:** A trace crosses a queue only if the message carries it. The sender must add it and the receiver must use it.

#### Architectural answer

**1. Root cause / core challenge**

A trace (the record of one request across services) crosses a queue only if two things happen. The sender (producer) **writes** the trace context into the message. The receiver (consumer) **reads it back** and makes it the parent of its work. Service Bus defines where to put it: the `Diagnostic-Id` application property. Learn says its value uses the W3C `traceparent` format (`00-<trace-id>-<span-id>-<flags>`). The trace ID in it should equal the portal request's `OperationId`.

The chain can break in only two places:

- **The producer does not add it.** Azure SDK messaging tracing is still **experimental**. The Azure.Core docs say messaging libraries need the `Azure.Experimental.EnableActivitySource` switch, and the `Azure.*` sources must be registered with the tracer. A service moved to OpenTelemetry without both can send messages with no `Diagnostic-Id`.
- **The consumer does not read it.** Learn notes that the SDK traces processing only when you use `ServiceBusProcessor.ProcessMessageAsync`. A hand-written `ReceiveMessagesAsync` loop that starts its own `Activity` creates a new trace for every message. That is exactly "new operation IDs".

**Find the break using a business key** (such as the claim number), not the trace:

```kusto
// shape only - check property names in your workspace
let claim = "CLM-118842";
union AppRequests, AppDependencies, AppExceptions
| where TimeGenerated > ago(2d)
| where tostring(Properties["claim.id"]) == claim
| project TimeGenerated, AppRoleName, Type, Name, OperationId, Id, ParentId
| order by TimeGenerated asc
```

Portal, API and send rows share one `OperationId`. The worker's rows have another. Look at the worker's first row:

- **Empty `ParentId`, or one equal to its own `OperationId`, under a custom name such as `ProcessClaim`:** the custom loop never read the context.
- **Named `ServiceBusProcessor.ProcessMessage` but still a new trace:** look at the message, because the sending side is the suspect.

Count worker requests that start a new trace, per `Name`. If 100% are on one name, it is one piece of code, not bad luck.

**Check the message itself.** Peek (look without removing) at one in Service Bus Explorer in the portal:

- **`Diagnostic-Id` is there** and its trace ID matches the portal's `OperationId`: the producer is fine, so fix the consumer.
- **It is missing:** fix the producer.
- **It has an old-style value, or the worker still uses `Microsoft.Azure.ServiceBus`:** that library was retired on 2026-09-30, so move off it anyway.

**2. Production architectural fix**

1. **Help the on-call person today.** Save the business key query as a function. Then people can follow a failed claim across the break while the fix is being released.
2. **Producer:** register `AddSource("Azure.*")`. Turn on the messaging switch through `AppContext`, the project file or `AZURE_EXPERIMENTAL_ENABLE_ACTIVITY_SOURCE`. Confirm by peeking a new message. An outbox relay must store `traceparent` with the outbox row and put it back before sending.
3. **Consumer:** move to `ServiceBusProcessor`, which creates `ServiceBusProcessor.ProcessMessage` traces for you. Where a batch loop must stay, read the context yourself:

```csharp
// shape only - check the current docs
static readonly ActivitySource Source = new("Claims.Worker"); // add to AddSource

foreach (var msg in await receiver.ReceiveMessagesAsync(50, ct: ct))
{
    ActivityContext parent = default;
    if (msg.ApplicationProperties.TryGetValue("Diagnostic-Id", out var v)
        && v is string id)
        ActivityContext.TryParse(id, null, out parent);

    using var act = Source.StartActivity(
        "claims-queue process", ActivityKind.Consumer, parent);
    act?.SetTag("messaging.message.id", msg.MessageId);
    act?.SetTag("claim.id", msg.ApplicationProperties["claimId"]);

    await HandleAsync(msg, ct);                 // children join the trace
    await receiver.CompleteMessageAsync(msg, ct);
}
```

   One message handled by one piece of work is a parent and child link. When one operation handles many messages, use span **links** instead.

4. **Guardrails:**
   - A propagation contract test in CI: send a message, and check that the consumer's span has the same trace ID.
   - An alert on the share of traces with no parent (orphan rate) per consumer.
   - Dead-letter tools that read `Diagnostic-Id`, so a failed (dead-lettered) claim still links back to its trace.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| `ServiceBusProcessor` | Tracing, lock renewal and concurrency are built in | Less control than a custom loop |
| Read the context yourself in a loop | Works with batches | Every team must get it right; test it |
| Parent vs link | Parent gives one timeline view; links fit batches | Linked traces need a join query |
| Experimental SDK tracing | Automatic context on every message | Span shapes may change between versions; fix the version and test them |

#### Follow-up question and quick answer

> **Follow-up:** The worker waits up to six hours for a repair shop slot before processing. Do you still want one trace from portal to worker?
>
> **Quick answer:** Then I would link, not use parent. A six-hour child span distorts trace times and the timeline view. The consumer starts a new trace with a link to the message's context and records the waiting time as an attribute. The business key query joins the story together.

> 🔗 **Go deeper:** [Azure Service Bus: Diagnostic-Id and traceparent in application properties](#sre-async-tracing/h-azure-service-bus-diagnostic-id-and-traceparent-in-application-properties) · [Runbook: "the trace stops at the queue"](#sre-async-tracing/h-runbook-the-trace-stops-at-the-queue) · [KQL 2: the orphan rate per consumer service](#sre-async-tracing/h-kql-2-the-orphan-rate-per-consumer-service)

### Q973. Stale upload route after partial failover

> **Scenario.** After a partial regional failover, 6% of an education software's users get 404 errors uploading coursework. Explain how you match Front Door access logs with Application Insights in two regional workspaces using KQL. Then prove one routing rule still sends uploads to the drained region's origin group.

> **The idea:** The most specific route wins. A route you forgot can keep sending traffic to the region you emptied.

#### Architectural answer

**1. Root cause / core challenge**

Front Door chooses the **most specific path**, so `/api/coursework/uploads/*` wins over `/*`. Each route points to one origin group (a set of backends), and a rule set can override it. The failover runbook moved the catch-all route to UK West. But nobody changed a separate upload route that had its own origin group.

UK South was emptied by removing the app's routes from its gateway. The gateway still answered the health probe on `/healthz` with 200. So Front Door kept sending uploads to it, and it returned its default 404. The 6% are (illustrative) the users who uploaded in that period.

**How to prove it:** Learn says `X-Azure-Ref` carries each request's tracking ID to the client **and the origin**, so the app can record it. Join the edge logs to both regional workspaces on it:

```kusto
// shape only - AzureDiagnostics column suffixes vary; check yours
let fd = AzureDiagnostics
  | where Category == "FrontDoorAccessLog" and TimeGenerated > ago(6h)
  | where requestUri_s has "/api/coursework/"
  | project Ref = trackingReference_s, Route = routeName_s,
            Origin = originName_s, Rules = matchedRulesSetName_s,
            Status = toint(httpStatusCode_s);
let app = union
    workspace("<uk-south-workspace-guid>").AppRequests,
    workspace("<uk-west-workspace-guid>").AppRequests
  | where TimeGenerated > ago(6h)
  | project Ref = tostring(Properties["azure.ref"]), AppRole = AppRoleName;
fd
| join kind=leftouter app on Ref
| summarize Requests = count(), NotFound = countif(Status == 404),
            ReachedApp = countif(isnotempty(AppRole)) by Route, Origin, Rules
| order by NotFound desc
```

What you expect to see (illustrative):

| Route | Origin | 404s | Reached the app |
|---|---|---|---|
| route-uploads | UK South gateway | about 100% | 0 |
| route-default | UK West gateway | about 0% | nearly all |

`ReachedApp = 0` proves the 404 came from the emptied gateway, not from the app. Three checks finish the case:

- `az afd route show` names the upload route's origin group.
- The Activity log shows that the failover change touched only the other origin group.
- `FrontDoorHealthProbeLog` records only **failed** probes. No entry for that origin shows that Front Door thought it was healthy.

Use workspace GUIDs in `workspace()`, as Learn advises, and allow 3 to 10 minutes for resource logs to arrive.

```mermaid
flowchart LR
  U["Students"] --> AFD["Azure Front Door"]
  AFD -->|"route-default /*"| OGM["og-main<br/>UK West active"]
  AFD -->|"route-uploads<br/>/api/coursework/uploads/*"| OGU["og-uploads<br/>UK South only"]
  OGM --> W["AKS UK West<br/>coursework-api"]
  OGU --> S["UK South gateway<br/>app routes removed"]
  S -->|"default 404"| AFD
  P["Health probe /healthz"] -->|"200 OK"| S
```

*The probe tests the gateway, not the route's real backend, so the emptied origin stays "healthy".*

**2. Production architectural fix**

1. **Reduce the harm:** add the UK West origin to `og-uploads` and disable the UK South one, for example with `az afd origin update --enabled-state Disabled` (shape only). Run the query again until `Origin` changes, then tell affected users to retry.
2. **Make failover one single change.** Every origin group holds both regions. One infrastructure code setting, such as `activeRegion`, sets their priorities for every group. The runbook lists every route **and** every route override in rule sets.
3. **Probes that match the route.** Each origin group probes a path served by its own backend, such as `/api/coursework/healthz`. When the app is removed, the probe fails and Front Door stops sending traffic there.
4. **Guardrails:**
   - **Check after failover:** the query must show zero requests to emptied origins on any route within 15 minutes.
   - **A CI policy test** that fails if any route's origin group has origins in only one region.
   - **Log alerts on 404s per route.** The `Percentage4XX` metric has no split by route, so this must come from the access logs.
   - **App telemetry:** a small middleware records `X-Azure-Ref` on every request span, so the join always works.

**3. Key trade-offs**

- **Probes for each route catch this failure.** But a probe that checks too many dependencies can mark every origin unhealthy at once. Probe only the route's own service.
- **Two regions in every origin group** costs some idle capacity in the standby region, and the code that sets priorities must be tested.
- **Queries across workspaces** are slower and need read access to both workspaces. Learn allows up to 100 workspaces per query. Keeping Front Door logs in one workspace keeps the join simple.

#### Follow-up question and quick answer

> **Follow-up:** Why did the 4xx alert not page anyone? It is set at 5%.
>
> **Quick answer:** Uploads are a small share of requests. So even 100% failure on one route hardly moves the 4xx percentage for the whole endpoint. Alert per route, or per user journey, from the access logs. A synthetic (test) upload is the cheapest detector.

> 🔗 **Go deeper:** [Front Door: origin group with health probes](#sd-multi-region/h-front-door-origin-group-with-health-probes) · [Failover and failback: runbooks, split brain, and who presses the button](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button) · [Q971. Late-ingesting agent misleads the incident timeline](#sa-m20/h-q971-late-ingesting-agent-misleads-the-incident-timeline)

## Live debugging: crash, hang and memory dumps (Q974–Q981)

These cases cover crashes, hangs and memory growth. A **dump** is a saved copy of a process's memory that you can study later.

### Q974. Crash dump from .NET 10 pods restarting on AKS

> **Scenario.** A pensions company's .NET 10 API pods on AKS restart several times a day. The container log ends with a repeating stack trace, and Application Insights records nothing. Explain how you capture a crash dump, get it out, analyse it with LLDB and SOS or dotnet-dump, and confirm the cause.

> **The idea:** Some crashes end the process before your error handling runs. Get the runtime to save a dump outside the container.

#### Architectural answer

**1. Root cause / core challenge**

The same stack trace repeating, plus silence in Application Insights, is the sign of a **stack overflow** (a method calls itself until memory for calls runs out). Learn shows the runtime writing `Stack overflow.` to stderr, then the same frame again and again.

A `StackOverflowException` **cannot be caught**, and the process is ended. So no error handler runs and no exporter sends its last data.

First, check what you already have:

- `kubectl logs <pod> --previous` shows the dead container's stderr.
- `kubectl describe pod` shows `Last State: Terminated` with reason `Error` rather than `OOMKilled`, and an exit code above 128, which means a signal ended it.

The log names the method that kept calling itself, for example `SchemeRulesResolver.Resolve`. It does **not** show which data made it loop forever. A memory dump (a copy of the process memory) holds that.

**2. Production architectural fix**

1. **Capture on the next crash.** Add the runtime's crash dump settings to the Deployment:
   - `DOTNET_DbgEnableMiniDump=1`.
   - `DOTNET_DbgMiniDumpType=2`, a Heap dump. This is the default type, and it includes the objects in memory.
   - `DOTNET_DbgMiniDumpName=/dumps/%e-%h-%p-%t.dmp`. Here `%h` is the host name, which is the pod name.
   - `DOTNET_EnableCrashReport=1`, which writes a JSON crash report next to the dump (Linux only).
   - `DOTNET_CreateDumpDiagnostics=1` on the first run.

   `createdump` uses `ptrace` (a Linux call to inspect another process), so seccomp or Yama level 2 or 3 can block it. Prove that capture works in staging.
2. **Give `/dumps` a real place,** large enough for a dump about as big as the process.
   - **`emptyDir` with a `sizeLimit`:** Kubernetes keeps pod volumes when a **container** restarts, and a crash loop is exactly that. The dump is lost if the pod is deleted.
   - **Azure Files in a locked-down storage account:** survives moving the pod. It needs RBAC, a private endpoint and short retention.
3. **Get it out, or do not.** A chiseled image (a very small image) has no shell or tools, and `kubectl cp` needs `tar` inside the container. Instead, attach a temporary (ephemeral) container that shares the app's process space:
   - Run `kubectl debug -it pod/<pod> --image=mcr.microsoft.com/dotnet/sdk:10.0 --target=api --profile=general` (shape only).
   - Read the dump through `/proc/<pid>/root/dumps`, and study it there with dotnet-dump. Then personal data never leaves the cluster.
   - Or download it to an analysis VM with the same processor type and Linux version, as Learn requires for `dotnet-dump analyze`.
4. **Analyse.**

```shell
# managed view only (shape only)
dotnet-dump analyze /dumps/Pensions.Api-api-7c9f-1-1765000000.dmp
> clrthreads                  # the thread with the overflow
> setthread <n>
> clrstack                    # thousands of SchemeRulesResolver.Resolve frames
> dso                         # Scheme objects on this stack
> dumpobj <scheme address>    # SchemeId and ParentSchemeId values
# native and managed together, with LLDB and SOS
dotnet-sos install
dotnet-symbol --host-only --debugging <dump>   # host and DAC, next to the dump
lldb --core <dump> ./dotnet
(lldb) setsymbolserver -ms
(lldb) loadsymbols
(lldb) bt                     # one IP repeated many times
(lldb) ip2md <repeating IP>   # names the managed method
(lldb) clrstack -f            # native and managed frames mixed
```

   dotnet-dump shows .NET (managed) frames only. Use LLDB when native frames matter.

5. **Confirm before you change code.** Suppose `dumpobj` shows that schemes 4471 and 4472 each list the other as parent (illustrative). Confirm the loop in the database. Then send a request for 4471 again in staging: it must crash the same way. Only then fix:
   - Isolate the looping rows.
   - Replace the self-calling code with a simple loop that remembers visited items and has a depth limit.
   - Call `RuntimeHelpers.EnsureSufficientExecutionStack()` in any self-calling code that remains. It then throws `InsufficientExecutionStackException`, which you can catch, instead of killing the process.
   - Add a loop check, such as a recursive CTE (a query that follows parent links), to the import's validation.
6. **Guardrails:**
   - Keep dump capture on all the time, with a retention policy and access control.
   - Alert on container restarts by reason and exit code.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Heap dump | Object values, so you can see the data | Large files full of members' personal data |
| Mini dump | All call stacks, small, less personal data | No objects; may not show which data |
| `emptyDir` | No storage to manage | Lost when the pod is deleted |
| Azure Files | Survives moving the pod | One more store to secure and expire |
| Analyse in cluster | Data never leaves | An SDK image in a production namespace |

#### Follow-up question and quick answer

> **Follow-up:** Could dotnet-monitor in a sidecar not have captured this automatically?
>
> **Quick answer:** Not this one. dotnet-monitor's collection rules work on a live process through its diagnostic port, and a stack overflow ends the process at once. Only the runtime's own `createdump` path still runs. Keep dotnet-monitor for hangs, leaks and CPU problems.

> 🔗 **Go deeper:** [Q428. OOMKilled with a small managed heap](#sa-m09/h-q428-oomkilled-with-a-small-managed-heap) · [Q425. Card data and API keys in crash dumps](#sa-m09/h-q425-card-data-and-api-keys-in-crash-dumps) · [Chiseled and distroless images](#k8s-containers/h-chiseled-and-distroless-images)

### Q975. Vendor native DLL access violation and ownership

> **Scenario.** A manufacturer's .NET Framework 4.8 warehouse service on Azure VMs crashes nightly with an access violation inside a supplier's native label printing file (DLL). The supplier blames the .NET code. Explain capturing the crash with ProcDump, analysing it in WinDbg with SOS, and proving who owns the bug.

> **The idea:** The place a crash happens isn't always the cause. Use the dump to see who passed bad memory or settings.

#### Architectural answer

**1. Root cause / core challenge**

An access violation (0xC0000005, touching memory you may not touch) **inside** a DLL shows where the CPU failed, not who caused it. Three kinds of cause look the same in the event log:

- **Your .NET code broke the rules of calling native code (interop).** One cause is a wrong length or buffer size. Another is a wrong `CharSet`, calling convention or packing in the P/Invoke signature (the declaration of the native call).

A managed array can also cause it: the DLL uses it after the call while the garbage collector moves it. So can a callback delegate that was garbage collected. Learn's `callbackOnCollectedDelegate` page describes these as random access violations that depend on load.
- **The vendor's code damages its own memory,** for example by writing past the end of a buffer it created itself.
- **Nobody wrote down the rules of use,** usually thread safety. A night batch that prints labels in parallel is the classic cause.

Since .NET Framework 4, errors that mean damaged state, such as access violations, are **not given to managed `catch` blocks** by default. So the service dies without useful logs.

**2. Production architectural fix**

1. **Capture.** Run two dump tools on each VM:
   - **WER LocalDumps (Windows Error Reporting), always on:** under `HKLM\SOFTWARE\Microsoft\Windows\Windows Error Reporting\LocalDumps\Warehouse.Service.exe`, set `DumpType=2` (full), a `DumpFolder` on a data disk with tight access rights, and a `DumpCount`.
   - **ProcDump for the night period:** `procdump -accepteula -ma -e -n 3 -w Warehouse.Service.exe D:\dumps`. Here `-e` writes a dump on an **unhandled** exception and `-w` waits for the process to start. Do not use `-e 1`: every managed `NullReferenceException` starts as a first-chance access violation.
2. **Analyse in WinDbg.**

```shell
!analyze -v
.ecxr
kv
lmvm LabelVendor
r
!address <faulting address>
.loadby sos clr
!clrstack -a
!gcwhere <pointer argument>
~*kb
```

   - `!analyze -v`, `.ecxr` and `kv` give the failing frame, such as `LabelVendor!EncodeGs1+0x5e`.
   - `lmvm` shows the DLL version.
   - `!address` says whether the bad address is freed, heap, stack or image.
   - `!clrstack -a` shows the arguments of the P/Invoke caller.
   - `!gcwhere` says whether a pointer is inside the .NET (GC) heap.
   - `~*kb` shows other threads inside the DLL.
3. **Turn the findings into who owns the fault:**

```mermaid
flowchart TD
  A["Full dump: AV in<br/>LabelVendor.dll"] --> B{"Bad address is a<br/>collected callback thunk?"}
  B -->|"yes"| M1["Managed owns:<br/>keep the delegate alive"]
  B -->|"no"| C{"Pointer argument in GC heap,<br/>used after the call?"}
  C -->|"yes"| M2["Managed owns:<br/>pin or copy to native memory"]
  C -->|"no"| D{"Two threads inside<br/>the DLL at the crash?"}
  D -->|"yes"| E["Read the thread-safety contract<br/>owner follows the docs"]
  D -->|"no"| F{"Native harness, same inputs,<br/>no CLR: crashes?"}
  F -->|"yes"| V["Vendor owns:<br/>send the evidence pack"]
  F -->|"no"| G["Full page heap run<br/>to find the first bad write"]
```

*A command or an experiment answers each question, not opinion.*

4. **Get sharper evidence on one VM.**
   - **Full page heap:** run `gflags /p /enable Warehouse.Service.exe /full`. It puts a blocked memory page after each allocation. So the crash happens at the **first** write past the end. It uses a lot of memory and starts only after a restart.
   - **The MDA (a debugging check):** turn on `callbackOnCollectedDelegate` there. It keeps the last 1,000 callback stubs (thunks) alive by default. A call on a collected delegate then becomes a report that names its type.
5. **Settle it.** In this illustrative case, page heap stopped the process in `EncodeGs1` as it wrote one byte past a 64-byte buffer **it had created itself**. The input was a 65-character GS1 string, and the .NET side passed the correct length. A 30-line C++ test program caused the same crash with no .NET in the process. Send the vendor the evidence pack:
   - The test program and its inputs.
   - The DLL version and the position of the failing instruction.
   - The dump, under NDA (secrecy agreement): it contains customer addresses.
6. **Limit the damage while you wait.**
   - Check input lengths before each call.
   - Move the DLL into a small separate print process. Then a native crash costs one label, not the night run.
   - Add the test program, with random label data, to CI for every vendor release.

**3. Key trade-offs**

- **Full dumps settle arguments,** but they contain personal data. Limit who can read them and delete them quickly.
- **Page heap and MDAs make the process slow and use a lot of memory.** Run them on one VM, never on all of them.
- **A separate print process adds a call between processes and one more thing to deploy.** But it turns a crash of the service into a failed print job.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add `HandleProcessCorruptedStateExceptions` and catch the access violation, so the service keeps running?
>
> **Quick answer:** Because the process memory is already damaged. The extra write may have damaged other blocks, and you would keep printing on top of them. Learn advises against running in that state. Put the DLL in its own process and let that process die cleanly.

> 🔗 **Go deeper:** [Q433. A blocked finaliser behind a native driver](#sa-m09/h-q433-a-blocked-finaliser-behind-a-native-driver) · [Q425. Card data and API keys in crash dumps](#sa-m09/h-q425-card-data-and-api-keys-in-crash-dumps) · [Contributing factors, not a root cause](#sre-postmortems-chaos/h-contributing-factors-not-a-root-cause)

### Q976. Weekly hang with an empty sync-block table

> **Scenario.** A tax filing website on Windows App Service hangs about once a week, just after a restart under load. CPU is near zero, and the hang dump's sync block table shows no lock owners. Explain the dump analysis: what do you look for when the lock table is empty, and what do you expect to find?

> **The idea:** An empty lock table doesn't mean nothing is waiting. Many hangs wait on tasks or start-up code that it doesn't show.

#### Architectural answer

**1. Root cause / core challenge**

An empty sync-block table proves less than it seems. With no arguments, `syncblk` lists only locks that a thread **holds**, which means `lock` and `Monitor.Enter`. Most hangs in a modern .NET app are waiting for something else:

- **Task waits.** `.Result`, `.Wait()` and `GetAwaiter().GetResult()` stop the thread until an event fires. It holds no lock while it waits.
- **Type initialisers (static constructors).** Learn says a static constructor runs "in a locked region based on the specific type". This is the runtime's own lock, not a sync block. Learn warns that waiting on tasks inside one risks deadlock (everyone waits for each other).
- **Kernel and slim locking tools**, such as `SemaphoreSlim.Wait`, `Mutex` and raw wait handles.
- **Async waits**, which use no thread at all (see Q977).

"Just after a restart, under load, CPU near zero" points to first-time code that every request reaches at once. I would expect to find this:

1. One thread runs the static constructor of a rate table cache. It loads data by calling an async API and waiting for it in a blocking way.
2. Hundreds of request threads (about 300 in my example) wait for that type's initialisation lock.
3. The next step that would finish the load is stuck in the thread pool queue behind thousands of requests.
4. Every new thread the pool adds takes a request, touches the same type and gets stuck.

.NET's help for blocked threads (adding more threads) does not fix this. Learn says it "currently" applies only to work items "that wait for another task to complete". Threads waiting on a type initialiser do not count.

**2. Production architectural fix**

1. **Capture the right dumps.** The hang is weekly, so make capture automatic:
   - Set Auto-Heal with a trigger on request time. Learn says it runs `procdump -accepteula -r -dc "Message" -ma <PID> <PATH>`. **Collect a Memory dump** covers a manual capture.
   - Take two or three dumps about 30 seconds apart. If the call stacks are identical, it is a hang, not slowness.
2. **Analyse in order.** Use WinDbg with SOS (put `!` before commands) or `dotnet-dump analyze`:

```shell
syncblk           # empty: no thread owns a monitor
threadpool        # all workers busy, queue large and growing
threadpoolqueue   # what is waiting for a free thread
parallelstacks    # 300 threads fold into a few stack shapes
clrstack -all     # find the one thread inside a .cctor
dumpstackobjects  # on that thread: the Task it is blocked on
taskstate <addr>  # still not completed
```

   **What I expect to see:**
   - `parallelstacks` groups about 300 threads into one shape, each stopped at its first use of the cache type.
   - WinDbg's native stacks (`~*k`) show them in the runtime's wait for class initialisation. `dotnet-dump` cannot: Learn says it does not show native frames.
   - One thread shows the cache type's static constructor calling `GetAwaiter().GetResult()`.
   - `threadpoolqueue` holds the next step of that load far down a queue of request work.
3. **Prove it before you change anything.**
   - Match the task that the initialiser waits for to the waiting step in the queue.
   - Repeat it in staging: restart under a load test and it hangs. Use the cache type once before traffic arrives and it does not.
4. **Reduce the harm.** Hold back traffic until warm-up is done, with `applicationInitialization` and a Health check path that returns 200 only once the tables are loaded.
5. **Lasting fix.** No input or output (I/O) in static constructors or `Lazy` factories. Load the tables asynchronously in a hosted service (a background task). Publish a read-only copy, and have requests `await` one saved `Task`.
6. **Guardrails.** A code analyser rule against blocking waits on tasks. An alert when `dotnet.thread_pool.queue.length` rises while CPU stays flat. A "restart under load" test on every release.

```mermaid
flowchart TD
  A["syncblk shows no owners"] --> B{"threadpool queue growing?"}
  B -->|"no, workers idle"| C["Async wait: use dumpasync, see Q977"]
  B -->|"yes"| D["parallelstacks: where do threads stop?"]
  D --> E["Task.Wait or GetResult:<br/>sync-over-async"]
  D --> F["First touch of a type:<br/>static constructor lock"]
  D --> G["WaitOne or SemaphoreSlim.Wait:<br/>kernel or slim wait"]
  F --> H["Find the .cctor thread<br/>and the Task it waits on"]
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| Auto-Heal dump on slow requests | Catches a weekly event with nobody watching | A full dump pauses the process and contains tax data, so treat it as sensitive and delete it soon |
| Warm-up gate | No user ever meets an unprepared type | Slower to start taking traffic, and a failing data source blocks start-up |
| Async load at start-up | Removes this whole kind of deadlock | More code to handle: readiness, refresh and what to do on failure |

#### Follow-up question and quick answer

> **Follow-up:** Why not set the thread pool minimum to 1,000 and move on?
>
> **Quick answer:** Threads stuck on the type's initialisation lock wait however many you add. So more threads only make a bigger pile behind one blocked initialiser. Worse, Learn says that if a static constructor throws, the runtime will not run it again, and the type stays uninitialised for the life of the process. One load that times out would then break every filing until the next restart.

> 🔗 **Go deeper:** [Q401. Sync-over-async starves the checkout thread pool](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool) · [Q402. Lazy token fetch stalls new App Service instances](#sa-m09/h-q402-lazy-token-fetch-stalls-new-app-service-instances)

### Q977. dumpasync and the 100-second reservations hang

> **Scenario.** A hotel group's booking API hangs for 100 seconds on about one call in 2,000 to its reservations gateway. The thread pool is idle and a dump shows no blocked threads. Explain how you use dotnet-dump's async commands to find what these requests wait for and why it never ends, and confirm it.

> **The idea:** Async code can wait with no blocked thread. The waiting work sits in memory objects, so look there.

#### Architectural answer

**1. Root cause / core challenge**

The number gives it away: 100 seconds is the default of `HttpClient.Timeout`, 100,000 ms. No thread is stuck. Each request is a chain of async steps waiting for a network reply that never arrives, until the client's time limit ends it.

That is why the thread pool is idle and `clrstack` shows nothing. The evidence is on the heap (object memory), in the objects that hold paused async methods.

The async stack tells you which of three cases you have:

- **Waiting for a connection** from the pool (no free connection or HTTP/2 stream).
- **Waiting for reply data** on a connection that is already open.
- **Waiting on the app's own `TaskCompletionSource`** that some code path forgets to complete.

My first idea is the second case, caused by a connection dropped silently:

1. To save mTLS handshakes (two-way secure connection setups), the client raised `PooledConnectionIdleTimeout` to 10 minutes. From .NET 6 the default is 1 minute.
2. The gateway is behind an internal Standard Load Balancer. Learn says its idle timeout is 4 minutes by default, and by default it will "silently drop flows". Without TCP reset, "packets are silently dropped."
3. A request on a connection that was idle for 4–10 minutes goes nowhere: no reply and no reset (RST). So the handler has nothing to retry on. TCP keeps resending until the time limit ends.

This is the silent version of [Q138](#sa-m03/h-q138-nat-idle-timeout-resets-pooled-partner-connections), where a reset made the failure fast.

**2. Production architectural fix**

1. **Any dump will do.** The sum is illustrative: at 200 gateway calls a second, 1 in 2,000 is 0.1 new hangs a second. Each lasts 100 s, so about 10 are in progress at any moment.
2. **Walk the async stacks.** `dumpasync` follows task objects and the steps that continue them, and skips finished tasks unless you pass `--completed`. The options below come from the current command source code. Learn's SOS table still lists older options, so check `help dumpasync`.

```shell
dotnet-dump collect -p 1 --type Heap -o /diag/booking.dmp
dotnet-dump analyze /diag/booking.dmp
> threadpool                        # idle workers, empty queue
> dumpasync --coalesce              # group identical async stacks, with counts
> dumpasync --type ReservationsClient --fields   # state machine fields
> dumpasync --tasks                 # include bare TaskCompletionSource tasks
> dumpheap -type HttpConnection -stat
> gcroot <state machine address>
```

   **What I expect to see:**
   - `--coalesce` shows one branch of about 10 chains, from the booking endpoint through `ReservationsClient.HoldAsync` into the HTTP handler. Each is waiting for response headers on an existing connection (internal names change by version).
   - Nothing waits for a new connection or on the app's own task. That rules out a full pool and a task never completed.
   - `--fields` shows saved local variables such as the request. `dumpobj` on it gives the URI and the `traceparent` header, so you can find the same calls in Application Insights at about 100,000 ms.
3. **Prove it on the network before you change code.**
   - On the node, `ss -tni dst <gateway-ip>` shows connections with unconfirmed bytes and a rising resend count.
   - `tcpdump` on the gateway port shows the request resent with growing gaps and no confirmation (ACK), after more than 240 seconds of silence on that connection. Our side closes it at 100 s.
4. **Repeat it on purpose.** In staging, leave a shared connection idle for 5 minutes, then send: it hangs for 100 s. After 3 minutes it succeeds.
5. **Fix in layers:**
   - Set the pool's idle limit below the shortest idle timer on the path, or go back to the 1-minute default.
   - Ask the gateway's owners to turn on TCP reset on the rule, so future drops fail fast.
   - Add the standard resilience handler. Its time limit per attempt is 10 s by default and its total limit is 30 s.
   - By default it retries every HTTP method. A booking hold is a POST, so call `DisableForUnsafeHttpMethods()`, unless the gateway accepts idempotency keys.
6. **Guardrail.** Alert when call times pile up at one time limit value. A spike at exactly 100 s is never just a slow server.

**3. Key trade-offs**

- **A shorter idle limit** costs more mTLS handshakes. TCP keepalives (small "still here" messages) under 4 minutes are the other option.
- **TCP reset on the load balancer** needs a change by another team. But it turns a 100-second hang into a fast error that you can retry.
- **A 10-second attempt limit** can cut off a hold that is truly slow. Set it from the gateway's p99.9, not the default.
- **Heap dumps contain guest data:** encrypt them and delete them when the case closes.

#### Follow-up question and quick answer

> **Follow-up:** Why did `SocketsHttpHandler` not notice the dead connection and retry on a new one?
>
> **Quick answer:** It can switch only when a reused connection fails visibly, with a reset or end of stream, before any response arrives. A silent drop gives it nothing to react to. And once a POST's bytes have left, the client cannot know whether the gateway acted on it. So only a policy that understands idempotency may retry.

> 🔗 **Go deeper:** [Q410. WhenAny timeouts that never cancel the call](#sa-m09/h-q410-whenany-timeouts-that-never-cancel-the-call) · [Q466. Static HttpClient pinned to a drained primary](#sa-m10/h-q466-static-httpclient-pinned-to-a-drained-primary)

### Q978. Config refresh leaks change-token registrations

> **Scenario.** An online learning API on Container Apps grows 150 MB an hour since live settings reload was added, and full clean-ups free nothing. Explain taking and comparing two dotnet-gcdump snapshots, reading what keeps objects alive, and finding which change listeners pile up and what creates them.

> **The idea:** If full clean-ups free nothing, something still holds the objects. Compare two snapshots and follow the references.

#### Architectural answer

**1. Root cause / core challenge**

If full GCs (garbage collections) free nothing, the growing memory is **still referenced**: something that lives a long time points to it. The timing of the new feature points to change notifications. Every API of this kind gives back a registration (a sign-up for notices) that stays until you dispose it:

- **`IOptionsMonitor<T>.OnChange`.** The runtime source code wraps your listener in a `ChangeTrackerDisposable`. It adds it to the `_onChange` event of the monitor, a singleton (one object for the whole app). Only `Dispose()` removes it.
- **`ChangeToken.OnChange`** and **`IChangeToken.RegisterChangeCallback`** register a callback on a reload token. `ChangeToken.OnChange` registers again on each new token after every reload, so the sign-up lives for ever.
- **A new `ConfigurationBuilder` with `reloadOnChange: true`** creates a file watcher every time it is built.

What I expect to find: the feature added a `CourseCatalogueProvider` that is created per request (scoped). It signs up in its constructor so it can rebuild its rules on refresh, and never disposes the registration.

So the singleton monitor holds one delegate (a reference to a method) per request. It also holds everything that delegate captures: the provider, its rules object and anything given to it. There is a second symptom.

Each refresh calls every old listener, so the CPU used per refresh also grows with uptime.

**2. Production architectural fix**

1. **Put a diagnostic tool next to the replica (app copy).** Deploy a revision that adds dotnet-monitor as a sidecar container:
   - Share a volume for the diagnostic socket.
   - Set `DOTNET_DiagnosticPorts=/diag/dotnet-monitor.sock,nosuspend` on the app.
   - Send output to Blob Storage with a managed identity.

   `az containerapp debug` does give you a debug container on a running replica. But its tools are for networks and processes, not .NET.
2. **Take two snapshots an hour apart** on the same replica: `GET /gcdump?pid=1&egressProvider=blob`. A gcdump lists the .NET objects and what points to what.
   - Each one forces a full garbage collection that pauses the app.
   - Learn says the event buffer, held by the app, can grow to 256 MB. Check first that the replica has enough free memory.
3. **Compare them.**
   - `dotnet-gcdump report` prints heap (object memory) figures on any operating system. So a text comparison of the two reports is a quick first check.
   - To see what keeps objects alive, open both in Visual Studio or PerfView. Learn says neither viewer runs outside Windows. Sort by the difference in counts.

   **What I expect to see:**
   - The counts of `ChangeTrackerDisposable`, `Action<CatalogueOptions, String>` and `CourseCatalogueProvider` each rise by about the number of requests handled in the hour.
   - One list of subscribers (invocation list, an `Object[]`) grows with them.
   - An illustrative check: 40 requests a second for an hour is 144,000 requests. 150 MB divided by 144,000 is about 1 KB kept per request. That is believable for a provider and what it captures.
4. **Follow what keeps it alive.** Look at "paths to root" for one `CourseCatalogueProvider`. The path goes:
   - from the DI root's `ServiceProvider`,
   - to `OptionsMonitor<CatalogueOptions>`,
   - to the delegate list in `_onChange` and its `Object[]` invocation list,
   - to one `ChangeTrackerDisposable`,
   - to the listener delegate, whose target is the provider.

   The target type shows you what created the registration. Its constructor is the line to change.
5. **Confirm before you fix.** Send 10,000 requests to a test copy and take a gcdump. The count of `ChangeTrackerDisposable` should rise by exactly 10,000.
6. **Fix it.** Sign up once per process, in a singleton that rebuilds a read-only copy (snapshot). Request code only reads it. Where a sign-up per request is truly needed, implement `IDisposable` and dispose the registration. The container disposes scoped services when the request scope ends.

```csharp
public sealed class CatalogueRules : IDisposable   // AddSingleton
{
    private readonly IDisposable? _sub;
    private volatile CompiledRules _current;
    public CatalogueRules(IOptionsMonitor<CatalogueOptions> monitor)
    {
        _current = CompiledRules.Build(monitor.CurrentValue);
        _sub = monitor.OnChange(o => _current = CompiledRules.Build(o));
    }
    public CompiledRules Current => _current;
    public void Dispose() => _sub?.Dispose();
}
```

7. **Guardrails.**
   - A long-running (soak) test that takes gcdumps at the start and end, and fails if registration counts grow.
   - A code review rule: every `OnChange` or `RegisterChangeCallback` result must be stored and disposed.
   - An alert on how fast each replica's memory use (working set) rises.

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| dotnet-monitor sidecar | Repeatable snapshots, sent straight to storage | One more container per replica. The diagnostic port gives full access to the process, so lock down its API |
| gcdump rather than a full dump | A small file with only types and links | A full pausing GC, and no field values |
| Singleton snapshot | One registration, so a refresh always costs the same small amount, O(1) | Request code must cope if the rules change during a request |
| Nightly restarts | Hides the rise | The leak returns, and refresh CPU still climbs during each day |

#### Follow-up question and quick answer

> **Follow-up:** Suppose the comparison shows cancellation callback objects growing instead of `ChangeTrackerDisposable`. What changed?
>
> **Quick answer:** Then the registrations are on a change token, not on the options monitor. Configuration reload tokens call their callbacks through cancellation registrations. Follow the path from the callback object to its `ChangeToken.OnChange` registration and the delegate's target type. The fix is the same: one long-lived sign-up, disposed together with its owner. Exact internal type names differ by version.

> 🔗 **Go deeper:** [Q420. Singleton event roots a million finished handlers](#sa-m09/h-q420-singleton-event-roots-a-million-finished-handlers) · [Q449. Captive scoped tariff rules in a hosted service](#sa-m09/h-q449-captive-scoped-tariff-rules-in-a-hosted-service)

### Q979. Native RSS growth and glibc malloc arenas

> **Scenario.** A telecom's .NET 10 rating engine on 64-core Linux nodes has a steady 600 MB managed heap. Yet total memory grows to 5 GB in two days and gcdumps look clean. Explain how you prove the growth is native, which tools show it, and how you test if per-thread memory areas (arenas) cause it.

> **The idea:** .NET's heap is only part of a process's memory. If total memory grows and the heap doesn't, look at native memory.

#### Architectural answer

**1. Root cause / core challenge**

Resident memory (RSS, the memory really in use) is 5 GB and the .NET (GC) heap is 600 MB. So about 4.4 GB is outside what .NET manages. Normal gcdumps fit that, because they see only .NET objects. The possible sources are:

- native memory (`malloc`) from libraries such as OpenSSL, compression or a native rating library;
- thread stacks;
- runtime structures such as compiled (JIT) code and loader heaps;
- files mapped into memory.

On 64-core nodes, the main suspect is glibc's **malloc arenas** (separate memory pools; glibc is the standard C library on Linux). To stop threads waiting for one lock, glibc spreads threads over several arenas:

- **How many.** The `mallopt` manual page calls the arena limit "implementation-defined", "usually calculated as a multiple of the number of available CPUs".
- **Which CPU count.** The glibc manual says the count is what `get_nprocs()` reports as online. That is the node's 64 cores, not the pod's CPU limit.
- **Why freed memory stays.** An arena mainly returns memory to the operating system from the top of its heap. `glibc.malloc.trim_threshold` (default 128 KB) is "the minimum size ... of the top-most, releasable chunk". Free space in small pieces across hundreds of arenas stays in memory.

A rating engine with many threads calling TLS and native code for two days grows step by step and never shrinks. That is fragmentation (memory broken into small unused pieces), not necessarily a leak. The test must tell the two apart.

**2. Production architectural fix**

1. **Prove the growth is native.**
   - Run `dotnet-counters monitor -p <pid> --counters System.Runtime`. Compare `dotnet.process.memory.working_set` with `dotnet.gc.last_collection.memory.committed_size`. The gap should grow while committed size stays flat.
   - Check with the Linux kernel too. In `/proc/<pid>/status`, growth in `RssAnon` rather than `RssFile` rules out mapped files.
   - The image may have no shell. Read these from a temporary (ephemeral) container that targets the app container.
2. **Rule out the runtime's own memory.**
   - Run `dotnet-dump` with `eeheap` to add up the GC and loader heaps.
   - Watch the `Threads:` line. Learn says .NET threads have an 8 MB stack by default on Linux, but memory is used only as each part is touched.
   - If the thread count is flat while RSS rises, stacks are not the cause.
3. **Look at the pattern.**

```shell
grep -E 'VmRSS|RssAnon|RssFile|Threads' /proc/<pid>/status
cat /proc/<pid>/smaps_rollup               # Rss, Anonymous totals
pmap -x <pid> | sort -k3 -n | tail -40     # largest RSS mappings
pmap -x <pid> | grep -c anon                # anonymous mappings over time
```

   **What I expect for arenas:** many memory regions of similar size with no file behind them, about one group per arena. On 64-bit glibc, extra arena heaps are usually reserved in 64 MB units (an internal detail, so check your glibc). Their number rises with the number of threads that ask for memory.

   **What I expect for a leak in one library:** one region, or the main heap, growing steadily.

4. **Test arenas with an A/B canary (two groups side by side).**
   - Run half of the pods with a limit on arenas, and the other half unchanged, with the same traffic for 48 hours.
   - The manual says `glibc.malloc.arena_max` "supersedes the `MALLOC_ARENA_MAX` environment variable and is identical in features".

```yaml
env:                      # canary pods only. Shape only.
- name: GLIBC_TUNABLES
  value: glibc.malloc.arena_max=4
```

   - **If the limited group's RSS stops rising** while the other group's keeps climbing, arenas are proven.
   - **If both climb**, it is a real native leak. Trace memory requests in staging with a native heap profiler, not with 5 GB dumps in production.
   - Watch p99 latency and CPU on the limited group too. Fewer arenas means more waiting for the memory lock.
5. **Lasting fix.**
   - Roll out the arena limit that the test chose, as a manifest setting with a comment and a test that catches it going back.
   - Set the memory request equal to the limit.
   - Alert on working set minus GC committed.
   - Create fewer new threads and objects. Reuse TLS connections and native handles instead of creating one per request.
   - Think about a different memory allocator only if the limit costs too much speed.

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| Arena limit (2–8, illustrative) | One environment variable, easy to undo | Waiting for locks on busy code paths, so measure p99 |
| A different allocator | Often less fragmentation | A new native dependency and a new way to fail, so it needs a soak (long-running) test |
| Restarting pods regularly | Keeps RSS bounded today | Hides a leak if the A/B test says it is a leak |
| Bigger memory limit | Buys time | The rate of growth is unchanged |

#### Follow-up question and quick answer

> **Follow-up:** Could the 4.4 GB not be the GC's own reservation on a 64-core node?
>
> **Quick answer:** Learn says the regions-based GC reserves a range of virtual memory at the start, 256 GB by default with no memory limit. But "this is only reserving memory, not committing". Reserved memory shows in VSZ (virtual size), not RSS. What the GC really holds is `dotnet.gc.last_collection.memory.committed_size`, which is flat here. So always compare RSS with committed size, never with VSZ.

> 🔗 **Go deeper:** [Q428. OOMKilled with a small managed heap](#sa-m09/h-q428-oomkilled-with-a-small-managed-heap) · [OOMKilled: what the kernel sees](#k8s-pod-lifecycle/h-oomkilled-what-the-kernel-sees) · [cgroups v2: what a process can use](#k8s-containers/h-cgroups-v2-what-a-process-can-use)

### Q980. Evidence before an OOMKill in chiseled pods

> **Scenario.** A video service's converting API on AKS runs chiseled .NET 10 images with no shell, and pods are killed for out of memory. The kill leaves no dump, and you cannot enter the container. How do you capture proof first, with a dotnet-monitor sidecar and memory triggers, diagnostic ports or a temporary debug container?

> **The idea:** When a container is killed for memory, nothing is left behind. Collect evidence before it reaches the limit.

#### Architectural answer

**1. Root cause / core challenge**

An OOMKill is the kernel ending a container because it uses more memory than its limit (the limit is enforced by a cgroup). The process cannot catch that kill, so .NET's crash dump settings never run.

Chiseled (very small) images have no shell or package manager, and run as the non-root `app` user, UID 1654. So the evidence must come from **outside** the app container, and **before** the limit is reached.

Two facts shape the design:

- **Capturing evidence uses memory.** Learn warns that a full or heap dump can make the operating system load "substantial virtual memory" and get the container killed. If the dump is written to an `emptyDir` held in memory, Kubernetes says those files "count against the memory limit of the container that wrote them". So start early, and write to a volume on disk.
- **The OOMKill is itself a clue.** In a container, the GC's hard limit is 75% of the memory limit by default. Growth in .NET memory only would usually end with an `OutOfMemoryException`, not a kernel kill. A kill suggests native memory, as in Q979, or child processes. For example, a video converter that starts a native encoder counts that memory in the same cgroup, and no .NET tool sees it.

**2. Production architectural fix**

1. **Confirm the kill and the rate of growth.**
   - `kubectl get pod <p> -o jsonpath='{.status.containerStatuses[*].lastState.terminated.reason}'` returns `OOMKilled`.
   - Chart the container's memory use next to the runtime's `dotnet.process.memory.working_set` and `dotnet.gc.last_collection.memory.committed_size`. The gaps tell you whether to collect .NET evidence or native evidence.
2. **Add dotnet-monitor as a native sidecar (helper container).** That is an init container with `restartPolicy: Always`, stable since Kubernetes 1.33. It starts before the app and lives as long as the pod.
   - The app connects to it through `DOTNET_DiagnosticPorts`. The runtime waits for the monitor by default (`suspend`). So add `nosuspend`, and the app still starts if the monitor fails.
   - `Storage__DefaultSharedPath` puts the socket and dumps on the shared volume. Without it, dumps go to the app's `/tmp`, which the monitor cannot read.
3. **Set triggers in stages, using the `working-set` EventCounter (in MB).**
   - **At about 70% of the limit:** `CollectGCDump` plus `CollectLiveMetrics`.
   - **At about 85%:** a `CollectDump` of type `WithHeap`, with `ActionCount: 1` per hour.
   - Send both to Blob Storage with a workload identity.

```yaml
# Shape only: values illustrative, 2 GiB limit
initContainers:
- name: monitor
  image: mcr.microsoft.com/dotnet/monitor   # pin a tag
  restartPolicy: Always
  env:
  - {name: DotnetMonitor_DiagnosticPort__ConnectionMode, value: Listen}
  - {name: DotnetMonitor_Storage__DefaultSharedPath, value: /diag}
  - {name: DotnetMonitor_CollectionRules__Warn__Trigger__Type, value: EventCounter}
  - {name: DotnetMonitor_CollectionRules__Warn__Trigger__Settings__ProviderName, value: System.Runtime}
  - {name: DotnetMonitor_CollectionRules__Warn__Trigger__Settings__CounterName, value: working-set}
  - {name: DotnetMonitor_CollectionRules__Warn__Trigger__Settings__GreaterThan, value: "1430"}
  - {name: DotnetMonitor_CollectionRules__Warn__Actions__0__Type, value: CollectGCDump}
  - {name: DotnetMonitor_CollectionRules__Warn__Actions__0__Settings__Egress, value: blob}
  volumeMounts: [{name: diag, mountPath: /diag}]
containers:
- name: api
  env: [{name: DOTNET_DiagnosticPorts, value: "/diag/dotnet-monitor.sock,nosuspend"}]
  volumeMounts: [{name: diag, mountPath: /diag}]
volumes: [{name: diag, emptyDir: {sizeLimit: 6Gi}}]   # disk, not Memory
```

4. **Use an ephemeral container to look live, while memory rises.**
   - Run `kubectl debug -it <pod> --image=<internal diag image> --target=api --custom=uid1654.yaml`. The internal image holds the dotnet tools and process tools, and is scanned in your registry.
   - It must run as UID 1654: the tools connect only as the same user or root.
   - With no shared `/tmp`, point `--diagnostic-port` at the target's socket. Then run `dotnet-counters`, `ps`/`pmap` to find encoder child processes, and `dotnet-gcdump`.
   - Ephemeral containers cannot be removed or given resource limits. Learn says the `pods/ephemeralcontainers` subresource is not in the default `admin` or `edit` roles, so grant it on purpose.
5. **Fix what the evidence shows.**
   - .NET memory growth: follow the `gcroot` path.
   - Native growth: the Q979 method.
   - Encoder child processes: a limit on how many run at once per pod, with scaling out driven by the queue.

```mermaid
flowchart LR
  subgraph pod["Transcoding pod"]
    api["api container<br/>chiseled .NET 10"]
    mon["dotnet-monitor<br/>native sidecar"]
    vol["emptyDir on disk<br/>/diag socket and dumps"]
    dbg["ephemeral debug container<br/>on demand, UID 1654"]
  end
  api -->|"diagnostic port"| vol
  mon -->|"listens on socket"| vol
  dbg -.->|"counters, gcdump"| api
  mon -->|"egress"| blob["Storage Account"]
```

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| Native sidecar with triggers | Evidence captured automatically before the kill | About 32–256 MiB per pod in the sample's requests and limits, plus a powerful diagnostic port |
| Ephemeral container | Nothing extra in the image or pod spec until needed | Only after the fact, stays for the life of the pod, and needs a carefully granted RBAC permission |
| Heap dump at 85% | Field values and what keeps objects alive | Can itself push the pod over the limit, and contains customer data |
| Raising the limit | Fast relief | Only delays the crash; the same growth reaches it later |

#### Follow-up question and quick answer

> **Follow-up:** Why not skip all this and set `DOTNET_DbgEnableMiniDump`, so the runtime writes a dump when it dies?
>
> **Quick answer:** That runs when the runtime itself sees a fatal crash. A kernel OOMKill gives the process no chance to run any code. It helps only if the growth ends as a .NET `OutOfMemoryException` under the GC's hard limit, and an OOMKill suggests it did not.

> 🔗 **Go deeper:** [Chiseled and distroless images](#k8s-containers/h-chiseled-and-distroless-images) · [Q89. Native sidecars for meshed Jobs and init containers](#sa-m02/h-q89-native-sidecars-for-meshed-jobs-and-init-containers) · [Q428. OOMKilled with a small managed heap](#sa-m09/h-q428-oomkilled-with-a-small-managed-heap)

### Q981. Governing production dumps after a root debug container

> **Scenario.** During an incident at a card company, an engineer attached a temporary root debug container to a payments pod. They copied a full memory dump to a laptop. No rule stopped it. How do you control live debugging: who may capture what, with which tools, approvals and records?

> **The idea:** A memory dump can contain any data the process held. Capturing it needs approval, limited access and a record.

#### Architectural answer

**1. Root cause / core challenge**

The engineer did what the platform allowed. Treat it without blame. Three controls were missing, and each one would have stopped it.

- **Permanent access.** Adding an ephemeral (temporary) container is an update on the `pods/ephemeralcontainers` subresource. Kubernetes leaves it out of the default `admin` and `edit` roles on purpose. Someone had granted it permanently, together with `pods/exec` (which `kubectl cp` uses).
- **An entry check that never looked.** Pod Security Admission (rules checked when something is created) checks ephemeral containers like normal ones. So the namespace had no `enforce` label, or was `privileged`. `kubectl debug` uses the `legacy` profile by default, and `--profile=sysadmin` runs as root with full rights. The Kubernetes docs warn that webhooks or policies that ignore the `ephemeralContainers` field may need updating.
- **No data boundary.** A `Full` dump holds all the process memory: card numbers, keys and tokens ([Q425](#sa-m09/h-q425-card-data-and-api-keys-in-crash-dumps)). The copy on the laptop is card data outside the protected card data environment.

**How to prove it:**

- `kubectl get ns payments --show-labels` shows the Pod Security labels. `kubectl auth can-i update pods/ephemeralcontainers -n payments` shows who has the right.
- Query the audit table. `AKSAuditAdmin` holds the `kube-audit-admin` category, which leaves out get and list events. It records **that** the exec happened, and who did it. It does **not** record the data that left.

```kusto
// shape only - check the columns in your workspace
AKSAuditAdmin
| where TimeGenerated > ago(30d)
| extend ns = tostring(ObjectRef.namespace), sub = tostring(ObjectRef.subresource)
| where ns == "payments" and sub in ("ephemeralcontainers", "exec", "attach", "portforward")
| project TimeGenerated, user = tostring(User.username), Verb, sub,
          pod = tostring(ObjectRef.name), code = tostring(ResponseStatus.code)
```

**2. Production architectural fix**

1. **Contain it.** Treat the laptop copy as a possible leak of card data. Get it back and destroy it following your evidence rules, and replace the keys and tokens the process held.
2. **Put the diagnostic files in tiers by how sensitive they are**, each with a named approver.

   | Tier | Files | Approval |
   |---|---|---|
   | 0 | Counters and metrics | On-call, no ticket |
   | 1 | dotnet-trace and dotnet-gcdump (types and links, not field values) | On-call, with an incident ID |
   | 2 | `Triage` dumps (Learn says personal data is removed) | Incident commander |
   | 3 | `Heap` and `Full` dumps | Two people: the incident commander and a security approver |

3. **One approved path, no shells.** Run a dotnet-monitor sidecar in payments pods.
   - Use Entra ID sign-in, which its docs recommend. Never run it with `--no-auth`.
   - Use `--no-http-egress`, so files are never streamed back to the caller.
   - Send files to a separate Storage Account through the sidecar's managed identity. The account has a private endpoint, customer-managed keys, no public access and a short deletion policy.
   - Analyse on a locked-down VM inside the card data environment; nobody downloads a dump.
4. **Just-in-time access (only when needed).** Grant `pods/ephemeralcontainers`, `pods/exec` and the sidecar's API only through PIM for Groups, for a limited time per incident. Use a separate approval for tiers 2 and 3.
5. **Entry checks that really work.**
   - Label payments namespaces `enforce: restricted`, with `audit` and `warn` set to the same level.
   - Add an admission rule, for example a ValidatingAdmissionPolicy or an Azure Policy constraint. It blocks ephemeral containers that are privileged or run as root, and any image not from your own registry. Test it against the `pods/ephemeralcontainers` subresource itself.
6. **Audit the whole chain.** Send the `kube-audit-admin` logs, the storage account's resource logs and PIM activations to a workspace that operators cannot change. Alert on any exec or ephemeral container in a payments namespace with no active PIM grant.

```mermaid
flowchart LR
    A["On-call engineer"] --> B["PIM for Groups<br/>time-boxed diag role"]
    B --> C["dotnet-monitor sidecar<br/>Entra auth, no HTTP egress"]
    C --> D["Storage Account<br/>private endpoint, CMK, auto-delete"]
    D --> E["Analysis VM in the CDE<br/>no download"]
    B --> F["Log Analytics<br/>audit, storage and PIM logs"]
    G["Admission: restricted PSA<br/>no privileged ephemeral"] -.-> C
```

**3. Key trade-offs**

- **The first capture is slower.** Turning on PIM adds minutes. Approve tiers 0 and 1 in advance, and set up capture rules early, so crash evidence is still collected automatically.
- **A sidecar in every payments pod** costs memory and patching. In return, nobody needs a shell.
- **Restricted admission** blocks some valid network debugging. Offer an approved `netadmin` image and path for packet capture, with its own approval.
- **Emergency (break-glass) access** stays, but every use alerts the security team.

#### Follow-up question and quick answer

> **Follow-up:** The vendor's support team insists on a full dump to diagnose a native crash. What do you do?
>
> **Quick answer:** Make the crash happen outside production with fake card data, and send that dump. If only production causes it, the vendor studies it on your analysis VM in a watched session. The dump never leaves your tenant, and its deletion is logged.

> 🔗 **Go deeper:** [Pod Security Admission: the building regulations](#k8s-security/h-pod-security-admission-the-building-regulations) · [Just-in-time access and PIM](#sec-zero-trust/h-just-in-time-access-and-pim) · [Q425. Card data and API keys in crash dumps](#sa-m09/h-q425-card-data-and-api-keys-in-crash-dumps)

## Live debugging: CPU traces, packet captures and socket exhaustion (Q982–Q990)

These cases look at CPU time, waiting threads and network traffic. They show how to find what a live service is really doing.

### Q982. Gen2 every few seconds at a low allocation rate

> **Scenario.** A shop's product search API on AKS uses 45% of CPU on memory clean-up at only 300 RPS. dotnet-counters shows gen2 clean-ups every few seconds, though memory use rate is low. Explain a dotnet-trace session with GC events, what the clean-up reasons tell you, and how you find the caller.

> **The idea:** If clean-ups happen more often than allocation explains, something is asking for them. The trace gives the reason and the caller.

#### Architectural answer

**1. Root cause / core challenge**

The GC's own budget (how much new memory it allows before it cleans) does not explain this. A low allocation rate fills gen0 (the youngest objects) slowly. Gen2 (the oldest objects) budgets are even larger.

So the GC would not choose a gen2 collection every few seconds. Something else is **asking** for them, and each one is expensive. A search API usually keeps a large, long-lived index in memory.

A full blocking collection checks the whole live heap, and Server GC splits that work over one GC thread per core. So the CPU cost grows with the **live heap**, not with traffic.

On .NET 9 and later, `dotnet-counters` reads the `System.Runtime` meter. That meter has no "% time in GC" counter, so check how the 45% was measured. The useful signs are:

- `dotnet.gc.collections`, with the `gen2` count rising;
- a flat line for `dotnet.gc.heap.total_allocated`;
- a steep line for `dotnet.gc.pause.time`.

The `GCStart` event's `Reason` field says who asked. Learn lists the values:

| Value | Reason | What it usually means |
|---|---|---|
| `0x0` | Small object heap allocation | The GC's own budget (not this case) |
| `0x1` | Induced | Code called `GC.Collect` or an API that calls it |
| `0x2` | Low memory | The container limit or hard limit is close |
| `0x4` | Large object heap allocation | Many large buffers (85 KB or more) are created and thrown away ([Q430](#sa-m09/h-q430-loh-churn-from-buffered-photo-uploads)) |
| `0x7` | Induced but not forced as blocking | An optimised `GC.Collect` call |

**2. Production architectural fix**

1. **Capture cheaply first.** The `gc-collect` profile records GC collections with very little overhead. Two minutes shows every GC with its generation, reason and type (blocking or background).
2. **Capture who called.** The `GCTriggered` event (GC keyword `0x1`, Verbose level) fires when a GC is started. EventPipe adds the .NET call stack to it. So for an induced GC, the stack shows the code that asked.

```shell
# Run from the dotnet-monitor sidecar or an approved debug container (see Q981)
dotnet-trace collect -p 1 --profile gc-collect \
  --duration 00:00:02:00 -o gc.nettrace
# Verbose GC keyword: adds GCTriggered (with stacks) and allocation ticks
dotnet-trace collect -p 1 --clrevents gc --clreventlevel verbose \
  --duration 00:00:01:00 -o gc-who.nettrace
```

3. **Read it.** Open the traces in PerfView or Visual Studio.
   - In the GCStats view, expect rows with generation 2, reason Induced and a blocking type, every few seconds.
   - In the call stacks for `GC/Triggered`, expect one busy path. A common cause (illustrative): a "memory" health check that calls `GC.GetTotalMemory(true)`. Learn says that call waits while the system collects garbage. Liveness, readiness and edge probes each call it, on every pod.
   - Prove it by matching the GC times to the probe interval. Turn off that one check on a test (canary) pod. Gen2 collections should fall to only a few an hour, and GC CPU should fall with them.
4. **Fix the caller.**
   - Read heap figures from `GC.GetGCMemoryInfo()` or the `dotnet.gc.last_collection.heap.size` metric instead.
   - Delete any "helpful" `GC.Collect`.
   - If the reason was **Low memory** instead, raise the memory limit or `GCHeapHardLimitPercent`, or make the index smaller.
   - If it was **Large object heap allocation**, reuse the large buffers from a pool.
5. **Guardrails.**
   - Ban `GC.Collect` and `GC.GetTotalMemory(bool)` with the banned API analyser (`Microsoft.CodeAnalysis.BannedApiAnalyzers`), with written exceptions.
   - Alert on gen2 collections per 1,000 requests, not on raw counts.
   - Keep health checks cheap and with no side effects.

**3. Key trade-offs**

- **Verbose GC tracing** adds allocation events (about one per 100 KB allocated). Keep it to about a minute, on one pod.
- **Removing the check** loses a memory signal. Replace it with the metric, which costs nothing.
- **Workstation GC or DATAS** uses fewer GC threads but the checking work stays the same. Fix the trigger before you tune the GC mode ([Q427](#sa-m09/h-q427-datas-versus-server-gc-for-burst-latency)).
- **A smaller live heap**, for example an index kept outside the process, makes every gen2 cheaper. It costs a network call.

#### Follow-up question and quick answer

> **Follow-up:** The reason is "Small object heap allocation", but gen2 still runs every few seconds. Now what?
>
> **Quick answer:** Look at the memory load that the GC reports for each collection. Near a container limit or hard limit, the GC moves up to gen2 to stay under it, even at a modest allocation rate. Compare the committed size with the limit. Then give the pod more room or reduce the live heap.

> 🔗 **Go deeper:** [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter) · [Q426. Disabling DATAS sizes the GC to the node](#sa-m09/h-q426-disabling-datas-sizes-the-gc-to-the-node) · [Continuous profiling: where the code spends its time](#sre-pillars/h-continuous-profiling-where-the-code-spends-its-time)

### Q983. Validation refactor doubles CPU with no errors

> **Scenario.** After a "harmless" validation code change, a home loan company's quote API doubles CPU at the same traffic and triples p99. Clients see no errors. Explain which dotnet-counters point to the cause first, how you collect a CPU trace with dotnet-trace, and what you expect the flame graph to show.

> **The idea:** A jump in CPU with no errors often means repeated hidden work. A CPU trace shows which methods take the time.

#### Architectural answer

**1. Root cause / core challenge**

When CPU per request doubles with no errors, the new code is usually doing hidden, repeated work on every request. Changes to validation code have two common causes:

- **A regex (text pattern) built for every request.** For example, `new Regex(pattern, RegexOptions.Compiled)` inside a validator that DI creates on every request. Learn warns that each new object compiles the pattern again. With `Compiled`, every object also creates new intermediate code (IL) that the JIT compiler must turn into machine code. The cache for the static methods holds only the last 15 patterns by default.
- **Exceptions used for normal flow.** For example, `int.Parse` inside `try`/`catch`, or a rule that throws and is then caught. Clients see a 200, but every throw pays to record the call stack and unwind it.

p99 is three times higher because each pod's CPU is now nearly full, so requests wait in a queue. If the pods have CPU limits, Linux throttling (CFS, the CPU scheduler) adds pauses (check `nr_throttled` in the container's `cpu.stat`).

**Counters that point the way.** All of these are in the `System.Runtime` meter on .NET 9 and later:

| Counter | Healthy | Regex per request | Exceptions |
|---|---|---|---|
| `dotnet.jit.compiled_methods` | Flat after warm-up | Rises with traffic | Flat |
| `dotnet.jit.compilation.time` | Flat | Rises | Flat |
| `dotnet.exceptions` (by `error.type`) | Near zero | Near zero | Rate close to RPS |
| `dotnet.gc.heap.total_allocated` | Normal slope | Steeper | Steeper |

If the number of compiled methods is still rising hours after start-up, that is almost proof that code is being generated while the app runs.

**2. Production architectural fix**

1. **Confirm with counters** on one pod, comparing the new release with the previous one.
2. **Collect a CPU trace.** On .NET 10, the old `cpu-sampling` profile of `dotnet-trace collect` is gone. Learn says it sampled all threads whether or not they used CPU. You now have two choices:
   - **`collect-linux`** gives true on-CPU samples, with native frames such as the JIT. It needs .NET 10, root and a Linux kernel of 6.4 or later. Check the node image's kernel with `uname -r`, and run it from an approved node debug pod.
   - **`collect`** with `dotnet-sampled-thread-time` works anywhere. It samples elapsed (wall-clock) time on every thread, so filter the view to request threads.

```shell
dotnet-counters monitor -p 1 --counters "System.Runtime[dotnet.jit.compiled_methods,dotnet.jit.compilation.time,dotnet.exceptions,dotnet.gc.heap.total_allocated,dotnet.process.cpu.time]"
# True on-CPU samples (.NET 10, kernel 6.4+, root)
sudo dotnet-trace collect-linux -p $PID --profile dotnet-common,cpu-sampling \
  --duration 00:00:00:30 -o quote-cpu.nettrace
# Portable fallback: wall-clock samples of every thread
dotnet-trace collect -p 1 --profile dotnet-sampled-thread-time,dotnet-common \
  --duration 00:00:00:30 --format Speedscope -o quote.nettrace
dotnet-trace report quote.nettrace topN -n 15 --inclusive
```

3. **Read the flame graph** (a picture where wider bars mean more time). Open it in speedscope, PerfView or Visual Studio.
   - **Regex per request:** a wide flat area under the validator. It goes through the `Regex` constructor into parsing and IL creation, then JIT frames (native JIT frames appear only in `collect-linux` traces).
   - **Exceptions:** a flat area in the throw, unwind and stack trace frames below `catch` places.
   - In both cases the real work (pricing, data access) now takes a smaller share of the graph.
   - Prove it by replaying the same traffic against a build that keeps the regex in a static field. CPU per request and the JIT counter should go back to the old level.
4. **Lasting fix.** Use `[GeneratedRegex]` on a static partial method, with a match time limit ([Q408](#sa-m09/h-q408-redos-on-benefit-reference-number-validation)). Use `TryParse` instead of exceptions. Register validators as singletons where they keep no state.
5. **Guardrails.**
   - Turn `SYSLIB1045` ("use `GeneratedRegexAttribute`") into an error.
   - Run a BenchmarkDotNet check on the validators, with a limit for CPU and memory allocation.
   - In canary analysis (checking a small first release), block on CPU seconds per request, the exception rate and the JIT count, not only on errors and latency.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| `collect-linux` | True CPU, native frames | Root on the node, kernel 6.4+, a controlled process |
| `dotnet-sampled-thread-time` | Runs anywhere, no root | Elapsed-time view; you must filter out idle threads |
| Source-generated regex | No compiling while running | Patterns must be known at build time |
| A CPU-per-request gate | Catches silent slowdowns | Needs a stable normal level and enough canary traffic |

#### Follow-up question and quick answer

> **Follow-up:** Why not just add pods? CPU is cheap and clients see no errors.
>
> **Quick answer:** Twice the pods means twice the cost because of a bug, and it does not fix the p99. Each request still uses twice the CPU, and throttling still happens during bursts. The fix is one line, and the counters prove it in minutes.

> 🔗 **Go deeper:** [Continuous profiling: where the code spends its time](#sre-pillars/h-continuous-profiling-where-the-code-spends-its-time) · [Q408. ReDoS on benefit reference number validation](#sa-m09/h-q408-redos-on-benefit-reference-number-validation) · [C. Errors, exceptions and deploys](#sre-cheatsheet/h-c-errors-exceptions-and-deploys)

### Q984. Threads blocked on console logging after a log agent swap

> **Scenario.** A rail company's journey planner API on AKS has latency spikes to 8 seconds, while CPU stays at 20% and thread count keeps rising. This began the week the log agent was replaced. Explain how you use dotnet-trace thread time and contention data to find where threads wait, and what you expect.

> **The idea:** Low CPU with slow replies usually means threads are waiting. Writing logs can be what they're waiting on.

#### Architectural answer

**1. Root cause / core challenge**

Low CPU, high latency and a growing number of threads mean threads are **blocked** (waiting), not busy. The thread pool sees work that never finishes, and keeps adding threads ([Q401](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool)). The timing points at logging, because `ILogger.Log` is synchronous (the caller waits). The chain usually goes like this:

1. The container runtime reads the app's stdout through a pipe (a small buffer between processes). It writes it to log files on the node, which the agent then reads.
2. If the runtime empties that pipe slowly, the pipe fills. Linux pipes hold 16 pages by default, and a full pipe makes `write(2)` wait.
3. The `Console` provider writes on one background thread. Before it is a queue with `MaxQueueLength` 2,500 and `QueueFullMode` `Wait` by default. When the writer stops, the queue fills, and every request thread that logs now waits.

Why would a new agent slow this down? Two likely ways (check which on your nodes):

- It competes for the node's OS disk, for example by buffering to disk.
- Its way of parsing led teams to write more logs or more detailed logs.

A third-party console log output that writes synchronously shows the same thing as waiting on its lock.

**2. Production architectural fix**

1. **Measure the pattern.** Use `dotnet-counters`. You see `dotnet.thread_pool.thread.count` and `dotnet.thread_pool.queue.length` rise, `dotnet.monitor.lock_contentions` (waits for a lock) rise, and `dotnet.process.cpu.time` stay flat.
2. **Capture where threads wait.** `dotnet-sampled-thread-time` samples every .NET thread about every millisecond, whether it is running or waiting. That is an elapsed-time view, which is exactly what you want here. Add the Contention keyword (`0x4000`): `ContentionStart_V2` carries `LockOwnerThreadID`, so each waiting thread points at the thread that holds the lock.

```shell
dotnet-counters monitor -p 1 --counters "System.Runtime[dotnet.thread_pool.thread.count,dotnet.thread_pool.queue.length,dotnet.monitor.lock_contentions,dotnet.process.cpu.time]"
dotnet-trace collect -p 1 --profile dotnet-sampled-thread-time \
  --providers Microsoft-Windows-DotNETRuntime:0x4000:4 \
  --duration 00:00:01:00 -o planner-wait.nettrace
# Optional, on the node as root: kernel context switches with native frames
sudo dotnet-trace collect-linux -p $PID --profile thread-time --duration 00:00:00:30
```

3. **What you expect.** In PerfView's thread time view, or speedscope's sandwich view:
   - Hundreds of request threads whose stacks end in a lock wait under the console logger's "add to queue" code. Check the exact frame names in your trace.
   - **One** logger thread sitting in the native write to stdout.
   - With an output that uses a lock, the contention events show that those threads' `LockOwnerThreadID` is the thread blocked in `write`.
4. **Prove the cause, not just the symptom.**
   - **Is the writer waiting or working?** A writer stuck in `write` with almost no CPU means the output drains slowly. Check the node's disk queue and throttling, and the agent's own resource use. A writer busy formatting text means there are too many logs.
   - **The experiment:** cordon one node. Move a test pod to a node pool with the old agent or with the agent paused, and replay the traffic. Latency and thread count should recover there and only there.
5. **Reduce the harm.**
   - Lower the log level through a configuration reload.
   - Set `QueueFullMode` to `DropWrite`. Then losing log lines never stops requests. Alert on the gap.
6. **Lasting fix.**
   - Give the agent resource limits and its own buffer volume away from the OS disk, or move it to faster node disks.
   - Send large amounts of application telemetry through the OpenTelemetry exporter, which sends it in batches, rather than through stdout.
   - Keep stdout for a small number of operational events.
7. **Guardrails.**
   - Treat agent changes as platform releases, rolled out pool by pool while watching a latency SLO.
   - Test under load with a flood of logs.
   - Alert when the thread pool grows while CPU stays flat.

**3. Key trade-offs**

- **`DropWrite`** protects latency but loses logs exactly when you want them. Use it together with traces and metrics that do not go through stdout.
- **OpenTelemetry export** adds an SDK and a collector path, but requests no longer depend on disk speed.
- **Elapsed-time sampling** is cheap and needs no root. `collect-linux` shows kernel waits but needs root on the node.
- **Rolling back the agent** is fastest. But also remove the app's dependency on it, or the next slow disk repeats the outage.

#### Follow-up question and quick answer

> **Follow-up:** Why not raise `MaxQueueLength` to 100,000 and move on?
>
> **Quick answer:** It only delays the stop and turns it into memory growth, because a slow output fills any queue in the end. Keep the queue limited, decide clearly to drop or sample when it is full, and fix the slow reader.

> 🔗 **Go deeper:** [Q401. Sync-over-async starves the checkout thread pool](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool) · [Structured logging: logs that machines can query](#services-observability/h-structured-logging-logs-that-machines-can-query) · [Q407. Task.Run and 2,000 threads for a sync MES port](#sa-m09/h-q407-task-run-and-2-000-threads-for-a-sync-mes-port)

### Q985. TLS handshake timeouts from private node pools after renewal

> **Scenario.** A clinic scheduling software's calls to an insurer's API fail with TLS handshake timeouts, only from new private-by-default AKS node pools. This began when the insurer renewed its certificate. Explain capturing traffic with tcpdump, what you expect in the handshake, and proving the client fetched something the outbound firewall blocked.

> **The idea:** Checking a certificate may make the client download another one. A firewall that blocks that fetch can stall the handshake.

#### Architectural answer

**1. Root cause / core challenge**

The new certificate most likely comes from a new intermediate CA (the middle certificate in the chain of trust). The insurer's server now sends only its own certificate (the leaf). To build the chain, .NET on Linux follows the leaf's Authority Information Access (AIA) "CA Issuers" link and downloads the missing intermediate.

The link is usually plain HTTP on port 80. `X509ChainPolicy.DisableCertificateDownloads` is `false` by default, so this happens silently, **inside** the handshake.

- **Old node pools** have a route out to the CA's server, so the download succeeds without anyone noticing.
- **New pools** are in subnets that are private by default (default outbound access was retired on 2026-03-31). Their only route out is Azure Firewall, which allows `Https:443` to the insurer and nothing else. The connection request (SYN) to the CA's port 80 is dropped, building the chain waits, and the handshake times out.

Learn's .NET 11 note about turning off AIA downloads on the server side gives exactly this reason: a slow or silent AIA server makes handshakes bad. Revocation checks (is the certificate cancelled?) would hit the same wall, but only if your code turned them on. `SslClientAuthenticationOptions.CertificateRevocationCheckMode` is `NoCheck` by default.

**2. Production architectural fix**

1. **See what the server sends.** TLS 1.3 encrypts the Certificate message, so a packet capture (pcap) will not show the chain. From an approved debug pod, run `openssl s_client -connect api.insurer.example:443 -servername api.insurer.example -showcerts`.
   - Expect only depth 0 in the chain and a verify error. Code 21 ("unable to verify the first certificate") is typical.
   - Read the leaf's AIA section with `openssl x509 -noout -text`. It shows the CA Issuers and OCSP links.
2. **Capture from the pod's network space.** Use an ephemeral container with `--profile=netadmin` and your own approved image (see Q981).

```shell
kubectl debug -n scheduling pod/quote-7f9c -it --profile=netadmin \
  --image=myacr.azurecr.io/debug/netshoot:approved -- sh
tcpdump -i any -nn -s 0 -w /tmp/insurer.pcap \
  'port 53 or tcp port 80 or (tcp port 443 and host '"$INSURER_IP"')'
```

3. **What you expect, in order:**
   - The TCP connection to the insurer on 443, then ClientHello and ServerHello.
   - Then silence on that connection.
   - Meanwhile, a DNS query and answer for the AIA server, then connection requests to its port 80. They are resent with growing gaps and never get an answer (SYN-ACK).
   - Finally the client gives up on the TLS connection.
   - A capture from an old pool shows the port 80 exchange finishing in milliseconds.

```mermaid
sequenceDiagram
    participant P as Scheduling pod
    participant FW as Azure Firewall
    participant INS as Insurer API
    participant CA as CA AIA host
    P->>INS: ClientHello via firewall rule on 443
    INS-->>P: ServerHello and leaf certificate only
    Note over P: chain build cannot find the intermediate
    P->>FW: DNS lookup, then SYN to CA host on port 80
    FW--xP: no rule matches, SYN dropped
    Note over P: SYN retransmits while the handshake waits
    P-->>INS: client times out and abandons TLS
```

4. **Prove it from two more sides.**
   - **Firewall logs:** query `AZFWNetworkRule` and `AZFWApplicationRule` for blocked traffic from the new node subnet to the AIA server's name or IP on port 80. Their times should match the failures.
   - **A controlled experiment** on a test pod: set `DisableCertificateDownloads = true` in the client's `CertificateChainPolicy`. The call should then fail **fast** with a chain error instead of timing out. That shows the client was waiting for a download.
5. **Reduce the harm.** Allow `Http:80` from the AKS subnets to the CA's published AIA, OCSP and CRL server names only. Handshakes recover at once.
6. **Lasting fix.**
   - Ask the insurer to send the full chain. A missing intermediate breaks other clients too.
   - Keep a shared, reviewed list of allowed public certificate authority addresses for all outgoing paths.
   - Saving (pinning) the intermediate in `ExtraStore` is a last choice.
7. **Guardrails.**
   - Run a test .NET handshake to every partner from **each** node pool.
   - Alert on firewall blocks to port 80 from AKS subnets.
   - Require notice and the full chain at renewal in partner contracts.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Allow the CA's server names on port 80 | Immediate, works for all partners | An unencrypted outgoing path; limit it to named servers |
| Partner sends the full chain | Correct, no client change | You wait for them |
| Pinned intermediate | No outside download | Breaks silently at the next CA change |

#### Follow-up question and quick answer

> **Follow-up:** Security asks why port 80 should leave the cluster at all. Is that not a risk?
>
> **Quick answer:** AIA certificates and OCSP responses are signed, so HTTP is normal for them. The risk is an open path, not the data. Allow only the named CA server names, with logging, and never `*:80`.

> 🔗 **Go deeper:** [Q82. Private subnets break a new cluster's egress](#sa-m02/h-q82-private-subnets-break-a-new-cluster-s-egress) · [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop) · [TLS: what the certificate actually does](#k8s-ingress-gateway/h-tls-what-the-certificate-actually-does)

### Q986. HTTP/2 stream resets the partner denies

> **Scenario.** About 0.3% of a payment gateway's HTTP/2 calls to a card network fail with stream resets, which the partner says never happened. Explain how you capture and decrypt TLS traffic safely, which HTTP/2 frames you look for. Then explain how you confirm which side ended streams and why the client did not retry.

> **The idea:** A stream reset can come from either side or something between. Capture frames to see who sent it.

#### Architectural answer

**1. Root cause / core challenge**

"Stream reset" is a symptom, not the guilty party. HTTP/2 sends many requests (streams) over one connection. One stream ends with `RST_STREAM` (frame type 0x3).

A whole connection ends with `GOAWAY` (type 0x7). Either side can send them, and so can anything in between that ends TLS (decrypts it). Three stories fit "the partner never saw it":

- **Our client cancelled.** A cancelled .NET request makes `SocketsHttpHandler` send `RST_STREAM` `CANCEL` (0x8). A 10-second time limit per attempt on a slow payment approval looks like a "reset" in our logs, but the partner may have processed it.
- **The partner's edge refused or was closing.** `REFUSED_STREAM` (0x7) or a load balancer's `GOAWAY` never reaches their application logs.
- **Our outgoing network device ends TLS** and resets the stream itself.

Why was there no retry? RFC 9113 says only two cases are **provably not processed**: `REFUSED_STREAM`, and streams above the Last-Stream-ID of a `GOAWAY`. All other cases are unclear. The team rightly turned off POST retries, for example with `DisableForUnsafeHttpMethods()`, which also loses the safe cases.

**Prove it before you capture anything.** `HttpProtocolException.ErrorCode`, inside `HttpRequestException`, carries the HTTP/2 code. A `TaskCanceledException` means your own time limit fired. Many failures at exactly 10 seconds with no protocol code point at your time limit.

**2. Production architectural fix**

1. **Log the evidence you already have.** This snippet is the only change. Log the code on every failure.

```csharp
// Shape only - check the current docs
catch (HttpRequestException ex) when (ex.InnerException is HttpProtocolException p)
{
    log.LogWarning("h2 reset {Code} after {Ms} ms on {Host}",
        p.ErrorCode, sw.ElapsedMilliseconds, request.RequestUri!.Host);
    if (p.ErrorCode == 0x7) { /* REFUSED_STREAM: provably unprocessed, resend */ }
    else { /* ambiguous: query status by idempotency key before any resend */ }
}
```

2. **Capture headers before you decrypt anything.** Run tcpdump on one gateway pod, filtered to the partner's address, at the pod and not beyond the firewall. You can see the direction and timing of TCP FIN and RST without keys.
3. **Decrypt only if the codes do not settle it.** RFC 9850 (July 2026) says key logging "MUST NOT be used in a production system". So first repeat the problem against the partner's test endpoint. If you must do it in production, use one test pod, a change ticket and a time limit. On .NET 9 and later, Release builds use `SSLKEYLOGFILE` only with the `System.Net.EnableSslKeyLogging` AppContext switch, and only on Linux for `SslStream`. Keep the keys on a volume held in memory. Move both files to a restricted evidence store with a deletion date. Treat the decrypted capture as containing card data ([Q990](#sa-m20/h-q990-key-log-and-pcap-left-in-shared-storage)).

```shell
# Shape only - check the current docs
tcpdump -i eth0 -w /captures/h2.pcap 'tcp port 443 and host 203.0.113.10'
tshark -r h2.pcap -o tls.keylog_file:keys.log \
  -Y 'http2.type == 3 || http2.type == 7' \
  -T fields -e frame.time -e ip.src -e http2.streamid \
  -e http2.rst_stream.error -e http2.goaway.last_stream_id
```

4. **Read the frames:**

| You see | Who ended it | Meaning |
|---|---|---|
| `RST_STREAM` CANCEL from the pod at about 10 s | You | Your time limit. The partner may have approved the payment. |
| `RST_STREAM` REFUSED_STREAM from the partner | Partner edge | Safe to send again. Check `http2.settings.max_concurrent_streams`. |
| `GOAWAY` with Last-Stream-ID below your failed streams | Partner edge closing down | Safe to send those streams again. |
| `RST_STREAM` INTERNAL_ERROR or `ENHANCE_YOUR_CALM` | Partner | Unclear. Raise it with them, with the evidence. |
| Frames from an address that is not the partner's | Your outgoing device | Fix the inspection policy ([Q145](#sa-m03/h-q145-tls-inspection-and-idps-with-pinned-partner-sdks)). |

5. **Make retries safe by design.** Send again only in the two provably unprocessed cases. For the rest, use an idempotency key and ask the partner for the status. Set the time limit per attempt from the partner's p99.9.

```mermaid
sequenceDiagram
    participant G as Gateway pod
    participant E as Partner edge
    participant A as Partner API
    G->>E: HEADERS stream 401, POST authorise
    E->>A: forward
    alt client timeout
        G->>E: RST_STREAM 401 CANCEL at 10 s
        A-->>E: 200 approved, discarded
    else edge drains
        E->>G: GOAWAY last stream 399
        Note over G: 401 provably unprocessed, resend
    end
```

**3. Key trade-offs**

- **Key logging** gives certainty, but it creates a secret that can decrypt every session it covers. Keep it rare, approved and short-lived.
- **Resending only on proven unprocessed codes** leaves some failures to be matched later, but never charges a card twice.
- **A longer time limit per attempt** reduces cancels that you cause yourself, but holds connections longer. Use it with a total time budget.

#### Follow-up question and quick answer

> **Follow-up:** The capture shows your client sent CANCEL, but the partner's log shows an approval. What now?
>
> **Quick answer:** The customer may be charged while you have no record. For every cancelled approval, run the card network's status check or reversal, using the idempotency reference. Then raise the time limit or make it change with conditions, so you stop cancelling work the partner is still doing.

> 🔗 **Go deeper:** [HTTP/1.1, HTTP/2 and HTTP/3](#sd-networking/h-http-1-1-http-2-and-http-3) · [TLS 1.3: the secure handshake](#sd-networking/h-tls-1-3-the-secure-handshake) · [Q410. WhenAny timeouts that never cancel the call](#sa-m09/h-q410-whenany-timeouts-that-never-cancel-the-call)

### Q987. SNAT exhaustion despite IHttpClientFactory

> **Scenario.** A lender's App Service plan warns of SNAT port run-out, with 1% connection failures to a credit check API. The code already uses `IHttpClientFactory` with shared connections. Explain your steps, from the platform's SNAT detector and connection measures to a packet capture, and why connections are never reused.

> **The idea:** Reusing connections saves outgoing ports only if reuse really happens. Measure new connections and find what closes them.

#### Architectural answer

**1. Root cause / core challenge**

SNAT ports are the ports Azure uses for outgoing connections. `IHttpClientFactory` makes reuse of connections **possible**. It does not guarantee it. Learn's App Service rules still apply:

- each instance starts with **128** reserved SNAT ports;
- they are used up by repeated connections to the **same address and port**;
- a closed connection's port comes back only after **four minutes**.

For example (illustrative), at 20 new connections a second per instance to one bureau IP, an instance needs 20 × 240 = 4,800 ports waiting to be freed. If every call opens a connection, 128 runs out quickly.

So the question is why the connection pool does not keep connections. The usual suspects are:

- **The server closes every connection.** The bureau, or its gateway, answers `Connection: close`. Or your code sets `request.Headers.ConnectionClose = true`.
- **A new handler per request.** Examples are one named client per tenant or brand, or a very short `SetHandlerLifetime`. Another is a client certificate loaded into a new `SocketsHttpHandler` for each call. Each handler is a new, empty pool.
- **Different addresses.** The URL is built for each request (a regional host, or an IP from custom DNS code). The pool is keyed by scheme, host and port, so no connection is ever reused. But every call still goes to the same bureau IP:443 for SNAT.
- **Responses not disposed.** With `ResponseHeadersRead`, a body that is never read or disposed keeps its connection busy, so the pool opens another one.

**2. Production architectural fix**

1. **Confirm that it is SNAT.** In **Diagnose and solve problems → Availability and Performance → SNAT Port Exhaustion**, look at the ports used per instance. Learn says to keep this below 128. Check the **TCP connections** detector too, which measures a different limit per worker. There is no SNAT platform metric to alert or autoscale on.
2. **Reduce the harm.** Add more instances (scale out): each instance brings its own ports. Learn suggests staying under 100 outgoing connections per instance for each remote endpoint.
3. **Measure reuse from the app.** Add the `System.Net.Http` meter to your OpenTelemetry pipeline. If `http.client.connection.duration` is about as long as `http.client.request.duration`, each connection carries only one request. If `http.client.open_connections` shows almost nothing `idle`, the pool keeps nothing ready. Split by `server.address` to see whether one server has become many.
4. **Capture network traffic.** On Windows, use **Collect Network Trace** in Diagnose and solve problems, and download it from `LogFiles\networktrace` in Kudu. On Linux, Kudu's **Network Capture** (preview) or `tcpdump` over SSH both work. The TLS content stays encrypted, and that is fine, because the TCP pattern is enough:
   - About as many connection requests (SYN) to the bureau IP as requests means no reuse.
   - **The bureau sends FIN** (close) right after each response: the server is closing. Confirm by logging `response.Headers.ConnectionClose`.
   - **Your instance sends FIN:** your code or handler is closing.
   - **Connections that go silent but never close:** responses not disposed.
5. **Fix the cause:**
   - Register a fixed set of named clients, built from configuration at start-up.
   - Use one handler per certificate, not per request.
   - Make the base address always the same form.
   - Put every response in `using`.
   - If the bureau insists on `Connection: close`, ask for keep-alive. Meanwhile, move outgoing traffic to NAT Gateway ([Q135](#sa-m03/h-q135-snat-exhaustion-on-app-service-payment-calls)). There, a port freed by FIN can be reused after 65 seconds, and each IP gives 64,512 ports.
6. **Guardrail.** Alert when new connections per request to one server rise above an agreed ratio (illustrative 0.05). Add a code review rule against `ConnectionClose = true`.

```csharp
// Shape only - check names in the IHttpClientFactory docs
foreach (var brand in config.GetSection("Bureau:Brands").Get<BrandOptions[]>()!)
    services.AddHttpClient($"bureau-{brand.Id}", c => c.BaseAddress = brand.BaseUri)
        .UseSocketsHttpHandler((h, _) =>
        {
            h.SslOptions.ClientCertificates = [LoadCert(brand.CertName)]; // once
            h.PooledConnectionLifetime = TimeSpan.FromMinutes(5);
            h.PooledConnectionIdleTimeout = TimeSpan.FromSeconds(90);
        })
        .SetHandlerLifetime(Timeout.InfiniteTimeSpan);

using var resp = await client.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, ct);
await using var body = await resp.Content.ReadAsStreamAsync(ct);  // always disposed
```

**3. Key trade-offs**

- **Scaling out** adds ports in minutes but costs money and hides the bug.
- **NAT Gateway** adds an hourly charge, a subnet and a change to the bureau's allowed-IP list. It is right for extra room and a fixed IP, not instead of reuse.
- **Long-lived pooled connections** must still be renewed for DNS changes and stay under any idle timer on the path.
- **A packet capture** on a shared plan instance is low risk while the content is encrypted. Keep it short and per instance.

#### Follow-up question and quick answer

> **Follow-up:** The capture shows the bureau closes after every response and will not change it. Now what?
>
> **Quick answer:** You cannot reuse what the server closes, so stop using up shared SNAT ports. Send outgoing traffic through NAT Gateway. There, 64,512 ports per IP and a 65-second wait after FIN absorb the constant opening and closing. Limit concurrency per instance. Track it as a supplier issue, with the connection rate evidence attached.

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [Q465. HttpClient per call exhausts sockets on AKS](#sa-m10/h-q465-httpclient-per-call-exhausts-sockets-on-aks) · [Q467. Pooled handler leaks quote session cookies](#sa-m10/h-q467-pooled-handler-leaks-quote-session-cookies)

### Q988. Too many open files from Blob connections

> **Scenario.** A shipping company's document service on AKS fails after about 20 hours with "too many open files". Its connections to Blob Storage rise steadily though request rate is flat. Explain how you use ss, the process's open file list, dotnet-counters network figures and a dump to find what holds sockets open.

> **The idea:** Every open connection uses a file handle. If they grow while traffic is flat, something isn't returning them.

#### Architectural answer

**1. Root cause / core challenge**

On Linux every network connection (socket) is a file descriptor (an open-file handle). "Too many open files" (EMFILE) means the process reached its limit, `RLIMIT_NOFILE`. Connections rising at a **flat** request rate means they are not going back to the pool. The load did not grow.

The Azure SDK does not leak by default. Learn says all its clients share a single `HttpClient`. So a `BlobClient` per request opens no new pools, unless someone passes a new transport each time.

The classic cause is a **download stream that is never disposed**. Suppose code calls `DownloadStreamingAsync()` or `OpenReadAsync()`, reads the first few KB to detect the file type, and stops. That HTTP/1.1 connection is in the middle of a response, so it can never be reused.

The socket closes only when the garbage collector (GC) cleans up its handle. When the heap is stable, gen2 collections are rare. So undisposed sockets pile up for hours.

If something still points to the stream, for example a cache, they never close at all.

**2. Production architectural fix**

1. **Reduce the harm.** Restart pods at different times before the 20-hour failure point. Limit the pool so that calls fail fast instead of everything running out: set `MaxConnectionsPerServer` on a shared `HttpClient` passed through `BlobClientOptions.Transport`.
2. **Prove which handles are open.** Use a temporary (ephemeral) debug container that targets the app container: `kubectl debug -it <pod> --image=<tools image> --target=app`. That works even when the image has no shell. Expect to find:
   - Thousands of `socket:[inode]` links in `/proc/<pid>/fd`.
   - In `ss`, most of them to the storage endpoint on 443.
   - `CLOSE_WAIT` means the server has closed but your process never did. That is the sign of an undisposed stream. `ESTABLISHED` connections idle for a long time mean the same thing before the server times out.
3. **Watch the runtime.** `http.client.open_connections` with `http.connection.state=active` rises, while `http.client.active_requests` stays flat. Active connections with no active requests are response bodies that nobody finished.
4. **Still referenced, or just not disposed?** Run one test. `dotnet-gcdump collect` forces a full gen2 GC. If the socket count drops sharply soon after, nothing pointed to the streams and only cleanup code (finalisers) closed them. If it does not drop, something still points to them. Do this on one pod only: the GC pause can be long on a big heap.
5. **Find the owner in a memory dump.** Treat the dump as sensitive: it holds document bytes and tokens.

```shell
# Shape only - check the current docs; run in the debug container
grep 'Max open files' /proc/1/limits
ls -l /proc/1/fd | grep -c 'socket:'
ss -tan state close-wait '( dport = :443 )' | wc -l
ss -tan state established '( dport = :443 )' | wc -l
dotnet-counters monitor -p 1 --counters System.Net.Http,System.Net.Sockets
dotnet-gcdump collect -p 1 -o /tmp/forced.gcdump    # induces a gen2 GC
ls -l /proc/1/fd | grep -c 'socket:'                # did it fall?
dotnet-dump collect -p 1 --type Heap -o /tmp/docsvc.dmp
dotnet-dump analyze /tmp/docsvc.dmp
> dumpheap -stat -type System.Net.Http.HttpConnection
> dumpheap -stat -type Azure.Storage
> dumpheap -mt <MT of the response stream type>
> gcroot <address>
> finalizequeue
```

   - **What you expect:** thousands of HTTP connections, but only one pool. That rules out a client per request. You also find a matching number of download streams. `gcroot` (what keeps an object alive) either finds nothing, which means a missing `await using`, or leads to the holder. An example is a preview cache that keeps `BlobDownloadStreamingResult` objects.
6. **Fix it.** Put `await using` on every download result. To detect the file type, request only a byte range (`HttpRange`) and read it to the end. Use `DownloadContentAsync` for small blobs. Keep clients as singletons.
7. **Guardrails.** Turn analyser CA2000 (dispose objects before losing scope) into an error. Add a 24-hour soak (long-running) test at production rate that checks the handle count stays flat. Alert when open connections minus active requests per server rises for an hour.

**3. Key trade-offs**

- **Raising `nofile`** buys hours, not a fix. Each leaked socket still uses kernel memory and a storage connection.
- **Forcing garbage collections** to "clean up" hides a correctness bug and costs pauses.
- **Limiting `MaxConnectionsPerServer`** turns a slow leak into fast, visible waiting (`http.client.request.time_in_queue`). Choose the size before you release.
- **A heap dump** is the final proof, but it can be gigabytes of customer documents. Limit access and delete it after a set time.

#### Follow-up question and quick answer

> **Follow-up:** The socket count did not drop after the forced GC, and `gcroot` shows the streams held by an async state machine. What does that mean?
>
> **Quick answer:** The requests that own those streams are still running. They wait for something that never finishes while they hold the stream. Run `dumpasync` to see what they wait for. The usual cause is a missing cancellation token or time limit on a downstream call. So add both, and dispose the stream in a `finally`.

> 🔗 **Go deeper:** [Code: HttpClient connection pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns) · [Q465. HttpClient per call exhausts sockets on AKS](#sa-m10/h-q465-httpclient-per-call-exhausts-sockets-on-aks) · [Q423. Linked cancellation sources never disposed](#sa-m09/h-q423-linked-cancellation-sources-never-disposed)

### Q989. Shared NAT Gateway SNAT drops across teams

> **Scenario.** A game platform's AKS cluster shares one NAT Gateway, and SNAT drops break every team's partner calls, though no app shows unusual traffic. Explain how you use NAT Gateway measures, VNet flow logs and node tools to find the biggest sender. What do you do in the first hour and first week?

> **The idea:** A shared gateway has one pool of ports, so one heavy sender hurts everyone. Find the biggest sender first.

#### Architectural answer

**1. Root cause / core challenge**

One NAT gateway is one shared pool of SNAT ports and connections. So one noisy user can hurt all the others (a noisy neighbour problem). Its limits, from Learn:

- **64,512 ports per public IP**, up to 16 IPs.
- **50,000 connections at once per IP to the same destination.**
- **2 million active connections** in total.
- A port freed by FIN is held for **65 seconds** before it can be reused to the same destination.

"No application shows unusual traffic" is the clue. App telemetry counts **requests**. SNAT ports are used up by **new connections to one destination**.

So some things look normal by request rate while using up ports. These are a service that opens a new connection per call, a retry storm, or a job with no telemetry (a sidecar, a scanner, a data backfill).

Settings hide well too: a TCP idle timeout raised above the 4-minute default, or a removed public IP.

Another limit: NAT Gateway metrics have **no split by source**. With Azure CNI Overlay, pod traffic leaves with the **node's** IP address. So you narrow it down in three steps: gateway, then node, then pod.

**2. Production architectural fix**

**First hour: confirm, find, contain.**

1. **Confirm.** Use Sum aggregation, which Learn recommends over Count:
   - `SNATConnectionCount` split by `ConnectionState`: Failed above 0 means ports ran out or the connection limit was hit.
   - `TotalConnectionCount` compared with 2 million.
   - `PacketDropCount`. On StandardV2 this can also mean the limit on the rate of new connections.
   - `az network nat gateway show` for `idleTimeoutInMinutes` and the attached IPs.
2. **Find the node.** Traffic analytics runs every 60 minutes by default (10 is optional), and the data can take up to another hour to arrive. In the first hour, if VNet flow logs are already on, read the raw one-minute files. Otherwise use what traffic analytics has.

```kusto
// shape only - check columns in your workspace
NTANetAnalytics
| where SubType == "FlowLog" and FlowDirection == "O"
| where FlowType == "ExternalPublic" and FlowStartTime > ago(2h)
| summarize NewFlows = sum(AllowedOutFlows), Ended = sum(CompletedFlows)
    by SrcSubnet, SrcVm, DestPort
| top 10 by NewFlows
```

3. **Find the pod.** Run `kubectl debug node/<node> -it --image=mcr.microsoft.com/azurelinux/busybox:1.36`, then `chroot /host`. The node's connection tracking table still holds pod IP addresses before they are translated. Count entries per pod IP to the busy destination with the node's conntrack tool (shape only — check what your node image includes). If Advanced Container Networking Services is turned on, its data per pod can name the pod directly (check the current docs). Match the IP to a pod with `kubectl get pods -A -o wide`.
4. **Limit the one heavy user, not everyone.** Scale it down, roll back its last release, or pause the job. Adding public IPs adds ports, but each outgoing call picks an IP at random. A partner that allows only today's IPs will then reject some calls. Add IPs only from an IP range (prefix) the partners already allow.

**First week: make it part of the design.**

1. **Separate the damage area.** Give teams with critical partners their own node pools in their own subnets. Each gets its own **StandardV2** NAT gateway (zone-redundant) and a public IP prefix that partners allow once ([Q149](#sa-m03/h-q149-hub-firewall-egress-or-per-spoke-nat-gateway)).
2. **Fix the constant reconnecting** in the guilty service: pooled clients, and retries with growing random waits ([Q465](#sa-m10/h-q465-httpclient-per-call-exhausts-sockets-on-aks)). Set idle timeouts back to 4 minutes, and use keepalives instead.
3. **Alerts.** Alert on Failed SNAT connections above 0 over 5 minutes, and on Total SNAT Connection Count at 1.6 million (80% of 2 million), as Learn suggests.
4. **Show each team its usage.** Publish a weekly table per team of new outgoing flows per destination, from traffic analytics at the 10-minute interval.

```mermaid
flowchart LR
    M["NAT Gateway metrics<br/>Failed SNAT, drops"] --> F["VNet flow logs<br/>top node by new flows"]
    F --> N["Node debug pod<br/>conntrack by pod IP"]
    N --> P["Owning team<br/>release or job"]
    P --> C["Contain: scale down,<br/>roll back, pause"]
    C --> W["Week 1: subnets per team,<br/>NAT per subnet, alerts"]
```

**3. Key trade-offs**

- **A NAT gateway per team** separates failures, but adds gateways, prefixes and allowed-IP entries to manage.
- **More public IPs** are the fastest extra room, but break partners who allow only fixed IPs, unless you planned a prefix.
- **Flow logs with traffic analytics** cost per GB processed, so limit them to the AKS subnets.
- **Slowing one team** to save the rest needs decision rights agreed before the incident.

#### Follow-up question and quick answer

> **Follow-up:** Flow logs show the top node, but its pods all look quiet. What else could it be?
>
> **Quick answer:** Something that uses the node's own network: a DaemonSet with `hostNetwork`, a node agent, or a log shipper that reconnects for each batch. Its traffic carries the node IP directly and never appears in pod metrics. On the node, list the node's sockets with the owning process using `ss` to find it.

> 🔗 **Go deeper:** [NAT Gateway](#azs-networking/h-nat-gateway) · [Q141. SNAT ports shrink as the scale set grows](#sa-m03/h-q141-snat-ports-shrink-as-the-scale-set-grows) · [The first 15 minutes](#sre-cheatsheet/h-the-first-15-minutes)

### Q990. Key log and pcap left in shared storage

> **Scenario.** During a hard incident, an insurer's engineer set SSLKEYLOGFILE on a production service to decrypt captures. They saved the key log and capture file (pcap) to shared storage. Both are still there three months later. What is exposed, and how do you allow packet-level debugging safely?

> **The idea:** A TLS key log can unlock recorded traffic. Treat it as highly secret, keep it briefly and avoid it in production.

#### Architectural answer

**1. Root cause / core challenge**

A key log holds the **session secrets** for every TLS connection the process made while key logging was on. It covers much more than the sessions in the capture. RFC 9850 (July 2026) says it plainly: anyone who can read the file can break the secrecy and the integrity (no-change guarantee) of those connections.

The method "MUST NOT be used in a production system".

With the packet capture (pcap) next to it, a reader can recover the plain text:

- **Policyholders' personal data**, and possibly special-category health data in claims.
- **Bearer tokens, cookies and API keys** in headers.
- **Client secrets** in token requests.

A key log does not contain the server's long-term private key, so the certificate itself is not broken. But every **password or token sent inside** those sessions is exposed.

Three things make it wider:

- **Is it still on?** On .NET 9 and later, Release builds need both the `System.Net.EnableSslKeyLogging` switch **and** the variable. If both are still deployed, the key log keeps growing.
- **Copies.** Wireshark can put the secrets inside a pcapng file. So a capture shared in a ticket may carry its own keys.
- **Three months of possible readers:** every person with a role, everyone holding an account key or SAS link, and anonymous readers if public access was on. Without `StorageBlobLogs`, you cannot prove that nobody read the files.

This is a failure of the system, not of one person. The platform offered no approved way to decrypt, no expiry and no guardrail.

**2. Production architectural fix**

**Contain (first hours):**

1. Remove the variable and the switch, redeploy, and confirm that no key log remains on any pod or volume.
2. Lock the files away without destroying them. Copy them to a restricted evidence store under legal hold, then delete the originals. With versioning and soft delete on, deleting creates an older version. So remove old versions and soft-deleted copies on purpose.
3. Replace account keys if shared-key access was on, which cancels SAS links signed with them, and turn off shared-key access.
4. Query `StorageBlobLogs` if it exists. If it does not, assume that everyone with access may have read the files.

**Assess with the DPO (data protection officer) and security:**

5. On a controlled computer, have the incident responders list the **types** of data and secrets in the capture. Replace every secret and token found, and cancel refresh tokens and sessions.
6. **Notify.** Under UK GDPR, the data controller tells the ICO (UK data regulator) within 72 hours of becoming aware, unless the breach is unlikely to cause a risk. It records it either way. The compliance team decides whether to tell any industry regulator.
7. Search tickets, chat and other storage for copies.

**Make safe debugging the easy way:**

8. **Decryption is the last choice.**
   - Start with error codes, .NET networking metrics and connection spans.
   - Use header-only captures. App Service and Kudu captures stay encrypted.
   - Where you need to see headers, end TLS at a part you own (APIM or an outgoing gateway) and log fields with sensitive values removed.
9. **When decryption is justified,** use an emergency (break-glass) procedure:
   - A role activated through PIM and a ticket.
   - One pod and a time limit.
   - Keys written to a volume held in memory.
   - A separate evidence account with a private endpoint, Entra-only access, logging on and a rule that deletes files after a set number of days (illustrative 14).
   - Keep only the key log entries for the sessions you need before putting them in the capture.
10. **Block it everywhere else.** Reject pods that set the variable in production namespaces. Fail CI on the AppContext switch. Run a weekly search of blob storage for `*.pcap*` and key log file names outside the evidence account.

```yaml
# Shape only - check the current docs; also cover initContainers and ephemeralContainers
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata:
  name: deny-tls-key-logging
spec:
  failurePolicy: Fail
  matchConstraints:
    resourceRules:
    - apiGroups: [""]
      apiVersions: ["v1"]
      operations: ["CREATE", "UPDATE"]
      resources: ["pods"]
  validations:
  - expression: >-
      !object.spec.containers.exists(c, has(c.env) &&
        c.env.exists(e, e.name == 'SSLKEYLOGFILE'))
    message: "TLS key logging needs the break-glass capture procedure"
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Block key logging by default | Stops the silent exposure | Finding the cause is slower in rare protocol cases |
| Emergency decryption path | Engineers stop inventing their own way | PIM, approvals and an evidence store to run |
| TLS ended at a gateway you own | See traffic without key logs | One more step that holds plain text and must be secured |
| Assume files were read when logs are missing | An honest view of the damage | More secrets to replace, and possibly notification |

#### Follow-up question and quick answer

> **Follow-up:** Why not just delete both files today and close the ticket?
>
> **Quick answer:** Deleting does not undo three months of possible reading, and versioning or soft delete may keep copies anyway. You need the files once, under control, to know what to replace and whether to notify. Keep them safe, assess, replace secrets and record, then delete every version.

> 🔗 **Go deeper:** [Forensics basics: don't wipe the crime scene](#sec-devsecops/h-forensics-basics-don-t-wipe-the-crime-scene) · [Template 5: leaked-secret runbook](#sec-managed-identity/h-template-5-leaked-secret-runbook) · [Just-in-time access and PIM](#sec-zero-trust/h-just-in-time-access-and-pim)

## Blocking chains, race reproduction, incident command and blameless post-mortems (Q991–Q1000)

These cases cover database blocking, timing bugs and incidents. They end with how to learn from failure without blaming people.

### Q991. Idle in transaction hotfix stalls PostgreSQL at dinner peak

> **Scenario.** At dinner peak, a food delivery platform's PostgreSQL flexible server stalls. 1,800 sessions wait on locks, and the first one is idle in a transaction for 40 minutes from an engineer's manual fix. Explain how you find the head blocker live, choose cancel or terminate, and stop it happening again.

> **The idea:** A transaction left open keeps its locks while doing nothing. Find the first blocker, and set time limits.

#### Architectural answer

**1. Root cause / core challenge**

The quick manual fix (hotfix) ran `BEGIN`, updated some order or restaurant rows, and never committed (saved). The session is now `idle in transaction`: it runs nothing, but it keeps every row lock it took.

Each order write that touches those rows waits for the hotfix's transaction to end. Every waiting session also holds a pooled connection. So 1,800 sessions pile up although the server is almost idle.

If one of the hotfix's statements failed, the state is `idle in transaction (aborted)`, and the locks are still held.

Two further effects matter:

- **The chain is longer than it looks.** A waiting session that wants a conflicting lock blocks the sessions queued behind it. `pg_blocking_pids` calls this a "soft block". So many sessions point at another waiting session, not at the hotfix.
- **The 40-minute transaction holds back the xmin horizon** (the oldest point that cleanup must keep). Vacuum (cleanup) cannot remove dead rows newer than it. So waste space (bloat) grows on the busiest tables.

**How to prove it:**

- `pg_stat_activity` shows the waiting sessions with `wait_event_type = 'Lock'`.
- Following `pg_blocking_pids()` ends at one PID (process ID) that is not blocked itself.
- That PID's `state` is `idle in transaction`, its `xact_start` is 40 minutes old, and `pg_locks` shows that it holds the locks the others are waiting for.

**2. Production architectural fix**

1. **Find the head (the first blocker), once.** Run this as a single query. The docs warn that each `pg_blocking_pids` call briefly takes exclusive access to the lock manager's shared state. With 1,800 waiting sessions, checking every second makes things worse.

```sql
-- direct waiters per blocker; the head has no blockers of its own
WITH w AS (
  SELECT pid, unnest(pg_blocking_pids(pid)) AS blocker
  FROM pg_stat_activity WHERE wait_event_type = 'Lock')
SELECT a.pid, a.usename, a.application_name, a.client_addr, a.state,
       now() - a.xact_start   AS xact_age,
       now() - a.state_change AS idle_for,
       count(*)               AS direct_waiters,
       left(a.query, 80)      AS last_statement
FROM w JOIN pg_stat_activity a ON a.pid = w.blocker
WHERE cardinality(pg_blocking_pids(a.pid)) = 0
GROUP BY a.pid, a.usename, a.application_name, a.client_addr,
         a.state, a.xact_start, a.state_change, a.query
ORDER BY direct_waiters DESC;
```

2. **Save the evidence before you act.** Save the head's row and its `pg_locks` rows to the incident log. For an idle session, `query` holds its last statement, which tells you what the hotfix touched.
3. **Terminate; do not cancel.** `pg_cancel_backend` cancels the session's *current query*. An idle-in-transaction session has none. So cancelling leaves the transaction and its locks exactly where they were. `pg_terminate_backend(pid, 5000)` ends the session. The second argument makes the call wait up to 5 seconds for the process to exit. PostgreSQL rolls back by marking the transaction as aborted, not by undoing the work, so it is fast and safe. The cost is that the hotfix's unsaved changes are lost. Call the engineer to say what it was meant to do. Run it again later as a reviewed, single-transaction script.
4. **Check that you are allowed to.** On flexible server, the admin login is `NOSUPERUSER`. So you need membership of the session's role or `pg_signal_backend`. Practise it. The waiting sessions then finish all at once.
5. **Stop it happening again:**
   - Set time limits per role for human users: `ALTER ROLE ops_humans SET idle_in_transaction_session_timeout = '2min'`, plus `lock_timeout` and `statement_timeout`. All three can change without restart on flexible server, and their default is `0`, which means off. On PostgreSQL 17 and later, `transaction_timeout` limits a whole transaction.
   - Set a looser server-wide `idle_in_transaction_session_timeout` as a safety net for application roles.
   - Give humans write access only when needed (just-in-time), with read-only as the default. Run data fixes through a pipeline that sets `SET LOCAL lock_timeout` and commits.
   - Alert on the enhanced metric **Oldest Transaction** (`longest_transaction_time_sec`) and on **Sessions By WaitEventType**. Both need `metrics.collector_database_activity = ON`.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Terminate the head | Unblocks in seconds | The hotfix's work is lost and must be done again |
| Short time limits for humans | No more 40-minute holders | Slow manual work gets killed; teach people to use scripts |
| Server-wide idle limit | A safety net for leaky app code | Apps whose pools cannot handle killed connections see errors |
| Read-only by default, writes on request | Fewer accidental `BEGIN`s | Slower emergency access in a real emergency |

#### Follow-up question and quick answer

> **Follow-up:** Why not restart the server or fail over to the standby (HA)? That clears everything at once.
>
> **Quick answer:** A restart also kills 1,800 innocent sessions and every checkout in progress, and the restart and failover time adds minutes to the outage. Ending one process removes the cause in seconds. Keep a restart for when you cannot signal the process at all.

> 🔗 **Go deeper:** [PostgreSQL: who blocks whom](#db-concurrency/h-9-postgresql-who-blocks-whom-and-a-skip-locked-worker) · [The xmin horizon: who's holding it back](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back) · [Q626. Nullable column migration stuck in the lock queue](#sa-m13/h-q626-nullable-column-migration-stuck-in-the-lock-queue)

### Q992. ASYNC NETWORK IO head blocker on Managed Instance

> **Scenario.** A utility's billing database on Azure SQL Managed Instance blocks price updates for minutes every afternoon. The head blocker is a SELECT waiting on ASYNC_NETWORK_IO, not a lock. Explain live checks with DMVs (system views), what this wait says about the client, and how you fix the app.

> **The idea:** A query can hold locks because the app reads its results too slowly. The wait type points to the client.

#### Architectural answer

**1. Root cause / core challenge**

`ASYNC_NETWORK_IO` means SQL Server has filled its send buffers and is waiting for the client to take the rows. Microsoft's troubleshooting article lists the usual causes:

- a result that is too large;
- an application that does slow work on each row while it keeps the reader open;
- a client machine short of CPU, memory or disk;
- the network.

The same article warns that while it waits, SQL Server **cannot release the locks** that the query has taken.

Which locks depends on the isolation level (how strictly transactions are kept apart):

- **With locking READ COMMITTED** (RCSI off), the SELECT holds intent-shared locks on the table. It also holds a shared lock where its scan has stopped. RCSI off is the usual state for a database moved from SQL Server.
- **Inside a `TransactionScope`:** the default isolation level is **Serializable**. So every row and key range it has read stays locked until the scope ends.

The afternoon price (tariff) update needs exclusive locks, or grows into a table lock. So it waits behind a reader that is stuck for reasons outside the database. The likely cause is a scheduled billing statement job.

It reads tariffs one by one with `SqlDataReader`, and creates a document or calls an API for each row.

**2. Production architectural fix**

1. **Check live.** Run one query that finds the first blocker, what it holds and who it is:

```sql
-- head blocker, its client and isolation (shape only - check columns)
SELECT r.session_id, r.wait_type, r.wait_time, r.blocking_session_id,
       s.host_name, s.program_name, s.login_name,
       s.transaction_isolation_level, s.open_transaction_count,
       c.client_net_address, t.text
FROM sys.dm_exec_requests AS r
JOIN sys.dm_exec_sessions AS s ON s.session_id = r.session_id
JOIN sys.dm_exec_connections AS c ON c.session_id = r.session_id
CROSS APPLY sys.dm_exec_sql_text(r.sql_handle) AS t
WHERE r.wait_type = 'ASYNC_NETWORK_IO'
   OR r.blocking_session_id <> 0;

SELECT resource_type, request_mode, request_status, COUNT(*) AS locks
FROM sys.dm_tran_locks WHERE request_session_id = 87  -- the head
GROUP BY resource_type, request_mode, request_status;
```

   `sys.dm_os_waiting_tasks` shows the update's tasks waiting on `LCK_M_X` or `LCK_M_IX`, with a `blocking_session_id` that points at the SELECT. A `transaction_isolation_level` of 4 (Serializable) points at a `TransactionScope`.

2. **Prove it is the client.** Go to the machine that `host_name` and `client_net_address` name. Take a memory dump with `dotnet-dump collect -p <PID>`, then run `dotnet-dump analyze` and `clrstack -all`. You expect a thread inside the `while (reader.Read())` loop, waiting in an HTTP call, a PDF creation or a file write. If instead the client is idle and its loop is waiting on the network, capture packets and look for resends, as the article suggests.
3. **Reduce the harm.** `KILL` the first blocker's session. The job fails and can be run again outside the tariff window. The docs note that `KILL` can take up to 30 seconds to finish.
4. **Fix the application:**
   - **Read fast, then work.** Read the page of rows into memory, close the reader and commit. Then create documents or call other services.
   - **Page with short transactions.** Use batches of a few thousand rows selected by key (keyset) (illustrative), each its own short transaction.
   - **Set the isolation level clearly.** Remove the surrounding `TransactionScope` around reads, or set `IsolationLevel.ReadCommitted`.
5. **Fix the database.** Turn on `READ_COMMITTED_SNAPSHOT`, so readers see saved row versions instead of taking shared locks. Test first how much tempdb space the old versions use. Or run the job under `SNAPSHOT`. If the instance is Business Critical, point the job at the read-only copy with `ApplicationIntent=ReadOnly`; check the current docs for your tier.
6. **Guardrail.** Capture the blocked process report through Extended Events. Alert on any first blocker in `ASYNC_NETWORK_IO` older than 30 seconds.

**3. Key trade-offs**

- **RCSI** stops readers and writers blocking each other, but adds load for stored row versions. Code that relied on blocking reads may behave differently.
- **Holding a page of rows in memory** uses client RAM; keyset paging limits that.
- **The readable copy** is a little behind, which is fine for statements but not for tariff checks.
- **Killing the first blocker** costs running the job again, which is cheap compared with minutes of blocked tariff changes.

#### Follow-up question and quick answer

> **Follow-up:** Why not add `WITH (NOLOCK)` to the job's SELECT and be done?
>
> **Quick answer:** NOLOCK reads data that is not yet committed, and it can skip rows or read them twice when index pages split. That is not acceptable on billing statements. RCSI gives the same reading without blocking, with committed and consistent data. Fixing the reader loop removes the stall itself.

> 🔗 **Go deeper:** [The blocking chain, head blocker first](#db-concurrency/h-1-the-blocking-chain-head-blocker-first) · [RCSI and snapshot isolation](#db-concurrency/h-rcsi-and-snapshot-isolation-reading-old-versions) · [Q552. One school's blocking chain exhausts pool workers](#sa-m12/h-q552-one-school-s-blocking-chain-exhausts-pool-workers)

### Q993. Session -2 orphaned distributed transaction blocks orders

> **Scenario.** A UK shop's SQL Server VMs block order inserts for an hour behind a session with ID -2, which cannot be killed that way. It started when an app server crashed mid-transaction. Explain how you find this orphaned distributed transaction, resolve it safely, and redesign so a dead coordinator cannot freeze orders again.

> **The idea:** A transaction across two databases can be left waiting if its coordinator dies. Resolve it carefully and reduce such transactions.

#### Architectural answer

**1. Root cause / core challenge**

The order service put two databases into one `TransactionScope`, for example the orders database and a payments or stock database. The second connection turned it into a distributed transaction managed by MSDTC (the Windows service that commits across databases).

The application server's DTC was the coordinator. The server crashed after the **prepare** phase. SQL Server had voted yes, and promised to commit or roll back when the coordinator said so.

That word never came. The `KILL` docs describe exactly this: unresolved distributed transactions belong to no real session, so SQL Server gives them **session ID -2**. A prepared transaction keeps its locks.

So order inserts wait behind it for as long as the coordinator stays down.

```mermaid
sequenceDiagram
    participant App as App server and its DTC
    participant Ord as Orders SQL Server
    participant Pay as Payments database
    App->>Ord: insert order under DTC
    App->>Pay: insert payment under DTC
    App->>Ord: prepare
    Ord-->>App: prepared, locks kept
    App->>Pay: prepare
    Note over App: server crashes before a decision is logged
    Ord->>Ord: in doubt as session -2, inserts queue
```

**How to prove it:**

- `sys.dm_tran_locks` shows locks with `request_session_id = -2`.
- Their `request_owner_guid` is the unit of work (UOW, the ID of the distributed transaction).
- `sys.dm_tran_active_transactions` for that UOW shows `transaction_type = 4` (distributed) and `transaction_state = 5`, which means prepared and waiting for a decision.

**2. Production architectural fix**

1. **Find the UOW:**

```sql
SELECT l.request_owner_guid AS uow, l.resource_type,
       l.request_mode, COUNT(*) AS locks
FROM sys.dm_tran_locks AS l
WHERE l.request_session_id = -2
GROUP BY l.request_owner_guid, l.resource_type, l.request_mode;

SELECT transaction_uow, transaction_begin_time,
       transaction_type, transaction_state
FROM sys.dm_tran_active_transactions
WHERE transaction_uow = 'D5499C66-E398-45CA-BF7E-DC9C194B48CF';
```

2. **Find the real result; do not guess it.** The safest way is to bring the coordinator back. Restart the application server, or recover its DTC log onto a rebuilt server. Its DTC then contacts the databases again and settles the transaction itself. Nothing has to be decided by hand.
3. **If the coordinator is gone for good,** decide from evidence:
   - Look at the other database. If payments committed its part, you must **commit** here. If it has no record of its part, or rolled it back, **roll back**.
   - The application crashed in the middle of the transaction. So the decision most likely never reached the commit phase, and rolling back is the usual answer. Still, prove it before you act.
   - Then run `KILL 'D5499C66-E398-45CA-BF7E-DC9C194B48CF' WITH ROLLBACK;` (or `WITH COMMIT`), and follow it with `KILL '<uow>' WITH STATUSONLY`. Microsoft warns that a manual result "can affect an application". That is why you check the other side first.
4. **Match the records.** The client got an error or a timeout. So compare the affected orders with payment records. Refund or confirm each one.
5. **Do not change `in-doubt xact resolution` during the incident.** It only sets an assumed result for recovery when DTC cannot decide. The docs ask for the same setting on every participating server. So treat it as a design decision, not an incident fix.
6. **Redesign so a dead coordinator cannot freeze orders:**
   - **Remove DTC from the order path.** Save the order and an outbox row (a message waiting to be sent) in one local transaction. A relay publishes the event, and payments handles it idempotently (a repeat has no extra effect). Failures across services become a saga (a chain of steps) with undo steps, not a held lock.
   - **Make accidental escalation fail loudly.** On .NET 7 and later, `TransactionManager.ImplicitDistributedTransactions` is `false` by default. So an accidental escalation fails in test instead of silently using DTC. Keep it that way. On .NET Framework services, alert whenever a `transaction_type = 4` transaction appears on the orders server.
   - **Fail fast and alert.** Give the order insert a short lock timeout, and alert on any lock held by session -2 for more than 60 seconds (illustrative).

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Wait for the coordinator | No guessing, no mismatch | Orders stay frozen until it is back |
| Manual KILL UOW | Unblocks in seconds | Choose wrongly and the two databases disagree |
| Outbox plus saga | No locks across databases, survives crashes | Data agrees only after a short delay, and you write undo logic |
| Keep DTC with tuned timeouts | Smallest code change | A prepared transaction still waits for its coordinator |

#### Follow-up question and quick answer

> **Follow-up:** Could you not set `in-doubt xact resolution` to assume abort everywhere and never think about this again?
>
> **Quick answer:** Assuming abort swaps blocking for silent mismatches. Suppose the coordinator had decided to commit and the payments side committed. Then the orders side would roll back, and the two databases would disagree with no error. It is a deliberate DR choice for recovery, and it does not replace removing DTC from the busy path.

> 🔗 **Go deeper:** [Why distributed transactions will not save you](#messaging-outbox/h-why-distributed-transactions-will-not-save-you) · [The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write) · [Q612. Orphaned prepared transactions hold back wraparound](#sa-m13/h-q612-orphaned-prepared-transactions-hold-back-wraparound)

### Q994. Arm64 fraud scoring reads half-initialised rules

> **Scenario.** A buy-now-pay-later lender moves fraud scoring to Arm64 nodes to save 30%. Then about one request in a million reads a half-set-up rules object and scores zero risk, never on x64 laptops. Explain how you reproduce it, prove it is a memory ordering bug and fix it.

> **The idea:** Some processors show memory writes to other threads in a different order. Code with an unsafe shortcut may fail only there.

#### Architectural answer

**1. Root cause / core challenge**

First, reject the false idea that "Arm64 breaks object publication" (sharing a new object with other threads). The .NET memory model is the set of rules for what threads see. It says that storing an object where other threads can reach it is a **release**: earlier writes are seen first.

If you build a rules object completely and then store it in one shared field, any thread that reads that field sees the constructor's writes. The specification says this needs no extra memory barriers.

The bug is in code that **does not** use that pattern. A typical reload looks like this:

```csharp
// buggy: state spread over fields, gated by a plain flag
_weights = LoadWeights();     // starts as an empty array
_threshold = LoadThreshold();
_ready = true;                // plain write
// request path
if (!_ready) return Fallback();
return Score(_weights, _threshold, req); // plain reads
```

Normal reads and writes may be reordered, as long as one thread on its own sees no difference:

- **The writer.** Nothing stops the `_ready` write becoming visible before the `_weights` write.
- **The reader.** The `_ready` read and the `_weights` read are separate, and the hardware may do them out of order.

x64 hardware keeps writes in order and keeps reads in order, so the bug stays hidden there. Arm64 gives weaker ordering and shows it. A reader then sees `_ready == true` with the empty start-up array.

No rule fires, and the score is zero. It is rare, because the gap is only nanoseconds wide and opens only at start-up and rule reloads.

**How to prove it:**

- Record the rules version and the number of weights with every score.
- The zero-risk scores come only from Arm64 pods, appear within seconds of a start-up or reload, and have `weights = 0` with `ready = true`. That combination is impossible if the code runs in written order.

**2. Production architectural fix**

1. **Limit the damage now.** Make the service fail closed (safe): an empty or unversioned rule set sends the application to manual review, never to zero risk. Keep the pod's readiness probe failing until the first load finishes. Score again the zero-risk approvals made since the move to Arm64.
2. **Repeat it on the right hardware.** Build a console test program around the real class. One writer thread reloads in a tight loop. One reader thread per core checks the rule `_ready implies _weights.Length > 0` and counts broken cases.
   - Run it on an Arm64 VM or node.
   - Set `DOTNET_TieredCompilation=0`, so the fully optimised code runs from the first call.
   - Expect a few broken cases per billion reads (illustrative) on Arm64, and zero on x64. This is why the laptops never show it.
3. **Prove the cause by changing one thing.** Replace only the flag reads and writes with `Volatile.Write(ref _ready, true)` and `Volatile.Read(ref _ready)`. Volatile writes are release and volatile reads are acquire (they keep the order). If broken cases drop to zero over the same number of loops, ordering was the cause. `DOTNET_JitDisasm=Score` works on the released runtime and shows the machine code before and after. On Arm64, look for plain loads becoming acquire loads.
4. **Release the lasting fix: one unchanging snapshot, one reference.**

```csharp
sealed record RuleSet(FrozenDictionary<string, double> Weights,
                      double Threshold, long Version);
private RuleSet? _rules;                       // single shared reference
void Reload(RuleSet next) => Volatile.Write(ref _rules, next);
Score Evaluate(Request req)
{
    var rules = Volatile.Read(ref _rules);     // read once per request
    return rules is null ? Score.Review : rules.Evaluate(req);
}
```

   Build the snapshot completely before you share it, and never change it afterwards. Use `Interlocked.CompareExchange` if two reloads can run at the same time. Each request reads the reference once into a local variable and uses only that variable.

5. **Guardrails:**
   - Run concurrency stress tests on Arm64 CI agents.
   - Add a code review rule: no shared fields that change, and no sharing through a flag.
   - Add the processor type to scoring telemetry, so the next platform move can compare a test pool against the other.

**3. Key trade-offs**

- **Cost of ordering.** Acquire and release on Arm64 cost little compared with a scoring call, so measure before you worry.
- **Memory on reload.** A new snapshot uses new memory on every reload, which is rare and cheap. In return, readers need no lock and always see consistent data.
- **A `lock` is simpler** but adds waiting on every request.
- **Failing closed** sends some good customers to review during start-up. The readiness probe keeps that close to zero.

#### Follow-up question and quick answer

> **Follow-up:** So was the code correct on x64, and Arm64 is the problem?
>
> **Quick answer:** No. The code was always wrong under the .NET memory model, which lets the JIT compiler reorder or move those plain reads and writes on any processor. x64 hardware only happened to hide it. The promise is the memory model, not the CPU you tested on.

> 🔗 **Go deeper:** [Q417. Concurrent Dictionary writes pin four cores](#sa-m09/h-q417-concurrent-dictionary-writes-pin-four-cores) · [Q463. Singleton rules cache captures a DbContext](#sa-m10/h-q463-singleton-rules-cache-captures-a-dbcontext)

### Q995. Duplicate welcome invoices from a GetOrAdd race

> **Scenario.** A subscription billing software sends about 40 duplicate welcome invoices a day, always for sign-ups whose two API calls arrive within milliseconds. Code review finds nothing wrong with its `ConcurrentDictionary` cache. Explain how you force this timing to reproduce it, and confirm and fix the root cause.

> **The idea:** A thread-safe dictionary may run your create function more than once. Side effects inside it happen each time.

#### Architectural answer

**1. Root cause / core challenge**

The cache looks like this:

```csharp
_accounts.GetOrAdd(customerId, id => CreateAccountAndSendWelcome(id))
```

Reviewers see a thread-safe dictionary and stop thinking. The `GetOrAdd` docs say clearly that the `valueFactory` delegate (the code that creates the value) runs **outside the locks**. When two threads call `GetOrAdd` at once, the factory "may be called multiple times, but only one key/value pair will be added".

The dictionary stays correct, because only one account object is kept. But the **side effects** inside the factory are not undone. So both calls create a billing account and send an invoice.

The race (two calls in a bad order) needs two calls for the same customer while the factory is still running. That fits the client sending "create subscription" and "start trial" together.

There is a second suspect. If the two calls reach **different replicas** (app copies), each pod's cache misses on its own, and no fix inside one process helps. Find out which case you have before you change code.

```mermaid
sequenceDiagram
    participant A as Call A
    participant B as Call B
    participant C as Account cache
    participant Bill as Billing and email
    A->>C: GetOrAdd for customer 42 misses
    B->>C: GetOrAdd for customer 42 misses
    A->>Bill: factory creates account, sends invoice
    B->>Bill: factory creates account, sends invoice
    C-->>A: one value stored
    C-->>B: same value returned, invoice already sent
```

**2. Production architectural fix**

1. **Confirm it in production.** Log or count each factory run with the customer ID, pod name and trace ID. For each duplicate pair, check whether the two factory runs share a `cloud_RoleInstance`. Same pod: it is the `GetOrAdd` race. Different pods: it is a race across replicas, so fix that too.
2. **Force the bad order in a test.** Use a gate in the fake invoice sender. It holds the first factory until the second one has also entered. So the race happens on every run, not once in thousands:

```csharp
[Fact]
public async Task Concurrent_signups_send_one_welcome_invoice()
{
    using var bothInside = new CountdownEvent(2);
    var sender = new FakeInvoiceSender(onSend: () =>
    {
        bothInside.Signal();
        bothInside.Wait(TimeSpan.FromSeconds(2)); // hold until the rival arrives
    });
    var svc = new SignupService(sender);
    await Task.WhenAll(
        Task.Run(() => svc.EnsureAccount("cust-42")),
        Task.Run(() => svc.EnsureAccount("cust-42")));
    Assert.Equal(1, sender.Sent.Count);           // fails today: 2
}
```

   Today the test fails every time. After the fix it passes. The gate simply times out, because the second caller never reaches the factory.

3. **Fix inside the process.** Cache `Lazy<Task<Account>>` values. `Lazy` uses `ExecutionAndPublication` by default, so only one thread runs the code. Be careful: with an initialisation method, `Lazy` **caches errors too**. Remove the entry when the task fails, or one failed sign-up stays failed for ever.
4. **Fix across replicas, which is the real guarantee.** Make the side effect safe to repeat, using the database:
   - Insert into `WelcomeInvoice` with the customer ID as the primary key, in the same transaction as an outbox row.
   - A duplicate key error means another call already did the work, so treat it as success.
   - The relay sends the email from the outbox.

   The cache goes back to being only a cache.
5. **Clean up and protect:**
   - Cancel the duplicate invoices and send a short apology.
   - Run a daily check query that counts welcome invoices per customer.
   - Add a code review rule: no input, output or side effects inside `GetOrAdd` or `AddOrUpdate` factories.

**3. Key trade-offs**

| Fix | Covers | Cost |
|---|---|---|
| Lazy values per key | Threads in one pod | You must handle cached errors; no help across pods |
| One global lock | Threads in one pod | Every sign-up waits in one line |
| Database unique key plus outbox | All pods, retries and replays | A schema change and an outbox relay |

Do both: `Lazy` saves wasted work, and the key makes sure the result is correct.

#### Follow-up question and quick answer

> **Follow-up:** Why not check "invoice already sent?" in the database before sending?
>
> **Quick answer:** A check followed by a send is the same race one level down: both calls read "not sent", then both send. Only one single, unbreakable (atomic) step closes it, such as a unique key insert, a conditional write or a compare-and-swap. Then the second caller loses at the database.

> 🔗 **Go deeper:** [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works) · [The transactional outbox: the dual-write trap](#services-resilience/h-the-transactional-outbox-the-dual-write-trap) · [Q215. Idempotency keys for a timed-out debit](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit)

### Q996. Check-then-upload race overwrites another firm's document

> **Scenario.** A legal document service checks if a file exists before uploading under a made name. Twice this year, one law firm's document was overwritten by another's, and a client opened it. Explain reproducing the race across copies, proving it with storage logs, fixing it with conditional writes, and handling disclosure.

> **The idea:** Checking first and then writing leaves a gap for another writer. Make the write itself fail if the file exists.

#### Architectural answer

**1. Root cause / core challenge**

Two faults work together.

- **Check, then act.** `ExistsAsync` and the upload are two separate requests. Two replicas (app copies) can both get "not found", and then both write. In Blob Storage the last writer wins, unless the write itself carries a condition.
- **A name that two firms can share.** Suppose the name is a time to the second plus the original file name, with no firm (tenant) prefix. Then two firms uploading `Engagement letter.pdf` in the same second get the same name. Both firms' records point to one file (blob). Nothing on the reading side checks that the content is what firm 1 wrote.

So the race (two actions in a bad order) only shows the deeper gaps: no separation between firms in the file name, and no content check on reading. A rare name clash plus a gap of a few milliseconds fits "twice this year".

**How to prove it.** `StorageBlobLogs` must already be collected through a diagnostic setting. For the affected `ObjectKey`, expect:

1. two existence checks that return 404 (confirm which operation name `ExistsAsync` records);
2. two successful writes (`PutBlob`, or `PutBlockList` for uploads in blocks) from different `CallerIpAddress` values, milliseconds apart, with an empty `ConditionsUsed`;
3. a later `GetBlob` for firm 1's user that returns the **second** write's `Etag` (version marker).

```kusto
// shape only - columns per the StorageBlobLogs reference
StorageBlobLogs
| where OperationName in ("PutBlob", "PutBlockList") and StatusCode == "201"
| summarize writes = count(), callers = dcount(CallerIpAddress),
            first = min(TimeGenerated), last = max(TimeGenerated) by ObjectKey
| where writes > 1   // every key written more than once: the breach scope
```

**How to repeat it across replicas.** Run two copies, for example two pods, against a test storage account. Use a name generator that gives the same name to both. Add a delay, only in the test, between the check and the write, and start both at the same time.

Over 1,000 pairs of uploads (illustrative), almost every pair should overwrite. After the fix, the same test must show zero overwrites and exactly one rejected write per pair.

**2. Production architectural fix**

1. **Contain.** Turn on blob versioning and soft delete if they are off. From then on, an overwrite keeps the old content as an unchangeable earlier version. This does not recover past overwrites, so look in backups or the firm's own copy. Cancel open SAS tokens (access links) for the affected blobs.
2. **Make the write do the check.** Delete `ExistsAsync` and send `If-None-Match: *`. The write then fails if the blob already exists. For uploads in blocks, `Put Block List` carries the condition; `Put Block` does not support one.

```csharp
// shape only - check the current Azure.Storage.Blobs docs
var name = $"tenants/{tenantId}/docs/{Guid.NewGuid():N}";
try
{
    var r = await container.GetBlobClient(name).UploadAsync(content,
        new BlobUploadOptions
        {
            Conditions = new BlobRequestConditions { IfNoneMatch = ETag.All },
            Metadata = new Dictionary<string, string> { ["tenantId"] = tenantId }
        }, ct);
    await docs.SaveAsync(tenantId, name, r.Value.ETag, r.Value.VersionId, ct);
}
catch (RequestFailedException ex) when (ex.Status is 409 or 412)
{
    // name taken: never overwrite; retry once with a new GUID
}
```

   The REST page lists 412 for a write condition that is not met. The SDK says an upload that does not overwrite "throws if the blob already exists". So handle both 409 and 412.

3. **Put the firm in the file name.** Use a random ID (GUID) under a firm prefix, or a container per firm. Then even a name clash cannot cross firms.
4. **Tie reads to writes.** Save the ETag and version ID at upload. Read that version, or use `If-Match` with the saved ETag. If they do not match, fail closed (refuse) and alert.
5. **Guard.** Run the query above every night as an alert, and the two-replica test in CI.

**Disclosure.** Treat this as a personal data breach of legally confidential (privileged) material.

- The SaaS company is the data processor. It tells **both** firms (the data controllers) without undue delay (GDPR Article 33(2)). Check the data processing agreements for shorter deadlines.
- The firms decide whether to notify the regulator within 72 hours of becoming aware. They also decide whether to tell the people affected, where the risk is high (Article 34).
- Give facts: which documents and versions, when, and who opened them, from `GetBlob` logs and the app's audit trail. Search the whole period the logs cover, because "twice" is what you know, not what you have proved. If the first incident was never reported, report it now.
- Keep the review blameless: the API allowed an overwrite with no condition, and the design allowed a file name without the firm.

**3. Key trade-offs**

- **Conditional writes** cost nothing and remove the race, but callers must handle 409 or 412.
- **A container per firm** separates firms cleanly, but each firm needs its own SAS and RBAC.
- **Versioning** adds storage cost on every overwrite. Lifecycle rules can delete old versions after a time, except under legal hold.
- **Reads tied to the ETag** fail if a file is edited outside the app. That is the right failure for legal documents.

#### Follow-up question and quick answer

> **Follow-up:** Why not take a blob lease or a Redis lock around the existence check instead?
>
> **Quick answer:** You cannot lease a blob that does not exist yet. A shared (distributed) lock adds a dependency, its own timing problems when it expires, and one more way to have an outage. `If-None-Match: *` lets the storage service alone decide, in one request.

> 🔗 **Go deeper:** [Optimistic concurrency with ETags: no lost updates](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates) · [Azure Blob Storage](#azs-storage/h-azure-blob-storage) · [Q216. Cross-tenant replay of cached idempotency keys](#sa-m05/h-q216-cross-tenant-replay-of-cached-idempotency-keys)

### Q997. Checkout falls to 71 percent in both regions

> **Scenario.** At 02:10, a global marketplace's checkout success rate falls from 99.9% to 71% in both regions. Nothing was released tonight, the Azure status page is green and two dashboards disagree. Explain your first 30 minutes leading the incident: what you check, in what order, and what you fix before knowing the cause.

> **The idea:** In the first minutes, reduce harm before you know the cause. Look for what both regions share and what changed.

#### Architectural answer

**1. Root cause / core challenge**

The cause is not known yet. The challenge is to run the response without falling into three traps.

- **"Both regions" points away from one region's infrastructure.** Look for something shared: a payment provider, a fraud or tax service, or DNS. Or a certificate or secret, a feature flag, a global config store, a WAF (web firewall) rule update or a 02:00 batch job.
- **"Nothing released" is not "nothing changed".** Flags, settings, expiring passwords, managed rule updates, usage limits and outside companies all change without a release.
- **"Status page green" proves little.** Learn describes the Azure status page as a worldwide view, best for incidents that affect many. The view for your own subscriptions is Service Health and Resource Health.

The dashboards disagree because they measure different things. One may count HTTP 200 responses whose body says "declined", ignore `itemCount` on sampled telemetry, or show a last time slot that is still filling. The incident commander (IC) does not settle dashboard arguments at 02:15.

The IC picks the number closest to the customer and moves on.

**2. Production architectural fix**

```mermaid
flowchart TD
    A["0-5 min: declare Sev 1, IC, ops lead,<br/>comms lead, scribe, one bridge"] --> B["5-10 min: choose the true SLI,<br/>orders committed vs last week"]
    B --> C["10-15 min: shape of failure by step,<br/>provider, method, platform, region"]
    C --> D{"Same in both regions?"}
    D -->|"yes"| E["Shared dependency or global change"]
    D -->|"no"| F["Shift traffic to the healthy region"]
    E --> G["15-25 min: one reversible lever,<br/>watch the SLI for 5 minutes"]
    F --> G
    G --> H{"Recovered?"}
    H -->|"no"| E
    H -->|"yes"| I["Hold, keep evidence,<br/>then hunt the cause"]
```

1. **Minutes 0–5: take command.** Declare Sev 1 (the highest severity) and name the four roles: IC, ops lead, comms lead (communications) and scribe (note taker). Open one call and one chat channel. The IC does not debug. The scribe starts the timeline at 02:10.
2. **Minutes 5–10: one trusted number.** Use business counts that are not sampled. Compare orders saved per minute with the same minute last week. Add the payment provider's own approval rate. Give one person the job of matching the dashboards later, not now. To check for delayed data, compare `ingestion_time()` with `TimeGenerated`.
3. **Minutes 10–15: the pattern of the failure.** Is it 29% of all checkouts, or 100% of one payment method, one provider, one app version or one card network? A clean split points straight at the control to use (lever).

```kusto
// shape only - workspace-based Application Insights tables
AppDependencies
| where TimeGenerated > ago(90m)
| summarize calls = sum(ItemCount),
            failed = sumif(ItemCount, Success == false)
    by bin(TimeGenerated, 5m), Target, ResultCode, AppRoleName
| extend failPct = round(100.0 * failed / calls, 1)
| where failPct > 5
| order by TimeGenerated desc, failed desc
// lag check: AppRequests | extend lagSec = (ingestion_time() - TimeGenerated) / 1s
```

4. **Minutes 10–20: what changed, checked at the same time.** Query Azure Resource Graph `resourcechanges` for the last six hours. It records `changedBy` and `clientType`, and records appear within about five minutes. Check App Configuration versions, Key Vault expiry dates, jobs that ran around 02:00, provider status pages and Service Health. If Azure seems involved, open a support case at the highest severity, but do not wait for it.
5. **Minutes 15–25: reduce the harm before you know the cause.** Use controls that you can undo and that show an effect within about five minutes. Change one at a time, and have the scribe log each.
   - Move the failing payment method to the second provider.
   - Switch off an optional step, such as coupons or address checking.
   - Let fraud scoring allow payments when it fails (fail open), under a value limit that the risk team approved earlier.
   - Roll back the latest flag or settings change, even one that "cannot be related", and pause the 02:00 job.
6. **Every 15–30 minutes: communicate** impact, actions and the time of the next update on the status page and to stakeholders.
7. **Minute 30:** the harm is reduced and holding, or choose the next control and maybe hand over. Keep the logs; do not do any destructive clean-up.

**3. Key trade-offs**

| Control | Gain | Risk |
|---|---|---|
| Move to the other payment provider | Fast recovery if the provider is the cause | Higher fees, different decline rates |
| Fraud fail-open under a limit | Sales complete again | Fraud loss, which needs limits agreed earlier |
| Roll back the last settings change | Cheap and easy to undo | May hide the real cause, so record the state first |
| Wait for the root cause | An exact fix | Every minute costs 29% of orders |

#### Follow-up question and quick answer

> **Follow-up:** The ops lead is sure it is the payment provider and wants to spend 20 minutes on their call. Do you allow it?
>
> **Quick answer:** Only with a time limit, and while other work goes on. Someone else tests the control that settles the question: send 10% of that payment method to the second provider. If success returns on that part, move everything over. If it does not, the idea is proved wrong in five minutes rather than 20.

> 🔗 **Go deeper:** [The first 15 minutes](#sre-incident-command/h-the-first-15-minutes) · [The four roles](#sre-incident-command/h-the-four-roles) · [Q182. Plan B for a global Front Door outage](#sa-m04/h-q182-plan-b-for-a-global-front-door-outage)

### Q998. DORA reporting, privilege and blameless review after a payments outage

> **Scenario.** An EU payments company's card approvals fail for 90 minutes on a Friday evening. Under DORA (EU rules) it must rate the incident and tell its regulator within hours. The cause is unknown, and lawyers want the review kept private. How do you communicate, report and hold a blameless review without conflicts?

> **The idea:** Reporting, legal advice and learning have different readers and deadlines. Keep them as separate pieces of work.

#### Architectural answer

**1. Root cause / core challenge**

Three pieces of work have different deadlines and different readers. They clash when one document tries to serve all three. First, get the deadlines right.

DORA (the EU law on digital resilience for financial firms), Regulation (EU) 2022/2554, has applied since 17 January 2025. The detailed reporting rules (RTS), Delegated Regulation (EU) 2025/301, Article 5, say:

| Report | Deadline |
|---|---|
| Initial notification | Within **4 hours of classifying** the incident as major, and no later than **24 hours after becoming aware** of it |
| Intermediate report | Within 72 hours of the initial notification, then updated when normal activities are back |
| Final report | Within one month of the latest intermediate report |

So the clock starts at classification (deciding it is major), with a limit counted from awareness, not from the outage. **Friday evening matters.** Article 5(4) moves a weekend deadline to noon on the next working day.

But Article 5(5) excludes initial and intermediate reports from credit institutions (banks), central counterparties, trading venue operators and NIS2 essential or important entities. Authorities can also remove the weekend rule for significant firms. Assume the clock runs through the weekend unless the compliance team confirms otherwise.

**Classification** follows the classification rules (RTS), Delegated Regulation (EU) 2024/1772. An incident is major if it affects **critical services**, and either involves malicious unauthorised access that may lead to data loss, or meets **two or more** other thresholds. For this outage:

| Criterion (Art. 9) | Threshold | This outage |
|---|---|---|
| Clients and transactions | More than 10% of clients or of daily transactions, more than 100,000 clients, and others | Likely met: Friday evening volume |
| Duration or downtime | Over 24 hours, or downtime over 2 hours | **Not met** at 90 minutes |
| Geographical spread | Two or more EU countries (Member States) | Met if the firm serves several |
| Reputational, economic | Media or complaints, or more than EUR 100,000 | Check |

Card payment approval is a critical service. So the outage is likely major, even though 90 minutes is below the downtime threshold. Article 8(2) can also add together repeated incidents with the same apparent root cause.

Then there is a conflict of needs:

- **Regulators** need early facts, which may be incomplete.
- **Clients** must be told without undue delay where their money interests are affected (DORA Article 19(3)).
- **Engineers** need an honest account to learn from.
- **Legal** wants privilege (protection from having to disclose). Privilege rules differ by country, so the company lawyer (counsel) decides. But facts are not privileged. And DORA Article 13 requires a review after the incident, and you may have to show the authority the changes it led to.

**2. Production architectural fix**

1. **Separate the roles.** The IC (incident commander) runs the recovery. A **regulatory reporting lead** from compliance owns classification and the deadlines. The comms lead owns client and public messages. A legal contact advises all three. One set of facts, the note taker's (scribe's) timeline, feeds every document. So the status page, client notices and regulator reports always match. The regulator will compare them.
2. **Classify from data, not memory.** Build in advance a view of the **unsampled** payment approval records. It shows failed approvals compared with the daily average as the RTS defines it. It also shows the number of different clients, EU countries and how long it has lasted. Record the decision with its time and evidence. Sampled telemetry is for debugging, not for counts to regulators.
3. **File early, file honestly.** The initial notification states facts, estimates of impact and actions, and says "cause under investigation". DORA expects updates; it does not expect certainty. Use the official report forms (ITS templates), Implementing Regulation (EU) 2025/302, filled in advance from the set of facts.
4. **Write two documents at the same time:**
   - **The engineering review:** blameless and factual, with timeline, contributing factors and actions with owners, and no guessing about legal fault. It is shared widely and feeds the final report.
   - **The legal assessment:** led by the company lawyer and privileged where the law allows. It covers risks from contracts, card network rules and regulators.

   Legal checks the wording of the engineering review, but does not remove facts or delay it.
5. **Never give up honesty to get privilege.** Engineers who fear their words will be used against them stop writing. Then the final report has no root cause. Blameless wording ("the retry policy allowed...") helps both sides.
6. **Practise it.** Run practice incidents with a compliance person and a running regulatory clock. Keep report templates ready. Test the authority's channel for reporting outside office hours.

**3. Key trade-offs**

- **Separate documents** mean some work is done twice, and versions need careful control. The gain is that privilege protects the analysis without hiding facts.
- **Early filing** may need corrections later. Late filing is itself a breach of the law.
- **Treating the incident as major when unsure** costs reporting work. Wrongly marking it as smaller costs trust with the supervisor.
- If the firm is a significant bank (credit institution), its reports also go to the ECB (European Central Bank), so expect closer checking.

#### Follow-up question and quick answer

> **Follow-up:** The company lawyer says "do not write anything down until we have reviewed it". What do you do?
>
> **Quick answer:** Agree that analysis and opinions go through the lawyer. But insist that the timeline of facts is recorded now, because memory fades within hours and the regulator needs facts before the deadline. Offer a structure the lawyer can accept: facts and actions in the review, and conclusions about legal fault in the lawyer's document.

> 🔗 **Go deeper:** [The status page rhythm](#sre-incident-command/h-the-status-page-rhythm) · [Template 3: communications templates](#sre-incident-command/h-template-3-communications-templates) · [Psychological safety: the input to every postmortem](#sre-postmortems-chaos/h-psychological-safety-the-input-to-every-postmortem)

### Q999. Same config outage three times and actions that never land

> **Scenario.** A telecom self-service website has had the same kind of outage three times in a year: a settings change sent to every region at once. Each review ended with "add monitoring" and "be more careful". How do you restructure follow-up actions, their tracking and the error budget rules so things really change?

> **The idea:** Repeated outages mean the system allows the mistake. Fix the unsafe path, and give each action an owner and a check.

#### Architectural answer

**1. Root cause / core challenge**

The three outages share one cause in the system: **settings (configuration) reach production by a faster, less safe path than code.** The path skips checks, step-by-step release and automatic rollback, and reaches every region at the same moment.

Each post-mortem (review after an incident) treated its incident as a single case, so nobody named the type of problem.

The actions failed because of how they were written:

- **"Be more careful"** asks a person to be the safety control. Every review pointed at people, so the system never changed.
- **"Add monitoring"** only finds problems faster. A setting applied everywhere at once breaks everything before any alert fires. Monitoring does not make the damage area smaller.
- **Neither action can be checked.** There is no owner, no "done" state and no tracking, so both are closed on paper.
- **Nothing forced them to be a priority.** There was no working error budget policy (rules for what happens when too much goes wrong). Without one, feature work started again after each review.

The Google SRE workbook says it clearly: for users, a post-mortem with no follow-up action is the same as no post-mortem.

**How to prove the pattern:**

- Label every incident with a **failure class** (type of failure) and add up the error budget each class used.
- Check the action items: what share is closed, can be checked, and is of the "prevent" type.

Expect the config change class to use most of the budget, and most actions to be "detect" or about behaviour.

**2. Production architectural fix**

1. **Run one review across all three incidents together.** Use contributing factors, not a single root cause:
   - config skips the release pipeline;
   - the config store is shared worldwide;
   - there is no format (schema) check or trial run;
   - health checks do not use the code paths that depend on config;
   - rollback is manual.
2. **Rewrite the actions in order of strength:** remove the risk, then build a guardrail, then detect, then train.

| Old action | Rewritten action | Type | Done when |
|---|---|---|---|
| Be more careful | Config changes go through the release pipeline only; RBAC blocks direct writes to the store | Prevent | A portal write attempt fails in a test |
| (none) | Step-by-step release: a test group (canary ring) of one region at 5%, a waiting time in hours, then the region, then the rest | Prevent | Release logs show these steps on three changes in a row |
| (none) | Format check and a trial run per region before moving on | Prevent | A broken config is rejected in CI |
| (none) | Automatic stop and rollback when the test group's burn rate passes the limit | Mitigate | A practice incident proves rollback takes under 10 minutes (illustrative) |
| Add monitoring | SLI alert on portal user journeys, labelled with the config version | Detect | The alert fires in a practice incident with a runbook link |

   These follow Microsoft's safe deployment practices (Well-Architected OE:11). A feature flag or configuration update is a release like any other. The waiting time is measured in hours and days, not minutes.

3. **Track actions like product work.**
   - Each item is in the engineering work list (backlog), not only in the post-mortem document.
   - Each has one owner, a priority, a due date set by priority and an end state that can be checked.
   - Closing needs evidence: a merged change, a test or a practice incident result.
   - A weekly review lists late items. A late P0 (highest priority) goes up to the engineering director.
   - Publish two numbers: repeat incidents by class, and the middle (median) time to close.
4. **Adopt an error budget policy that really bites,** based on the SRE workbook example:
   - Over the 4-week budget: stop all changes except P0 and security fixes until the service is back within its SLO. Config changes count as changes.
   - One incident that uses more than 20% of the 4-week budget: a post-mortem with at least one P0 action.
   - One outage class that uses more than 20% of the budget in a quarter: a P0 item in the next quarter's plan.

   The heads of product and engineering sign the policy, with a named route for disagreements.
5. **Finish the circle.** Once the guardrails are in place, repeat the failure on purpose (chaos experiment). A bad config in the test group must stop and roll back by itself.

**3. Key trade-offs**

- **Step-by-step config release** turns a five-minute change into hours. Keep an emergency path that is faster but still checked, with named approvers.
- **Change freezes under the budget policy** delay features. That is the aim, but only if leaders respect them.
- **Closing only with evidence** slows closing on paper, and makes the action list look worse at first.
- **Config stores per region** can become different over time. Fix each region to a versioned snapshot and report the differences.

#### Follow-up question and quick answer

> **Follow-up:** Product says a two-week freeze will miss a promised launch date. Who decides?
>
> **Quick answer:** The policy names the decider in advance, usually the executive who is responsible for both reliability and the launch. They can allow an exception in writing, with the risk stated. What they cannot do is allow it without a record, because unrecorded exceptions are how the policy quietly dies.

> 🔗 **Go deeper:** [Action items that actually close](#sre-postmortems-chaos/h-action-items-that-actually-close) · [The error budget policy: freeze rules, release gating and exceptions](#sre-slos/h-the-error-budget-policy-freeze-rules-release-gating-and-exceptions) · [Q186. One global policy edit takes down 30 teams](#sa-m04/h-q186-one-global-policy-edit-takes-down-30-teams)

### Q1000. Clean-up script deletes production and the request for a name

> **Scenario.** A mobile game studio engineer ran a clean-up script against production, not a test subscription. It deleted a resource group and took player matching down for five hours. An executive asks for the engineer's name. How do you run a blameless review that finds system causes, and which actions really stop repeats?

> **The idea:** A **blameless review** asks why the mistake was easy to make. Fix access, tools and checks rather than naming a person.

#### Architectural answer

**1. Root cause / core challenge**

"Human error" is where the investigation starts, not where it ends. Another engineer, on another tired evening, would have done the same, because the system made it easy. The likely contributing factors:

- **Permanent access.** The person's everyday account had delete rights in production, all the time.
- **Hidden choice of target.** The script deleted in whatever subscription the command-line tool (CLI) was set to. It took no named target, did no trial (dry) run and asked for no confirmation.
- **Environments that look the same.** Test and production were in the same tenant with almost the same names.
- **No protection against deletion.** There was no `CanNotDelete` lock, no deny setting and no `denyAction` policy on the matchmaking resource group.
- **Slow recovery.** Five hours means the group could not be quickly deployed again from code, or its data had to be restored by hand. That is a second, separate failure.

**Answering the executive.** Say no politely and offer what they really need. A name fixes nothing. It teaches every engineer to hide the next near miss, and the next person with the same access will make the same mistake.

Offer instead: the impact, the causes in the system, the actions with owner roles and dates, and when the risk is closed. Blameless does not mean that nobody is accountable. Leadership is accountable for the controls.

Reckless or deliberate harm is a separate HR or security process, and nothing in the evidence suggests it here.

**How to prove the causes:**

- **Activity Log:** the resource group delete, who did it, which tool, and the correlation ID (the ID that links related operations).
- **Resource Graph `resourcechanges`:** every `Delete` record under that correlation ID.
- **Role assignments:** the RBAC assignments in force at that time.
- **Recovery timeline:** a minute-by-minute record, split into detect, decide, deploy again and restore data.

**2. Production architectural fix**

**Run the review well.**

- A facilitator from outside the person's management line runs it.
- Talk to the person who ran the script (the operator) privately first. Ask what the screen showed, what they expected and why the target looked right.
- The document says "the operator", never a name.
- Write contributing factors, not one root cause sentence.

**Actions, strongest first:**

1. **Remove permanent production rights.** Everyday accounts get Reader in production. Write roles must be activated through PIM, with MFA, a reason, approval and a short active time. Normal changes run only through the pipeline's identity.
2. **Make deletion hard.**
   - **Locks.** A `CanNotDelete` lock on each production resource group blocks deleting the whole group, even for Owners. Removing a lock needs `Microsoft.Authorization/locks/*`, which Owner and User Access Administrator have. So use locks together with PIM.
   - **Deployment stacks.** For environments managed by code (IaC), use a stack with `denyDelete` that excludes the pipeline identity. A stack allows at most five excluded identities, so exclude groups.
   - **Azure Policy.** A `denyAction` policy adds a safety net at management group level:

```json
{
  "mode": "Indexed",
  "policyRule": {
    "if": { "field": "tags['environment']", "equals": "prod" },
    "then": {
      "effect": "denyAction",
      "details": {
        "actionNames": [ "delete" ],
        "cascadeBehaviors": { "resourceGroup": "deny" }
      }
    }
  }
}
```

   Shape only, from Learn's example. Know the limits:
   - `delete` is the only action it supports.
   - It does not stop deletion of a subscription or deletes of resources that are not indexed.
   - Locks, deployment stacks and policy assignments are not covered by it.

   Start with `auditAction` to see what it would block before you turn on blocking.
3. **Make the scripts safe by default.**
   - Require a `--subscription` argument.
   - Do a trial run by default, printing the resources and counts it would delete.
   - Refuse any target tagged `environment=prod`.
   - Run automation that deletes things only as an approved pipeline job.
4. **Separate the environments.** Use separate management groups. For production use a separate tenant, or at least separate identities. Give production a clearly different naming style and a visible sign in the command prompt.
5. **Shorten the five hours.** The matchmaking system must be deployable again from IaC, and its data must be restorable from a vault in another subscription. Every quarter, run a practice that deletes the staging copy and measures recovery time against an agreed RTO.

**3. Key trade-offs**

| Control | Prevents | Cost |
|---|---|---|
| PIM for production writes | Accidents from permanent access | Extra steps during incidents, so keep a fast approval route |
| Locks or `denyDelete` | Deleting the whole group | Planned removals need a deliberate, logged unlock or exception |
| `denyAction` policy | Deletes of tagged resources everywhere | Untagged and non-indexed resources slip through, so check the tags |
| Recovery drills | Long outages from any cause | Staging capacity and engineering time each quarter |

#### Follow-up question and quick answer

> **Follow-up:** The executive replies, "So nobody is accountable?"
>
> **Quick answer:** Accountability moves to the people who own the controls. Each action has an owner role and a date, and the review reports progress to the executive until every item is closed. That changes the outcome. Naming one engineer only changes what the next engineer is willing to report.

> 🔗 **Go deeper:** ["Human error" is where the investigation starts](#sre-postmortems-chaos/h-human-error-is-where-the-investigation-starts) · [Resource locks and their traps](#az-governance-policy/h-resource-locks-and-their-traps) · [Q929. Blueprints to deployment stacks before switch-off](#sa-m19/h-q929-blueprints-to-deployment-stacks-before-switch-off)


> **Module 20 is complete, and so is the encyclopedia: all 1,000 answers are published.** The titles are in [Index Part 1](#sa-index-1), [Part 2](#sa-index-2), [Part 3](#sa-index-3) and [Part 4](#sa-index-4). Each question number there links straight to its answer.

## Summary

- A recovery test must prove users can work, not only that servers start.
- Know what your sampling and table choices remove before you need the data.
- Alert on how fast you're using the error budget, measured where users feel it.
- Capture evidence before it disappears, and protect it like production data.
- After an incident, change the system so the same mistake is harder to make.

## Next steps

- [Module 19 answers](#sa-m19)
- [Index Part 4](#sa-index-4)

## Sources

- [ACR geo-replication, health-aware failover and home region](https://learn.microsoft.com/en-us/azure/container-registry/container-registry-geo-replication)
- [Reliability in Azure Key Vault (paired-region failover, read-only mode)](https://learn.microsoft.com/en-us/azure/reliability/reliability-key-vault)
- [Azure SQL Database business continuity, RTO and RPO](https://learn.microsoft.com/en-us/azure/azure-sql/database/business-continuity-high-availability-disaster-recover-hadr-overview?view=azuresql)
- [Azure SQL Database failover groups and failover policy](https://learn.microsoft.com/en-us/azure/azure-sql/database/failover-group-sql-db?view=azuresql)
- [sys.dm_geo_replication_link_status](https://learn.microsoft.com/en-us/sql/relational-databases/system-dynamic-management-views/sys-dm-geo-replication-link-status-azure-sql-database)
- [Azure SQL Database restore, deleted servers and LTR](https://learn.microsoft.com/en-us/azure/azure-sql/database/recovery-using-backups?view=azuresql)
- [Azure SQL Database LTR backup immutability](https://learn.microsoft.com/en-us/azure/azure-sql/database/backup-immutability?view=azuresql)
- [Azure Storage redundancy](https://learn.microsoft.com/en-us/azure/storage/common/storage-redundancy)
- [Azure Storage geo priority replication](https://learn.microsoft.com/en-us/azure/storage/common/storage-redundancy-priority-replication)
- [Azure Storage disaster recovery and account failover](https://learn.microsoft.com/en-us/azure/storage/common/storage-disaster-recovery-guidance)
- [Check the Last Sync Time property](https://learn.microsoft.com/en-us/azure/storage/common/last-sync-time-get)
- [Reliability in Foundry IQ (Azure AI Search)](https://learn.microsoft.com/en-us/azure/reliability/reliability-foundry-iq)
- [Cosmos DB consistency levels and RPO](https://learn.microsoft.com/en-us/azure/cosmos-db/consistency-levels)
- [Cosmos DB continuous backup and point-in-time restore](https://learn.microsoft.com/en-us/azure/cosmos-db/continuous-backup-restore-introduction)
- [Front Door traffic routing methods](https://learn.microsoft.com/en-us/azure/frontdoor/routing-methods)
- [Chaos Studio fault library, Experiments (classic)](https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-fault-library)
- [Chaos Studio Workspaces overview](https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-workspaces-overview)
- [Azure Backup immutable vault](https://learn.microsoft.com/en-us/azure/backup/backup-azure-immutable-vault-concept)
- [Azure Backup multi-user authorisation with Resource Guard](https://learn.microsoft.com/en-us/azure/backup/multi-user-authorization-concept)
- [Azure Backup secure by default soft delete](https://learn.microsoft.com/en-us/azure/backup/secure-by-default)
- [Google SRE workbook: alerting on SLOs](https://sre.google/workbook/alerting-on-slos/)
- [FCA operational resilience](https://www.fca.org.uk/firms/operational-resilience)
- [Chaos Studio overview](https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-overview)
- [Workspaces vs Experiments (classic)](https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-workspaces-vs-experiments)
- [Workspaces limitations](https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-workspaces-limitations)
- [Chaos Studio Scenarios](https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-scenarios)
- [Workspaces resource targeting](https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-workspaces-resource-targeting)
- [Workspaces permissions and identity](https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-workspace-permissions)
- [Workspaces least-privilege roles](https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-workspaces-least-privilege-roles)
- [Manage Workspaces with az chaos](https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-manage-cli)
- [Test AKS resilience with Workspaces](https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-aks-guidance)
- [Chaos Studio extension for AKS (preview)](https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-aks-extension-overview)
- [Permissions and security for Experiments (classic)](https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-permissions-security)
- [Chaos Mesh: define experiment scope](https://chaos-mesh.org/docs/define-chaos-experiment-scope/)
- [Sampling in Application Insights with OpenTelemetry](https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-sampling)
- [Configure OpenTelemetry: enable sampling](https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-configuration)
- [Application Insights FAQ: OpenTelemetry sampling](https://learn.microsoft.com/en-us/azure/azure-monitor/app/application-insights-faq)
- [Telemetry sampling (classic API), ingestion sampling and itemCount](https://learn.microsoft.com/en-us/previous-versions/azure/azure-monitor/app/sampling-classic-api)
- [Metrics in Application Insights: pre-aggregation](https://learn.microsoft.com/en-us/azure/azure-monitor/app/pre-aggregated-metrics-log-metrics)
- [Add and modify OpenTelemetry: custom events](https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-add-modify)
- [AppEvents table reference](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/appevents)
- [OpenTelemetry with Azure Monitor](https://learn.microsoft.com/en-us/azure/azure-monitor/containers/opentelemetry-options)
- [OTLP ingestion with the OpenTelemetry Collector](https://learn.microsoft.com/en-us/azure/azure-monitor/containers/opentelemetry-protocol-ingestion)
- [Collector tail sampling processor](https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/processor/tailsamplingprocessor/README.md)
- [Migrate classic Application Insights SDKs to OpenTelemetry (.NET SDK 3.x)](https://learn.microsoft.com/en-us/azure/azure-monitor/app/migrate-to-opentelemetry?tabs=dotnet)
- [ApplicationInsights-dotnet migration guidance 2.x to 3.x](https://github.com/microsoft/ApplicationInsights-dotnet/blob/main/MigrationGuidance.md)
- [Announcing Application Insights SDK 3.x for .NET](https://techcommunity.microsoft.com/blog/azureobservabilityblog/announcing-application-insights-sdk-3-x-for-net/4493988)
- [Microsoft.ApplicationInsights on NuGet (3.x versions and dates)](https://www.nuget.org/packages/Microsoft.ApplicationInsights)
- [Application Insights SDK support guidance](https://learn.microsoft.com/en-us/troubleshoot/azure/azure-monitor/app-insights/telemetry/sdk-support-guidance)
- [Azure Updates: GA of OTLP ingestion with the OpenTelemetry Collector](https://www.microsoft.com/releasecommunications/api/v2/azure/565090)
- [Collector memory_limiter processor README](https://github.com/open-telemetry/opentelemetry-collector/blob/main/processor/memorylimiterprocessor/README.md)
- [Collector exporterhelper README: sending queue, persistent storage, retry](https://github.com/open-telemetry/opentelemetry-collector/blob/main/exporter/exporterhelper/README.md)
- [Collector internal telemetry metrics](https://opentelemetry.io/docs/collector/internal-telemetry/)
- [OpenTelemetry SDK environment variables](https://opentelemetry.io/docs/specs/otel/configuration/sdk-environment-variables/)
- [OpenTelemetry tracestate probability sampling](https://opentelemetry.io/docs/specs/otel/trace/tracestate-probability-sampling/)
- [OpenTelemetry baggage concepts and security](https://opentelemetry.io/docs/concepts/signals/baggage/)
- [W3C Baggage specification](https://www.w3.org/TR/baggage/)
- [.NET 10: default trace context propagator is W3C](https://learn.microsoft.com/en-us/dotnet/core/compatibility/core-libraries/10.0/default-trace-context-propagator)
- [SocketsHttpHandler.ActivityHeadersPropagator](https://learn.microsoft.com/en-us/dotnet/api/system.net.http.socketshttphandler.activityheaderspropagator)
- [Azure Monitor Logs: table plan feature comparison](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/data-platform-logs)
- [Configure a table plan (weekly switch, alerts stop on Auxiliary)](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/logs-table-plans)
- [Logs table feature support (Basic and Auxiliary per table)](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables-features)
- [Summary rules](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/summary-rules)
- [Create a simple log search alert](https://learn.microsoft.com/en-us/azure/azure-monitor/alerts/alerts-create-simple-alert)
- [GA: simple log alerts in Azure Monitor](https://techcommunity.microsoft.com/blog/azureobservabilityblog/general-availability-simple-log-alerts-in-azure-monitor/4521498)
- [Microsoft Sentinel log retention tiers](https://learn.microsoft.com/en-us/azure/sentinel/log-plans)
- [OpenTelemetry specification status (Profiles protocol: development)](https://opentelemetry.io/docs/specs/status/)
- [OpenTelemetry Profiles enters public Alpha](https://opentelemetry.io/blog/2026/profiles-alpha/)
- [OpenTelemetry eBPF profiler README](https://github.com/open-telemetry/opentelemetry-ebpf-profiler)
- [Code Optimizations and Application Insights Profiler for .NET overview](https://learn.microsoft.com/en-us/azure/azure-monitor/profiler/profiler-overview)
- [Profile .NET apps in containers](https://learn.microsoft.com/en-us/azure/azure-monitor/profiler/profiler-containers)
- [Azure Monitor OpenTelemetry Profiler for .NET (preview)](https://github.com/Azure/azuremonitor-opentelemetry-profiler-net)
- [BYOS for Profiler and Snapshot Debugger](https://learn.microsoft.com/en-us/azure/azure-monitor/profiler/profiler-bring-your-own-storage)
- [dotnet-monitor diagnostic tool](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/dotnet-monitor)
- [dotnet-monitor collection rules](https://github.com/dotnet/dotnet-monitor/blob/main/documentation/collectionrules/collectionrules.md)
- [dotnet-monitor collection rule configuration](https://github.com/dotnet/dotnet-monitor/blob/main/documentation/configuration/collection-rule-configuration.md)
- [dotnet-monitor GET /trace API](https://github.com/dotnet/dotnet-monitor/blob/main/documentation/api/trace-get.md)
- [dotnet-trace diagnostic tool (profiles, collect-linux, report topN)](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/dotnet-trace)
- [Create Azure Monitor log search alert rules](https://learn.microsoft.com/en-us/azure/azure-monitor/alerts/alerts-create-log-alert-rule)
- [Azure Monitor service level indicators and SLOs public preview (blog)](https://techcommunity.microsoft.com/blog/azureobservabilityblog/azure-monitor-service-level-indicators-sli/4507445)
- [Create service level indicators in Azure Monitor](https://learn.microsoft.com/en-us/azure/azure-monitor/fundamentals/service-level-indicators-create)
- [Application Insights availability tests](https://learn.microsoft.com/en-us/azure/azure-monitor/app/availability)
- [Monitor Azure Front Door (access log fields)](https://learn.microsoft.com/en-us/azure/frontdoor/monitor-front-door)
- [Azure Front Door monitoring data reference](https://learn.microsoft.com/en-us/azure/frontdoor/monitor-front-door-reference)
- [Troubleshoot Azure Front Door common issues (origin timeout)](https://learn.microsoft.com/en-us/azure/frontdoor/troubleshoot-issues)
- [Migrate App Center telemetry to Azure Monitor (preview)](https://learn.microsoft.com/en-us/azure/azure-monitor/app/app-center-migration)
- [AppDependencies table reference](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/appdependencies)
- [KubePodInventory table reference](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/kubepodinventory)
- [KubeNodeInventory table reference](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/kubenodeinventory)
- [Upgrade AKS node images](https://learn.microsoft.com/en-us/azure/aks/node-image-upgrade)
- [Log data ingestion time in Azure Monitor](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/data-ingestion-time)
- [ContainerLogV2 table reference](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/containerlogv2)
- [Query across resources with workspace()](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/cross-workspace-query)
- [Service Bus end-to-end tracing and Diagnostic-Id](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-end-to-end-tracing)
- [Azure SDK for .NET diagnostics and ActivitySource switch](https://github.com/Azure/azure-sdk-for-net/blob/main/sdk/core/Azure.Core/samples/Diagnostics.md)
- [Azure Monitor OpenTelemetry Distro for ASP.NET Core readme](https://learn.microsoft.com/en-us/dotnet/api/overview/azure/Monitor.OpenTelemetry.AspNetCore-readme)
- [Front Door route matching](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-route-matching)
- [Collect .NET dumps on crash](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/collect-dumps-crash)
- [Debugging StackOverflow errors in .NET](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/debug-stackoverflow)
- [StackOverflowException class](https://learn.microsoft.com/en-us/dotnet/api/system.stackoverflowexception)
- [dotnet-dump](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/dotnet-dump)
- [Debug Linux dumps](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/debug-linux-dumps)
- [.NET dumps FAQ](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/faq-dumps)
- [dotnet-symbol](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/dotnet-symbol)
- [SOS debugging extension](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/sos-debugging-extension)
- [Kubernetes volumes](https://kubernetes.io/docs/concepts/storage/volumes/)
- [Kubernetes: debug running pods (ephemeral containers, profiles)](https://kubernetes.io/docs/tasks/debug/debug-application/debug-running-pod/)
- [Kubernetes: share process namespace](https://kubernetes.io/docs/tasks/configure-pod-container/share-process-namespace/)
- [ProcDump](https://learn.microsoft.com/en-us/sysinternals/downloads/procdump)
- [WER LocalDumps: collecting user-mode dumps](https://learn.microsoft.com/en-us/windows/win32/wer/collecting-user-mode-dumps)
- [GFlags and PageHeap](https://learn.microsoft.com/en-us/windows-hardware/drivers/debugger/gflags-and-pageheap)
- [callbackOnCollectedDelegate MDA](https://learn.microsoft.com/en-us/dotnet/framework/debug-trace-profile/callbackoncollecteddelegate-mda)
- [HandleProcessCorruptedStateExceptionsAttribute](https://learn.microsoft.com/en-us/dotnet/api/system.runtime.exceptionservices.handleprocesscorruptedstateexceptionsattribute)
- [dotnet-dump dumpasync command source (options)](https://github.com/dotnet/diagnostics/blob/main/src/Microsoft.Diagnostics.ExtensionCommands/DumpAsyncCommand.cs)
- [Capture memory dumps on the Azure App Service platform](https://learn.microsoft.com/en-us/troubleshoot/azure/app-service/capture-memory-dumps-app-service)
- [App Service diagnostics overview (Auto-Heal)](https://learn.microsoft.com/en-us/azure/app-service/overview-diagnostics)
- [Threading config settings (blocking injection, stack size)](https://learn.microsoft.com/en-us/dotnet/core/runtime-config/threading)
- [Static constructors (C# guide)](https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/classes-and-structs/static-constructors)
- [HttpClient.Timeout](https://learn.microsoft.com/en-us/dotnet/api/system.net.http.httpclient.timeout)
- [SocketsHttpHandler.PooledConnectionIdleTimeout](https://learn.microsoft.com/en-us/dotnet/api/system.net.http.socketshttphandler.pooledconnectionidletimeout)
- [Build resilient HTTP apps (standard resilience handler)](https://learn.microsoft.com/en-us/dotnet/core/resilience/http-resilience)
- [Load Balancer TCP reset and idle timeout](https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-tcp-reset)
- [dotnet-gcdump diagnostic tool](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/dotnet-gcdump)
- [OptionsMonitor source (OnChange, ChangeTrackerDisposable)](https://github.com/dotnet/runtime/blob/main/src/libraries/Microsoft.Extensions.Options/src/OptionsMonitor.cs)
- [Container Apps debug console](https://learn.microsoft.com/en-us/azure/container-apps/container-debug-console)
- [dotnet-monitor gcdump API](https://github.com/dotnet/dotnet-monitor/blob/main/documentation/api/gcdump.md)
- [dotnet-monitor in Kubernetes](https://github.com/dotnet/dotnet-monitor/blob/main/documentation/kubernetes.md)
- [dotnet-monitor trigger shortcuts](https://github.com/dotnet/dotnet-monitor/blob/main/documentation/collectionrules/triggershortcuts.md)
- [.NET runtime metrics (System.Runtime meter)](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/built-in-metrics-runtime)
- [Well-known EventCounters (working-set)](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/available-counters)
- [glibc memory allocation tunables](https://sourceware.org/glibc/manual/latest/html_node/Memory-Allocation-Tunables.html)
- [mallopt(3) man page (arena limits)](https://man7.org/linux/man-pages/man3/mallopt.3.html)
- [Garbage collector config settings (hard limit, region range)](https://learn.microsoft.com/en-us/dotnet/core/runtime-config/garbage-collector)
- [Collect diagnostics in Linux containers](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/diagnostics-in-containers)
- [Diagnostic port](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/diagnostic-port)
- [Kubernetes ephemeral containers](https://kubernetes.io/docs/concepts/workloads/pods/ephemeral-containers/)
- [kubectl debug reference](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_debug/)
- [Kubernetes volume types (emptyDir medium Memory)](https://kubernetes.io/docs/reference/storage/volume-types/)
- [Non-root app user in .NET container images](https://learn.microsoft.com/en-us/dotnet/core/whats-new/dotnet-8/containers)
- [Kubernetes v1.33 release (native sidecars stable)](https://kubernetes.io/blog/2025/04/23/kubernetes-v1-33-release/)
- [Kubernetes: Pod Security Admission](https://kubernetes.io/docs/concepts/security/pod-security-admission/)
- [Kubernetes: logging architecture](https://kubernetes.io/docs/concepts/cluster-administration/logging/)
- [AKS monitoring data reference (kube-audit, kube-audit-admin)](https://learn.microsoft.com/en-us/azure/aks/monitor-aks-reference)
- [AKSAuditAdmin table reference](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/aksauditadmin)
- [dotnet-monitor authentication](https://github.com/dotnet/dotnet-monitor/blob/main/documentation/authentication.md)
- [dotnet-monitor egress configuration](https://github.com/dotnet/dotnet-monitor/blob/main/documentation/configuration/egress-configuration.md)
- [dotnet-counters](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/dotnet-counters)
- [GC runtime events (GCStart reasons, GCTriggered)](https://learn.microsoft.com/en-us/dotnet/fundamentals/diagnostics/runtime-garbage-collection-events)
- [Contention runtime events](https://learn.microsoft.com/en-us/dotnet/fundamentals/diagnostics/runtime-contention-events)
- [GC.GetTotalMemory](https://learn.microsoft.com/en-us/dotnet/api/system.gc.gettotalmemory)
- [Best practices for regular expressions in .NET](https://learn.microsoft.com/en-us/dotnet/standard/base-types/best-practices-regex)
- [SYSLIB1040-1049 regex source-generation diagnostics](https://learn.microsoft.com/en-us/dotnet/fundamentals/syslib-diagnostics/syslib1045)
- [ConsoleLoggerOptions.MaxQueueLength](https://learn.microsoft.com/en-us/dotnet/api/microsoft.extensions.logging.console.consoleloggeroptions.maxqueuelength)
- [ConsoleLoggerOptions.QueueFullMode](https://learn.microsoft.com/en-us/dotnet/api/microsoft.extensions.logging.console.consoleloggeroptions.queuefullmode)
- [.NET logging providers (ILogger.Log is synchronous)](https://learn.microsoft.com/en-us/dotnet/core/extensions/logging/providers)
- [Linux pipe(7) capacity and blocking writes](https://man7.org/linux/man-pages/man7/pipe.7.html)
- [X509ChainPolicy.DisableCertificateDownloads](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.x509certificates.x509chainpolicy.disablecertificatedownloads)
- [SslClientAuthenticationOptions.CertificateRevocationCheckMode](https://learn.microsoft.com/en-us/dotnet/api/system.net.security.sslclientauthenticationoptions.certificaterevocationcheckmode)
- [.NET 11 breaking change: SslStream server-side AIA downloads disabled](https://learn.microsoft.com/en-us/dotnet/core/compatibility/networking/11/sslstream-aia-downloads-disabled)
- [Troubleshoot SslStream authentication issues](https://learn.microsoft.com/en-us/dotnet/core/extensions/sslstream-troubleshooting)
- [Azure Firewall monitoring data reference (AZFW tables)](https://learn.microsoft.com/en-us/azure/firewall/monitor-firewall-reference)
- [RFC 9113 HTTP/2: RST_STREAM, GOAWAY, error codes, request reliability](https://www.rfc-editor.org/rfc/rfc9113.html)
- [RFC 9850 The SSLKEYLOGFILE format for TLS (July 2026)](https://www.rfc-editor.org/rfc/rfc9850.html)
- [dotnet/runtime PR 100665: SSLKEYLOGFILE in Release builds, System.Net.EnableSslKeyLogging](https://github.com/dotnet/runtime/pull/100665)
- [HttpProtocolException class](https://learn.microsoft.com/en-us/dotnet/api/system.net.http.httpprotocolexception)
- [SocketsHttpHandler Http2Stream source: CANCEL on cancellation, REFUSED_STREAM retry](https://source.dot.net/System.Net.Http/System/Net/Http/SocketsHttpHandler/Http2Stream.cs.html)
- [Wireshark HTTP/2 display filter reference](https://www.wireshark.org/docs/dfref/h/http2.html)
- [Wireshark wiki: TLS decryption, key log file, editcap inject-secrets](https://wiki.wireshark.org/TLS)
- [.NET networking metrics and dotnet-counters](https://learn.microsoft.com/en-us/dotnet/fundamentals/networking/telemetry/metrics)
- [System.Net built-in metrics](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/built-in-metrics-system-net)
- [.NET networking tracing: experimental connection spans](https://learn.microsoft.com/en-us/dotnet/fundamentals/networking/telemetry/tracing)
- [Azure SDK thread safety and client lifetime: shared HttpClient](https://learn.microsoft.com/en-us/dotnet/azure/sdk/thread-safety)
- [ss(8) man page](https://man7.org/linux/man-pages/man8/ss.8.html)
- [proc_pid_fd(5) man page](https://man7.org/linux/man-pages/man5/proc_pid_fd.5.html)
- [App Service: troubleshoot intermittent outbound connection errors (SNAT detector, 128 ports)](https://learn.microsoft.com/en-us/troubleshoot/azure/app-service/troubleshoot-intermittent-outbound-connection-errors)
- [App Service: troubleshoot VNet integration and collect network traces](https://learn.microsoft.com/en-us/troubleshoot/azure/app-service/troubleshoot-vnet-integration-apps)
- [App Service blog: Network Capture for App Service on Linux (preview)](https://azure.github.io/AppService/2026/09/17/network-capture.html)
- [NAT Gateway metrics and alerts](https://learn.microsoft.com/en-us/azure/nat-gateway/nat-metrics)
- [NAT Gateway resource: ports, timers, limits, SKUs](https://learn.microsoft.com/en-us/azure/nat-gateway/nat-gateway-resource)
- [Troubleshoot NAT Gateway connectivity](https://learn.microsoft.com/en-us/troubleshoot/azure/nat-gateway/troubleshoot-nat-connectivity)
- [Virtual network flow logs overview](https://learn.microsoft.com/en-us/azure/network-watcher/vnet-flow-logs-overview)
- [NSG flow logs overview: retirement 30 September 2027](https://learn.microsoft.com/en-us/azure/network-watcher/nsg-flow-logs-overview)
- [Traffic analytics schema: NTANetAnalytics, processing interval](https://learn.microsoft.com/en-us/azure/network-watcher/traffic-analytics-schema)
- [Azure CNI Overlay: pod traffic NAT to node IP](https://learn.microsoft.com/en-us/azure/aks/azure-cni-overlay)
- [AKS node access with kubectl debug](https://learn.microsoft.com/en-us/azure/aks/node-access)
- [Blob soft delete and versioning interactions](https://learn.microsoft.com/en-us/azure/storage/blobs/soft-delete-blob-overview)
- [ICO: personal data breaches guide (72-hour notification)](https://ico.org.uk/for-organisations/report-a-breach/personal-data-breach/personal-data-breaches-a-guide/)
- [PostgreSQL: system administration functions (pg_cancel_backend, pg_terminate_backend)](https://www.postgresql.org/docs/current/functions-admin.html)
- [PostgreSQL: system information functions (pg_blocking_pids)](https://www.postgresql.org/docs/current/functions-info.html)
- [PostgreSQL: client connection defaults (idle_in_transaction_session_timeout, transaction_timeout)](https://www.postgresql.org/docs/current/runtime-config-client.html)
- [PostgreSQL: pg_stat_activity](https://www.postgresql.org/docs/current/monitoring-stats.html)
- [Azure Database for PostgreSQL: client connection defaults parameters](https://learn.microsoft.com/en-us/azure/postgresql/parameters/parameters-client-connection-defaults-statement-behavior)
- [Azure Database for PostgreSQL: manage users and the server admin role](https://learn.microsoft.com/en-us/azure/postgresql/security/security-manage-database-users)
- [Azure Database for PostgreSQL: monitoring metrics and enhanced metrics](https://learn.microsoft.com/en-us/azure/postgresql/monitor/concepts-monitoring)
- [Troubleshoot slow queries from ASYNC_NETWORK_IO](https://learn.microsoft.com/en-us/troubleshoot/sql/database-engine/performance/troubleshoot-query-async-network-io)
- [Understand and resolve SQL Server blocking problems](https://learn.microsoft.com/en-us/troubleshoot/sql/database-engine/performance/understand-resolve-blocking)
- [KILL (Transact-SQL): session ID -2 and UOW](https://learn.microsoft.com/en-us/sql/t-sql/language-elements/kill-transact-sql)
- [Distributed transactions and manual resolution of in-doubt transactions](https://learn.microsoft.com/en-us/sql/database-engine/availability-groups/windows/configure-availability-group-for-distributed-transactions)
- [Server configuration: in-doubt xact resolution](https://learn.microsoft.com/en-us/sql/database-engine/configure-windows/in-doubt-xact-resolution-server-configuration-option)
- [sys.dm_tran_active_transactions](https://learn.microsoft.com/en-us/sql/relational-databases/system-dynamic-management-views/sys-dm-tran-active-transactions-transact-sql)
- [TransactionManager.ImplicitDistributedTransactions](https://learn.microsoft.com/en-us/dotnet/api/system.transactions.transactionmanager.implicitdistributedtransactions)
- [Implementing an implicit transaction using TransactionScope (default Serializable)](https://learn.microsoft.com/en-us/dotnet/framework/data/transactions/implementing-an-implicit-transaction-using-transaction-scope)
- [.NET memory model specification](https://github.com/dotnet/runtime/blob/main/docs/design/specs/Memory-model.md)
- [.NET compilation config settings (DOTNET_TieredCompilation)](https://learn.microsoft.com/en-us/dotnet/core/runtime-config/compilation)
- [Viewing JIT dumps (DOTNET_JitDisasm in release runtimes)](https://github.com/dotnet/runtime/blob/main/docs/design/coreclr/jit/viewing-jit-dumps.md)
- [ConcurrentDictionary.GetOrAdd remarks](https://learn.microsoft.com/en-us/dotnet/api/system.collections.concurrent.concurrentdictionary-2.getoradd)
- [Lazy initialisation and exception caching](https://learn.microsoft.com/en-us/dotnet/framework/performance/lazy-initialization)
- [Conditional headers for Blob service operations](https://learn.microsoft.com/en-us/rest/api/storageservices/specifying-conditional-headers-for-blob-service-operations)
- [BlobClient.UploadAsync (throws if the blob exists)](https://learn.microsoft.com/en-us/dotnet/api/azure.storage.blobs.blobclient.uploadasync?view=azure-dotnet)
- [StorageBlobLogs table reference](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/storagebloblogs)
- [Blob versioning overview](https://learn.microsoft.com/en-us/azure/storage/blobs/versioning-overview)
- [GDPR Article 33: breach notification](https://gdpr-info.eu/art-33-gdpr/)
- [What is Azure Service Health (status page vs Service Health vs Resource Health)](https://learn.microsoft.com/en-us/azure/service-health/overview)
- [Azure Resource Graph: get resource changes](https://learn.microsoft.com/en-us/azure/governance/resource-graph/how-to/get-resource-changes)
- [ingestion_time() function](https://learn.microsoft.com/en-us/kusto/query/ingestion-time-function)
- [DORA reporting RTS: Delegated Regulation (EU) 2025/301](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32025R0301)
- [DORA classification RTS: Delegated Regulation (EU) 2024/1772](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32024R1772)
- [DORA Article 19: reporting of major ICT-related incidents](https://www.digital-operational-resilience-act.com/Article_19.html)
- [DORA Article 13: learning and evolving, post-incident reviews](https://www.digital-operational-resilience-act.com/Article_13.html)
- [Google SRE workbook: example error budget policy](https://sre.google/workbook/error-budget-policy/)
- [Google SRE workbook: postmortem culture](https://sre.google/workbook/postmortem-culture/)
- [Well-Architected OE:11 safe deployment practices](https://learn.microsoft.com/en-us/azure/well-architected/operational-excellence/safe-deployments)
- [Lock your Azure resources](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/lock-resources)
- [Azure Policy denyAction effect](https://learn.microsoft.com/en-us/azure/governance/policy/concepts/effect-deny-action)
- [Deployment stacks and deny settings](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/deployment-stacks)
- [What is Privileged Identity Management](https://learn.microsoft.com/en-us/entra/id-governance/privileged-identity-management/pim-configure)
