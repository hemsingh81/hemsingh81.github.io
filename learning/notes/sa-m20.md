---
title: Module 20 answers · HA, Observability and Live Debugging (Q951–Q1000)
track: Solution Architect Interview Encyclopedia
date: 2026-12-12
summary: Full architectural answers to the Module 20 scenarios on keeping a production estate recoverable and explainable: multi-region DR, RTO and RPO and chaos engineering, OpenTelemetry, sampling and telemetry cost, SLOs, burn-rate alerting and KQL correlation, live debugging of .NET 10 services with crash, hang and memory dumps, CPU traces, packet captures and socket triage, blocking chains and race reproduction, and incident command with blameless post-mortems, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 20, the last module of the [Solution Architect Interview Encyclopedia](#sa-index-4). The questions ask you to keep a production estate recoverable and explainable, and to prove a cause before you change anything: multi-region DR, RTO/RPO and chaos engineering; OpenTelemetry, Application Insights, sampling and telemetry cost; SLOs, burn-rate alerting and KQL correlation; live debugging with crash, hang and memory dumps; CPU traces, packet captures and socket exhaustion; and blocking chains, race reproduction, incident command and blameless post-mortems.

**All 50 answers are here: Q951–Q1000.** The titles are also listed in [Index Part 4](#sa-index-4/h-module-20-high-availability-observability-live-production-debugging-q951-q1000). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid), [Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns), [Module 6 answers](#sa-m06) (messaging and event streaming), [Module 7 answers](#sa-m07) (GenAI, LLMs and RAG), [Module 8 answers](#sa-m08) (AI agents and Responsible AI), [Module 9 answers](#sa-m09) (.NET runtime and concurrency), [Module 10 answers](#sa-m10) (.NET web APIs and data access), [Module 11 answers](#sa-m11) (caching and distributed state), [Module 12 answers](#sa-m12) (Azure SQL and SQL Server), [Module 13 answers](#sa-m13) (PostgreSQL at scale), [Module 14 answers](#sa-m14) (NoSQL and globally distributed databases), [Module 15 answers](#sa-m15) (cloud data warehouses, Snowflake and analytics), [Module 16 answers](#sa-m16) (vector databases and hybrid search), [Module 17 answers](#sa-m17) (data engineering and lakehouse pipelines), [Module 18 answers](#sa-m18) (identity protocols) and [Module 19 answers](#sa-m19) (zero trust and DevSecOps).

Product behaviour, defaults, limits, versions and dates were checked against Microsoft Learn, the .NET diagnostics documentation, the OpenTelemetry, Kubernetes, PostgreSQL and SQL Server documentation and the EU regulatory texts in December 2026, and the pages relied on are listed under Sources. Where a scenario assumes something the documentation does not confirm, the answer says so. Anything that could not be confirmed is marked "check the current docs", and KQL, SQL, shell, debugger or C# snippets marked "shape only" show the idea rather than a tested script. The live-debugging answers say what to capture, with which tool, what you expect to see and how you prove the cause. The post-mortem answers are blameless and name no individual. Timings and volumes not in a scenario are illustrative. No prices are given apart from the scenarios' own figures. All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, the hidden limit or coupling, and how to prove it with a metric, log or query. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail, with the exact Azure settings and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs and when you would choose differently. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## Multi-region DR, RTO/RPO and chaos engineering (Q951–Q958)

### Q951. Hidden regional dependencies behind a four-hour DR test

> **Scenario.** A UK motor insurer's DR test brings up the Azure SQL failover group and the secondary AKS cluster within 12 minutes, yet the service stays unusable for four hours: container images, secrets and build agents live only in the primary region. How do you find every hidden regional dependency and prove a one-hour RTO?

#### Architectural answer

**1. Root cause / core challenge**

The test measured **infrastructure** RTO, not **service** RTO. The database and the cluster came up, but the cluster could not pull a single image, read a secret or receive a fix:

- **Container Registry.** The registry lived in one region. New pods in the secondary cluster sat in `ImagePullBackOff`.
- **Key Vault.** Microsoft-managed failover of a vault to its paired region is best effort and "likely to occur after a significant delay". Afterwards the vault is read-only. The workloads were waiting on a recovery the insurer does not control.
- **Build agents.** The self-hosted pool sat in the primary VNet, so nobody could rebuild, redeploy or roll forward from the DR region.

Learn's failover group page states the rule: every component must be "resilient to the same failures" and recover within the application's RTO. The three that failed here are rarely the only ones. Expect more in the same class: Terraform state, private endpoints and DNS links, federated credentials tied to the primary cluster's OIDC issuer, certificates, and partner IP allowlists that only know the primary NAT Gateway addresses.

**How to prove it:** build the dependency list in three ways and compare them.

- **Declared:** IaC plus Azure Resource Graph, grouped by region.
- **Observed:** `AppDependencies` targets, and Container Insights events such as `ErrImagePull`.
- **Tested:** cut the DR region off from the primary and see what breaks.

**2. Production architectural fix**

1. **Registry.** Move to Premium and add a geo-replica in the DR region; geo-replication requires Premium. Replicas are active-active and replicate with eventual consistency. Two caveats from Learn:
   - A pull straight after a push can fail with `manifest unknown`. Gate deployments on the replication webhook.
   - ACR Tasks and registry configuration changes depend on the **home** region. Build images in your pipeline, not in ACR Tasks.
2. **Secrets.** Create one vault per region, with soft delete and purge protection. The pipeline (or the rotation job) writes every secret to both vaults. Each cluster's Secrets Store CSI driver reads its **local** vault through a private endpoint in its own VNet. Never rely on Microsoft-managed vault failover for an RTO of one hour.
3. **Delivery path.** Run an agent pool in both regions, keep IaC state in geo-zone-redundant storage, and point the DR cluster's GitOps agent at the same repository. Every release deploys to both regions, so DR runs the current version.
4. **Identity and network.** Before the drill, create a federated credential for the DR cluster's OIDC issuer on each workload identity, and grant role assignments on the DR resources. Partners must allowlist the DR egress IPs.
5. **Prove it with isolation.** In a game day, add deny rules from the DR subnets to the primary region's address ranges; the Chaos Studio NSG Security Rule fault can apply and revert them. Then run the runbook. Start the clock at the declaration and stop it when the synthetic "quote and bind a policy" journey passes, not when the pods are Running. A sensible bar is three consecutive drills under 45 minutes with no manual hotfixes (illustrative), with the timeline kept as evidence.
6. **Guardrail.** Fail CI when a resource tagged for the workload has no DR counterpart and no recorded exception:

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
| ACR geo-replica | Pulls survive the loss of a region | Premium tier, and storage is billed per replica |
| Vault per region | No wait on Microsoft-managed failover | Secret sync is your code, so test it |
| Isolation game day | Finds dependencies nobody declared | Needs a quiet window and a fast way to undo |
| Deploy to both regions | DR always runs the current release | Every release gets slower and costs more |

#### Follow-up question and quick answer

> **Follow-up:** Six months after you fix this, how do you know the DR region hasn't quietly drifted again?
>
> **Quick answer:** Run the DR stamp all the time, not once a quarter. Send a daily synthetic journey through a private Front Door route to the DR origin, and run the Resource Graph check in every pipeline. Treat a failed DR synthetic like a production alert, because one day it will be production.

> 🔗 **Go deeper:** [The hidden regional dependencies](#az-bcdr/h-the-hidden-regional-dependencies) · [DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days) · [Q187. Primary region outage freezes the management plane](#sa-m04/h-q187-primary-region-outage-freezes-the-management-plane)

### Q952. One business RPO across SQL, blobs and search

> **Scenario.** After a regional failover, a logistics marketplace's Azure SQL geo-secondary is seconds behind, but its geo-redundant blob storage is minutes behind and its search index must be rebuilt; 3,000 shipments now point to proof-of-delivery files that do not exist. How do you define one business RPO across stores and reconcile after failover?

#### Architectural answer

**1. Root cause / core challenge**

Each store has its own recovery point, and the application assumed they shared one.

- **Azure SQL.** The failover group replicates asynchronously, with an RPO of "equal to or greater than 0". `replication_lag_sec` in `sys.dm_geo_replication_link_status` measures the gap, usually seconds.
- **Blob storage (GRS).** It replicates asynchronously too. **Last Sync Time** (LST) marks the newest data guaranteed to be on the secondary. Plain GRS has no lag SLA. An unplanned failover permanently loses everything written after LST. It also converts the account to LRS, and the point-in-time restore window for blobs starts again from the failover.
- **AI Search** has no cross-region replication. Learn's page for the service (now branded Foundry IQ) says a search service is single-region, so the index is rebuilt from the source data. That costs RTO, not RPO.

The app uploaded each proof-of-delivery (POD) photo and then committed the shipment row that references it. In the primary region the order was correct. Across regions, SQL won the race: the row reached the secondary in seconds, while the blob was still inside the replication gap. Those are the 3,000 dangling references.

**One business RPO:** for a business entity, the recovery point is the latest time T at which **every** store holds every write made before T. At failover, the consistency cut is:

T_cut = min(SQL `last_commit` on the new primary, storage LST, search watermark)

State the RPO to the business per entity: "a delivered shipment never loses its POD; at most N minutes of uploads need re-capture". Report it as a count of records, not only minutes.

**2. Production architectural fix**

**In the incident (reconcile before you reopen):**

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

Check each candidate blob exists. Mark missing ones `MissingAfterFailover`, request re-capture from the driver app or carrier, and show customers "proof of delivery re-syncing". Rebuild the search index from SQL **after** reconciliation.

```mermaid
flowchart LR
    A["Failover declared"] --> B["Capture LST and<br/>SQL last commit"]
    B --> C["Compute consistency cut"]
    C --> D{"Rows after cut?"}
    D -->|"yes"| E["Check blob exists"]
    E --> F["Re-capture or mark missing"]
    D -->|"no"| G["Rebuild search from SQL"]
    F --> G
    G --> H["Reopen writes"]
```

**Durable design:**

1. **Make geo-durability a state.** A POD row moves `Uploaded`, then `GeoDurable` once LST passes its upload time. The driver app keeps its local copy until the API reports `GeoDurable`. The device acts as an outbox, so the business RPO for PODs becomes zero.
2. **Bound the gap.** Turn on **geo priority replication** for the POD account. Its SLA keeps LST at 15 minutes or less for 99% of the billing month, for block blobs only. It has exclusions: append or page blob use in the last 30 days, and backlogs above 35 Gbps or 100 CopyBlob requests per second. An unplanned failover disables it until you re-enable it, and billing began on 1 January 2026.
3. **For small, high-value files,** consider a synchronous dual write to a storage account in the DR region instead.
4. **Search.** Feed a second search service in the DR region from the same pipeline, and record an index watermark (the highest `rowversion` indexed).
5. **Guardrail.** Alert when rows stay `Uploaded` for longer than 15 minutes (illustrative). Every DR drill runs the reconciliation, and the business signs off the RPO for each store.

**3. Key trade-offs**

- **Device outbox:** a zero POD RPO, paid for with device storage and app complexity.
- **Geo priority replication:** a bounded, SLA-backed lag at a per-GB cost, but still minutes, not zero.
- **Reconcile before reopening:** a longer RTO, but no silent data errors. Reopen reads first if allowed.
- **Second search service:** pay standby capacity, or accept rebuild time inside your RTO.

#### Follow-up question and quick answer

> **Follow-up:** Why not make the SQL commit wait until the blob is geo-replicated?
>
> **Quick answer:** LST is an account-wide watermark that can lag by minutes, and you get no per-write acknowledgement. Every POD submission would block for minutes. Record the durability state and confirm it asynchronously. If a file truly can't be lost, write it synchronously to two regions.

> 🔗 **Go deeper:** [Storage redundancy and what failover actually does](#az-bcdr/h-storage-redundancy-and-what-failover-actually-does) · [Databases and messaging: DR is a data problem first](#az-bcdr/h-databases-and-messaging-dr-is-a-data-problem-first) · [Q268. Geo-DR failover strands 400,000 in-flight messages](#sa-m06/h-q268-geo-dr-failover-strands-400-000-in-flight-messages)

### Q953. Active-active, warm standby or pilot light per capability

> **Scenario.** A global ticketing marketplace that peaks at 40,000 RPS during on-sales wants active-active across two regions, and finance estimates 2.1 times today's cost. Orders need a 15-minute RTO and near-zero RPO; the catalogue can lose an hour. Do you choose active-active, warm standby or pilot light for each capability, and why?

#### Architectural answer

**1. Root cause / core challenge**

"Active-active or not" is the wrong unit of decision. RTO and RPO belong to **capabilities**, and active-active does not buy the hardest one, a near-zero RPO for orders:

- **Azure SQL** geo-replication is asynchronous, with an RPO of zero or more.
- **Cosmos DB with multi-region writes** gives an RPO under 15 minutes at session, consistent prefix and eventual consistency. Strong consistency **can't** be combined with multiple write regions.
- **Only Cosmos DB with one write region and strong consistency** gives an RPO of 0. The price is a p99 write latency of twice the round trip between the farthest regions plus 10 ms. Accounts spanning more than 5,000 miles need support to enable it.

Active-active writes also create a correctness bug for seats. Two regions can each accept a hold on seat K-14, and last-writer-wins sells it twice.

**Where the 2.1 comes from:** each region must carry the full 40,000 RPS when the other fails. That means 2 × peak compute, plus replication and egress.

**2. Production architectural fix**

Tier the capabilities:

| Capability | Pattern | Why |
|---|---|---|
| Edge, waiting room, static content | Active-active | Stateless and cheap. It protects the on-sale itself. |
| Seat inventory and orders | Warm standby, homed per event | One writer per event, with a 15-minute RTO |
| Payments | Provider-side idempotency | Safe replay after a failover |
| Catalogue and search | Pilot light, with reads served from the edge | An RPO of one hour allows geo-restore or a rebuild |

1. **Home each event in one region.** All seat and order writes for that event go to its home region, so there is one serialisation point per on-sale and no double-selling. A failover moves the event's home. It never merges two histories.
2. **Make "near-zero" a number.** If the business means zero, use Cosmos DB with one write region, strong consistency and two regions close enough to keep write latency acceptable. If it means seconds, use an Azure SQL failover group with customer-managed failover, and reconcile the gap against the payment provider's records.
3. **Use idempotency keys** on order submission and payment capture, so clients retrying after a failover can't charge twice.
4. **Warm compute, scheduled hot.** Keep the standby at about 30% capacity normally (illustrative). For announced on-sales, pre-scale it to full size for the sale window. You pay active-active prices only for the hours that need them. Reserve capacity in the standby region for big on-sales. On-demand capacity reservations are one option; check current AKS support.
5. **Catalogue.** Use geo-redundant storage or geo-restore. The CDN serves cached pages, and the search index is rebuilt or fed by a second pipeline.
6. **Prove the 15 minutes** with a game day during a synthetic on-sale. Move one event's home region while load runs.

**Cost, illustrative only:** assume the data tier is 35% of today's spend and compute is 65%.

- Replicated data tier: +0.35
- Warm compute at 30%: 0.65 × 0.3 ≈ +0.20
- Edge active-active and replication traffic: about +0.05
- **Total: about 1.6×** before on-sale pre-scaling, against finance's 2.1×.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Full active-active | Lowest RTO everywhere | About 2.1×, and seat conflicts unless homed |
| Event-homed warm standby | No double-selling, 15-minute RTO | A failover moves events, so the runbook must exist and be drilled |
| Strong consistency for orders | RPO of 0 | Cross-region write latency on every order |
| Scheduled pre-scale | Hot capacity only when needed | Relies on knowing when the peaks are |

Choose full active-active only when the on-sale itself cannot pause for 15 minutes and the per-event homing logic is proven.

#### Follow-up question and quick answer

> **Follow-up:** Why not use Cosmos DB multi-region writes for seats with a custom conflict resolver?
>
> **Quick answer:** A resolver runs after both regions have already accepted the write, and by then both buyers hold a confirmation. Seat allocation needs one serialisation point per event before the confirmation, so route each event to one home region and fail over the home rather than merge.

> 🔗 **Go deeper:** [The DR ladder: five strategies from cheap to bulletproof](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof) · [Conflicts: when two regions disagree](#sd-multi-region/h-conflicts-when-two-regions-disagree) · [Q682. Multi-region writes or failover for an EU CRM](#sa-m14/h-q682-multi-region-writes-or-failover-for-an-eu-crm)

### Q954. Grey failure triggers and partial failover for payments

> **Scenario.** During a partial regional incident, a UK retail bank's payments API runs 40% slower and 3% of its storage calls fail, but nothing is down. The DR runbook covers only "region lost", and the incident bridge debates failing over for 50 minutes. How do you define grey-failure triggers, decision rights and partial failover?

#### Architectural answer

**1. Root cause / core challenge**

This is a **grey failure**: degraded but not dead. Several gaps combined:

- **Every health signal said "up".** Front Door probes and the failover group see binary health, so a slow 200 OK counts as healthy.
- **Retries made it worse** by amplifying load.
- **The runbook had one trigger,** "region lost". There were no thresholds, no owner and no smaller actions, so the bridge argued instead of acting.

The hidden cost was the wait itself. While the primary is reachable, you can still run **lossless** failovers:

- An Azure SQL failover group's planned failover fully synchronises before switching, but only while the primary is accessible.
- A storage account's customer-managed planned failover expects no data loss. Learn lists the case "another service is preventing your workloads from functioning properly".

Every minute of debate risks turning a lossless move into a forced failover with data loss. For a UK bank this is also a regulatory clock. Since 31 March 2025, firms must be able to stay within the impact tolerance of each important business service, and payments is one.

**How to prove it:** compare user-facing SLIs measured **outside** the region (Front Door logs, and synthetic payments from the DR region) with each region's dependency telemetry. Storage failure rate and latency should differ by region while the other region stays clean.

**2. Production architectural fix**

1. **Triggers on symptoms.** Page on multiwindow burn rates of the payments SLO, as the Google SRE workbook recommends:
   - a burn rate of 14.4 over 1 hour with a 5-minute short window;
   - a burn rate of 6 over 6 hours with a 30-minute short window.

   Add a **regional differential** trigger. For example, a storage failure rate above 1% for 10 minutes in one region while the other region stays below 0.1% (illustrative).
2. **Decision rights.** The accountable executive delegates the decision in advance to the incident commander (IC). When a trigger fires, the default action runs after a 10-minute timebox unless the IC records a reason to stop (illustrative). The question changes from "should we fail over?" to "is there a reason not to?".
3. **A failover ladder, from most to least reversible:**
   - **L1 Degrade.** Cut retry budgets, open circuit breakers on storage calls, read from the RA-GZRS secondary, and switch off non-payment features.
   - **L2 Drain.** Shift Front Door weights to the DR stamp in steps: 10%, then 50%, then 100%. Weights only apply to origins within the origin group's latency sensitivity, and the default of 0 ms ignores them unless latencies tie, so set it in advance. A stamp moves as one unit (app, cache, database role, storage), because a database failing over alone adds cross-region latency.
   - **L3 Lossless switch.** Run the SQL failover group's planned failover and the storage account's planned failover while the primary still answers.
   - **L4 Forced failover.** Only the IC can order it, and only with the data-loss estimate in hand: `replication_lag_sec` and Last Sync Time.

```mermaid
flowchart TD
    S["SLO burn or regional<br/>differential trigger"] --> IC["IC timebox 10 min"]
    IC -->|"no stop reason"| L1["L1 degrade and<br/>cut retries"]
    L1 --> Q1{"SLI recovered?"}
    Q1 -->|"no"| L2["L2 drain via<br/>Front Door weights"]
    Q1 -->|"yes"| W["Watch and review"]
    L2 --> Q2{"Primary still<br/>reachable?"}
    Q2 -->|"yes"| L3["L3 planned failover<br/>SQL and storage"]
    Q2 -->|"no"| L4["L4 forced failover<br/>with loss estimate"]
```

4. **Rehearse the grey, not just the black.** Add delay and loss on storage calls with Chaos Studio's AKS Chaos Mesh network chaos fault (an Experiments (classic) fault; Workspaces is now the current model). Measure time to decision.
5. **Blameless review.** The 50 minutes came from a missing policy, not from the people on the bridge.

**3. Key trade-offs**

- **Default-to-act** sometimes fails over for a blip. The ladder makes the early steps cheap to reverse.
- **Stamps** cost duplicate capacity and drills, but avoid the latency trap of a split app and database.
- **Planned failover** is lossless but slower, because it waits for synchronisation. Forced failover is fast and loses data.
- **Differential triggers** miss problems that hit both regions, so keep the SLO burn alert as the backstop.

#### Follow-up question and quick answer

> **Follow-up:** What if the DR region is also slightly degraded? Do you still move?
>
> **Quick answer:** Compare the SLIs, not the labels. Drain 10% and watch the burn rate on the DR stamp. If it is no better, stop at L1 and protect payments with load shedding rather than move traffic to an equally sick region.

> 🔗 **Go deeper:** [Multiple burn rates: page fast, page slow, ticket the leak](#sre-burn-rate/h-multiple-burn-rates-page-fast-page-slow-ticket-the-leak) · [Failover and failback: runbooks, split brain, and who presses the button](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button) · [Q595. Customer-managed failover for a 15-minute RTO](#sa-m12/h-q595-customer-managed-failover-for-a-15-minute-rto)

### Q955. Backup and DR that survive a malicious admin

> **Scenario.** An attacker using a compromised admin identity at an online fashion retailer deletes the production databases, then the geo-replicas and the backup vault's recovery points, all in one subscription under one admin group; replication faithfully copied the damage. How do you redesign backup and DR so recovery survives a malicious insider?

#### Architectural answer

**1. Root cause / core challenge**

Production, its replicas and its backups shared **one control-plane blast radius**: one subscription, one tenant and one admin group with standing rights over all three. Replicas copy a delete as faithfully as an insert.

Some deletions go further than they look. In Azure SQL Database, deleting a logical server deletes all its databases **and their point-in-time restore backups**, and you can't restore a deleted server. Only long-term retention (LTR) backups survive.

There is one correction to the scenario, and it is also the first recovery move. In Azure public regions, Azure Backup now **enforces soft delete** on Recovery Services and Backup vaults, and no client or API version can turn it off. Deleted items and recovery points stay recoverable for 14 days by default, extendable to 180. So check the soft-deleted items before you assume the loss. The real gaps:

- **Operational backups.** Disk and VM snapshots can be deleted directly before the soft-delete period ends. Operational blob backups are not covered at all.
- **Data deleted at the source.** Learn says Resource Guard does not cover operations "directly on the data source".

**How to prove it:** the activity log shows every delete and its caller, and Entra sign-in logs show how the identity was used. Map who held rights over production **and** recovery; one name on both lists is the finding.

**2. Production architectural fix**

**Recover safely first.** Contain the identity before restoring anything: revoke sessions, and use break-glass accounts.

- Restore vault items from the soft-deleted state.
- Restore SQL from LTR backups; once the server is deleted, list them with the CLI or PowerShell.
- Restore deleted Cosmos DB accounts from continuous backup within its 7-, 30- or 35-day window.
- Rebuild into a clean subscription, not the compromised one.

**Then separate the recovery plane:**

| Layer | Control | What it stops |
|---|---|---|
| Boundary | Vaults in a separate **recovery tenant**, with its own admins. Production admins hold no roles there. | One identity deleting both prod and backups |
| Approval | Multi-user authorisation (MUA): a Resource Guard in another tenant, with Backup MUA Operator granted just in time through PIM | Disabling soft delete or MUA, deleting protection, cutting retention |
| Immutability | Vault immutability **enabled and locked** (irreversible, WORM-backed), and soft-delete retention raised above 14 days | Deleting recovery points before they expire |
| SQL | LTR with **locked time-based immutability**. Since 17 February 2026 it also blocks deleting the logical server while immutable backups exist. | Losing all SQL history with the server |
| Blobs | Vaulted backup, or locked immutability policies in the recovery account | Mass blob deletion |
| Identity | PIM-eligible roles, no standing Owner, phishing-resistant MFA, Conditional Access, separate admin accounts | Silent use of a stolen session |
| Speed bumps | Delete locks, deployment-stack deny settings and Azure Policy `denyAction` on deletes, assigned at a management group owned by another team | Quick scripted deletes. An Owner can still remove these, so they slow an attacker down but don't stop one. |
| Evidence | Activity and Entra logs exported to a workspace in the recovery tenant | Attackers erasing their tracks |

For MUA to mean anything, the backup admin must **not** hold Contributor, Backup MUA Admin or Backup MUA Operator on the Resource Guard.

**Guardrail.** Run a quarterly "assume the production tenant is compromised" drill. Restore the retail platform into a clean subscription using only identities from the recovery tenant, within the agreed RTO. Alert on mass deletes and on any change to backup settings.

**3. Key trade-offs**

- **Locked immutability is irreversible.** A retention mistake costs storage for years, so soak it while unlocked before you lock it.
- **MUA and a second tenant** add approvals to legitimate changes, and need their own break-glass accounts.
- **Soft-delete retention beyond 14 days** is billed at normal backup rates.
- **Immutable LTR blocks server deletion,** so plan decommissioning.
- For easily rebuilt data, a separate subscription with MUA may be enough.

#### Follow-up question and quick answer

> **Follow-up:** With locked, immutable backups, how do you honour a GDPR erasure request for one customer?
>
> **Quick answer:** You can't edit a WORM backup, so you record the legal basis for retention and keep a suppression list that runs on every restore. Better still, encrypt personal data under a per-customer key, so destroying the key erases the customer from every copy.

> 🔗 **Go deeper:** [Bicep: a Recovery Services vault with immutability, soft delete and cross-region restore](#az-bcdr/h-bicep-a-recovery-services-vault-with-immutability-soft-delete-and-cross-region-restore) · [Azure Backup: vaults, policies and the four locks](#az-ops-hybrid/h-azure-backup-vaults-policies-and-the-four-locks) · [Q691. Evidencing erasure across backups and a lakehouse copy](#sa-m14/h-q691-evidencing-erasure-across-backups-and-a-lakehouse-copy)

### Q956. Zone shutdown chaos misses grey failure

> **Scenario.** A telecom's quarterly chaos experiment shuts down every VM in one availability zone and always passes. A real zonal incident brings slow disks and packet loss rather than clean shutdowns, probes stay green, and the outage lasts 40 minutes. What did the fault model miss, and how do you design experiments that match real failures?

#### Architectural answer

**1. Root cause / core challenge**

The experiment tests **fail-stop**: VMs vanish, load balancer probes fail within seconds, and traffic moves to the other zones. The platform was built for exactly that.

Real zonal incidents are often **grey failures**: the components are alive but slow. A VM with seconds of disk latency still answers a cheap `/healthz`. A probe that sees 3% packet loss still succeeds after a TCP retransmit. So the balancer keeps sending a third of the traffic into the sick zone. Requests there hold threads and pooled connections for seconds. Pools fill, retries multiply the load, and callers in healthy zones wait on dependencies in the sick one. Nothing named the zone, so people spent 40 minutes working it out.

**How to prove it:** replay the incident by zone. Split request latency and errors by the `cloud.availability_zone` resource attribute, then put them next to probe success and VM disk and network metrics. Expect probes at 100% while p99 in one zone climbs and the other zones degrade later.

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

1. **Build the fault model from your incidents, not from the fault menu.** Classify each zonal incident and near miss as fail-stop, fail-slow, lossy, partial partition or flapping. Record the magnitude you saw, for example 3% loss and disk latency in seconds. Those numbers become the fault parameters.
2. **Map each mode to a fault, knowing which model carries it.** In Chaos Studio Workspaces, the only agent-based Scenarios are CPU Pressure and Physical Memory Pressure. Network faults and disk pressure are **not available**, so grey-failure experiments need **Experiments (classic)**:
   - **VMs:** agent-based Network Latency, Network Packet Loss and Linux DiskIO Pressure. On Linux, latency and loss affect **outbound traffic only**, and packet loss takes at most three destination filters.
   - **AKS:** Chaos Mesh NetworkChaos and IOChaos.
   - **Partitions:** the NSG Security Rule fault.

   DiskIO Pressure saturates the disk with stress-ng or diskspd; it does not add a fixed delay to each operation. Calibrate it until the latency you measure matches the incident. Pod network latency and loss in the AKS extension are in public preview, which Learn says isn't meant for production.
3. **Target the zone, partly and in combination.** Select only that zone's VMs, for example with a classic dynamic (query) selector (shape only — check the current docs). Run loss and disk pressure in parallel branches. Keep each fault running long enough for pools to saturate.
4. **Write the hypothesis in user terms.** For example: "With zone 2 at 3% loss and degraded disks, checkout stays within SLO, and the zone is evacuated automatically within five minutes" (illustrative). A run where the faults succeeded but the SLI was not watched proves nothing.
5. **Build what the experiment will test:**
   - Per-zone SLIs and an alert when one zone's p99 or error rate diverges from the others.
   - Shallow liveness probes, but latency-aware outlier ejection in the mesh or client, with tight timeouts and retry budgets.
   - A scripted zone evacuation: cordon and drain nodes by `topology.kubernetes.io/zone`, set that zone's gateway backends to zero weight, and move the database primary out of the zone.
   - Fewer chatty cross-zone calls.
6. **Keep the shutdown test,** but alternate it with fail-slow runs, using the abort conditions from Q957.

**3. Key trade-offs**

- **Classic for grey faults:** you depend on a model that gets only critical fixes. Keep experiments as code so you can move them when Workspaces adds the faults.
- **Realistic faults cost error budget** and need an automated abort. Fail-stop tests are cheaper but test the easy case.
- **Automated evacuation** can misfire on a noisy metric. Use hysteresis and require several signals to agree.

#### Follow-up question and quick answer

> **Follow-up:** Why not just make the load balancer probe check disk and network latency?
>
> **Quick answer:** A deep probe fails every instance at once when a shared dependency slows, which turns a brownout into a full outage. Keep liveness shallow. Use latency for outlier ejection and for the zone-evacuation decision, with hysteresis, where one sick zone stands out against the healthy ones.

> 🔗 **Go deeper:** [Steady state, hypothesis, blast radius and abort conditions](#sre-postmortems-chaos/h-steady-state-hypothesis-blast-radius-and-abort-conditions) · [Failure domains: rack, datacentre, zone, region, geography](#az-bcdr/h-failure-domains-rack-datacentre-zone-region-geography) · [Q171. Database-coupled probe drops new connections](#sa-m04/h-q171-database-coupled-probe-drops-new-connections)

### Q957. Production CPU fault hits every AKS node pool

> **Scenario.** A digital bank's first production chaos experiment, a CPU-pressure fault meant for one AKS node pool, matched every pool and took checkout down for 12 minutes; leadership now wants chaos banned. How do you design blast radius, SLO-based abort conditions and approvals, and do you build on Chaos Studio's preview workspaces or classic experiments?

#### Architectural answer

**1. Root cause / core challenge**

First, correct the premise. Learn's comparison page (updated 2026-11-19) says **both models are generally available**, and the AKS extension page repeats that Workspaces is generally available. Workspaces is the current model. Experiments (classic) is legacy: no new features, critical fixes only. What is in **public preview** is the Chaos Studio extension for AKS, which runs pod faults, and Learn says it "isn't meant for production use".

The outage came from **selector resolution**. A Workspace Action applies to every discovered resource of its type in scope, unless resource targeting narrows it. A Workspace scoped to the cluster's `MC_` infrastructure resource group therefore discovers **every node pool's scale set**, the system pool included. Classic fails the same way with a broad dynamic query, or with a Chaos Mesh spec that has no node selector. CPU pressure on the system pool starved CoreDNS and the ingress controller, so checkout fell over even though its own pool was healthy. Three controls were missing: nobody reviewed the resolved target list, the identity could reach every pool, and nothing aborted the run.

**How to prove it:** the Scenario report lists the affected resources for each Action. In classic, `getExecutionDetails` shows the same. Line these up with per-pool CPU and the checkout SLI.

**2. Production architectural fix**

1. **Answer the ban with a safety case, not a promise.** Show leadership three independent limits, any one of which would have held this run to one pool.
2. **Limit 1: the identity is the blast radius.** Give the Workspace identity a role on **one** scale set only. A wrong selector then fails validation instead of reaching other pools.
3. **Limit 2: narrow the target, and review it before every run.**
   - **Node level (Workspaces):** use resource targeting to include that scale set by resource ID. This needs the `2026-08-01-preview` API; the current `az chaos scenario config` commands use the earlier `filters` and `exclusions` model. Run `validate`, then attach the `resources` and `excludedResources` lists to the approval.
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

4. **Limit 3: abort on the SLO, automatically.** I found no built-in abort-on-alert in either model's docs, so build one. A fast-burn checkout alert (for example, success below 99.5% over two minutes, illustrative) fires an action group. The action group calls a Function whose identity can only cancel: `az chaos scenario run cancel` for Workspaces, or `Microsoft.Chaos/experiments/cancel/action` for classic. Measure the time to cancel in pre-production. Agent CPU pressure may not stop cleanly if the agent process is killed, so keep durations short.
5. **Approvals and cadence:**
   - Definitions live in Git, and only a pipeline identity holds `Microsoft.Chaos/workspaces/scenarios/run/action`.
   - Each production run needs the workload owner and on-call to approve, plus a change record.
   - Run only when error budget remains and outside peak trading.
   - Climb a ladder: pre-production, then one production node, then a pool, then a zone.
6. **The model choice:** use Workspaces for node, zone and dependency Scenarios, because it validates permissions before the run and produces reports you can use as evidence. Keep the classic Chaos Mesh experiment for production pod faults until the extension is GA, and move it once it is.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Identity on one resource | A wrong selector can't spread | Each new test needs a role assignment |
| Resource targeting by ID | Exact targets | Preview API version; CLI support lags |
| Classic for pod faults | Production-grade Chaos Mesh today | Legacy model, critical fixes only |
| Home-built abort | SLO-driven stop | Code you must own and test |

#### Follow-up question and quick answer

> **Follow-up:** Why not run CPU pressure only in staging and skip production?
>
> **Quick answer:** Staging lacks production's traffic mix, autoscaler state and noisy neighbours, which are what the bank needs to learn about. Run most tests in staging. Keep a small production test that costs a known slice of error budget, has a tested abort and a blast radius limited to one node.

> 🔗 **Go deeper:** [8. Automatic abort: alert, action group, Function, cancel](#sre-postmortems-chaos/h-8-automatic-abort-alert-action-group-function-cancel) · [Error-budget maths for chaos](#sre-postmortems-chaos/h-error-budget-maths-for-chaos) · [Q52. Tenant storm starves CoreDNS on one pool](#sa-m02/h-q52-tenant-storm-starves-coredns-on-one-pool)

### Q958. Chaos identity with subscription Contributor

> **Scenario.** A public-sector agency's Chaos Studio experiments run under a managed identity that a platform engineer granted Contributor on the whole subscription "so faults would work". An auditor notes that anyone who can edit an experiment can now stop production VMs and fail over databases. How do you scope permissions, approvals and audit for fault injection?

#### Architectural answer

**1. Root cause / core challenge**

Chaos Studio's safety rests on **two layers**: who may write and start an experiment, and what the execution identity may touch. Learn describes the Workspace identity as "a blast-radius control". Classic adds a third layer: targets and capabilities must be onboarded for each resource.

Granting the identity Contributor on the subscription **collapses the second layer**. Now the first layer is the only control, and it is wide too. Contributor includes `*/write`, so every Contributor in the subscription holds `Microsoft.Chaos/experiments/write` and the start action. Anyone who can edit an experiment can repoint its selector at any VM or database, and Chaos Studio acts for them as a **confused deputy**. If the identity is user-assigned and shared, the exposure is wider still: anyone who can attach it to compute they control inherits Contributor.

This is a system gap, not one engineer's error. The portal prompts for missing roles, and a broad grant makes the prompts stop.

**How to prove it:** run `az role assignment list --assignee <principalId> --all`. Then list who holds `Microsoft.Chaos/*` or `*` at subscription scope, and diff every experiment's selectors against the approved target list.

**2. Production architectural fix**

1. **Contain now.** Remove the subscription-scope assignment and pause runs. Search the Activity log for every chaos operation and every role assignment touching the identity:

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

2. **Least privilege per Scenario.** Validation returns `requiredPermissions` for each target `resourceId`. Build custom roles from those, and assign them at the resource scope. Note that "Fix Permissions" assigns built-in roles. For SQL and PostgreSQL failover, the recommended role is **Contributor on the database**, so build a custom role instead. In classic, agent faults need only Reader on the target; service-direct faults list their actions in `azureRbacActions`.
3. **One identity per boundary.** Give production and non-production separate Workspaces and identities. Don't share a user-assigned identity across boundaries, and restrict who can assign it.
4. **Separate the duties:**
   - **Authoring** (`write`): engineers, in non-production only.
   - **Running** (`Microsoft.Chaos/workspaces/scenarios/run/action`, or Chaos Studio Operator in classic): the pipeline identity, plus a PIM-eligible role with approval for game days.
   - **Granting:** Fix Permissions needs Owner or User Access Administrator, so keep those roles away from authors.

   Production definitions come only from Git, through a reviewed pull request and an environment approval.
5. **Guardrails:**
   - An Azure Policy denies role assignments to chaos identities above resource-group scope, and any Owner or Contributor assignment to them (shape only).
   - Production Scenarios include only resources tagged `chaos-ready=true`, and policy protects that tag from casual edits.
   - In classic, only the platform team may write targets and capabilities.
6. **Audit as evidence:**
   - Stream the Activity log to Log Analytics with retention that matches the audit requirement.
   - Alert on any chaos start outside an approved window, and on any role change for the identity.
   - Keep Scenario reports as evidence that each run hit only what was approved.

**3. Key trade-offs**

- **Custom roles from validation** are exact, but they need re-validating whenever a Scenario or its targets change.
- **Pipeline-only runs** slow ad hoc game days. The PIM path keeps them possible, with a record.
- **Per-boundary identities** mean more role assignments to manage. That is the point: each one is a fence.
- **Tag-based inclusion** is only as strong as the controls on tag writes.

#### Follow-up question and quick answer

> **Follow-up:** Isn't Contributor fine if only the platform team can edit experiments?
>
> **Quick answer:** No. Contributor anywhere above the chaos resource group already grants experiment write and start, so "only the platform team" is not true. One compromised account, or one mis-edited selector, would also reach every resource. Scope the identity so the worst edit fails validation.

> 🔗 **Go deeper:** [Safety controls](#sre-postmortems-chaos/h-safety-controls) · [Azure Chaos Studio](#azs-observability-devops/h-azure-chaos-studio) · [Q898. Recreated scale set loses its managed identity](#sa-m18/h-q898-recreated-scale-set-loses-its-managed-identity)

## OpenTelemetry, Application Insights, sampling and telemetry cost (Q959–Q966)

### Q959. Application Insights bill triples after OpenTelemetry

> **Scenario.** A media-streaming platform's Application Insights bill tripled after its move to OpenTelemetry; finance wants a 90% cut, while SREs insist every failed and slow request must survive. Compare fixed-rate sampling in the distro, ingestion sampling and tail sampling in an OpenTelemetry Collector. Which do you choose, and what does each break?

#### Architectural answer

**1. Root cause / core challenge**

The classic SDK hid a cap: adaptive sampling at five items per second per host was on by default. The Microsoft OpenTelemetry Distro for .NET also samples by default, rate-limited at five traces per second. So a tripled bill usually means the team turned that off. Typically they set `TracesPerSecond = null` and `SamplingRatio = 1` "to stop broken traces".

Three more things add to the bill: logs with no trace context, which trace-based log sampling never drops; Information-level `ILogger` output; and a dependency span for every segment and manifest fetch.

The limiter also runs inside each process with no fleet-wide coordination, so its ceiling grows with the number of pods.

**How to prove it:** sum `_BilledSize` by table and `AppRoleName`, and check `100/avg(ItemCount)` for each table. Expect `AppDependencies` and `AppTraces` to dominate at a 100% retention rate.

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

**The three options and what each breaks:**

| Option | Decides | Keeps every failure? | Breaks |
|---|---|---|---|
| A. Distro fixed-rate | In process, at span end, by trace-ID hash | No: keeps 10% of them at 0.1 | Rare failures vanish; one rate for all types |
| B. Ingestion sampling | At the endpoint | No | Random drops break traces; no network saving |
| C. Collector tail sampling | After buffering the whole trace | Yes, by policy | Adjusted counts; memory; a new tier to run |

- **A, rate-limited mode:** the share of traces kept **falls during traffic spikes**, exactly when you need them. Fixed-rate is consistent only if every service uses the same ratio.
- **B, ingestion sampling:** Learn's OpenTelemetry FAQ says SDK and ingestion rates **multiply** (20% × 50% ≈ 10% stored). The older classic-SDK page says ingestion sampling is ignored once the SDK samples. Check which applies to your setup. Learn calls ingestion sampling a fallback.
- **C, Collector tail sampling:**
  - The processor is **beta**. Every span of a trace must reach the same Collector instance, so you need a load-balancing exporter tier in front.
  - Learn's FAQ says downstream tail sampling "isn't currently supported".
  - Adjusted counts sit behind an alpha feature gate that is off by default, so retained spans don't record the rate they were sampled at. Request counts and error rates computed from traces in Application Insights will be wrong, and error rates will look far too high.

**What I would choose, in layers:**

1. **Cut waste first:** drop health-check spans, log at `Warning` and above, and filter or aggregate the high-volume fetch dependencies.
2. **Base SLOs and rates on metrics.** The distro pre-aggregates standard metrics in the SDK, and metrics are never sampled. Never compute rates from traces.
3. **Tail-sample traces at a Collector gateway:** keep 100% of errors, 100% of requests over the latency SLO, and a 5% baseline.

   Illustrative arithmetic: if 1% of traces fail or are slow, you keep about 1% + 5% × 99% ≈ 6% of trace volume, a 94% cut. Together with step 1, that meets the 90% target.

   Export over Azure Monitor OTLP ingestion (Entra authentication, Collector 0.132.0 or later; generally available since June 2026 per Azure Updates).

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

4. **If you can't run a Collector,** use distro fixed-rate 0.1 with the same ratio in every service, and accept that 90% of failures are dropped.
5. **Guardrails:** an ingestion-volume alert, the sampling policy as code, and a daily cap only as a last resort.

**3. Key trade-offs**

- **Tail sampling** costs collector compute and an on-call component, and changes which views you can trust.
- **The distro alone** is simplest, keeps Live Metrics working (Live Metrics needs the Azure Monitor sampler) and keeps counts honest, but it can't promise every failure.
- **Ingestion sampling** needs no redeploy; use it only as a stopgap.

#### Follow-up question and quick answer

> **Follow-up:** After tail sampling, the Failures blade shows a 40% error rate. Is production on fire?
>
> **Quick answer:** Probably not. You kept every error but only 5% of successes, and without adjusted counts each stored span counts as one. Read error rates from the pre-aggregated request metrics, and treat sampled traces as examples, not as a census.

> 🔗 **Go deeper:** [Head sampling vs tail sampling](#sre-otel/h-head-sampling-vs-tail-sampling) · [The load-balancing exporter: tail sampling at scale](#sre-otel/h-the-load-balancing-exporter-tail-sampling-at-scale) · [Sampling: in the SDK or in the Collector](#sre-azure-monitor/h-sampling-in-the-sdk-or-in-the-collector)

### Q960. Sampled custom events fake an 80 percent funnel drop

> **Scenario.** The morning after sampling was switched on, a travel site's booking funnel, built in KQL from custom events, shows conversions down 80%, and marketing pauses a campaign; bookings are actually flat. What went wrong in the queries and dashboards, and how do you make business metrics sampling-proof or move them off telemetry altogether?

#### Architectural answer

**1. Root cause / core challenge**

Three errors compound.

- **Rows were counted.** After sampling, each row stands for `ItemCount` items. `count()` and `dcount(SessionId)` undercount, and `dcount` cannot be reweighted at all.
- **The funnel joined steps by session.** Sampling decides per trace, not per session. A session with ten searches almost always keeps at least one search event. Its single `BookingCompleted` event survives only with the retention probability p. At p ≈ 0.2 (illustrative), sessions with a booking divided by sessions with a search fall by about 80%. That is the drop marketing saw, from arithmetic alone.
- **The two sides were sampled differently.** The .NET distro sends custom events through `ILogger` with the `microsoft.custom_event.name` attribute. Trace-based log sampling, on by default in the .NET distro, **drops log records that belong to unsampled traces**. Booking events are logged inside a request, so most of them were dropped. Search counts came from browser page views or from logs with no trace context, which are not dropped.

The default sampler is rate-limited, so p also changes minute by minute with traffic.

**How to prove it:** compute retained percentage by event name. Then compare the telemetry estimate of bookings with the bookings database for the same hours.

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

Expect `BookingCompleted` near 20% retained, the searches near 100%, and `Estimated` bookings roughly matching the database.

**2. Production architectural fix**

1. **Immediately:** annotate the dashboard as invalid, tell marketing which figures to trust, and restore the campaign decision using database numbers. Run a blameless review: the dashboard had no data contract, so nothing warned anyone.
2. **Repair the queries:**
   - Estimate each step with `sum(ItemCount)`, and compute conversion as a ratio of estimates, not a session join.
   - Never use `dcount` of users or sessions on sampled tables for decisions.
   - Put a retained-percentage tile on every dashboard built on logs.
3. **Move decision metrics off sampled telemetry:**
   - **Bookings and revenue:** take them from the system of record. The orders database feeds CDC or an outbox into the analytics store (Fabric or the warehouse), and marketing's funnel reads only from there.
   - **A near-real-time operations view:** use OpenTelemetry counters such as `bookings.completed` and `searches.performed`. Metrics are never sampled, and the distro pre-aggregates them in the SDK. Keep dimensions low-cardinality (market, channel) and never put session IDs on them.
   - **If custom events must stay:** emitting them outside a sampled trace, or setting `EnableTraceBasedLogsSampler = false`, keeps them, but the second sends every in-request log and brings the cost back. Prefer the counters.
4. **Guardrails:**
   - A daily reconciliation alert compares telemetry estimates with the database and fires if they diverge by more than a set tolerance.
   - A sampling change is a change: the owners of dependent dashboards sign off first.
   - Only certified data sources can feed spend or campaign decisions.

**3. Key trade-offs**

- **Counters** are cheap and exact, but they lose per-session detail. Funnel paths by session belong in product analytics or the warehouse, not in APM.
- **Warehouse funnels** are correct but arrive in minutes to hours. Real-time counters cover the gap.
- **Unsampled custom events** keep the old queries working but undo the cost saving. Use them only for low-volume events.

#### Follow-up question and quick answer

> **Follow-up:** Can't you just divide every count by the sampling rate?
>
> **Quick answer:** For simple counts, yes: that is `sum(ItemCount)`. Distinct users, distinct sessions and joins of independently sampled steps can't be reweighted reliably, and with rate-limited sampling the rate changes minute by minute. Decisions about money need counts that were never sampled.

> 🔗 **Go deeper:** [Sampling, ItemCount and why count() lies](#sre-kql/h-sampling-itemcount-and-why-count-lies) · [Metrics before sampling](#sre-otel/h-metrics-before-sampling) · [Q395. Chargeback zeros after a telemetry upgrade](#sa-m08/h-q395-chargeback-zeros-after-a-telemetry-upgrade)

### Q961. Independent sampling ratios fragment payroll traces

> **Scenario.** An HR SaaS's 14 services in three languages each set their own trace sampling rate; 70% of traces in Application Insights are fragments missing their downstream half, and on-call cannot follow one failed payroll run end to end. Why do independent ratios break traces, and how do you make sampling decisions consistent?

#### Architectural answer

**1. Root cause / core challenge**

A trace is complete only if every service that touched it kept its spans. Here 14 services choose alone, and three things make them disagree:

- **The Azure Monitor sampler ignores the parent.** The custom sampler in the Microsoft OpenTelemetry Distro and the Java agent "always makes an independent sampling decision" (Application Insights FAQ). It hashes the trace ID, so with the **same** rate every service reaches the same answer. With **different** rates, a service at 10% keeps a subset of what a service at 50% keeps. So 1 − 0.1 ÷ 0.5 = **80%** of the upstream service's kept traces have no downstream half (illustrative arithmetic).
- **A rate limit is not a rate.** The .NET distro and SDK 3.x default to **rate-limited** sampling at five traces per second, as does the Java agent since 3.4.0. The cap is per process: a busy payroll pod keeps 2%, a quiet one 100%, and the rate moves with load.
- **Different algorithms.** A Python service on upstream `traceidratio` uses a different trace-ID rule from the Azure sampler, so both halves survive only p1 × p2 of the time.

Ingestion sampling, if on, multiplies on top and ignores trace boundaries.

**How to prove it:** `ItemCount` records each kept item's sampling weight. Compare the effective rate per service; it should be one number.

```kusto
// shape only - check column names in your workspace
union AppRequests, AppDependencies
| where TimeGenerated > ago(1h)
| summarize RetainedPct = round(100.0 / avg(ItemCount), 1),
            Items = count() by AppRoleName
| order by RetainedPct asc
```

Then count payroll operations that contain every expected role (`dcount(AppRoleName)` per `OperationId`).

```mermaid
flowchart LR
  T["Trace 7c1e<br/>hash bucket 0.30"] --> G["API gateway<br/>fixed 50 percent: kept"]
  G --> P["Payroll engine<br/>fixed 10 percent: dropped"]
  P --> X["Tax service<br/>5 traces per second: depends on load"]
  G --> AI["Application Insights<br/>shows the gateway half only"]
```

*Same hash, different thresholds: the trace survives only where the threshold is above its bucket.*

**2. Production architectural fix**

1. **Stop the bleeding.** Switch ingestion sampling off and put every payroll-path service on **fixed-percentage** sampling at one shared ratio: `TracesPerSecond = null` plus `SamplingRatio` in .NET, `OTEL_TRACES_SAMPLER=microsoft.fixed_percentage` in Python, `APPLICATIONINSIGHTS_SAMPLING_PERCENTAGE` in Java. Payroll runs are few and valuable, so 100% there is usually affordable.
2. **Choose one decision model for the whole estate:**
   - **A. Azure sampler everywhere, one ratio.** Same hash, same rate, same decision. You keep `ItemCount` scaling and Live Metrics (which needs the Azure Monitor sampler), but it is blind: at 10% you keep 10% of failures.
   - **B. The root decides.** `parentbased_traceidratio` everywhere, so children obey the sampled flag in `traceparent`. Works across languages, but loses the Azure sampler's features.
   - **C. Tail sampling.** Services record everything; a gateway Collector routes by trace ID with the load-balancing exporter, and `tail_sampling` keeps every errored or slow trace plus a share of the rest.

   For this estate: use A at one ratio for most services, and C for the payroll pipeline, where every failed run must survive.
3. **Carry the decision across the queues.** Payroll fans out through Service Bus; check that `traceparent` and `Diagnostic-Id` survive in the application properties, or the far side starts new traces.
4. **Make sampling platform configuration.** The sampler variables live in the shared Helm chart, and CI rejects a service that sets its own. A scheduled query alerts when any role's `RetainedPct` drifts from policy or fragmented payroll operations exceed 5%.
5. **Count with metrics, not traces.** Metrics are never sampled, so SLOs and run counts come from them.

OpenTelemetry's consistent probability sampling (an `ot=th:` threshold in `tracestate`) will allow different rates without breaking traces, but its spec is still marked **Development**.

**3. Key trade-offs**

| Model | Gain | Cost |
|---|---|---|
| A: one ratio, Azure sampler | Simple, keeps `ItemCount` and Live Metrics | Blind to errors; one rate for chatty and quiet services alike |
| B: parent-based | Works across languages and vendors | Loses Azure sampler features; a misbehaving root decides for all |
| C: tail sampling | Keeps every failed run | Collector tier to run, size and scale; counts need pre-sampling metrics |

#### Follow-up question and quick answer

> **Follow-up:** Can you mix rates on purpose, say 100% for payroll and 10% for the chatty notification service?
>
> **Quick answer:** Yes, if notification is a leaf and you accept that 90% of payroll traces lack its spans. With the same hash, its kept traces are a subset of payroll's, so you get predictable gaps at the edge, not holes in the middle. Never lower the rate mid-path.

> 🔗 **Go deeper:** [Head sampling vs tail sampling](#sre-otel/h-head-sampling-vs-tail-sampling) · [KQL: is the sampler doing what the policy says?](#sre-otel/h-kql-is-the-sampler-doing-what-the-policy-says) · [Azure Service Bus: Diagnostic-Id and traceparent](#sre-async-tracing/h-azure-service-bus-diagnostic-id-and-traceparent-in-application-properties)

### Q962. Collector gateway drops telemetry during incidents

> **Scenario.** An airline's OpenTelemetry Collector gateway on AKS drops spans and logs exactly during peak incidents, as the memory limiter refuses data and exporter queues fill, leaving a 20-minute hole in the post-mortem timeline. Do you scale the gateway, add persistent queues or export straight to Azure Monitor's OTLP ingestion, and what do you lose?

#### Architectural answer

**1. Root cause / core challenge**

The gateway is sized for a normal day, but incidents create a surge. Errors bring retries, exception logs and longer traces, and a tail sampler that keeps every error lets all of it through. At the same time the backend often slows down. The result is a chain of back-pressure:

1. The exporter's **sending queue** fills. By default it is in memory, holds `queue_size` 1,000 batches, and rejects new data when full (`block_on_overflow: false`). Batches that keep failing are retried for `max_elapsed_time` (300 s) and then dropped.
2. The queued batches use heap memory, so the **memory_limiter** crosses its soft limit. It then refuses data with a non-permanent error. Its README is explicit: if the sender doesn't retry, that data is lost.
3. The SDKs' batch processors have bounded queues (`OTEL_BSP_MAX_QUEUE_SIZE` defaults to 2,048), so they drop spans once the gateway refuses them.
4. If a pod is OOM-killed, everything in its in-memory queue is lost.

A CPU-based HPA reacts late, because the gateway is memory-bound and waiting on the backend.

**How to prove it:** scrape the Collector's own metrics on port 8888 and line them up with the hole:

- `otelcol_receiver_refused_spans` and `otelcol_receiver_refused_log_records` rising;
- `otelcol_exporter_queue_size` at `otelcol_exporter_queue_capacity`;
- `otelcol_exporter_enqueue_failed_spans` above zero.

Add `kubectl get events` for `OOMKilled`, and check whether logs and traces share one exporter. Managed Prometheus metrics that **didn't** go missing show that the loss happened in the pipeline, not in the apps.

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

The three options are layers, not alternatives.

1. **Isolate the signals.** Give logs, traces and metrics their own pipelines and exporters, so a log flood can't starve traces. Drop debug logs and health-probe spans with a `filter` processor. Put `memory_limiter` first in every pipeline, and set `GOMEMLIMIT` to 80% of the hard limit, as its README recommends.
2. **Scale for the incident, not the average.** Set minimum replicas to cover a tenfold surge (illustrative). Scale on memory or on how full the queue is, not on CPU, and protect the gateway with a PodDisruptionBudget.
3. **Persist the queue.** Point `sending_queue.storage` at a `file_storage` extension and run the gateway as a StatefulSet with an Azure Disk volume per replica. Size the queue in bytes: peak bytes per second × the backend outage you want to survive.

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

4. **Use direct OTLP ingestion as the exporter target.** It went GA in June 2026: the Collector (0.132.0 or later, with the Azure authentication extension) sends OTLP straight to a data collection rule. That removes an Azure-specific exporter, not the gateway.
5. **Give the most critical services a bypass.** Their SDKs can export straight to Azure Monitor through the distro, which has offline storage and automatic retries. The gateway is then not a single point of loss for them.
6. **Watch the watcher.** Alert on refused and enqueue-failed counts, and keep metrics scraped by managed Prometheus, so every post-mortem timeline has a backbone even when traces are lost.

**3. Key trade-offs**

| Option | Gain | What you lose |
|---|---|---|
| Scale out | Simple; absorbs surges | Cost at idle; scaling tail-sampling replicas splits traces in flight |
| Persistent queue | Survives backend outages and restarts | Disk I/O and a zonal disk per pod; a graceful shutdown doesn't drain the queue, so scaling in strands data until a pod with that name returns |
| Direct export from the SDKs | No gateway in the path | Tail sampling, central scrubbing, multi-backend routing and one place to change policy |

#### Follow-up question and quick answer

> **Follow-up:** Why not set `block_on_overflow: true`, so the queue never drops anything?
>
> **Quick answer:** Blocking only moves the loss upstream. Receivers stall, the memory limiter refuses data, and the SDKs' bounded queues drop spans inside the apps, where you can't see it. A bounded queue that drops and reports `enqueue_failed` metrics is the safer failure.

> 🔗 **Go deeper:** [The Collector: a programmable post office](#sre-otel/h-the-collector-a-programmable-post-office) · [Agent and gateway tiers](#sre-cheatsheet/h-agent-and-gateway-tiers) · [Getting it into Azure: the distros, SDK 3.x and direct OTLP](#sre-otel/h-getting-it-into-azure-the-distros-sdk-3-x-and-direct-otlp)

### Q963. Client email in baggage leaks to a partner

> **Scenario.** A wealth manager puts each client's email address and segment into W3C baggage so every service can enrich its logs. A partner's security team then reports receiving those values in headers on the manager's outbound API calls. How did they leak, and how do you govern context propagation at trust boundaries?

#### Architectural answer

**1. Root cause / core challenge**

Baggage is propagated by design. It isn't scoped to "our services":

- OpenTelemetry's docs say instrumentation "propagates Baggage automatically", and downstream services "can also pass Baggage on to third-party APIs". The outbound `HttpClient` that calls the partner injects the `baggage` header just as it does for internal calls.
- Nothing at the egress point removed the header, and baggage has no encryption or integrity protection.
- The W3C Baggage spec (a Candidate Recommendation) tells owners to keep confidential data out of baggage, or make sure it isn't sent across trust boundaries.
- A .NET 10 detail can explain the timing. `DistributedContextPropagator.Current` now defaults to the W3C propagator, which writes the standard `baggage` header instead of `Correlation-Context`. A runtime upgrade can make the values appear under the name the partner's tooling flags.

So this is a **personal-data disclosure** to a third party, plus copies in your own logs if a processor copies baggage into span attributes.

**How to prove it, without touching the partner's systems:**

- Point a test copy of the partner client at an internal echo endpoint and record the headers it sends.
- Search the code for `Baggage.SetBaggage` and `Activity.AddBaggage`.
- Check `customDimensions`, or `Properties` in the workspace tables, for keys that came from baggage.

**2. Production architectural fix**

**Immediate containment:**

1. **Strip at the boundary today.** Every partner call leaves through the egress gateway, usually API Management. Add `set-header name="baggage" exists-action="delete"`, and the same for `tracestate`, in the inbound section of the egress APIs.
2. **Treat it as an incident.** Bring in the DPO to make the notification decision. Ask the partner to delete what they hold and confirm it. Find and remove the copies in your telemetry.

**The durable fix:**

3. **Take personal data out of baggage completely.** Propagate only an opaque, non-reversible key such as `wm.client_ref`, and only if a service really needs it. A service that wants the segment for logging looks it up or receives it in its API contract.
4. **Allow-list at the code boundary too.** Partner `HttpClient`s get their own handler that sends no context, or only `traceparent`, which is a random ID and reveals nothing:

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

5. **Copy baggage to spans by name only.** Never copy "all baggage" into attributes. Keep the allow-list of keys in a shared library.
6. **Don't trust inbound baggage either.** Strip `baggage` from partner and internet traffic at the ingress gateway, so outsiders can't inject values that your services log or act on.

**Guardrails:**

- A **propagation contract test** in CI calls each outbound client against a capture endpoint and fails if `baggage` appears on a partner route.
- A code analyser or grep gate flags `SetBaggage` keys outside the allow-list.
- A data-classification review is required before any new baggage key is added.

**3. Key trade-offs**

- **Stripping at the gateway** protects every service at once. It only covers traffic that goes through the gateway, so keep the code-level control as well.
- **Dropping `traceparent` too** is the most private choice, but the partner's support team can no longer quote your trace ID during a joint incident. Keeping it is usually safe.
- **Opaque references** add a lookup, or a cache, to services that wanted the segment. That cost is small next to a disclosure.
- **The contract test** adds a capture endpoint and test time per outbound client.

#### Follow-up question and quick answer

> **Follow-up:** The team says they'll just hash the email before putting it in baggage. Is that enough?
>
> **Quick answer:** No. Email addresses are guessable, so an unsalted hash can be reversed with a dictionary attack. The hash is still a persistent identifier of the client that leaves your boundary. Use a random reference that only your systems can resolve, and still strip it at egress.

> 🔗 **Go deeper:** [Baggage: useful, and a privacy hazard](#sre-otel/h-baggage-useful-and-a-privacy-hazard) · [Strip baggage at the egress gateway](#sre-otel/h-5-strip-baggage-at-the-egress-gateway) · [Q659. Email partition keys leak into Log Analytics](#sa-m14/h-q659-email-partition-keys-leak-into-log-analytics)

### Q964. Auxiliary plan silences sign-in and firewall alerts

> **Scenario.** To cut a £35,000 monthly Log Analytics bill, a government agency moved its sign-in and firewall tables to the Auxiliary (Lake) plan. Weeks later a red-team exercise goes unnoticed because those tables' alerts quietly stopped, and each table's plan can change only once a week. How do you tier tables by use without losing detection?

#### Architectural answer

**1. Root cause / core challenge**

The tables were tiered by **volume**, but a plan is really a decision about **use**. Learn's table-plan page confirms all three facts in the scenario:

- **Analytics to Auxiliary:** "Alerts stop working for that table." Summary rules that use resource query scope also break.
- **Basic:** it supports only **simple log alerts**, which went GA in June 2026 and evaluate row by row. Auxiliary supports none.
- **Switch limit:** "Table plan updates are limited to one switch per table per week."

Two more facts make recovery slower:

- Moving back from Auxiliary to Analytics **does not** make the Auxiliary-era data interactive; you need a search job or the `search` API. Auxiliary queries are also slower and charged per scan.

Microsoft Sentinel's guidance had already drawn this line. **Authentication logs** are primary security data and belong in the analytics tier. **Firewall logs** are secondary data that can live in the data lake if you summarise them for detection. `SigninLogs` and the `AZFW*` resource-specific tables both support Auxiliary, so the portal allowed the move without a warning about detections.

**How to prove it:**

- The Activity log shows the table `write` operations and their dates.
- The alert rules that query those tables show failed or empty evaluations from that point on.
- Sentinel analytics rule health shows the same.
- A table-plan inventory lists every Auxiliary table next to the rules that reference it.

**2. Production architectural fix**

1. **Restore detection now.** The switch was weeks ago, so the weekly limit is spent and each table can change again. Move `SigninLogs` (and `AADNonInteractiveUserSignInLogs`, if you collect it) back to Analytics. Run a **search job** over the red-team window, so the defenders can hunt in the data that was ingested while the table was on Auxiliary.
2. **Split the firewall stream, don't toggle it.** With a DCR transformation, send denies, threat-intelligence hits and IDPS events to an Analytics table, and the bulk of allowed flows to Auxiliary. Check that your firewall tables support multi-destination transformations. Detection rules run on the small Analytics slice.
3. **Summarise the lake for slow detections.** Summary rules can read Basic and Auxiliary tables (single table, KQL only) and write to an Analytics `_CL` table every 20 to 1,440 minutes, after a default delay of 3.5 minutes up to 10% of the bin. Use them for beaconing and volume anomalies, never for sign-in attacks that need minutes.
4. **Use Basic where row-level alerts are enough.** A simple log alert on a Basic table can catch a single known-bad pattern. Remember that dashboards on Basic pay per query.
5. **Govern plan changes.** Keep a **table register** that maps each table to its plan, owner and readers: alert rules, Sentinel rules and workbooks. A pipeline check blocks a plan change while any rule references the table:

```kusto
// Azure Resource Graph - shape only, check property paths
resources
| where type =~ "microsoft.insights/scheduledqueryrules"
| mv-expand c = properties.criteria.allOf
| where tostring(c.query) has_any ("SigninLogs", "AZFWNetworkRule")
| project name, resourceGroup, enabled = properties.enabled
```

   Sentinel analytics rules need their own inventory through the Sentinel API.
6. **Test detection continuously.** A scheduled synthetic event, such as a known-bad sign-in pattern from a test account, must raise an incident within its SLO. If it doesn't, you get paged about the silence.
7. **Save by reducing data, not detection:** transformations that drop columns and verbose rows, per-table retention and commitment tiers.

**3. Key trade-offs**

| Choice | Saves | Costs |
|---|---|---|
| Split stream in the DCR | Most of the volume stays cheap | Transformation upkeep; a misjudged filter hides events |
| Summary rules on Auxiliary | Cheap retention of the raw rows | 20 or more minutes of detection latency; a charge per scan |
| Basic plus simple log alerts | Lower ingestion | Row-level logic only; per-query charges |
| Keep sign-ins on Analytics | Real-time detection | The highest ingestion price for that table |

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why sign-ins can't stay on Auxiliary with a summary rule every 20 minutes, which would still be "near real time".
>
> **Quick answer:** A summary rule bins data after a delay, so a token-theft or password-spray alert arrives at least 20 minutes plus the delay after the event, and only on aggregates. Sign-in detections also need joins and lookups, and Basic and Auxiliary summary rules don't fully support them. The register should make that cost visible, so finance can approve it, or not, with the risk in view.

> 🔗 **Go deeper:** [Table plans: three shelves in the warehouse](#sre-azure-monitor/h-table-plans-three-shelves-in-the-warehouse) · [The once-a-week switch](#sre-azure-monitor/h-the-once-a-week-switch) · [The table register](#sre-azure-monitor/h-the-table-register)

### Q965. SDK 3.x and the distro double every request

> **Scenario.** A B2B SaaS vendor must move 120 .NET services off the classic Application Insights 2.x SDK. One team installed SDK 3.x and the Microsoft OpenTelemetry Distro together, so every request now appears twice and ingestion rose 80%. Which path do you choose for each service, and how do you migrate custom telemetry initialisers and processors?

#### Architectural answer

**1. Root cause / core challenge**

The two products look like layers, but they are **alternatives**:

- **Application Insights .NET SDK 3.x** (3.0.0 shipped in February 2026, and 3.2.0 is current) is the classic API rebuilt on OpenTelemetry. It keeps most of `TelemetryClient` and `TelemetryConfiguration`, sends `Track*` calls through a mapping layer, and contains the Azure Monitor exporter.
- **The Microsoft OpenTelemetry Distro** (`Microsoft.OpenTelemetry`, `UseMicrosoftOpenTelemetry`) builds its own OpenTelemetry pipeline with its own Azure Monitor export.

Install both, and two providers listen to the same ASP.NET Core `Activity` and both export it. Learn says plainly: "Don't initialize an OpenTelemetry distro alongside Application Insights .NET SDK 3.x." Ingestion rose 80% rather than 100% because not every signal is collected twice, and the two samplers keep different amounts. That part is reasoning; measure it.

**How to prove it:** run `AppRequests | summarize n = count(), sdks = make_set(SDKVersion) by Id | where n > 1`. Duplicate rows share an `Id` and show two SDK versions. Compare the ingestion per role from `Usage` before and after the deployment.

There is a second trap. I found **no published retirement date** for the .NET 2.x SDK. Microsoft's support guidance says updates become *required* once a newer GA release has been out for more than a year. 3.0.0 went GA in February 2026, so plan to finish within 2027, but don't invent a deadline.

**2. Production architectural fix**

1. **Fix the doubled service now.** Remove one path from that service: keep 3.x if it uses `TelemetryClient` heavily. Redeploy, and confirm that the duplicate-`Id` query returns nothing.
2. **Choose a path per service from an inventory, not by taste.** Scan the 120 repos for `TrackEvent`, `TrackMetric` and `GetMetric` calls, `ITelemetryInitializer`, `ITelemetryProcessor` and modules.
   - **SDK 3.x:** many custom `Track*` calls and a few extensibility hooks. It needs the least re-instrumentation. `TrackPageView` and the per-event metrics dictionaries are removed.
   - **The distro:** little classic API use, new services, or teams that want plain OpenTelemetry APIs. Custom events move to `ILogger` or `Meter`.
   - **Never both in one process, and never 2.x and 3.x packages mixed.** Remove the packages that 3.x drops, such as `DependencyCollector`, `PerfCounterCollector` and `Microsoft.Extensions.Logging.ApplicationInsights`. Check third-party sinks for 3.x support.
3. **Migrate the extensibility points.** The 2.x initializers and processors don't run in 3.x. Map each one:

| 2.x hook | Replacement |
|---|---|
| Initializer setting the cloud role | `service.name` resource attribute |
| Initializer adding a property to everything | `GlobalProperties` (3.x) or an enrichment processor |
| Initializer enriching requests | `BaseProcessor<Activity>`, `OnEnd` |
| Processor dropping probes | Filtering processor, or don't create the span |
| Enriching log entries | Log record processor |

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

   Register processors **before** the exporter; they run in registration order.
4. **Fix sampling deliberately.** Adaptive sampling is gone. Both paths default to five traces per second, and they don't support separate rates for requests and dependencies. Choose `SamplingRatio` or `TracesPerSecond` for the whole estate, or traces will fragment.
5. **Migrate in waves (5, 30, then the rest).** Per service, compare `ItemCount`-weighted request counts, the dependency map and custom-event names before and after. A build rule fails any project referencing both `Microsoft.ApplicationInsights` 3.x and `Microsoft.OpenTelemetry`.

**3. Key trade-offs**

- **SDK 3.x** gives the fastest migration and keeps dashboards built on `customEvents`. It is still the classic API shape, so a later move to the distro remains possible.
- **The distro** is Microsoft's recommended path for new apps and uses portable OpenTelemetry APIs. It costs more code change, and events and metrics land in different shapes.
- **Changes to the enrichment model** can move properties from each item to the resource. Check your KQL before you switch dashboards over.

#### Follow-up question and quick answer

> **Follow-up:** Could you clean up the duplicates with an ingestion-time transformation instead of a redeploy?
>
> **Quick answer:** Only as a stopgap. A transformation could drop rows from one SDK version, if the table supports it, but you still pay the app's CPU and network cost, and two samplers still make independent decisions. Remove the second pipeline from the process.

> 🔗 **Go deeper:** [Which SDK or distro](#sre-cheatsheet/h-which-sdk-or-distro) · [Getting it into Azure: the distros, SDK 3.x and direct OTLP](#sre-otel/h-getting-it-into-azure-the-distros-sdk-3-x-and-direct-otlp) · [Q961. Independent sampling ratios fragment payroll traces](#sa-m20/h-q961-independent-sampling-ratios-fragment-payroll-traces)

### Q966. Continuous profiling for a .NET 10 brokerage fleet

> **Scenario.** An online brokerage wants always-on continuous profiling of its .NET 10 services to catch CPU regressions. The options are the OpenTelemetry eBPF profiler while the Profiles signal is still alpha, Application Insights Profiler, or scheduled dotnet-trace sessions through dotnet-monitor. Which do you choose, and what overhead, data exposure and governance does each carry?

#### Architectural answer

**1. Root cause / core challenge**

The status claim checks out. The OpenTelemetry Profiles signal entered **public Alpha in March 2026** (the spec status page still lists the profiles protocol as "development"). The project says it should not be used for critical production workloads, and that production-ready backends have not yet emerged. Azure Monitor's native OTLP ingestion accepts traces, logs and metrics, not profiles.

The real problem is that the three options are not three versions of one tool:

- **eBPF profiler.** One privileged agent per node samples on-CPU stacks of every process, with no code change. The alpha added .NET 9 and 10 support. It needs Linux kernel 5.10 or later. Its README gives "1% CPU and 250MB memory" as upper limits seen in testing.
- **Application Insights Profiler.** This runs in-process. By default it starts a short session about once an hour at random, plus CPU and memory triggers at 80%. Learn says it adds **5–15% CPU and memory overhead while it runs**. For OpenTelemetry-based apps it ships as `Azure.Monitor.OpenTelemetry.Profiler`, which is **preview** and needs .NET 8 or later.
- **dotnet-monitor.** A sidecar reads EventPipe over the diagnostic port. EventPipe's sampler is a **thread-time** sampler. Learn removed dotnet-trace's old `cpu-sampling` profile name because it "sampled all threads regardless of their CPU usage". So a raw trace mixes waiting with burning CPU.

**How to prove which fits:** replay a known regression, such as a deliberately slow serialiser in a canary build, under load. See which tool finds it, at what overhead, and where the data lands.

**2. Production architectural fix**

1. **Production today: dotnet-monitor, in two modes.**
   - A collection rule on the `cpu-usage` counter captures a 30-second trace when CPU stays high.
   - A CronJob calls `GET /trace` on a sample of canary pods after every release, to build a baseline.

   dotnet-monitor has no time-based trigger, so the CronJob does the scheduling. Traces egress to a storage account the brokerage owns: in-region, behind a private endpoint, encrypted with its own key, with lifecycle deletion.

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
2. **Make regressions measurable.** In the pipeline, run `dotnet-trace report <file> topN` on the baseline and candidate traces. Fail the canary when a method's exclusive share grows past an agreed threshold, filtering to threads that are running rather than waiting.
3. **Application Insights Profiler on a subset.** Enable it on a few pods for request-level hot paths once the OpenTelemetry package is GA. If the Application Insights resource uses Private Link or customer-managed keys, Learn says **BYOS is required**. Without BYOS, traces sit in Microsoft-managed storage and are deleted after 15 days. Code Optimizations does not work with BYOS.
4. **eBPF profiler as a pilot.** Run it in the performance cluster only, with a self-hosted backend. Revisit it when Profiles reaches beta or stable and an Azure-supported backend exists.
5. **Governance for every option:**
   - The dotnet-monitor API requires an API key. Learn strongly advises against `--no-auth` in production.
   - Allow only the `CollectTrace` action. Dumps carry account data and secrets.
   - The eBPF DaemonSet needs root, so it needs a Pod Security exemption and its own node pool.
   - Log every capture: who, which pod, why.

**3. Key trade-offs**

| Option | Overhead | Data exposure | Governance |
|---|---|---|---|
| eBPF profiler | Lowest; whole node | Stack frames from every process on the node | A privileged agent, an alpha signal and no production backend |
| App Insights Profiler | 5–15% while sampling | Microsoft-managed storage unless BYOS | Preview package for OpenTelemetry apps |
| dotnet-monitor | Only during captures | Your storage; dumps are risky | You build the scheduling and the comparison |

Move to the eBPF profiler once the signal is stable: only it is truly always-on.

#### Follow-up question and quick answer

> **Follow-up:** Isn't `dotnet-trace collect-linux` in .NET 10 a true CPU profiler you could just schedule?
>
> **Quick answer:** It does use perf_events for kernel CPU sampling with native frames. But it needs root, a kernel of 6.4 or later with user_events, and it traces every process by default. That makes it a privileged break-glass tool for an engineer during an incident, not a scheduled job.

> 🔗 **Go deeper:** [Continuous profiling: where the code spends its time](#sre-pillars/h-continuous-profiling-where-the-code-spends-its-time) · [Q425. Card data and API keys in crash dumps](#sa-m09/h-q425-card-data-and-api-keys-in-crash-dumps)

## SLOs, burn-rate alerting and KQL correlation (Q967–Q973)

### Q967. From 40 static pages to multiwindow burn-rate alerts

> **Scenario.** A payments platform pages on-call 40 times a week from static "error rate above 1% for 5 minutes" alerts, yet missed a 0.5% failure that burned a month's error budget over three days. How do you redesign alerting around SLOs with multiwindow, multi-burn-rate rules, and what pages versus what opens a ticket?

#### Architectural answer

**1. Root cause / core challenge**

A static threshold measures how bad things are right now. It doesn't measure how fast the promise is being spent, so it fails both ways:

- **Too sensitive.** At night, five minutes may hold a few hundred payments, so a handful of failures crosses 1%. If card declines count as errors, a normal business outcome pages someone.
- **Too blind.** 0.5% never crosses 1%, however long it lasts.

**Do the arithmetic.** Spending 30 days of budget in 3 days is a **burn rate of 10**. A 0.5% failure rate at burn rate 10 means the allowed error rate is 0.05%, so the SLO is **99.95%**. Nothing in the alert knew that.

**How to prove it:** replay 30 days of `AppRequests`, weighted by `ItemCount`, against both rule sets. Count the pages each fires, and whether each catches the three-day leak.

**2. Production architectural fix**

1. **Fix the SLI first.**
   - Good events are payments that complete or are correctly declined.
   - Bad events are 5xx responses, timeouts and outcomes stuck past their deadline.
   - Exclude health probes and client errors that are correct behaviour.
2. **Adopt the SRE workbook's three rules** for a 30-day window. The short window is 1/12 of the long one.

| Response | Long / short window | Burn rate | Error rate at 99.95% | Budget spent when it fires |
|---|---|---|---|---|
| Page | 1 h / 5 m | 14.4 | 0.72% | 2% |
| Page | 6 h / 30 m | 6 | 0.30% | 5% |
| Ticket | 3 d / 6 h | 1 | 0.05% | 10% |

   **Replaying the incident:** at 0.5%, the fast page stays quiet. The 6-hour window passes 0.30% after 6 h × 6/10 = **3.6 hours**, so the slow page fires with about 5% of the budget spent, not 100%. Requiring both windows stops a five-minute blip from paging and lets the alert reset quickly after a fix.
3. **Implement it where the data is.** A log search alert on the request table for the two paging rules:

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
   - Log alert queries accept `ago()` only with timespan literals.
   - A rule scans at most two days.

   So the 3-day ticket rule runs as a Prometheus recording and alert rule on Azure Monitor managed service for Prometheus, fed by the OpenTelemetry request metrics. Azure Monitor's native SLIs, with fast and slow burn-rate alerts on service groups, have been in public preview since April 2026. Pilot them, but don't page from a preview yet.
4. **Decide what pages and what opens a ticket:**
   - **Page:** only the two burn-rate rules on customer-facing SLOs, plus a few "can't measure" alerts, such as telemetry stopping.
   - **Ticket:** the 3-day burn-rate rule; cause signals such as CPU, queue depth and pod restarts; certificates near expiry.
   - **Dashboards only:** everything else.
5. **Guardrails:**
   - Every page names an owner and a runbook.
   - A weekly review demotes any rule that is non-actionable twice.

**3. Key trade-offs**

- **Slower detection of small leaks.** A 0.5% leak pages after hours, not minutes. That's the point: it costs 5% of the budget, not sleep.
- **SLI work up front.** Agreeing which declines are good events takes product and risk teams time.
- **Two alerting stacks** until native SLIs reach GA.
- **Very low traffic breaks percentages.** Add minimum event counts or synthetic traffic (see Q968).
- **Keep a static alert** only where cost isn't proportional to request count, such as a settlement file missing its cut-off.

#### Follow-up question and quick answer

> **Follow-up:** The leak hit only one card scheme, 3% of traffic, failing at 15%. Overall that is 0.45%. Would your rules catch it?
>
> **Quick answer:** Overall it burns at 9, so the 6-hour page fires within roughly four hours. To find it faster, add per-slice SLIs for the few slices you can act on, such as card scheme or acquirer. Alert on their burn rate with a minimum event count, so a small slice can't page on two failures.

> 🔗 **Go deeper:** [Multiple burn rates: page fast, page slow, ticket the leak](#sre-burn-rate/h-multiple-burn-rates-page-fast-page-slow-ticket-the-leak) · [Alert hygiene: actionable, runbook, owner](#sre-burn-rate/h-alert-hygiene-actionable-runbook-owner)

### Q968. Low-traffic customs API trips its burn-rate page

> **Scenario.** A customs-filing API handles about 300 requests an hour overnight, so two failed requests trip its 99.9% burn-rate page, and on-call has quietly muted it. How do you set SLOs and alerting for low-traffic services, using synthetic traffic, minimum event counts or longer windows, without going blind?

#### Architectural answer

**1. Root cause / core challenge**

Percentages need volume.

- **The short window.** At 300 requests an hour, the 5-minute window holds about 25 requests. One failure is 4%, which is a burn rate of 40 against a 0.1% budget.
- **The long window.** A correct 1-hour fast-burn rule needs 14.4 × 0.1% = 1.44% of 300, which is **five failures in the hour**. Two failures should not page.

**If two failures page, the rule is broken.** Usually the windows are joined with OR, or the long window is missing. Fix that first.

**The deeper point.** Even the correct rule pages on five failures, and one filer's retry loop can produce five failures. The SRE workbook says this directly: at very low traffic, a single failure "would page immediately".

**The worst outcome has already happened.** A muted page means there is no paging at all for a service with legal filing deadlines.

**How to prove it:**

1. Export the rule definition and check how the windows combine.
2. Replay a month of overnight data and count the pages.
3. For each page, count the distinct filers and the error codes involved.

**2. Production architectural fix**

1. **Unmute, with a temporary floor.** Until the new rules ship, require at least five failures in the hour from at least two filers.
2. **Fix the SLI.**
   - Count server errors and timeouts only.
   - A rejected declaration is a correct answer, not a failure.
   - Measure per filing, not per HTTP attempt. If the client SDK retries and the filing succeeds, it is a good event. The workbook calls this a product change: more requests are needed before one incident counts as a failure.
3. **Add synthetic traffic that does real work.**
   - Run a scheduled job, for example a Container Apps job, every minute. It submits a dry-run filing for a sandbox trader through the same edge and API path. Each run must exercise the database and the customs-authority adapter in stub mode.
   - Tag the probe requests, using the `SyntheticSource` column or a header, so they form a **separate probe SLI**. Never mix them into the real-user budget, or the probes dilute real failures.
   - Application Insights standard availability tests can add an edge-to-API check. The default is every five minutes from five locations, roughly one a minute, but they only check one URL.
4. **Gate pages on evidence, not ratios:**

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

   A second rule pages if the probe fails from three of five locations in two consecutive runs.
5. **Lengthen windows for the slow rules.** Keep the 6-hour page but require at least 10 failures. The ticket rule uses a 2-day window, the longest a log alert scans. Or switch the SLI to the last 1,000 filings, so each evaluation always covers enough volume.
6. **Group where it's honest.** The filing API, the status API and the document upload API can share one "trader filing" SLO. To a trader, they are one journey.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Synthetic probes | Constant signal and a page in minutes | Runs every minute; tests one path; needs a sandbox trader |
| Minimum event counts | Removes two-failure pages | A total outage at 3 a.m. with almost no traffic still needs the probe to page |
| Longer windows | Fewer false pages | Slower detection; budget spent before you know |
| Grouped SLO | Enough volume | One noisy member hides another's slow leak |

Lower the SLO instead only if the business truly tolerates more failure overnight. If so, write that down as a separate SLO, not a muted alert.

#### Follow-up question and quick answer

> **Follow-up:** The probe passes all night, but real filers from one software vendor fail with 500s. Who finds out?
>
> **Quick answer:** The real-user rule does. Five failures from two filers pages, and a single vendor's systematic failures open a ticket through a per-vendor slice with its own minimum count. The probe proves the path works. Only real traffic proves it works for everyone.

> 🔗 **Go deeper:** [Low-traffic services](#sre-burn-rate/h-low-traffic-services) · [Q25. How do you set and alert on SLOs for low-traffic services?](#sre-interview-tier2/h-q25-how-do-you-set-and-alert-on-slos-for-low-traffic-services)

### Q969. Checkout SLO green while the edge and clients failed

> **Scenario.** An online grocer's checkout SLO dashboard showed 99.97% on an evening when the support line was flooded: the SLI counted only requests that reached the API, while Front Door returned 5xx errors and mobile clients timed out first. Where should the SLI be measured, and how do you reconcile the server, edge and client views?

#### Architectural answer

**1. Root cause / core challenge**

A server-side SLI counts only the requests that arrived. Three kinds of failure never reach it, or reach it looking like successes:

1. **Front Door's own errors.** If the origin timed out, Learn's access-log reference records `HttpStatusCode` as **0**. The shopper got a 504, and the API logged nothing, or a 200 much later.
2. **Shoppers who gave up first.** If the mobile app's timeout is shorter than Front Door's origin response timeout, the client gives up first. Front Door's default is 30 seconds (configurable from 16 to 240). Front Door logs **499** (client closed the connection), and the API finishes with a 200 that counts as good.
3. **Requests that never reach the edge:** DNS failures, TLS failures, or a mobile network dropping the request.

So 99.97% was true, but only of requests that reached the API.

**How to prove it:** count the same five minutes at three points: app attempts, Front Door's `FrontDoorAccessLog` (in `AzureDiagnostics`) and `AppRequests`. Then classify the edge records by `HttpStatusCode` and `ErrorInfo`, such as `OriginTimeout` and `OriginConnectionError`.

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

1. **Make the edge the SLO of record.** It is the closest point you control that sees every request with complete logs. A request is a good event only if all of these hold:
   - the status is 2xx or an expected 4xx;
   - the status is not 0, 5xx or 499;
   - `TimeTaken` is under the latency threshold.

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

   Count a 499 as bad only when `TimeTaken` exceeded the app's own timeout. Otherwise a shopper leaving the page would spend budget.
2. **Keep the server SLI as an internal SLO** for the checkout team, and use it to attribute failures. Use the Front Door metrics `Percentage5XX` and `OriginHealthPercentage` for fast detection.
3. **Add client telemetry:**
   - The web app uses the Application Insights JavaScript SDK.
   - For mobile apps, App Center Analytics ends on **31 March 2027**. Learn's migration guide (preview) uses community OpenTelemetry Android and iOS SDKs that export OTLP to a gateway you run, either an OpenTelemetry Collector or API Management. Microsoft supports the data only once it reaches Azure Monitor.

   Treat the client view as a **diagnostic SLI** and gap detector, not the budget: it is sampled, delayed and skewed by network.
4. **Join the views per request.** Front Door sends the `X-Azure-Ref` tracking reference to the origin and the client. Record it in API spans and client telemetry, so one failed checkout can be followed across all three logs.
5. **Fix the timeout ordering.** The client timeout should be longer than the edge timeout, and the edge timeout longer than the server's own deadline. The API should cancel work it can no longer deliver, so no 200 arrives after the shopper has left.
6. **Run a daily reconciliation report:**
   - client attempts minus edge requests gives the "never reached" count;
   - edge requests minus API requests gives the "edge or origin failure" count.

   Alert if either gap grows.

**3. Key trade-offs**

- **Edge logs cost money.** Access logs are off by default, and every request is a record. Filter to the routes that matter.
- **Client SLIs** include shoppers' bad Wi-Fi. They are good for trends, but weak as a contract.
- **Including 499s** needs a careful rule, or impatience becomes "unavailability".
- **The stricter SLI** will show worse numbers on bad nights. Agree the new baseline with leadership before switching.

#### Follow-up question and quick answer

> **Follow-up:** Front Door itself had a regional issue and logged nothing for some requests. What catches that?
>
> **Quick answer:** Only something outside it. The client telemetry shows the gap between attempts and edge requests, and synthetic tests from several locations fail. That is why the client view stays as the coverage check even though the SLO is measured at the edge.

> 🔗 **Go deeper:** [Where you measure decides what you can see](#sre-slos/h-where-you-measure-decides-what-you-can-see) · [Q159. Slow mobile uploads time out at the edge](#sa-m04/h-q159-slow-mobile-uploads-time-out-at-the-edge)

### Q970. KQL proves timeouts come from two un-upgraded nodes

> **Scenario.** A parcel carrier's tracking API on AKS shows 2% database timeouts at peak, which dashboards average away. Walk me through the KQL you would write, from failed dependencies by role instance, through a join with Container Insights inventory, to proving every failure comes from pods on two nodes that a half-finished node-image upgrade missed.

#### Architectural answer

**1. Root cause / core challenge**

Averages hide shape. 2% across 40 pods can mean every pod failing a little, or six pods failing a lot; only the second points at infrastructure. Nothing in the telemetry named the node, so dashboards couldn't show it.

**Three sources make the chain:**

- **`AppDependencies`** records each call. Its `AppRoleInstance` comes from the OpenTelemetry resource attribute `service.instance.id`. By default that is the machine name, which in a pod is usually the pod name.
- **`KubePodInventory`** maps the pod `Name` to its node, in the `Computer` column.
- **`KubeNodeInventory`** holds each node's `Labels`, including `kubernetes.azure.com/node-image-version`.

**The claim to prove:** every failure comes from pods on two nodes whose image differs from the rest of the pool. It must hold at the same time, for the same code version and against the same database.

**2. Production architectural fix**

```mermaid
flowchart TB
  A["AppDependencies<br/>failures by AppRoleInstance"] --> B["KubePodInventory<br/>pod to node"]
  B --> C["KubeNodeInventory<br/>node to image version"]
  C --> D{"All failures on<br/>the old image?"}
  D -->|"yes"| E["Cordon and drain<br/>the two nodes"]
  E --> F["Failure rate drops<br/>proves causation"]
  D -->|"no"| G["Split by zone, version<br/>or database target"]
```

**Step 1. Failures by instance.** Weight every count by `ItemCount`, because sampling is on.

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

**Step 2. Read the result before believing it:**

- **Unmatched rows.** An empty `Node` means `AppRoleInstance` isn't the pod name. Fix the attribute; don't guess.
- **The expected shape** (illustrative): two nodes on the older image with failure rates near 25%; every other node near 0%; the same `AppVersion` everywhere.
- **The arithmetic.** If those two nodes carry 8% of the calls at 25% failure, that alone gives the fleet-wide 2%.

**Step 3. Rule out the obvious alternatives:**

- Split by zone label and by `Target`: a single zone or a single database replica would be a different story.
- Run `make-series` of failures per node. The failures should start when the upgrade stalled, not at the last deployment.
- Pods rescheduled off a bad node should stop failing.

**Step 4. Confirm the upgrade state:**

```shell
kubectl get nodes -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{.metadata.labels.kubernetes\.azure\.com\/node-image-version}{"\n"}{end}'
az aks nodepool show -g rg-track --cluster-name aks-track -n apps --query nodeImageVersion
```

The Activity log shows the failed or cancelled upgrade.

**Step 5. Capture the mechanism, then intervene:**

- On one bad node, run `kubectl debug node/<node>` and capture TCP retransmits and socket state towards the database port. Diff the two images' release notes.
- Then cordon and drain both nodes. The failure rate falling to baseline within minutes is the causal proof.

**Finish the job:** rerun `az aks nodepool upgrade --node-image-only`, and find out why it stalled; a blocking PodDisruptionBudget is the usual suspect.

**Guardrails:**

- Add `k8s.node.name` as a resource attribute, so future triage skips the join.
- Alert when a node pool runs more than one image version for over 24 hours.
- Split dashboards by node, not just service.
- Move to the `NodeImage` auto-upgrade channel with a maintenance window.

**3. Key trade-offs**

- **Inventory tables are snapshots.** `arg_max` can misplace a pod that moved mid-window; narrow the window or join on time buckets.
- **Draining two nodes** removes peak capacity; scale out first.
- **With managed Prometheus and node labels,** the same split is one PromQL query.

#### Follow-up question and quick answer

> **Follow-up:** What if the join shows failures spread evenly across all nodes, but only at peak?
>
> **Quick answer:** Then the node isn't the cause. Look at shared limits that scale with load: connection pool waits, SNAT ports on the egress path, or database vCore saturation. Split by `Target` and pool-wait metrics instead.

> 🔗 **Go deeper:** [Joins: the kinds and the traps](#sre-kql/h-joins-the-kinds-and-the-traps) · [G. Kubernetes and platform](#sre-cheatsheet/h-g-kubernetes-and-platform) · [Q61. Crash-looping pods stall a node image upgrade](#sa-m02/h-q61-crash-looping-pods-stall-a-node-image-upgrade)

### Q971. Late-ingesting agent misleads the incident timeline

> **Scenario.** A sports-betting operator's incident timeline, built from Log Analytics, showed errors starting four minutes after a deployment, so the release was rolled back, which changed nothing; one node's agent had been ingesting logs late. Walk me through building a trustworthy incident timeline in KQL with TimeGenerated, `ingestion_time()` and cross-checks between sources.

#### Architectural answer

**1. Root cause / core challenge**

Every Log Analytics row carries two clocks:

- `TimeGenerated` is when the source says the event happened. For `ContainerLogV2` it is the timestamp of the log line itself.
- `ingestion_time()` is when it became queryable; `_TimeReceived` is when the endpoint received it.

The bridge took `min(TimeGenerated)` over the errors visible **at that moment**, but one node's Container Insights agent was backlogged. Illustratively: the deploy finished at 20:14, and at 20:31 the earliest visible error was from 20:18, "four minutes after". The lagging node's rows landed at 20:40 carrying `TimeGenerated` values from 20:06, **before** the deploy. The timeline was a snapshot of incomplete data.

Three more traps produce the same mistake:

- **Sources that don't set `TimeGenerated`.** Learn says Azure Monitor then uses `_TimeReceived`, so a late arrival moves the event later. Values more than two days old or a day in the future are also replaced with the receive time.
- **Clock skew.** `TimeGenerated` is only as good as the clock that stamped it.
- **Slow markers.** If "the deploy happened at" comes from the Activity log, Learn says that log takes 3 to 20 minutes to arrive. Front Door's resource logs take 3 to 10.

Learn puts average ingestion latency under 10 seconds, so minutes of lag is an agent problem.

**How to prove it:** replay the query as it looked when the bridge ran it, and measure the lag per source.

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

Expect one node with `FirstEvent` before the deploy, an empty `FirstKnownAtAsOf` and minutes of lag. Application Insights rows from pods on that node are the independent witness: they bypass the node agent, so they show failures from 20:06.

**2. Production architectural fix**

1. **In the incident:** rebuild the timeline with the lag columns, and follow the earliest real event, not the deploy. Once the release is cleared, roll it forward again.
2. **Timeline rules.** Every entry in the scribe's timeline records its event time, its source and when it became visible. Nobody concludes "X started after Y" until each source has **settled**: its newest `ingestion_time()` is past the end of the window plus that source's p95 lag. Save the query as a function.
3. **Anchor changes to authoritative clocks.** The pipeline writes its own deploy start and end events, for example as an Application Insights annotation or a custom event. Cross-check them against `KubeEvents` for the rollout. The Activity log is the audit trail, not the clock.
4. **Fix the late agent.** Check its pod's limits, restarts and the node's log volume; cut noise with a DCR transformation. For custom text logs, parse the event's own timestamp into `TimeGenerated`.
5. **Guardrails:**
   - A freshness alert per node on ingestion lag. Use the pattern Learn recommends: filter on `ingestion_time()` over the last few minutes, plus a wider `TimeGenerated` range.
   - An absence alert for nodes that stop sending altogether.
   - Dashboards that shade the newest few minutes.
   - A "data as of" field in the incident template.

Keep the post-mortem blameless: the bridge reasoned correctly from data the system never marked as incomplete.

**3. Key trade-offs**

- **A settle gate slows the first conclusion** by a few minutes. That is cheaper than rolling back the wrong release.
- **Lag columns and unions across tables cost query time.** Keep them in saved functions scoped to the incident window.
- **Higher agent limits cost node capacity.** Reducing the log volume is often the better lever.

#### Follow-up question and quick answer

> **Follow-up:** Your log alerts evaluate on TimeGenerated. Did the late rows slip past the alerts too?
>
> **Quick answer:** Almost certainly. A row that arrives after its window has been evaluated is never counted by that rule. Either delay the evaluation by the measured p95 lag, or filter detection queries on `ingestion_time()` over the last N minutes with a wider `TimeGenerated` range, so late rows are counted when they land.

> 🔗 **Go deeper:** [The forensics funnel](#sre-kql/h-the-forensics-funnel) · [Template 2: incident timeline (the Scribe's document)](#sre-incident-command/h-template-2-incident-timeline-the-scribe-s-document) · [Data collection rules and the Azure Monitor Agent](#sre-azure-monitor/h-data-collection-rules-and-the-azure-monitor-agent)

### Q972. Trace breaks at the Service Bus queue

> **Scenario.** A motor-claims platform's end-to-end transaction view in Application Insights stops at a Service Bus queue: the worker's spans start new operation IDs, so a failed claim cannot be traced from portal to worker. Walk me through finding the break with KQL, what you expect in the message properties, and how you fix propagation.

#### Architectural answer

**1. Root cause / core challenge**

A trace crosses a queue only if the producer **writes** the context into the message and the consumer **reads it back** and makes it the parent of its work. Service Bus defines the carrier: the `Diagnostic-Id` application property, whose value Learn describes in W3C `traceparent` format (`00-<trace-id>-<span-id>-<flags>`). The trace ID in it should equal the portal request's `OperationId`.

There are only two places the chain can break:

- **The producer doesn't inject.** Azure SDK messaging tracing is still **experimental**. The Azure.Core docs say messaging libraries need the `Azure.Experimental.EnableActivitySource` switch, and the `Azure.*` sources must be registered with the tracer. A service moved to OpenTelemetry without both can send messages that carry no `Diagnostic-Id`.
- **The consumer doesn't extract.** Learn notes the SDK instruments processing only when you use `ServiceBusProcessor.ProcessMessageAsync`. A hand-written `ReceiveMessagesAsync` loop that starts its own `Activity` creates a new root for every message, which is exactly "new operation IDs".

**Find the break by business key**, not by trace:

```kusto
// shape only - check property names in your workspace
let claim = "CLM-118842";
union AppRequests, AppDependencies, AppExceptions
| where TimeGenerated > ago(2d)
| where tostring(Properties["claim.id"]) == claim
| project TimeGenerated, AppRoleName, Type, Name, OperationId, Id, ParentId
| order by TimeGenerated asc
```

Portal, API and send rows share one `OperationId`; the worker's rows have another. Look at the worker's first row:

- **Empty `ParentId`, or one equal to its own `OperationId`, under a custom name such as `ProcessClaim`:** the custom loop never extracted the context.
- **Named `ServiceBusProcessor.ProcessMessage` but still a new trace:** inspect the message, because the producer side is the suspect.

Count new-root worker requests per `Name`: 100% on one name is a code path, not bad luck.

**Check the message itself.** Peek one in Service Bus Explorer in the portal:

- **`Diagnostic-Id` is present** and its trace ID matches the portal's `OperationId`: the producer is fine, so fix the consumer.
- **It is absent:** fix the producer.
- **There's an old-style value, or the worker still uses `Microsoft.Azure.ServiceBus`:** that library was retired on 2026-09-30, so migrate it anyway.

**2. Production architectural fix**

1. **Unblock on-call today.** Save the business-key query as a function, so a failed claim can be followed across the break while the fix ships.
2. **Producer:** register `AddSource("Azure.*")`, enable the messaging switch through `AppContext`, the project file or `AZURE_EXPERIMENTAL_ENABLE_ACTIVITY_SOURCE`, and confirm by peeking a new message. An outbox relay must store `traceparent` with the outbox row and restore it before sending.
3. **Consumer:** move to `ServiceBusProcessor`, which instruments `ServiceBusProcessor.ProcessMessage` for you. Where a batch loop has to stay, extract the context yourself:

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

   One message to one unit of work is a parent-child relationship. When one operation handles many messages, use span **links** instead.
4. **Guardrails:**
   - A propagation contract test in CI: send a message, and assert the consumer's span has the same trace ID.
   - An alert on the orphan rate per consumer.
   - Dead-letter tooling that reads `Diagnostic-Id`, so a dead-lettered claim still links back to its trace.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| `ServiceBusProcessor` | Tracing, lock renewal and concurrency built in | Less control than a custom loop |
| Manual extract in a loop | Works with batching | Every team must get it right; test it |
| Parent vs link | Parent gives one waterfall; links fit batches | Linked traces need a join query |
| Experimental SDK tracing | Automatic context on every message | Span shapes may change between versions; pin and test them |

#### Follow-up question and quick answer

> **Follow-up:** The worker waits up to six hours for a repair-shop slot before processing. Do you still want one trace from portal to worker?
>
> **Quick answer:** Then I'd link rather than parent. A six-hour child span distorts trace durations and the waterfall. The consumer starts a new trace with a link to the message's context and records the queue time as an attribute, and the business-key query stitches the story together.

> 🔗 **Go deeper:** [Azure Service Bus: Diagnostic-Id and traceparent in application properties](#sre-async-tracing/h-azure-service-bus-diagnostic-id-and-traceparent-in-application-properties) · [Runbook: "the trace stops at the queue"](#sre-async-tracing/h-runbook-the-trace-stops-at-the-queue) · [KQL 2: the orphan rate per consumer service](#sre-async-tracing/h-kql-2-the-orphan-rate-per-consumer-service)

### Q973. Stale upload route after partial failover

> **Scenario.** After a partial regional failover, 6% of an education SaaS's users get 404s when uploading coursework. Walk me through correlating Front Door access logs with Application Insights across two regional workspaces in KQL, and proving that one routing rule still sends upload paths to the drained region's origin group.

#### Architectural answer

**1. Root cause / core challenge**

Front Door matches the **most specific path**, so `/api/coursework/uploads/*` beats `/*`. Each route points at one origin group, and a rule set can override it. The failover runbook moved the catch-all route to UK West, but nobody touched a dedicated upload route with its own origin group.

UK South was drained by removing the app's routes from its gateway. The gateway still answered the health probe on `/healthz` with 200, so Front Door kept sending uploads to it, and it returned its default 404. The 6% are, illustratively, the users who uploaded in the window.

**How to prove it:** Learn says `X-Azure-Ref` carries each request's tracking reference to the client **and the origin**, so the app can record it. Join the edge to both regional workspaces on it:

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

`ReachedApp = 0` proves the 404 came from the drained gateway, not from the app. Three checks close the case:

- `az afd route show` names the upload route's origin group.
- The Activity log shows that the failover change touched only the other origin group.
- `FrontDoorHealthProbeLog` records only **failed** probes. Its silence for that origin is the evidence that Front Door considered it healthy.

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

*The probe tests the gateway, not the route's real backend, so the drained origin stays "healthy".*

**2. Production architectural fix**

1. **Mitigate:** add the UK West origin to `og-uploads` and disable the UK South one, for example with `az afd origin update --enabled-state Disabled` (shape only). Re-run the query until `Origin` flips, then tell affected users to retry.
2. **Make failover a single change.** Every origin group holds both regions; one IaC parameter, such as `activeRegion`, renders their priorities for every group. The runbook lists every route **and** every rule-set route override.
3. **Probes that reflect the route.** Each origin group probes a path served by its own backend, such as `/api/coursework/healthz`. When the app is removed, the probe fails and Front Door stops sending traffic there.
4. **Guardrails:**
   - **Post-failover verification:** the query must show zero requests to drained origins on any route within 15 minutes.
   - **A CI policy test** that fails if any route's origin group has origins in only one region.
   - **Log alerts on 404s per route.** The `Percentage4XX` metric has no route dimension, so this has to come from the access logs.
   - **App telemetry:** record `X-Azure-Ref` on every request span with a small middleware, so the join always works.

**3. Key trade-offs**

- **Route-specific probes catch this failure,** but a probe that checks too many dependencies can mark every origin unhealthy at once. Probe the route's own service only.
- **Two-region origin groups everywhere** cost some idle capacity in the standby region, and the rendering logic must be tested.
- **Queries across workspaces** are slower and need read access to both workspaces. Learn allows up to 100 workspaces per query. Centralising Front Door logs in one workspace keeps the join simple.

#### Follow-up question and quick answer

> **Follow-up:** Why didn't the 4xx alert page anyone? It's set at 5%.
>
> **Quick answer:** Uploads are a small share of requests, so even 100% failure on one route barely moves the endpoint-wide 4xx percentage. Alert per route, or per user journey, from the access logs. A synthetic upload is the cheapest detector.

> 🔗 **Go deeper:** [Front Door: origin group with health probes](#sd-multi-region/h-front-door-origin-group-with-health-probes) · [Failover and failback: runbooks, split brain, and who presses the button](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button) · [Q971. Late-ingesting agent misleads the incident timeline](#sa-m20/h-q971-late-ingesting-agent-misleads-the-incident-timeline)

## Live debugging: crash, hang and memory dumps (Q974–Q981)

### Q974. Crash dump from .NET 10 pods restarting on AKS

> **Scenario.** A pensions administrator's .NET 10 API pods on AKS restart several times a day; the container log ends in a repeating stack trace, and Application Insights records nothing. Walk me through capturing a crash dump, getting it out of the container, analysing it with LLDB and SOS or dotnet-dump, and confirming the cause.

#### Architectural answer

**1. Root cause / core challenge**

A repeating stack trace plus silence in Application Insights is the signature of a **stack overflow**. Learn shows the runtime writing `Stack overflow.` to stderr, then the same frame over and over. A `StackOverflowException` **can't be caught** and the process is terminated, so no handler runs and no exporter flushes.

First, confirm what you already have:

- `kubectl logs <pod> --previous` gives the dead container's stderr.
- `kubectl describe pod` shows `Last State: Terminated` with reason `Error` rather than `OOMKilled`, and an exit code above 128, which means it ended by a signal.

The log names the method that recursed, for example `SchemeRulesResolver.Resolve`, but **not** which data made it recurse forever. The dump holds that.

**2. Production architectural fix**

1. **Capture on the next crash.** Add the runtime's crash-dump settings to the Deployment:
   - `DOTNET_DbgEnableMiniDump=1`.
   - `DOTNET_DbgMiniDumpType=2`, a Heap dump. This is the default type, and it includes heap objects.
   - `DOTNET_DbgMiniDumpName=/dumps/%e-%h-%p-%t.dmp`. Here `%h` is the host name, which is the pod name.
   - `DOTNET_EnableCrashReport=1`, which writes a JSON crash report next to the dump (Linux only).
   - `DOTNET_CreateDumpDiagnostics=1` on the first run.

   `createdump` uses `ptrace`, so seccomp or Yama level 2 or 3 can block it. Prove capture in staging.
2. **Give `/dumps` somewhere to live,** sized for a dump about as big as the process.
   - **`emptyDir` with a `sizeLimit`:** Kubernetes keeps pod volumes across **container** restarts, and a crash loop is exactly that. The dump is lost if the pod is deleted.
   - **Azure Files in a locked-down storage account:** survives rescheduling; needs RBAC, a private endpoint and short retention.
3. **Get it out, or don't.** A chiseled image has no shell or tools, and `kubectl cp` needs `tar` inside the container. Instead, attach an ephemeral container that shares the app's process namespace:
   - Run `kubectl debug -it pod/<pod> --image=mcr.microsoft.com/dotnet/sdk:10.0 --target=api --profile=general` (shape only).
   - Read the dump through `/proc/<pid>/root/dumps`, and analyse it in place with dotnet-dump, so personal data never leaves the cluster.
   - Otherwise, download it to an analysis VM with the same architecture and distro, as Learn requires for `dotnet-dump analyze`.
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

   dotnet-dump shows managed frames only; use LLDB when native frames matter.
5. **Confirm before you change code.** Suppose `dumpobj` shows schemes 4471 and 4472 each listing the other as parent (illustrative). Confirm the cycle in the database, then replay a request for 4471 in staging: it must crash the same way. Only then fix:
   - Quarantine the cyclic rows.
   - Replace the recursion with an iterative walk that keeps a visited set and a depth limit.
   - Call `RuntimeHelpers.EnsureSufficientExecutionStack()` in any recursion that remains, so it throws a catchable `InsufficientExecutionStackException` instead of killing the process.
   - Add a cycle check, such as a recursive CTE, to the import's validation.
6. **Guardrails:**
   - Leave dump capture on permanently, with a retention policy and access control.
   - Alert on container restarts by reason and exit code.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Heap dump | Object state, so you can see the data | Large files full of members' personal data |
| Mini dump | All stacks, small, less personal data | No heap objects; may not show which data |
| `emptyDir` | No storage to manage | Lost when the pod is deleted |
| Azure Files | Survives rescheduling | Another store to secure and expire |
| Analyse in cluster | Data never leaves | An SDK image in a production namespace |

#### Follow-up question and quick answer

> **Follow-up:** Couldn't dotnet-monitor in a sidecar have captured this automatically?
>
> **Quick answer:** Not this one. dotnet-monitor's collection rules act on a live process through its diagnostic port, and a stack overflow ends the process at once. Only the runtime's own `createdump` path still runs. Keep dotnet-monitor for hangs, leaks and CPU.

> 🔗 **Go deeper:** [Q428. OOMKilled with a small managed heap](#sa-m09/h-q428-oomkilled-with-a-small-managed-heap) · [Q425. Card data and API keys in crash dumps](#sa-m09/h-q425-card-data-and-api-keys-in-crash-dumps) · [Chiseled and distroless images](#k8s-containers/h-chiseled-and-distroless-images)

### Q975. Vendor native DLL access violation and ownership

> **Scenario.** A manufacturer's .NET Framework 4.8 warehouse service on Azure VMs crashes nightly with an access violation inside a vendor's native label-printing DLL, and the vendor blames the managed code. Walk me through capturing the crash with ProcDump, analysing it in WinDbg with SOS, and producing evidence that settles who owns the bug.

#### Architectural answer

**1. Root cause / core challenge**

An access violation (0xC0000005) **inside** a DLL says where the CPU tripped, not who caused it. Three families of cause look identical in the event log:

- **The managed side broke the interop contract:** a wrong length or buffer size; a wrong `CharSet`, calling convention or packing in the P/Invoke signature; a managed array the DLL uses after the call while the GC moves it; or a callback delegate that was garbage-collected, which Learn's `callbackOnCollectedDelegate` page describes as random, load-dependent access violations.
- **The vendor's code corrupts its own memory,** for example by overrunning a buffer it allocated itself.
- **Nobody wrote down the contract,** typically thread safety. A nightly batch that prints labels in parallel is the classic trigger.

Since .NET Framework 4, corrupted-state exceptions such as access violations are **not delivered to managed `catch` blocks** by default, so the service dies without useful logs.

**2. Production architectural fix**

1. **Capture.** Run two collectors on each VM:
   - **WER LocalDumps, always on:** under `HKLM\SOFTWARE\Microsoft\Windows\Windows Error Reporting\LocalDumps\Warehouse.Service.exe`, set `DumpType=2` (full), a `DumpFolder` on a data disk with tight ACLs, and a `DumpCount`.
   - **ProcDump for the nightly window:** `procdump -accepteula -ma -e -n 3 -w Warehouse.Service.exe D:\dumps`. Here `-e` writes a dump on an **unhandled** exception and `-w` waits for the process to start. Avoid `-e 1`: every managed `NullReferenceException` begins as a first-chance access violation.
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

   `!analyze -v`, `.ecxr` and `kv` give the faulting frame, such as `LabelVendor!EncodeGs1+0x5e`; `lmvm` pins the DLL version; `!address` says whether the bad address is freed, heap, stack or image; `!clrstack -a` shows the P/Invoke caller's arguments; `!gcwhere` says whether a pointer lies in the GC heap; `~*kb` shows other threads inside the DLL.
3. **Turn the findings into ownership:**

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

*Each question is answered by a command or an experiment, not by opinion.*

4. **Sharpen the evidence on one VM.**
   - **Full page heap:** run `gflags /p /enable Warehouse.Service.exe /full`. It places an inaccessible page after each allocation, so the crash moves to the **first** out-of-bounds write. It costs a lot of memory and takes effect only after a restart.
   - **The MDA:** enable `callbackOnCollectedDelegate` there. It keeps the last 1,000 thunks alive by default and turns a call on a collected delegate into a report naming its type.
5. **Settle it.** In this illustrative case, page heap stopped the process in `EncodeGs1` as it wrote one byte past a 64-byte buffer **it had allocated itself**, for a 65-character GS1 string that the managed side passed with the correct length. A 30-line C++ harness reproduced the crash with no CLR in the process. Send the vendor the evidence pack:
   - The harness and its inputs.
   - The DLL version and the faulting offset.
   - The dump, under NDA: it contains customer addresses.
6. **Contain it while you wait.**
   - Validate input lengths before each call.
   - Move the DLL into a small out-of-process print host, so a native crash costs one label, not the nightly run.
   - Add the harness, with fuzzed label data, to CI for every vendor release.

**3. Key trade-offs**

- **Full dumps settle arguments,** but they carry personal data. Restrict who can read them and expire them quickly.
- **Page heap and MDAs slow the process and use a lot of memory.** Run them on one VM, never the whole fleet.
- **An out-of-process host adds an IPC hop and another process to deploy,** but it turns crashes of the service into failed print jobs.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add `HandleProcessCorruptedStateExceptions` and catch the access violation, so the service keeps running?
>
> **Quick answer:** Because the process state is already corrupt: the overrun may have damaged other heap blocks, and you'd keep printing on top of them. Learn advises against running in that state. Isolate the DLL in its own process and let that process die cleanly.

> 🔗 **Go deeper:** [Q433. A blocked finaliser behind a native driver](#sa-m09/h-q433-a-blocked-finaliser-behind-a-native-driver) · [Q425. Card data and API keys in crash dumps](#sa-m09/h-q425-card-data-and-api-keys-in-crash-dumps) · [Contributing factors, not a root cause](#sre-postmortems-chaos/h-contributing-factors-not-a-root-cause)

### Q976. Weekly hang with an empty sync-block table

> **Scenario.** A tax-filing portal on Windows App Service hangs about once a week, just after a restart under load: CPU sits near zero, and a hang dump's sync-block table shows no lock owners. Walk me through the dump analysis: what do you look for when the lock table is empty, and what do you expect to find?

#### Architectural answer

**1. Root cause / core challenge**

An empty sync-block table proves less than it seems. With no arguments, `syncblk` lists only sync blocks that a thread **owns**, which means `lock` and `Monitor.Enter` holders. Most hangs in a modern .NET app wait on something else:

- **Task waits.** `.Result`, `.Wait()` and `GetAwaiter().GetResult()` park the thread on an event. It owns no monitor while it waits.
- **Type initialisers.** Learn says a static constructor runs "in a locked region based on the specific type", the runtime's own lock rather than a sync block, and warns that waiting on tasks inside one risks deadlock.
- **Kernel and slim primitives**, such as `SemaphoreSlim.Wait`, `Mutex` and raw wait handles.
- **Async waits**, which hold no thread at all (see Q977).

"Just after a restart, under load, CPU near zero" points to a cold path that every request hits at once. I'd expect to find this:

1. One thread runs the static constructor of a rate-table cache, which loads data by calling an async API synchronously.
2. Hundreds of request threads (about 300 in my illustration) block on that type's initialisation lock.
3. The continuation that would finish the load sits in the thread pool queue behind thousands of requests.
4. Every thread the pool injects takes a request, touches the same type and blocks.

.NET's blocking compensation doesn't rescue this. Learn says it "currently" applies only to work items "that wait for another task to complete". The threads queued on a type initialiser don't qualify.

**2. Production architectural fix**

1. **Capture the right dumps.** The hang is weekly, so automate the capture:
   - Set Auto-Heal with a request-duration trigger. Learn says it runs `procdump -accepteula -r -dc "Message" -ma <PID> <PATH>`. **Collect a Memory dump** covers a manual capture.
   - Take two or three dumps about 30 seconds apart. Identical stacks mean a hang, not slowness.
2. **Analyse in order.** Use WinDbg with SOS (prefix commands with `!`) or `dotnet-dump analyze`:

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
   - `parallelstacks` folds about 300 threads into one shape, each stopped at the first touch of the cache type.
   - WinDbg's native stacks (`~*k`) show them in the runtime's class-initialisation wait. `dotnet-dump` can't: Learn says it doesn't display native frames.
   - One thread shows the static constructor of the cache type calling `GetAwaiter().GetResult()`.
   - `threadpoolqueue` holds that load's continuation far down a queue of request work items.
3. **Prove it before you change anything.**
   - Match the task the initialiser waits on to the continuation in the queue.
   - Reproduce in staging: restart under a load test and it hangs; touch the cache type once before traffic and it doesn't.
4. **Mitigate.** Gate traffic on warm-up with `applicationInitialization`, and a Health check path that returns 200 only once the tables are loaded.
5. **Durable fix.** No I/O in static constructors or `Lazy` factories. Load the tables asynchronously in a hosted service, publish an immutable snapshot, and have requests `await` a cached `Task`.
6. **Guardrails.** An analyser rule against synchronous waits on tasks, an alert when `dotnet.thread_pool.queue.length` climbs while CPU stays flat, and a restart-under-load test on every release.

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
| Auto-Heal dump on slow requests | Catches a weekly event unattended | A full dump pauses the process and holds tax data, so treat it as sensitive and short-lived |
| Warm-up gate | No user ever meets a cold type | Slower time-to-traffic, and a failing data source blocks start-up |
| Async start-up load | Removes the deadlock class entirely | More code paths: readiness, refresh and a failure policy |

#### Follow-up question and quick answer

> **Follow-up:** Why not set the thread pool minimum to 1,000 and move on?
>
> **Quick answer:** Threads stuck on the type's initialisation lock wait however many you add, so more threads just grow the pile behind one blocked initialiser. Worse, Learn says that if a static constructor throws, the runtime won't run it again and the type stays uninitialised for the process's lifetime. One timed-out load would then break every filing until the next restart.

> 🔗 **Go deeper:** [Q401. Sync-over-async starves the checkout thread pool](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool) · [Q402. Lazy token fetch stalls new App Service instances](#sa-m09/h-q402-lazy-token-fetch-stalls-new-app-service-instances)

### Q977. dumpasync and the 100-second reservations hang

> **Scenario.** A hotel group's booking API hangs for 100 seconds on about one call in 2,000 to its reservations gateway; the thread pool is idle and a dump shows no blocked threads. Walk me through using dotnet-dump's async commands to find what those requests are awaiting and why it never completes and confirming it.

#### Architectural answer

**1. Root cause / core challenge**

The number gives it away: 100 seconds is `HttpClient.Timeout`'s default of 100,000 ms. No thread is hung. Each request is an async chain waiting for an I/O completion that never arrives, until the client's timeout ends it. That is why the pool is idle and `clrstack` shows nothing; the evidence is on the heap, as async state machines.

The async stack tells you which of three cases you have:

- **Waiting for a connection** from the pool, which means pool or HTTP/2 stream exhaustion.
- **Waiting for response bytes** on a connection that's already open.
- **Waiting on an app-owned `TaskCompletionSource`** that some path forgets to complete.

My working hypothesis is the second case, caused by a silent drop:

1. To save mTLS handshakes, the client raised `PooledConnectionIdleTimeout` to 10 minutes. The default is 1 minute from .NET 6.
2. The gateway sits behind an internal Standard Load Balancer. Learn says its idle timeout defaults to 4 minutes and its default is to "silently drop flows"; without TCP reset, "packets are silently dropped."
3. A request on a connection idle for 4–10 minutes goes into a black hole: no response and no RST, so the handler has nothing to retry on, and TCP retransmits until the timeout fires.

This is the silent twin of [Q138](#sa-m03/h-q138-nat-idle-timeout-resets-pooled-partner-connections), where a reset made the failure fast.

**2. Production architectural fix**

1. **Any dump will do.** The arithmetic is illustrative: at 200 gateway calls a second, 1 in 2,000 is 0.1 new hangs a second. Each lasts 100 s, so about 10 are in flight at any moment.
2. **Walk the async stacks.** `dumpasync` chains task objects through their continuations and skips completed tasks unless you pass `--completed`. The options below are from the current command source; Learn's SOS table still lists older switches, so check `help dumpasync`.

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
   - `--coalesce` shows one branch of about 10 chains, from the booking endpoint through `ReservationsClient.HoldAsync` into the HTTP handler, each awaiting response headers on an existing connection (internal names vary by version).
   - Nothing waits for a new connection or on an app-owned task, which rules out pool exhaustion and a lost completion.
   - `--fields` shows hoisted locals such as the request. `dumpobj` on it gives the URI and the `traceparent` header, so you can find the same calls in Application Insights at about 100,000 ms.
3. **Prove it on the wire before changing code.**
   - On the node, `ss -tni dst <gateway-ip>` shows connections with unacknowledged bytes and a climbing retransmission count.
   - `tcpdump` on the gateway port shows the request retransmitted with back-off and no ACK, after more than 240 seconds of silence on that connection. Our side closes it at 100 s.
4. **Reproduce deterministically.** In staging, idle a pooled connection for 5 minutes, then send: it hangs for 100 s. After 3 minutes it succeeds.
5. **Fix in layers:**
   - Set the pool's idle limit below the smallest idle timer on the path, or restore the 1-minute default.
   - Ask the gateway's owners to enable TCP reset on the rule, so future drops fail fast.
   - Add the standard resilience handler. Its attempt timeout defaults to 10 s and its total timeout to 30 s.
   - Retries default to every HTTP method. A booking hold is a POST, so call `DisableForUnsafeHttpMethods()` unless the gateway accepts idempotency keys.
6. **Guardrail.** Alert when dependency durations cluster at a timeout value. A spike at exactly 100 s is never a slow server.

**3. Key trade-offs**

- **A shorter idle limit** costs more mTLS handshakes; TCP keepalives under 4 minutes are the alternative.
- **TCP reset on the load balancer** needs another team's change, but it turns a 100-second hang into a fast, retryable error.
- **A 10-second attempt timeout** can cut off a genuinely slow hold. Set it from the gateway's p99.9, not the default.
- **Heap dumps hold guest data:** encrypt them and delete them when the case closes.

#### Follow-up question and quick answer

> **Follow-up:** Why didn't `SocketsHttpHandler` notice the dead connection and retry on a fresh one?
>
> **Quick answer:** It can fail over only when a reused connection fails visibly, with a reset or end-of-stream, before any response arrives. A black hole gives it nothing to react to. And once a POST's bytes have left, the client can't know whether the gateway acted on it, so only an idempotency-aware policy may retry.

> 🔗 **Go deeper:** [Q410. WhenAny timeouts that never cancel the call](#sa-m09/h-q410-whenany-timeouts-that-never-cancel-the-call) · [Q466. Static HttpClient pinned to a drained primary](#sa-m10/h-q466-static-httpclient-pinned-to-a-drained-primary)

### Q978. Config refresh leaks change-token registrations

> **Scenario.** An e-learning platform's API on Container Apps has grown 150 MB an hour since a live configuration-refresh feature shipped, and full GCs reclaim nothing. Walk me through taking and comparing two dotnet-gcdump snapshots, reading the retention paths, and finding which change-notification registrations are piling up and what creates them.

#### Architectural answer

**1. Root cause / core challenge**

If full GCs reclaim nothing, the growth is **reachable**: something long-lived still references it. The feature's timing points at change notifications. Every API in this family hands back a registration that lives until you dispose it:

- **`IOptionsMonitor<T>.OnChange`.** The runtime source wraps your listener in a `ChangeTrackerDisposable` and adds it to the singleton monitor's `_onChange` event. Only `Dispose()` removes it.
- **`ChangeToken.OnChange`** and **`IChangeToken.RegisterChangeCallback`** register a callback on a reload token. `ChangeToken.OnChange` re-registers on each new token after every reload, so the subscription lives forever.
- **A new `ConfigurationBuilder` with `reloadOnChange: true`** creates a file watcher each time it's built.

My expected finding: the feature added a scoped `CourseCatalogueProvider` that subscribes in its constructor to rebuild its compiled rules on refresh, and never disposes the registration. The singleton monitor then holds one delegate per request scope, plus everything that delegate captures: the provider, its rules object and anything injected into it. There is a second symptom. Each refresh invokes every stale listener, so refresh CPU grows with uptime too.

**2. Production architectural fix**

1. **Get tooling next to the replica.** Deploy a revision that adds dotnet-monitor as a sidecar container:
   - Share a volume for the diagnostic socket.
   - Set `DOTNET_DiagnosticPorts=/diag/dotnet-monitor.sock,nosuspend` on the app.
   - Egress to Blob Storage with a managed identity.

   `az containerapp debug` does give you a debug container on a running replica. But its toolset is network and process utilities, not .NET tools.
2. **Take two snapshots an hour apart** on the same replica: `GET /gcdump?pid=1&egressProvider=blob`.
   - Each one triggers a full blocking gen2 GC.
   - Learn says the event buffer, owned by the target app, can grow to 256 MB. Check the replica's memory headroom first.
3. **Compare them.**
   - `dotnet-gcdump report` prints heap statistics on any OS, so a text diff of the two reports is a quick first pass.
   - For retention paths, open both in Visual Studio or PerfView. Learn says neither viewer runs on non-Windows platforms. Sort by count difference.

   **What I expect to see:**
   - The counts of `ChangeTrackerDisposable`, `Action<CatalogueOptions, String>` and `CourseCatalogueProvider` each rise by roughly the number of requests served in the hour.
   - One invocation-list `Object[]` grows with them.
   - Illustrative check: 40 requests a second for an hour is 144,000 scopes. 150 MB divided by 144,000 is about 1 KB retained per scope. That is plausible for a provider and its closure.
4. **Read the retention path.** Look at "paths to root" for one `CourseCatalogueProvider`. The path runs:
   - from the DI root's `ServiceProvider`,
   - to `OptionsMonitor<CatalogueOptions>`,
   - to the multicast delegate in `_onChange` and its `Object[]` invocation list,
   - to one `ChangeTrackerDisposable`,
   - to the listener delegate, whose target is the provider.

   The target type tells you what created the registration. Its constructor is the line to change.
5. **Confirm before you fix.** Send 10,000 requests to a test instance and take a gcdump. The count of `ChangeTrackerDisposable` should rise by exactly 10,000.
6. **Fix it.** Subscribe once per process in a singleton that rebuilds an immutable snapshot. Scoped code only reads it. Where a per-scope subscription is truly needed, implement `IDisposable` and dispose the registration: the container disposes scoped services when the scope ends.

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
   - A soak test that takes gcdumps at the start and end, and fails if registration counts grow.
   - A review rule: every `OnChange` or `RegisterChangeCallback` result must be stored and disposed.
   - An alert on the slope of each replica's working set.

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| dotnet-monitor sidecar | Repeatable snapshots, sent straight to storage | Another container per replica, and the diagnostic port is full process access, so lock down its API |
| gcdump rather than a full dump | Small file with types and paths only | Full blocking GC; and no field values |
| Singleton snapshot | One registration, so a refresh costs O(1) | Scoped consumers must cope with a rules swap during a request |
| Nightly restarts | Hides the slope | Leak returns, and refresh CPU still climbs within each day |

#### Follow-up question and quick answer

> **Follow-up:** Suppose the diff shows cancellation callback nodes growing instead of `ChangeTrackerDisposable`. What changed?
>
> **Quick answer:** Then the registrations sit on a change token rather than on the options monitor: configuration reload tokens deliver their callbacks through cancellation registrations. Follow the path from the callback node to its `ChangeToken.OnChange` registration and the delegate's target type. The fix is the same: one long-lived subscription, disposed with its owner. Exact internal type names vary by version.

> 🔗 **Go deeper:** [Q420. Singleton event roots a million finished handlers](#sa-m09/h-q420-singleton-event-roots-a-million-finished-handlers) · [Q449. Captive scoped tariff rules in a hosted service](#sa-m09/h-q449-captive-scoped-tariff-rules-in-a-hosted-service)

### Q979. Native RSS growth and glibc malloc arenas

> **Scenario.** A telecom's .NET 10 rating engine on 64-core Linux nodes shows a stable 600 MB managed heap, yet resident memory climbs to 5 GB over two days and gcdumps look clean. Walk me through proving the growth is native, which tools show it, and how you test whether the allocator's per-thread arenas are the cause.

#### Architectural answer

**1. Root cause / core challenge**

Resident memory is 5 GB and the GC heap is 600 MB, so about 4.4 GB lives outside the GC. Clean gcdumps fit that, because they see only managed objects. The candidates are:

- native `malloc` from libraries such as OpenSSL, compression or a native rating library;
- thread stacks;
- runtime structures such as JIT code and loader heaps;
- memory-mapped files.

On 64-core nodes, the prime suspect is glibc's **malloc arenas**. To cut lock contention, glibc spreads threads across several arenas:

- **How many.** The `mallopt` man page calls the arena limit "implementation-defined", "usually calculated as a multiple of the number of available CPUs".
- **Which CPU count.** The glibc manual says the count is what `get_nprocs()` reports as online. That is the node's 64 cores, not the pod's CPU quota.
- **Why freed memory stays.** An arena returns memory to the OS mainly from the top of its heap: `glibc.malloc.trim_threshold` (default 128 KB) is "the minimum size ... of the top-most, releasable chunk". Free space fragmented across hundreds of arenas stays resident.

A rating engine with many threads calling into TLS and native code over two days is a textbook ratchet. That is fragmentation, not necessarily a leak, and the test has to tell the two apart.

**2. Production architectural fix**

1. **Prove the growth is native.**
   - Run `dotnet-counters monitor -p <pid> --counters System.Runtime`. Compare `dotnet.process.memory.working_set` with `dotnet.gc.last_collection.memory.committed_size`. The gap should grow while committed size stays flat.
   - Cross-check with the kernel. In `/proc/<pid>/status`, growth in `RssAnon` rather than `RssFile` rules out mapped files.
   - The image may have no shell. Read these from an ephemeral container that targets the app container.
2. **Rule out the runtime's own memory.**
   - Run `dotnet-dump` with `eeheap` to total the GC and loader heaps.
   - Watch the `Threads:` line. Learn says .NET threads default to an 8 MB stack on Linux, but pages are committed only as they are touched.
   - If the thread count is flat while RSS climbs, stacks aren't the story.
3. **Look at the shape.**

```shell
grep -E 'VmRSS|RssAnon|RssFile|Threads' /proc/<pid>/status
cat /proc/<pid>/smaps_rollup               # Rss, Anonymous totals
pmap -x <pid> | sort -k3 -n | tail -40     # largest RSS mappings
pmap -x <pid> | grep -c anon                # anonymous mappings over time
```

   **What I expect for arenas:** many similar-sized anonymous regions, roughly one cluster per arena. On 64-bit glibc, secondary arena heaps are typically reserved in 64 MB units (an implementation detail, so check your glibc). Their count rises with the number of threads that allocate.

   **What I expect for a leak in one library:** a single region, or the main heap, growing steadily.
4. **Test arenas with an A/B canary.**
   - Run half of the pods with an arena cap, the other half unchanged, on the same traffic for 48 hours.
   - The manual says `glibc.malloc.arena_max` "supersedes the `MALLOC_ARENA_MAX` environment variable and is identical in features".

```yaml
env:                      # canary pods only. Shape only.
- name: GLIBC_TUNABLES
  value: glibc.malloc.arena_max=4
```

   - **If the canary's RSS plateaus** while the control's keeps climbing, arenas are proven.
   - **If both climb**, it is a real native leak. Profile allocations in staging with a native heap profiler, not with 5 GB dumps in production.
   - Watch p99 latency and CPU on the canary as well. Fewer arenas means more allocator lock contention.
5. **Durable fix.**
   - Roll out the arena cap that the test chose, as a commented manifest setting with a regression test.
   - Set the memory request equal to the limit.
   - Alert on working set minus GC committed.
   - Reduce thread churn. Reuse TLS connections and native handles rather than creating one per request.
   - Consider an alternative allocator only if the cap costs too much throughput.

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| Arena cap (2–8, illustrative) | One environment variable, easy to roll back | Allocator contention on hot paths, so measure p99 |
| Alternative allocator | Often lower fragmentation | A new native dependency and a new failure mode, so it needs a soak test |
| Periodic pod recycling | Bounds RSS today | Hides a leak if the A/B says it's a leak |
| Bigger memory limit | Buys time | The slope is unchanged |

#### Follow-up question and quick answer

> **Follow-up:** Couldn't the 4.4 GB be the GC's own reservation on a 64-core node?
>
> **Quick answer:** Learn says the regions-based GC reserves a range of virtual memory up front, 256 GB by default with no memory constraint, but "this is only reserving memory, not committing". Reservation shows in VSZ, not RSS. What the GC actually holds is `dotnet.gc.last_collection.memory.committed_size`, which is flat here. So always compare RSS with committed size, never with VSZ.

> 🔗 **Go deeper:** [Q428. OOMKilled with a small managed heap](#sa-m09/h-q428-oomkilled-with-a-small-managed-heap) · [OOMKilled: what the kernel sees](#k8s-pod-lifecycle/h-oomkilled-what-the-kernel-sees) · [cgroups v2: what a process can use](#k8s-containers/h-cgroups-v2-what-a-process-can-use)

### Q980. Evidence before an OOMKill in chiseled pods

> **Scenario.** A video-on-demand service's transcoding API on AKS runs chiseled .NET 10 images with no shell, and its pods are OOMKilled; the kernel's kill leaves no dump, and there is nothing to exec into. How do you capture evidence before the kill, with a dotnet-monitor native sidecar and memory triggers, diagnostic ports or an ephemeral container?

#### Architectural answer

**1. Root cause / core challenge**

An OOMKill is the kernel ending the container when its cgroup exceeds the memory limit. The process can't catch that kill, so .NET's crash-dump settings never run. Chiseled images have no shell or package manager and run as the non-root `app` user, UID 1654. So evidence has to come from **outside** the app container, and **before** the limit.

Two facts shape the design:

- **Capturing evidence costs memory.** Learn warns that a full or heap dump can make the OS page in "substantial virtual memory" and get the container terminated. If the dump lands on a memory-backed `emptyDir`, Kubernetes says those files "count against the memory limit of the container that wrote them". So trigger early and write to a disk-backed volume.
- **The OOMKill is itself a clue.** In a container the GC's hard limit defaults to 75% of the memory limit. Purely managed growth would usually end in an `OutOfMemoryException`, not a kernel kill. A kill suggests native memory, as in Q979, or child processes: a transcoder that shells out to a native encoder charges that memory to the same cgroup, and no .NET tool sees it.

**2. Production architectural fix**

1. **Confirm the kill and the slope.**
   - `kubectl get pod <p> -o jsonpath='{.status.containerStatuses[*].lastState.terminated.reason}'` returns `OOMKilled`.
   - Chart the container's working set against the runtime's `dotnet.process.memory.working_set` and `dotnet.gc.last_collection.memory.committed_size`. The gaps tell you whether to collect a managed or a native artefact.
2. **Add dotnet-monitor as a native sidecar.** That is an init container with `restartPolicy: Always`, stable since Kubernetes 1.33. It starts before the app and lives as long as the pod.
   - The app connects to it through `DOTNET_DiagnosticPorts`. The runtime defaults to `suspend`, so add `nosuspend` and the app still starts if the monitor fails.
   - `Storage__DefaultSharedPath` puts the socket and dumps on the shared volume. Without it, dumps go to the app's `/tmp`, which the monitor can't read.
3. **Set staged triggers, using the `working-set` EventCounter (in MB).**
   - **At about 70% of the limit:** `CollectGCDump` plus `CollectLiveMetrics`.
   - **At about 85%:** a `CollectDump` of type `WithHeap`, with `ActionCount: 1` per hour.
   - Egress both to Blob Storage with a workload identity.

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

4. **Use an ephemeral container for live triage, while memory climbs.**
   - Run `kubectl debug -it <pod> --image=<internal diag image> --target=api --custom=uid1654.yaml`. The internal image carries the dotnet tools and process utilities and is scanned in your registry.
   - It must run as UID 1654: the tools connect only as the same user or root.
   - Without a shared `/tmp`, point `--diagnostic-port` at the target's socket. Then run `dotnet-counters`, `ps`/`pmap` to spot encoder child processes, and `dotnet-gcdump`.
   - Ephemeral containers can't be removed or given resources. Learn says the `pods/ephemeralcontainers` subresource isn't in the default `admin` or `edit` roles, so grant it deliberately.
5. **Fix what the evidence shows.**
   - Managed growth: the `gcroot` path.
   - Native growth: the Q979 method.
   - Encoder children: a per-pod concurrency cap, with queue-driven scale-out.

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
| Native sidecar with triggers | Evidence captured unattended before the kill | About 32–256 MiB per pod in the sample's requests and limits, plus a privileged diagnostic port |
| Ephemeral container | Nothing extra in the image or the pod spec until needed | Reactive, stays in the pod for its lifetime, and needs a tightly granted RBAC permission |
| Heap dump at 85% | Field values and roots | Can itself tip the pod over, and contains customer data |
| Raising the limit | Fast relief | Moves the cliff, and an unchanged slope reaches it later |

#### Follow-up question and quick answer

> **Follow-up:** Why not skip all this and set `DOTNET_DbgEnableMiniDump` so the runtime writes a dump when it dies?
>
> **Quick answer:** That runs when the runtime itself sees a fatal crash. A kernel OOMKill gives the process no chance to run any code. It helps only if growth ends as a managed `OutOfMemoryException` under the GC's hard limit, and an OOMKill suggests it didn't.

> 🔗 **Go deeper:** [Chiseled and distroless images](#k8s-containers/h-chiseled-and-distroless-images) · [Q89. Native sidecars for meshed Jobs and init containers](#sa-m02/h-q89-native-sidecars-for-meshed-jobs-and-init-containers) · [Q428. OOMKilled with a small managed heap](#sa-m09/h-q428-oomkilled-with-a-small-managed-heap)

### Q981. Governing production dumps after a root debug container

> **Scenario.** During an incident at a card issuer, an engineer attached a root ephemeral debug container to a payments pod and copied a full memory dump to a laptop, and no admission policy fired. How do you govern production diagnostics: who may capture what, through which tooling, with which approvals, and with what audit trail?

#### Architectural answer

**1. Root cause / core challenge**

The engineer did what the platform allowed. Treat it blamelessly: three missing controls, each of which would have stopped it.

- **Standing access.** Adding an ephemeral container is an update on the `pods/ephemeralcontainers` subresource, which Kubernetes deliberately leaves out of the default `admin` and `edit` roles. Someone granted it permanently, with `pods/exec` (which `kubectl cp` uses).
- **Admission that never looked.** Pod Security Admission evaluates ephemeral containers like regular ones, so the namespace had no `enforce` label or was `privileged`. `kubectl debug` defaults to the `legacy` profile, and `--profile=sysadmin` runs privileged as root. The Kubernetes docs warn that webhooks or policies ignoring the `ephemeralContainers` field may need updating.
- **No data boundary.** A `Full` dump holds all process memory: card numbers, keys and tokens ([Q425](#sa-m09/h-q425-card-data-and-api-keys-in-crash-dumps)). The copy on the laptop is cardholder data outside the cardholder data environment.

**How to prove it:**

- `kubectl get ns payments --show-labels` shows the Pod Security labels; `kubectl auth can-i update pods/ephemeralcontainers -n payments` shows who holds the right.
- Query the audit table. `AKSAuditAdmin` holds the `kube-audit-admin` category, which excludes get and list events. It records **that** the exec happened, and who did it. It does **not** record the bytes that left.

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

1. **Contain.** Treat the laptop copy as a possible card-data exposure: recover and destroy it under your evidence rules, and rotate the keys and tokens the process held.
2. **Tier artefacts by sensitivity**, each with a named approver.

   | Tier | Artefacts | Approval |
   |---|---|---|
   | 0 | Counters and metrics | On-call, no ticket |
   | 1 | dotnet-trace and dotnet-gcdump (types and references, not field values) | On-call, with an incident ID |
   | 2 | `Triage` dumps (Learn says PII is removed) | Incident commander |
   | 3 | `Heap` and `Full` dumps | Two people: the incident commander and a security approver |

3. **One sanctioned path, no shells.** Run a dotnet-monitor sidecar in payments pods.
   - Use Entra ID authentication, which its docs recommend. Never run it with `--no-auth`.
   - Use `--no-http-egress`, so artefacts never stream back to the caller.
   - Egress to a dedicated Storage Account through its managed identity. The account has a private endpoint, customer-managed keys, no public access and a short deletion policy.
   - Analyse on a locked-down VM inside the cardholder data environment; nobody downloads a dump.
4. **Just-in-time access.** Grant `pods/ephemeralcontainers`, `pods/exec` and the sidecar's API only through PIM for Groups, time-boxed per incident. Use a separate approval for tiers 2 and 3.
5. **Admission that actually fires.**
   - Label payments namespaces `enforce: restricted`, with `audit` and `warn` set to the same level.
   - Add an admission rule, for example a ValidatingAdmissionPolicy or an Azure Policy constraint, that blocks privileged or root ephemeral containers, and any image not from your own registry. Test it against the `pods/ephemeralcontainers` subresource itself.
6. **Audit end to end.** Send the `kube-audit-admin` logs, the storage account's resource logs and PIM activations to a workspace the operators cannot change. Alert on any exec or ephemeral container in a payments namespace that has no active PIM grant.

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

- **Slower first capture.** PIM activation adds minutes; pre-approve tiers 0 and 1 and pre-configure capture rules so crash evidence is still collected automatically.
- **A sidecar per payments pod** costs memory and patching; in return, nobody needs a shell.
- **Restricted admission** blocks some legitimate network debugging. Offer an approved `netadmin` image and path for packet capture, with its own approval.
- **Break-glass** stays, but every use pages security.

#### Follow-up question and quick answer

> **Follow-up:** The vendor's support team insists on a full dump to diagnose a native crash. What do you do?
>
> **Quick answer:** Reproduce the crash outside production with synthetic card data, and send that dump. If only production reproduces it, the vendor analyses it on your analysis VM in a supervised session; the dump never leaves your tenant, and its deletion is logged.

> 🔗 **Go deeper:** [Pod Security Admission: the building regulations](#k8s-security/h-pod-security-admission-the-building-regulations) · [Just-in-time access and PIM](#sec-zero-trust/h-just-in-time-access-and-pim) · [Q425. Card data and API keys in crash dumps](#sa-m09/h-q425-card-data-and-api-keys-in-crash-dumps)

## Live debugging: CPU traces, packet captures and socket exhaustion (Q982–Q990)

### Q982. Gen2 every few seconds at a low allocation rate

> **Scenario.** A retailer's product-search API on AKS spends 45% of its CPU in garbage collection at only 300 RPS, and dotnet-counters shows gen2 collections every few seconds while the allocation rate stays low. Walk me through a dotnet-trace session with GC events, what the collection reasons should tell you, and how you find the caller.

#### Architectural answer

**1. Root cause / core challenge**

The GC's own budget does not explain this. A low allocation rate fills gen0 slowly, and gen2 budgets are larger still, so the GC would not choose a gen2 every few seconds. Something else is **asking** for them, and each one is expensive. A search API usually keeps a large, long-lived index in memory. A full blocking collection marks the whole live heap, and Server GC spreads that work across one GC thread per core. The CPU cost therefore grows with the **live heap**, not with traffic.

On .NET 9 and later, `dotnet-counters` reads the `System.Runtime` meter. That meter has no "% time in GC" counter, so check how the 45% was measured. The useful signals are:

- `dotnet.gc.collections`, with the `gen2` attribute climbing;
- a flat slope on `dotnet.gc.heap.total_allocated`;
- a steep slope on `dotnet.gc.pause.time`.

The `GCStart` event's `Reason` field names who asked. Learn lists the values:

| Value | Reason | What it usually means |
|---|---|---|
| `0x0` | Small object heap allocation | The GC's own budget (not this case) |
| `0x1` | Induced | Code called `GC.Collect` or an API that calls it |
| `0x2` | Low memory | The container limit or hard limit is close |
| `0x4` | Large object heap allocation | Buffers of 85 KB or more are churning ([Q430](#sa-m09/h-q430-loh-churn-from-buffered-photo-uploads)) |
| `0x7` | Induced but not forced as blocking | An optimised `GC.Collect` call |

**2. Production architectural fix**

1. **Capture cheaply first.** The `gc-collect` profile tracks GC collections at very low overhead. Two minutes shows every GC with its generation, reason and type (blocking or background).
2. **Capture the caller.** The `GCTriggered` event (GC keyword `0x1`, Verbose level) fires when a GC is triggered. EventPipe attaches a managed call stack to it, so for an induced GC the stack runs through the code that asked.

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
   - In the event stacks for `GC/Triggered`, expect one hot path. A typical culprit (illustrative): a "memory" health check that calls `GC.GetTotalMemory(true)`. Learn says that call waits while the system collects garbage. Liveness, readiness and edge probes each hit it, on every pod.
   - Prove it by matching the GC timestamps to the probe interval. Disable that one check on a canary pod. Gen2 collections should fall to a handful an hour, and GC CPU should drop with them.
4. **Fix the caller.**
   - Read heap figures from `GC.GetGCMemoryInfo()` or the `dotnet.gc.last_collection.heap.size` metric instead.
   - Delete any "helpful" `GC.Collect`.
   - If the reason was **Low memory** instead, raise the memory limit or `GCHeapHardLimitPercent`, or shrink the index.
   - If it was **Large object heap allocation**, pool the large buffers.
5. **Guardrails.**
   - Ban `GC.Collect` and `GC.GetTotalMemory(bool)` through the banned-API analyser (`Microsoft.CodeAnalysis.BannedApiAnalyzers`), with documented exceptions.
   - Alert on gen2 collections per 1,000 requests, not on raw counts.
   - Keep health checks cheap and free of side effects.

**3. Key trade-offs**

- **Verbose GC tracing** adds allocation-tick events (about one per 100 KB allocated). Keep it to about a minute, on one pod.
- **Removing the check** loses a memory signal. Replace it with the metric, which costs nothing.
- **Workstation GC or DATAS** reduces the number of GC threads but not the work of marking. Fix the trigger before you tune the GC mode ([Q427](#sa-m09/h-q427-datas-versus-server-gc-for-burst-latency)).
- **A smaller live heap**, for example an index kept outside the process, makes every gen2 cheaper. It costs a network hop.

#### Follow-up question and quick answer

> **Follow-up:** The reason is "Small object heap allocation", yet gen2 still runs every few seconds. Now what?
>
> **Quick answer:** Look at the memory load the GC reports per collection. Near a container limit or hard limit, the GC escalates to gen2 to stay under it, even at a modest allocation rate. Compare the committed size with the limit, then either give the pod headroom or cut the live heap.

> 🔗 **Go deeper:** [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter) · [Q426. Disabling DATAS sizes the GC to the node](#sa-m09/h-q426-disabling-datas-sizes-the-gc-to-the-node) · [Continuous profiling: where the code spends its time](#sre-pillars/h-continuous-profiling-where-the-code-spends-its-time)

### Q983. Validation refactor doubles CPU with no errors

> **Scenario.** After a "harmless" validation refactor, a mortgage lender's quote API doubles its CPU at the same traffic and triples its p99, yet clients see no errors. Walk me through which dotnet-counters would point at the cause first, how you collect a CPU trace with dotnet-trace, and what you expect the flame graph to show.

#### Architectural answer

**1. Root cause / core challenge**

When CPU per request doubles without errors, the new code is usually doing hidden, repeated work on every request. Validation refactors have two classic culprits:

- **A regex built per request.** For example, `new Regex(pattern, RegexOptions.Compiled)` inside a validator that DI creates on every request. Learn warns that each instantiation recompiles the pattern. With `Compiled`, every instance also emits new IL that the JIT must compile. The static-method cache holds only the last 15 patterns by default.
- **Exceptions as control flow.** For example, `int.Parse` inside `try`/`catch`, or a rule that throws and is then caught. Clients see a 200, but every throw pays for stack-trace capture and unwinding.

p99 triples because CPU per pod is now near saturation, so requests queue. If the pods have CPU limits, CFS throttling adds stalls (check `nr_throttled` in the container's `cpu.stat`).

**Counters that point first.** All of these are in the `System.Runtime` meter on .NET 9 and later:

| Counter | Healthy | Regex per request | Exceptions |
|---|---|---|---|
| `dotnet.jit.compiled_methods` | Flat after warm-up | Climbs with traffic | Flat |
| `dotnet.jit.compilation.time` | Flat | Climbs | Flat |
| `dotnet.exceptions` (by `error.type`) | Near zero | Near zero | Rate close to RPS |
| `dotnet.gc.heap.total_allocated` | Baseline slope | Steeper | Steeper |

A JIT count that is still climbing hours after start-up is close to proof of code generation at run time.

**2. Production architectural fix**

1. **Confirm with counters** on one pod, comparing the new release with the previous one.
2. **Collect a CPU trace.** On .NET 10 the old `cpu-sampling` profile of `dotnet-trace collect` has gone. Learn says it sampled all threads regardless of CPU use. You now have two choices:
   - **`collect-linux`** gives true on-CPU samples, with native frames such as the JIT. It needs .NET 10, root and a Linux kernel of 6.4 or later. Check the node image's kernel with `uname -r`, and run it from an approved node debug pod.
   - **`collect`** with `dotnet-sampled-thread-time` is portable. It samples wall-clock time on every thread, so filter the view to request threads.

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

3. **Read the flame graph.** Load it in speedscope, PerfView or Visual Studio.
   - **Regex per request:** a wide plateau under the validator, through the `Regex` constructor into parsing and IL emission, then JIT frames (native JIT frames appear only in `collect-linux` traces).
   - **Exceptions:** a plateau in the throw, unwind and stack-trace frames beneath `catch` sites.
   - In both cases the real work (pricing, data access) is now a narrower share of the graph.
   - Prove it by replaying the same traffic against a build that holds the regex in a static field. CPU per request and the JIT counter should return to the baseline.
4. **Durable fix.** Use `[GeneratedRegex]` on a static partial method, with a match timeout ([Q408](#sa-m09/h-q408-redos-on-benefit-reference-number-validation)). Use `TryParse` instead of exceptions, and register validators as singletons where they hold no state.
5. **Guardrails.**
   - Raise `SYSLIB1045` ("use `GeneratedRegexAttribute`") to an error.
   - Run a BenchmarkDotNet check on the validators, with a CPU and allocation budget.
   - In canary analysis, gate on CPU seconds per request, the exception rate and the JIT count, not only on errors and latency.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| `collect-linux` | True CPU, native frames | Root on the node, kernel 6.4+, a governed path |
| `dotnet-sampled-thread-time` | Runs anywhere, no root | Wall-clock view; you must filter out idle threads |
| Source-generated regex | No run-time compilation | Patterns must be known at build time |
| A CPU-per-request gate | Catches silent regressions | Needs a stable baseline and enough canary traffic |

#### Follow-up question and quick answer

> **Follow-up:** Why not just add pods? CPU is cheap and clients see no errors.
>
> **Quick answer:** Doubling pods doubles cost for a bug, and it doesn't cure the p99. Each request still burns twice the CPU, and throttling still hits during bursts. The fix is one line, and the counters prove it in minutes.

> 🔗 **Go deeper:** [Continuous profiling: where the code spends its time](#sre-pillars/h-continuous-profiling-where-the-code-spends-its-time) · [Q408. ReDoS on benefit reference number validation](#sa-m09/h-q408-redos-on-benefit-reference-number-validation) · [C. Errors, exceptions and deploys](#sre-cheatsheet/h-c-errors-exceptions-and-deploys)

### Q984. Threads blocked on console logging after a log agent swap

> **Scenario.** A rail operator's journey-planner API on AKS sees latency spike to 8 seconds while CPU stays at 20% and the thread count keeps climbing, starting the week the cluster's log-collection agent was replaced. Walk me through using dotnet-trace thread-time and contention data to find where threads are waiting, and what you expect to find.

#### Architectural answer

**1. Root cause / core challenge**

Low CPU, high latency and a growing thread count mean threads are **blocked**, not busy. The thread pool sees work items that never finish, and keeps injecting threads ([Q401](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool)). The timing points at logging, because `ILogger.Log` is synchronous. The chain usually runs like this:

1. The container runtime reads the app's stdout through a pipe and writes it to log files on the node, which the agent then reads.
2. If the runtime drains that pipe slowly, the pipe fills. Linux pipes default to 16 pages, and a full pipe makes `write(2)` block.
3. The `Console` provider writes on one background thread. Behind it sits a queue with `MaxQueueLength` 2,500 and `QueueFullMode` `Wait` by default. Once the writer stalls, the queue fills, and every request thread that logs now waits.

Why would a new agent slow that drain? Two plausible ways (verify which on your nodes):

- It competes for the node's OS disk, for example by buffering to disk.
- Its parsing pushed teams to raise log volume or verbosity.

A synchronous third-party console sink shows the same thing as contention on its lock.

**2. Production architectural fix**

1. **Measure the shape.** Use `dotnet-counters` to watch `dotnet.thread_pool.thread.count` and `dotnet.thread_pool.queue.length` climb, `dotnet.monitor.lock_contentions` rise, and `dotnet.process.cpu.time` stay flat.
2. **Capture where threads wait.** `dotnet-sampled-thread-time` samples every managed thread about every millisecond, whether it is running or blocked. That is a wall-clock view, which is exactly what you want here. Add the Contention keyword (`0x4000`): `ContentionStart_V2` carries `LockOwnerThreadID`, so each waiter points at the lock holder.

```shell
dotnet-counters monitor -p 1 --counters "System.Runtime[dotnet.thread_pool.thread.count,dotnet.thread_pool.queue.length,dotnet.monitor.lock_contentions,dotnet.process.cpu.time]"
dotnet-trace collect -p 1 --profile dotnet-sampled-thread-time \
  --providers Microsoft-Windows-DotNETRuntime:0x4000:4 \
  --duration 00:00:01:00 -o planner-wait.nettrace
# Optional, on the node as root: kernel context switches with native frames
sudo dotnet-trace collect-linux -p $PID --profile thread-time --duration 00:00:00:30
```

3. **What you expect.** In PerfView's thread-time view, or speedscope's sandwich view:
   - Hundreds of request threads whose stacks end in a monitor wait under the console logger's enqueue path. Check the exact frame names in your trace.
   - **One** logger thread sitting in the native write to stdout.
   - With a lock-based sink, the contention events show those threads' `LockOwnerThreadID` resolving to the thread blocked in `write`.
4. **Prove the cause, not just the symptom.**
   - **Is the writer blocked or busy?** A writer stuck in `write` with near-zero CPU means a slow drain: check the node's disk queue and throttling, and the agent's own resource use. A writer hot in formatting means the log volume is too high.
   - **The experiment:** cordon one node, move a canary pod to a node pool running the old agent or with the agent paused, and replay the traffic. Latency and thread count should recover there and only there.
5. **Mitigate.**
   - Lower the log level through a configuration reload.
   - Set `QueueFullMode` to `DropWrite`, so that losing log lines never stalls requests, and alert on the gap.
6. **Durable fix.**
   - Give the agent resource limits and its own buffer volume off the OS disk, or move it to faster node disks.
   - Send high-volume application telemetry through the OpenTelemetry exporter, which batches it, rather than through stdout.
   - Keep stdout for low-volume operational events.
7. **Guardrails.**
   - Treat agent changes as platform releases, rolled out pool by pool behind a latency SLO.
   - Load-test with a log flood.
   - Alert on thread-pool growth while CPU stays flat.

**3. Key trade-offs**

- **`DropWrite`** protects latency but loses logs exactly when you want them. Pair it with traces and metrics that don't go through stdout.
- **OpenTelemetry export** adds an SDK and a collector path, but it decouples requests from disk speed.
- **Wall-clock sampling** is cheap and has no root requirement. `collect-linux` shows kernel waits but needs root on the node.
- **Rolling back the agent** is fastest, but fix the app's coupling too, or the next disk stall repeats the outage.

#### Follow-up question and quick answer

> **Follow-up:** Why not raise `MaxQueueLength` to 100,000 and move on?
>
> **Quick answer:** It only delays the stall and turns it into memory growth: a slow drain fills any queue in the end. Bound the queue, decide explicitly to drop or sample when it's full, and fix the slow consumer.

> 🔗 **Go deeper:** [Q401. Sync-over-async starves the checkout thread pool](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool) · [Structured logging: logs that machines can query](#services-observability/h-structured-logging-logs-that-machines-can-query) · [Q407. Task.Run and 2,000 threads for a sync MES port](#sa-m09/h-q407-task-run-and-2-000-threads-for-a-sync-mes-port)

### Q985. TLS handshake timeouts from private node pools after renewal

> **Scenario.** A clinic-scheduling SaaS's calls to an insurer's API fail with TLS handshake timeouts, but only from new private-by-default AKS node pools, since the insurer renewed its certificate. Walk me through capturing the traffic with tcpdump, what you expect in the handshake, and how you prove the client was fetching something the egress firewall blocked.

#### Architectural answer

**1. Root cause / core challenge**

The renewed certificate most likely came from a new intermediate CA, and the insurer's server now sends only the leaf. To build a chain, .NET on Linux follows the leaf's Authority Information Access (AIA) "CA Issuers" URL, usually plain HTTP on port 80, and downloads the missing intermediate. `X509ChainPolicy.DisableCertificateDownloads` defaults to `false`, so this happens silently, **inside** the handshake.

- **Old node pools** have an outbound path to the CA's host, so the download succeeds unnoticed.
- **New pools** sit in private-by-default subnets (default outbound access retired on 2026-03-31). Their only route is Azure Firewall, which allows `Https:443` to the insurer and nothing else. The SYN to the CA's port 80 is dropped, the chain build waits, and the handshake times out.

Learn's .NET 11 note turning server-side AIA downloads off cites exactly this: a slow or unresponsive AIA server degrades handshakes. Revocation checks would hit the same wall, but only if your code enabled them. `SslClientAuthenticationOptions.CertificateRevocationCheckMode` defaults to `NoCheck`.

**2. Production architectural fix**

1. **See what the server sends.** TLS 1.3 encrypts the Certificate message, so a pcap won't show the chain. From an approved debug pod, run `openssl s_client -connect api.insurer.example:443 -servername api.insurer.example -showcerts`.
   - Expect only depth 0 in the chain and a verify error. Code 21 ("unable to verify the first certificate") is typical.
   - Read the leaf's AIA extension with `openssl x509 -noout -text`. It shows the CA Issuers and OCSP URLs.
2. **Capture from the pod's network namespace.** Use an ephemeral container with `--profile=netadmin` and your own approved image (see Q981).

```shell
kubectl debug -n scheduling pod/quote-7f9c -it --profile=netadmin \
  --image=myacr.azurecr.io/debug/netshoot:approved -- sh
tcpdump -i any -nn -s 0 -w /tmp/insurer.pcap \
  'port 53 or tcp port 80 or (tcp port 443 and host '"$INSURER_IP"')'
```

3. **What you expect, in order:**
   - The TCP handshake to the insurer on 443, then ClientHello and ServerHello.
   - Then silence on that flow.
   - Meanwhile, a DNS query and answer for the AIA host, then SYNs to its port 80 that are retransmitted with growing gaps and never get a SYN-ACK.
   - Finally the client abandons the TLS flow.
   - A capture from an old pool shows the port-80 exchange completing in milliseconds.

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
   - **Firewall logs:** query `AZFWNetworkRule` and `AZFWApplicationRule` for denies from the new node subnet to the AIA host's FQDN or IP on port 80. Their timestamps should line up with the failures.
   - **A controlled experiment** on a canary pod: set `DisableCertificateDownloads = true` in the client's `CertificateChainPolicy`. The call should then fail **fast** with a chain error instead of timing out. That shows the client was waiting on a download.
5. **Mitigate.** Allow `Http:80` from the AKS subnets to the CA's published AIA, OCSP and CRL FQDNs only. Handshakes recover at once.
6. **Durable fix.**
   - Ask the insurer to serve the full chain; a missing intermediate breaks other clients too.
   - Keep a shared, reviewed allow-list of public CA PKI endpoints for all egress paths.
   - Pinning the intermediate in `ExtraStore` is a last resort.
7. **Guardrails.**
   - Run a synthetic .NET handshake to every partner from **each** node pool.
   - Alert on firewall denies to port 80 from AKS subnets.
   - Require notice and the full chain at renewal in partner contracts.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Allow CA PKI FQDNs on port 80 | Immediate, works for all partners | Unencrypted outbound path; keep it FQDN-scoped |
| Partner serves the full chain | Correct, no client change | You wait on them |
| Pinned intermediate | No outbound fetch | Breaks silently at the next CA rotation |

#### Follow-up question and quick answer

> **Follow-up:** Security asks why port 80 should leave the cluster at all. Isn't that a risk?
>
> **Quick answer:** AIA certificates and OCSP responses are signed, so HTTP is standard for them; the risk is an open path, not the data. Allow only the named CA FQDNs, logged, and never `*:80`.

> 🔗 **Go deeper:** [Q82. Private subnets break a new cluster's egress](#sa-m02/h-q82-private-subnets-break-a-new-cluster-s-egress) · [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop) · [TLS: what the certificate actually does](#k8s-ingress-gateway/h-tls-what-the-certificate-actually-does)

### Q986. HTTP/2 stream resets the partner denies

> **Scenario.** About 0.3% of a payments gateway's HTTP/2 calls to a card network fail with stream resets that the partner insists never happened. Walk me through capturing and decrypting the TLS traffic safely, which HTTP/2 frames you would look for, and how you confirm which side ended the streams and why the client did not retry.

#### Architectural answer

**1. Root cause / core challenge**

"Stream reset" is a symptom, not a culprit. One stream ends with `RST_STREAM` (frame type 0x3); a whole connection ends with `GOAWAY` (type 0x7). Either side can send them, and so can anything in between that terminates TLS. Three stories fit "the partner never saw it":

- **Our client cancelled.** A cancelled .NET request makes `SocketsHttpHandler` send `RST_STREAM` `CANCEL` (0x8). A 10-second attempt timeout on a slow authorisation looks like a "reset" in our logs, though the partner may have processed it.
- **The partner's edge refused or drained.** `REFUSED_STREAM` (0x7) or a load balancer's `GOAWAY` never reaches their application logs.
- **Our egress device terminates TLS** and resets the stream itself.

Why no retry? RFC 9113 says only two cases are **provably unprocessed**: `REFUSED_STREAM`, and streams above a `GOAWAY`'s Last-Stream-ID. Everything else is ambiguous. The team rightly turned off POST retries, for example with `DisableForUnsafeHttpMethods()`, which also throws away the safe cases.

**Prove it before you capture anything.** `HttpProtocolException.ErrorCode`, inside `HttpRequestException`, carries the HTTP/2 code; a `TaskCanceledException` means your own timeout fired. A cluster at exactly 10 seconds with no protocol code points at your timeout.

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

2. **Capture headers before decrypting anything.** Run tcpdump on one gateway pod, filtered to the partner's address, at the pod rather than past the firewall. TCP-level FIN and RST direction and timing are visible without keys.
3. **Decrypt only if the codes don't settle it.** RFC 9850 (July 2026) says key logging "MUST NOT be used in a production system", so reproduce against the partner's test endpoint first. If production is unavoidable, use one canary pod, a change ticket and a time box. On .NET 9 and later, Release builds honour `SSLKEYLOGFILE` only with the `System.Net.EnableSslKeyLogging` AppContext switch, and only on Linux for `SslStream`. Keep keys on a memory-backed volume, move both files to a restricted evidence store with a deletion date, and treat the decrypted capture as holding card data ([Q990](#sa-m20/h-q990-key-log-and-pcap-left-in-shared-storage)).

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
| `RST_STREAM` CANCEL from the pod at about 10 s | You | Your timeout. The partner may have authorised it. |
| `RST_STREAM` REFUSED_STREAM from the partner | Partner edge | Safe to resend. Check `http2.settings.max_concurrent_streams`. |
| `GOAWAY` with Last-Stream-ID below your failed streams | Partner edge draining | Safe to resend those streams. |
| `RST_STREAM` INTERNAL_ERROR or `ENHANCE_YOUR_CALM` | Partner | Ambiguous. Raise it with the evidence. |
| Frames from an address that isn't the partner's | Your egress device | Fix the inspection policy ([Q145](#sa-m03/h-q145-tls-inspection-and-idps-with-pinned-partner-sdks)). |

5. **Make retries safe by design.** Resend only on the two provably unprocessed cases; for the rest, use an idempotency key and a status enquiry. Size the attempt timeout from the partner's p99.9.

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

- **Key logging** gives certainty but creates a secret that decrypts every session it covers. Keep it rare, approved and short-lived.
- **Resending only on proven-unprocessed codes** leaves some failures to reconciliation, but never double-charges a card.
- **A longer attempt timeout** cuts self-inflicted cancels but holds connections longer. Pair it with a total budget.

#### Follow-up question and quick answer

> **Follow-up:** The capture shows your client sent CANCEL, but the partner's log shows an approval. What now?
>
> **Quick answer:** The customer may be charged with no record on your side. Run the network's status enquiry or reversal flow for every cancelled authorisation, keyed by the idempotency reference. Then raise the timeout or make it adaptive, so you stop cancelling work the partner is still doing.

> 🔗 **Go deeper:** [HTTP/1.1, HTTP/2 and HTTP/3](#sd-networking/h-http-1-1-http-2-and-http-3) · [TLS 1.3: the secure handshake](#sd-networking/h-tls-1-3-the-secure-handshake) · [Q410. WhenAny timeouts that never cancel the call](#sa-m09/h-q410-whenany-timeouts-that-never-cancel-the-call)

### Q987. SNAT exhaustion despite IHttpClientFactory

> **Scenario.** A consumer lender's App Service plan raises SNAT exhaustion warnings and 1% connection failures to a credit-bureau API, although the code already uses `IHttpClientFactory` with pooled connections. Walk me through the triage, from the platform's SNAT detector and connection metrics to a packet capture, and how you find why pooled connections are never reused.

#### Architectural answer

**1. Root cause / core challenge**

`IHttpClientFactory` makes reuse **possible**. It doesn't guarantee it. Learn's App Service rules still apply: each instance starts with **128** preallocated SNAT ports, they're used by repeated connections to the **same address and port**, and a closed connection's port comes back only after **four minutes**. Illustratively, at 20 new connections a second per instance to one bureau IP, an instance needs 20 × 240 = 4,800 ports in hold-down. If every call opens a connection, 128 runs out quickly.

So the question is why the pool doesn't hold connections. The usual suspects are:

- **The server closes every connection.** The bureau, or its gateway, answers `Connection: close`. Or your code sets `request.Headers.ConnectionClose = true`.
- **Per-request handlers.** One named client per tenant or brand, a client certificate loaded into a new `SocketsHttpHandler` per call, or a tiny `SetHandlerLifetime`. Each handler is a new, empty pool.
- **Different authorities.** The URL is built per request (a regional host, or an IP from custom DNS code). The pool is keyed by scheme, host and port, so nothing warms up, yet every call still lands on the same bureau IP:443 for SNAT.
- **Undisposed responses.** With `ResponseHeadersRead`, a body that is never read or disposed keeps its connection busy, so the pool opens another.

**2. Production architectural fix**

1. **Confirm it's SNAT.** In **Diagnose and solve problems → Availability and Performance → SNAT Port Exhaustion**, look at allocation per instance. Learn says to keep it below 128. Check the **TCP connections** detector too, which measures a different per-worker limit. There is no SNAT platform metric to alert or autoscale on.
2. **Mitigate.** Scale out: each instance brings its own ports. Learn suggests staying under 100 outbound connections per instance per remote endpoint.
3. **Measure reuse from the app.** Add the `System.Net.Http` meter to your OpenTelemetry pipeline. If `http.client.connection.duration` is about as long as `http.client.request.duration`, each connection carries one request. If `http.client.open_connections` shows almost nothing `idle`, the pool keeps nothing warm. Split by `server.address` to see whether one origin has become many.
4. **Capture.** On Windows, use **Collect Network Trace** in Diagnose and solve problems, and download it from `LogFiles\networktrace` in Kudu. On Linux, Kudu's **Network Capture** (preview) or `tcpdump` over SSH both work. The TLS payload stays encrypted, and that's fine, because the TCP pattern is enough:
   - SYNs to the bureau IP about equal to requests means no reuse.
   - **The bureau sends FIN** right after each response: server-side close. Confirm by logging `response.Headers.ConnectionClose`.
   - **Your instance sends FIN:** your code or handler is closing.
   - **Connections that go silent but never close:** undisposed responses.
5. **Fix the cause:**
   - Register a fixed set of named clients, built from configuration at start-up.
   - Use one handler per certificate, not per request.
   - Normalise the base address.
   - Wrap every response in `using`.
   - If the bureau insists on `Connection: close`, ask for keep-alive. Meanwhile, move egress to NAT Gateway ([Q135](#sa-m03/h-q135-snat-exhaustion-on-app-service-payment-calls)), where a port freed by FIN is reusable after 65 seconds and each IP gives 64,512 ports.
6. **Guardrail.** Alert when new connections per request to one origin rises above an agreed ratio (illustrative 0.05). Add a code-review rule against `ConnectionClose = true`.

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

- **Scaling out** buys ports in minutes but costs money and hides the bug.
- **NAT Gateway** adds an hourly charge, a subnet and a bureau allowlist change. It is right for headroom and a stable IP, not as a substitute for reuse.
- **Long-lived pooled connections** must still recycle for DNS changes and stay under any idle timer on the path.
- **A packet capture** on a shared plan instance is low-risk while encrypted. Keep it short and per instance.

#### Follow-up question and quick answer

> **Follow-up:** The capture shows the bureau closes after every response and won't change it. Now what?
>
> **Quick answer:** You can't pool what the server closes, so stop spending shared SNAT ports. Route egress through NAT Gateway, where 64,512 ports per IP and a 65-second FIN hold-down absorb the churn, and cap concurrency per instance. Track it as a supplier issue with the connection-rate evidence attached.

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [Q465. HttpClient per call exhausts sockets on AKS](#sa-m10/h-q465-httpclient-per-call-exhausts-sockets-on-aks) · [Q467. Pooled handler leaks quote session cookies](#sa-m10/h-q467-pooled-handler-leaks-quote-session-cookies)

### Q988. Too many open files from Blob connections

> **Scenario.** A shipping line's document service on AKS fails after about 20 hours with "too many open files", while its connections to Blob Storage climb steadily at a flat request rate. Walk me through using ss, the process's file-descriptor table, dotnet-counters networking metrics and a dump to find what is holding the sockets open.

#### Architectural answer

**1. Root cause / core challenge**

On Linux every socket is a file descriptor, and "too many open files" (EMFILE) means the process hit its `RLIMIT_NOFILE`. Connections climbing at a **flat** request rate means they aren't going back to the pool; load didn't grow.

The Azure SDK isn't the leak by default: Learn says all its clients share a single `HttpClient`, so a `BlobClient` per request opens no new pools unless someone passes a new transport each time.

The classic cause is an **undisposed download stream**. Suppose code calls `DownloadStreamingAsync()` or `OpenReadAsync()`, reads the first few KB to sniff the file type, and walks away. That HTTP/1.1 connection is mid-response, so it can never be reused. The socket closes only when the GC finalises its handle. With a stable heap, gen2 collections are rare, so undisposed sockets pile up for hours. If something still references the stream, for example a cache, they never close at all.

**2. Production architectural fix**

1. **Mitigate.** Stagger pod restarts before the 20-hour cliff. Cap the pool so you fail fast rather than starve: set `MaxConnectionsPerServer` on a shared `HttpClient` passed through `BlobClientOptions.Transport`.
2. **Prove which descriptors are open.** Use an ephemeral debug container that targets the app container: `kubectl debug -it <pod> --image=<tools image> --target=app`. That works even when the image has no shell. Expect to find:
   - Thousands of `socket:[inode]` links in `/proc/<pid>/fd`.
   - In `ss`, most of them to the storage endpoint on 443.
   - `CLOSE_WAIT` means the server has closed but your process never did, which is the signature of an undisposed stream. Long-idle `ESTABLISHED` connections mean the same thing before the server times out.
3. **Watch the runtime.** `http.client.open_connections` with `http.connection.state=active` climbs, while `http.client.active_requests` stays flat. Active connections with no active requests are bodies nobody finished.
4. **Rooted or just undisposed?** Run one test. `dotnet-gcdump collect` forces a full gen2 GC. If the socket count drops sharply soon after, the streams were unreachable and only finalisers closed them. If it doesn't drop, something roots them. Take this on one pod only: the GC pause can be long on a big heap.
5. **Find the owner in a dump.** Handle the dump as sensitive: it holds document bytes and tokens.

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

   - **What you expect:** thousands of HTTP connections, but only one pool. That clears per-request clients. You also find a matching count of download streams. `gcroot` either finds no root, which means a missing `await using`, or leads to the holder, for example a preview cache keeping `BlobDownloadStreamingResult` objects.
6. **Fix it.** Put `await using` on every download result. For sniffing, request only a byte range (`HttpRange`) and read it to the end. Use `DownloadContentAsync` for small blobs. Keep clients as singletons.
7. **Guardrails.** Make analyser CA2000 (dispose objects before losing scope) an error. Add a 24-hour soak test at production rate that asserts a flat descriptor count. Alert when open connections minus active requests per origin rises for an hour.

**3. Key trade-offs**

- **Raising `nofile`** buys hours, not a fix; each leaked socket still holds kernel memory and a storage connection.
- **Forcing GCs** to "clean up" hides a correctness bug and costs pauses.
- **Capping `MaxConnectionsPerServer`** turns a slow leak into fast, visible queueing (`http.client.request.time_in_queue`). Size it before you ship.
- **A heap dump** is the definitive proof, but it can be gigabytes of customer documents. Restrict and expire it.

#### Follow-up question and quick answer

> **Follow-up:** The socket count didn't drop after the forced GC, and `gcroot` shows the streams held by an async state machine. What does that mean?
>
> **Quick answer:** The requests that own those streams are still "in flight": awaiting something that never completes while holding the stream. Run `dumpasync` to see what they await. The usual answer is a missing cancellation token or timeout on a downstream call, so add both and dispose the stream in a `finally`.

> 🔗 **Go deeper:** [Code: HttpClient connection pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns) · [Q465. HttpClient per call exhausts sockets on AKS](#sa-m10/h-q465-httpclient-per-call-exhausts-sockets-on-aks) · [Q423. Linked cancellation sources never disposed](#sa-m09/h-q423-linked-cancellation-sources-never-disposed)

### Q989. Shared NAT Gateway SNAT drops across teams

> **Scenario.** A gaming platform's AKS cluster shares one NAT Gateway, and SNAT drops are breaking every team's partner calls, yet no application shows unusual traffic. Walk me through using NAT Gateway metrics, VNet flow logs and node-level tools to find the top talker, and what you would do in the first hour versus the first week.

#### Architectural answer

**1. Root cause / core challenge**

One NAT gateway is one shared pool of SNAT ports and connections. It's a classic noisy-neighbour problem. Its limits, from Learn:

- **64,512 ports per public IP**, up to 16 IPs.
- **50,000 concurrent connections per IP to the same destination endpoint.**
- **2 million active connections** in total.
- A port freed by FIN is held for **65 seconds** before reuse to the same destination.

"No application shows unusual traffic" is the clue. App telemetry counts **requests**; SNAT is spent on **new connections to one destination**. A connection-per-call service, a retry storm or an uninstrumented job (a sidecar, a scanner, a backfill) looks normal by request rate while churning ports. Configuration hides well too: a TCP idle timeout raised above the 4-minute default, or a removed public IP.

Another constraint: NAT Gateway metrics have **no per-source dimension**. With Azure CNI Overlay, pod traffic leaves with the **node's** IP. So you narrow it down in three steps: gateway, then node, then pod.

**2. Production architectural fix**

**First hour: confirm, find, contain.**

1. **Confirm.** Use Sum aggregation, which Learn recommends over Count:
   - `SNATConnectionCount` split by `ConnectionState`: Failed greater than 0 means exhaustion or the connection limit.
   - `TotalConnectionCount` against 2 million.
   - `PacketDropCount`. On StandardV2 this can also mean the connection flow-rate limit.
   - `az network nat gateway show` for `idleTimeoutInMinutes` and the attached IPs.
2. **Find the node.** Traffic analytics runs every 60 minutes by default (10 optional) and can take up to another hour to ingest. In the first hour, if VNet flow logs are already on, read the raw one-minute blobs. Otherwise use what traffic analytics has.

```kusto
// shape only - check columns in your workspace
NTANetAnalytics
| where SubType == "FlowLog" and FlowDirection == "O"
| where FlowType == "ExternalPublic" and FlowStartTime > ago(2h)
| summarize NewFlows = sum(AllowedOutFlows), Ended = sum(CompletedFlows)
    by SrcSubnet, SrcVm, DestPort
| top 10 by NewFlows
```

3. **Find the pod.** Run `kubectl debug node/<node> -it --image=mcr.microsoft.com/azurelinux/busybox:1.36`, then `chroot /host`. Before translation, the node's connection-tracking table still holds pod source IPs. Count entries per pod IP to the hot destination with the node's conntrack tooling (shape only — check what your node image ships). If Advanced Container Networking Services is enabled, its per-pod flow data can name the pod directly (check the current docs). Map the IP with `kubectl get pods -A -o wide`.
4. **Contain the talker, not everyone.** Scale it down, roll back its last release, or pause the job. Adding public IPs adds ports, but outbound calls pick an IP at random. Any partner that allowlists only today's IPs will then reject a share of calls. Add IPs only from a prefix the partners already allow.

**First week: make it structural.**

1. **Split the blast radius.** Give partner-critical teams their own node pools in their own subnets, each with its own **StandardV2** NAT gateway (zone-redundant) and a public IP prefix that partners allowlist once ([Q149](#sa-m03/h-q149-hub-firewall-egress-or-per-spoke-nat-gateway)).
2. **Fix the churn** in the offending service: pooled clients and back-off with jitter ([Q465](#sa-m10/h-q465-httpclient-per-call-exhausts-sockets-on-aks)). Put idle timeouts back to 4 minutes, with keepalives instead.
3. **Alerts.** Alert on Failed SNAT connections above 0 over 5 minutes, and on Total SNAT Connection Count at 1.6 million (80% of 2 million), as Learn suggests.
4. **Show-back.** Publish a weekly per-team table of new outbound flows per destination, from traffic analytics at the 10-minute interval.

```mermaid
flowchart LR
    M["NAT Gateway metrics<br/>Failed SNAT, drops"] --> F["VNet flow logs<br/>top node by new flows"]
    F --> N["Node debug pod<br/>conntrack by pod IP"]
    N --> P["Owning team<br/>release or job"]
    P --> C["Contain: scale down,<br/>roll back, pause"]
    C --> W["Week 1: subnets per team,<br/>NAT per subnet, alerts"]
```

**3. Key trade-offs**

- **Per-team NAT gateways** isolate failures but add gateways, prefixes and allowlist entries to manage.
- **More public IPs** are the fastest headroom but break IP-pinned partners unless you planned a prefix.
- **Flow logs with traffic analytics** cost per GB processed, so scope them to the AKS subnets.
- **Throttling one team** to save the rest needs decision rights agreed before the incident.

#### Follow-up question and quick answer

> **Follow-up:** Flow logs show the top node, but its pods all look quiet. What else could it be?
>
> **Quick answer:** Something in the host network namespace: a DaemonSet with `hostNetwork`, a node agent, or a log shipper that reconnects per batch. Its flows carry the node IP directly and never appear in pod metrics. On the node, list host sockets by owning process with `ss` to find it.

> 🔗 **Go deeper:** [NAT Gateway](#azs-networking/h-nat-gateway) · [Q141. SNAT ports shrink as the scale set grows](#sa-m03/h-q141-snat-ports-shrink-as-the-scale-set-grows) · [The first 15 minutes](#sre-cheatsheet/h-the-first-15-minutes)

### Q990. Key log and pcap left in shared storage

> **Scenario.** To decrypt captures during a hard incident, an engineer at an insurer set SSLKEYLOGFILE on a production service and saved the key log and the pcap to a shared storage account; both are still there three months later. What is the exposure, and how do you allow packet-level debugging in production safely?

#### Architectural answer

**1. Root cause / core challenge**

A key log holds the **session secrets** for every TLS connection the process made while key logging was on. It covers far more than the sessions in the capture. RFC 9850 (July 2026) is blunt: anyone who can read the file can break both confidentiality and integrity for those connections, and the mechanism "MUST NOT be used in a production system".

With the pcap alongside, a reader can recover plaintext:

- **Policyholder personal data** and possibly special-category health data in claims.
- **Bearer tokens, cookies and API keys** in headers.
- **Client secrets** in token requests.

The server's long-term private key isn't in a key log, so the certificate itself isn't compromised. Any **credential carried inside** those sessions is.

Three things widen it:

- **Is it still on?** On .NET 9 and later, Release builds need the `System.Net.EnableSslKeyLogging` switch **and** the variable. If both are still deployed, the key log keeps growing.
- **Copies.** Wireshark can embed secrets in a pcapng, so a capture shared in a ticket may carry its own keys.
- **Three months of readers:** every role holder, account-key or SAS holder, and anonymous reader if public access was on. Without `StorageBlobLogs`, you can't prove nobody read the files.

This is a system failure, not a person's: the platform offered no sanctioned decryption path, no expiry and no guardrail.

**2. Production architectural fix**

**Contain (first hours):**

1. Remove the variable and the switch, redeploy, and confirm no key log remains on any pod or volume.
2. Lock the files down without destroying them. Copy them to a restricted, legal-hold evidence store, then delete the originals. With versioning and soft delete on, deleting creates a previous version, so purge versions and soft-deleted copies deliberately.
3. Rotate account keys if shared-key access was enabled, which invalidates SAS tokens signed with them, and disable shared-key access.
4. Query `StorageBlobLogs` if it exists. If it doesn't, assume everyone with access may have read the files.

**Assess with the DPO and security:**

5. Have the incident responders, in a controlled workstation, inventory the **classes** of data and credentials in the capture. Rotate every secret and token found, and revoke refresh tokens and sessions.
6. **Notify.** Under UK GDPR the controller notifies the ICO within 72 hours of becoming aware, unless the breach is unlikely to result in a risk, and records it either way. Compliance decides any sector regulator notice.
7. Search tickets, chat and other storage for copies.

**Make safe debugging the easy path:**

8. **Decryption is the last resort.**
   - Start with error codes, .NET networking metrics and connection spans.
   - Use header-only captures. App Service and Kudu captures stay encrypted.
   - Where you need to see headers, terminate TLS at a component you own (APIM or an egress gateway) and log redacted fields.
9. **When decryption is justified,** use a break-glass procedure:
   - A PIM-activated role and a ticket.
   - One pod and a time box.
   - Keys written to a memory-backed volume.
   - A dedicated evidence account with a private endpoint, Entra-only access, logging on and a lifecycle rule that deletes after a set number of days (illustrative 14).
   - Filter the key log to the sessions you need before embedding it.
10. **Block it everywhere else.** Reject pods that set the variable in production namespaces, fail CI on the AppContext switch, and run a weekly blob-inventory sweep for `*.pcap*` and key-log patterns outside the evidence account.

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
| Block key logging by default | Ends the silent exposure | Slower root cause in rare protocol cases |
| Break-glass decryption path | Engineers stop improvising | PIM, approvals and an evidence store to run |
| TLS terminated at an owned gateway | Visibility without key logs | Another hop that holds plaintext and must be secured |
| Assume-read when logs are missing | Honest scope | Broader rotation and possibly notification |

#### Follow-up question and quick answer

> **Follow-up:** Why not just delete both files today and close the ticket?
>
> **Quick answer:** Deleting doesn't undo three months of possible reads, and versioning or soft delete may keep copies anyway. You need the files once, under control, to know what to rotate and whether to notify. Preserve, assess, rotate and record, then purge every version.

> 🔗 **Go deeper:** [Forensics basics: don't wipe the crime scene](#sec-devsecops/h-forensics-basics-don-t-wipe-the-crime-scene) · [Template 5: leaked-secret runbook](#sec-managed-identity/h-template-5-leaked-secret-runbook) · [Just-in-time access and PIM](#sec-zero-trust/h-just-in-time-access-and-pim)

## Blocking chains, race reproduction, incident command and blameless post-mortems (Q991–Q1000)

### Q991. Idle in transaction hotfix stalls PostgreSQL at dinner peak

> **Scenario.** At dinner peak, a food-delivery platform's PostgreSQL flexible server stalls: 1,800 sessions wait on locks, and the head of the chain is a session idle in transaction for 40 minutes from an engineer's manual hotfix. Walk me through finding the head blocker live, deciding whether to cancel or terminate it, and what stops a repeat.

#### Architectural answer

**1. Root cause / core challenge**

The hotfix ran `BEGIN`, updated some order or restaurant rows, and never committed. The session is now `idle in transaction`: it runs nothing, but it keeps every row lock it took. Each order write that touches those rows waits on the hotfix's transaction ID. Every waiter also holds a pooled connection, so 1,800 sessions pile up although the server is nearly idle. If one of the hotfix's statements failed, the state is `idle in transaction (aborted)`, and the locks are still held.

Two second-order effects matter:

- **The chain is deeper than it looks.** A waiter that wants a conflicting lock blocks the sessions queued behind it. `pg_blocking_pids` calls this a "soft block", so many sessions point at another waiter, not at the hotfix.
- **The 40-minute transaction pins the xmin horizon.** Vacuum cannot remove dead rows newer than it, so bloat grows on the busiest tables.

**How to prove it:**

- `pg_stat_activity` shows the waiters with `wait_event_type = 'Lock'`.
- Walking `pg_blocking_pids()` ends at one PID that is not blocked itself.
- That PID's `state` is `idle in transaction`, its `xact_start` is 40 minutes old, and `pg_locks` shows it holding the locks the others are waiting for.

**2. Production architectural fix**

1. **Find the head, once.** Run this as a single query. The docs warn that each `pg_blocking_pids` call briefly takes exclusive access to the lock manager's shared state, and with 1,800 waiters a 1-second watch loop makes things worse.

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

2. **Capture before you act.** Save the head's row and its `pg_locks` rows to the incident log. For an idle session, `query` holds its last statement, which tells you what the hotfix touched.
3. **Terminate; don't cancel.** `pg_cancel_backend` cancels the session's *current query*. An idle-in-transaction session has none, so cancelling leaves the transaction and its locks exactly where they were. `pg_terminate_backend(pid, 5000)` ends the session. The second argument makes the call wait up to 5 seconds for the process to exit. PostgreSQL rolls back by marking the transaction aborted, not by undoing work, so this is fast and safe. The cost is that the hotfix's uncommitted changes are lost. Call the engineer in to say what it was meant to do, then re-run it afterwards as a reviewed, single-transaction script.
4. **Check that you're allowed to.** On flexible server the admin login is `NOSUPERUSER`, so you need membership of the session's role or `pg_signal_backend`. Rehearse it. The waiters then drain in a burst.
5. **Stop a repeat:**
   - Set per-role timeouts for human roles: `ALTER ROLE ops_humans SET idle_in_transaction_session_timeout = '2min'`, plus `lock_timeout` and `statement_timeout`. All three are dynamic on flexible server, and their default is `0`, which means off. On PostgreSQL 17 and later, `transaction_timeout` caps a whole transaction.
   - Set a looser server-wide `idle_in_transaction_session_timeout` as a backstop for application roles.
   - Make human write access just-in-time, with read-only as the default. Run data fixes through a pipeline that sets `SET LOCAL lock_timeout` and commits.
   - Alert on the enhanced metric **Oldest Transaction** (`longest_transaction_time_sec`) and on **Sessions By WaitEventType**. Both need `metrics.collector_database_activity = ON`.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Terminate the head | Unblocks in seconds | The hotfix's work is lost and must be re-applied |
| Short human timeouts | No more 40-minute holders | Slow interactive work gets killed; teach people to script it |
| Server-wide idle timeout | A backstop for leaky app code | Apps whose pools don't handle killed connections see errors |
| Read-only by default, JIT writes | Fewer accidental `BEGIN`s | Slower break-glass in a real emergency |

#### Follow-up question and quick answer

> **Follow-up:** Why not restart the server or fail over HA? That clears everything at once.
>
> **Quick answer:** A restart also kills 1,800 innocent sessions and every in-flight checkout, and the restart and failover time adds minutes to the outage. Terminating one PID removes the cause in seconds. Keep a restart for when you cannot signal the backend at all.

> 🔗 **Go deeper:** [PostgreSQL: who blocks whom](#db-concurrency/h-9-postgresql-who-blocks-whom-and-a-skip-locked-worker) · [The xmin horizon: who's holding it back](#db-postgres-mvcc/h-the-xmin-horizon-who-s-holding-it-back) · [Q626. Nullable column migration stuck in the lock queue](#sa-m13/h-q626-nullable-column-migration-stuck-in-the-lock-queue)

### Q992. ASYNC NETWORK IO head blocker on Managed Instance

> **Scenario.** A utility's billing database on Azure SQL Managed Instance blocks tariff updates for minutes every afternoon, and the head blocker is a SELECT waiting on ASYNC_NETWORK_IO, not on a lock. Walk me through the live triage with DMVs, what that wait tells you about the client, and how you fix the application issuing the query.

#### Architectural answer

**1. Root cause / core challenge**

`ASYNC_NETWORK_IO` means SQL Server has filled its output buffers and is waiting for the client to take the rows. Microsoft's troubleshooting article lists the usual causes:

- a result set that is too large;
- an application that does slow work per row while it holds the reader open;
- a client machine starved of CPU, memory or I/O;
- the network.

The same article warns that while it waits, SQL Server **can't release the locks** the query has acquired.

Which locks depends on isolation:

- **Under locking READ COMMITTED** (RCSI off, the usual state for a database migrated from SQL Server): the SELECT holds intent-shared locks on the table and a shared lock where its scan has stopped.
- **Inside a `TransactionScope`:** the default isolation level is **Serializable**, so every row and key range it has read stays locked until the scope ends.

The afternoon tariff update needs exclusive locks, or escalates to a table lock, so it queues behind a reader that is stalled for reasons outside the database. The likely culprit is a scheduled billing-statement job that streams tariffs with `SqlDataReader` and renders or calls an API for each row.

**2. Production architectural fix**

1. **Live triage.** Run one snapshot that finds the head, what it holds and who it is:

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
2. **Prove it is the client.** Go to the host that `host_name` and `client_net_address` name. Take a dump with `dotnet-dump collect -p <PID>`, then run `dotnet-dump analyze` and `clrstack -all`. You expect a thread inside the `while (reader.Read())` loop, blocked in an HTTP call, a PDF render or a file write. If instead the client is idle and its loop is waiting on the socket, capture packets and look for retransmits, as the article suggests.
3. **Mitigate.** `KILL` the head session. The job fails and can be rerun outside the tariff window. The docs note that `KILL` can take up to 30 seconds to complete.
4. **Fix the application:**
   - **Fetch fast, then work.** Read the page into memory, close the reader and commit, then render or call out.
   - **Page with short transactions.** Use keyset batches of a few thousand rows (illustrative), each its own short transaction.
   - **Set isolation explicitly.** Remove the ambient `TransactionScope` around reads, or set `IsolationLevel.ReadCommitted` explicitly.
5. **Fix the database.** Turn on `READ_COMMITTED_SNAPSHOT` so readers use row versions instead of shared locks. Test the tempdb version-store growth first. Alternatively, run the job under `SNAPSHOT`. If the instance is Business Critical, point the job at the read-only replica with `ApplicationIntent=ReadOnly`; check the current docs for your tier.
6. **Guardrail.** Capture the blocked process report through Extended Events. Alert on any head blocker in `ASYNC_NETWORK_IO` older than 30 seconds.

**3. Key trade-offs**

- **RCSI** removes reader-writer blocking but adds version-store load, and code that relied on blocking reads may behave differently.
- **Buffering a page in memory** costs client RAM; keyset paging bounds that.
- **The readable replica** has some lag, which is fine for statements but not for tariff checks.
- **Killing the head** costs a rerun of the job, which is cheap compared with minutes of blocked tariff changes.

#### Follow-up question and quick answer

> **Follow-up:** Why not add `WITH (NOLOCK)` to the job's SELECT and be done?
>
> **Quick answer:** NOLOCK reads uncommitted data, and it can skip rows or read them twice during page splits. That is unacceptable on billing statements. RCSI gives the same non-blocking read with committed, consistent data, and fixing the reader loop removes the stall itself.

> 🔗 **Go deeper:** [The blocking chain, head blocker first](#db-concurrency/h-1-the-blocking-chain-head-blocker-first) · [RCSI and snapshot isolation](#db-concurrency/h-rcsi-and-snapshot-isolation-reading-old-versions) · [Q552. One school's blocking chain exhausts pool workers](#sa-m12/h-q552-one-school-s-blocking-chain-exhausts-pool-workers)

### Q993. Session -2 orphaned distributed transaction blocks orders

> **Scenario.** A UK retailer's SQL Server VMs block order inserts for an hour behind a session with ID -2 that cannot be killed by session ID, after an application server crashed mid-transaction. Walk me through identifying the orphaned distributed transaction, resolving it without corrupting data, and redesigning so a dead coordinator cannot freeze orders again.

#### Architectural answer

**1. Root cause / core challenge**

The order service wrapped two resources in one `TransactionScope`, for example the orders database and a payments or stock database. The second connection promoted the transaction to MSDTC, with the application server's DTC as the coordinator. The server crashed after the **prepare** phase. SQL Server had voted yes and promised to commit or roll back on the coordinator's word, and that word never came. The `KILL` docs describe exactly this: unresolved distributed transactions belong to no real session, so SQL Server assigns them **session ID -2**. A prepared transaction keeps its locks, so order inserts queue behind it for as long as the coordinator stays down.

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
- Their `request_owner_guid` is the unit of work (UOW).
- `sys.dm_tran_active_transactions` for that UOW shows `transaction_type = 4` (distributed) and `transaction_state = 5`, which means prepared and waiting for resolution.

**2. Production architectural fix**

1. **Identify the UOW:**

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

2. **Get the real outcome; don't guess it.** The safest path is to bring the coordinator back. Restart the application server, or recover its DTC log onto a rebuilt host. Its DTC then re-contacts the participants and resolves the transaction itself, and nothing has to be decided by hand.
3. **If the coordinator is gone for good,** decide from evidence:
   - Look at the other participant. If payments committed its branch, you must **commit** here. If it has no trace of the branch, or rolled it back, **roll back**.
   - The application crashed mid-transaction, so the decision most likely never reached the commit phase, and rollback is the usual answer. Still, prove it before acting.
   - Then run `KILL 'D5499C66-E398-45CA-BF7E-DC9C194B48CF' WITH ROLLBACK;` (or `WITH COMMIT`), and follow it with `KILL '<uow>' WITH STATUSONLY`. Microsoft warns that a manual outcome "can affect an application", which is why you check the other side first.
4. **Reconcile.** The client got an error or a timeout, so match the affected orders against payment records. Refund or confirm each one.
5. **Leave `in-doubt xact resolution` alone in the moment.** It only sets a presumed outcome for recovery when DTC cannot resolve. The docs ask for the same setting on every participating instance, so treat it as a design decision, not an incident fix.
6. **Redesign so a dead coordinator cannot freeze orders:**
   - **Remove DTC from the order path.** Commit the order and an outbox row in one local transaction. A relay publishes the event, and payments consumes it idempotently. Cross-service failures become a saga with compensation, not a held lock.
   - **Make escalation fail loudly.** On .NET 7 and later, `TransactionManager.ImplicitDistributedTransactions` defaults to `false`, so an accidental escalation fails in test instead of silently enlisting DTC. Keep it that way. On .NET Framework services, alert whenever a `transaction_type = 4` transaction appears on the orders instance.
   - **Fail fast and alert.** Give the order insert a short lock timeout, and alert on any lock held by session -2 for more than 60 seconds (illustrative).

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Wait for the coordinator | No guessing, no inconsistency | Orders stay frozen until it is back |
| Manual KILL UOW | Unblocks in seconds | Choose wrongly and the two stores disagree |
| Outbox plus saga | No cross-store locks, survives crashes | Eventual consistency and compensation logic |
| Keep DTC with tuned timeouts | Least code change | A prepared transaction still waits for its coordinator |

#### Follow-up question and quick answer

> **Follow-up:** Couldn't you set `in-doubt xact resolution` to presume abort everywhere and never think about this again?
>
> **Quick answer:** Presuming abort trades blocking for silent inconsistency. If the coordinator had decided to commit and the payments side committed, the orders side would roll back and the stores would disagree with no error raised. It is a deliberate DR choice for recovery, and it doesn't replace removing DTC from the hot path.

> 🔗 **Go deeper:** [Why distributed transactions will not save you](#messaging-outbox/h-why-distributed-transactions-will-not-save-you) · [The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write) · [Q612. Orphaned prepared transactions hold back wraparound](#sa-m13/h-q612-orphaned-prepared-transactions-hold-back-wraparound)

### Q994. Arm64 fraud scoring reads half-initialised rules

> **Scenario.** After a buy-now-pay-later lender moves its fraud-scoring service to an Arm64 node pool to cut cost by 30%, about one request in a million reads a half-initialised rules object and scores zero risk; it never reproduces on x64 laptops. Walk me through reproducing it, proving it is a memory-ordering bug, and fixing it.

#### Architectural answer

**1. Root cause / core challenge**

First, rule out the myth that "Arm64 breaks object publication". The .NET memory model states that assigning an object to a location other threads can reach is a **release**. If you build a rules object completely and then store it in one shared field, any thread that reads that field sees the constructor's writes. The model's spec says this needs no explicit fences.

The bug is in the code that **doesn't** use that pattern. A typical reload looks like this:

```csharp
// buggy: state spread over fields, gated by a plain flag
_weights = LoadWeights();     // starts as an empty array
_threshold = LoadThreshold();
_ready = true;                // plain write
// request path
if (!_ready) return Fallback();
return Score(_weights, _threshold, req); // plain reads
```

Plain reads and writes may be reordered as long as single-thread behaviour is preserved:

- **The writer.** Nothing stops the `_ready` store becoming visible before the `_weights` store.
- **The reader.** The `_ready` read and the `_weights` read are independent loads, and the hardware may satisfy them out of order.

x64 hardware keeps stores in order and keeps loads in order, so the race stays latent there. Arm64's weaker ordering exposes it. A reader then sees `_ready == true` with the empty start-up array, no rule fires, and the score is zero. It is rare because the window is nanoseconds wide and opens only during start-up and rule reloads.

**How to prove it:**

- Tag every score with the rules version and the weight count.
- The zero-risk scores come only from Arm64 pods, cluster within seconds of a start-up or reload, and carry `weights = 0` with `ready = true`. That combination is impossible in program order.

**2. Production architectural fix**

1. **Contain it now.** Make the service fail closed: an empty or unversioned rule set routes the application to manual review, never to zero risk. Hold the pod's readiness probe until the first load completes. Re-score the zero-risk approvals made since the Arm64 move.
2. **Reproduce it on the right hardware.** Build a console harness around the real class. One writer thread reloads in a tight loop. One reader thread per core checks the invariant `_ready implies _weights.Length > 0` and counts violations.
   - Run it on an Arm64 VM or node.
   - Set `DOTNET_TieredCompilation=0` so the optimised code runs from the first call.
   - Expect a handful of violations per billion reads (illustrative) on Arm64, and zero on x64. This is the reason the laptops never show it.
3. **Prove the cause by changing one thing.** Replace only the flag accesses with `Volatile.Write(ref _ready, true)` and `Volatile.Read(ref _ready)`. Volatile writes are release and volatile reads are acquire. If violations drop to zero over the same iteration count, ordering was the cause. `DOTNET_JitDisasm=Score` works on the shipped runtime and shows the generated code before and after. On Arm64, look for plain loads becoming acquire loads.
4. **Ship the durable fix: one immutable snapshot, one reference.**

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

   Build the snapshot completely before publishing it, and never mutate it afterwards. Use `Interlocked.CompareExchange` if two reloads can race. Each request reads the reference once into a local and uses only that local.
5. **Guardrails:**
   - Run concurrency stress tests on Arm64 CI agents.
   - Add a review rule: no shared mutable fields, and no publication through a flag.
   - Add an architecture dimension to scoring telemetry, so the next platform move canaries one pool against the other.

**3. Key trade-offs**

- **Barrier cost.** Acquire and release on Arm64 cost little next to a scoring call, so measure before worrying.
- **Allocation on reload.** An immutable snapshot allocates on every reload, which is rare and cheap. In return, readers are lock-free and always consistent.
- **A `lock` is simpler** but adds contention on every request.
- **Fail closed** sends some good customers to review during start-up. Readiness gating keeps that close to zero.

#### Follow-up question and quick answer

> **Follow-up:** So was the code correct on x64, and Arm64 is the problem?
>
> **Quick answer:** No. The code was always wrong under the .NET memory model, which allows the JIT to reorder or hoist those plain accesses on any architecture. x64 hardware happened to hide it. The contract is the memory model, not the CPU you tested on.

> 🔗 **Go deeper:** [Q417. Concurrent Dictionary writes pin four cores](#sa-m09/h-q417-concurrent-dictionary-writes-pin-four-cores) · [Q463. Singleton rules cache captures a DbContext](#sa-m10/h-q463-singleton-rules-cache-captures-a-dbcontext)

### Q995. Duplicate welcome invoices from a GetOrAdd race

> **Scenario.** A subscription-billing SaaS sends about 40 duplicate welcome invoices a day, always for sign-ups whose two API calls arrive within milliseconds, and code review finds nothing wrong with its `ConcurrentDictionary` cache. Walk me through building a reproduction that forces the interleaving, and how you confirm and fix the root cause.

#### Architectural answer

**1. Root cause / core challenge**

The cache looks like this:

```csharp
_accounts.GetOrAdd(customerId, id => CreateAccountAndSendWelcome(id))
```

Reviewers see a thread-safe dictionary and move on. The `GetOrAdd` docs are explicit: the `valueFactory` delegate runs **outside the locks**, and when two threads call `GetOrAdd` at once, the factory "may be called multiple times, but only one key/value pair will be added". The dictionary stays correct, because one account object wins. The **side effects** inside the factory are not undone, so both calls create a billing account and send an invoice. The race needs two calls for the same customer within the factory's duration. That fits the client firing "create subscription" and "start trial" together.

There is a second suspect. If the two calls land on **different replicas**, each pod's cache misses independently, and no in-process fix helps. Settle which case you have before changing code.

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

1. **Confirm it in production.** Log or count each factory invocation with the customer ID, pod name and trace ID. For each duplicate pair, check whether the two factory runs share a `cloud_RoleInstance`. Same instance: it is the `GetOrAdd` race. Different instances: it is a cross-replica race, so fix that too.
2. **Force the interleaving in a test.** Use a gate in the fake invoice sender. It holds the first factory until the second one has also entered, so the race happens on every run instead of one in thousands:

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

   Today the test fails every time. After the fix it passes, and the gate simply times out, because the second caller never reaches the factory.
3. **Fix in process.** Cache `Lazy<Task<Account>>` values. `Lazy` defaults to `ExecutionAndPublication`, so only one thread runs the body. Watch out: with an initialisation method, `Lazy` **caches exceptions**. Remove the entry when the task faults, or one failed sign-up stays failed forever.
4. **Fix across replicas, which is the real guarantee.** Make the side effect idempotent in the database:
   - Insert into `WelcomeInvoice` with the customer ID as the primary key, in the same transaction as an outbox row.
   - A duplicate-key error means another call already did the work, so treat it as success.
   - The relay sends the email from the outbox.

   The cache goes back to being only a cache.
5. **Clean up and guard:**
   - Void the duplicates and send a short apology note.
   - Run a daily reconciliation query that counts welcome invoices per customer.
   - Add a review rule: no I/O or side effects inside `GetOrAdd` or `AddOrUpdate` factories.

**3. Key trade-offs**

| Fix | Covers | Cost |
|---|---|---|
| Lazy values per key | Threads in one pod | Exception caching to manage; no help across pods |
| One global lock | Threads in one pod | Serialises every sign-up |
| Database unique key plus outbox | All pods, retries and replays | A schema change and an outbox relay |

Do both: `Lazy` saves wasted work, and the key guarantees correctness.

#### Follow-up question and quick answer

> **Follow-up:** Why not check "invoice already sent?" in the database before sending?
>
> **Quick answer:** A check followed by a send is the same race one layer down: both calls read "not sent", then both send. Only an atomic operation closes it, such as a unique-key insert, a conditional write or a compare-and-swap, so the second caller loses at the database.

> 🔗 **Go deeper:** [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works) · [The transactional outbox: the dual-write trap](#services-resilience/h-the-transactional-outbox-the-dual-write-trap) · [Q215. Idempotency keys for a timed-out debit](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit)

### Q996. Check-then-upload race overwrites another firm's document

> **Scenario.** A legal-documents SaaS checks whether a blob exists before uploading under a generated name. Twice this year, one law firm's document was overwritten by another firm's, and a client opened it. Walk me through reproducing the race across replicas, proving it with storage logs, fixing it with conditional writes, and handling the disclosure.

#### Architectural answer

**1. Root cause / core challenge**

Two flaws combine.

- **Check-then-act.** `ExistsAsync` and the upload are two separate requests. Two replicas can both get "not found" and then both write. Blob Storage is last-writer-wins unless the write itself carries a condition.
- **A name that can collide across tenants.** Suppose the name is a timestamp to the second plus the original file name, with no tenant prefix. Two firms uploading `Engagement letter.pdf` in the same second then get the same key. Both firms' rows point at one blob, and nothing on the read path checks that the bytes are the ones firm 1 wrote.

So the race only exposes the deeper gaps: no tenant boundary in the key and no integrity check on read. A rare collision plus a window of a few milliseconds fits "twice this year".

**How to prove it.** `StorageBlobLogs` must already flow through a diagnostic setting. For the affected `ObjectKey`, expect:

1. two existence checks that return 404 (confirm which operation name `ExistsAsync` records);
2. two successful writes (`PutBlob`, or `PutBlockList` for staged uploads) from different `CallerIpAddress` values, milliseconds apart, with an empty `ConditionsUsed`;
3. a later `GetBlob` for firm 1's user that returns the **second** write's `Etag`.

```kusto
// shape only - columns per the StorageBlobLogs reference
StorageBlobLogs
| where OperationName in ("PutBlob", "PutBlockList") and StatusCode == "201"
| summarize writes = count(), callers = dcount(CallerIpAddress),
            first = min(TimeGenerated), last = max(TimeGenerated) by ObjectKey
| where writes > 1   // every key written more than once: the breach scope
```

**How to reproduce it across replicas.** Run two instances, for example two pods, against a test storage account. Inject a name generator that returns the same key to both, add a test-only delay between the check and the write, and release both at a shared start time. Over 1,000 paired uploads (illustrative), nearly every pair should overwrite. After the fix, the same harness must show zero overwrites and exactly one rejected write per pair.

**2. Production architectural fix**

1. **Contain.** Turn on blob versioning and soft delete if they are off. From then on, an overwrite keeps the old state as an immutable previous version. This doesn't recover past overwrites, so look in backups or the firm's own copy. Revoke outstanding SAS tokens for the affected blobs.
2. **Make the write the check.** Delete `ExistsAsync` and send `If-None-Match: *`, which fails the write if the blob exists. For staged uploads, `Put Block List` carries the condition; `Put Block` doesn't support one.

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

   The REST page lists 412 for an unmet write condition, and the SDK says a non-overwriting upload "throws if the blob already exists", so handle 409 and 412.
3. **Put the tenant in the key.** Use a random GUID under a tenant prefix, or a container per tenant, so even a collision can't cross firms.
4. **Bind reads to writes.** Store the ETag and version ID at upload. Read that version, or use `If-Match` with the stored ETag. On a mismatch, fail closed and alert.
5. **Guard.** Run the query above nightly as an alert, and the two-replica harness in CI.

**Disclosure.** Treat this as a personal data breach of privileged material.

- As processor, the SaaS tells **both** firms (the controllers) without undue delay (GDPR Article 33(2)). Check the data processing agreements for shorter deadlines.
- The firms decide on notifying the regulator within 72 hours of awareness, and on telling the people affected where the risk is high (Article 34).
- Give facts: which documents and versions, when, and who opened them, from `GetBlob` logs and the app's audit trail. Scope over the full log retention, because "twice" is what you know, not what you have proven. If the first incident was never reported, report it now.
- Keep the review blameless: the API allowed an unconditional overwrite and the schema allowed a tenant-free key.

**3. Key trade-offs**

- **Conditional writes** cost nothing and remove the race, but callers must handle 409 or 412.
- **Container per tenant** isolates cleanly, at the price of per-tenant SAS and RBAC.
- **Versioning** adds storage cost on every overwrite. Lifecycle rules can expire old versions, except under legal hold.
- **ETag-bound reads** fail an edit made outside the app, which is the right failure for legal documents.

#### Follow-up question and quick answer

> **Follow-up:** Why not take a blob lease or a Redis lock around the existence check instead?
>
> **Quick answer:** You can't lease a blob that doesn't exist yet. A distributed lock adds a dependency, its own expiry races and another outage path. `If-None-Match: *` makes the storage service the single arbiter in one request.

> 🔗 **Go deeper:** [Optimistic concurrency with ETags: no lost updates](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates) · [Azure Blob Storage](#azs-storage/h-azure-blob-storage) · [Q216. Cross-tenant replay of cached idempotency keys](#sa-m05/h-q216-cross-tenant-replay-of-cached-idempotency-keys)

### Q997. Checkout falls to 71 percent in both regions

> **Scenario.** At 02:10, a global marketplace's checkout success rate falls from 99.9% to 71% in both regions; nothing was deployed tonight, the Azure status page is green, and two dashboards disagree. Walk me through your first 30 minutes as incident commander: what you check, in what order, and what you mitigate before knowing the cause.

#### Architectural answer

**1. Root cause / core challenge**

The cause is unknown by definition. The challenge is to run the response so it isn't lost to three traps.

- **"Both regions" points away from regional infrastructure.** Look for something shared: a payment provider, a fraud or tax service, DNS, a certificate or secret, a feature flag, a global config store, a WAF rule update or a 02:00 batch job.
- **"Nothing deployed" is not "nothing changed".** Flags, config, expiring credentials, managed-rule updates, quotas and third parties all change without a release.
- **"Status page green" proves little.** Learn describes the Azure status page as a global view, best for incidents with widespread effect. Your subscriptions' view is Service Health and Resource Health.

The dashboards disagree because they measure different things: one may count HTTP 200s whose body says "declined", ignore `itemCount` on sampled telemetry, or show a final bucket still ingesting. The incident commander (IC) doesn't arbitrate dashboards at 02:15; the IC picks the number closest to the customer and moves on.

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

1. **Minutes 0–5: take command.** Declare Sev 1 and name the four roles: IC, ops lead, comms lead and scribe. Open one bridge and one channel. The IC doesn't debug. The scribe starts the timeline at 02:10.
2. **Minutes 5–10: one trusted number.** Use unsampled business counts: orders committed per minute against the same minute last week, plus the payment provider's own authorisation rate. Assign one person to reconcile the dashboards later, not now. To check for ingestion lag, compare `ingestion_time()` with `TimeGenerated`.
3. **Minutes 10–15: the shape of the failure.** Is it 29% of all checkouts, or 100% of one payment method, one provider, one app version or one card scheme? A clean split points straight at the lever.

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

4. **Minutes 10–20: what changed, in parallel.** Query Azure Resource Graph `resourcechanges` for the last six hours; it records `changedBy` and `clientType`, and records appear within about five minutes. Check App Configuration revisions, Key Vault expiry dates, jobs that ran around 02:00, provider status pages and Service Health. If Azure is implicated, open a highest-severity support case, but don't wait for it.
5. **Minutes 15–25: mitigate before you know the cause.** Use levers that are reversible and show an effect within about five minutes. Change one at a time, and have the scribe log each.
   - Fail over the failing payment method to the secondary provider.
   - Switch off an optional step such as coupons or address validation.
   - Let fraud scoring fail open under a value cap that risk has pre-approved.
   - Roll back the latest flag or config change, even one that "can't be related", and pause the 02:00 job.
6. **Every 15–30 minutes: communicate** impact, actions and the next update time on the status page and to stakeholders.
7. **Minute 30:** mitigated and holding, or the next lever and a possible handover. Preserve logs; no destructive clean-up.

**3. Key trade-offs**

| Lever | Gain | Risk |
|---|---|---|
| Fail over the payment provider | Fast recovery if the provider is the cause | Higher fees, different decline rates |
| Fraud fail-open under a cap | Restores conversion | Fraud loss, which needs pre-agreed limits |
| Roll back the last config change | Cheap and reversible | May mask the real cause, so capture state first |
| Wait for the root cause | Precise fix | Every minute costs 29% of orders |

#### Follow-up question and quick answer

> **Follow-up:** The ops lead is sure it's the payment provider and wants to spend 20 minutes on their bridge. Do you allow it?
>
> **Quick answer:** Only with a time box and in parallel. Someone else tests the lever that settles it, routing 10% of that method to the secondary provider. If success recovers on that slice, fail over fully. If it doesn't, the theory is dead in five minutes rather than 20.

> 🔗 **Go deeper:** [The first 15 minutes](#sre-incident-command/h-the-first-15-minutes) · [The four roles](#sre-incident-command/h-the-four-roles) · [Q182. Plan B for a global Front Door outage](#sa-m04/h-q182-plan-b-for-a-global-front-door-outage)

### Q998. DORA reporting, privilege and blameless review after a payments outage

> **Scenario.** An EU payments firm's card authorisations fail for 90 minutes on a Friday evening. Under DORA it must classify the incident and notify its regulator within hours, the cause is unknown, and legal wants the post-mortem kept privileged. How do you run communications, regulatory reporting and a blameless review without them undermining each other?

#### Architectural answer

**1. Root cause / core challenge**

Three workstreams run on different clocks for different audiences, and they collide when one document tries to serve all three. First, correct the clock. DORA, Regulation (EU) 2022/2554, has applied since 17 January 2025. Under the reporting RTS, Delegated Regulation (EU) 2025/301, Article 5:

| Report | Deadline |
|---|---|
| Initial notification | Within **4 hours of classifying** the incident as major, and no later than **24 hours after becoming aware** of it |
| Intermediate report | Within 72 hours of the initial notification, then updated when regular activities are recovered |
| Final report | Within one month of the latest intermediate report |

So the clock runs from classification, capped from awareness, not from the outage. **Friday evening matters:** Article 5(4) moves a weekend deadline to noon on the next working day, but Article 5(5) excludes initial and intermediate reports from credit institutions, central counterparties, trading-venue operators and NIS2 essential or important entities, and authorities can disapply it for significant entities. Assume the clock runs through the weekend unless compliance confirms otherwise.

**Classification** follows the classification RTS, Delegated Regulation (EU) 2024/1772. An incident is major if it affects **critical services** and either involves malicious unauthorised access that may lead to data loss, or meets **two or more** other thresholds. For this outage:

| Criterion (Art. 9) | Threshold | This outage |
|---|---|---|
| Clients and transactions | More than 10% of clients or of daily transactions, more than 100,000 clients, and others | Likely met: Friday-evening volume |
| Duration or downtime | Over 24 hours, or downtime over 2 hours | **Not met** at 90 minutes |
| Geographical spread | Two or more Member States | Met if the firm serves several |
| Reputational, economic | Media or complaints, or more than EUR 100,000 | Check |

Card authorisation is a critical service, so the outage is likely major even though 90 minutes misses the downtime threshold. Article 8(2) can also add up recurring incidents with the same apparent root cause.

Then the tension:

- **Regulators** need early facts that are allowed to be incomplete.
- **Clients** must be told without undue delay where their financial interests are affected (DORA Article 19(3)).
- **Engineers** need a candid account to learn from.
- **Legal** wants privilege. Privilege rules vary by jurisdiction, so counsel decides. But facts are not privileged, and DORA Article 13 requires a post-incident review whose changes may have to be shown to the authority.

**2. Production architectural fix**

1. **Separate the roles.** The IC runs the restoration. A **regulatory reporting lead** from compliance owns classification and the clock. The comms lead owns client and public messages. A legal liaison advises all three. One fact base, the scribe's timeline, feeds every output, so the status page, client notices and regulator reports always match. The regulator will compare them.
2. **Classify from data, not memory.** Pre-build a view over the **unsampled** authorisation ledger: failed authorisations against the daily average as the RTS defines it, distinct clients, Member States and running duration. Record the decision with a timestamp and its evidence. Sampled telemetry is for debugging, not regulatory counts.
3. **File early, file honestly.** The initial notification states facts, impact estimates and actions, and says "cause under investigation". DORA expects updates; it doesn't expect certainty. Use the ITS templates, Implementing Regulation (EU) 2025/302, prefilled from the fact base.
4. **Write two documents, in parallel:**
   - **The engineering review:** blameless and factual, with timeline, contributing factors and owned actions, and no speculation about liability. It is shared widely and feeds the final report.
   - **The legal assessment:** directed by counsel and privileged where the law allows, covering contractual, scheme and regulatory exposure.

   Legal reviews the engineering review's wording, but doesn't remove facts or delay it.
5. **Never trade candour for privilege.** Engineers who fear their words will be used against them stop writing, and then the final report has no root cause. Blameless language ("the retry policy allowed...") serves both sides.
6. **Rehearse it.** Run game days with a compliance participant and a running regulatory clock, keep templates ready, and test the authority's out-of-hours reporting channel.

**3. Key trade-offs**

- **Separate documents** cost duplicated effort and need tight version control. The gain is that privilege protects analysis without hiding facts.
- **Early filing** may need corrections later. Late filing is itself a breach.
- **Treating the incident as major when unsure** costs reporting effort. Down-classifying wrongly costs credibility with the supervisor.
- If the firm is a significant credit institution, its reports also flow to the ECB, so expect tighter scrutiny.

#### Follow-up question and quick answer

> **Follow-up:** Counsel says "don't write anything down until we've reviewed it". What do you do?
>
> **Quick answer:** Agree that analysis and opinions go through counsel, but insist the factual timeline is captured now, because memory decays within hours and the regulator needs facts within the deadline. Offer a structure counsel can live with: facts and actions in the review, and conclusions about liability in counsel's document.

> 🔗 **Go deeper:** [The status page rhythm](#sre-incident-command/h-the-status-page-rhythm) · [Template 3: communications templates](#sre-incident-command/h-template-3-communications-templates) · [Psychological safety: the input to every postmortem](#sre-postmortems-chaos/h-psychological-safety-the-input-to-every-postmortem)

### Q999. Same config outage three times and actions that never land

> **Scenario.** A telecom's self-service portal has suffered the same class of outage three times in a year, a configuration change pushed to every region at once, and each post-mortem closed with "add monitoring" and "be more careful". How do you restructure post-mortem actions, their tracking and the error-budget policy so the system actually changes?

#### Architectural answer

**1. Root cause / core challenge**

The three outages share one systemic cause: **configuration travels on a faster, less safe path than code.** It skips validation, staged rollout and automatic rollback, and lands in every region at the same moment. Each post-mortem treated its incident as a one-off, so nobody named the class.

The actions failed for structural reasons:

- **"Be more careful"** asks a person to be the control. Every review pointed at people, so the system never changed.
- **"Add monitoring"** only shortens detection. A config applied everywhere at once breaks everything before any alert fires. Monitoring doesn't shrink the blast radius.
- **Neither action is verifiable.** There is no owner, no done state and no tracking, so both close on paper.
- **Nothing enforced priority.** Without a working error-budget policy, feature work resumed after each review.

The Google SRE workbook says it plainly: a post-mortem without follow-up action is, to users, the same as no post-mortem.

**How to prove the pattern:**

- Tag every incident with a **failure class** and sum the error budget each class consumed.
- Audit the action items: what share is closed, verifiable and of the "prevent" type.

Expect the config-push class to dominate the budget and the actions to be mostly "detect" or behavioural.

**2. Production architectural fix**

1. **Run one thematic review across all three incidents.** Use contributing factors, not a single root cause:
   - config bypasses the pipeline;
   - the config store is global;
   - there is no schema validation or dry run;
   - health checks don't exercise config paths;
   - rollback is manual.
2. **Rewrite the actions with a hierarchy of controls:** eliminate, then engineer a guardrail, then detect, then train.

| Old action | Rewritten action | Type | Done when |
|---|---|---|---|
| Be more careful | Config changes flow through the deployment pipeline only; direct writes to the store are denied by RBAC | Prevent | Portal write attempt fails in a test |
| (none) | Progressive exposure: canary ring of one region at 5%, bake time in hours, then the region, then the rest | Prevent | Rollout logs show rings on three consecutive changes |
| (none) | Schema validation and a dry run per region before promotion | Prevent | A broken config is rejected in CI |
| (none) | Automatic halt and rollback when the canary's burn rate exceeds the threshold | Mitigate | A game day proves rollback under 10 minutes (illustrative) |
| Add monitoring | SLI alert on portal journeys, tagged with the config version | Detect | The alert fires in a game day with a runbook link |

   These follow Microsoft's safe deployment practices (Well-Architected OE:11): a feature flag or configuration update is a deployment like any other, and bake time is measured in hours and days rather than minutes.
3. **Track actions like product work.**
   - Each item lives in the engineering backlog, not in the post-mortem document.
   - Each has one owner, a priority, a due date set by priority and a verifiable end state.
   - Closure needs evidence: a merged change, a test or a game-day result.
   - A weekly review lists overdue items. An overdue P0 escalates to the engineering director.
   - Publish two numbers: repeat incidents by class and median time to close.
4. **Adopt an error-budget policy with teeth,** modelled on the SRE workbook example:
   - Over the 4-week budget: halt all changes except P0 and security fixes until the service is back within its SLO. Config changes count as changes.
   - A single incident using more than 20% of the 4-week budget: a post-mortem with at least one P0 action.
   - One outage class using more than 20% of the budget in a quarter: a P0 item in the next quarter's plan.

   The product and engineering heads sign the policy, with a named escalation path for disputes.
5. **Close the loop.** Re-run the class as a chaos experiment once the guardrails ship. A bad config in the canary ring must stop and roll back on its own.

**3. Key trade-offs**

- **Ringed config rollout** turns a five-minute change into hours. Keep an emergency path that is faster but still validated, with named approvers.
- **Freezes under the budget policy** delay features. That is the point, but only if leadership honours them.
- **Evidence-based closure** slows paper closure and makes the action list look worse at first.
- **Regional config stores** can drift. Pin each region to a versioned snapshot and report the differences.

#### Follow-up question and quick answer

> **Follow-up:** Product says a two-week freeze will miss a launch commitment. Who decides?
>
> **Quick answer:** The policy names the decider in advance, usually the executive who owns both reliability and the launch. They can grant an exception in writing, with the risk stated. What they can't do is let the exception go unrecorded, because unrecorded exceptions are how the policy quietly dies.

> 🔗 **Go deeper:** [Action items that actually close](#sre-postmortems-chaos/h-action-items-that-actually-close) · [The error budget policy: freeze rules, release gating and exceptions](#sre-slos/h-the-error-budget-policy-freeze-rules-release-gating-and-exceptions) · [Q186. One global policy edit takes down 30 teams](#sa-m04/h-q186-one-global-policy-edit-takes-down-30-teams)

### Q1000. Clean-up script deletes production and the request for a name

> **Scenario.** An engineer at a mobile-gaming studio ran a clean-up script against production instead of a test subscription, deleting a resource group and taking matchmaking down for five hours; an executive asks for the engineer's name. How do you run a blameless post-mortem that finds the system's causes, and which actions really prevent a repeat?

#### Architectural answer

**1. Root cause / core challenge**

"Human error" is where the investigation starts, not where it ends. Another engineer, on another tired evening, would have done the same, because the system made it easy. The likely contributing factors:

- **Standing access.** The person's everyday identity held delete rights in production, all the time.
- **Ambient targeting.** The script deleted in whatever subscription the CLI context held. It took no explicit target, ran no dry run and asked for no confirmation.
- **Look-alike environments.** Test and production sat in the same tenant with near-identical names.
- **No deletion guardrail.** There was no `CanNotDelete` lock, no deny setting and no `denyAction` policy on the matchmaking resource group.
- **Slow recovery.** Five hours means the group couldn't be redeployed from code quickly, or its data had to be restored by hand. That is a second, separate failure.

**Answering the executive.** Decline politely and offer what they actually need. A name fixes nothing. It tells every engineer to hide the next near-miss, and the next person with the same access will make the same mistake. Offer instead: the impact, the system causes, the actions with owner roles and dates, and when the risk is closed. Blameless doesn't mean nobody is accountable. Leadership is accountable for the controls. Reckless or malicious conduct is a separate HR or security process, and nothing in the evidence suggests it here.

**How to prove the causes:**

- **Activity Log:** the resource-group delete, the caller, the client and the correlation ID.
- **Resource Graph `resourcechanges`:** every `Delete` record under that correlation ID.
- **Role assignments:** the RBAC assignments in force at the time.
- **Recovery timeline:** a minute-by-minute record, split into detect, decide, redeploy and restore data.

**2. Production architectural fix**

**Run the review well.**

- A facilitator outside the person's reporting line runs it.
- Talk to the operator privately first. Ask what the terminal showed, what they expected and why the target looked right.
- The document says "the operator", never a name.
- Write contributing factors, not a root-cause sentence.

**Actions, strongest first:**

1. **Remove standing production rights.** Day-to-day identities get Reader in production. Write roles become PIM-eligible, with MFA, justification, approval and a short activation time. Routine changes run only through the pipeline's identity.
2. **Make deletion hard.**
   - **Locks.** A `CanNotDelete` lock on each production resource group blocks deleting the whole group, even for Owners. Removing a lock needs `Microsoft.Authorization/locks/*`, which Owner and User Access Administrator hold, so pair locks with PIM.
   - **Deployment stacks.** For IaC-managed estates, use a stack with `denyDelete` that excludes the pipeline identity. A stack allows at most five excluded principals, so exclude groups.
   - **Azure Policy.** A `denyAction` policy adds a backstop at management-group scope:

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
   - It doesn't stop subscription deletion or deletes of non-indexed resources.
   - Locks, deployment stacks and policy assignments are exempt from it.

   Start with `auditAction` to see what it would block before you enforce it.
3. **Make the scripts safe by default.**
   - Require an explicit `--subscription` argument.
   - Dry-run by default, printing the resources and counts it would delete.
   - Refuse any target tagged `environment=prod`.
   - Run destructive automation only as an approved pipeline job.
4. **Separate the environments.** Use separate management groups, and for production a separate tenant or at least separate identities. Give production a distinct naming scheme and a visible shell-prompt cue.
5. **Shrink the five hours.** The matchmaking stack must redeploy from IaC, and its data must restore from a vault in another subscription. Run a quarterly game day that deletes the staging copy and measures time to recover against an agreed RTO.

**3. Key trade-offs**

| Control | Prevents | Cost |
|---|---|---|
| PIM for production writes | Accidents with standing access | Friction during incidents, so keep a fast approval path |
| Locks or `denyDelete` | Deleting the whole group | Planned decommissions need a deliberate, logged unlock or exemption |
| `denyAction` policy | Tagged deletes estate-wide | Untagged and non-indexed resources slip through, so audit the tags |
| Recovery drills | Long outages from any cause | Staging capacity and engineering time each quarter |

#### Follow-up question and quick answer

> **Follow-up:** The executive replies, "So nobody is accountable?"
>
> **Quick answer:** Accountability moves to the people who own the controls. Each action has an owner role and a date, and the review reports progress to the executive until every item closes. That changes the outcome. Naming one engineer only changes what the next engineer is willing to report.

> 🔗 **Go deeper:** ["Human error" is where the investigation starts](#sre-postmortems-chaos/h-human-error-is-where-the-investigation-starts) · [Resource locks and their traps](#az-governance-policy/h-resource-locks-and-their-traps) · [Q929. Blueprints to deployment stacks before switch-off](#sa-m19/h-q929-blueprints-to-deployment-stacks-before-switch-off)


> **Module 20 is complete, and so is the encyclopedia: all 1,000 answers are published.** The titles are in [Index Part 1](#sa-index-1), [Part 2](#sa-index-2), [Part 3](#sa-index-3) and [Part 4](#sa-index-4); each question number there links straight to its answer.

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
