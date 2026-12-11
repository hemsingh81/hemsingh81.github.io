---
title: Module 17 answers · Data Engineering and Lakehouse Pipelines (Q801–Q850)
track: Solution Architect Interview Encyclopedia
date: 2026-12-11
summary: Full architectural answers to the Module 17 scenarios on running data pipelines that stay correct at scale: Azure Data Factory integration runtimes, Mapping Data Flows and tumbling windows, the move to Fabric Data Factory and its capacity model, OneLake shortcuts and mirroring, Delta Lake concurrency, file layout, liquid clustering, deletion vectors and VACUUM, Spark on Databricks and Fabric, change data capture and streaming, and governance, erasure and quality gates, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 17 of the [Solution Architect Interview Encyclopedia](#sa-index-4). The questions ask you to run data pipelines that stay correct at scale: Data Factory runtimes, data flows, triggers and concurrency; the move to Fabric Data Factory, OneLake and capacity; Delta Lake internals; Databricks and Spark at scale; CDC, Debezium and streaming; and governance, security and medallion design.

**All 50 answers are here: Q801–Q850.** The titles are also listed in [Index Part 4](#sa-index-4/h-module-17-data-engineering-etl-lakehouse-pipelines-q801-q850). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid), [Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns), [Module 6 answers](#sa-m06) (messaging and event streaming), [Module 7 answers](#sa-m07) (GenAI, LLMs and RAG), [Module 8 answers](#sa-m08) (AI agents and Responsible AI), [Module 9 answers](#sa-m09) (.NET runtime and concurrency), [Module 10 answers](#sa-m10) (.NET web APIs and data access), [Module 11 answers](#sa-m11) (caching and distributed state), [Module 12 answers](#sa-m12) (Azure SQL and SQL Server), [Module 13 answers](#sa-m13) (PostgreSQL at scale), [Module 14 answers](#sa-m14) (NoSQL and globally distributed databases), [Module 15 answers](#sa-m15) (cloud data warehouses, Snowflake and analytics) and [Module 16 answers](#sa-m16) (vector databases and hybrid search).

Product behaviour, defaults, limits, versions and retirement dates were checked against Microsoft Learn, the Azure Databricks, Delta Lake, Apache Spark and Debezium documentation in December 2026, and the pages relied on are listed under Sources. Where a scenario assumes something the documentation does not confirm, the answer says so. Anything that could not be confirmed is marked "check the current docs", and SQL, JSON, Python or shell snippets marked "shape only" show the idea rather than a tested script. Timings and volumes not in a scenario are illustrative. No prices are given. All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, the hidden limit or coupling, and how to prove it with a metric, log or query. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail, with the exact Azure settings and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs and when you would choose differently. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## Azure Data Factory: integration runtimes, Mapping Data Flows, tumbling windows and concurrency (Q801–Q810)

### Q801. Saturated four-core self-hosted IR

> **Scenario.** A building society copies 40 on-premises SQL Server databases nightly through one self-hosted integration runtime on a four-core VM. Since a branch-ledger source was added, copies queue for hours at 100% CPU and the 06:00 regulatory extract runs late. What is saturating, and how do you scale out the runtime and remove its single point of failure?

#### Architectural answer

**1. Root cause / core challenge**

The self-hosted IR (SHIR) is the copy engine, not a relay. Every copy reads, converts, serialises and uploads on the node's own CPU. Four cores and 8 GB is Microsoft's *recommended minimum*, and it now carries 40 databases plus a heavy new source.

Two limits interact:

- **The concurrent jobs limit.** Each node gets a default limit worked out from its cores and RAM. Jobs above it wait in the IR queue.
- **CPU.** The branch-ledger copies probably use parallel reads (`parallelCopies` or partitioned source reads), so one copy runs many threads. The node hits 100% CPU *before* it reaches its job limit, so every job slows down and the queue grows.

A SHIR has no per-job priority, so the 06:00 extract waits behind whatever arrived first. With one node, any patch, hibernation or expired version stops the whole night.

**How to prove it:**

- Azure Monitor metrics per node: `IntegrationRuntimeCpuPercentage`, `IntegrationRuntimeAvailableMemory`, `IntegrationRuntimeQueueLength` and `IntegrationRuntimeAverageTaskPickupDelay` (shown as "queue duration").
- The node view shows "Concurrent Jobs (Running/Limit)".
- In each copy's output, `durationInQueue.integrationRuntimeQueue` and the queue stage in `executionDetails` show how long the extract waited, compared with how long it actually ran.
- Compare a week before and a week after the branch-ledger change.

**2. Production architectural fix**

1. **Protect tomorrow's 06:00 run first.**
   - Start the regulatory extract before the branch-ledger loads.
   - Cap the branch-ledger ForEach `batchCount` low, for example 4. The default is 20 and the maximum is 50.
   - Lower its `parallelCopies`.
   - Do *not* raise the concurrent jobs limit. Learn says to scale up concurrency only when CPU and memory are under-used, and here CPU is pinned.
2. **Scale out and remove the single point of failure.**
   - Add nodes to the logical SHIR, up to the **four-node maximum**.
   - Put each node on a separate host, in a separate patch ring, and size it well above the minimum (8 cores is illustrative).
   - Turn on "Remote access to intranet" on the first node before you register the others.
   - The IR's concurrency limit becomes the sum of the nodes' limits. Nodes run active-active, with one acting as dispatcher.
   - With several nodes, auto-update runs one node at a time, so updates cause no downtime.
   - Keep linked-service credentials in Key Vault, so the nodes never drift out of credential sync.
3. **Isolate the heavy source.** A SHIR can't send a job to a particular node, so isolation means **separate IRs**:
   - `shir-ledger` on its own VMs for the branch ledger;
   - `shir-core` for the other 40 databases and the regulatory extract.
   - Only one SHIR can be installed per machine, so each IR needs its own VMs.
4. **Schedule for priority.**
   - Run the regulatory extract on its own trigger with slack, for example at 04:30.
   - Start the branch-ledger window only after the extract succeeds, or end it by a hard cut-off.
5. **Guardrails.**
   - Alert on CPU above 80% for 15 minutes, queue duration above zero for 10 minutes, or fewer than 2 available nodes.
   - Alert if the extract hasn't finished by 05:30, and load-test every new source.

```mermaid
flowchart LR
  ADF["Azure Data Factory"] --> CORE["shir-core<br/>2 to 4 nodes"]
  ADF --> LEDG["shir-ledger<br/>2 nodes"]
  CORE --> DBS["40 SQL Server databases<br/>and 06:00 extract"]
  LEDG --> BL["Branch-ledger SQL Server"]
  CORE --> LAKE["Storage Account<br/>ADLS Gen2"]
  LEDG --> LAKE
  MON["Azure Monitor<br/>CPU, queue, nodes"] -.-> CORE
  MON -.-> LEDG
```

```kusto
// shape only - needs IR metrics routed to Log Analytics
AzureMetrics
| where ResourceProvider == "MICROSOFT.DATAFACTORY"
| where MetricName in ("IntegrationRuntimeCpuPercentage",
    "IntegrationRuntimeQueueLength",
    "IntegrationRuntimeAverageTaskPickupDelay")
| summarize avg(Average), max(Maximum) by MetricName, bin(TimeGenerated, 5m)
| render timechart
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| More nodes in one IR | HA and throughput with one name to manage | Up to four nodes only; more Windows VMs to patch and license |
| A separate IR for the ledger | The noisy source can't starve the regulatory extract | Two IRs to monitor and update |
| A bigger VM only | Quick | Still a single point of failure |
| Scheduling by priority | No extra spend | Fragile if volumes keep growing |

For a growing source, cut volume with incremental or CDC extraction before buying nodes.

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise the concurrent jobs limit to 40 so nothing queues?
>
> **Quick answer:** The node is CPU-bound, not limit-bound. More concurrent jobs would add context switching and load on the source databases, and every copy would get slower. Learn reserves that setting for nodes whose CPU and memory are under-used while activities still time out.

> 🔗 **Go deeper:** [Integration runtimes: Azure, Self-Hosted and Managed VNet](#de-adf-orchestration/h-integration-runtimes-azure-self-hosted-and-managed-vnet) · [Hard boundaries and costs](#de-adf-orchestration/h-hard-boundaries-and-costs)

### Q802. Parquet sink exposes missing Java on hosts

> **Scenario.** A logistics firm switches its on-premises copy sink from CSV to Parquet in ADLS Gen2. Every copy through its self-hosted integration runtime now fails, while the same pipeline succeeds on the Azure IR for cloud sources. Which hidden host dependency did the format change expose, and how do you build hosts so it never recurs?

#### Architectural answer

**1. Root cause / core challenge**

On a self-hosted IR, the IR machine creates the file. CSV needs nothing extra, but Parquet and ORC serialisation needs a **Java runtime on the host**. The Azure IR succeeds because Microsoft manages that compute. CSV had never exercised the dependency.

How the IR finds Java:

- It checks the registry key `SOFTWARE\JavaSoft\Java Runtime Environment\{Current Version}\JavaHome` for a JRE first.
- If that isn't found, it reads the system variable `JAVA_HOME` for OpenJDK.
- The 64-bit IR needs a **64-bit** Java.
- ORC also needs the Microsoft Visual C++ 2010 Redistributable.

**The docs disagree on the version.** The SHIR prerequisites page now asks for a Java 11 runtime (Microsoft Build of OpenJDK 11 or Eclipse Temurin 11), with `JAVA_HOME` pointing at the JDK folder and `bin` on `PATH`. The Parquet format page still lists 64-bit JRE 8, JDK 23 (with `bin` and `bin\server` on `PATH`), or OpenJDK on IR 3.13 or later. Pick one supported 64-bit build, test it, and pin it.

**The second trap.** Once Java is present, the JVM heap defaults to a 64 MB minimum and a **1 GB maximum**. Wide tables then fail with `java.lang.OutOfMemoryError: Java heap space`.

**How to prove it:**

- The copy error names a missing JRE; Learn documents it as `UserErrorJreNotFound`.
- On *every* node, check `JAVA_HOME` and that `jvm.dll` exists. A job can land on any node, so one bare node produces failures that look intermittent.

**2. Production architectural fix**

1. **Unblock tonight.**
   - Install the chosen 64-bit OpenJDK on every node and set `JAVA_HOME` at machine level.
   - Restart the IR service (`dmgcmd -Restart`) and rerun a single table.
2. **Size the heap deliberately.**
   - Set `_JAVA_OPTIONS` at machine level. Learn's example is `-Xms256m -Xmx16g`.
   - Budget heap against RAM and the node's concurrent jobs limit, then load-test the widest table.
3. **Bake a golden image.**
   - Build it with Azure VM Image Builder or Packer: pinned IR MSI, pinned JDK, VC++ 2010 redistributable if you write ORC, the environment variables, a no-hibernate power plan, and proxy and firewall settings.
   - End the build with a smoke test.
4. **Register as code.**
   - At first boot, a script fetches the IR authentication key from Key Vault using the VM's managed identity.
   - It runs `dmgcmd -RegisterNewNode` and `-EnableRemoteAccess` to join the HA cluster.
   - Keep linked-service secrets in Key Vault, so a new node needs no credential sync, and define the VMs in Bicep.
5. **Replace nodes, don't patch them.**
   - Four nodes is the maximum, so run two or three. That leaves room to add a node from the new image before you remove an old one.
6. **Choose an update policy.**
   - ADF releases an IR version about monthly. Auto-update pushes a stable version every three months: you choose the time, and the service sets the date.
   - Each version expires after **one year**, with a warning 90 days ahead. An expired IR shows offline.
   - Auto-update never patches Java, so Java security updates stay your job through the image.
7. **Guard against drift.** Run a nightly canary pipeline that writes a one-row Parquet file through each SHIR. On-premises hosts can also be audited with Azure Machine Configuration through Azure Arc (check the current docs).

```powershell
# shape only - image build step; pin versions you have tested
$jdk = "C:\Program Files\Microsoft\jdk-11-hotspot"   # illustrative path
[Environment]::SetEnvironmentVariable("JAVA_HOME", $jdk, "Machine")
[Environment]::SetEnvironmentVariable("_JAVA_OPTIONS", "-Xms256m -Xmx4g", "Machine")
$p = [Environment]::GetEnvironmentVariable("Path", "Machine")
[Environment]::SetEnvironmentVariable("Path", "$p;$jdk\bin;$jdk\bin\server", "Machine")
if (-not (Test-Path "$jdk\bin\server\jvm.dll")) { throw "JVM missing" }
# first boot: $authKey read from Key Vault with the VM identity
$dmg = "C:\Program Files\Microsoft Integration Runtime\5.0\Shared\dmgcmd.exe"
& $dmg -RegisterNewNode $authKey $env:COMPUTERNAME
& $dmg -EnableRemoteAccess 8060
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Golden image plus replace | No snowflake hosts; fast rebuild | An image pipeline to own; you rebuild for every Java CVE |
| Auto-update on | Never expires; no downtime with several nodes | The version changes under you, about quarterly |
| Manual pinning | Change control | The one-year expiry becomes your deadline |
| Windows container | A reproducible build | Learn lists no auto-update, no HTTP proxy and no node TLS in containers |

#### Follow-up question and quick answer

> **Follow-up:** Could you avoid Java on the hosts altogether?
>
> **Quick answer:** Yes. Land delimited text from the SHIR in a raw zone, then convert it to Parquet with a second Copy on the Azure IR, or with Spark. Java then lives on Microsoft-managed compute. The price is an extra hop, extra storage, and CSV's weaker type fidelity for decimals and timestamps.

> 🔗 **Go deeper:** [Q40. Trusted Launch golden image pipeline rebuild](#sa-m01/h-q40-trusted-launch-golden-image-pipeline-rebuild) · [Integration runtimes: Azure, Self-Hosted and Managed VNet](#de-adf-orchestration/h-integration-runtimes-azure-self-hosted-and-managed-vnet) · [Production checklist](#de-adf-orchestration/h-production-checklist)

### Q803. Auto-resolve IR running outside UK South

> **Scenario.** A UK health-scheduling SaaS contracts to keep appointment data in the UK. Copy activity monitoring shows that a copy between two UK South stores ran on an integration runtime in another region. How does the auto-resolve Azure IR choose where to run, and how do you pin, enforce and evidence residency for every pipeline?

#### Architectural answer

**1. Root cause / core challenge**

"Auto-resolve" is a best-effort placement rule, not a residency control. Learn describes it this way:

- **Copy.** The service tries to detect the **sink's** region. It uses the IR in that region if one is available, or otherwise the closest one in the same geography. If the sink region **can't be detected**, it uses the IR in the **factory's region**.
- **Lookup, GetMetadata, Delete, external dispatch and authoring** (test connection, browse and data preview) run in the factory's region.
- **Data Flow** on auto-resolve runs in the factory's region.
- **Managed VNet with auto-resolve** runs in the factory's region. A managed virtual network is supported **only in the factory's region**.

So this factory almost certainly lives outside the UK (say West Europe), and sink detection failed for this store. Even a successful detection can pick UK West as "closest in the same geography": still the UK, but write it into the contract.

Factory metadata is stored only in the factory's region. Treat run history, including activity inputs and outputs (Lookup outputs can contain rows), as living there too.

**How to prove it:**

- `effectiveIntegrationRuntime` in the copy output has the form `IR name (region)`, for example `DefaultIntegrationRuntime (West Europe)`.
- The sink entry in `executionDetails` shows the region that was detected.
- ADF keeps run data for only 45 days, so route diagnostics to Log Analytics before you try to report on a whole year.

```mermaid
flowchart TB
  A["Activity on auto-resolve IR"] --> T{"Copy activity?"}
  T -->|"yes"| D{"Sink region<br/>detected?"}
  D -->|"yes"| S["Sink region, or nearest<br/>in same geography"]
  D -->|"no"| F["Factory region"]
  T -->|"no: Lookup, GetMetadata,<br/>Data Flow, authoring"| F
  P["Pinned Azure IR<br/>UK South"] --> OK["Runs in UK South"]
```

**2. Production architectural fix**

1. **Pin compute now.**
   - Create an Azure IR with `Location` set to UK South.
   - Point **every** linked service at it through `connectVia`, on both source and sink, as Learn's own UK South example does.
   - Set `integrationRuntime` on every Execute Data Flow activity to a UK South IR.
   - Lookup and GetMetadata run on the IR of their linked service, so pinning the linked services pins them too.
2. **Move the factory into UK South.**
   - Authoring operations and metadata follow the factory, and a managed VNet IR can't run outside the factory's region.
   - Redeploy from Git or the ARM template into a new UK South factory, then retire the old one (check the current move guidance).
3. **Go private.**
   - Use a managed VNet Azure IR, which is now in UK South with the factory.
   - Reach the stores through managed private endpoints that the store owners approve, then turn off public network access on the stores.
   - Learn notes that all outbound ports stay open from an ADF managed VNet, so control exfiltration separately.
4. **Enforce.**
   - **CI gate on the published ARM template.** Fail the build if any linked service lacks `connectVia`, if any Managed IR has location `AutoResolve` or anything other than UK South, or if a data flow activity has no IR.
   - **Azure Policy built-ins:** an allow list of linked-service types, "public network access should be disabled", "should use private link", Allowed locations for the factory, and the preview allowed-domains policy for outbound traffic (it denies, but reports no compliance in preview).
   - **A custom policy on IR location**, only if an alias exists for that property. Check with `Get-AzPolicyAlias`.
5. **Evidence.** A scheduled KQL report alerts on any non-UK value; keep the monthly export for audit.

```kusto
// shape only - assumes diagnostic logs in Log Analytics
ADFActivityRun
| where TimeGenerated > ago(30d) and ActivityType == "Copy"
| extend ir = tostring(parse_json(Output).effectiveIntegrationRuntime)
| where isnotempty(ir) and ir !contains "UK South"
| project TimeGenerated, PipelineName, ActivityName, ir
```

**3. Key trade-offs**

- **Pinning loses "nearest to the sink"** for non-UK destinations; an EU pipeline needs its own IR.
- **A new factory** means migrating triggers, credentials and managed private endpoints, with a cutover window.
- **A managed VNet IR adds start-up latency.** A TTL hides it, but you pay for reserved compute while the TTL holds it.
- **Policy can't see inside expressions.** A linked service parameterised at run time can bypass a static check, so the KQL report remains the backstop.

#### Follow-up question and quick answer

> **Follow-up:** One pipeline writes to a SaaS CRM whose region ADF can't detect. Does the pinned IR make that copy compliant?
>
> **Quick answer:** It pins where ADF processes the data, which is UK South. The data still lands wherever the CRM tenant is hosted. Residency for that hop depends on the SaaS contract and the tenant's region, so record it as a separate processor in the data map.

> 🔗 **Go deeper:** [Q309. EU residency across Global, Data Zone and regional](#sa-m07/h-q309-eu-residency-across-global-data-zone-and-regional) · [Integration runtimes: Azure, Self-Hosted and Managed VNet](#de-adf-orchestration/h-integration-runtimes-azure-self-hosted-and-managed-vnet) · [Anatomy of a private endpoint](#az-private-endpoints-dns/h-anatomy-of-a-private-endpoint)

### Q804. Sixty small data flows waiting on Spark

> **Scenario.** An insurer's nightly pipeline runs 60 small Mapping Data Flows in sequence inside a ForEach, each over less than 100 MB, and the pipeline takes three hours, mostly waiting for Spark clusters to start. Do you set a time-to-live on the runtime, merge the flows, or move the work to Copy activities or notebooks, and why?

#### Architectural answer

**1. Root cause / core challenge**

Mapping Data Flows run just in time. Each Execute Data Flow activity gets its own isolated Spark cluster, and Learn says start-up "generally takes 3-5 minutes". Here is the arithmetic: 60 flows × 3 minutes = 180 minutes, which is the whole three hours. The transformations on less than 100 MB each take seconds.

The cold starts come from two things:

- The flows probably run on the **auto-resolve IR**, where time-to-live (TTL) **isn't available**.
- The ForEach is sequential, so no flow can overlap another's start-up.

The deeper issue is fit. Spark is a poor tool for 60 tiny jobs: you pay cluster overhead 60 times for work that a Copy activity or one Spark session could do.

**How to prove it:**

- The data flow monitoring view shows cluster start-up time in its top-right corner, separate from the stage timings.
- Sum start-up time against processing time across one night's 60 runs.
- Classify the 60 flows by what they actually do: only mapping and casting, a shared pattern, or real joins and aggregates.

**2. Production architectural fix**

Do all three, chosen flow by flow (numbers illustrative):

1. **Move plain moves to Copy.**
   - Flows that only rename, cast and land data (say 35 of them) become Copy activities on the Azure IR, using column mapping and type conversion.
   - Copy doesn't start a Spark cluster.
   - Run them in a parallel ForEach: `batchCount` defaults to 20 and has a maximum of 50.
2. **Merge only the ones that share a pattern.**
   - Learn's tip is to stage the data and process it in **one** flow with wildcard paths, rather than running the same flow many times in a ForEach.
   - Fold the (say) 20 look-alike flows into one or two parameterised flows.
   - Don't merge *different* logic into one large flow. Learn warns that this mixes logical flows, is harder to monitor and debug, and lets one failure fail everything.
3. **Keep the rest on a warm, dedicated IR.**
   - Run the remaining complex flows (say 5) in sequence on a dedicated Azure IR with a TTL.
   - Learn's recommended minimum for most production work is General Purpose 8+8 (16 vCores) with a **10-minute TTL**.
   - A new job during the TTL reuses the cluster, which cuts start-up sharply, though each activity still gets a fresh Spark context.
   - "Quick re-use" is no longer a separate switch. A Microsoft product manager said in 2022 that the IR applies it automatically once a TTL is set; Learn now just says start-up is "greatly reduced". Measure it.
   - Choose **General**. New Memory Optimized runtimes could not be created after 2024-04-01, and Memory Optimized retires on 2027-04-01.
4. **Use a notebook only where code is better anyway.** One Databricks or Fabric notebook that loops over tables pays one session start. You then own code, tests and a second platform.
5. **Guardrail.** Add a design rule: no new data flow for under 1 GB of data unless it needs joins, aggregates or schema drift. Add a dashboard of start-up time against processing time per IR.

```json
// shape only - dedicated Azure IR for the sequential flows
{ "name": "ir-df-warm",
  "properties": { "type": "Managed",
    "typeProperties": { "computeProperties": {
      "location": "UK South",
      "dataFlowProperties": {
        "computeType": "General", "coreCount": 16, "timeToLive": 10 } } } } }
```

**3. Key trade-offs**

| Option | Wall clock | Cost shape | Risk |
|---|---|---|---|
| TTL only | First flow cold, then warm | Billed while alive, including the idle TTL tail | Wasted if flows later run in parallel |
| Merge look-alikes | One start | Fewest vCore-hours | A bigger blast radius if overdone |
| Copy for plain moves | No Spark start | Billed in DIU-hours | Limited transformation |
| Notebook loop | One session | Cheap compute | Code ownership; a second platform |

TTL is billed: each sequential chain leaves one idle tail, and a TTL on a parallel workload leaves several warm pools idle.

#### Follow-up question and quick answer

> **Follow-up:** The team later flips the ForEach to parallel to go faster. Do you keep the TTL?
>
> **Quick answer:** No, not on that IR. Only one job runs on a cluster at a time, so parallel flows spin up their own clusters anyway, and Learn warns that a TTL then leaves unused warm pools. Use one TTL IR for the sequential chain and a separate IR without a TTL for parallel bursts.

> 🔗 **Go deeper:** [Control flow vs data flow](#de-adf-orchestration/h-control-flow-vs-data-flow) · [The key activities, one by one](#de-adf-orchestration/h-the-key-activities-one-by-one) · [Hard boundaries and costs](#de-adf-orchestration/h-hard-boundaries-and-costs)

### Q805. Broadcast join on a 3 GB tariff dimension

> **Scenario.** A telecom's Mapping Data Flow joins 800 million call records to a tariff dimension and ran fine for a year. After the dimension grows from 50 MB to 3 GB, every run fails with executor out-of-memory errors. Which join setting turned dangerous, and how do you repartition the flow for the new data shape?

#### Architectural answer

**1. Root cause / core challenge**

Broadcasting copies the smaller stream to every node, so the 800 million calls never have to be shuffled. The join's Optimize tab offers three settings:

- **Auto**, the default: Spark decides.
- **Fixed**: forces the stream you pick to be broadcast.
- **Off**.

At 50 MB, someone sensibly chose **Fixed** on the tariff side. Fixed doesn't re-check the size. At 3 GB on disk (compressed and columnar), the in-memory hash table is larger still, every executor must hold a copy, and the executors run out of memory.

There is a second way into the same trap. If the join compares the call time with `valid_from` and `valid_to`, it is a **non-equi join**, and Learn says a non-equi join *requires* Fixed broadcast of one stream. So you can't simply switch broadcast off. You have to reshape the join.

The growth itself is a clue. A dimension that grows 60-fold is usually gaining SCD2 history or wide denormalised columns.

**Don't trust the old fix.** Learn's join guidance still says to use memory-optimised clusters for broadcast OOM. But new Memory Optimized runtimes could not be created after 2024-04-01, and the compute type retires on 2027-04-01.

**How to prove it:**

- In the data flow script, look for `broadcast: 'right'` (or `'left'`) on the join.
- The failing stage in monitoring is the join.
- The tariff source's row count and size grow month by month.

**2. Production architectural fix**

1. **Stop the failures.** If the join is an equi-join, set broadcast to **Off**, or to Auto. The run becomes a shuffle join: slower, but it completes.
2. **Shrink the dimension before you join.**
   - Keep only the columns you need (tariff key, rate fields, validity dates).
   - Filter to versions whose validity overlaps tonight's call window.
   - If the slimmed stream is back to tens of MB, broadcasting it is safe again, and it is still the fastest plan.
3. **Make it an equi-join.** Join on `tariff_id` only, then Filter on `call_ts` within the validity range. A tariff has only a few versions, so the intermediate result stays small.
4. **Partition both sides on the key.**
   - In the Optimize tab, use Hash on `tariff_id` with the same partition count on both streams.
   - Set the **Shuffle partitions** custom property on the IR. It accepts 50 to 2,000, and Learn suggests about 1.5 GB per partition; the default of 200 suits about 300 GB.
   - Illustratively, 800 million rows × 250 bytes is about 200 GB, so start at around 200 and raise it if tasks spill.
5. **Watch skew.** A few popular tariffs can overload one partition. Monitoring shows skewness (aim for between −3 and 3) and kurtosis (aim for below 10). If either is out of range, salt the hot keys: add a salt from 0 to N−1 on the calls and replicate the small dimension N times.
6. **Size compute last.**
   - General Purpose core counts run from 8 to 272 (8, 16, 32, 48, 80, 144, 272).
   - Grow the core count only after the data shape is fixed. More cores than partitions buys nothing.
7. **Guardrail.**
   - Before the flow, a Lookup records the dimension's row count and size. Alert above an agreed ceiling (500 MB, illustrative) so someone revisits the broadcast choice.
   - Store data-shape baselines with the pipeline.

```text
// shape only - data flow script
Calls, TariffSlim
    join(tariff_id == TariffSlim@tariff_id,
        joinType: 'inner',
        broadcast: 'off') ~> JoinTariff
JoinTariff filter(call_ts >= valid_from
    && call_ts < valid_to) ~> InValidity
```

**3. Key trade-offs**

- **Broadcast off** shuffles 800 million rows: more network, disk and time, but bounded memory.
- **Slimming the dimension** is the biggest win. It couples the flow to a filter that must change when the business logic needs more columns.
- **Salting** fixes skew at the cost of more rows and a harder flow to read.
- **More cores** cost more per minute, and no amount of compute fixes a 3 GB forced broadcast.

#### Follow-up question and quick answer

> **Follow-up:** Wouldn't a Databricks job with AQE just handle this?
>
> **Quick answer:** Partly. AQE turns a sort-merge join into a broadcast join only when the runtime size of one side falls under the adaptive threshold, which defaults to the 10 MB broadcast threshold. It also splits skewed partitions. So it would refuse to broadcast 3 GB rather than crash, but slimming the dimension and fixing the join shape still do most of the work.

> 🔗 **Go deeper:** [Join strategies and broadcast thresholds](#de-spark-internals/h-join-strategies-and-broadcast-thresholds) · [3. Killer three: OOM](#de-spark-internals/h-3-killer-three-oom) · [Q743. Store ID distribution skew in a dedicated pool](#sa-m15/h-q743-store-id-distribution-skew-in-a-dedicated-pool)

### Q806. Retiring Memory Optimized data flows per flow

> **Scenario.** A media company runs 120 Mapping Data Flows on Memory Optimized compute, which retires on 2027-04-01. Options: switch to General Purpose, upgrade the pipelines to Fabric Dataflow Gen2 with MDF transforms, or port the logic to Spark notebooks. Which do you choose per flow, and how do you prove performance and cost parity before cutover?

#### Architectural answer

**1. Root cause / core challenge**

The date checks out. The Data Factory team's notice says Memory Optimized data flows are **fully retired on 2027-04-01**. Creating new Memory Optimized integration runtimes stopped on 2024-04-01; existing ones run until the cut-off. The official action is narrow: assign existing and new flows to Azure IRs with **General Purpose** compute, which the notice claims now outperforms Memory Optimized at the lower price. That leaves about 16 weeks.

**MDF transforms in Dataflow Gen2 are now GA**, as is the built-in upgrade of ADF pipelines that contain Mapping Data Flows. Learn lists hard limits:

- no flowlets, Data Flow Library or user-defined functions;
- no managed private endpoints, and no on-premises or VNet data gateways;
- execution only through a Fabric pipeline Dataflow activity;
- "not all" Mapping Data Flow capabilities.

So the challenge isn't one target. A few flows needed the memory for a big join; most inherited a copied IR. Each needs the cheapest target that keeps its network path and its output identical. Risk sits in a handful of flows; effort spreads across all 120.

**How to prove it.** Inventory the factory's Git JSON: each flow's IR, cores, connectors, self-hosted IR or managed private endpoint use, flowlets, UDFs, broadcast settings, plus 30 days of durations and failures from `ADFActivityRun`.

**2. Production architectural fix**

1. **Classify in week one.** Every flow defaults to General Purpose unless the inventory gives a reason:

| Flow profile | Target | Why |
|---|---|---|
| Self-hosted IR, managed private endpoints, flowlets, UDFs or library | General Purpose IR in ADF | A configuration change; MDF transforms can't run it today |
| Supported connectors, no private networking, team already on Fabric | Dataflow Gen2 MDF transforms | The upgrade converts the logic and leaves the ADF originals unchanged |
| Heaviest, skewed or OOM-prone, or logic that needs unit tests | Spark notebook, Fabric or Databricks | Code, join hints, AQE, tests |
| Copy with renames, no joins | Copy activity or Copy job | No Spark cluster at all |

2. **Size General Purpose on purpose.** Start at the same total cores (8, 16, 32, 48, 80, 144 or 272). If a flow then runs out of memory, fix the join first: don't broadcast a large side ([Q805](#sa-m17/h-q805-broadcast-join-on-a-3-gb-tariff-dimension)). Next, raise the **Shuffle partitions** custom property (50–2,000; Learn suggests about 1.5 GB per partition). Add cores last. Set a time-to-live on IRs that run sequential flows; auto-resolve can't ([Q804](#sa-m17/h-q804-sixty-small-data-flows-waiting-on-spark)).
3. **Build a parity harness for every migrated flow:**
   - Run old and new against one frozen input snapshot into separate shadow sinks.
   - Compare row counts per partition, order-independent checksums and schema; on a mismatch, `EXCEPT ALL` both ways. Rerun the new flow to prove idempotence.
   - Record p50 and p95 runtime over five or more runs, and compute: vCore-hours (cores × billable minutes) in ADF, CU-seconds from the Fabric Capacity Metrics app, DBUs on Databricks.
   - Agree gates first: zero diffs (or a documented float tolerance), p95 inside the SLA, compute within an agreed ratio.
4. **Cut over in waves**, General Purpose first, keeping the old IR for one business cycle. Aim to finish by mid-March.
5. **Guardrail.** A CI check rejects any IR definition with `computeType` `MemoryOptimized`; the parity job runs on every flow change.

```sql
-- Spark SQL: order-independent parity check (shape only)
-- DECIMAL avoids overflow errors under Spark 4 ANSI mode
SELECT 'old' AS side, COUNT(*) AS row_count,
       SUM(CAST(xxhash64(view_id, title_id, region, watch_secs) AS DECIMAL(38,0))) AS chk
FROM parity.old_output
UNION ALL
SELECT 'new', COUNT(*),
       SUM(CAST(xxhash64(view_id, title_id, region, watch_secs) AS DECIMAL(38,0)))
FROM parity.new_output;
```

**3. Key trade-offs**

- **General Purpose** is fastest and keeps ADF networking, but stays on ADF while Microsoft points new work at Fabric.
- **MDF transforms** keep the visual logic but compete for CU with Power BI and Spark, and can't reach private sources.
- **Notebooks** give control and tests, but are a rewrite that needs Spark skills.
- **Choose differently** if a dated plan already moves this factory to Fabric in 2027: send eligible flows straight to MDF transforms rather than migrating twice.

#### Follow-up question and quick answer

> **Follow-up:** One three-hour flow runs 40% slower on General Purpose. What now?
>
> **Quick answer:** Open the stage timings in data flow monitoring. It is usually a broadcast or a skewed join, so fix the partitioning before you buy cores. If it is still slow, move that one flow to a notebook with explicit skew handling.

> 🔗 **Go deeper:** [ADF's status in 2026, and the Fabric path](#de-adf-orchestration/h-adf-s-status-in-2026-and-the-fabric-path) · [Join strategies and broadcast thresholds](#de-spark-internals/h-join-strategies-and-broadcast-thresholds) · [Q748. Synapse Spark to Fabric Runtime 2.0 order](#sa-m15/h-q748-synapse-spark-to-fabric-runtime-2-0-order)

### Q807. Late settlement files missed by tumbling windows

> **Scenario.** A payments processor loads settlement files with a 15-minute tumbling-window trigger. About 1% of files land after their window has run, so reconciliation finds gaps each morning, yet every run shows Succeeded. Why does the window design miss them, and how do you handle late arrival with delays, file-driven loads or controlled reprocessing?

#### Architectural answer

**1. Root cause / core challenge**

A tumbling window trigger fires on **time, not data**. The window 10:00–10:15 UTC starts its pipeline at 10:15 plus `delay`, which defaults to `00:00:00`. The pipeline lists the folder for that window and loads whatever is there.

Suppose a file for that window lands at 10:21. If selection is by business window, nobody ever reads it. If selection is by arrival time, the next window loads it under the wrong settlement period. Either way, a short or empty listing isn't an error. The tumbling window run mirrors its pipeline run, so it shows **Succeeded**.

Learn's "100% reliability" claim means no *window* is skipped, not that its data is complete. Retries can't help: nothing failed.

**How to prove it.**

- Compute arrival lag for every file: blob creation time (from `StorageBlobLogs` or `LastModified`) minus the end of the window the file belongs to.
- The morning's gap list should match exactly the files whose lag was greater than the delay.
- Plot the lag distribution. It tells you whether a delay could ever close the tail.

**2. Production architectural fix**

1. **Today: reconcile and rerun.** First make the window pipeline idempotent: overwrite the window's partition, or `MERGE` on a file key. Then rerun each gap window from Monitor or with `az datafactory trigger-run rerun`. A rerun uses the latest published trigger definition and re-evaluates dependencies.
2. **Set `delay` from data.** Pick it from the measured p99.9 lag, say 20 minutes (illustrative). It moves the start, not the window boundaries. That is cheap, but it only shortens the tail.
3. **Decouple arrival from windows.**
   - Add a **storage event trigger** on `Microsoft.Storage.BlobCreated`, with a path filter and `ignoreEmptyBlobs`. It runs a per-file pipeline that lands the file in bronze. It then registers the path, ETag, size and the **business period read from the file header** in a file registry.
   - Event Grid delivers **at least once**, in no guaranteed order. It drops undelivered events after its retry limits unless dead-lettering is configured. So dedupe on path plus ETag, and add an hourly **sweep** that loads anything in the landing zone that isn't in the registry.
   - The 15-minute window becomes a *close* step: it builds silver for period W from the registry, not from a folder listing.
4. **Make Succeeded mean complete.** Get an expected count per period from the scheme's control file or file sequence numbers. If the sender provides neither, negotiate one, because you can't prove completeness without it. The close step ends in a check: if loaded files differ from expected, a **Fail** activity fails the run with the missing sequence numbers.
5. **Handle late files after close.** A file for a closed period marks that period *Reopened*. A correction pipeline then replays the period downstream with an idempotent replace, and records the replay in an audit table. Gold shows *provisional* or *final* per period.
6. **Guardrail.** Run reconciliation as a pipeline that can fail, not as a report. Alert when the p99 lag approaches the delay.

```mermaid
flowchart LR
  F["Settlement file lands"] --> E["Storage event trigger"]
  E --> B["Bronze load and<br/>file registry"]
  S["Hourly sweep"] --> B
  T["15 min tumbling window<br/>plus delay"] --> C{"Loaded equals<br/>expected?"}
  B --> C
  C -->|"yes"| G["Silver and gold,<br/>status final"]
  C -->|"no"| X["Fail run, alert,<br/>list missing files"]
  L["Late file for<br/>closed period"] --> R["Reopen period,<br/>idempotent replay"]
```

```sql
-- T-SQL completeness gate (shape only)
SELECT m.period_start, m.expected_files,
       COUNT(f.file_key) AS loaded_files
FROM ctl.settlement_manifest AS m
LEFT JOIN ctl.file_registry AS f
  ON f.period_start = m.period_start AND f.status = 'Loaded'
WHERE m.period_start = @period_start
GROUP BY m.period_start, m.expected_files
HAVING COUNT(f.file_key) <> m.expected_files;  -- any row fails the run
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Larger `delay` | One setting | Every settlement waits for the 1%; still blind to very late files |
| File-driven bronze | Nothing missed on arrival | Event plumbing, dedupe and a sweep to run |
| Completeness gate | Honest status | Needs a manifest from the sender; more red runs at first |
| Reopen and replay | Correct history | Downstream consumers must accept restated periods |

Use delay alone only when lateness is tightly bounded.

#### Follow-up question and quick answer

> **Follow-up:** Why not set the delay to two hours and be done?
>
> **Quick answer:** It makes 99% of settlements two hours later to cover 1%, and a file can still arrive days late. A delay trades latency for *probable* completeness. Only a count you check against makes the green status honest.

> 🔗 **Go deeper:** [Triggers: schedule, tumbling window and storage event](#de-adf-orchestration/h-triggers-schedule-tumbling-window-and-storage-event) · [Q270. Data Lake BlobCreated events before files are committed](#sa-m06/h-q270-data-lake-blobcreated-events-before-files-are-committed) · [Q729. Late-arriving usage billing with auditable re-runs](#sa-m15/h-q729-late-arriving-usage-billing-with-auditable-re-runs)

### Q808. Daylight saving shifts in daily tumbling windows

> **Scenario.** A European energy trader's daily tumbling-window pipeline is meant to cover each local trading day. Twice a year, gold tables either miss or double-count an hour of trades, and a dependent window downstream fires before its input is complete. What is the root cause, and how do you align windows, dependencies and the business calendar?

#### Architectural answer

**1. Root cause / core challenge**

**Tumbling windows are UTC and fixed-size.** The trigger schema has no time-zone property, and the SDK reference says "Only UTC time is currently supported". Frequency is `Minute`, `Hour` or `Month`, so a "daily" window is 24 × `Hour`. Frequency and interval can't be edited after publish.

A Central European trading day starts at 23:00 UTC in winter and at 22:00 UTC in summer. It is **23 hours long** on spring-forward days (2026-03-29, 2027-03-28) and **25 hours** on fall-back days (2026-10-25, 2027-10-31). A 24-hour UTC window can match local days in one season only.

The twice-a-year pattern usually comes from re-anchoring by hand. Because the window can't be edited, someone creates a new trigger with a new `startTime`:

- **Spring:** the old windows end at 23:00 UTC and the new ones start at 22:00, so the 22:00–23:00 hour loads twice.
- **Autumn:** the old windows end at 22:00 and the new ones start at 23:00, so that hour is never loaded.

Without re-anchoring, every summer day shifts instead.

**The dependency fires early for the same reason.** The daily gold trigger depends on the hourly trigger with `size` `24:00:00`. On a 25-hour day, that dependency is satisfied after 24 hourly windows, one hour before the local day's last hour is loaded. Size and offset are fixed timespans. They can't express "the hours of trading day D".

**How to prove it.** Count the distinct UTC hours per trading day in silver and compare them with the expected 23, 24 or 25. The errors cluster on the transition dates. Git history shows the trigger being recreated around them.

**2. Production architectural fix**

1. **Repair the history.** Recompute gold for each affected trading day from silver, with an idempotent replace per day (`replaceWhere trading_day = D`).
2. **Make the UTC hour the unit of work.** An hourly tumbling window in UTC has no daylight saving problem. Keep its self-dependency if hourly order matters. Silver stores `trade_ts_utc` and takes `trading_day` from a calendar, never from window arithmetic.
3. **Build a business calendar table.** It holds one row per UTC hour, with the trading day, the local hour number and a DST flag. Generate it with `AT TIME ZONE 'W. Europe Standard Time'`, or load the market operator's published calendar. Add holidays and settlement periods if gold needs them.
4. **Close a day with a completeness gate, not a fixed dependency.** A *close day D* pipeline runs only when every calendar hour of D shows Succeeded in the run log, whether that is 23, 24 or 25 hours. Start it with a **schedule trigger** in `W. Europe Standard Time` at, say, 01:30 local. Learn says schedule triggers with a Days-or-longer recurrence auto-adjust for daylight saving; hourly and minute recurrences don't. If the gate fails, the pipeline retries and alerts. It never builds a partial day.
5. **Guardrail.** Add a CI test that runs the calendar and gate against the next two transitions. Add a daily assertion that each gold day's hour count equals the calendar's. Run a synthetic DST-day test in non-production each spring and autumn.

```sql
-- T-SQL: one row per UTC hour, labelled by trading day (shape only)
CREATE TABLE ref.trading_hour (
  hour_start_utc datetime2(0) NOT NULL PRIMARY KEY,
  trading_day    date         NOT NULL,
  local_hour_no  tinyint      NOT NULL,  -- 1-23, 1-24 or 1-25
  is_dst         bit          NOT NULL);

-- Gate: may trading day @d close yet?
SELECT COUNT(*) AS expected_hours,
       SUM(CASE WHEN r.status = 'Succeeded' THEN 1 ELSE 0 END) AS done_hours
FROM ref.trading_hour AS h
LEFT JOIN ctl.hour_run AS r ON r.hour_start_utc = h.hour_start_utc
WHERE h.trading_day = @d;
```

**3. Key trade-offs**

- **Hourly windows plus a gate** need more runs and a calendar to maintain. In return, the 23- and 25-hour days are just data, not code.
- **The schedule trigger** is fire-and-forget, with no window state or backfill. So per-day state lives in your run log, and the trigger is only the alarm clock.
- **Choose differently** if the business day is fixed in UTC, as some cross-border reporting is. Then a 24-hour tumbling window is correct as it stands.

#### Follow-up question and quick answer

> **Follow-up:** Could you keep the daily tumbling window and just add a one-hour offset to the dependency on change days?
>
> **Quick answer:** No. Offsets and sizes are fixed per trigger definition, and the window length itself is immutable. You would be editing triggers twice a year by hand, which is exactly the process that created the gap and the double count.

> 🔗 **Go deeper:** [Triggers: schedule, tumbling window and storage event](#de-adf-orchestration/h-triggers-schedule-tumbling-window-and-storage-event) · [Idempotency: the property that makes retries boring](#de-elt-medallion/h-idempotency-the-property-that-makes-retries-boring)

### Q809. Two-year tumbling window backfill storm

> **Scenario.** After fixing a source bug, a retailer backfills two years of hourly tumbling windows. Data Factory starts many windows at once, the on-premises point-of-sale database runs out of worker threads, and live store tills time out. How do the trigger's start date, maximum concurrency and self-dependency interact, and how do you run a safe backfill?

#### Architectural answer

**1. Root cause / core challenge**

**The start date created the work.** Learn's formula is M = (now − startTime) / window size. Two years of hourly windows is about 2 × 365 × 24 = **17,520 windows**, all due at once. They run oldest first, and **all past windows run before any future window**. If the backfill shares a trigger with the live hourly load, live loads wait behind the whole backlog.

**`maxConcurrency` set the blast radius.** Its range is 1 to 50, and it is required. At 50, the trigger starts 50 pipeline runs together. A copy of six tables with four partitioned reads each (illustrative) is 50 × 6 × 4 = **1,200 concurrent queries** against the point-of-sale server. A parallel plan uses several workers per query. On a 16-core 64-bit SQL Server, the default `max worker threads` is **704**. The pool runs dry, new requests and logins wait on `THREADPOOL`, and the tills time out. Learn's advice is to find what is holding workers before raising that setting.

**Self-dependency is the opposite extreme.** With offset `-01:00:00`, window N waits for N−1 to succeed. That forces strict serial order whatever `maxConcurrency` says. At 4 minutes a window (illustrative), 17,520 windows take about 49 days. One failure stalls everything behind it, and a window waits seven days on its dependency before it fails. Use self-dependency only when hour N needs hour N−1's output, as in running balances.

**How to prove it.** The trigger-run monitor shows dozens of windows Running at once. The SQL side shows `THREADPOOL` in `sys.dm_os_wait_stats` and a non-zero `work_queue_count` in `sys.dm_os_schedulers`, both at exactly the start time.

**2. Production architectural fix**

1. **Stop the bleeding.** Stop the backfill trigger and cancel its Running windows. Leave the live trigger untouched. If the server is unresponsive, use the dedicated admin connection to kill the backfill sessions.
2. **Never backfill on the live trigger.** Learn itself recommends an initial historical load for long backfills. Use a separate backfill pipeline and trigger with an `endTime`.
3. **Make the windows coarse.** Twenty-four-hour backfill windows give about 730 runs instead of 17,520, each one an indexed range read per table. Rebuild the hourly partitions downstream.
4. **Take the source off the critical path.**
   - Best: restore last night's backup to a staging server and backfill from that. The tills feel nothing.
   - Next best: read from an Always On readable secondary.
   - Last resort: cap the ETL login on the live server with Resource Governor (`MAX_DOP`, `GROUP_MAX_REQUESTS`). Check that your edition supports it.
5. **Throttle at every layer.** Set backfill `maxConcurrency` to 1–2, `parallelCopies` low, and ForEach `batchCount` small. Use a separate self-hosted IR node group with a low concurrent-jobs limit, so the backfill can't take capacity from live copies.
6. **Run outside trading hours.** The backfill pipeline's first step checks a control row with a time slot and a kill switch, and waits until the slot opens. The DBA can pause it without a deployment.
7. **Guardrail.** Before any backfill starts, multiply windows × tables × parallel reads, and compare that with the source's agreed concurrency budget.

```json
{ "name": "tw_pos_backfill",
  "properties": { "type": "TumblingWindowTrigger",
    "typeProperties": {
      "frequency": "Hour", "interval": 24,
      "startTime": "2024-12-01T00:00:00Z",
      "endTime": "2026-12-01T00:00:00Z",
      "maxConcurrency": 2,
      "retryPolicy": { "count": 2, "intervalInSeconds": 300 } },
    "pipeline": { "pipelineReference": {
        "referenceName": "pl_pos_backfill_day", "type": "PipelineReference" },
      "parameters": {
        "windowStart": "@trigger().outputs.windowStartTime",
        "windowEnd": "@trigger().outputs.windowEndTime" } } } }
```

At 2 concurrent day-windows of about 20 minutes each (illustrative), 730 windows take about 122 hours. Over 8-hour nightly slots, that is roughly 15 nights.

**3. Key trade-offs**

- **A restored copy** costs a server and a restore. It is the only option with zero till risk.
- **Coarse windows** mean larger single queries, and a failed day reruns 24 hours of data. Fine-grained reruns are lost.
- **Low concurrency** stretches the backfill over weeks, so agree the business date for corrected history first.
- **Choose self-dependency** only for order-dependent logic. Otherwise it turns a throttle into a single-lane road.

#### Follow-up question and quick answer

> **Follow-up:** Halfway through, the bug fix itself needs a change. What happens to windows already done?
>
> **Quick answer:** They stay Succeeded. A rerun uses the latest published definition, so you can rerun exactly the affected windows. That is only safe because each window overwrites its own day partition, so plan reruns as a list from the control table.

> 🔗 **Go deeper:** [The backfill storm, in numbers](#de-adf-orchestration/h-the-backfill-storm-in-numbers) · [Tuesday 10:05: the backfill storm](#de-adf-orchestration/h-tuesday-10-05-the-backfill-storm) · [Q279. Backfill reader drains shared Standard egress](#sa-m06/h-q279-backfill-reader-drains-shared-standard-egress)

### Q810. Hidden queues in a 2,500-tenant fan-out

> **Scenario.** A SaaS platform launches one parameterised pipeline per tenant at 01:00 for 2,500 tenants. Runs sit in Queued for hours while the Azure IR looks idle, and some activities fail with concurrency errors. Where are the hidden queues and limits in this fan-out, and how do you redesign it to finish by 05:00?

#### Architectural answer

**1. Root cause / core challenge**

The Azure IR looks idle because the queues sit **in front of** compute, in the orchestration layer. Learn's ADF limits table shows where:

| Layer | Limit | Scope |
|---|---|---|
| Pipeline `concurrency` property | Extra runs queue until earlier ones finish | Per pipeline |
| Queued runs | 100 maximum | Per pipeline |
| Concurrent pipeline runs | 10,000 | Per factory |
| Pipeline activities: Lookup, Get Metadata, Delete | 1,000 concurrent | Per subscription per IR region |
| External activities: stored procedure, Web, Databricks | 3,000 concurrent | Per subscription per IR region |
| Data Integration Units | 6,000, 3,000 or 1,500 by region group | Per subscription per IR region |
| Mapping data flows | 50 concurrent | Per integration runtime |
| ForEach | `batchCount` 20 by default, 50 maximum; no nested ForEach | Per loop |

Each tenant run probably holds a Lookup, a copy and a data flow, so 2,500 runs at 01:00 hit several of these at once:

- **Data flows.** 2,500 data flows against a limit of 50 per IR produce Learn's documented throttling error, "substantial concurrent MappingDataflow executions". Those are the concurrency failures.
- **Copies.** These wait for DIU budget. For example, 2,500 × 4 DIUs = 10,000, against 6,000 in a group 1 region.
- **Pipeline queue.** If someone set pipeline `concurrency` to protect a sink, at most 100 runs can queue behind it.
- **Launcher calls.** A launcher that calls `createRun` 2,500 times also meets Resource Manager throttling. The limits table lists 1,200 write calls an hour; check how your caller is counted.

**How to prove it.** Copy output reports `durationInQueue` and a `queuingDuration` stage. Chart queue time against start time from `ADFActivityRun` in Log Analytics. You will see seconds of work behind hours of queueing.

**2. Production architectural fix**

1. **Stop starting everything at 01:00.** One dispatcher pipeline reads a **control table**: tenant, tier, expected duration (a moving average), priority, status and attempts. Lookup returns at most 5,000 rows and 4 MB, so page it by wave.
2. **Batch tenants and set-base the heavy work.** Replace 2,500 per-tenant data flows with a few Spark jobs that process all tenants staged that night, partitioned by `tenant_id`. That is a handful of cluster starts instead of 2,500. Per-tenant copies remain, packed into batches of, say, 25 tenants per child run (illustrative).
3. **Size concurrency from the deadline.** For example, 2,500 tenants × 6 minutes = 15,000 tenant-minutes, spread over 240 minutes, needs about 63 in flight on average (illustrative). Plan for about 100, leaving headroom for retries. Run 2 lanes × `batchCount` 50 through Execute Pipeline children, well under the activity and DIU ceilings.
4. **Order by priority, longest first.** Premium and SLA tenants go first. Within a tier, starting the longest tenants first shortens the makespan. A failure returns the tenant to the queue with a backoff.
5. **Know what extra factories do and don't buy.** Activity and DIU limits are **per subscription per region**, so a second factory in the same subscription adds nothing there. It does add data-flow IRs and a smaller blast radius. Split by subscription only for real isolation, and keep data residency in mind.
6. **Guardrail.** Alert on queue time and on projected finish time, not only on failures. Run a load test with 2,500 synthetic tenants after every onboarding wave.

```mermaid
flowchart TD
  D["Dispatcher at 01:00"] --> C["Control table:<br/>priority, size, status"]
  C --> L1["Lane 1 ForEach<br/>batchCount 50"]
  C --> L2["Lane 2 ForEach<br/>batchCount 50"]
  L1 --> K["Child pipeline:<br/>batch of tenant copies"]
  L2 --> K
  K --> Q{"Subscription region<br/>activity and DIU limits"}
  Q --> S["Set-based Spark job<br/>all tenants by tenant_id"]
  S --> M{"Projected finish<br/>after 05:00?"}
  M -->|"yes"| A["Alert and re-prioritise"]
```

**3. Key trade-offs**

- **Batching** means one tenant's bad data can fail a batch. Isolate failures at the item level and requeue.
- **Set-based Spark** is far cheaper than per-tenant clusters, but tenant isolation moves into code and tests: filters, row-level checks, per-tenant output paths.
- **Extra subscriptions** buy quota, at the price of networking, identity and cost-management overhead.
- **Choose differently** if contracts demand strict isolation: staggered per-tenant pipelines across regions.

#### Follow-up question and quick answer

> **Follow-up:** Would moving this to Fabric Data Factory remove the limits?
>
> **Quick answer:** It swaps them for capacity units, smoothing and throttling on a shared capacity, so the same 01:00 spike becomes a capacity problem instead. The dispatcher, control table and set-based design carry over unchanged. That design is the fix, not the platform.

> 🔗 **Go deeper:** [Hard boundaries and costs](#de-adf-orchestration/h-hard-boundaries-and-costs) · [5. The master pipeline](#de-adf-orchestration/h-5-the-master-pipeline) · [Q551. Month-end grocery tenant swamps a 260-database pool](#sa-m12/h-q551-month-end-grocery-tenant-swamps-a-260-database-pool)

## Fabric Data Factory, OneLake and capacity (Q811–Q820)

### Q811. Bank ADF estate to Fabric in waves

> **Scenario.** A bank runs 400 ADF pipelines, 30 SSIS packages on the Azure-SSIS IR, a managed virtual network with private endpoints and dozens of global parameters, and has been told new work belongs in Fabric Data Factory. What moves cleanly, what has no Fabric equivalent yet, and what coexistence and migration sequence do you recommend?

#### Architectural answer

**1. Root cause / core challenge**

"Move to Fabric" sounds like one decision. It is really 400 decisions, and three of this bank's features sit in the gaps. The Learn comparison page (updated 2026-11-17) is plain about it:

- **Managed virtual networks and private endpoints:** "To be determined". The documented replacement is a **virtual network data gateway** that you deploy into your own VNet (up to seven nodes). Fabric does have managed private endpoints, but only for Data Engineering items and Eventstream, not for pipelines.
- **Azure-SSIS IR:** also "To be determined". There is a new **Invoke SSIS Package** activity, but it is in **preview**. Packages must sit in OneLake. During the preview it can't reach on-premises or private-endpoint sources, doesn't run custom or third-party components, and each workspace gets a fixed 4 vCores. A bank's packages almost certainly break at least one of those rules.
- **Global parameters:** these become **variable libraries**. Neither the built-in upgrade nor the PowerShell module converts them, so every `@globalParameters('x')` must be rewritten by hand.

Smaller traps:

- Tumbling-window triggers become interval schedules, and watermark or backfill logic has to be redesigned.
- Custom event triggers and chained triggers don't upgrade.
- User-assigned managed identities give way to workspace identity.
- Each permutation of a parameterised linked service becomes its own connection.

**How to prove it.** Run **Assess and Upgrade**. It is read-only and sorts each pipeline into Ready, Needs review, Coming soon or Not compatible. Then join the report to an ARM-template export and count pipelines that use the managed VNet IR, Execute SSIS Package, `globalParameters(` or tumbling-window triggers. That count is your migration plan.

**2. Production architectural fix**

1. **Mount first.** Add the factory as an **Azure Data Factory item** in a Fabric workspace. Pipelines still run and bill in ADF, viewing uses no capacity, and you can unmount at any time. Global parameters aren't visible in the mounted view.
2. **Build the landing zone before wave 1:**
   - workspaces per domain and stage, each with a workspace identity;
   - variable libraries per stage, with value sets bound by deployment pipelines;
   - a VNet data gateway in a delegated spoke subnet, which needs security sign-off first (see [Q812](#sa-m17/h-q812-proving-private-paths-for-fabric-data-factory)).
3. **Wave 1: Ready pipelines with public or storage-only sources.**
   - Use the built-in upgrade. It maps linked services to connections and upgrades schedule and storage-event triggers, but leaves them **disabled** on purpose.
   - Run old and new side by side for a cycle and compare row counts and checksums. Only then enable the Fabric trigger and disable the ADF one.
   - Eligible Mapping Data Flows convert to **MDF transforms** in Dataflow Gen2, which are GA.
4. **Wave 2: private sources.** Repoint their connections to the VNet data gateway only after the network evidence is accepted.
5. **Hold in ADF:** the SSIS packages, tumbling-window backfill pipelines and anything Not compatible.
   - Fabric orchestrates them through the new **Invoke pipeline** activity, which can call ADF pipelines.
   - The Azure-SSIS IR stays in its managed VNet, as Microsoft's planning guide suggests for SSIS.
6. **Guardrails:**
   - Freeze new ADF authoring.
   - Re-run the assessment every quarter against the comparison page.
   - Decommission ADF per domain only after its last pipeline has moved.

```text
ADF:    @concat(globalParameters('lakeRoot'), '/raw/')
Fabric: @concat(pipeline.libraryVariables.lakeRoot, '/raw/')
```

*Shape only: you must also add the library variable to the pipeline. Check the variable-library docs.*

```mermaid
flowchart LR
  A["ADF factory<br/>400 pipelines"] --> B["Mount as ADF item<br/>runs and bills in ADF"]
  B --> C["Assess and Upgrade<br/>readiness report"]
  C --> D{"Blocker?"}
  D -->|"none"| W1["Wave 1: public and storage<br/>built-in upgrade"]
  D -->|"private source"| W2["Wave 2: after VNet<br/>gateway sign-off"]
  D -->|"SSIS or backfill windows"| H["Hold in ADF<br/>called by Invoke pipeline"]
  W1 --> F["Fabric pipelines<br/>variable libraries and Git"]
  W2 --> F
  H --> F
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Mount and wait | Zero risk; one catalogue | Still two control planes |
| Waves with ADF holdouts | Moves 70–80% early (illustrative) | Two bills, ADF pricing plus Fabric capacity; cross-platform monitoring |
| Rebuild SSIS as Fabric-native | Retires the Azure-SSIS IR | Months of rewrite for 30 packages |
| Big-bang cutover | One platform sooner | Breaks private paths and backfills |

#### Follow-up question and quick answer

> **Follow-up:** Is ADF being retired, so the bank must finish by a fixed date?
>
> **Quick answer:** No. Learn says ADF stays fully supported, with "no forced upgrade and no deadline"; new features simply land in Fabric. Set each wave's date by parity, and treat the ADF holdouts as a legitimate end state until then.

> 🔗 **Go deeper:** [ADF's status in 2026, and the Fabric path](#de-adf-orchestration/h-adf-s-status-in-2026-and-the-fabric-path) · [The same framework on Fabric Data Factory](#de-adf-orchestration/h-11-the-same-framework-on-fabric-data-factory)

### Q812. Proving private paths for Fabric Data Factory

> **Scenario.** A public-sector agency's Data Factory reaches every source only through managed private endpoints. After a proof-of-concept migration to Fabric Data Factory, the security architect blocks go-live because the traffic paths cannot be shown to stay private. What are the isolation gaps today, and what do virtual network and on-premises data gateways change?

#### Architectural answer

**1. Root cause / core challenge**

In ADF, privacy was a property of the runtime. The managed VNet IR reached each source through a managed private endpoint, the source owner approved it, and public access was switched off. Each source carried its own evidence.

Fabric Data Factory has no equivalent yet. The comparison page lists managed VNets and private endpoints as "To be determined". The look-alikes do something else:

- **Fabric managed private endpoints** serve only Data Engineering items (notebooks, lakehouses, Spark job definitions) and Eventstream. The outbound-protection page says plainly that managed private endpoints "aren't supported for Data Factory workloads".
- **Workspace-level and tenant-level private links** are *inbound* only. They control who can reach Fabric, not how Fabric reaches your sources.
- **Trusted workspace access** is GA, but only on F SKUs. It lets a workspace identity through a Blob or ADLS firewall by means of a resource instance rule. That is a firewall exception, not a private path, and it covers storage only.

So the proof-of-concept connections were almost certainly cloud connections from Fabric's shared compute to public endpoints.

**How to prove it.** List every connection the proof-of-concept items use, and whether each is a cloud connection or a gateway connection. Source logs will show public client IPs, not your subnet's.

**2. Production architectural fix**

1. **Use the VNet data gateway for every Azure source.**
   - Register `Microsoft.PowerPlatform` and delegate a dedicated subnet to `Microsoft.PowerPlatform/vnetaccesslinks`.
   - Size the subnet at 5 reserved addresses plus one per member. Two clusters of three need 11, so use a /27.
   - Allow intra-subnet traffic, including TCP 10065.
   - Link the privatelink DNS zones so the gateway resolves each source to its private endpoint.
   - It works with pipelines, Copy job, Dataflow Gen2 and mirroring, and it supports up to seven nodes.
   - Then disable public network access on each source. Now the source *itself* refuses any other path.
2. **Use the on-premises data gateway only for sources that really are on-premises.**
   - Registering one isn't supported while tenant Private Link is enabled. Plan that change window with the agency.
3. **Enable workspace outbound access protection.**
   - Block outbound public access.
   - Add data connection rules that block every connector and allow only gateway V1 plus named Fabric workspaces.
   - Workspace staging doesn't work under outbound protection, so use external staging storage that sits behind a private endpoint.
   - The Teams and Outlook activities aren't supported.
4. **Notebooks:** give them managed private endpoints, under the same outbound protection.
5. **Inbound:** a workspace-level private link, so authors reach the workspace only from the agency network.
6. **Build the evidence pack**, and refresh it on a schedule:
   - the admin API **List Networking Communication Policies**;
   - private endpoint connections on each source;
   - VNet flow logs for the gateway subnet;
   - firewall logs if a UDR forces the traffic through the hub (see [Q113](#sa-m03/h-q113-proving-sql-private-endpoint-traffic-crosses-the-firewall)).

```mermaid
flowchart LR
  subgraph fab["Fabric workspace, outbound blocked"]
    P["Pipeline and Copy job"]
    N["Notebook"]
  end
  subgraph vnet["Agency spoke VNet"]
    G["VNet data gateway<br/>delegated subnet"]
    PE["Private Endpoint"]
  end
  P -->|"rule: only gateway V1"| G
  G --> PE
  PE --> SQL["Azure SQL Database"]
  N -->|"managed private endpoint"| ST["Storage Account"]
  U["Agency network users"] -->|"workspace private link"| P
```

**What you still can't evidence:**

- The gateway's control and return channel to Fabric is Microsoft-managed. I couldn't find a documented private path for it, or for the gateway's writes into OneLake. Ask Microsoft for a written statement.
- The Invoke SSIS Package preview supports no private-network sources.
- The Fabric Apache Airflow job supports no virtual networks.

Record each of these as an accepted risk, or keep the workload in ADF.

**3. Key trade-offs**

- **You own the network now.** Subnet, NSG, DNS and scaling become yours, whereas ADF's managed VNet was Microsoft's.
- **Gateway limits apply:** 1,000 data sources per user per gateway, a fixed region, no OAuth2 token refresh for dataflows, and uptime that consumes capacity.
- **Outbound protection is all or nothing per workspace.** A workspace that holds unsupported items can't enable it. Split sensitive pipelines into their own workspace.
- **Choose differently:** if the auditor requires per-source managed private endpoints for every hop, keep those pipelines in ADF and revisit at parity.

#### Follow-up question and quick answer

> **Follow-up:** Isn't trusted workspace access enough for the ADLS sources?
>
> **Quick answer:** It keeps the storage firewall closed to everyone except named workspaces, using resource instance rules (at most 200). The traffic still leaves Fabric to a public storage endpoint, though, and pipelines can't write to OneLake table shortcuts that use it. For a rule of "private endpoints only", route through the VNet data gateway instead.

> 🔗 **Go deeper:** [Three ways to make PaaS private](#az-private-endpoints-dns/h-three-ways-to-make-paas-private-and-why-they-re-not-the-same-thing) · [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round)

### Q813. Gateway clusters replacing containerised SHIRs

> **Scenario.** A manufacturer runs its self-hosted integration runtimes as autoscaled Windows containers for 300 nightly copies. Moving to Fabric, it learns that the on-premises data gateway replacing them runs only on Windows hosts, not containers, in clusters of limited size. How do you size, cluster and patch the gateway estate, and what operational flexibility do you give up?

#### Architectural answer

**1. Root cause / core challenge**

The premise checks out. The gateway install page says gateways "aren't supported on Windows containers". They also can't run on Server Core or on a domain controller.

| Need | Requirement |
|---|---|
| Minimum | .NET Framework 4.8 on Windows 10/11 or Server 2019/2022/2025 |
| Recommended | 8 cores, 8 GB of RAM, 64-bit Windows Server, SSD for spooling |
| Cluster size | Up to **10 members**, one standard gateway per machine |
| Fabric pipelines | Gateway version 3000.214.2 or later, plus outbound access to `*.frontend.clouddatahub.net` |

The comparison page sets out what changes from a SHIR:

| | SHIR | On-premises data gateway |
|---|---|---|
| Containers | Supported | Not supported |
| Nodes | Up to 4 (ADF docs; the Fabric comparison page says 8) | Up to 10 |
| Registration | Key | Entra account |
| Auto-update | Supported | Not supported |
| Credentials | Local or Key Vault | Gateway cloud service; no Key Vault |
| Load balancing | Task-level, by free workers | Query-level, random or round robin |
| Version support | Last 12 months | Last six monthly releases |

The second-order effect: your elasticity model disappears. Containers scaled out for the night and in by morning; a gateway cluster is a fixed fleet you size for the peak and patch monthly.

**2. Production architectural fix**

1. **Size from measured concurrency, not from the copy count.** Pull last month's copy durations from ADF monitoring. Illustratively, 300 copies averaging 12 minutes in a 4-hour window is 300 × 12 / 240 = 15 concurrent on average. Allow about 2.5× that for the peak, so about 38.
2. **Know when to scale.** Learn names the warning signs for scaling out:
   - CPU above 80% for extended periods;
   - available RAM regularly below 20%;
   - free disk below 5 GB;
   - more than 40 simultaneous queries on a node.

   So plan three active members at 8 cores and 16 GB, plus a fourth for N+1 during patching.
3. **Separate clusters by blast radius.**
   - Prod ETL, Power BI refresh and dev each get their own cluster, as Learn recommends.
   - Don't reach the 10-member cap in one cluster. Add a second ETL cluster by plant or domain instead.
4. **Load balancing.**
   - Turn on "Distribute requests across all active gateways".
   - Set `CPUUtilizationPercentageThreshold` and `MemoryUtilizationPercentageThreshold`, around 80 (illustrative); both default to 0, which means off. A busy member then passes the work on instead of failing it.
   - Disable or remove offline members, because the service may try them first.
5. **Patch on a monthly cadence.**
   - Install each release on the dev cluster first and run it for at least 24 hours.
   - Then roll prod one member at a time: disable, wait about 30 minutes to drain, update, enable.
   - Keep all members on the same version.
   - Updates can be triggered from the UI or with `Update-DataGatewayClusterMember`, from the November 2025 baseline onwards.
   - Hard rule: never more than five releases behind, because only the last six are supported.
6. **Rebuild like cattle, even without containers.**
   - Use a golden VM image built by a pipeline, and keep the recovery key in a vault.
   - The `DataGateway` PowerShell module (PowerShell 7.0.6 or later) can install and register members (shape only: check the cmdlet names).

```powershell
# shape only - check DataGateway module cmdlets
Connect-DataGatewayServiceAccount
Update-DataGatewayClusterMember -GatewayClusterId $clusterId `
  -MemberGatewayId $memberId
Update-DataGatewayClusterMember -GatewayClusterId $clusterId -CheckStatus
```

**3. Key trade-offs**

**What you give up:**

- scale-to-zero and event-driven scale-out;
- immutable container rollouts;
- key-based unattended registration;
- auto-update;
- Key Vault-held credentials;
- Private Link for the control flow, which the comparison page lists for the SHIR only.

**What you gain:**

- CPU and memory throttling per member;
- a recovery key;
- one gateway shared across Fabric and Power BI in the tenant;
- a choice of region and your own Azure Relay.

**Choose differently** for Azure-hosted sources. A VNet data gateway is fully managed, so you patch no VMs at all.

#### Follow-up question and quick answer

> **Follow-up:** Can you scale the gateway VMs in a scale set at night and remove them in the morning?
>
> **Quick answer:** Each member needs a registration that uses the cluster's recovery key, and the service may route work to members that are offline. Churn is risky. Keep a fixed N+1 fleet sized for the peak, and add a second cluster rather than cycling members.

> 🔗 **Go deeper:** [Integration runtimes: Azure, Self-Hosted and Managed VNet](#de-adf-orchestration/h-integration-runtimes-azure-self-hosted-and-managed-vnet) · [Hard boundaries and costs](#de-adf-orchestration/h-hard-boundaries-and-costs)

### Q814. Leaving Managed Airflow and Airflow 2

> **Scenario.** A travel group's 200 DAGs run on ADF Workflow Orchestration Manager, which takes no new instances, on Airflow 2, which reached end of life in April 2026. The Fabric Apache Airflow job lists only Airflow 2.10.5 and no private networking. Do you move there, self-host Airflow 3, or re-platform onto Fabric pipelines or Lakeflow Jobs?

#### Architectural answer

**1. Root cause / core challenge**

All three premises check out, and together they make a trap.

- **Workflow Orchestration Manager:**
  - You can't create new instances from 2026-01-01. Microsoft recommended migrating to Fabric by 2025-12-31.
  - Its page, now under previous versions, lists only Airflow **2.6.3**.
  - You can't change the version in place, and the only route, creating a new environment, is now closed.
  - Its data sources must be on public endpoints.
- **Apache Airflow:** version 2 hit end of life on **2026-04-22**, after limited maintenance from 2025-10-22. Its last release is 2.11.2, and Airflow 3 is at 3.4.1.
- **Fabric Apache Airflow job** (concepts page, June 2026):
  - lists only **2.10.5** on Python 3.12;
  - says "private networks and virtual networks aren't supported";
  - can't change version in an existing job.

So "move to Fabric" doesn't get you off Airflow 2. You would port 200 DAGs once now and again for Airflow 3, and lose private networking on the way. The real question isn't which Airflow to run. It's which of these DAGs need Airflow at all.

**How to prove it.** Parse the DAG folder and tag each DAG by:

- the operators it uses;
- the hooks and connections it uses;
- whether it needs a private source;
- whether it uses dynamic task mapping, sensors or cross-system dependencies.

**2. Production architectural fix**

1. **Triage the 200 DAGs into classes** (illustrative split):

   | Class | Typical DAG | Target |
   |---|---|---|
   | Databricks-only | Notebook chains | **Lakeflow Jobs**: native tasks; schedule, file-arrival, table-update and continuous triggers |
   | Copy then call | Land files, run SQL | **Fabric pipelines** with Copy job, on the VNet data gateway for private sources |
   | Code-heavy, many systems | Sensors, APIs, dynamic mapping | **Self-hosted Airflow 3** |

2. **Stand up Airflow 3 on AKS for the last class.**
   - Use the official Helm chart, with the metadata database on Azure Database for PostgreSQL Flexible Server.
   - Use workload identity for Azure access and private endpoints for sources.
   - Run at least two schedulers, the DAG processor and the API server, which replaces the webserver, behind internal ingress.
   - Version DAGs in Git, deployed by sync.
3. **Port in waves, with Airflow 3 changes in mind:**
   - Tasks no longer touch the metadata database directly; they use the Task SDK.
   - SLAs become Deadline Alerts.
   - Catchup is off by default.
   - Run ruff with the AIR301 and AIR302 rules in CI; the upgrade guide flags breaking changes that way.
   - Pin `catchup=False` and explicit start dates at cutover, so nothing backfills by surprise.
4. **Dual-run, then cut over.**
   - Pause each DAG in Workflow Orchestration Manager only after its new home has produced matching outputs for a full cycle.
   - Decommission the environment once it is empty.
   - I found no published end-of-support date for existing environments, so treat the deadline as now.
5. **Use the Fabric Airflow job only where it fits.** That means DAGs that touch only public endpoints and are on Fabric anyway, and only as an interim step until Microsoft lists Airflow 3.

```python
# shape only - Airflow 3 Task SDK imports; check the upgrade guide
from airflow.sdk import dag, task
import pendulum

@dag(schedule="0 2 * * *", catchup=False,
     start_date=pendulum.datetime(2026, 12, 1, tz="UTC"))
def bookings_to_lake():
    @task
    def extract(): ...
    extract()

bookings_to_lake()
```

**3. Key trade-offs**

| Option | Upside | Downside |
|---|---|---|
| Fabric Airflow job | Managed; quick | EOL Airflow 2 line; no private networks; second port later |
| Airflow 3 on AKS | Current, private, portable | You own upgrades, the database, HA and CVE patching |
| Lakeflow Jobs | Native lineage, retries, compute | Only sensible for Databricks-centred work |
| Fabric pipelines | Low-code; capacity-billed | No DAG-as-code; tumbling windows become interval schedules |

**Choose differently** if fewer than about 20 DAGs (illustrative) remain code-heavy. A managed Airflow 3 service from a third party may then cost less than running AKS yourself.

#### Follow-up question and quick answer

> **Follow-up:** Why not just upgrade Workflow Orchestration Manager to 2.11.2 and buy time?
>
> **Quick answer:** You can't. The version can't change in place, and you can't create the new environment you would need. Even 2.11.2 is end of life with no further fixes. Buying time means running unpatched code, so spend the effort on triage instead.

> 🔗 **Go deeper:** [The Airflow situation in late 2026](#de-adf-orchestration/h-the-airflow-situation-in-late-2026) · [Choosing an orchestrator](#de-adf-orchestration/h-choosing-an-orchestrator)

### Q815. Morning throttling from overnight background smoothing

> **Scenario.** A home-furnishings retailer's 02:00 Spark and Warehouse loads on an F64 capacity finish on time, but from 09:00 Power BI users get capacity-limit errors although the live CU chart looks quiet. How do background smoothing and carryforward create this delayed failure, and which fix do you choose: separate capacities, rescheduling, scaling up or overage?

#### Architectural answer

**1. Root cause / core challenge**

The 02:00 jobs don't use the capacity at 02:00. They book it for the next 24 hours.

**Smoothing.** Fabric smooths the CU cost of each operation over future 30-second timepoints:

- Background work is smoothed over **24 hours**. Warehouse operations are almost all reported as background.
- Interactive work, such as Power BI queries, is smoothed over a minimum of 5 minutes and up to 64.

The arithmetic (illustrative):

```text
F64 = 64 CU; 64 x 24 = 1,536 CU-hours per day
Night loads: 1,150 CU-hours / 24 h = 48 CU
  = 75% of every timepoint until about 02:00 tomorrow
Left for all daytime work: 16 CU
```

**Throttling.** It is triggered by *future* usage:

| Stage | Trigger | Effect |
|---|---|---|
| Overage protection | Up to 10 minutes of future capacity used | No throttling |
| Interactive delay | Beyond 10 minutes | New interactive operations wait 20 seconds |
| Interactive rejection | Beyond 60 minutes | New interactive operations are rejected |
| Background rejection | Beyond 24 hours | Everything new is rejected |

At 09:00 Power BI adds interactive load on top of the 75% floor. Usage passes 100%, and the overage becomes **carryforward**. Carryforward burns down only in timepoints that have spare CU, and there are none. Once the next hour is fully booked, users see `CapacityLimitExceeded`.

**Why the chart looks quiet.** A live view shows what is *running*. Throttling acts on what is *smoothed and owed*.

**How to prove it,** in the Capacity Metrics app on the Compute page:

- **Utilization** shows a background band of about 75% from early morning.
- The **Interactive rejection** throttling chart crosses 100% near 09:00.
- **System events** shows the overloaded states.
- Drilling into a timepoint lists the Spark and Warehouse operations that own the floor.

**2. Production architectural fix**

1. **Stop today's throttling.**
   - Temporarily scale up the SKU, which burns down carryforward faster.
   - Or pause and resume. That bills the accumulated future usage at once and takes content offline, so use it only in an emergency.
2. **Rule out rescheduling.** A background job's smoothed cost is flat for 24 hours whenever it runs, so moving it from 02:00 to 22:00 still books the 09:00 timepoints. Rescheduling only helps interactive peaks.
3. **Take the ETL out of the shared pool.** Two options:
   - **On-demand billing for Spark.** Spark stops consuming capacity CU, runs with no bursting or smoothing up to an admin-set maximum, and queues background jobs at that limit. For the Warehouse, the broader **on-demand billing** has a Data Warehouse category, but it is in **preview**.
   - **A separate ETL capacity.** Throttling is per capacity. When one capacity produces OneLake data and another consumes it, the consumer's throttling state applies.
4. **Add a safety net.**
   - **Capacity overage** is GA and on by default for new F capacities, with a rolling 24-hour threshold that defaults to 25%. It pays for eligible excess instead of throttling, at three times the pay-as-you-go rate. Use it for spikes, not as a permanent floor.
   - **Workspace-level surge protection** caps dev and ad hoc workspaces. Mark the BI workspace Mission critical.
5. **Add guardrails.**
   - Alert on Capacity Overview Events in the Real-Time hub.
   - Run a daily 06:00 check of the 24-hour background percentage, alerting at 60% (illustrative).

**3. Key trade-offs**

| Fix | Effect at 09:00 | Cost and risk |
|---|---|---|
| Rescheduling | None for background | Free but useless |
| Scale to F128 | Floor drops to about 38% | Double the capacity cost all day |
| Separate ETL capacity | BI fully isolated | Two capacities to size; ETL alone needs about 48 CU |
| Spark on-demand billing | Removes the Spark share | Pay-as-you-go; queueing at the CU cap |
| Overage | Absorbs spikes | Premium rate; masks structural growth |
| Capacity surge protection | Protects BI | Rejects the night loads themselves |

**My choice:** Spark on-demand billing plus overage as the safety net, and a separate capacity once the Warehouse share alone threatens the floor.

#### Follow-up question and quick answer

> **Follow-up:** Could you pause the capacity at 08:55 each day to wipe the debt?
>
> **Quick answer:** Pausing bills all the smoothed future usage immediately and makes content unavailable while paused. You pay the same CU hours in one lump and take an outage, and background work such as mirroring stops ([Q742](#sa-m15/h-q742-paused-capacity-leaves-monday-mirror-stale)). It is an emergency lever, not a design.

> 🔗 **Go deeper:** [Fabric capacity: F SKUs, bursting, smoothing and throttling](#de-warehouse-showdown/h-fabric-capacity-f-skus-bursting-smoothing-and-throttling) · [How Fabric capacity works](#de-interview-tier2/h-q37-how-does-microsoft-fabric-capacity-work-cus-bursting-smoothing-and-throttling)

### Q816. Spark bursts throttling a shared F128

> **Scenario.** A SaaS analytics firm's ad hoc Spark bursts keep throttling the F128 capacity that also serves its customers' reports. Options are a larger SKU, a separate capacity for data engineering, or on-demand billing for Spark, still in preview. How do bursting, smoothing and cost predictability differ across them, and what would you pilot first?

#### Architectural answer

**1. Root cause / core challenge**

Spark and the customer reports draw on one meter, and the people who overspend aren't the ones who get throttled.

- **Bursting.** One CU is two Spark vCores, so an F128 gives 256 vCores, and the 3× burst factor allows 768. A pool sized to that ceiling lets one notebook take all 768.
- **Smoothing.** Spark is a **background** operation, so its cost is spread over the next 24 hours of 30-second timepoints.
- **Illustrative arithmetic.** An F128 has 128 × 24 = 3,072 CU-hours a day. One job at 768 vCores (384 CU) for two hours uses 768 CU-hours. That is 25% of the day, added to every timepoint. Three such bursts leave the reports about a quarter of the capacity.
- **Who pays.** Reports are **interactive**. Past 10 minutes of future capacity used, new interactive requests wait 20 seconds; past 60 they're rejected; past 24 hours everything is. Running jobs are never throttled, so Spark finishes while customers get `CapacityLimitExceeded`.

**How to prove it.** In the Capacity Metrics app's Compute page, the Throttling charts cross 60 minutes, a timepoint drill-through shows Notebook and Spark Job Definition items dominating background use, and System events show interactive rejection.

**The premise is out of date.** The Learn pages for **On-demand billing for Spark** (formerly Autoscale Billing for Spark) carry no preview label, and the Fabric Updates blog has announced it as generally available. The separate, category-based **on-demand billing** model (hybrid and F0 capacities) is still in preview. Confirm it for your region.

**2. Production architectural fix**

1. **Contain it this week.**
   - In the Spark compute settings, turn on **Disable job-level bursting**. One job is then capped at the base 256 vCores.
   - Lower the maximum node count on the ad hoc pools.
   - Turn on **workspace-level surge protection** to cap each workspace's rolling 24-hour CU share (checked every five minutes, so soft), and mark the customer-reporting workspace **Mission critical**.
2. **Pilot first: a small, separate capacity with on-demand billing for Spark, for the ad hoc workspaces only.**
   - Spark on that capacity doesn't burst or smooth, and doesn't touch the F128.
   - You set a **maximum CU** limit. When it is reached, interactive notebooks are throttled and batch jobs queue. The queue holds as many jobs as the maximum CU value.
   - Spark cost appears on its own meter in Cost Analysis.
   - Enabling or disabling on-demand billing, or lowering the maximum CU, cancels running on-demand Spark jobs, so change it outside working hours. It isn't supported on trial or P SKUs.
   - Run it for two to four weeks to get real cost-per-job data. It is a per-capacity switch, so it is easy to reverse.
3. **Keep scheduled ELT on reserved capacity.** It is predictable, and smoothing pays for its peaks out of capacity you already own. Reading across capacities works: usage is billed to the capacity of the item that runs, and the consuming capacity's throttling state decides whether a call is throttled.
4. **Decide on evidence.** Compare the on-demand meter with a reserved F SKU sized to the ad hoc peak and with an F256. Then assign workspaces by class: customer BI, scheduled data engineering and ad hoc work.
5. **Guardrails.** Budgets on the on-demand meter, alerts on Real-Time hub capacity events, and a pool policy: autoscale from one node, with a maximum below the burst ceiling.

**3. Key trade-offs**

| Option | Bursting and smoothing | Cost predictability | Isolation |
|---|---|---|---|
| Larger SKU (F256) | Both apply; the burst ceiling doubles to 1,536 vCores | Fixed and can be reserved | None: Spark grows into the new headroom |
| Separate data engineering capacity | Both apply inside it | Fixed, two bills | Full, because throttling is per capacity |
| On-demand billing for Spark | Neither applies to Spark | Variable, but bounded by maximum CU × hours | Full for Spark; jobs queue at the limit |

If ad hoc demand is steady all day, reserved capacity beats pay-as-you-go; on-demand wins when demand is spiky and mostly idle.

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn on capacity overage?
>
> **Quick answer:** Overage is GA, and it is enabled by default on new capacities with a 25% rolling 24-hour threshold, so check whether it is already on and quietly billing you. It pays for excess use at a premium rate instead of throttling, but it doesn't separate Spark from the reports: you pay to hide the contention. Keep it as an emergency buffer, not as the design.

> 🔗 **Go deeper:** [Fabric capacity: F SKUs, bursting, smoothing and throttling](#de-warehouse-showdown/h-fabric-capacity-f-skus-bursting-smoothing-and-throttling) · [9. Fabric: a BI-only capacity and a T-SQL mart](#de-warehouse-showdown/h-9-fabric-a-bi-only-capacity-and-a-t-sql-mart) · [Q742. Paused capacity leaves Monday mirror stale](#sa-m15/h-q742-paused-capacity-leaves-monday-mirror-stale)

### Q817. Mirrored table history vacuumed after an outage

> **Scenario.** A parcel carrier builds silver tables incrementally by time-travelling over Fabric-mirrored Azure SQL tables. After a three-day pipeline outage, the job fails because the versions it needs are gone, and a full reload takes a day. What removed them, and how should incremental reads from mirrored data be designed?

#### Architectural answer

**1. Root cause / core challenge**

Mirroring maintains its Delta tables for you, and that includes `VACUUM`.

- Learn says mirroring "automatically runs vacuum" to remove files that the current Delta log no longer references once they pass the retention threshold.
- For mirrors created in the portal after mid-June 2025, the default retention is **one day**; older ones default to seven. The REST API page still says seven, so read the actual value.
- The replicator merges source changes into the target table continuously, as often as every 15 seconds. Every merge creates a new version and makes some files obsolete.

The job diffed `VERSION AS OF` its stored version against the current one. Within a day of the outage, the files behind that version were vacuumed. The design assumed a retention clock it didn't own.

There is a second trap: **change data feed (CDF) doesn't avoid this on its own.** Delta's `_change_data` files "follow the retention policy of the table". A CDF reader that falls more than the retention period behind fails in exactly the same way.

**How to prove it.** Read the **Delta table management** setting (or `retentionInDays` in the item definition), then run `DESCRIBE HISTORY` through a lakehouse shortcut and compare the stored version's commit time with the retention window.

**2. Production architectural fix**

1. **Today: raise the retention.** Set `retentionInDays` above your longest tolerated outage, for example 7 to 14 days. The API allows 1 to 30. Then run one full reload. Mirroring storage is free up to 1 TB per CU, so extra history mostly costs storage headroom.
2. **Read changes, not snapshots.** Turn on **Delta change data feed** for the mirrored database. Learn lists extended capabilities as GA and billed by the compute used to process real changes.
   - CDF only records changes made after you enable it.
   - Read it from Spark through a **lakehouse shortcut** to the mirrored table. Learn says you can't query CDF directly on the mirrored item.
   - Keep the last committed version in a control table that you own, and advance it only after the silver write commits.
3. **Land a change log you control.**
   - Append each CDF batch, with `_change_type` and `_commit_version`, to a bronze Delta table in your own lakehouse, with a long retention.
   - Build silver from bronze, so a rebuild never depends on mirror history again.
4. **Check that the start version still exists before reading.**
   - If it has aged out, don't fail into a one-day reload. Run a bounded catch-up instead: a **watermark** read on a source-maintained `LastModifiedUtc` column, plus a key-level reconciliation to find deletes, which a watermark can't see.
   - If mirroring reseeds a table, treat its history as broken and take the same catch-up path. Check the Azure SQL mirroring docs for what triggers a reseed.
5. **Guardrail.** The orchestrator, not the job, alerts when the last processed commit is older than half the retention period.

```mermaid
flowchart LR
  S["Azure SQL Database"] --> M["Mirrored DB<br/>retention N days"]
  M --> C{"Start version<br/>still retained?"}
  C -->|"yes"| F["CDF read via<br/>lakehouse shortcut"]
  C -->|"no"| W["Watermark catch-up<br/>plus key reconcile"]
  F --> B["Bronze change log<br/>you own"]
  W --> B
  B --> G["Silver MERGE"]
```

```python
# shape only - check the current docs; ctl = your control table
from datetime import datetime, timedelta
RETAIN = timedelta(days=7) - timedelta(hours=12)   # retentionInDays minus margin
last = spark.table("ctl.cdf_progress").where("tbl = 'parcels'").first()["v"]
row = (spark.sql("DESCRIBE HISTORY lh.parcels_mirror")
       .where(f"version = {last}").select("timestamp").first())
if row is None or row[0] < datetime.utcnow() - RETAIN:   # mind session time zone
    raise RuntimeError("Behind retention: run watermark catch-up")
chg = (spark.read.format("delta").option("readChangeFeed", "true")
       .option("startingVersion", last + 1).table("lh.parcels_mirror"))
chg.write.mode("append").saveAsTable("bronze.parcels_changes")
```

**3. Key trade-offs**

- **Longer retention** costs storage and is capped at 30 days. It buys time, not correctness.
- **CDF** is a paid add-on, writes extra `_change_data` files and records nothing before it is enabled. It removes full-table diffs.
- **An owned bronze change log** means another copy and another job to run. It is the only part whose retention you set.
- **Watermarks** miss deletes and clock skew. Keep them as a fallback, not the primary path.
- **If silver tolerates daily latency,** a watermark copy straight from Azure SQL skips mirroring entirely, at the cost of load on the source.

#### Follow-up question and quick answer

> **Follow-up:** Why not stream from the mirrored table with Structured Streaming and a checkpoint?
>
> **Quick answer:** A Delta streaming source is held to the same retention clock. If the stream is down longer than the retention period, the files at its checkpoint offset are gone, and it fails or skips data depending on the options. Streaming is a fine reader, but you still need retention above your outage budget and an owned bronze log.

> 🔗 **Go deeper:** [Time travel and the two retention clocks](#de-delta-streaming/h-time-travel-and-the-two-retention-clocks) · [Fabric mirroring: zero-ETL replication](#de-oltp-ingestion/h-fabric-mirroring-zero-etl-replication) · [Watermark rules that prevent lost rows](#de-cheatsheet/h-watermark-rules-that-prevent-lost-rows)

### Q818. ADLS shortcut identity exposes HR files

> **Scenario.** A bank adds an ADLS Gen2 shortcut to a Fabric lakehouse through a connection that uses a service principal with broad read rights. Analysts with no ACLs on that storage account can now read restricted HR files. Why does the shortcut bypass the storage permissions, and how do you redesign connections and OneLake security roles?

#### Architectural answer

**1. Root cause / core challenge**

ADLS shortcuts always use **delegated** authorisation. The shortcut creator supplies a credential, and Learn says "all access to that shortcut is authorized by using that credential". Storage evaluates its RBAC and ACLs against the service principal, never against the analyst. So the analysts' missing ACLs were never consulted.

Once storage has said yes to the service principal, Fabric decides who may read the shortcut path:

- **Workspace Admins, Members and Contributors.** OneLake security roles don't restrict them at all. If analysts hold Contributor, no role can protect HR.
- **Viewers and users with item ReadAll.** They get data through the lakehouse's default **DefaultReader** role, which covers everything in the item, the shortcut included.
- **SQL analytics endpoint in delegated mode, and Direct Lake on SQL.** These read with the item owner's identity and then apply OneLake security roles.

The design effectively gave every lakehouse reader the service principal's broad read rights. This is the confused-deputy pattern: a privileged intermediary acts for callers whom the target system can't see.

**How to prove it:**

- In the storage account's `StorageBlobLogs`, reads of the HR path carry the service principal's object ID, not the analysts' IDs.
- In Fabric, list the workspace roles, and check the lakehouse's OneLake security roles for an unmodified DefaultReader.

```kusto
// shape only - check column names in the StorageBlobLogs reference
StorageBlobLogs
| where TimeGenerated > ago(14d) and Uri has "/hr/"
| summarize reads=count() by RequesterObjectId, AuthenticationType
```

**2. Production architectural fix**

1. **Contain.**
   - Delete the shortcut. The files stay in storage.
   - Remove the service principal's account-wide data role, and rotate its secret.
   - Use the storage logs to report what was read, and by which Fabric workloads.
2. **Scope the connection identity to the data, not the account.**
   - Prefer a **workspace identity**, which is bound to one workspace, or one service principal per data domain.
   - Grant it **Storage Blob Delegator** on the account, plus ACLs only on the directories that domain may expose. Learn documents this "Delegator + ACL" model for ADLS shortcuts.
   - The identity needs the *Generate a user delegation key* action. Learn warns that this requirement will be enforced.
3. **Separate shortcuts by sensitivity.**
   - Put HR in its own workspace and lakehouse, reached through its own connection.
   - Only HR data owners may *use* that connection. Binding a connection to a shortcut requires permission on the connection, so connection permissions become the control on who can create new paths to HR.
4. **Fix workspace roles.** Analysts should be **Viewers** in any workspace that holds sensitive shortcuts, never Contributors.
5. **Replace DefaultReader.**
   - Edit or delete DefaultReader. OneLake security is deny-by-default, so once it's gone readers see only what a role grants.
   - Create OneLake security roles per folder or table, with RLS and CLS where tables need them.
   - Expose HR to other teams only as curated tables through a OneLake-to-OneLake shortcut, which passes the caller's identity through by default.
6. **Close the engine gaps.**
   - Set the SQL analytics endpoint to **user's identity** mode.
   - Build semantic models with **Direct Lake on OneLake**, so OneLake roles apply end to end.
7. **Guardrails.**
   - Run a scheduled job that lists shortcuts and their connections through the REST APIs, and flags any connection whose identity has account-wide data roles.
   - Make "new external connection" a change that needs approval.

```mermaid
flowchart LR
  A["Analyst"] --> L["Lakehouse shortcut path"]
  L --> R{"OneLake security<br/>role allows path?"}
  R -->|"no"| D["Denied"]
  R -->|"yes"| C["Connection identity<br/>Delegator plus ACLs"]
  C --> S["Storage Account<br/>HR directory excluded"]
```

**3. Key trade-offs**

- **More connections and workspaces** mean more identities to rotate and more roles to maintain. Use workspace identities to avoid handling secrets.
- **Delegator plus ACLs** is precise, but ACLs don't inherit onto existing files. Set default ACLs, and back-fill once.
- **Removing DefaultReader** breaks existing readers until you assign them new roles. Stage it, and expect role changes to take about five minutes to apply, and group-membership changes about an hour.
- **Choose differently** if the bank needs storage ACLs to be the single source of truth per user: then don't use shortcuts for HR. Copy curated, de-identified data into Fabric instead.

#### Follow-up question and quick answer

> **Follow-up:** Can't we make the ADLS shortcut pass the analyst's own identity, so storage ACLs apply?
>
> **Quick answer:** Not for external shortcuts: Learn lists them as delegated only. Passthrough exists only for same-tenant OneLake-to-OneLake shortcuts. If per-user storage ACLs must decide access, query storage directly with user credentials, outside OneLake, or mirror those ACLs as OneLake roles.

> 🔗 **Go deeper:** [Q739. Open engine bypassing masking via storage](#sa-m15/h-q739-open-engine-bypassing-masking-via-storage) · [Identity is the perimeter](#sec-zero-trust/h-identity-is-the-perimeter) · [Managed identities and workload identity federation](#azs-security/h-managed-identities-and-workload-identity-federation)

### Q819. S3 shortcut egress after 2 GB compaction

> **Scenario.** A streaming-media company shortcuts 400 TB of Amazon S3 clickstream into OneLake. After the data team compacts the files to 2 GB each, as its Spark guidance advised, AWS egress costs rise sixfold because notebooks keep re-reading the same data. Why did compaction make it worse, and when should you copy instead of shortcut?

#### Architectural answer

**1. Root cause / core challenge**

The shortcut cache has a per-file size limit, and compaction moved every file past it.

How OneLake **shortcut caching** works:

- It is turned on per workspace (Workspace settings, OneLake tab).
- It keeps files read through an S3, S3-compatible, GCS or on-premises gateway shortcut for 1 to 28 days. The clock resets on each access.
- It refetches a file when the remote copy is newer.
- Learn: "Individual files greater than 1 GB in size aren't cached."

Before compaction, most clickstream files were small enough to cache. The first read paid egress, and repeated notebook scans were served from OneLake. At 2 GB, **no file is cacheable**. Every scan of every notebook now leaves AWS.

S3 shortcuts are read-only, so the compaction ran in AWS. But it replaced every file, so the warm cache became useless at a stroke.

The Spark advice was right for the wrong place: large files help scans where the data lives, but across a cloud boundary re-reads dominate. Sixfold is simply the read amplification, for example notebooks scanning the same hot 30 days about six times a week (illustrative).

**How to prove it:**

- List object sizes: everything is above 1 GB.
- Check caching and its retention in each workspace that reads the shortcut.
- Turn on S3 server access logs or CloudTrail data events. The same object keys are read repeatedly by the Fabric connection's IAM user.

**2. Production architectural fix**

1. **Today: stop re-reading.**
   - Enable caching with a retention that matches the reuse cycle, for example 7 to 14 days, in every workspace with readers.
   - Consolidate readers into fewer workspaces. The cache belongs to one workspace, so readers elsewhere, for example through OneLake-to-OneLake shortcuts, may not benefit. Test it.
2. **Rewrite the hot window below the cache limit.** On the AWS side, re-compact recent partitions to a target of about 256 to 512 MB (illustrative), comfortably under 1 GB. This is one more full egress of the hot window, but then the cache works. Make the AWS compaction job's target size part of the contract with the data producer.
3. **Copy what is hot and re-read.**
   - Land the hot window, say the last 90 days, as a Fabric-owned Delta table, using an incremental Spark job or Copy job that reads only new S3 prefixes.
   - Egress is then paid **once per byte**, not once per read.
   - The copy can be laid out for Fabric engines (V-Order, adaptive file sizes) and joins OneLake security like any lakehouse table.
4. **Keep the shortcut for the cold tail** that is read rarely, such as audits and occasional backfills.
5. **Guardrails.**
   - A weekly report of bytes read per external shortcut from AWS logs, and a budget alert on cross-cloud reads.
   - A shortcut-or-copy review when onboarding any dataset above a few TB (illustrative).

**When to copy and when to shortcut:**

| Signal | Shortcut | Copy |
|---|---|---|
| Re-reads per byte | About once | Many, across teams |
| Freshness | Must see source changes at once | Batch lag is acceptable |
| File sizes | Under 1 GB, or reads are rare | Large files, or a layout you can't control |
| Ownership | The source team must stay the system of record | You need your own layout, maintenance and retention |
| Data sovereignty | Data must not leave AWS at rest | Allowed to persist in Azure |

**3. Key trade-offs**

- **Copying** adds OneLake storage, a pipeline to run and a second copy to govern, including deletion for privacy requests. In return it turns variable egress into a fixed one-time cost.
- **Smaller files under the cache limit** cost some S3-side scan efficiency and more objects. The cache only helps if the same workspace re-reads within the retention period.
- **Caching serves stale-checked data.** OneLake refetches when the remote copy is newer, so it is safe, but every refetch is egress.
- **Choose differently** if reads are genuinely one-pass, such as a monthly model training run. Then a shortcut with no cache is cheapest.

#### Follow-up question and quick answer

> **Follow-up:** Couldn't the AWS side just make egress cheaper instead?
>
> **Quick answer:** Network pricing and private interconnects are commercial levers you can negotiate, but they don't change the multiplier. The design problem is reading the same bytes many times across a cloud boundary. Fix the multiplier first, with copy or cache, then negotiate the rate.

> 🔗 **Go deeper:** [Q741. Removing the nightly Snowflake to OneLake copy](#sa-m15/h-q741-removing-the-nightly-snowflake-to-onelake-copy) · [4. Killer four: small files](#de-spark-internals/h-4-killer-four-small-files) · [OPTIMIZE: paying the small-file tax](#de-delta-streaming/h-optimize-paying-the-small-file-tax)

### Q820. Databricks gold tables slow in Direct Lake

> **Scenario.** A sportswear brand's gold tables are written by Azure Databricks and exposed in Fabric through shortcuts for Direct Lake reports. Report visuals are slow, while the same tables rewritten by Fabric Spark are fast. What differs in how the two engines lay out the files, and where should gold tables be produced to serve Power BI?

#### Architectural answer

**1. Root cause / core challenge**

Direct Lake doesn't query Parquet in place. It **transcodes** column chunks into VertiPaq segments. So it cares about things other engines barely notice:

- **Row groups become segments.** Every Parquet row group becomes one column segment. Learn recommends 1 to 16 million rows per row group and warns that small or uneven row groups slow queries. Many row groups also mean many local dictionaries to merge into each column's global dictionary on a cold load.
- **V-Order.** Fabric's V-Order sorts and encodes Parquet for tighter RLE compression. VertiScan can then work on compressed data, and transcoding loads faster. V-Order is a Fabric write-time feature that Databricks doesn't apply. Its files are valid Parquet tuned for its own engine.
- **Deletion vectors.** Databricks `MERGE`, `UPDATE` and `DELETE` on tables with deletion vectors leave soft-deletes in place. Direct Lake must load the deletion vectors on every cold load. Direct Lake reads both deletion vectors and column mapping, so this costs time, not correctness.
- **Background rewrites.** Predictive optimisation and liquid-clustering `OPTIMIZE` rewrite files asynchronously. Each rewrite breaks **incremental framing**, so the model is retranscoded cold.
- **Pruning doesn't carry over.** Learn says Direct Lake doesn't use Delta or Parquet statistics to skip files or row groups. Liquid clustering helps Databricks SQL, not the report.

The Fabric Spark rewrite was fast because of V-Order and Fabric's file and row-group layout. V-Order is **off by default** in new Fabric workspaces, so confirm that rewrite ran with it on, through a read-heavy resource profile, a setting or `OPTIMIZE ... VORDER`.

**How to prove it.** Run Delta Analyzer (semantic-link-labs) on both copies and compare file counts, row-group counts and spread, and the V-Order flag. Then compare cold and warm visual timings, and check `INFO.STORAGETABLECOLUMNSEGMENTS()` after a framing.

**2. Production architectural fix**

1. **Decide where the serving layer is produced.** Keep Databricks as the producer of silver and the conformed gold logic. Produce a **Fabric-owned serving copy** of the tables that Power BI reads. Learn's own guidance for mirrored catalogs is to consider an extra V-Ordered, dimensionally modelled serving layer when the source layout can't meet performance needs.
2. **Choose the engine for that copy.**
   - **Fabric Spark** if the team writes PySpark. Set V-Order on the table or use the `readHeavyForPBI` resource profile. Keep runtime defaults such as adaptive file size and auto compaction.
   - **Fabric Warehouse** if the gold logic is T-SQL. V-Order is on by default and maintenance is automatic; disabling V-Order is warehouse-wide and irreversible.
3. **Load it incrementally.** Read the Databricks gold tables through the shortcut, preferably by change data feed, and append or `MERGE` into the serving table. Prefer **append-friendly** patterns, because overwrite destroys incremental framing.
4. **Don't let two engines maintain one table.** Running Fabric `OPTIMIZE` on the Databricks table through a writable shortcut creates concurrent writers. Databricks' predictive optimisation would also undo the layout. One table, one maintainer.
5. **Guardrails.**
   - Run Delta Analyzer checks in CI: row-group range, V-Order, and file count against the Direct Lake guardrail for your SKU (5,000 files and row groups per table on F64 and F128).
   - Use Direct Lake on OneLake, which fails rather than silently falling back.
   - Schedule compaction weekly, not nightly.

```python
# shape only - Fabric Spark notebook; check property names in the docs
spark.sql("""
CREATE TABLE IF NOT EXISTS serve.fact_sales
TBLPROPERTIES ('delta.parquet.vorder.enabled' = 'true')
AS SELECT * FROM dbx_gold.fact_sales WHERE 1 = 0""")
chg = (spark.read.format("delta").option("readChangeFeed", "true")
       .option("startingVersion", last_v + 1).table("dbx_gold.fact_sales"))
# needs CDF enabled on the Databricks table; MERGE on the business key; record last_v
```

**3. Key trade-offs**

| Option | Upside | Cost |
|---|---|---|
| Databricks gold read through a shortcut | One copy, one pipeline | No V-Order; rewrites cause cold reloads; slow visuals |
| Fabric Spark serving copy | Fast Direct Lake; append-friendly | A second copy, more Fabric CU, lineage across two platforms |
| Fabric Warehouse serving copy | V-Order and maintenance by default | T-SQL rewrite of gold; Warehouse CU |
| Import mode | The fastest queries | Refresh windows and duplicated data |

Choose to stay on the shortcut if the tables are small, in the low millions of rows, where the transcoding cost is minor.

#### Follow-up question and quick answer

> **Follow-up:** Would a mirrored Azure Databricks catalog fix it instead of raw ADLS shortcuts?
>
> **Quick answer:** It fixes governance and discovery, because it syncs Unity Catalog metadata. But it still uses shortcuts to the Databricks-written files, so the layout problem stays. Learn says mirrored catalogs keep the source layout. You still need a V-Ordered serving copy for heavy Direct Lake use.

> 🔗 **Go deeper:** [Predictive optimization: maintenance you don't schedule](#de-delta-streaming/h-predictive-optimization-maintenance-you-don-t-schedule) · [Fabric Warehouse vs Fabric Lakehouse](#de-warehouse-showdown/h-fabric-warehouse-vs-fabric-lakehouse) · [9. Fabric: a gold aggregate as a materialized lake view](#de-elt-medallion/h-9-fabric-a-gold-aggregate-as-a-materialized-lake-view-spark-sql-shape-only)

## Delta Lake internals: concurrency, small files, clustering, deletion vectors and VACUUM (Q821–Q829)

### Q821. Six streaming MERGEs colliding on one trips table

> **Scenario.** A ride-hailing platform runs six concurrent streaming MERGE jobs into one Delta trips table partitioned by date. At peak, 30% of micro-batches fail with concurrent-modification conflicts and retry storms build up. Why does optimistic concurrency reject them, and do you fix it with partition predicates, row-level concurrency or a single writer?

#### Architectural answer

**1. Root cause / core challenge**

Delta has no lock server. Each MERGE records the version it read and the files it read. It then writes new files and tries to commit the next version. If another commit landed first, the loser checks whether that commit touched what it read:

- **`ConcurrentAppendException`**: another writer added files in a partition this MERGE read (anywhere, in an unpartitioned table).
- **`ConcurrentDeleteReadException`**: another writer removed, that is rewrote, a file this MERGE read.

At peak, all six jobs update trips that started today, so all six read today's `date` partition. One commit wins and the others fail. The job restarts and replays the same micro-batch while more commits land: the retry storm.

Two amplifiers are common:

- **A MERGE condition only on `trip_id`.** Nothing limits the files the MERGE reads, so even a late fare correction for last Tuesday collides with today's writers.
- **Compaction without deletion vectors.** On such tables, MERGE and OPTIMIZE (including auto compaction) can conflict.

Row-level concurrency is not a switch you can flip here. It detects conflicts per row instead of per file, but Learn requires Databricks Runtime 14.3 LTS or above, deletion vectors, and **a table with no partitions**. The liquid clustering page adds that turning off row tracking also disables it. And even then, two jobs updating the *same trip row* still conflict, which is exactly what six lifecycle streams (accepted, started, location, completed, fare, rating) do.

**How to prove it:**

- Group the failed batches by exception class.
- In `DESCRIBE HISTORY`, find which job won each conflicting version.
- Sample the six streams for shared `trip_id`s within one trigger interval. A high overlap rules out row-level concurrency as the cure.

**2. Production architectural fix**

1. **Stop the storm today.**
   - Add explicit partition filters to the MERGE condition, built from the dates in each batch.
   - Make the MERGE idempotent with a sequence guard, so a replayed batch is harmless.
   - Retry with jitter at the job level, not in a tight loop.
   - Enable deletion vectors, once every reader supports them, so OPTIMIZE stops colliding with the MERGEs. Never run ZORDER on this table: MERGE plus `OPTIMIZE ZORDER BY` can conflict even with row-level concurrency.
2. **Durable fix: one writer.**
   - Project the six streams to one event schema, `unionByName` them, and fold each micro-batch to one row per `trip_id` with the latest value per attribute.
   - Run **one MERGE per micro-batch** from one checkpoint. A single writer can't conflict with itself.
   - To shrink the blast radius, let each source blind-append to a `trip_events` bronze table. Blind INSERTs never conflict under the default WriteSerializable isolation. The single MERGE stream then reads that table.
3. **Layout for headroom.** Convert the table to liquid clustering (see [Q822](#sa-m17/h-q822-device-by-hour-partitions-to-liquid-clustering)). Row-level concurrency then lets the remaining occasional writers, such as GDPR deletes and backfills, coexist when they touch different rows.
4. **Guardrail.**
   - Alert on conflict exceptions per hour.
   - Make "one streaming writer per mutable table" a design-review rule.

```mermaid
flowchart LR
  S1["Dispatch stream"] --> U["Union and fold<br/>one row per trip_id"]
  S2["Trip state stream"] --> U
  S3["Fare and payment stream"] --> U
  S4["Three more streams"] --> U
  U --> M["One MERGE per micro-batch<br/>explicit date filter, seq guard"]
  M --> T["silver.trips Delta table"]
```

```python
# shape only - check the current docs; latest = folded micro-batch
def upsert(latest, batch_id):
    days = ",".join(f"'{r.trip_date}'" for r in
                    latest.select("trip_date").distinct().collect())
    (DeltaTable.forName(spark, "silver.trips").alias("t")
       .merge(latest.alias("s"),
              "t.trip_id = s.trip_id AND t.trip_date = s.trip_date "
              f"AND t.trip_date IN ({days})")
       .whenMatchedUpdateAll(condition="s.seq > t.last_seq")
       .whenNotMatchedInsertAll()
       .execute())
```

**3. Key trade-offs**

- **Partition filters** cost almost nothing, but they only help when writers touch different dates. At peak they all touch today.
- **Row-level concurrency** needs a re-layout, a recent runtime and readers that support deletion vectors. Learn notes it can add execution time, and it does nothing for same-row updates.
- **A single writer** adds one fold step and couples the six sources. One malformed source can stall all of them unless bronze sits in between.
- **Serializable isolation** only adds conflicts. Stay on WriteSerializable.
- **Choose differently** when writers truly own disjoint rows, such as per-region streams. Then parallel writers on a liquid-clustered table work well.

#### Follow-up question and quick answer

> **Follow-up:** Why not serialise the six jobs with an external lock, such as a blob lease?
>
> **Quick answer:** A lock held for a whole MERGE gives you a single writer with extra failure modes: lease expiry mid-commit, and starvation of the slowest job. You pay the serial cost without the batching gain of folding six streams into one MERGE. Build the single writer deliberately instead.

> 🔗 **Go deeper:** [Optimistic concurrency: how two writers agree](#de-delta-streaming/h-optimistic-concurrency-how-two-writers-agree) · [Deletion vectors](#de-delta-streaming/h-deletion-vectors-crossing-out-a-line-instead-of-reprinting-the-book) · [Idempotency patterns](#de-cheatsheet/h-idempotency-patterns)

### Q822. Device-by-hour partitions to liquid clustering

> **Scenario.** A telematics firm partitions an 800 GB Delta table by device and hour. It now holds 40 million files, queries spend minutes in planning and listing, and the nightly OPTIMIZE never completes. What was wrong with the partitioning choice, and how do you move the table to liquid clustering without stopping ingestion?

#### Architectural answer

**1. Root cause / core challenge**

The partition key multiplies two cardinalities. Illustratively, 5,000 devices × 8,760 hours gives about 44 million possible partitions a year, each holding a few kilobytes.

The numbers confirm it: 800 GB ÷ 40 million files is about **20 KB per file**. Learn's guidance is blunt:

- Don't partition a table under 1 TB.
- Each partition should hold at least 1 GB.

Three costs follow:

- **Planning.** Queries read the Delta log, not the folders. But the snapshot carries one add entry, with statistics, per file. Forty million entries must be rebuilt and filtered on the driver before any task starts.
- **Listing.** `VACUUM` in its default FULL mode lists the whole table directory: millions of folders.
- **OPTIMIZE can't win.** It cannot combine files across partition boundaries, and each device-hour folder holds only a handful of tiny files. So it visits tens of millions of partitions, produces files that are still small, and starts again the next night.

**How to prove it:**

- `DESCRIBE DETAIL` gives `numFiles` and `sizeInBytes`.
- In `system.query.history`, compare `compilation_duration_ms` (metadata loading and optimisation) with `execution_duration_ms` for the slow queries.

**2. Production architectural fix**

1. **Contain it tonight.**
   - Stop the full-table OPTIMIZE.
   - Switch to `VACUUM … LITE` (Databricks Runtime 16.1 and above), which finds removable files from the transaction log instead of listing the directory.
2. **Choose the target layout.**
   - Cluster by `(device_id, event_ts)`. Learn says to use the original timestamp, not a derived hour column.
   - At 800 GB, keep to two keys.
   - On a Unity Catalog managed table, `CLUSTER BY AUTO` is the alternative.
3. **Path A, in place (Databricks Runtime 18.1 and above):** `ALTER TABLE … REPLACE PARTITIONED BY WITH CLUSTER BY`.
   - Batch readers see no downtime. Batch writers see none on 15.4 LTS and above.
   - Streams must restart. With schema tracking, they resume without losing commits. Without it, restart them with a new checkpoint and a start version.
   - Partition columns you keep become **hierarchical** keys, and Learn warns against high-cardinality hierarchical keys. So unset that property for `device_id`.
   - Then recluster with `OPTIMIZE … FULL`. Changing columns triggers a large first reclustering, which is acceptable at 800 GB.
   - Rollback is `RESTORE`, so don't VACUUM the pre-conversion files until you've signed off.
4. **Path B, shadow table**, for older runtimes or a Lakeflow streaming table (conversion doesn't support those; change the pipeline definition to `CLUSTER BY` instead):
   - Create `telemetry_lc` with `CLUSTER BY`.
   - Backfill from `VERSION AS OF V` in day-sized INSERTs, which cluster on write above the size thresholds.
   - Bridge new commits with a stream that reads the old table from `startingVersion` V+1. This works for append-only ingestion; use the change data feed if MERGEs also write to the table.
   - At cutover, pause ingestion for minutes, let the bridge drain, swap names with `ALTER TABLE … RENAME TO`, and restart ingestion against the new table.
5. **Guardrail.**
   - Require review for any `PARTITIONED BY` on tables under 1 TB.
   - Alert when `sizeInBytes / numFiles` falls below a set floor.

```sql
-- Path A, Databricks Runtime 18.1+; rehearse on a DEEP CLONE first
ALTER TABLE iot.telemetry
  REPLACE PARTITIONED BY WITH CLUSTER BY (device_id, event_ts);
ALTER TABLE iot.telemetry
  UNSET TBLPROPERTIES ('delta.liquid.hierarchicalClusteringColumns');
OPTIMIZE iot.telemetry FULL WHERE event_ts >= '2026-11-01'; -- hot data first
OPTIMIZE iot.telemetry FULL;
DESCRIBE HISTORY iot.telemetry LIMIT 20; -- REORG, UPGRADE PROTOCOL, REPLACE
```

```mermaid
flowchart LR
  I["Ingestion stream"] --> O["Old partitioned table"]
  O -->|"backfill to version V"| N["New clustered table"]
  O -->|"bridge stream from V+1"| N
  N --> C{"Bridge lag<br/>near zero?"}
  C -->|"yes"| X["Pause ingestion, drain,<br/>rename, restart on new"]
  C -->|"no"| N
```

**3. Key trade-offs**

| Choice | Upside | Cost or risk |
|---|---|---|
| In-place conversion | No copy, minimal downtime | Needs 18.1+; writer 7 and reader 3, one-way: `DROP FEATURE` can't remove row tracking ([Q826](#sa-m17/h-q826-liquid-clustering-upgrades-the-table-protocol)) |
| Shadow table | Works on any runtime; easy rollback | Double storage for a while; bridge logic; a short writer pause |
| CLUSTER BY AUTO | Keys follow the workload | Managed tables only; needs predictive optimization and query history |

#### Follow-up question and quick answer

> **Follow-up:** Why not partition by date and Z-order by device instead?
>
> **Quick answer:** At 800 GB, daily partitions hold about 2 GB each, so the partitions are reasonable. But Z-order rewrites whole partitions, predictive optimization never runs it, and a partitioned table gets no row-level concurrency. Liquid clustering on `(device_id, event_ts)` gives the same pruning incrementally.

> 🔗 **Go deeper:** [OPTIMIZE: paying the small-file tax](#de-delta-streaming/h-optimize-paying-the-small-file-tax) · [Killer four: small files](#de-spark-internals/h-4-killer-four-small-files) · [Q710. Random device UUID clustering key never converges](#sa-m15/h-q710-random-device-uuid-clustering-key-never-converges)

### Q823. Nightly four-column Z-order on 60 TB

> **Scenario.** A card issuer runs OPTIMIZE ZORDER BY on four columns of a 60 TB transactions table every night. Each run takes nine hours, rewrites most of the table, and file skipping on any single column has barely improved. Why does Z-ordering behave like this, and what evidence would justify moving to liquid clustering?

#### Architectural answer

**1. Root cause / core challenge**

**Z-order re-sorts whole partitions.** It maps each row's four values onto one space-filling curve and rewrites files so that neighbours on the curve share files. Learn says Z-ordering is "not idempotent but aims to be an incremental operation": its run time isn't guaranteed to fall, and re-running only does nothing on a partition that received *no* new data.

A card ledger gets more than new swipes. Settlements, reversals and chargebacks are MERGEd into weeks of history every night. So most partitions, or the whole table if it is unpartitioned, count as "changed" and are re-sorted in full. That explains nine hours and most of 60 TB rewritten.

**Four columns dilute locality.** Learn says Z-order "effectiveness drops with each extra column". With four dimensions interleaved, each file's min/max range on any *one* column stays wide, so a filter on `card_id` alone still overlaps most files. Z-ordering a column with no collected statistics (beyond the first 32 columns, by default) is wasted compute.

**Second-order costs:**

- `OPTIMIZE ZORDER BY` can conflict with concurrent MERGEs even on tables with deletion vectors or row-level concurrency.
- Predictive optimization never runs ZORDER and ignores Z-ordered files, so the table sits outside automatic maintenance.

**2. Production architectural fix**

Build the evidence first. That is the bar-raiser's real question.

1. **Measure rewrite amplification.** From `DESCRIBE HISTORY`, take `numRemovedBytes` per OPTIMIZE run and compare it with the night's ingest volume. Illustratively, 40 TB rewritten for 300 GB of new and changed data is about 130×.
2. **Measure skipping per column.** In `system.query.history`, compute `pruned_files / (pruned_files + read_files)` for query classes that filter on one column. Do it before and after a nightly run. Open the query profile of two hero queries to see pruning at the scan.
3. **Pilot.**
   - Deep-clone a representative slice, for example 90 days.
   - Run `ALTER TABLE … CLUSTER BY` with two to four candidate keys, then `OPTIMIZE … FULL`.
   - Replay a week of real query text and a week of incremental loads.
   - Compare the pruning ratio per column, minutes of OPTIMIZE per day and bytes rewritten per day against thresholds agreed in advance.
   - Watch the slice size. Learn says more keys hurt single-column filters on tables under 10 TB, and the gap becomes negligible as tables grow. A small pilot can understate how well four keys do at 60 TB.
4. **Migrate.**
   - Stop the nightly ZORDER first, because clustering and ZORDER don't combine.
   - If the table is unpartitioned, use `ALTER TABLE … CLUSTER BY` directly.
   - If it is date-partitioned, use `REPLACE PARTITIONED BY WITH CLUSTER BY` (18.1 and above). The date becomes a hierarchical key, which suits its low cardinality.
   - Recluster history in slices with `OPTIMIZE … FULL WHERE`, newest first, over several nights. Old Z-ordered files stay readable meanwhile.
5. **Run steady state.** Use incremental OPTIMIZE every hour or two, or predictive optimization on a managed table, optionally `CLUSTER BY AUTO` seeded with the four columns. Make nightly bytes rewritten and the pruning ratio SLOs.

```sql
-- rewrite amplification per OPTIMIZE run
SELECT version, timestamp,
       operationParameters.zOrderBy        AS zorder_cols,
       operationMetrics.numRemovedBytes / 1e12 AS tb_rewritten,
       operationMetrics.numAddedFiles       AS files_added
FROM (DESCRIBE HISTORY cards.transactions)
WHERE operation = 'OPTIMIZE'
ORDER BY version DESC LIMIT 14;
```

**3. Key trade-offs**

- **Liquid clustering** requires writer version 7 and reader version 3. Every external reader of the table must support them, so inventory them first.
- **The one-off full recluster** of 60 TB is hours of compute. Spread it with `FULL WHERE` slices.
- **Incremental clustering** leaves recent data partly unclustered between runs. That is fine for nightly reporting, but check fraud queries that scan the last hour.
- **Choose differently:** if queries really filter on one or two columns, Z-ordering only the newest partitions (`OPTIMIZE … WHERE`) is a cheap stopgap. It still decays where late MERGEs land.

#### Follow-up question and quick answer

> **Follow-up:** The pilot shows liquid clustering pruning only slightly better than Z-order. Do you still migrate?
>
> **Quick answer:** Probably yes, if nightly rewrite volume and OPTIMIZE duration fall sharply. Equal pruning at a fraction of the maintenance cost, plus row-level concurrency for the settlement MERGEs, is the win. If neither cost nor conflicts improve, keep Z-order and narrow it to recent partitions.

> 🔗 **Go deeper:** [ZORDER (legacy) vs liquid clustering](#de-delta-streaming/h-zorder-legacy-vs-liquid-clustering) · [Q28. Liquid clustering vs partitioning and ZORDER](#de-interview-tier2/h-q28-liquid-clustering-vs-partitioning-and-zorder-what-changed-and-how-would-you-migrate) · [Q711. Scattered MERGE churn on a balance table](#sa-m15/h-q711-scattered-merge-churn-on-a-balance-table)

### Q824. Predictive optimization coverage gaps

> **Scenario.** After moving to Unity Catalog, an e-commerce team switches off its nightly OPTIMIZE and VACUUM jobs because predictive optimization is on by default. Three months later, storage has doubled and queries on half the tables have slowed. Which tables did predictive optimization skip, and why, and how do you audit its coverage?

#### Architectural answer

**1. Root cause / core challenge**

"On by default" means *eligible tables inherit it*. Predictive optimization runs `OPTIMIZE`, `VACUUM` and `ANALYZE` (and refreshes full-text indexes) **only on Unity Catalog managed tables**. Learn's limitations exclude **external tables** and tables received as OpenSharing recipients.

A Unity Catalog migration usually registers the existing ADLS folders as external tables with `LOCATION`. That is very likely the "half": no compaction, no statistics, and no garbage collection since the nightly jobs stopped.

Other ways a table falls out:

- **No commit since enablement.** A table needs a commit from Azure Databricks compute before predictive optimization applies, so idle tables are never evaluated.
- **An explicit `DISABLE`** at catalog, schema or table level. It overrides the account setting, even when the account is enabled later.
- **Serverless can't reach the storage.** A firewall or Private Link gap makes operations fail with `FAILED: PRIVATE_LINK_SETUP_ERROR`.
- **Z-ordered tables.** Predictive optimization doesn't run ZORDER and ignores Z-ordered files, so their layout decays.
- **Region or plan.** The Premium plan and a supported region are required.
- **A cost-benefit skip.** The operation was evaluated and judged not worth running.

Storage can double even where it *does* run:

- VACUUM honours `delta.deletedFileRetentionDuration`, so a table set to 90 days keeps 90 days of rewritten files.
- `SET MANAGED` conversions keep the old data for 14 days.
- Soft delete on the storage account can retain what VACUUM deleted. Check that separately.

**2. Production architectural fix**

1. **Inventory.** Join `system.information_schema.tables` to the operations history (snippet below). Then:
   - On Databricks Runtime 18 LTS and above, read skip reasons with `DESCRIBE TABLE EXTENDED … AS JSON` (the `predictive_optimization_evaluations` field) or the **History** tab.
   - Run `DESCRIBE CATALOG|SCHEMA|TABLE EXTENDED` to find inherited and explicit settings.
2. **Triage today.** Reinstate scheduled OPTIMIZE and `VACUUM … LITE` jobs for the external tables that churn the most.
3. **Convert, rather than keep scheduling.** Use `ALTER TABLE … SET MANAGED` (17.3 LTS and above, or serverless):
   - It copies while readers and writers keep running, then blocks writes briefly at the switch.
   - Streams must restart, and path-based access is redirected.
   - The converted table inherits predictive optimization.
   - Cancel any OPTIMIZE jobs on the table during conversion.
   - Check that external clients can read managed tables.
4. **Fix the network.** Give serverless compute private connectivity to the storage accounts.
5. **Wake idle tables.** Run `VACUUM` once, after which predictive optimization evaluates the table daily.
6. **Move Z-ordered tables to liquid clustering** ([Q823](#sa-m17/h-q823-nightly-four-column-z-order-on-60-tb)).
7. **Guardrail.**
   - Publish a weekly coverage report.
   - Alert on any `FAILED:` status.
   - Make managed tables the default for new tables.
   - Treat any retention above 7 days as an explicit, owned decision.

```sql
-- the history table is in Public Preview; records lag up to ~12 h
WITH po AS (
  SELECT catalog_name, schema_name, table_name,
    max(CASE WHEN operation_type = 'VACUUM' AND operation_status = 'SUCCESSFUL'
             THEN end_time END) AS last_vacuum,
    max(CASE WHEN operation_type IN ('COMPACTION','CLUSTERING')
              AND operation_status = 'SUCCESSFUL' THEN end_time END) AS last_optimize,
    count_if(operation_status LIKE 'FAILED%') AS failures
  FROM system.storage.predictive_optimization_operations_history
  WHERE start_time > current_timestamp() - INTERVAL 30 DAYS
  GROUP BY ALL)
SELECT t.table_catalog, t.table_schema, t.table_name, t.table_type,
       po.last_vacuum, po.last_optimize, po.failures
FROM system.information_schema.tables t
LEFT JOIN po ON po.catalog_name = t.table_catalog
  AND po.schema_name = t.table_schema AND po.table_name = t.table_name
WHERE t.table_type IN ('MANAGED', 'EXTERNAL')
ORDER BY t.table_type DESC, po.last_vacuum NULLS FIRST;
```

**3. Key trade-offs**

- **Conversion** puts storage under Unity Catalog's managed location. Path-based code keeps working through redirects, which Learn says adds several hundred milliseconds per access, so migrate to names.
- **Keeping external tables** keeps full control of folder layout, but you own the maintenance jobs forever.
- **Serverless maintenance** is billed on a serverless jobs SKU. Watch `usage_quantity` per catalog in the same system table.
- **Choose differently** for tables written by non-Databricks engines that can't use managed-table APIs: keep them external, with explicit jobs.

#### Follow-up question and quick answer

> **Follow-up:** Audit needs 90 days of time travel on orders. Do you turn predictive optimization off for that table?
>
> **Quick answer:** No. Set `delta.deletedFileRetentionDuration` to 90 days, with `logRetentionDuration` at least as long (required from Runtime 18.0), and predictive optimization's VACUUM honours it. Price the extra storage. For regulatory retention, keep periodic deep-clone snapshots, because Learn warns against using table history as a backup.

> 🔗 **Go deeper:** [Predictive optimization: maintenance you don't schedule](#de-delta-streaming/h-predictive-optimization-maintenance-you-don-t-schedule) · [Retention, time travel and VACUUM](#de-cheatsheet/h-retention-time-travel-and-vacuum) · [Unity Catalog: one front desk for every table](#de-delta-streaming/h-unity-catalog-one-front-desk-for-every-table)

### Q825. CLUSTER BY AUTO versus hand-picked keys

> **Scenario.** A gaming studio is moving 200 Delta tables to liquid clustering. One camp wants CLUSTER BY AUTO everywhere; the other hand-picks keys from today's dashboards, including a unique event ID. Which tables get which approach, which keys are traps, and how do you prove that file pruning improved?

#### Architectural answer

**1. Root cause / core challenge**

Both camps are half right.

**`CLUSTER BY AUTO`** has hard prerequisites:

- A Unity Catalog **managed** Delta table, on Databricks Runtime 15.4 LTS or above.
- **Predictive optimization enabled.**

It reads the table's query history and changes keys only when the predicted skipping savings outweigh the clustering cost. Learn lists when it may pick **no keys at all**: the table is too small, the layout is already effective, queries are infrequent, or the workloads run older runtimes. So "AUTO everywhere" silently does nothing on external tables, and little on cold ones.

**Hand-picked keys** freeze today's dashboards into the layout. The trap keys:

- **The unique event ID.** Clustering on it gives tight per-file ranges, but that only pays for point lookups. A random UUID has no correlation with time, so it uses up one of at most four key slots and weakens locality on the columns dashboards actually filter. A time-ordered ID duplicates `event_ts`, and Learn says to keep only one of two highly correlated columns.
- **Derived columns.** Use `event_ts`, not `event_date`.
- **Too many keys on small tables.** Under 10 TB, four keys filter worse than two on a single column.
- **Ineligible columns.** Keys need collected statistics (the first 32 columns by default on external tables), and map or array elements can't be keys.
- **A low-cardinality favourite**, such as `platform`. Make it a hierarchical key (Runtime 17.1 and above) rather than a peer of `player_id`.

**2. Production architectural fix**

1. **Classify the 200 tables with a rule, not a vote.**

| Table class | Approach |
|---|---|
| Managed, predictive optimization on, varied or changing queries | `CLUSTER BY AUTO`, seeded with today's filter columns as hints |
| New managed tables with no query history | Manual hint keys, then `ALTER TABLE … CLUSTER BY AUTO` |
| External tables, managed Iceberg v2 | Manual keys; better, convert to managed first |
| Lakeflow streaming tables and materialized views | `CLUSTER BY AUTO` in the pipeline definition |
| Strict-SLA tables with a stable filter, such as a leaderboard | Manual keys, hierarchical on season or date |
| Small dimension tables | Nothing: ingestion-time clustering suffices |

2. **Serve event-ID lookups another way.**
   - Most lookups arrive with a timestamp, so add an `event_ts` range to the support tool's query.
   - If true key-value latency is required, serve it from an operational store.
3. **Baseline before you change anything.** Take two weeks of `system.query.history`. It covers SQL warehouses, serverless and Lakeflow pipelines, not classic all-purpose clusters. Collect, per dashboard:
   - `pruned_files` and `read_files`;
   - `read_files_bytes`;
   - p95 `total_duration_ms`.
4. **Check what AUTO actually chose.**
   - `AUTO_CLUSTERING_COLUMN_SELECTION` rows in `system.storage.predictive_optimization_operations_history` show `new_clustering_columns`, `has_column_selection_changed` and `additional_reason`.
   - `CLUSTERING` rows show the bytes it rewrote.
5. **Prove it on the hero queries.** In the query profile, compare files and bytes pruned at the scan before and after. For a proof of concept, `OPTIMIZE … EXTENDED` (Beta) selects keys on demand.

```sql
-- pruning ratio per dashboard per week; to filter by table, match statement_text (admin or PII group only)
SELECT query_source.dashboard_id                         AS dashboard,
       date_trunc('WEEK', start_time)                    AS wk,
       sum(pruned_files) / nullif(sum(pruned_files + read_files), 0) AS prune_ratio,
       sum(read_files_bytes) / 1e9                       AS gb_read,
       percentile(total_duration_ms, 0.95)               AS p95_ms
FROM system.query.history
WHERE statement_type = 'SELECT' AND execution_status = 'FINISHED'
  AND NOT from_result_cache
  AND start_time >= current_date() - INTERVAL 42 DAYS
GROUP BY ALL ORDER BY dashboard, wk;
```

**3. Key trade-offs**

- **AUTO** costs serverless maintenance compute and gives up control. Keys can change under you, which moves benchmark baselines.
- **Manual keys** are predictable, but someone must own their review every quarter.
- **Result-cache hits** have no profile, so exclude them or the "after" numbers flatter.
- **Either way, the table protocol upgrades one way.** Inventory non-Databricks readers first ([Q826](#sa-m17/h-q826-liquid-clustering-upgrades-the-table-protocol)).
- **Choose manual** wherever predictive optimization can't run, or where a contractual SLA needs a fixed layout.

#### Follow-up question and quick answer

> **Follow-up:** AUTO picked `session_id`, and the analytics lead disagrees. Do you override it?
>
> **Quick answer:** First read `additional_reason` in the operations history and compare pruning on the disputed queries. If you still override, `ALTER TABLE … CLUSTER BY (cols)` turns AUTO off and fixes the keys. Alternatively, set the keys as hints and re-enable AUTO, accepting that it may move them again.

> 🔗 **Go deeper:** [ZORDER (legacy) vs liquid clustering](#de-delta-streaming/h-zorder-legacy-vs-liquid-clustering) · [Q710. Random device UUID clustering key never converges](#sa-m15/h-q710-random-device-uuid-clustering-key-never-converges) · [Q712. Phone number lookups in a 60 TB call table](#sa-m15/h-q712-phone-number-lookups-in-a-60-tb-call-table)

### Q826. Liquid clustering upgrades the table protocol

> **Scenario.** A container-shipping line enables liquid clustering on a shipment table. The next morning, a partner's Flink job on an old Delta Standalone connector and an Iceberg reader using UniForm both fail, though no data changed. What did enabling clustering switch on underneath, and how do you plan table-feature upgrades for shared tables?

#### Architectural answer

**1. Root cause / core challenge**

`ALTER TABLE … CLUSTER BY` is not a layout hint. It is a **protocol upgrade**, and it changes nothing in the rows.

- The open Delta protocol defines `clustering` as a writer feature that needs `domainMetadata`.
- On Databricks, enabling clustering also turns on `v2Checkpoint` by default from DBR 14.3 LTS (you can override it with `delta.checkpointPolicy = 'classic'` before enabling). It turns on **deletion vectors** and **row tracking** by default, unless you override them first.
- Learn's warning is blunt. Liquid clustering tables use **writer version 7 and reader version 3**, clients that don't support them "cannot read these tables", and protocol versions can't be downgraded. Learn also says streaming reads fail when they meet a commit that changes table metadata.

**The Flink job.** Delta Standalone is deprecated in favour of Delta Kernel, and in practice it predates the table-features protocol. It sees reader version 3 and stops. That is correct: guessing would return deleted rows.

**The Iceberg reader.** Learn says you can't enable deletion vectors on a table with `IcebergCompatV2`. So the likely story is one of two things:

- Someone kept clustering's defaults by moving the table to `IcebergCompatV3` (DBR 18 LTS and above). That publishes Iceberg v3 metadata, with deletion vectors and row lineage, which a v2-only reader can't open.
- Iceberg metadata generation failed or lagged after the upgrade commit.

**How to prove it:**

- Run `DESCRIBE DETAIL` and compare `minReaderVersion`, `minWriterVersion` and `tableFeatures` with the `protocol` action in the previous commit in `_delta_log`.
- `DESCRIBE HISTORY` shows the `CLUSTER BY` commit at the time the failures started.
- For the Iceberg side, check `SHOW TBLPROPERTIES` for `enableIcebergCompatV2` or `V3`. Then check `converted_delta_version` in the "Delta Uniform Iceberg" section of `DESCRIBE EXTENDED`.

**2. Production architectural fix**

1. **Restore the partner's reads first.**
   - `CLUSTER BY NONE` only stops future clustering. It removes no features.
   - On DBR 16.3 and above, `DROP FEATURE` can remove `deletionVectors` and `v2Checkpoint`.
   - `clustering`, `domainMetadata` and `rowTracking` are not on the droppable list.
   - Each drop conflicts with concurrent writes, so pause ingestion and restart streams afterwards.
   - Dropping leaves a `checkpointProtection` writer feature, which Learn says doesn't block read-only OSS clients.
   - Re-check `minReaderVersion` afterwards rather than assuming it fell. Learn lists liquid clustering itself as needing reader version 3, while the Delta protocol defines `clustering` as writer-only.
2. **Fix the Iceberg side to match its reader.**
   - If the reader is v2-only, keep `IcebergCompatV2` and leave deletion vectors off.
   - If the table was moved to v3, Learn's downgrade path is `RESTORE` with `protocolDowngradeAllowed`. That is a data-changing commit, so warn your streaming consumers first (see [Q829](#sa-m17/h-q829-restore-under-streaming-readers-doubles-gold)).
3. **Move the partner off storage-path reads.**
   - Offer OpenSharing, or Unity Catalog's Iceberg REST catalog with credential vending.
   - Otherwise require a Kernel-based connector. The Kernel-based Flink connector is still maturing, so check its release notes before you depend on it.
4. **Make feature changes a release.** For every shared table, keep a consumer register (engine, connector version and access path), sourced from Unity Catalog lineage and audit logs. Rehearse each upgrade on a clone and point each consumer at it:

```sql
-- shape only: rehearse the upgrade on a clone, not the shared table
CREATE TABLE ship.rehearsal.shipment SHALLOW CLONE ship.gold.shipment;
ALTER TABLE ship.rehearsal.shipment SET TBLPROPERTIES (
  'delta.enableDeletionVectors' = false,
  'delta.enableRowTracking'     = false,
  'delta.checkpointPolicy'      = 'classic');
ALTER TABLE ship.rehearsal.shipment CLUSTER BY (vessel_id, eta_date);
DESCRIBE DETAIL ship.rehearsal.shipment;  -- read the protocol you would ship
```

5. **Guardrail.**
   - Run a daily job that compares `tableFeatures` on shared tables with an approved list, and alerts on drift.
   - Make sure only the table owner's group can `ALTER` shared tables.
   - Set the workspace's auto-enable deletion vectors setting explicitly, because its default varies by region.

**3. Key trade-offs**

- **Overriding the defaults** keeps older readers working, but turning off deletion vectors or row tracking also turns off row-level concurrency. MERGE gets slower and conflicts more.
- **Dropping features** keeps history readable through protected checkpoints. A full downgrade for legacy *writers* needs `TRUNCATE HISTORY`, which discards history older than 24 hours.
- **Sharing through a catalog** adds a dependency on Unity Catalog, but it means the client contract stops being "whatever library the partner happens to run".
- **Choose differently** if the table has no external readers: take every default.

#### Follow-up question and quick answer

> **Follow-up:** Can't we just set `delta.minReaderVersion` back to 1?
>
> **Quick answer:** No. Learn says changing those properties neither prevents upgrades nor downgrades the table. Only `DROP FEATURE` removes a feature, and only for the features on its supported list.

> 🔗 **Go deeper:** [UniForm and Iceberg interoperability](#de-delta-streaming/h-uniform-and-iceberg-interoperability) · [ZORDER (legacy) vs liquid clustering](#de-delta-streaming/h-zorder-legacy-vs-liquid-clustering) · [One Iceberg estate across three engines](#sa-m15/h-q740-one-iceberg-estate-across-three-engines)

### Q827. Deletion vectors pile up after cheap MERGEs

> **Scenario.** After enabling deletion vectors, a subscription-billing firm's hourly MERGE drops from 25 minutes to 4, but over a month its dashboards slow threefold and storage keeps growing. What is accumulating in the table, and how do you schedule purging and compaction without losing the write-side gain?

#### Architectural answer

**1. Root cause / core challenge**

Deletion vectors turn copy-on-write into **merge-on-read**. Without them, a MERGE that touches one row rewrites the whole Parquet file. With them, it does two cheap things:

- It writes a small bitmap that marks the old row position as deleted.
- It writes the new row version to a new file.

That is why the MERGE fell from 25 minutes to 4. The cost has moved to reads, and it compounds. Over 720 hourly MERGEs a month, three things pile up:

1. **Dead rows inside live files.** Readers still decode them, then filter them out with the bitmap. A subscription row updated daily leaves about 30 dead copies a month.
2. **Small, unclustered files of new versions.** These weaken file skipping, so dashboards open more files.
3. **Storage that VACUUM cannot reclaim.** A file that holds dead rows is still part of the current version, so VACUUM won't touch it until something rewrites it.

Learn adds a catch: compaction has "no strict guarantees" of applying deletion vectors. A file that isn't a compaction candidate keeps its dead rows.

**How to prove it:**

- In `DESCRIBE HISTORY`, the MERGE rows' `operationMetrics` show `numTargetDeletionVectorsAdded` rising and `numTargetRowsCopied` near zero.
- `DESCRIBE DETAIL` shows `numFiles` and `sizeInBytes` growing faster than the live row count.
- The dashboard query profile shows rows scanned far above rows returned.
- Check whether maintenance is actually running. Predictive optimization covers only Unity Catalog **managed** tables. Look in `system.storage.predictive_optimization_operations_history`, or at the skip reasons in `DESCRIBE TABLE EXTENDED … AS JSON` (DBR 18 LTS and above).

**2. Production architectural fix**

1. **Purge once, off-peak.**
   - Run `REORG TABLE … APPLY (PURGE)`. It rewrites every file that has soft-deleted rows.
   - Set `spark.databricks.delta.reorg.purgeMode = rows` so it scans only those files, not every Parquet footer.
   - Then run `OPTIMIZE` and re-measure the dashboards.
2. **Keep deletion vectors on.** The write gain is the point. Turning them off brings back the 25-minute MERGE and also removes row-level concurrency.
3. **Shrink what each MERGE touches.**
   - Cluster the table on the MERGE keys, for example `account_id`, and add those keys to the `ON` clause.
   - Fewer files touched means fewer bitmaps and fewer scattered rows.
   - Avoid Hive-style partitions here. Learn notes that MERGE on a partitioned table may rewrite small touched files instead of writing deletion vectors, while liquid-clustered tables keep the deletion-vector path.
4. **Schedule the two clocks separately.**
   - Let predictive optimization run `OPTIMIZE` and `VACUUM` if the table is managed. If it isn't, schedule `OPTIMIZE` every one or two hours, which Learn suggests for tables with many updates.
   - Add a **daily** `REORG … APPLY (PURGE)` in a quiet window between two MERGE runs. Daily is an illustrative cadence; tune it to the dead-row ratio.
   - Use row-level concurrency, plus a gap in the schedule, so the purge and the hourly MERGE don't fight.
5. **Reclaim storage.** VACUUM removes the rewritten files only after `delta.deletedFileRetentionDuration`, 7 days by default. Expect storage to fall about a week after the first purge, not the same day.
6. **Guardrail.** Alert when the dead-row ratio passes a threshold, for example 10% (illustrative). Also alert on files per GB and on the p95 dashboard time.

```python
# shape only: dead-row ratio from the latest snapshot's add actions
adds = spark.read.json(f"{table_path}/_delta_log/*.json").where("add IS NOT NULL")
(adds.selectExpr("add.deletionVector.cardinality AS dead",
                 "get_json_object(add.stats,'$.numRecords') AS rows")
     .selectExpr("sum(dead)/sum(rows) AS dead_ratio").show())
# a real check must use the checkpoint plus later commits, not all JSON
```

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Daily REORG PURGE | Bounded dead rows | A rewrite of the touched files each day; it can contend with MERGE |
| Frequent OPTIMIZE | Fewer small files | Compute; does not guarantee DVs are applied |
| Clustering on MERGE keys | Fewer files touched per MERGE | One-off reclustering cost |
| Longer retention | Deeper time travel | More storage, held longer |

- **Choose differently** for a table that is read thousands of times per write. Copy-on-write, with deletion vectors off, can be cheaper overall.

#### Follow-up question and quick answer

> **Follow-up:** A customer exercises erasure. Is `REORG … APPLY (PURGE)` enough?
>
> **Quick answer:** No. It removes the rows from the current files, but older files still hold them for time travel. Learn's sequence is purge, then `VACUUM` once those files are past the retention period, so the erasure SLA must allow for that window.

> 🔗 **Go deeper:** [Deletion vectors: crossing out a line](#de-delta-streaming/h-deletion-vectors-crossing-out-a-line-instead-of-reprinting-the-book) · [Predictive optimization](#de-delta-streaming/h-predictive-optimization-maintenance-you-don-t-schedule) · [Scattered MERGE churn on a balance table](#sa-m15/h-q711-scattered-merge-churn-on-a-balance-table)

### Q828. Zero-retention VACUUM on a points table

> **Scenario.** To cut storage cost, an engineer at an airline loyalty programme disables the retention safety check and vacuums a points table with zero retention. A long-running streaming reader and a four-hour report fail with missing-file errors, and nobody can restore yesterday's version after a bad MERGE. Walk me through what broke and the retention policy you set.

#### Architectural answer

**1. Root cause / core challenge**

A Delta version is a list of files in the log. VACUUM deletes files that the current version no longer references, once they are older than the retention threshold. With the check disabled and `RETAIN 0 HOURS`, it deletes **every file not in the latest version**.

Each failure is the same fact seen from a different angle:

- **The streaming reader** was working through older versions. Their files were gone, so it failed with `DELTA_FILE_NOT_FOUND_DETAILED`. Learn says such a stream must be reset with a full refresh, and that `ignoreMissingFiles` "silently produces incorrect results".
- **The four-hour report** pinned a snapshot when it started. Any MERGE committed in the meantime made that snapshot's files "unreferenced", and VACUUM removed them mid-query.
- **RESTORE failed** because the log still describes yesterday's version (`delta.logRetentionDuration` defaults to 30 days), but its data files are gone. Learn says you can't restore to a version whose files were deleted.
- **In-flight writes are at risk too.** Learn warns that uncommitted files from long-running writers can be deleted.

Two details make this worse:

- **On DBR 18, VACUUM ignores the retention argument *except* 0 hours.** The one value that still overrides the table property is the dangerous one.
- **The saving was small.** VACUUM only removes old versions' files, so at most about 7 days of churn. On a 2 TB table changing 40 GB a day (illustrative), that is about 280 GB.

**How to prove it:** `DESCRIBE HISTORY` shows `VACUUM START` and `VACUUM END` with the files deleted. VACUUM audit logging is on by default for Unity Catalog managed tables.

**2. Production architectural fix**

1. **Recover what you can.**
   - Reset the stream with a new checkpoint (and a new `txnAppId` if it uses `foreachBatch`).
   - Re-run the report.
   - For the bad MERGE, rebuild the affected accounts from bronze or the points ledger source.
   - If blob soft delete was on for the storage account, deleted files may be recoverable. Check that it applies to your hierarchical-namespace account before you rely on it.
2. **Set retention from the slowest consumer, not from cost:**
   - `delta.deletedFileRetentionDuration` must be at least your longest query, plus the longest stream outage you tolerate, plus your "undo a bad change" window. For example, 14 days.
   - `delta.logRetentionDuration` must be at least as long. DBR 18 enforces that.
   - Learn's caveat applies: time travel is not a backup.
3. **Take real backups.** Run an incremental deep clone into a separate catalog, with its own long retention. This follows Learn's archiving pattern. The clone has independent history, so a VACUUM on the source can't reach it.
4. **Hand VACUUM to predictive optimization.** It honours the table property, so no human needs to run VACUUM on this table.
5. **Guard the check.**
   - Fix `spark.databricks.delta.retentionDurationCheck.enabled = true` in compute policies.
   - A session `SET` may still override a policy value (check this on your compute types). So the real control is privilege: only the platform service principal holds `MODIFY` on production tables.

```sql
-- shape only - retention as policy, backups outside the blast radius
ALTER TABLE loyalty.silver.points SET TBLPROPERTIES (
  'delta.deletedFileRetentionDuration' = 'interval 14 days',
  'delta.logRetentionDuration'         = 'interval 30 days');

CREATE OR REPLACE TABLE loyalty_bkp.silver.points_daily
  DEEP CLONE loyalty.silver.points
  TBLPROPERTIES ('delta.deletedFileRetentionDuration' = 'interval 90 days',
                 'delta.logRetentionDuration'         = 'interval 90 days');
```

**3. Key trade-offs**

- **Retention costs storage.** The cost is roughly daily churn × retention days, so 14 days at 40 GB a day is about 560 GB (illustrative). It does not scale with table size.
- **Deep clones** double the base storage and need their own erasure handling. You must purge erased members there too.
- **Long retention conflicts with erasure.** Retention plus purge time must fit inside the erasure SLA.
- **Choose differently** for scratch or derived tables with no readers and a cheap rebuild. There, a short retention is reasonable, but still not zero while anything is running.

#### Follow-up question and quick answer

> **Follow-up:** Could the engineer have reduced cost safely?
>
> **Quick answer:** Yes. They could use `VACUUM … DRY RUN` to size the prize, compact the small files, and lower the retention to the measured slowest consumer through the table property. Most "storage cost" on a churning table is dead rows and small files, not old versions.

> 🔗 **Go deeper:** [Time travel and the two retention clocks](#de-delta-streaming/h-time-travel-and-the-two-retention-clocks) · [Retention, time travel and VACUUM](#de-cheatsheet/h-retention-time-travel-and-vacuum) · [Recovering from an UPDATE without a WHERE clause](#sa-m15/h-q714-recovering-from-an-update-without-a-where-clause)

### Q829. RESTORE under streaming readers doubles gold

> **Scenario.** A bad MERGE corrupts 3% of a pension administrator's contributions table, so an engineer restores it to yesterday's version. Downstream streaming readers then fail on a non-append change; restarted with the error suppressed, they double the gold totals. What went wrong in the recovery, and how should you repair a table that streams read?

#### Architectural answer

**1. Root cause / core challenge**

RESTORE looks like an undo, but in the log it is a new commit. That commit:

- **removes** every current file;
- **re-adds** yesterday's files with `dataChange = true`.

Learn says this directly: "Restore is a data-changing operation and might result in duplicate data for downstream workloads". Its example shows a restored table re-emitting rows the stream had already processed.

A Delta streaming source accepts only appends, so the readers stopped at the first non-append commit they met. How the error was then "suppressed" decides the damage:

- **`ignoreChanges`** re-emits every row of every rewritten or re-added file. The RESTORE re-added the files holding all of yesterday's contributions, including the 97% that were never wrong, so append-style gold sums counted them twice. Learn lists it as a legacy option (replaced by `skipChangeCommits` from DBR 12.2 LTS), and delta.io marks it deprecated.
- **`skipChangeCommits`** would not double anything. It silently drops both the bad MERGE and the RESTORE, so gold drifts from silver with no error.

The deeper fault is in the design. The gold layer keeps **running totals** fed by an append stream, so the only change it can absorb is an append.

**How to prove it:**

- `DESCRIBE HISTORY` shows the `RESTORE` commit, with `num_restored_files` close to the whole table.
- The stream's progress for the batch after the restart shows input rows near the full table size.
- Gold minus silver, grouped by contribution month, is about +100% for the restored range.

```mermaid
flowchart LR
  V40["v40 good data"] --> V41["v41 bad MERGE<br/>3% of rows"]
  V41 --> V42["v42 RESTORE<br/>removes all, re-adds v40 files"]
  V42 --> S{"Stream option"}
  S -->|"ignoreChanges"| D["Every re-added row<br/>emitted again"]
  S -->|"skipChangeCommits"| K["Both commits skipped<br/>gold silently stale"]
  D --> G["Gold running totals doubled"]
```

**2. Production architectural fix**

1. **Contain it.** Stop the gold streams and freeze the reports that use them, before month-end statements go out.
2. **Rebuild gold from silver, not from the stream.**
   - Recompute the affected contribution periods from silver's current, now correct, state as an idempotent batch: `replaceWhere` on the period column.
   - Reconcile totals against silver per scheme and per month.
3. **Restart from a known version.**
   - Start each stream with a **new checkpoint** and `startingVersion` set to the commit after the RESTORE, so nothing replays.
   - If it uses `foreachBatch` with `txnAppId`, use a new `txnAppId`. Learn warns that a new checkpoint restarts batch IDs at 0, and Delta would skip them as duplicates.
4. **Next time, repair forward.** Don't RESTORE a table that streams read. Correct only the damaged rows with a MERGE from the last good version (Learn's own time-travel repair pattern):

```sql
-- correct the 3% in place: an UPDATE commit, not a table swap
MERGE INTO pension.silver.contributions AS t
USING (SELECT * FROM pension.silver.contributions VERSION AS OF 40
       WHERE batch_id IN (SELECT batch_id FROM ops.bad_merge_scope)) AS s
ON t.contribution_id = s.contribution_id
WHEN MATCHED THEN UPDATE SET *;
-- rows the bad MERGE inserted need a matching DELETE
```

5. **Make corrections flow downstream.**
   - Gold reads silver's **change data feed**, so a fix arrives as `update_preimage` and `update_postimage` pairs.
   - Gold applies them with a key-based MERGE, or recomputes the touched keys' aggregates, never `+=`.
   - Alternatively, gold becomes a materialized view that recomputes on change.
6. **Guardrail.**
   - Write a runbook that forbids `ignoreChanges` on financial pipelines.
   - Restrict who can RESTORE production tables.
   - Run a nightly silver-versus-gold reconciliation that pages on a variance.

**3. Key trade-offs**

| Repair | Good for | Risk |
|---|---|---|
| RESTORE plus full downstream refresh | Small tables, no streams | Long rebuild; any stream left running double counts |
| Corrective MERGE plus CDF | Streamed, regulated tables | Needs CDF consumers and scoped repair logic |
| Gold as materialized view | Simple aggregates | Higher latency; pipeline-managed |

CDF adds some write and storage overhead, which is small next to a restated pension statement.

#### Follow-up question and quick answer

> **Follow-up:** How do you stop the bad MERGE reaching silver at all?
>
> **Quick answer:** Use write-audit-publish. Run the MERGE against a shallow clone, check row counts, totals and key uniqueness against expectations, then apply it to silver. Also set an alert threshold on `numTargetRowsUpdated` against the expected batch size.

> 🔗 **Go deeper:** [Structured Streaming: a table that never stops growing](#de-delta-streaming/h-structured-streaming-a-table-that-never-stops-growing) · [Idempotency: the property that makes retries boring](#de-elt-medallion/h-idempotency-the-property-that-makes-retries-boring) · [Schema swap release breaks streams and double-counts](#sa-m15/h-q718-schema-swap-release-breaks-streams-and-double-counts)

## Azure Databricks and Spark at scale (Q830–Q836)

### Q830. One straggler task AQE never splits

> **Scenario.** A grocery chain's daily join of four billion sales lines to promotions runs three hours: 1,999 tasks finish in minutes while one runs for two and a half hours. Adaptive skew-join handling is enabled but never triggers. Why might AQE not see this skew, and how do you fix it: salting, isolating the hot key or broadcasting?

#### Architectural answer

**1. Root cause / core challenge**

The 2,000 tasks match a fixed `spark.sql.shuffle.partitions` of 2,000. One key hashes to one partition. In grocery data, that key is almost always the sentinel for **"no promotion"** (a null or `0` `promo_id`), or one national multibuy.

AQE's skew join handling works only under narrow conditions:

1. **The join must be a shuffle join.** Learn says AQE handles skew only in sort-merge and shuffle-hash joins, and "never" in broadcast joins.
2. **The partition must pass both size tests.** It must be over `skewedPartitionFactor` (5) times the median **and** over `skewedPartitionThresholdInBytes` (256 MB).
3. **The skewed side must be splittable for the join type.** For `LEFT OUTER`, only the left side can be split. For `RIGHT OUTER`, only the right. `FULL OUTER` can't be split on either side.
4. **Splitting must not add a shuffle.** If the join feeds an aggregate or window keyed on `promo_id`, splitting would break the distribution that operator needs. Spark then skips the rule unless `spark.sql.adaptive.forceOptimizeSkewedJoin` (default `false`) is on.
5. **The straggler may not be in the join at all.** It could be a `groupBy` or window after the join, which skew join handling never touches.

**How to prove it:**

- In the Spark UI, compare the long task's shuffle-read size with the median.
- In `DataFrame.explain()` after the run (not `SQL EXPLAIN`, which shows only the initial plan), look for `SortMergeJoin` with `isSkew=true`. Its absence, or an `Exchange` or `HashAggregate` on `promo_id` straight after the join, explains the miss.
- Run `SELECT promo_id, count(*) … GROUP BY 1 ORDER BY 2 DESC LIMIT 10` to name the hot key.

```mermaid
flowchart TD
  H["Hot key found"] --> N{"Is it the no-promotion<br/>sentinel?"}
  N -->|"yes"| I["Isolate: skip the join<br/>for those rows, union back"]
  N -->|"no"| B{"Promotions small enough<br/>to broadcast?"}
  B -->|"yes"| C["Broadcast promotions:<br/>no shuffle of sales"]
  B -->|"no"| A{"Shuffle join, splittable side,<br/>no extra shuffle?"}
  A -->|"yes"| Q["Tune AQE thresholds"]
  A -->|"no"| S["Salt the hot keys"]
```

**2. Production architectural fix**

1. **Isolate the hot key first.** It is exact and costs nothing. Rows with no promotion don't need the join: filter them out, join the rest, then `unionByName` with nulls for the promotion columns.
   - Null keys never match in an inner join anyway, so they were shuffled for nothing.
2. **Broadcast the small side.**
   - Promotions filtered to the trading date range is usually small. A `BROADCAST(p)` hint removes the shuffle of four billion rows completely.
   - Learn advises a planned hint, because AQE switches only after shuffling both sides.
   - You can't broadcast the preserved side of an outer join, and the build side must fit in memory.
3. **Unblock AQE where it applies.**
   - If a following aggregate is the blocker, set `forceOptimizeSkewedJoin = true` and accept the extra shuffle.
   - Or rewrite as a two-stage aggregation.
4. **Salt the real hot keys.** Use this when hot keys are genuine promotions and the promotions side is too big to broadcast. Spread the big side's hot keys over N buckets and replicate those keys' promotion rows N times:

```python
# shape only - salt only the hot keys; N chosen from the key histogram
N = 32
hot = [r.promo_id for r in hot_keys_df.collect()]
s = sales.withColumn("salt", F.when(F.col("promo_id").isin(hot),
        (F.rand() * N).cast("int")).otherwise(F.lit(0)))
p = (promos.withColumn("salt", F.when(F.col("promo_id").isin(hot),
        F.explode(F.sequence(F.lit(0), F.lit(N - 1)))).otherwise(F.lit(0))))
joined = s.join(p, ["promo_id", "salt"], "left").drop("salt")
```

5. **Don't lean on the SKEW hint.** Databricks documents its `SKEW` hint only in the legacy archive, and Learn says AQE handling "usually performs better".
6. **Guardrail.**
   - Alert on the ratio of the slowest task to the median task in each job.
   - Profile key distribution in silver.
   - Stop hard-coding shuffle partitions. Databricks can size them automatically when you set them to `auto`.

**3. Key trade-offs**

| Fix | Cost | Choose when |
|---|---|---|
| Isolate the sentinel | A union and some code | The hot key needs no lookup |
| Broadcast | Memory on every executor | The small side fits comfortably |
| Force AQE split | An extra shuffle | The join type allows the split |
| Salting | N-fold replication of hot dimension rows; harder to read | Real hot keys, big dimension |

#### Follow-up question and quick answer

> **Follow-up:** Why not just lower `skewedPartitionFactor` to 2?
>
> **Quick answer:** It only helps when AQE is already in the right place: a shuffle join with a splittable side and no extra shuffle. It does nothing for a broadcast, a window or a `FULL OUTER` join. It also splits too eagerly elsewhere.

> 🔗 **Go deeper:** [Adaptive Query Execution](#de-spark-internals/h-adaptive-query-execution) · [Killer one: skew](#de-spark-internals/h-1-killer-one-skew) · [Store ID distribution skew in a dedicated pool](#sa-m15/h-q743-store-id-distribution-skew-in-a-dedicated-pool)

### Q831. SCD Type 2 join fan-out inflating shuffle

> **Scenario.** A SaaS company's nightly Spark job sees shuffle writes grow from 40 GB to 3 TB in a week and costs rise eightfold; the team plans bigger clusters. The only recent change was to a customer dimension's history handling. Why is the shuffle a symptom rather than the cause, and how do you find the real fault?

#### Architectural answer

**1. Root cause / core challenge**

Shuffle bytes are rows times row width crossing an exchange. The input barely grew, yet shuffle grew 75 times (40 GB to 3 TB), so something inside the plan is *making* rows.

The history change is the suspect:

- `dim_customer` moved from Type 1 to Type 2, so `customer_id` stopped being unique.
- Joins written as `f.customer_id = d.customer_id`, with no current-row or as-of predicate, silently became many-to-many.
- If the history tracks a volatile column such as `last_login_at`, active customers gain a version nightly: about eight per key after a week (illustrative), so each fact row matches eight.
- Joined twice, for bill-to and ship-to customer, that is 8 × 8 = 64, and wider rows take shuffle near 75 times. Cost rose less, eightfold, because scans and writes didn't grow.

The fan-out happens in the join; the shuffle only carries the extra rows onward. A bigger cluster moves duplicates faster, and AQE's skew handling splits partitions but removes no rows. The real fault is correctness: every gold total built on this join has been overstated for a week.

**How to prove it:**

- **Spark UI, SQL/DataFrame tab.** On the join node, compare "number of output rows" with the fact side's input rows. Many-to-one should be 1.0; here it is about 8 and rising.
- **Uniqueness check** on the join key (snippet below), and `DESCRIBE HISTORY dim_customer` to date the jump in rows written.
- **Reconcile** yesterday's billed revenue in gold against the billing system.

```mermaid
flowchart LR
  F["1 invoice row"] --> J1{"Join on customer_id<br/>no current filter"}
  D["8 versions of<br/>the customer"] --> J1
  J1 --> R1["8 rows"]
  R1 --> J2{"Join again for<br/>ship-to customer"}
  J2 --> R2["64 rows"]
  R2 --> S["Shuffle into<br/>the aggregate"]
  S --> G["Overstated<br/>gold totals"]
```

**2. Production architectural fix**

1. **Stop the scale-up.** Pause the affected gold tables and tell consumers which reports are overstated, and since when.
2. **Fix the predicate.** There are two kinds of join:
   - **Current state** ("segment now"): join a published `dim_customer_current` view of open versions: `__END_AT IS NULL` for an AUTO CDC target, `is_current = true` for a hand-built one.
   - **As of** ("segment when invoiced"): add `f.invoice_ts >= d.__START_AT AND (f.invoice_ts < d.__END_AT OR d.__END_AT IS NULL)`, if history is sequenced by timestamp.
   - Better still, resolve a surrogate `customer_sk` once, at fact load.
3. **Narrow the history** to business columns: `TRACK HISTORY ON` in SQL AUTO CDC, `track_history_column_list` in Python, or the compare list in a hand-written MERGE.
4. **Restate** the week's gold partitions with `replaceWhere`, and reconcile before republishing.
5. **Guardrails:**
   - A uniqueness test on every join key (dbt `unique`, or a validation query that fails the run).
   - A cardinality gate: after a many-to-one join, rows out must equal fact rows in.
   - Alerts on shuffle bytes and join output rows against a rolling baseline.
   - Don't lean on `PRIMARY KEY`: on Azure Databricks, key constraints are informational, not enforced. Never mark one `RELY` unless you can guarantee it, because the optimiser may trust it.

```sql
-- 1. Is the join key still unique?
SELECT customer_id, count(*) AS versions
FROM silver.dim_customer
GROUP BY customer_id HAVING count(*) > 1
ORDER BY versions DESC LIMIT 20;

-- 2. The only view downstream jobs may join to
CREATE OR REPLACE VIEW gold.dim_customer_current AS
SELECT * FROM silver.dim_customer WHERE __END_AT IS NULL;

-- 3. Cardinality gate: fail the job unless this returns 0
SELECT count(*) - (SELECT count(*) FROM silver.fact_invoice
                   WHERE invoice_date = :d) AS extra_rows
FROM silver.fact_invoice f
LEFT JOIN gold.dim_customer_current d USING (customer_id)
WHERE f.invoice_date = :d;
```

**3. Key trade-offs**

- **The gates cost** a count and a GROUP BY per run, far less than another week of 3 TB shuffles.
- **Surrogate keys at load time** make history joins safe, but add a lookup and a late-arriving-dimension rule to the fact load.
- **As-of range joins** are slower than equi-joins; use them only where the business needs history at event time.
- **Narrow history tracking** loses detail on volatile columns. If auditors need it, keep it in an event table.

#### Follow-up question and quick answer

> **Follow-up:** Couldn't you just add `DISTINCT` after the join and ship tonight?
>
> **Quick answer:** It hides the symptom with another full shuffle. It also drops legitimate duplicate facts, such as two identical line items, and still picks an arbitrary dimension version. Fix the predicate, and keep the cardinality gate so the next change can't reopen it.

> 🔗 **Go deeper:** [Slowly changing dimensions: types 1, 2 and 3 with real rows](#de-elt-medallion/h-slowly-changing-dimensions-types-1-2-and-3-with-real-rows) · [Narrow vs wide transformations and the shuffle](#de-spark-internals/h-narrow-vs-wide-transformations-and-the-shuffle) · [dbt: a model contract, data tests and a unit test](#de-quality-governance/h-6-dbt-a-model-contract-data-tests-and-a-unit-test)

### Q832. Serverless Photon versus Python UDFs and streaming

> **Scenario.** A bank moves 300 Databricks jobs to serverless compute, where Photon is always on, expecting faster and cheaper runs. SQL-heavy jobs improve, but jobs built on Python UDFs and stateful streaming are no faster and cost more. Why, and how do you decide workload by workload between serverless and classic compute?

#### Architectural answer

**1. Root cause / core challenge**

The premise checks out. Learn says Photon is enabled on serverless compute, SQL warehouses and serverless pipelines, and serverless jobs turn on autoscaling and Photon automatically. But Photon only speeds up the operators it supports.

**Python UDFs.** The Photon docs say plainly that Photon doesn't support UDFs, RDD APIs or Dataset APIs. A stage with a Python UDF falls back to the Spark runtime and ships rows to Python workers. On serverless, PySpark UDFs run in isolated sandboxes with a fixed 1 GiB memory limit per sandbox, which you can't change. So these jobs get no Photon gain, and they pay serverless rates for time spent serialising rows.

**Stateful streaming.** Photon supports stateless streaming only. Serverless notebooks and jobs also accept only `Trigger.AvailableNow()` or the deprecated `Trigger.Once()`. `ProcessingTime` and `Continuous` raise `INFINITE_STREAMING_TRIGGER_NOT_SUPPORTED`. The migrated streams therefore became frequent short runs. Each run pays start-up, reloads state and replans, and performance-optimised mode, the default, is the one used to keep latency down.

**Billing shape (no prices).**

- Classic compute is DBUs plus the Azure VMs you choose, and you can apply VM reservations or Spot capacity.
- Serverless DBUs include the compute, and the platform chooses its size.
- Performance-optimised mode consumes more DBUs than standard mode for the same work, at the same price per DBU.

**How to prove it, per job:**

- The serverless query profile shows the percentage of task time spent in Photon. On classic compute, the Spark UI colours Photon operators.
- `system.billing.usage` gives DBUs per run, including `product_features.performance_target`.
- For classic runs, join the Azure cost export to get the VM cost as well.

**2. Production architectural fix**

1. **Measure before moving more.** Run each job on both compute types with the same inputs three to five times. Compare cost per successful run, p95 duration and Photon share.
2. **Classify the 300 jobs:**

| Workload | Default home | Why |
|---|---|---|
| SQL or DataFrame batch, high Photon share | Serverless, standard mode if the SLA allows | No idle clusters; start in 4–6 minutes for fewer DBUs |
| Python-UDF heavy, after a rewrite attempt | Classic jobs compute, Photon off | No Photon gain; you choose the VM shape and Spot |
| Always-on stateful stream | Classic jobs compute, or a Lakeflow pipeline in continuous mode | Serverless jobs can't run time-based triggers |
| Minute-level incremental stream | Serverless `AvailableNow` on a schedule | Cheapest serverless streaming pattern per Learn |
| Needs RDDs, R, init scripts, Spark UI, most Spark confs, or runs over 7 days | Classic | Not supported on serverless |

3. **Rewrite UDFs first.** Built-in functions and SQL expressions run in Photon. Where Python is unavoidable, vectorised pandas or Arrow UDFs cut serialisation cost, but they still sit outside Photon.
4. **Turn Photon off deliberately on classic** for UDF-bound jobs. Photon instance types consume DBUs at a different rate, so paying that rate for a fallback plan buys nothing. Through the API, Photon is on only if `runtime_engine` is `PHOTON`.
5. **Check retries.** Serverless auto-optimisation retries failed tasks by default. Turn it off for jobs that are not idempotent.
6. **Guardrail.** Run a monthly query that flags serverless jobs with a low Photon share and high DBUs, plus classic clusters with low utilisation, then re-place them.

```yaml
# shape only - Declarative Automation Bundle
resources:
  jobs:
    nightly_risk_sql:
      performance_target: STANDARD    # serverless, slower start, fewer DBUs
    fraud_features_udf:
      job_clusters:
        - job_cluster_key: udf
          new_cluster:
            runtime_engine: STANDARD  # Photon off: UDF-bound
```

**3. Key trade-offs**

- **Serverless** removes cluster tuning, idle cost and start-up waits. It also removes your levers: Spark confs, VM choice, reservations and the Spark UI.
- **Classic** gives control and VM discounts, but you own sizing, policies and idle time, which is the waste serverless was meant to remove.
- **Mixed estates** need two cost models and two runbooks. Keep the split rule simple, and review it as Photon coverage and serverless features change.
- **Choose all-serverless** when ops headcount is the binding constraint and the UDF jobs are a small share of spend.

#### Follow-up question and quick answer

> **Follow-up:** The streaming team says to keep the stateful streams on serverless and just schedule `AvailableNow` every minute. Is that wrong?
>
> **Quick answer:** It works if minute-level freshness is enough. But each run pays start-up and a state reload, so measure DBUs per hour against a small classic cluster that stays up. For always-on, low-latency streams, Learn points to Lakeflow pipelines in continuous mode or a continuous job, not a tight schedule.

> 🔗 **Go deeper:** [Photon](#de-spark-internals/h-photon) · [Job compute vs all-purpose compute vs serverless](#de-spark-internals/h-job-compute-vs-all-purpose-compute-vs-serverless) · [Compute cost levers](#de-quality-governance/h-compute-cost-levers)

### Q833. Serverless egress to on-premises SQL Server

> **Scenario.** A life-sciences manufacturer adopts a Databricks serverless workspace, and its serverless jobs cannot reach a firewalled on-premises SQL Server; the network team refuses to allow broad Azure address ranges. How does serverless compute reach outside networks, and how do you design egress control and private connectivity that satisfies the auditors?

#### Architectural answer

**1. Root cause / core challenge**

Serverless compute runs in the Databricks-managed serverless compute plane, not in your VNet. With no extra configuration, traffic leaves it in one of three ways:

- **Service endpoints** to Azure Storage in the region, allowed through a network security perimeter and the `AzureDatabricksServerless` service tag.
- **Public NAT IPs** to everything else, published as regional CIDR blocks in `ip-ranges.json`. Updates publish as often as every 30 days, new IPs can go live 60 days later, and the old "stable IPs" list is decommissioned.
- **Private endpoints** created through a network connectivity configuration (NCC). These target Azure resources, such as Azure SQL or storage, not an on-premises host directly.

So the network team is right: the default path means allowing changing regional platform ranges, not specific to your account, into a validated system that isn't on the internet anyway. The real gap is a private, owned path from the serverless plane into your hub network.

**How to prove it:** capture a failed test connection from a serverless notebook, confirm the workspace's NCC has no gateway or rule for the SQL Server's name, and read the on-premises firewall drops.

**2. Production architectural fix**

1. **Pick the private path:**
   - **Private network gateway (recommended by Learn for on-premises; Public Preview, Premium; billing starts on or after 2026-12-01).**
     - Delegate a new `/28` subnet in a spoke peered to the hub to `Microsoft.Databricks/workspaces`, and create the gateway in the NCC.
     - Use `SPECIFIC_DESTINATIONS` mode with `sqlprod01.corp.example.com`. Traffic flows through your VNet, hub firewall and ExpressRoute, so the on-premises firewall allows one `/28` you own.
     - Limits: two gateways per NCC, 100 destinations and two DNS resolvers per gateway, and a subset of regions.
   - **Private Link service (the fallback if validation rules out a preview).**
     - Build a Standard Load Balancer with HAProxy VMs in its backend pool, which forward TCP 1433 on-premises, and front it with a Private Link service.
     - Add an NCC private endpoint rule with the service's resource ID and the domain name, then approve the connection.
     - You own the proxies' HA and patching. Private-use TLDs such as `.internal` aren't supported. The SQL Server sees the proxy IPs (see Q117).
2. **Lock egress down.**
   - Attach a network policy in **Restricted access** mode: only Unity Catalog external locations, listed FQDNs (up to 100) and storage destinations (up to 100).
   - Gateway destinations and Private Link service domains are allowed implicitly; first-party private endpoints without domain names, such as Azure SQL, need their FQDNs added.
   - Run in **dry-run** first, then enforce. Changes usually apply within an hour, but allow up to 24.
3. **Inspect at the hub.** Route the gateway subnet through Azure Firewall with an allow rule only for the SQL Server on 1433.
4. **Keep credentials out of code.** Store the SQL login in a Unity Catalog connection or secret, and grant `USE` to the job's service principal only (shape only: check the connector you use).
5. **Collect evidence for the auditors:**
   - NCC, gateway and policy as Terraform (`databricks_account_network_policy`), with change history.
   - `system.access.outbound_network`: `DROP` rows are denials, `DRY_RUN_DENIAL` rows dry-run hits.
   - Firewall logs showing a single source range, and a scheduled negative test that expects a denial.

```mermaid
flowchart LR
  subgraph dbx["Databricks serverless plane"]
    J["Serverless job"] --> P{"Network policy<br/>restricted"}
  end
  P -->|"listed destination"| G["Private network gateway<br/>delegated /28"]
  P -->|"anything else"| X["Denied, logged in<br/>outbound_network"]
  G --> FW["Azure Firewall"]
  FW --> ER["ExpressRoute"]
  ER --> SQL["On-premises SQL Server"]
```

**3. Key trade-offs**

| Option | Gains | Costs |
|---|---|---|
| Private network gateway | Owned source IPs, one setup for many hosts, managed | Preview status in a GxP estate; gateway charges |
| Private Link service | GA building blocks | You run proxies, an LB and HA; a rule per target |
| Allowlist published ranges | No build | Platform-wide, changing ranges; fails the audit |
| Classic VNet-injected compute for this job | Mature pattern | Loses serverless benefits for that workload |

Azure Databricks also charges networking costs when serverless connects to customer resources. Put that in the business case.

#### Follow-up question and quick answer

> **Follow-up:** Quality assurance won't accept a preview feature on a validated system. What now?
>
> **Quick answer:** Use the Private Link service pattern for the validated jobs, or keep those jobs on VNet-injected classic compute, and document the choice in the validation plan. Track the gateway's GA. The NCC and network policy stay the same, so switching later is a change of route, not a redesign.

> 🔗 **Go deeper:** [Q117. Recovering caller identity behind Private Link service](#sa-m03/h-q117-recovering-caller-identity-behind-private-link-service) · [Azure to on-premises: the outbound endpoint and rulesets](#az-private-endpoints-dns/h-azure-to-on-premises-the-outbound-endpoint-and-rulesets) · [Unity Catalog: one front desk for every table](#de-delta-streaming/h-unity-catalog-one-front-desk-for-every-table)

### Q834. Lakeflow pipelines versus jobs and dbt by layer

> **Scenario.** An insurer runs 80 Delta Live Tables pipelines, 300 notebook jobs and a dbt project, and wants one approach. Do you standardise on Lakeflow Spark Declarative Pipelines with AUTO CDC and expectations, keep jobs plus dbt, or split by layer, and what changes for portability now that the engine is part of open-source Spark?

#### Architectural answer

**1. Root cause / core challenge**

Three tools, each with a natural home:

- **Lakeflow pipelines**, formerly DLT, declare tables. The engine owns ordering, checkpoints, retries and state. `import dlt` still works, though `from pyspark import pipelines as dp` is recommended, and AUTO CDC replaces APPLY CHANGES with the same syntax.
- **Notebook jobs** are imperative: anything Python can do, with you owning idempotency.
- **dbt** is SQL-first modelling with tests, docs and lineage. On Databricks it can build `materialized_view` and `streaming_table` models, which run on the pipelines engine and need Unity Catalog and serverless SQL warehouses.

The portability premise needs care:

- **Spark Declarative Pipelines** arrived in Apache Spark 4.1 (SPARK-51727).
- **AUTO CDC is Databricks-only for planning.** Learn's AUTO CDC page says the AUTO CDC APIs are not supported by Apache Spark Declarative Pipelines.
- **Upstream is moving.** The Apache 4.3.0 release notes (2026-10-30) list Auto CDC with SCD Type 2 in open-source SDP, on catalogs such as Iceberg. Neither runtime here ships 4.3, and API equivalence isn't documented, so treat it as a possible future exit path.
- **Expectations are Databricks-only too.** So are AUTO CDC FROM SNAPSHOT, bitemporal history, serverless and the event log. The open-source guide doesn't document expectations.
- **The portable part is the dataset declarations.** These are streaming tables, materialized views and flows written with `dp`. Databricks Runtime 18 LTS and Fabric Runtime 2.0 both run Spark 4.1, which has those declarations but no Auto CDC.

**Editions matter.** On classic compute, CDC needs Pro and expectations need Advanced. Serverless pipelines require Advanced.

The real challenge is putting each layer where its failure mode is cheapest, and knowing which lines are Databricks-only.

**2. Production architectural fix**

1. **Split by layer:**
   - **Bronze and silver: Lakeflow pipelines.** Use Auto Loader, AUTO CDC for SCD Type 2 with narrow `track_history` columns, and expectations with a quarantine table. Hand-written MERGE for history is where Q831's failures come from.
   - **Gold marts: dbt** on a SQL warehouse. Actuaries and analysts own the models, with `unique` and relationship tests, contracts and docs.
   - **Notebook jobs: kept for what they're good at.** That means ML feature engineering, API calls and operational tasks.
   - **One orchestrator.** Lakeflow Jobs runs the pipeline task, then the dbt task, then notebooks, with one lineage and alerting story.
2. **Modernise the 80 pipelines in place.** Switch to `dp` decorators and AUTO CDC names, and move to serverless where it pays (see Q832).
3. **Migrate the 300 notebooks by pattern, not all at once.** CDC-merge notebooks become AUTO CDC flows. Plain SQL transforms become dbt models. The rest stay as jobs.
4. **Fence the portability boundary:**
   - Keep transformation logic in plain SQL or DataFrame code inside dataset functions.
   - Keep expectations and Databricks-only flow types in thin, separate files.
   - Keep tables readable by others through UniForm or Iceberg.
   - Write down the exit cost: "replace expectations with batch tests; replace AUTO CDC and AUTO CDC FROM SNAPSHOT with MERGE, unless upstream Auto CDC proves equivalent".
5. **Guardrail.** A repository lint rejects new hand-written SCD2 MERGE in silver, and new gold logic outside dbt, without an architecture exception.

```python
# shape only - silver policy history, Lakeflow pipelines
from pyspark import pipelines as dp
from pyspark.sql.functions import col, expr

@dp.temporary_view
@dp.expect_or_drop("has_policy_id", "policy_id IS NOT NULL")
def policy_changes():
    return spark.readStream.table("bronze.policy_cdc")

dp.create_streaming_table("silver_policy_history")
dp.create_auto_cdc_flow(
    target="silver_policy_history", source="policy_changes",
    keys=["policy_id"], sequence_by=col("source_lsn"),
    apply_as_deletes=expr("op = 'D'"),
    except_column_list=["op", "source_lsn"],
    stored_as_scd_type=2,
    track_history_column_list=["premium", "status", "cover_type"])
```

**3. Key trade-offs**

| Approach | Strength | Weakness |
|---|---|---|
| All Lakeflow pipelines | Managed CDC, state and quality metrics | Rewrites 300 notebooks; pipeline code can't do imperative writes; Advanced edition cost |
| Jobs plus dbt only | Flexible, familiar, portable SQL | You hand-build CDC, SCD2 and checkpoints |
| Split by layer | Each layer on its best tool | Two frameworks to teach, plus an orchestration contract between them |

Choose all-pipelines for a small team with mostly streaming CDC. Choose jobs plus dbt if an exit from Databricks within two years is a stated goal.

#### Follow-up question and quick answer

> **Follow-up:** dbt has tests too. Why not drop expectations and test everything in dbt?
>
> **Quick answer:** dbt tests run after the model is built, so bad rows have already landed and must be rolled back. Expectations act per row as data flows: they warn, drop or fail the update atomically, and they log metrics to the event log. Use expectations for row rules in silver, and dbt tests for set rules such as uniqueness and referential integrity in gold.

> 🔗 **Go deeper:** [Lakeflow Spark Declarative Pipelines: declare the tables, not the jobs](#de-delta-streaming/h-lakeflow-spark-declarative-pipelines-declare-the-tables-not-the-jobs) · [The same SCD2 declared in a Lakeflow pipeline](#de-elt-medallion/h-5-the-same-scd2-declared-in-a-lakeflow-pipeline-python-shape-only) · [Lakeflow pipeline row rules, quarantine and a batch gate](#de-quality-governance/h-3-lakeflow-pipeline-row-rules-quarantine-and-a-batch-gate)

### Q835. Spark 4 ANSI defaults across Fabric and Databricks

> **Scenario.** After moving 150 notebooks from Spark 3.5 to Fabric Runtime 2.0 and Databricks Runtime 18, a telecom's jobs fail with cast and overflow errors where they once produced nulls, and two jobs silently change totals. What changed in Spark 4's defaults, and how do you run the upgrade without surprises?

#### Architectural answer

**1. Root cause / core challenge**

**Versions.** Databricks Runtime 18 LTS runs Spark 4.1.0 (released 2026-06-10, supported to 2029-06-10). Fabric Runtime 2.0 is GA and the default, with Spark 4.1, Delta 4.2, Java 21 and Scala 2.13.

**ANSI mode.** Spark 4.0 made `spark.sql.ansi.enabled` true by default, and Databricks Runtime 17.0 and above follow it. Under ANSI:

- `CAST('a' AS INT)` raises `CAST_INVALID_INPUT` instead of returning null.
- Integer overflow raises `ARITHMETIC_OVERFLOW` instead of wrapping.
- Division by zero raises an error.

**The correction the scenario misses:** Fabric Runtime 2.0 deliberately keeps `spark.sql.ansi.enabled` **false**. The cast errors come from Databricks, or from Fabric sessions that turn ANSI on, and the same notebook now gives two "correct" totals on two platforms.

**Silent changes, which raise no error:**

- **Type coercion.** A `UNION` or `COALESCE` of a string and an integer now resolves to BIGINT, not STRING, so `'007'` and `7` become one value and distinct counts drop.
- **`size(NULL)`** returns NULL under ANSI instead of -1, so sums over it change.
- **SQL Server JDBC.** `DATETIMEOFFSET` now reads as a timestamp instead of a string. Call records then shift into the session time zone and cross midnight, and daily totals move. `TINYINT` now reads as `ShortType`.
- **Java 21.** Databricks Runtime 18 notes that `Double.toString()` can differ from JDK 17 in edge cases, so keys built from doubles cast to strings can regroup.

**How to prove it:** rerun each drifting job on frozen input under Spark 3.5 and 4.1, diff aggregates by day, then toggle one setting at a time (ANSI, the legacy JDBC mapping) until the difference disappears.

**2. Production architectural fix**

1. **Pin the dialect explicitly.**
   - Set `spark.sql.ansi.enabled` in the Fabric environment item and in the Databricks job or cluster policy, so neither platform's default decides.
   - Target ANSI on for both. It surfaces bad data instead of hiding it.
   - Serverless Databricks enables ANSI by default and limits opting out, so plan for it.
2. **Build a differential harness before you migrate more.**
   - Freeze inputs with Delta time travel or a shallow clone.
   - Run each notebook on the old runtime (Databricks Runtime 16.4 LTS, Fabric Runtime 1.3 while it remains) and on the new one.
   - Compare schemas, including precision and nullability, row counts, aggregates by key and day, and a row-level `EXCEPT ALL`.
3. **Fix the code, not the config.**
   - Use explicit casts. Use `try_cast`, `try_divide` and `try_add` only where a null is the decided answer, and route rejects to a quarantine table.
   - Remove implicit string-to-number comparisons. Set a JDBC `customSchema` or convert time zones explicitly.
   - Legacy flags such as `spark.sql.legacy.mssqlserver.datetimeoffsetMapping.enabled` are for isolating a failure only. Fabric's migration guide says not to keep them.
4. **Handle the rest of the stack.**
   - Rebuild Scala JARs for 2.13 and Java 21.
   - Replace the Event Hubs connector with the Kafka endpoint on Fabric.
   - Restart-test streaming checkpoints from copies.
   - Don't enable Delta 4.2 table features until every reader supports them.
5. **Roll out in waves.** Test on Fabric's early-access release channel, move item by item, and change the workspace default last. Keep the old environments as rollback.
6. **Guardrail.** Golden-output tests in CI for every notebook. Alert on row-count, null-rate and total drift per run.

```sql
-- shape only: same input, two runtimes, rows that differ
SELECT 'only_old' AS side, * FROM (
  SELECT * FROM qa.daily_usage_r35 EXCEPT ALL
  SELECT * FROM qa.daily_usage_r41)
UNION ALL
SELECT 'only_new', * FROM (
  SELECT * FROM qa.daily_usage_r41 EXCEPT ALL
  SELECT * FROM qa.daily_usage_r35);
```

**3. Key trade-offs**

| Choice | Upside | Downside |
|---|---|---|
| ANSI on everywhere | Bad data fails loudly; portable to warehouses | More fixes up front; serverless leaves little choice anyway |
| ANSI off everywhere | Fewer failures today | Hides overflow and casts; diverges from upstream and serverless |
| Platform defaults | No work | Same code, two answers |
| Legacy flags kept | Fast green runs | Debt the next runtime removes |

#### Follow-up question and quick answer

> **Follow-up:** Finance wants the old totals back by Friday. Can you just set ANSI off on Databricks?
>
> **Quick answer:** As a dated, logged exception on classic compute, yes. But ANSI off won't undo a `DATETIMEOFFSET` time-zone shift or a Java 21 string change, so it may not bring the old totals back. Show finance the row-level diff, agree which total is right, then fix the code and remove the flag.

> 🔗 **Go deeper:** [Q748. Synapse Spark to Fabric Runtime 2.0 order](#sa-m15/h-q748-synapse-spark-to-fabric-runtime-2-0-order) · [Spark 4.x: what changed that matters here](#de-spark-internals/h-spark-4-x-what-changed-that-matters-here) · [Quarantine: let good data flow, hold bad data for a human](#de-quality-governance/h-quarantine-let-good-data-flow-hold-bad-data-for-a-human)

### Q836. Fabric shortcuts to Unity Catalog managed tables

> **Scenario.** After a hotel group moves its Databricks tables to Unity Catalog managed tables, Fabric reports reading them through ADLS shortcuts to the storage paths fail or show stale data. Why does path-based access no longer work, and how do you share the tables instead: a mirrored catalog, OpenSharing or Iceberg REST?

#### Architectural answer

**1. Root cause / core challenge**

The shortcuts still point at the old external folders, and nothing writes there any more.

- **The conversion moved the table.** `ALTER TABLE ... SET MANAGED` copies the data files and the Delta log into managed storage, then switches the table to the new location. Managed storage sits under hashed folders such as `<storage-root>/__unitystorage/catalogs/<uuid>/...`.
- **The old folder freezes.** Its log stops at the conversion version, so Fabric shows stale data. Databricks keeps the old data for 14 days so you can roll back. After that, predictive optimization deletes the data files but keeps the old log. A reader that follows that log then hits missing files and fails.
- **Path-based redirect doesn't help Fabric.** It sends old-path reads to the new location, but only for Databricks Runtime 18.1 and above. Fabric's reader isn't Databricks Runtime.

Repointing the shortcut at the new GUID folder is not the fix either. Learn is explicit: path-based access to managed tables "isn't supported because it bypasses Unity Catalog access controls and prevents managed table features from working properly". Two features matter here:

- **Deletion vectors.** Turning them on upgrades the table protocol, and clients that don't support them can't read the table.
- **Catalog commits** (`catalogManaged`). These make Unity Catalog the commit coordinator. After Databricks Runtime 15.4 LTS reaches end of support on 2027-08-19, Databricks will upgrade every managed table to catalog commits.

**How to prove it:** `DESCRIBE DETAIL` shows a `__unitystorage` location and the `tableFeatures` a reader must support. `DESCRIBE HISTORY` shows the conversion version, and the same command on the shortcut in Fabric Spark stops at that version.

**2. Production architectural fix**

1. **Stopgap for one urgent report: Compatibility Mode.** It writes a read-only copy to an external location that any Delta or Iceberg reader can open by path. It refreshes hourly by default, or after every commit with `0 MINUTES`. It refuses tables with row filters or column masks, and the copy has no time travel. Treat it as temporary.
2. **Durable path into Fabric: a Mirrored Azure Databricks catalog.**
   - Fabric mirrors only the catalog structure and reads data through shortcuts it manages, with a SQL analytics endpoint and Direct Lake. Nothing is copied.
   - **Prerequisites:** turn on external data access on the metastore, and grant `EXTERNAL USE SCHEMA` and `SELECT` to the connection's identity.
   - **Behind a storage firewall:** Fabric crosses it with the workspace identity, so allow that identity through trusted workspace access.
   - **Limits:** views, tables with row or column policies, and Delta Sharing tables aren't mirrored. Changes take seconds to minutes to appear.
   - **Security:** recreate access with OneLake security roles mapped to the same Entra groups that Unity Catalog uses.
3. **Partners outside the tenant: OpenSharing (formerly Delta Sharing).** The title's name is right: the Azure Databricks docs now use it. Databricks-to-Open recipients read with Power BI, pandas or Spark. Tables with row filters or column masks can't be shared, so share a dynamic view.
4. **Other engines, such as Snowflake or Trino: the Iceberg REST catalog.** It vends short-lived credentials that carry the caller's Unity Catalog privileges. Delta tables are read-only through it, and need Iceberg reads turned on.
5. **Guardrail.** Delete the path shortcuts, remove data-plane roles on managed storage from people and ad hoc identities, and scope the mirrored item's storage connection to the catalog folder.

```sql
-- shape only - check the current docs
DESCRIBE DETAIL hotels.gold.bookings;    -- location, tableFeatures
DESCRIBE HISTORY hotels.gold.bookings;   -- find the SET MANAGED version
GRANT USE CATALOG ON CATALOG hotels TO `fabric-mirror-sp`;
GRANT USE SCHEMA, EXTERNAL USE SCHEMA, SELECT
  ON SCHEMA hotels.gold TO `fabric-mirror-sp`;
```

```mermaid
flowchart LR
  OLD["Old external folder<br/>log frozen at conversion"]
  SC["Fabric ADLS shortcut"] -->|"stale, then missing files"| OLD
  UC["Unity Catalog<br/>managed tables"] --> MS["Managed storage<br/>GUID folders"]
  MIR["Mirrored Azure Databricks catalog"] -->|"metadata sync"| UC
  MIR -->|"governed shortcuts"| MS
  OS["OpenSharing recipient"] -->|"share grant"| UC
  IRC["Iceberg REST client"] -->|"vended credentials"| UC
```

**3. Key trade-offs**

| Option | Copy? | Governance | Best for |
|---|---|---|---|
| Mirrored catalog | No | Unity Catalog grants, plus OneLake roles to maintain | Fabric reports and Direct Lake |
| Compatibility Mode | Yes, read-only | None at the path | A legacy reader you can't change yet |
| OpenSharing | No | Shares and recipients, revocable | External partners |
| Iceberg REST | No | Credential vending | Snowflake, Trino, Spark |

The mirrored catalog means two permission models to keep in step. If row filters drive the reports, serve those tables from a Databricks SQL warehouse instead.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the 20 tables Fabric reads as external tables and leave the shortcuts alone?
>
> **Quick answer:** You can, but then you give up predictive optimization, catalog commits and multi-table transactions on exactly the tables you share most. Every path reader also bypasses Unity Catalog grants. Mirror external tables too, so that one governed route exists.

> 🔗 **Go deeper:** [Unity Catalog: one front desk for every table](#de-delta-streaming/h-unity-catalog-one-front-desk-for-every-table) · [OpenSharing: share the table, not a copy](#de-delta-streaming/h-opensharing-share-the-table-not-a-copy) · [Running platforms together: Iceberg, UniForm and catalogs](#de-warehouse-showdown/h-running-platforms-together-iceberg-uniform-and-catalogs)

## CDC, Debezium and streaming (Q837–Q844)

### Q837. Debezium offset purged by CDC cleanup

> **Scenario.** An electronics retailer stops its Debezium SQL Server connector over a bank-holiday weekend. On restart it reports its stored offset invalid; an engineer resets it to the latest position, and finance later finds three days of orders missing. What expired on the SQL Server side, and how do you monitor for it?

#### Architectural answer

**1. Root cause / core challenge**

Debezium doesn't read the SQL Server transaction log. It queries the CDC **change tables**, which SQL Server Agent's capture job fills from the log. Another Agent job, the **cleanup job**, prunes them.

- **The defaults.** The cleanup job runs daily at 02:00 and keeps **4,320 minutes (3 days)**.
- **How it picks what to delete.** It subtracts the retention from the commit time of the newest captured transaction, and deletes everything older.
- **It knows nothing about consumers.** One job applies one retention to every capture instance in the database. Unlike a PostgreSQL replication slot, nothing holds data back for a stopped reader.

The timeline (illustrative): the connector stopped at 18:00 on Friday and restarted at 08:00 on Tuesday, 86 hours later. Capture kept running all weekend. Tuesday's 02:00 cleanup deleted everything older than about 02:00 on Saturday, so the stored LSN was now below the instance's minimum. That is what "offset invalid" meant: Debezium's `when_needed` mode describes this same case as a recorded position "not available on the server".

Then the reset made it worse. "Latest" skipped all 86 hours, including the roughly 78 hours that were still sitting in the change tables.

**How to prove it:**

- Compare the connector's last committed `commit_lsn`, from the Connect offsets topic, with `sys.fn_cdc_get_min_lsn('dbo_Orders')`.
- Read the cleanup job's retention in `msdb.dbo.cdc_jobs`.
- Check the Agent job history for the 02:00 run on Tuesday.

**2. Production architectural fix**

1. **Recover the gap.**
   - Send an `execute-snapshot` signal through the signalling table (`signal.data.collection`) to start an **incremental snapshot** of `dbo.Orders`.
   - Add `additional-conditions` with a filter such as `OrderDate >= '<Friday>'`, so it reads only the outage window.
   - The snapshot runs in chunks alongside streaming, and watermarks de-duplicate it against live events.
2. **Close what a snapshot can't.** A snapshot re-emits the *current* row state.
   - Intermediate updates during the gap are gone for good, so mark the affected SCD Type 2 history as reconstructed.
   - Rows deleted during the gap never appear. Anti-join the source keys for the window against silver to find them.
   - Finance signs off on reconciled counts and totals per day.
3. **Raise retention** to cover the longest plausible outage plus a margin. For example, 10 days is 14,400 minutes. The maximum is 52,494,800 minutes.
   - The change applies only after the job is stopped and restarted.
   - Change tables grow in proportion to the retention, so give them their own filegroup.
4. **Monitor headroom, not just lag.**
   - Headroom = the commit time of the connector's LSN minus the commit time of `fn_cdc_get_min_lsn`. Alert at 50% of retention.
   - A stopped connector emits no metrics, so run the probe from the SQL side, and also alert on the task state from the Kafka Connect REST status endpoint.
   - While it runs, track `MilliSecondsBehindSource`.
5. **Write the policy down.**
   - **Planned stops:** raise retention first, and drain the connector before stopping it.
   - **Recovery options:** "reset to latest" needs the data owner's sign-off. Choose deliberately between failing loudly (`initial`) and an automatic re-snapshot (`when_needed`). Set `heartbeat.interval.ms` so that quiet tables keep their offsets fresh.

```sql
DECLARE @ci sysname = N'dbo_Orders';
SELECT sys.fn_cdc_map_lsn_to_time(sys.fn_cdc_get_min_lsn(@ci)) AS oldest_kept,
       sys.fn_cdc_map_lsn_to_time(sys.fn_cdc_get_max_lsn())    AS newest_captured;
SELECT retention FROM msdb.dbo.cdc_jobs            -- minutes
WHERE database_id = DB_ID() AND job_type = N'cleanup';
EXEC sys.sp_cdc_change_job @job_type = N'cleanup', @retention = 14400;
EXEC sys.sp_cdc_stop_job  @job_type = N'cleanup';
EXEC sys.sp_cdc_start_job @job_type = N'cleanup';
```

**3. Key trade-offs**

- **Longer retention** costs disk and cleanup work in the OLTP database, but each extra day buys a day of outage tolerance. It is the cheapest insurance you can buy.
- **`when_needed`** recovers without anyone acting, but it can re-snapshot a large table at the worst moment, as in [Q291](#sa-m06/h-q291-debezium-re-snapshot-after-uncompacted-connect-topics). Failing loudly with a runbook is safer for financial tables.
- **Incremental snapshots** need a signalling table in the source database and write access to it.
- **Choose differently** when the source can't afford longer retention. Then make the connector highly available, so outages stay short.

#### Follow-up question and quick answer

> **Follow-up:** The DBA refuses 10 days because change tables already hold 400 GB. Now what?
>
> **Quick answer:** Size it: daily change volume times days, on a separate filegroup. Cut the volume with `@captured_column_list` in a new capture instance. If that still isn't enough, keep retention shorter and make the guardrail operational instead: a paging alert at 50% headroom, and a rule that no connector may stay down past it.

> 🔗 **Go deeper:** [SQL Server CDC: reading the transaction log](#de-oltp-ingestion/h-sql-server-cdc-reading-the-transaction-log) · [Retention, log growth and the cost to OLTP](#de-oltp-ingestion/h-retention-log-growth-and-the-cost-to-oltp) · [4. T-SQL: watch CDC and Change Tracking health](#de-oltp-ingestion/h-4-t-sql-watch-cdc-and-change-tracking-health)

### Q838. New column missing from SQL Server CDC

> **Scenario.** A housing association adds a nullable column to a tenancy table captured by Debezium from SQL Server CDC. The application fills it, but it never appears in change events or the lakehouse, and nothing errors. What does SQL Server CDC need when the schema changes, and how do you roll such changes through the pipeline safely?

#### Architectural answer

**1. Root cause / core challenge**

SQL Server CDC fixes a change table's columns when the capture instance is created. Learn says the capture process handles this by "ignoring any new columns not identified for capture when the source table was enabled". Other schema changes behave differently:

- A **dropped** column gets NULLs in later change rows.
- A **changed data type** is propagated to the change table.
- An **added** column is silently left out.

Debezium reads the change table, so it never sees the column. Its docs add that "you cannot use Debezium to update capture tables": a SQL Server operator with `db_owner` must do it.

Nothing errors because nothing failed. CDC did log the `ALTER` in `cdc.ddl_history`, but nobody reads it.

There is a second-order effect. Every tenancy row changed since the `ALTER` already holds the new value in the source, while the lakehouse doesn't have it. Fixing capture alone won't backfill those rows.

**How to prove it:** `sys.sp_cdc_get_ddl_history` shows the `ALTER TABLE ... ADD`, `cdc.captured_columns` for `dbo_Tenancy` lacks the column, and the `after` block of recent events has no field for it.

**2. Production architectural fix**

1. **Create a second capture instance.**
   - A table can have at most **two** capture instances, and the name must be unique.
   - Use Debezium's **online** procedure: with the source already altered, enable `dbo_Tenancy_v2`. Debezium sees both instances and logs that it is migrating to the new change table.
   - After it emits the notification that it has finished reading the old instance, disable `dbo_Tenancy`.
   - Events in the gap between the `ALTER` and the new instance still lack the field.
2. **Backfill the gap.** Send an incremental snapshot signal for `dbo.Tenancy`, filtered on a modified-date column from the `ALTER` time if one exists. It re-emits current rows with the new column.
3. **Evolve downstream deliberately.**
   - Add the column to silver with `ALTER TABLE ... ADD COLUMNS`, or use `MERGE WITH SCHEMA EVOLUTION` (Databricks Runtime 15.4 LTS and above).
   - Avoid the session-wide auto-merge setting: Databricks calls it legacy.
   - A schema update terminates streams that read the table, so restart them on purpose.
   - If you use a schema registry, add the field as optional with a default, so that compatibility checks pass.
4. **Make it a release step, not tribal knowledge.**
   - Any migration that touches a CDC-enabled table triggers a checklist: new capture instance, data contract update, silver DDL, backfill, then verification.
   - Use the **offline** procedure when consumers can't tolerate the gap: pause writers, let Debezium drain, stop it, alter the table, create the new instance, then restart.
   - Renames and nullability changes need the same treatment.
5. **Guardrail.** Run a nightly drift check that compares `sys.columns` with the captured columns of each instance, and page on any difference.

```sql
-- shape only - check the current docs
SELECT c.name AS not_captured
FROM sys.columns AS c
WHERE c.object_id = OBJECT_ID(N'dbo.Tenancy')
  AND c.name NOT IN (SELECT cc.column_name
      FROM cdc.captured_columns AS cc
      JOIN cdc.change_tables AS ct ON ct.object_id = cc.object_id
      WHERE ct.capture_instance = N'dbo_Tenancy');

EXEC sys.sp_cdc_enable_table @source_schema = N'dbo',
     @source_name = N'Tenancy', @capture_instance = N'dbo_Tenancy_v2',
     @role_name = N'cdc_reader';
-- after Debezium reports it has finished the old instance:
EXEC sys.sp_cdc_disable_table @source_schema = N'dbo',
     @source_name = N'Tenancy', @capture_instance = N'dbo_Tenancy';
```

```mermaid
sequenceDiagram
  participant DBA as SQL Server operator
  participant SRC as Tenancy table
  participant V1 as Capture dbo_Tenancy
  participant V2 as Capture dbo_Tenancy_v2
  participant DBZ as Debezium
  DBA->>SRC: ALTER TABLE add column
  SRC->>V1: changes, new column ignored
  DBA->>V2: sp_cdc_enable_table with new name
  SRC->>V2: changes with new column
  DBZ->>V1: finish reading old instance
  DBZ->>V2: switch and stream
  DBZ-->>DBA: notification, old instance done
  DBA->>V1: sp_cdc_disable_table
```

**3. Key trade-offs**

- **Online versus offline.** Online means no downtime, but a gap of events without the field that you must backfill. Offline means no gap, but writers pause.
- **Two instances** double change-table writes for that table while both exist. Keep the overlap short.
- **Schema evolution in MERGE** is convenient, but it lets any upstream column through. For governed silver, prefer explicit DDL.
- **Choose differently** if schema changes are frequent. Then Fabric mirroring or a managed connector that handles DDL may cost less to run. Check its own schema-change limits first.

#### Follow-up question and quick answer

> **Follow-up:** A second change arrives while two capture instances already exist. What happens?
>
> **Quick answer:** `sp_cdc_enable_table` fails, because the limit is two. Finish the first transition and drop the old instance before you start the next one. Batch related DDL into one release so that each table needs one transition.

> 🔗 **Go deeper:** [SQL Server CDC: reading the transaction log](#de-oltp-ingestion/h-sql-server-cdc-reading-the-transaction-log) · [Debezium into Event Hubs over the Kafka protocol](#de-oltp-ingestion/h-debezium-into-event-hubs-over-the-kafka-protocol) · [Schema enforcement vs schema evolution](#de-delta-streaming/h-schema-enforcement-vs-schema-evolution)

### Q839. Ordering Debezium changes before MERGE

> **Scenario.** A ticketing marketplace lands Debezium change events as files and MERGEs them into silver every five minutes. A few seat records end up with stale prices, always when several updates to one row arrive close together. Why does the MERGE apply them in the wrong order, and which ordering key and pattern fix it?

#### Architectural answer

**1. Root cause / core challenge**

A Delta `MERGE` lets only one source row update a given target row. So the job reduces each batch to one row per seat, and the bug lives in how it picks that row.

**Time is the wrong ordering key.**

- `source.ts_ms` is the commit time. Every change in one transaction shares it, and separate commits in the same millisecond tie.
- The envelope `ts_ms` is when the connector processed the event.
- The file name or Event Hubs enqueue time reflects arrival, not commit.

With ties, `row_number()` or `dropDuplicates` keeps an arbitrary row. That is why only bursts of updates go wrong.

**Arrival order isn't commit order.**

- Retries, rebalances and file listing order can put an older event in a *later* batch.
- An unconditional `WHEN MATCHED THEN UPDATE` then overwrites the newer price with the older one.
- A late update after a delete brings the row back to life.

**The right key comes from the log.** Debezium orders SQL Server changes by `commit_lsn`, then `change_lsn`. `event_serial_no` separates events that share a position, and an update carries 2. So order by (`commit_lsn`, `change_lsn`, `event_serial_no`). This is the same order the database committed in.

**How to prove it:** for the stale seats, list that key's events in bronze, ordered by that key. You'll find either the winning row is not the highest LSN in its batch, or a higher-LSN row arrived one batch earlier.

**2. Production architectural fix**

1. **Keep the ordering fields in bronze.** Store `commit_lsn`, `change_lsn`, `event_serial_no` and `op` as columns. Never flatten them away.
   - Debezium renders LSNs as colon-separated hex. Confirm on a sample that they are fixed-width before you compare them as strings; otherwise convert them to binary.
2. **De-duplicate within the batch** to the highest key per seat.
3. **Guard the MERGE across batches.**
   - Store the key as `seq` in silver.
   - Update or delete only `WHEN MATCHED AND s.seq > t.seq`. Databricks Runtime 16.0 and above also evaluates `WHEN MATCHED` conditions when it detects duplicate matches.
   - Write deletes as soft tombstones (`is_deleted`, `seq`), so that a late, older event can't resurrect the seat. Purge tombstones after a horizon longer than any plausible delay.
4. **Or let the engine do it.** Lakeflow `AUTO CDC ... SEQUENCE BY STRUCT(commit_lsn, change_lsn, event_serial_no)` orders by the first field, then the next, and drops late, older updates. Note that `AUTO CDC` is a Databricks API, not part of Apache Spark Declarative Pipelines.
5. **Protect order upstream.**
   - Keep the Debezium message key as the primary key, so each seat stays in one partition.
   - On Debezium Server's Event Hubs sink, prove that routing is by key. Its docs say it sends events round-robin when no partition ID or key is set, and that dynamic routing uses the record key, so test which one you get.
   - Use idempotent producers, as in [Q295](#sa-m06/h-q295-retries-and-in-flight-requests-reorder-price-updates).
6. **Guardrail.**
   - Count "stale rejects" (rows where `s.seq <= t.seq`) in every batch.
   - Each night, compare a sample of seats with the source.

```sql
-- shape only - check LSN format on your Debezium version
CREATE OR REPLACE TEMP VIEW seat_latest AS
SELECT * EXCEPT (rn) FROM (
  SELECT seat_id, price, op,
         named_struct('c', commit_lsn, 'l', change_lsn,
                      'n', event_serial_no) AS seq,
         row_number() OVER (PARTITION BY seat_id ORDER BY
           commit_lsn DESC, change_lsn DESC, event_serial_no DESC) AS rn
  FROM bronze_seat_batch) WHERE rn = 1;

MERGE INTO silver.seats t USING seat_latest s ON t.seat_id = s.seat_id
WHEN MATCHED AND s.seq > t.seq AND s.op = 'd'
  THEN UPDATE SET is_deleted = true, seq = s.seq
WHEN MATCHED AND s.seq > t.seq
  THEN UPDATE SET price = s.price, is_deleted = false, seq = s.seq
WHEN NOT MATCHED
  THEN INSERT (seat_id, price, is_deleted, seq)
       VALUES (s.seat_id, s.price, s.op = 'd', s.seq);
```

**3. Key trade-offs**

- **The guard column** adds a little storage per row and a comparison per match. That is negligible next to wrong prices.
- **Tombstones** keep deleted keys in silver. Gold views must filter `is_deleted`, and a purge job must run.
- **`AUTO CDC`** removes hand-written ordering logic, but ties you to Lakeflow on Databricks.
- **Choose differently** if the source can't supply LSNs, for example a polling extract. Then use a monotonic row version such as `rowversion`, never wall-clock time.

#### Follow-up question and quick answer

> **Follow-up:** Can you just order by `ts_ms` and break ties with the Kafka offset?
>
> **Quick answer:** The offset orders events only within one partition and one topic lifetime. Recreating a topic, re-partitioning or a re-snapshot breaks it. The LSN is the database's own commit order and survives all of those, so use it.

> 🔗 **Go deeper:** [9. PySpark: apply the changes to silver, ordered by LSN, deletes included](#de-oltp-ingestion/h-9-pyspark-apply-the-changes-to-silver-ordered-by-lsn-deletes-included) · [3. The returns job as a safe, idempotent MERGE](#de-delta-streaming/h-3-the-returns-job-as-a-safe-idempotent-merge) · [Q285. Capture hour folders mistaken for de-duplicated truth](#sa-m06/h-q285-capture-hour-folders-mistaken-for-de-duplicated-truth)

### Q840. Purging national insurance numbers from CDC

> **Scenario.** A consumer lender streams its customer table through Debezium into Event Hubs and a bronze lakehouse. A privacy review finds national insurance numbers and full addresses in every change event, retained in topics, bronze files and stream checkpoints. Where do you mask or drop sensitive columns, and how do you purge what has already landed?

#### Architectural answer

**1. Root cause / core challenge**

Nothing was misconfigured in the narrow sense. Defaults capture everything:

- `sp_cdc_enable_table` with a NULL `@captured_column_list` puts every column in the change table.
- Debezium emits every captured column, in both the `before` and `after` images.

So the data now sits at every hop, each with its own retention clock:

- **SQL Server change tables**, for 3 days by default.
- **Event Hubs**, for up to 7 days on Standard or 90 days on Premium. Events "can't be explicitly deleted".
- **Capture Avro files and the bronze Delta files**, plus every older version kept for time travel.
- **The Delta transaction log.** Its per-file statistics hold the minimum and maximum values of the first 32 columns, and log files live 30 days by default whatever `VACUUM` does.
- **Checkpoints.** Kafka source offsets hold no payload, but **state stores** do if a stateful operator (de-duplication, aggregation) carries these columns.

Kafka Connect's offsets topic and SQL Server schema history hold positions and DDL, not rows.

**How to prove it:** sample events from each hub, check bronze's stats settings with `DESCRIBE DETAIL`, list the `state/` folders under each checkpoint, and grep error logs and dead-letter topics.

**2. Production architectural fix**

1. **Agree the target with the data protection officer first.** For each column, decide whether it is dropped, pseudonymised or kept on a restricted path. Agree the evidence you will produce.
   - A salted hash of a national insurance number is still personal data: it is pseudonymised, not anonymised.
2. **Cut it at the source.**
   - Create a new capture instance whose `@captured_column_list` excludes the address lines and the raw number, following the Q838 procedure.
   - In Debezium, set `column.exclude.list` for columns nobody needs. Set `column.mask.hash.<algorithm>.with.salt.<salt>` where analysts need a join key, and `column.mask.with.<n>.chars` where a field must exist but stay blank.
   - The salt sits in the property name, so keep the connector config in Key Vault.
   - Primary-key columns always stay in the message key even when excluded from the value, so never key on the number.
   - If fraud checks need the raw value, send it on a separate hub with tight RBAC and short retention.
3. **Purge downstream, in order: source, then Event Hubs, then lake, then checkpoints.**
   - **Event Hubs:** once consumers are past the last dirty event, lower retention. The change applies to existing events. Or delete and recreate the hub. Delete the Capture blobs, including any soft-deleted copies and versions.
   - **Bronze:** rebuild it rather than patch it. Run a CTAS from the old table without the columns, swap names, then drop the old table. That removes the old files *and* the old log. Set the schema's dropped-table recovery period (`RETAIN DROPPED`), which is in Public Preview, so that the files are purged promptly.
   - **Patching instead:** null the columns, run `REORG TABLE ... APPLY (PURGE)`, then `VACUUM` after retention. Log statistics persist until log cleanup.
   - **Clones:** drop shallow clones of bronze first. In Unity Catalog, `VACUUM` keeps source files that any shallow clone still references.
   - **Checkpoints:** start new checkpoints from an explicit offset after the last dirty event, then delete the old folders. Restarting from the earliest offset would re-ingest dirty events still held in the hub.
4. **Guardrails.** Tag sensitive columns in the data contract, and have CI reject connector configs that don't mask them. Exclude them from `delta.dataSkippingStatsColumns`. Scan bronze on a schedule for values shaped like national insurance numbers, and record every purge step with timestamps for the DPO.

```json
{
  "connector.class": "io.debezium.connector.sqlserver.SqlServerConnector",
  "table.include.list": "dbo.Customer",
  "column.exclude.list": "dbo.Customer.AddressLine1,dbo.Customer.AddressLine2",
  "column.mask.hash.SHA-256.with.salt.REPLACE_FROM_KEY_VAULT": "dbo.Customer.NiNumber",
  "column.mask.with.8.chars": "dbo.Customer.MobileNumber"
}
```

*Shape only: check the column-name format for your connector version.*

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Exclude at the capture instance | Never leaves SQL Server | Needs a capture-instance switch |
| Debezium masking | One config change | Values still sit in change tables for the retention period |
| Rebuild bronze | Removes files and log together | Downtime for readers; streams restart |
| REORG plus VACUUM | In place | Log stats linger, and there is a retention wait |
| Recreate the hub | Immediate purge | Consumers must reset offsets |

Choose differently if analysts truly need raw values. Then use a restricted silver table with Unity Catalog column masks, and keep everything upstream free of raw values.

#### Follow-up question and quick answer

> **Follow-up:** An erasure request arrives for one customer next month. Does this design cope?
>
> **Quick answer:** Upstream now holds no raw identifiers. Hub retention expires the events, and the restricted table needs a `DELETE` plus `REORG` and `VACUUM` within the agreed window. If the hashed key must also go, rotate the salt or use per-person keys, and log each step as evidence.

> 🔗 **Go deeper:** [Q647. National insurance numbers in a 30-day CDC stream](#sa-m13/h-q647-national-insurance-numbers-in-a-30-day-cdc-stream) · [GDPR in an append-only world](#messaging-kafka/h-gdpr-in-an-append-only-world) · [7. Audit snapshots, history and erasure](#de-delta-streaming/h-7-audit-snapshots-history-and-erasure)

### Q841. Choosing a SQL Server CDC path into Fabric

> **Scenario.** A distributor needs 70 on-premises SQL Server tables in a Fabric lakehouse within 15 minutes, with SCD Type 2 history on 12 of them. Options: Fabric mirroring, a Copy job in CDC mode, Debezium Server writing to Event Hubs, or Eventstream with DeltaFlow, still in preview. Which do you choose, weighing operations, history, ordering and gateway needs?

#### Architectural answer

**1. Root cause / core challenge**

Freshness for 70 tables is a replication problem; history for 12 is a modelling problem. No single tool is strongest at both.

- **Mirroring** is GA for SQL Server. It uses CDC on 2016–2022 and the Fabric change feed (with Azure Arc) on 2025, through an on-premises or virtual network data gateway. Changes can be published as often as every 15 seconds. The result is a **current-state copy only**: updates overwrite and deletes remove. Delta change data feed on mirrored tables is a paid "extended capability" that is still in preview.
- **Copy job CDC** lists on-premises SQL Server as a CDC source and supports SCD Type 2 as a write method. Learn marks that write method **preview**. It captures **net changes only**, so history is per run, not per change. It supports the default capture instance only, and SCD2 doesn't work if you pre-create the destination schema.
- **Eventstream with DeltaFlow** is preview. Its SQL Server CDC source lists SQL Server on Azure VMs, Amazon RDS and Cloud SQL, reached publicly or through connector virtual network injection. On-premises SQL Server isn't listed, the connector supports only Basic authentication, and DeltaFlow's metadata carries a timestamp, not an LSN.
- **Debezium Server** gives one event per change, ordered by commit LSN then change LSN, but you run it all.

**How to prove it.** Count updates per key per run interval on the 12 tables. If auditors need every intermediate version, per-run grain fails.

**2. Production architectural fix**

| | Mirroring | Copy job CDC | Debezium Server | Eventstream DeltaFlow |
|---|---|---|---|---|
| Status | GA | CDC listed; SCD2 preview | Open source, you run it | Preview |
| Gateway | Yes | Yes | No; outbound to Event Hubs | On-premises source not listed |
| History | Current state | SCD2 per run | Every change | Every change, in an Eventhouse |
| Ordering | Managed | Managed | Yours: key routing and LSN | Timestamp only |
| Operations | Lowest | Low | Highest | Low, but preview |

1. **Build a gateway cluster** of at least two hosts near the source. Watch the source's log: open transactions hold truncation.
2. **Mirror the 58 current-state tables.** No schedule, and replication compute doesn't consume capacity units. A paused capacity stops replication.
3. **Copy job CDC for the 12 SCD2 tables**, in its own job, because SCD2 applies to every table in a job. Schedule it every 5 minutes (illustrative) and let it create the destination tables. Keep the two table sets disjoint, so each table has exactly one capture owner.
4. **Escape hatch.** If audit needs every version, or the preview status is unacceptable, move only those 12 tables to Debezium:
   - Use the `eventhubs` sink with key-based partition routing. Debezium Server's docs describe both round-robin sends and key-based dynamic routing as the default, so test which you get: round-robin breaks per-key order.
   - Put offsets in a durable store; the default is a local file.
   - Move schema history off Kafka, which is its default.
   - Append to bronze, then MERGE into SCD2 ordered by `commit_lsn, change_lsn`.
5. **Guardrails:**
   - A freshness SLI per table (now minus the last commit time), alerting at 10 minutes.
   - An alert on the CDC cleanup job and on gateway health.
   - A daily row-count reconciliation against the source.

```mermaid
flowchart LR
  SRC["SQL Server, 70 tables"] --> GW["Gateway cluster, 2 nodes"]
  GW --> MIR["Mirrored database, 58 tables"]
  GW --> CJ["Copy job CDC, SCD2, 12 tables"]
  MIR --> SC["Lakehouse shortcuts"]
  CJ --> LH["Lakehouse SCD2 tables"]
  SC --> PBI["Direct Lake reports"]
  LH --> PBI
```

**3. Key trade-offs**

- **Two tools** means two monitoring surfaces, but each table has one owner and the bulk sits on the GA path.
- **Copy job SCD2 is preview and per-run.** If you shorten the interval for finer history, you pay more runs and more gateway load.
- **Debezium** gives the truest history and no gateway, at the price of a JVM service, offset stores, key routing and MERGE code that you own.
- **DeltaFlow** fails today on network reach, authentication and ordering; revisit at GA.

#### Follow-up question and quick answer

> **Follow-up:** Why not mirror all 70 tables, turn on change data feed and build SCD2 in Spark?
>
> **Quick answer:** It works, but the CDF capability is preview and paid, and it records mirror commits, which may already merge several source changes. It is a reasonable second choice if the business accepts history at the grain of a mirror batch.

> 🔗 **Go deeper:** [Fabric mirroring: zero-ETL replication](#de-oltp-ingestion/h-fabric-mirroring-zero-etl-replication) · [Debezium into Event Hubs over the Kafka protocol](#de-oltp-ingestion/h-debezium-into-event-hubs-over-the-kafka-protocol) · [Q742. Paused capacity leaves Monday mirror stale](#sa-m15/h-q742-paused-capacity-leaves-monday-mirror-stale)

### Q842. New checkpoint silently skips idempotent Delta writes

> **Scenario.** A fraud team redeploys a Structured Streaming job with a new checkpoint location to fix a bug, keeping its idempotent foreachBatch Delta writes unchanged. The job runs green, but no new rows reach the Delta table for six hours. Why did Delta silently skip the writes, and what is the safe procedure when a checkpoint must change?

#### Architectural answer

**1. Root cause / core challenge**

Idempotent writes in `foreachBatch` pass two options:

- `txnAppId`, a fixed string;
- `txnVersion`, usually the `batch_id`.

Delta records the pair in the transaction log as a transaction identifier, and it ignores any write whose pair it has already seen. That is what makes a retried batch harmless.

A new checkpoint **restarts batch IDs at 0**. The code kept the same `txnAppId`, and the log remembers that app ID at, say, version 2,160. So every batch from 0 to 2,160 looks like a duplicate and is dropped without error. Databricks warns about exactly this: with a new checkpoint you must supply a different `txnAppId`.

With a 10-second trigger, 2,160 batches take about 6 hours (illustrative), and then writes "start working" again. That timing explains the six-hour gap.

The rows are not delayed; they are **lost from the stream's point of view**. The new checkpoint committed those source offsets as processed.

There is a second gap. A fresh Kafka-protocol query (Event Hubs included) starts at `startingOffsets`, whose default for streaming is `latest`. Events that arrived between the old job stopping and the new one starting were never read.

**How to prove it:**

- Query progress shows `numInputRows > 0` and a climbing `batchId`.
- `DESCRIBE HISTORY` shows no new versions.
- The last `txn` entry for the app ID in `_delta_log` has a version above the current `batchId`.

```mermaid
sequenceDiagram
  participant Q as New query
  participant D as Delta log
  Q->>D: write appId fraud, version 0
  D-->>Q: seen before, skipped
  Q->>D: write appId fraud, version 2161
  D-->>Q: committed
```

**2. Production architectural fix**

1. **Stop and size the loss.**
   - From the old checkpoint's last `offsets` and `commits` files, read the last committed offset of each partition.
   - From the new checkpoint, find the offsets of the first batch that committed.
   - Confirm that both ends are still inside the source's retention.
2. **Backfill the gap** with a bounded batch read between those offsets, using `startingOffsets` and `endingOffsets` as JSON per partition. Write it with a new, one-off `txnAppId`, or with an insert-only MERGE on `transaction_id` so any overlap is harmless.
3. **Tie the app ID to the checkpoint**, so a new checkpoint can never reuse an old ID:

```python
# shape only - check the current docs
import hashlib
CKPT = "/Volumes/fraud/stream/ckpt/scores-v3"
APP_ID = "fraud-scores-" + hashlib.sha1(CKPT.encode()).hexdigest()[:12]

def write_batch(df, batch_id):
    (df.write.format("delta")
       .option("txnAppId", APP_ID)
       .option("txnVersion", batch_id)
       .mode("append").saveAsTable("fraud.silver.scores"))
```

   The alternative is to keep the app ID and add an offset to `txnVersion` (last recorded version + 1 + `batch_id`). That works, but it is easier to get wrong.
4. **Write a checkpoint-change runbook:**
   - First check whether the change really needs a new checkpoint. Filters, rate limits and trigger changes usually don't. Changes to sources, stateful operators and sink types do.
   - If it does: stop the old query and record its offsets. Start the new query with explicit `startingOffsets` and a new app ID. Verify the first Delta commit before you walk away. Keep the old checkpoint read-only for a week.
5. **Guardrails:**
   - **Freshness alert:** rows read but no table commit for 15 minutes.
   - **Start-up assertion:** on batch 0, read the latest `txn` version for `APP_ID` and fail loudly if it already exists.

**3. Key trade-offs**

- **An app ID derived from the checkpoint** is automatic, but renaming the checkpoint path now changes the identity on purpose. Document that.
- **A version offset** keeps one app ID for lineage, but a wrong offset reproduces the bug in reverse.
- **MERGE-based idempotency** survives any checkpoint mistake, but costs a join per batch. Use it for money-moving tables.
- **Backfill** depends on source retention. Event Hubs or Kafka retention shorter than your detection time turns this incident into permanent loss.

#### Follow-up question and quick answer

> **Follow-up:** Could you just expire old transaction identifiers with `delta.setTransactionRetentionDuration`?
>
> **Quick answer:** It bounds how long Delta remembers app IDs. Databricks lists no default, so they are kept indefinitely. But a short expiry weakens the duplicate protection that retries rely on, and it wouldn't have fired within six hours anyway. Fix the identity, not the memory.

> 🔗 **Go deeper:** [Structured Streaming: a table that never stops growing](#de-delta-streaming/h-structured-streaming-a-table-that-never-stops-growing) · [Idempotency patterns](#de-cheatsheet/h-idempotency-patterns) · [Q282. Recreated checkpoint container silently skips six hours](#sa-m06/h-q282-recreated-checkpoint-container-silently-skips-six-hours)

### Q843. Dedup state versus hours-late meter readings

> **Scenario.** A smart-meter platform deduplicates readings in Structured Streaming without a watermark; after six weeks, state grows to hundreds of gigabytes and micro-batches slow to minutes. Adding a ten-minute watermark fixes that but drops rural readings that arrive hours late. How do you balance state size against late data?

#### Architectural answer

**1. Root cause / core challenge**

`dropDuplicates(["meter_id", "reading_ts"])` without a watermark never evicts state. Every reading is a new key, so state grows for the life of the query.

Illustratively, 2 million meters × 96 readings a day is 192 million keys a day. Six weeks is about 8 billion keys. Every micro-batch then has to commit and upload state of that size, so batches slow to minutes.

The ten-minute watermark fixes size by **dropping data**. The stream has one watermark: the largest event time seen, minus 10 minutes. Urban meters keep that near "now". A rural reading that arrives three hours late is at or before the late-record watermark, so the operator drops it **before the duplicate check**, even if it is the first and only copy. There is no dead-letter queue. The loss shows only in `stateOperators.numRowsDroppedByWatermark`.

So the real choice is where dedupe memory lives: in the streaming state, which must be bounded by time, or in the table, which need not be.

**How to prove it:**

- Chart `numRowsDroppedByWatermark` per batch.
- Plot the distribution of `ingest_ts - reading_ts` by region. Its p99.9 is the lateness you must tolerate, say 26 hours (illustrative).

**2. Production architectural fix**

1. **Stop losing data now.** Land everything in an append-only bronze table, with no dedupe and no watermark. That holds every reading, late or not.
2. **Move the authoritative dedupe into the table.** Run an insert-only MERGE in `foreachBatch`:
   - Dedupe within the micro-batch first, because MERGE doesn't.
   - Bound the target scan with a date window wider than the maximum lateness, and cluster the table on `reading_date, meter_id`.
   - State is zero, so lateness is unlimited within the window. Readings older than the window go to a daily batch reconciliation, or they would insert as duplicates.

```python
# shape only - check the current docs
def upsert(df, batch_id):
    (df.dropDuplicates(["meter_id", "reading_ts"])
       .createOrReplaceTempView("b"))
    df.sparkSession.sql("""
      MERGE INTO meters.silver.readings t
      USING b ON t.meter_id = b.meter_id
        AND t.reading_ts = b.reading_ts
        AND t.reading_date >= current_date() - INTERVAL 3 DAYS
      WHEN NOT MATCHED THEN INSERT *""")
```

3. **Keep a fast path if dashboards need seconds.** Use `dropDuplicatesWithinWatermark(["meter_id", "reading_ts"])` with a short watermark on RocksDB, and label its output provisional. Silver remains the truth, and late readings restate it there.
4. **Alternatively, size the watermark to the lateness.** A 26-hour watermark holds about 1.1 days of keys, roughly 210 million (illustrative). RocksDB keeps that on local disk rather than in the JVM heap. It is the default provider from DBR 17.3 LTS. Readings later than 26 hours still go to a reconciliation job.
5. **Consider processing-time TTL.** `transformWithState` (DBR 16.2 and above) can keep each key with a TTL in `ProcessingTime` mode. Lateness in event time then never drops a reading; a duplicate is caught if it arrives within, say, 48 hours of wall-clock time of the original. TTL isn't supported in `EventTime` mode.
6. **Guardrails:**
   - Alert on any non-zero `numRowsDroppedByWatermark` on the authoritative path.
   - Alert on state memory or disk growth per operator.
   - Plan the new checkpoint. Changing a dedupe operator requires one, which brings back the `txnAppId` trap if you use idempotent writes.

**3. Key trade-offs**

| Option | State | Late data | Cost |
|---|---|---|---|
| Table MERGE | None | Kept, within the MERGE window | A join per batch; clustering matters |
| Long watermark plus RocksDB | About a day of keys | Kept, up to the watermark | Local disk; slower restarts |
| Processing-time TTL | TTL of keys | Kept, by arrival time | Custom code; DBR 16.2 and above |
| Short watermark | Tiny | Dropped silently | Only for provisional views |

Choose the long watermark when latency matters more than the cost of joins. Choose the MERGE when correctness matters for billing.

#### Follow-up question and quick answer

> **Follow-up:** Why not give rural meters their own input stream with a longer watermark?
>
> **Quick answer:** It works, because each input gets its own watermark and the default global policy, `min`, follows the slowest one. It doubles the jobs, though, and a meter that moves between classes breaks the split, so the table-based dedupe stays the backstop.

> 🔗 **Go deeper:** [Streaming semantics](#de-cheatsheet/h-streaming-semantics) · [4. POS events: Event Hubs to bronze, then a watermarked aggregate with restatement](#de-delta-streaming/h-4-pos-events-event-hubs-to-bronze-then-a-watermarked-aggregate-with-restatement)

### Q844. Auto Loader evolution modes and rescued data alerts

> **Scenario.** A marketplace's Auto Loader stream fails each time a seller feed adds a column, and on-call restarts it at 03:00. Another feed changed a column's type, and its values have landed in the rescued data column for three weeks unnoticed. How do you choose schema evolution modes per feed, and how do you alert on rescued data?

#### Architectural answer

**1. Root cause / core challenge**

Both incidents are Auto Loader working as documented, with nobody watching the right signal.

- **The 03:00 failure is by design.** In `addNewColumns`, the default when you don't provide a schema, Auto Loader first merges the new column into the schema location. Then it stops the stream with `UnknownFieldException`, and a restart resumes with the evolved schema. Databricks recommends running such streams as Lakeflow Jobs that restart automatically. This job had no retry, so a human was the retry.
- **The type change was rescued, not rejected.** A schema hint or typed inference expected `price` as a decimal. The feed started sending text such as "12.50 GBP", so the parsed column went null. The original value went into `_rescued_data`, a JSON blob that holds the column name and the source file path. Nothing failed, so nothing alerted.

The modes themselves:

| Mode | On a new column | On a type mismatch |
|---|---|---|
| `addNewColumns` | Updates the schema, fails once, resumes on restart | Rescued |
| `addNewColumnsWithTypeWidening` | Same, and also widens types such as `int` to `long` (Public Preview, DBR 16.4 and above) | Unsupported changes are rescued |
| `rescue` | Never evolves and never fails; puts the column in rescued data | Rescued |
| `failOnNewColumns` | Fails, and stays failed until you change the schema or remove the file | Rescued only if `rescuedDataColumn` is set |
| `none` | Ignored, not rescued unless `rescuedDataColumn` is set | Depends on that setting |

When you provide a schema, `none` is the default, and `addNewColumns` isn't allowed. Schema hints still work with it.

**How to prove it:** count rows with rescued data per feed per day; the blob also names the source file.

```sql
SELECT feed_id, date(_ingest_ts) AS d, count(*) AS rescued
FROM bronze.seller_feeds
WHERE _rescued_data IS NOT NULL
GROUP BY ALL ORDER BY d;
```

**2. Production architectural fix**

1. **Make the restart automatic.** Run each stream as a Lakeflow Jobs task with retries, or inside a Lakeflow pipeline, which also manages schema locations and checkpoints (check how its update retries handle the restart). An additive column then costs one retry, not a page.
2. **Choose a mode per feed class, recorded in a feed registry:**
   - **Open marketplace feeds** (optional attributes): `addNewColumns` with retries. Add a schema-location change alert that tells the feed's owner a column arrived.
   - **Long-tail, untrusted feeds:** `rescue`. The stream never stops. Promote a column into the schema only after review.
   - **Contracted finance and payout feeds:** `failOnNewColumns` with a provided schema. A stop is correct here, so route the alert to the owning team's working-hours queue, not the 03:00 pager.
   - **Numeric drift on trusted feeds:** consider `addNewColumnsWithTypeWidening`, once its preview status is acceptable.
3. **Pin critical types** with `cloudFiles.schemaHints`, for example `price DECIMAL(12,2), seller_id STRING`. Bad values are then rescued, where the alert below sees them.

```python
# shape only - check the current docs
(spark.readStream.format("cloudFiles")
   .option("cloudFiles.format", "json")
   .option("cloudFiles.schemaLocation", f"{base}/{feed}/_schema")
   .option("cloudFiles.schemaEvolutionMode", cfg["mode"])
   .option("cloudFiles.schemaHints", cfg["hints"])
   .load(f"{landing}/{feed}/"))
```

4. **Alert on rescued data:**
   - On **critical columns**, page on any non-zero count.
   - On **other columns**, ticket when the ratio passes a threshold per feed per hour.
   - Add a warn-only expectation `_rescued_data IS NULL` in silver so the rate is tracked.
   - Route rescued rows to a quarantine table.
5. **Repair the three weeks from the blob.** The original values survive in `_rescued_data`, so an UPDATE using `try_cast` recovers them without re-reading files.

**3. Key trade-offs**

- **`addNewColumns` plus retries** adds columns quickly, but bronze schemas grow without review.
- **`rescue`** never stops, but useful new data sits in JSON until someone promotes it. Without an alert, it can sit there unseen, as this incident showed.
- **`failOnNewColumns`** protects contracts, but every change becomes a blocked feed.
- **Type widening** is preview, so wait for GA on regulated feeds.

#### Follow-up question and quick answer

> **Follow-up:** Why not infer every type with `cloudFiles.inferColumnTypes` and skip the hints?
>
> **Quick answer:** Inference is fixed from a sample, which by default is 50 GB or 1,000 files, so one odd file can choose the type for ever. Hints state the contract explicitly. Mismatches then land in rescued data, where your alert can see them.

> 🔗 **Go deeper:** [Auto Loader: files in, exactly once](#de-delta-streaming/h-auto-loader-files-in-exactly-once) · [Schema drift: three kinds, three responses](#de-quality-governance/h-schema-drift-three-kinds-three-responses) · [Quarantine: let good data flow, hold bad data for a human](#de-quality-governance/h-quarantine-let-good-data-flow-hold-bad-data-for-a-human)

## Governance, security and medallion design (Q845–Q850)

### Q845. ABAC GA masks data behind owner-rights views

> **Scenario.** After Unity Catalog ABAC went GA, a bank's finance dashboards, built on views owned by a privileged service principal, start showing masked account numbers and fewer rows to analysts, though nothing in the views changed. What changed in policy evaluation, and how do you redesign access so that it is intended and auditable?

#### Architectural answer

**1. Root cause / core challenge**

ABAC went GA on **2026-04-28**, and the release note flags a breaking change. When a user queries a view or function over ABAC-protected tables, row filters and column masks are now evaluated with the **session user's identity**, not the owner's.

Two identities are now in play:

- **The owner's.** Unity Catalog still checks that the view owner can read the base tables, so analysts don't need direct grants.
- **The querier's.** Policies are matched against the person running the query: their `TO`/`EXCEPT` membership, plus tags and conditions.

Customers that Databricks identified as affected had a three-month grace period. Everyone else got the new behaviour at once.

Before GA, these views were an owner-rights window. Typically the service principal sat in the policies' `EXCEPT` clause, so everyone who could select from the view saw unmasked account numbers and every business unit's rows. Nothing in the views changed; the identity being evaluated changed.

For a bank, this is more likely a closed gap than a bug. **Decide that first.**

**How to prove it:**

- Run the same view as an analyst and as the service principal.
- Run `SHOW EFFECTIVE POLICIES` on the base tables and `DESCRIBE POLICY` on each match.
- Check the audit table for which identity ran the dashboard queries.
- Check the date on which your account left the grace period.

**2. Production architectural fix**

1. **Triage with the data owner, not by restoring access.** For each masked column and filtered table, record who should see it and why. Don't hand dashboard users the service principal's identity; that would re-create the gap under a different name.
2. **Make classification explicit with governed tags**, which are GA:
   - Use keys such as `pii=account_number` and `domain=finance`.
   - Restrict who holds `ASSIGN` on those tags. Whoever can tag a column can move it in or out of a policy.
3. **Write a few broad policies at catalog or schema scope:**
   - A column mask on `pii=account_number`, `TO` `account users`, `EXCEPT` a small reconciliation group.
   - A row filter keyed on business unit.
   - Each user should match **at most one** distinct row filter per table and one mask per column. Otherwise queries fail with a conflict error.
   - The quota is 20 principals per policy, so use groups.

```sql
-- shape only - check the current docs
CREATE POLICY mask_account_no ON SCHEMA fin.silver
COLUMN MASK fin.gov.mask_last4
TO `account users`
EXCEPT `grp-fin-recon`, `sp-fin-etl`
FOR TABLES
MATCH COLUMNS has_tag_value('pii','account_number') AS acct
ON COLUMN acct;
```

4. **Scope service-principal exemptions narrowly:**
   - Exempt only the ETL and pipeline run-as identities. A materialized view or streaming table refreshed by a masked identity stores masked data permanently.
   - Exempt clone and sharing owners only where needed.
   - Never exempt the identity behind interactive dashboards. Run dashboards with each viewer's credentials, so policies apply to the human.
5. **Add view-level rules only where needed.** ABAC policies on views are GA and need DBR 19 or above. A query can layer at most 5 policies. Stop building owner-rights views as an access pattern.
6. **Make it auditable:**
   - Keep policies as code in Git, reviewed by the data owner.
   - Run CI tests as test principals that assert masked and unmasked results.
   - Run a weekly `SHOW EFFECTIVE POLICIES` diff.
   - Query `system.access.audit` for policy and tag changes, and query history by `executed_by`. Check the exact audit action names in the current docs.
7. **Check compute.** ABAC needs DBR 16.4 or above, or serverless. Older runtimes fail closed, so verify the BI warehouses and every job cluster.

**3. Key trade-offs**

- **Session-user evaluation** is safer and easier to explain, but views can no longer elevate access. Legitimate needs must become explicit group exemptions.
- **Exemptions** see raw data, so each one is a privileged identity to review every quarter.
- **Dynamic views** offer flexible logic and good pushdown, but they lack a `SecureView` barrier and tag-level audit. Keep them for reshaping data, not for protecting it.
- **Identity-attribute and DENY policies** are Beta. Plan for them; don't depend on them.

#### Follow-up question and quick answer

> **Follow-up:** A gold materialized view now shows masked account numbers to the reconciliation team, who are exempt. Why?
>
> **Quick answer:** The materialized view was refreshed under a pipeline identity that the mask policy covers, so it stored masked values. Add that run-as identity to `EXCEPT`, apply the policy to the materialized view itself, and run a full refresh.

> 🔗 **Go deeper:** [8. Unity Catalog: grants, tags, an ABAC mask and a lineage query](#de-delta-streaming/h-8-unity-catalog-grants-tags-an-abac-mask-and-a-lineage-query) · [Unity Catalog: one front desk for every table](#de-delta-streaming/h-unity-catalog-one-front-desk-for-every-table) · [Q739. Open engine bypassing masking via storage](#sa-m15/h-q739-open-engine-bypassing-masking-via-storage)

### Q846. Erasure that survives DELETE in Delta

> **Scenario.** An EU fashion retailer handles erasure requests by running DELETE on its Delta customer tables and marking them complete. An auditor recovers the deleted customers through time travel and by reading Parquet files directly from storage. Why are the rows still there, and what erasure procedure can you prove, including clones and shared copies?

#### Architectural answer

**1. Root cause / core challenge**

A Delta `DELETE` writes a new table version; it does not erase bytes. Two mechanisms keep the customer alive:

- **Old versions.** The files behind earlier versions stay in storage until `VACUUM` removes those older than `delta.deletedFileRetentionDuration` (default 7 days). On Databricks Runtime 18, that table property controls retention, `delta.logRetentionDuration` (default 30 days) must be at least as long, and time travel past the deleted-file window is blocked. But blocking time travel is not erasure: until `VACUUM` runs, the files are still in storage, and older clients can still read them.
- **Deletion vectors.** With deletion vectors on, `DELETE` marks rows as removed without rewriting the Parquet file. The *current* file still holds the row, so anyone who reads Parquet directly, bypassing the Delta log, sees it. Databricks says you must run `REORG TABLE ... APPLY (PURGE)` and then `VACUUM` to remove the data physically.

Then the copies nobody listed:

- **Shallow clones** in Unity Catalog keep source files "valid" for `VACUUM` while any clone references them.
- **Deep clones** are independent copies, often archives with long retention.
- **OpenSharing** (the name Databricks now uses for Delta Sharing) recipients can time travel on tables shared with history, and may hold their own extracts.
- **Raw landing files**, exports, backups, and ADLS blob soft delete, which keeps deleted blobs for 1–365 days. Change data feed files in `_change_data` hold the deleted rows until `VACUUM`. A cluster's disk cache can serve vacuumed data until the cluster restarts.

**How to prove it:** `DESCRIBE HISTORY` shows `DELETE` commits with no later `REORG` or `VACUUM`, and `SHOW TBLPROPERTIES` shows deletion vectors enabled.

**2. Production architectural fix**

1. **"Complete" means verified, not `DELETE` issued.**
2. **Build a subject-key register.** Record each request with its keys (customer ID, email hash, loyalty ID), received date and legal deadline. Next to it, keep a **PII table inventory** built from Unity Catalog tags, data classification and lineage, listing every table, volume and export that holds those keys.
3. **Erase in order, driven by the register.** Follow Databricks' order: bronze first, then propagate.
   - Use `MERGE ... WHEN MATCHED THEN DELETE` against the register.
   - Delete raw landing files and upstream topics too.
   - **Streaming tables:** delete in each table, and set `skipChangeCommits` on the streaming reads.
   - **Materialized views:** refresh them.
   - Run `REORG ... APPLY (PURGE)` on every table with deletion vectors.
4. **Finish physically.** Let `VACUUM` run after the retention window. Predictive optimization does it on Unity Catalog managed tables; otherwise schedule it. Keep the 7-day threshold rather than forcing 0 hours, and plan the soft-delete window into the deadline. Restart long-lived clusters, or clear their disk cache.
5. **Clones and shares:**
   - Run the same steps in every deep clone.
   - Drop and recreate shallow clones taken before the erasure.
   - Notify OpenSharing recipients and export recipients, and record their confirmation.
6. **Keep an append-only run log.** For each request and table, record the `DELETE`, `REORG` and `VACUUM` commit versions, the verification counts, and who ran it. That log is your evidence.
7. **Guardrails:** keep PII in narrow tables keyed by a surrogate ID, crypto-shred long-retention archives, and block direct storage access for people (managed tables, no account keys).

```sql
MERGE INTO silver.customer_pii AS t
USING (SELECT customer_id FROM gov.erasure_register
       WHERE status = 'APPROVED') AS r
ON t.customer_id = r.customer_id
WHEN MATCHED THEN DELETE;

REORG TABLE silver.customer_pii APPLY (PURGE);
-- after the retention window (default 7 days):
VACUUM silver.customer_pii;

-- evidence written to gov.erasure_run_log
SELECT count(*) AS remaining FROM silver.customer_pii
WHERE customer_id IN (SELECT customer_id FROM gov.erasure_register
                      WHERE status = 'APPROVED');
```

**For the DPO, not legal advice:** GDPR Article 12(3) asks for action without undue delay and within one month (extendable in some cases). A 7-day `VACUUM` window plus storage soft delete fits, if designed in. Whether a backup kept beyond use until expiry is acceptable is the DPO's call.

**3. Key trade-offs**

- **`REORG ... PURGE` per request** rewrites files and is heavy on big tables. Batch requests daily or weekly, within the deadline.
- **Keeping 7-day retention** delays physical erasure. Never force 0 hours on tables with live streams.
- **Surrogate keys and crypto-shredding** cost modelling and key-management effort. They pay off for facts and archives kept for years.

#### Follow-up question and quick answer

> **Follow-up:** The finance team keeps a deep-clone archive with 3,650-day retention for audit. Does erasure break it?
>
> **Quick answer:** Only if the archive holds identifiers. Erase the subject in the archive too: `DELETE`, `REORG` and `VACUUM` with its own retention. Or design the archive to hold only surrogate keys, with the PII mapping kept separately, so erasing the mapping anonymises the archive.

> 🔗 **Go deeper:** [Q828. Zero-retention VACUUM on a points table](#sa-m17/h-q828-zero-retention-vacuum-on-a-points-table) · [Q827. Deletion vectors pile up after cheap merges](#sa-m17/h-q827-deletion-vectors-pile-up-after-cheap-merges) · [Q715. Erasure versus Time Travel, Fail-safe and clones](#sa-m15/h-q715-erasure-versus-time-travel-fail-safe-and-clones)

### Q847. SQL endpoint bypassing OneLake security

> **Scenario.** An insurer uses OneLake security roles so that each broker sees only its own policies. Spark notebooks honour the rules, but a Power BI report built on the lakehouse's SQL analytics endpoint shows every broker's rows to everyone. Which identity is that path using, and how do you close the gap without breaking the report?

#### Architectural answer

**1. Root cause / core challenge**

The SQL analytics endpoint has two data access modes:

- **Delegated identity mode**, the default for new endpoints. SQL checks its own `GRANT`s and security policies, then reads OneLake **as the lakehouse or endpoint owner**. Learn is explicit that OneLake security rules "will not apply" on this path.
- **User's identity mode.** This passes the signed-in user through to OneLake, so OneLake roles, including RLS, decide what each user reads.

Spark notebooks call OneLake as the broker, so the RLS works there. The report reaches the data through the endpoint, so the read happens as the owner, who sees every row. If the semantic model also uses a **fixed-identity** cloud connection, every viewer gets that identity's view too.

Second trap: OneLake security mainly constrains **Viewers**; Admins, Members and Contributors keep Read and ReadAll.

**How to prove it:**

- **Endpoint mode:** open the endpoint's Security tab and check the data access mode.
- **Model connection:** check whether it uses SSO or a fixed identity.
- **Broker roles:** list the brokers' workspace roles.
- **Direct test:** as a test broker, run `SELECT COUNT(DISTINCT broker_id)` against the endpoint.

```mermaid
flowchart LR
  B["Broker"] --> NB["Spark notebook"]
  B --> RP["Power BI report"]
  NB -->|"broker identity"| OL["OneLake security<br/>RLS applied"]
  RP --> EP["SQL analytics endpoint<br/>delegated mode"]
  EP -->|"item owner identity"| ALL["OneLake read<br/>all rows"]
```

**2. Production architectural fix**

1. **Contain it today.** Remove the brokers' access to the report until the fix is tested, and treat it as a data incident: check the audit logs for who viewed what.
2. **Option A (preferred): OneLake security everywhere.**
   - Switch the endpoint to **user's identity mode**. This is a workspace-level disruption: SQL endpoints across the workspace go briefly unavailable and running queries are cancelled. Existing SQL roles are deleted and inline functions are removed, so script them first and switch out of hours.
   - Rebuild the model as **Direct Lake on OneLake with SSO**. It evaluates the broker's OneLake roles in memory.
   - Don't stay on Direct Lake on SQL. With OneLake security behind an SSO endpoint, Learn says it falls back to DirectQuery 100% of the time.
   - Know the limit: OneLake RLS is one predicate per table, with no dynamic RLS. You need one role per broker, generated as code.
3. **Option B: keep delegated mode and define SQL RLS.**
   - Use `CREATE SECURITY POLICY` with a predicate that joins a broker-to-user mapping table. That gives one dynamic rule.
   - The costs: Direct Lake on SQL falls back to DirectQuery for those tables, and you now keep Spark rules (OneLake) and SQL rules in step.
4. **Option C: brokers only consume reports.**
   - Use semantic-model RLS with `USERPRINCIPALNAME()` and a mapping table.
   - Bind the model to a fixed identity with SSO off, and give brokers no item permission on the lakehouse.
   - Learn recommends this pattern for read-only consumers.
5. **Guardrails:**
   - Brokers are Viewers only.
   - A scheduled test signs in as two test brokers and compares row counts across Spark, the endpoint and the report.
   - Add a release check that flags any endpoint left in delegated mode while its lakehouse has OneLake roles.

```sql
-- Option B, shape only: dynamic SQL RLS in delegated mode
CREATE FUNCTION sec.fn_broker(@broker_id INT)
RETURNS TABLE WITH SCHEMABINDING AS
RETURN SELECT 1 AS ok FROM sec.broker_users AS m
       WHERE m.broker_id = @broker_id
         AND m.upn = USER_NAME();
GO
CREATE SECURITY POLICY sec.broker_filter
ADD FILTER PREDICATE sec.fn_broker(broker_id) ON dbo.policies
WITH (STATE = ON);
```

**3. Key trade-offs**

| Option | Upside | Cost |
|---|---|---|
| A: user identity mode with Direct Lake on OneLake | One rule set for every engine; in-memory speed | Mode-switch outage; one role per broker |
| B: delegated mode with SQL RLS | Dynamic rules; familiar T-SQL | DirectQuery fallback; two rule sets |
| C: model RLS with fixed identity | Dynamic; fast; brokers isolated from the lake | Rules apply only in this model |

Choose A when brokers also use notebooks or SQL. Choose C when there are hundreds of brokers who only view reports.

#### Follow-up question and quick answer

> **Follow-up:** One broker is a workspace Contributor. Is that broker covered after you switch to user identity mode?
>
> **Quick answer:** Only partly. RLS in user identity mode applies to all users on the endpoint, but a Contributor still has Read and ReadAll in OneLake and can read the files directly from Spark. External brokers should be Viewers with item shares, never workspace members.

> 🔗 **Go deeper:** [Q624. Row-level security bypassed by the owner role](#sa-m13/h-q624-row-level-security-bypassed-by-the-owner-role) · [Fabric Warehouse vs Fabric Lakehouse](#de-warehouse-showdown/h-fabric-warehouse-vs-fabric-lakehouse)

### Q848. Governance after Purview Unified Catalog

> **Scenario.** A national rail operator keeps its glossary, data products and lineage in Microsoft Purview Unified Catalog, whose end of support is 2027-11-12, beside Databricks Unity Catalog. Do you move governance to the Fabric OneLake catalog, lean on Unity Catalog or run both, and what happens to sensitivity labels and DLP?

#### Architectural answer

**1. Root cause / core challenge**

The premise checks out. Microsoft announced the change in November 2026, and Learn says:

- **What retires:** Purview Unified Catalog and classic data governance.
- **What doesn't:** Purview as a whole. Its **data security and compliance** capabilities, which include sensitivity labels, DLP and audit, are not affected.
- **Accounts:** no new data governance accounts can be created.
- **Timeline:** existing ones stay in maintenance mode until **2027-11-12**.
- **Direction:** governance consolidates in Fabric, with the **OneLake catalog** as the foundation. The announcement says plainly that some needs "reach beyond what's in Fabric today", so it is not a feature-for-feature replacement.

The real problem: one catalogue was the system of record for business meaning (glossary, critical data elements, data products), technical metadata and lineage, and protection. Each now has a different natural owner:

- **Unity Catalog** already governs the Databricks estate: column lineage, plus governed tags, data classification and ABAC, which reached GA in 2026.
- **The OneLake catalog** governs Fabric items, and data reached through OneLake via shortcuts, mirroring or a mirrored Azure Databricks catalog. Its Govern section offers domains, endorsement, tags, lineage, impact analysis and governance insights.
- **Purview security** stays in place.

Learn's Fabric governance overview lists no business glossary, critical data elements or data-quality rules. Treat those as the gap.

**How to scope it:** export the Unified Catalog inventory and mark each item Databricks-native, Fabric-native or cross-platform.

**2. Production architectural fix**

1. **Freeze now.** No new glossary hierarchies, data products or scans in Unified Catalog. Every addition is migration work later.
2. **Run both catalogues, each authoritative for its own engine.**
   - Unity Catalog owns Databricks tables, lineage and access (ABAC on governed tags).
   - The OneLake catalog owns Fabric workspaces, semantic models and reports, organised by domains that mirror the operator's business areas (timetabling, assets, revenue).
   - Mirror the Unity Catalog catalogs into Fabric so analysts discover them in one place. Only metadata is mirrored, and data is read through shortcuts.
3. **Move the business layer out of any tool.**
   - Put glossary terms, critical data elements and data product definitions in Git, as data contracts (ODCS) and product descriptors.
   - Publish them into both catalogues: Unity Catalog tags and comments, and OneLake catalog descriptions, tags and endorsement.
   - Quality rules move into the pipelines as expectations, owned by the producers.
4. **Leave labels and DLP where they are.**
   - Sensitivity labels keep working in Fabric, with default labelling, inheritance and labelling by API.
   - DLP for Fabric covers semantic models, lakehouses, warehouses, KQL databases, mirrored and SQL databases, and Cosmos databases.
   - Know the limits: Delta tables only, no DirectQuery or live-connection models, and no advanced classifiers such as exact data match.
   - Databricks tables get no Purview label inside Databricks. Protect them with Unity Catalog classification and ABAC masks, and let labels apply when the data surfaces in Fabric or Power BI.
5. **Lineage evidence for the regulator:**
   - Unity Catalog lineage system tables for Databricks.
   - Fabric lineage and the scanner APIs for Fabric.
   - OpenLineage events for anything else.
6. **Run in parallel, then consolidate.** For a quarter, answer lineage and ownership questions from old and new sources, then decommission, by about 2027-08-31 to leave a buffer (illustrative). If one cross-platform glossary is mandatory, evaluate the third-party catalogues Fabric integrates with.

| Capability | New home |
|---|---|
| Databricks metadata, lineage, access | Unity Catalog |
| Fabric items, domains, endorsement | OneLake catalog |
| Glossary, critical data elements, data products | Contracts in Git, published to both |
| Quality rules | Pipeline expectations |
| Labels, DLP, audit | Purview (unchanged) |

**3. Key trade-offs**

- **Two catalogues** means two places to look; the mirrored catalog and shared contracts soften that.
- **Contracts in Git** give a portable source of truth, but business stewards need a review workflow they will actually use.
- **OneLake catalog only** works if Databricks shrinks to a feeder. It is wrong while most data products live in Unity Catalog.
- **A third-party catalogue** adds licence and integration effort; choose it only when one cross-platform glossary is mandatory.

#### Follow-up question and quick answer

> **Follow-up:** The safety regulator asks for column-level lineage from the signalling feed to a published punctuality figure that crosses both platforms. How do you answer after Purview is gone?
>
> **Quick answer:** Stitch two lineage graphs at a declared hand-off. Unity Catalog system tables give column lineage up to the gold table. Fabric lineage covers the mirrored catalog through to the semantic model and report. The data contract names the hand-off table, so the evidence is two queries plus one contract, not a screenshot.

> 🔗 **Go deeper:** [Purview data governance is retiring](#de-quality-governance/h-purview-data-governance-is-retiring-what-it-means-and-where-to-move) · [Lineage and catalogue options](#de-quality-governance/h-lineage-and-catalogue-options) · [Classification and lineage: labels and the family tree](#ea-data-ai/h-classification-and-lineage-labels-and-the-family-tree)

### Q849. Quality gates between drop and fail

> **Scenario.** A delivery platform's silver pipeline uses drop-on-violation expectations. After an upstream app release, 18% of orders are quietly dropped for a week and gold revenue falls with no alert, while a sister pipeline with fail-on-violation halts every night over one bad row. How do you design quality gates, quarantine and alerting between these extremes?

#### Architectural answer

**1. Root cause / core challenge**

Lakeflow expectations have three actions:

| Action | SQL | Python | What happens to bad rows |
|---|---|---|---|
| Warn (default) | `EXPECT` | `expect` | Written to the target |
| Drop | `EXPECT ... ON VIOLATION DROP ROW` | `expect_or_drop` | Dropped; the count is logged as `dropped_records` |
| Fail | `EXPECT ... ON VIOLATION FAIL UPDATE` | `expect_or_fail` | Update fails and the table update rolls back |

Both pipelines did exactly what they were told:

- **The drop pipeline** completed successfully every night. The 18% sat only in the event log's `flow_progress` data-quality metrics, which nobody queried. The dropped orders were never stored anywhere.
- **The fail pipeline** treats one malformed row like a broken feed, and a failing expectation records no metrics.

The design flaw: **row rules were given batch-level consequences.** "Drop" had no alarm, and "fail" had no tolerance.

**How to prove it:**

- From the published event log, plot `dropped_records` against output rows per run. The step change sits on the release date.
- Group `failed_records` by expectation name to find the rule that broke, for example a new status value or a renamed currency field.
- Reconcile gold revenue against the order service's daily control total.

**2. Production architectural fix**

1. **Recover the week.** Bronze still holds the raw orders.
   - Fix the rule or the mapping.
   - Reprocess the affected bronze window with a one-off backfill that MERGEs into silver by order key.
   - Recompute that week's gold partitions, then reconcile with finance before announcing the corrected figures.
2. **Classify every rule by what a violation means:**
   - **Critical row rules** (no order ID, unparseable amount): **quarantine**, never drop.
   - **Known junk** (test orders): drop, with the reason documented and counted.
   - **Soft rules** (missing courier rating): warn.
3. **Quarantine with Databricks' pattern.** A private table flags each row with `is_quarantined`; valid and invalid views split it. Persist the invalid rows with the failed rule, contract version and source batch, so they can be fixed and replayed.
4. **Fail on batch symptoms, not single rows.**
   - A separate validation pipeline checks invariants: quarantine rate under a threshold, primary keys unique, and silver row count reconciling with bronze.
   - It uses `expect_or_fail`, and the job makes gold depend on it.
   - It must be a separate pipeline: Learn warns a validation table in the same pipeline doesn't gate downstream tables. This replaces the sister pipeline's row-level fail.
5. **Alert on rates and drift.** After every update, a job task queries the event log for each expectation:
   - Notify above 0.5% quarantined or dropped (illustrative).
   - Page above 2%, or above three times the 28-day baseline.
   - Page when quarantined rows are older than 24 hours.
   - Page when gold revenue moves outside the expected band against the source total.
6. **Prevent the next release.** Agree a data contract with the app team, with contract tests in their CI, so a field change fails their pull request rather than your pipeline.

```python
# shape based on Databricks' quarantine pattern
from pyspark import pipelines as dp
from pyspark.sql import functions as F
rules = {"has_order_id": "order_id IS NOT NULL",
         "valid_amount": "amount_minor IS NOT NULL AND amount_minor >= 0",
         "known_status": "status IN ('PLACED','DELIVERED','CANCELLED')"}
bad = "NOT({0})".format(" AND ".join(rules.values()))

@dp.table(private=True, partition_cols=["is_quarantined"])
@dp.expect_all(rules)                      # warn: metrics only
def orders_checked():
    return (spark.readStream.table("bronze.orders")
            .withColumn("is_quarantined", F.expr(bad)))

@dp.table
def orders_silver():
    return spark.readStream.table("orders_checked").where("NOT is_quarantined")
```

*Shape only: also persist the invalid rows to a quarantine table with a reason column.*

```mermaid
flowchart LR
  BR["bronze.orders"] --> RR{"Row rules"}
  RR -->|"pass"| SV["silver.orders"]
  RR -->|"critical fail"| QT["quarantine with reason"]
  RR -->|"soft fail"| SV
  QT --> AL["rate and age alerts"]
  SV --> VG{"Batch gate<br/>separate pipeline"}
  VG -->|"ok"| GD["gold revenue"]
  VG -->|"breach"| PG["page owner, hold gold"]
```

**3. Key trade-offs**

- **Quarantine needs an owner.** A table nobody reads is just a slower drop. Age limits and paging make it real.
- **Thresholds are judgement.** Too low and you are back to nightly pages. Tune them per feed from baselines.
- **The batch gate** adds a pipeline and delays gold slightly.
- **Choose fail-fast on every row** only for money-movement or regulatory feeds, where stale-but-right beats fresh-but-partial.

#### Follow-up question and quick answer

> **Follow-up:** Why not just use warn everywhere and let gold filter?
>
> **Quick answer:** Warn writes the bad rows into silver. Every consumer then has to repeat the filter, and the first one that forgets reports wrong numbers. Quarantine keeps silver clean, keeps the evidence, and still gives you the metrics.

> 🔗 **Go deeper:** [Quarantine: let good data flow, hold bad data for a human](#de-quality-governance/h-quarantine-let-good-data-flow-hold-bad-data-for-a-human) · [Lakeflow pipeline: row rules, quarantine and a batch gate](#de-quality-governance/h-3-lakeflow-pipeline-row-rules-quarantine-and-a-batch-gate) · [Freshness and correctness SLIs](#de-quality-governance/h-7-freshness-and-correctness-slis)

### Q850. Greenfield lakehouse on Fabric or Databricks

> **Scenario.** A greenfield education group with 12 data engineers must build a lakehouse for 40 sources and Power BI. Choices: Fabric or Databricks, one lakehouse with schemas or a workspace per medallion layer, and materialized lake views or notebooks for silver and gold. Which design do you recommend, and where do quality gates and ownership sit?

#### Architectural answer

**1. Root cause / core challenge**

The hard limit is people, not engines. Twelve engineers and 40 sources is about three or four sources each to build, run and answer for, alongside on-call. The design must minimise platform work and make ownership obvious.

Three facts shape the choice:

- **Power BI is the main consumer.** Direct Lake reads Delta tables in OneLake straight into memory, with no import refresh. Direct Lake needs a Fabric capacity whichever engine builds the data.
- **Materialized lake views are GA** (March 2026). They are declarative Spark SQL with dependency-ordered refresh. Refresh is incremental when the sources have change data feed on. Constraints are `CHECK ... ON MISMATCH DROP | FAIL`, and the default is **FAIL**. There is no warn mode, UDFs aren't supported, and PySpark authoring is still in preview with full refresh only.
- **Layout.** MLVs need schema-enabled lakehouses, which are the portal default. Microsoft's medallion guidance recommends each layer's lakehouse in its own workspace "for more control and better governance".

**2. Production architectural fix**

My recommendation: **Fabric**, because a 12-person team should run one platform that already holds the BI layer.

1. **Workspaces where access differs; schemas where it doesn't.** One set per environment (dev, test, prod), each on its own capacity, as Fabric's governance guidance suggests:

   | Workspace | Holds | Who has access |
   |---|---|---|
   | Ingest | Bronze lakehouse, one schema per source system; pipelines, Copy jobs and mirroring | Engineers only, because raw data holds student PII |
   | Curated | One lakehouse with `silver_*` and `gold_*` schemas per subject area (admissions, attendance, finance) | Engineers |
   | BI | Semantic models and reports | Consumers as Viewers, with OneLake security on gold |

   Keeping silver and gold in one lakehouse keeps MLV lineage and refresh in one place. Bronze arrives through **schema shortcuts**; check MLV support for shortcut sources and CDF before committing.
2. **MLVs by default, notebooks by exception.**
   - **MLVs** for SQL-shaped work: cleansing, deduplication, joins and gold aggregates.
   - **Notebooks** for SCD Type 2 MERGEs, Python parsing, API sources and anything needing a UDF.
   - Expect most silver and gold to be MLVs (illustrative).
   - Schedule MLV refresh from the lakehouse lineage view, not from notebooks.
3. **Quality gates in three places:**
   - **Ingest:** a schema contract per source (ODCS in Git). Drift fails the load for that source only.
   - **Silver:** MLV `DROP` for documented junk only. Critical rows get a notebook quarantine step, because MLVs can't warn or quarantine.
   - **Gold publish:** reconciliation checks (row counts and control totals against the source) run before reports see new data. Turn off Direct Lake automatic updates and reframe the model only after the gates pass.
4. **Ownership.**
   - Four squads of three engineers, each owning about ten sources end to end: ingest, silver, contract and on-call.
   - Each gold subject area has a named business owner who certifies the semantic model (endorsement).
   - Map Fabric domains to these owners.
5. **Operations.** Use Git integration and deployment pipelines between environments. Watch the capacity metrics app for throttling, and keep BI and engineering capacity separate when contention shows.

**When I would choose Databricks instead:**

- Heavy streaming or ML.
- Engineers already fluent in Databricks.
- Many non-Power BI consumers.
- A need for Lakeflow's warn, drop and fail expectations with quarantine, or Unity Catalog ABAC across engines.

Power BI would then read gold through a mirrored Azure Databricks catalog or a SQL warehouse.

**3. Key trade-offs**

| Decision | Upside | Cost |
|---|---|---|
| Fabric | One platform; Direct Lake; capacity billing | Shared-capacity throttling; younger engineering tooling |
| Workspace per access boundary | Clean PII isolation; per-layer deployment | More items, shortcuts and roles |
| One curated lakehouse | MLV lineage in one place | Silver and gold share one item's permissions |
| MLVs | Less code; automatic ordering | No warn mode or UDFs; incremental needs CDF |

#### Follow-up question and quick answer

> **Follow-up:** In year two, data scientists want Databricks for ML on the same data. Was Fabric the wrong call?
>
> **Quick answer:** No, as long as the data stays in open Delta tables. Add Databricks as a consumer of gold through OneLake, checking the supported access path and its identity model, and govern the hand-off with the same contracts. Copy nothing, and don't move the BI estate.

> 🔗 **Go deeper:** [Q750. Choosing the 2027 warehouse for an airline](#sa-m15/h-q750-choosing-the-2027-warehouse-for-an-airline) · [Where to build the medallion](#de-elt-medallion/h-where-to-build-the-medallion) · [Data analytics: Fabric, Databricks or Data Factory?](#azs-chooser/h-data-analytics-fabric-databricks-or-data-factory)


> **Module 17 is complete.** Module 18 (authentication, authorisation and identity protocols, Q851–Q900) comes next; its titles are in [Index Part 4](#sa-index-4/h-module-18-authentication-authorization-identity-protocols-q851-q900).

## Sources

- [Create a self-hosted integration runtime (HA, four nodes, scale out/up, Java prerequisite)](https://learn.microsoft.com/en-us/azure/data-factory/create-self-hosted-integration-runtime)
- [Monitor integration runtime (concurrent jobs limit, node roles, statuses)](https://learn.microsoft.com/en-us/azure/data-factory/monitor-integration-runtime)
- [Data Factory monitoring data reference (IR metrics)](https://learn.microsoft.com/en-us/azure/data-factory/monitor-data-factory-reference)
- [Monitor Data Factory (45-day run data retention)](https://learn.microsoft.com/en-us/azure/data-factory/monitor-data-factory)
- [Copy activity performance and scalability guide](https://learn.microsoft.com/en-us/azure/data-factory/copy-activity-performance)
- [ForEach activity (batchCount default 20, max 50)](https://learn.microsoft.com/en-us/azure/data-factory/control-flow-for-each-activity)
- [Parquet format: using self-hosted IR (Java lookup, heap defaults)](https://learn.microsoft.com/en-us/azure/data-factory/format-parquet)
- [ORC format: using self-hosted IR (Java, VC++ 2010)](https://learn.microsoft.com/en-us/azure/data-factory/format-orc)
- [UserErrorJreNotFound troubleshooting](https://learn.microsoft.com/en-US/troubleshoot/azure/general/error-run-copy-activity-azure)
- [Self-hosted IR auto-update and expiry](https://learn.microsoft.com/en-us/azure/data-factory/self-hosted-integration-runtime-auto-update)
- [Run self-hosted IR in a Windows container](https://learn.microsoft.com/en-us/azure/data-factory/how-to-run-self-hosted-integration-runtime-in-windows-container)
- [Integration runtime concepts and location (auto-resolve rules)](https://learn.microsoft.com/en-us/azure/data-factory/concepts-integration-runtime)
- [Create Azure integration runtime (location, connectVia)](https://learn.microsoft.com/en-us/azure/data-factory/create-azure-integration-runtime)
- [Managed virtual network and managed private endpoints](https://learn.microsoft.com/en-us/azure/data-factory/managed-virtual-network-private-endpoint)
- [Monitor copy activity (effectiveIntegrationRuntime, durationInQueue)](https://learn.microsoft.com/en-us/azure/data-factory/copy-activity-monitoring)
- [Built-in Azure Policy definitions for Data Factory](https://learn.microsoft.com/en-us/azure/data-factory/policy-reference)
- [Integration runtime performance (data flow cluster sizes, TTL)](https://learn.microsoft.com/en-us/azure/data-factory/concepts-integration-runtime-performance)
- [Data flow performance in pipelines (parallel vs sequential, overloading)](https://learn.microsoft.com/en-us/azure/data-factory/concepts-data-flow-performance-pipelines)
- [Mapping data flow performance and tuning guide (start-up 3-5 min, Optimize tab)](https://learn.microsoft.com/en-us/azure/data-factory/concepts-data-flow-performance)
- [Data Flow activity (computeType General, core counts, 8+8 and 10-min TTL)](https://learn.microsoft.com/en-us/azure/data-factory/control-flow-execute-data-flow-activity)
- [Quick re-use announcement and 2022 comments](https://techcommunity.microsoft.com/t5/azure-data-factory/how-to-startup-your-data-flows-execution-in-less-than-5-seconds/ba-p/2267365)
- [Memory Optimized data flows retirement notice (2027-04-01)](https://techcommunity.microsoft.com/t5/azure-data-factory-blog/action-required-switch-from-memory-optimized-data-flows-in-azure/ba-p/4096314)
- [Join transformation (broadcast Auto/Fixed/Off, non-equi joins)](https://learn.microsoft.com/en-us/azure/data-factory/data-flow-join)
- [Optimizing transformations (broadcasting, skew metrics)](https://learn.microsoft.com/en-us/azure/data-factory/concepts-data-flow-performance-transformations)
- [Apache Spark SQL performance tuning (broadcast threshold, AQE)](https://spark.apache.org/docs/latest/sql-performance-tuning.html)
- [Azure update: retiring Memory Optimized data flows in ADF](https://azure.microsoft.com/updates/were-retiring-memory-optimized-data-flows-in-azure-data-factory-use-general-purpose-for-better-performance-at-a-lower-price/)
- [Mapping data flow transforms in Dataflow Gen2 (GA, limitations)](https://learn.microsoft.com/en-us/fabric/data-factory/dataflow-gen2-mapping-data-flows-transforms)
- [Upgrade ADF pipelines with Mapping Data Flows to Fabric](https://learn.microsoft.com/en-us/fabric/data-factory/dataflow-gen2-mapping-data-flows-transforms-upgrade)
- [Create tumbling window triggers](https://learn.microsoft.com/en-us/azure/data-factory/how-to-create-tumbling-window-trigger)
- [Tumbling window trigger dependencies](https://learn.microsoft.com/en-us/azure/data-factory/tumbling-window-trigger-dependency)
- [TumblingWindowTrigger.StartTime: only UTC supported (.NET SDK)](https://learn.microsoft.com/en-us/dotnet/api/microsoft.azure.management.datafactory.models.tumblingwindowtrigger.starttime?view=azure-dotnet)
- [Pipeline execution and triggers: trigger type comparison](https://learn.microsoft.com/en-us/azure/data-factory/concepts-pipeline-execution-triggers)
- [Create schedule triggers: time zones and daylight saving](https://learn.microsoft.com/en-us/azure/data-factory/how-to-create-schedule-trigger)
- [Create storage event triggers](https://learn.microsoft.com/en-us/azure/data-factory/how-to-create-event-trigger)
- [Event Grid delivery and retry](https://learn.microsoft.com/en-us/azure/event-grid/delivery-and-retry)
- [az datafactory trigger-run rerun](https://learn.microsoft.com/en-us/cli/azure/datafactory/trigger-run)
- [Azure Data Factory limits](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/azure-subscription-service-limits#azure-data-factory-limits)
- [Pipelines and activities: pipeline concurrency property](https://learn.microsoft.com/en-us/azure/data-factory/concepts-pipelines-activities)
- [Troubleshoot pipeline orchestration and triggers](https://learn.microsoft.com/en-us/azure/data-factory/pipeline-trigger-troubleshoot-guide)
- [Lookup activity: 5,000 rows and 4 MB](https://learn.microsoft.com/en-us/azure/data-factory/control-flow-lookup-activity)
- [SQL Server max worker threads](https://learn.microsoft.com/en-us/sql/database-engine/configure-windows/configure-the-max-worker-threads-server-configuration-option)
- [Integration Runtimes - Create Or Update REST reference: computeType, coreCount, timeToLive, cleanup](https://learn.microsoft.com/en-us/rest/api/datafactory/integration-runtimes/create-or-update)
- [Fabric vs Azure Data Factory comparison](https://learn.microsoft.com/en-us/fabric/data-factory/compare-fabric-data-factory-and-azure-data-factory)
- [Upgrade planning: ADF to Fabric Data Factory](https://learn.microsoft.com/en-us/fabric/data-factory/upgrade-planning-azure-data-factory)
- [Upgrade your ADF pipelines to Fabric (assessment and known limitations)](https://learn.microsoft.com/en-us/fabric/data-factory/how-to-upgrade-your-azure-data-factory-pipelines-to-fabric-data-factory)
- [Azure Data Factory item (mount) in Fabric](https://learn.microsoft.com/en-us/fabric/data-factory/upgrade-pipelines-azure-data-factory-item)
- [Convert ADF global parameters to variable libraries](https://learn.microsoft.com/en-us/fabric/data-factory/convert-global-parameters-to-variable-libraries)
- [Invoke SSIS Package activity (preview)](https://learn.microsoft.com/en-us/fabric/data-factory/invoke-ssis-package-activity)
- [Invoke pipeline activity](https://learn.microsoft.com/en-us/fabric/data-factory/invoke-pipeline-activity)
- [Fabric managed private endpoints overview](https://learn.microsoft.com/en-us/fabric/security/security-managed-private-endpoints-overview)
- [Workspace outbound access protection overview](https://learn.microsoft.com/en-us/fabric/security/workspace-outbound-access-protection-overview)
- [Workspace outbound access protection for Data Factory](https://learn.microsoft.com/en-us/fabric/security/workspace-outbound-access-protection-data-factory)
- [Enable workspace outbound access protection](https://learn.microsoft.com/en-us/fabric/security/workspace-outbound-access-protection-set-up)
- [Workspace-level private links overview](https://learn.microsoft.com/en-us/fabric/security/security-workspace-level-private-links-overview)
- [Trusted workspace access](https://learn.microsoft.com/en-us/fabric/security/security-trusted-workspace-access)
- [VNet data gateway overview](https://learn.microsoft.com/en-us/data-integration/vnet/overview)
- [Create VNet data gateways](https://learn.microsoft.com/en-us/data-integration/vnet/create-data-gateways)
- [Install an on-premises data gateway](https://learn.microsoft.com/en-us/data-integration/gateway/service-gateway-install)
- [On-premises data gateway clusters and load balancing](https://learn.microsoft.com/en-us/data-integration/gateway/service-gateway-high-availability-clusters)
- [Update an on-premises data gateway](https://learn.microsoft.com/en-us/data-integration/gateway/service-gateway-update)
- [Plan, scale and maintain a business-critical gateway](https://learn.microsoft.com/en-us/data-integration/gateway/plan-scale-maintain)
- [Access on-premises data in Fabric Data Factory](https://learn.microsoft.com/en-us/fabric/data-factory/how-to-access-on-premises-data)
- [DataGateway PowerShell module](https://learn.microsoft.com/en-us/powershell/gateway/overview)
- [What is Workflow Orchestration Manager](https://learn.microsoft.com/en-us/azure/data-factory/concepts-workflow-orchestration-manager)
- [Fabric Apache Airflow job concepts](https://learn.microsoft.com/en-us/fabric/data-factory/apache-airflow-jobs-concepts)
- [Apache Airflow supported versions](https://airflow.apache.org/docs/apache-airflow/stable/installation/supported-versions.html)
- [Upgrading to Airflow 3](https://airflow.apache.org/docs/apache-airflow/stable/installation/upgrading_to_airflow3.html)
- [Lakeflow Jobs triggers](https://learn.microsoft.com/en-us/azure/databricks/jobs/triggers)
- [Fabric capacity throttling and smoothing](https://learn.microsoft.com/en-us/fabric/enterprise/throttling)
- [Enable capacity overage](https://learn.microsoft.com/en-us/fabric/enterprise/enable-capacity-overage)
- [Fabric surge protection](https://learn.microsoft.com/en-us/fabric/enterprise/surge-protection)
- [On-demand billing for Apache Spark](https://learn.microsoft.com/en-us/fabric/data-engineering/autoscale-billing-for-spark-overview)
- [On-demand billing overview (preview)](https://learn.microsoft.com/en-us/fabric/enterprise/on-demand-billing)
- [Fabric: Configure on-demand billing for Spark](https://learn.microsoft.com/en-us/fabric/data-engineering/configure-autoscale-billing)
- [Fabric: Apache Spark billing and utilization](https://learn.microsoft.com/en-us/fabric/data-engineering/billing-capacity-management-for-spark)
- [Fabric: Spark concurrency limits and queueing](https://learn.microsoft.com/en-us/fabric/data-engineering/spark-job-concurrency-and-queueing)
- [Fabric: Spark job admission](https://learn.microsoft.com/en-us/fabric/data-engineering/job-admission-management)
- [Fabric: Mirroring overview and retention for mirrored data](https://learn.microsoft.com/en-us/fabric/mirroring/overview)
- [Fabric: Mirroring public REST API (retentionInDays, change data feed)](https://learn.microsoft.com/en-us/fabric/mirroring/mirrored-database-rest-api)
- [Fabric: Extended capabilities in mirroring](https://learn.microsoft.com/en-us/fabric/mirroring/extended-capabilities)
- [Fabric: Delta change data feed in mirroring](https://learn.microsoft.com/en-us/fabric/mirroring/extended-capabilities-delta-change-data-feed)
- [Delta Lake: change data feed](https://docs.delta.io/latest/delta-change-data-feed.html)
- [Fabric: OneLake shortcuts (including caching)](https://learn.microsoft.com/en-us/fabric/onelake/onelake-shortcuts)
- [Fabric: OneLake shortcut security](https://learn.microsoft.com/en-us/fabric/onelake/onelake-shortcut-security)
- [Fabric: Create an ADLS Gen2 shortcut](https://learn.microsoft.com/en-us/fabric/onelake/create-adls-shortcut)
- [Fabric: OneLake security roles, permissions and scopes](https://learn.microsoft.com/en-us/fabric/onelake/security/data-access-control-model)
- [Fabric: Create an Amazon S3 shortcut](https://learn.microsoft.com/en-us/fabric/onelake/create-s3-shortcut)
- [Fabric: Optimize Delta tables with V-Order](https://learn.microsoft.com/en-us/fabric/data-engineering/delta-optimization-and-v-order)
- [Fabric: Cross-workload table maintenance and optimization](https://learn.microsoft.com/en-us/fabric/fundamentals/table-maintenance-optimization)
- [Fabric: Understand Direct Lake query performance](https://learn.microsoft.com/en-us/fabric/fundamentals/direct-lake-understand-storage)
- [Fabric: Direct Lake overview and guardrails](https://learn.microsoft.com/en-us/fabric/fundamentals/direct-lake-overview)
- [Fabric: Delta Lake table format interoperability](https://learn.microsoft.com/en-us/fabric/fundamentals/delta-lake-interoperability)
- [Azure Databricks: Deletion vectors](https://learn.microsoft.com/en-us/azure/databricks/delta/deletion-vectors)
- [Azure Databricks: Control data file size](https://learn.microsoft.com/en-us/azure/databricks/delta/tune-file-size)
- [Row-level concurrency and write conflicts (Azure Databricks)](https://learn.microsoft.com/en-us/azure/databricks/optimizations/isolation/row-level-concurrency)
- [Delta Lake table streaming reads and writes, foreachBatch and idempotent writes](https://learn.microsoft.com/en-us/azure/databricks/structured-streaming/delta-lake)
- [Use liquid clustering for tables](https://learn.microsoft.com/en-us/azure/databricks/tables/clustering)
- [Convert a partitioned table to liquid clustering](https://learn.microsoft.com/en-us/azure/databricks/tables/convert-to-liquid-clustering)
- [Use automatic liquid clustering](https://learn.microsoft.com/en-us/azure/databricks/tables/automatic-liquid-clustering)
- [When to partition tables on Azure Databricks](https://learn.microsoft.com/en-us/azure/databricks/tables/partitions)
- [Data skipping and Z-ordering](https://learn.microsoft.com/en-us/azure/databricks/tables/data-skipping)
- [VACUUM, LITE and FULL modes](https://learn.microsoft.com/en-us/azure/databricks/sql/language-manual/delta-vacuum)
- [Work with table history, OPTIMIZE operation metrics](https://learn.microsoft.com/en-us/azure/databricks/tables/history)
- [Predictive optimization for Unity Catalog managed tables](https://learn.microsoft.com/en-us/azure/databricks/optimizations/predictive-optimization)
- [Predictive optimization system table reference](https://learn.microsoft.com/en-us/azure/databricks/admin/system-tables/predictive-optimization)
- [Convert external tables to Unity Catalog managed tables (SET MANAGED)](https://learn.microsoft.com/en-us/azure/databricks/tables/convert-to-managed)
- [INFORMATION_SCHEMA.TABLES](https://learn.microsoft.com/en-us/azure/databricks/sql/language-manual/information-schema/tables)
- [Query history system table reference](https://learn.microsoft.com/en-us/azure/databricks/admin/system-tables/query-history)
- [Query profile](https://learn.microsoft.com/en-us/azure/databricks/sql/user/queries/query-profile)
- [Drop a Delta Lake table feature and downgrade table protocol](https://learn.microsoft.com/en-us/azure/databricks/tables/features/drop-feature)
- [Delta Lake feature compatibility and protocols](https://learn.microsoft.com/en-us/azure/databricks/tables/features/feature-compatibility)
- [Read Delta Lake tables with Iceberg clients (UniForm)](https://learn.microsoft.com/en-us/azure/databricks/delta/iceberg-reads)
- [Managed tables with Apache Iceberg v3](https://learn.microsoft.com/en-us/azure/databricks/iceberg/iceberg-v3)
- [Delta Lake protocol (clustering, rowTracking, domainMetadata, v2Checkpoint)](https://github.com/delta-io/delta/blob/master/PROTOCOL.md)
- [Delta Standalone (deprecated)](https://docs.delta.io/latest/delta-standalone.html)
- [Deletion vectors in Databricks](https://learn.microsoft.com/en-us/azure/databricks/tables/features/deletion-vectors)
- [Remove unused data files with vacuum](https://learn.microsoft.com/en-us/azure/databricks/tables/operations/vacuum)
- [Databricks Runtime 18.0 release notes](https://learn.microsoft.com/en-us/azure/databricks/release-notes/runtime/18.0)
- [Clone a table (deep clone archiving)](https://learn.microsoft.com/en-us/azure/databricks/tables/operations/clone)
- [Delta Lake streaming (delta.io)](https://docs.delta.io/latest/delta-streaming.html)
- [Change data feed](https://learn.microsoft.com/en-us/azure/databricks/tables/features/change-data-feed)
- [Adaptive query execution (Azure Databricks)](https://learn.microsoft.com/en-us/azure/databricks/optimizations/aqe)
- [Hints (Databricks SQL)](https://learn.microsoft.com/en-us/azure/databricks/sql/language-manual/sql-ref-syntax-qry-select-hints)
- [Work with joins on Azure Databricks](https://learn.microsoft.com/en-us/azure/databricks/transform/join)
- [Azure Databricks: constraints (PK, FK and UNIQUE are informational)](https://learn.microsoft.com/en-us/azure/databricks/tables/constraints)
- [Azure Databricks: AUTO CDC APIs (SCD Type 1 and 2, track history)](https://learn.microsoft.com/en-us/azure/databricks/ldp/cdc)
- [Azure Databricks: What is Photon?](https://learn.microsoft.com/en-us/azure/databricks/compute/photon)
- [Azure Databricks: serverless compute limitations](https://learn.microsoft.com/en-us/azure/databricks/compute/serverless/limitations)
- [Azure Databricks: run Lakeflow Jobs on serverless compute](https://learn.microsoft.com/en-us/azure/databricks/jobs/run-serverless-jobs)
- [Azure Databricks: performance modes for serverless jobs and pipelines](https://learn.microsoft.com/en-us/azure/databricks/compute/serverless/performance-modes)
- [Azure Databricks: streaming on serverless compute](https://learn.microsoft.com/en-us/azure/databricks/compute/serverless/streaming)
- [Azure Databricks: Python scalar UDFs (serverless sandbox memory limit)](https://learn.microsoft.com/en-us/azure/databricks/udf/python)
- [Azure Databricks: serverless compute plane networking and NCCs](https://learn.microsoft.com/en-us/azure/databricks/security/network/serverless-network-security/)
- [Azure Databricks: private connectivity to Azure resources (NCC limits)](https://learn.microsoft.com/en-us/azure/databricks/security/network/serverless-network-security/serverless-private-link)
- [Azure Databricks: private network gateway](https://learn.microsoft.com/en-us/azure/databricks/security/network/serverless-network-security/private-network-gateway)
- [Azure Databricks: on-premises via a Private Link service](https://learn.microsoft.com/en-us/azure/databricks/security/network/onprem/private-link-service)
- [Azure Databricks: on-premises via a private network gateway](https://learn.microsoft.com/en-us/azure/databricks/security/network/onprem/private-gateway)
- [Azure Databricks: private connectivity to resources in your VNet](https://learn.microsoft.com/en-us/azure/databricks/security/network/serverless-network-security/pl-to-internal-network)
- [Azure Databricks: firewall configuration for serverless access](https://learn.microsoft.com/en-us/azure/databricks/security/network/serverless-network-security/serverless-firewall-config)
- [Azure Databricks: what is serverless egress control?](https://learn.microsoft.com/en-us/azure/databricks/security/network/serverless-network-security/network-policies)
- [Azure Databricks: manage network policies and denial logs](https://learn.microsoft.com/en-us/azure/databricks/security/network/serverless-network-security/manage-network-policies)
- [Azure Databricks: Spark Declarative Pipelines on Lakeflow](https://learn.microsoft.com/en-us/azure/databricks/ldp/)
- [Azure Databricks: what happened to DLT?](https://learn.microsoft.com/en-us/azure/databricks/ldp/concepts/where-is-dlt)
- [Azure Databricks: pipeline expectations](https://learn.microsoft.com/en-us/azure/databricks/ldp/expectations)
- [Azure Databricks: configure pipelines and product editions](https://learn.microsoft.com/en-us/azure/databricks/ldp/configure-pipeline)
- [Apache Spark: Spark Declarative Pipelines programming guide](https://spark.apache.org/docs/latest/declarative-pipelines-programming-guide.html)
- [Apache Spark: 4.1.0 release notes](https://spark.apache.org/releases/spark-release-4.1.0.html)
- [Apache Spark: 4.3.0 release notes](https://spark.apache.org/releases/spark-release-4-3-0.html)
- [dbt: Databricks configurations](https://docs.getdbt.com/reference/resource-configs/databricks-configs)
- [Azure Databricks: Databricks Runtime release notes and versions](https://learn.microsoft.com/en-us/azure/databricks/release-notes/runtime/)
- [Azure Databricks: Databricks Runtime 18 LTS](https://learn.microsoft.com/en-us/azure/databricks/release-notes/runtime/18)
- [Azure Databricks: ANSI compliance in Databricks Runtime](https://learn.microsoft.com/en-us/azure/databricks/sql/language-manual/sql-ref-ansi-compliance)
- [Azure Databricks: ANSI_MODE in Databricks SQL](https://learn.microsoft.com/en-us/azure/databricks/sql/language-manual/parameters/ansi_mode)
- [Microsoft Fabric: Apache Spark runtimes](https://learn.microsoft.com/en-us/fabric/data-engineering/runtime)
- [Microsoft Fabric: Runtime 2.0](https://learn.microsoft.com/en-us/fabric/data-engineering/runtime-2-0)
- [Microsoft Fabric: migrate from Runtime 1.3 to Runtime 2.0](https://learn.microsoft.com/en-us/fabric/data-engineering/runtime-2-0-migration-guide)
- [Apache Spark: SQL migration guide (3.5 to 4.0)](https://spark.apache.org/docs/latest/sql-migration-guide.html)
- [Apache Spark: ANSI compliance](https://spark.apache.org/docs/latest/sql-ref-ansi-compliance.html)
- [Unity Catalog managed tables (path access, open APIs, credential vending)](https://learn.microsoft.com/en-us/azure/databricks/tables/managed)
- [Managed storage locations and __unitystorage paths](https://learn.microsoft.com/en-us/azure/databricks/connect/unity-catalog/cloud-storage/managed-storage)
- [Catalog commits](https://learn.microsoft.com/en-us/azure/databricks/tables/features/catalog-commits)
- [What's coming: catalog commits upgrade, OpenSharing token changes](https://learn.microsoft.com/en-us/azure/databricks/release-notes/whats-coming)
- [Compatibility Mode](https://learn.microsoft.com/en-us/azure/databricks/external-access/compatibility-mode)
- [What is OpenSharing (formerly Delta Sharing)](https://learn.microsoft.com/en-us/azure/databricks/opensharing/)
- [Fabric mirrored Azure Databricks catalog](https://learn.microsoft.com/en-us/fabric/mirroring/azure-databricks)
- [Fabric mirrored Azure Databricks catalog limitations](https://learn.microsoft.com/en-us/fabric/mirroring/azure-databricks-limitations)
- [Fabric mirrored Azure Databricks catalog tutorial (prerequisites, firewall, workspace identity)](https://learn.microsoft.com/en-us/fabric/mirroring/azure-databricks-tutorial)
- [SQL Server CDC overview (cleanup defaults, two capture instances, schema changes, validity interval)](https://learn.microsoft.com/en-us/sql/relational-databases/track-changes/about-change-data-capture-sql-server)
- [Administer and monitor CDC (cleanup job low watermark)](https://learn.microsoft.com/en-us/sql/relational-databases/track-changes/administer-and-monitor-change-data-capture-sql-server)
- [sys.sp_cdc_change_job (retention, restart required)](https://learn.microsoft.com/en-us/sql/relational-databases/system-stored-procedures/sys-sp-cdc-change-job-transact-sql)
- [sys.sp_cdc_enable_table (captured column list, capture instance)](https://learn.microsoft.com/en-us/sql/relational-databases/system-stored-procedures/sys-sp-cdc-enable-table-transact-sql)
- [Debezium SQL Server connector (snapshot modes, schema evolution, source fields, column masking, metrics)](https://debezium.io/documentation/reference/stable/connectors/sqlserver.html)
- [Debezium signalling (execute-snapshot, additional-conditions)](https://debezium.io/documentation/reference/stable/configuration/signalling.html)
- [Debezium Server (Event Hubs sink partition routing)](https://debezium.io/documentation/reference/stable/operations/debezium-server.html)
- [Delta MERGE (single source match, WHEN MATCHED conditions)](https://learn.microsoft.com/en-us/azure/databricks/delta/merge)
- [Update table schemas with schema evolution (MERGE WITH SCHEMA EVOLUTION)](https://learn.microsoft.com/en-us/azure/databricks/tables/update-schema)
- [Shallow clone for Unity Catalog tables (VACUUM keeps clone-referenced files)](https://learn.microsoft.com/en-us/azure/databricks/tables/operations/clone-unity-catalog)
- [Event Hubs features (retention, events can't be explicitly deleted)](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-features)
- [Event Hubs quotas (maximum retention per tier)](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-quotas)
- [Fabric mirroring for SQL Server](https://learn.microsoft.com/en-us/fabric/mirroring/sql-server)
- [CDC in Copy job](https://learn.microsoft.com/en-us/fabric/data-factory/cdc-copy-job)
- [What is Copy job](https://learn.microsoft.com/en-us/fabric/data-factory/what-is-copy-job)
- [Copy job connectors and CDC replication](https://learn.microsoft.com/en-us/fabric/data-factory/copy-job-connectors)
- [Eventstream SQL Server CDC source](https://learn.microsoft.com/en-us/fabric/real-time-intelligence/event-streams/add-source-sql-server-change-data-capture)
- [DeltaFlow output transformation (preview)](https://learn.microsoft.com/en-us/fabric/real-time-intelligence/event-streams/delta-flow-output-transformation)
- [Delta table properties (setTransactionRetentionDuration)](https://learn.microsoft.com/en-us/azure/databricks/delta/table-properties)
- [Structured Streaming checkpoints and allowed query changes](https://learn.microsoft.com/en-us/azure/databricks/structured-streaming/checkpoints)
- [Spark Kafka integration (startingOffsets)](https://spark.apache.org/docs/latest/streaming/structured-streaming-kafka-integration.html)
- [Watermarks in Structured Streaming](https://learn.microsoft.com/en-us/azure/databricks/structured-streaming/watermarks)
- [Deduplicate streaming records](https://learn.microsoft.com/en-us/azure/databricks/structured-streaming/deduplication)
- [transformWithState, TTL and RocksDB](https://learn.microsoft.com/en-us/azure/databricks/stateful-applications/)
- [Auto Loader schema inference and evolution](https://learn.microsoft.com/en-us/azure/databricks/ingestion/cloud-object-storage/auto-loader/schema)
- [Unity Catalog ABAC overview](https://learn.microsoft.com/en-us/azure/databricks/data-governance/unity-catalog/abac/)
- [ABAC policy evaluation and runtime behaviour](https://learn.microsoft.com/en-us/azure/databricks/data-governance/unity-catalog/abac/policy-evaluation)
- [ABAC requirements, quotas and limitations](https://learn.microsoft.com/en-us/azure/databricks/data-governance/unity-catalog/abac/requirements)
- [ABAC vs table-level row filters and column masks](https://learn.microsoft.com/en-us/azure/databricks/data-governance/unity-catalog/abac/abac-vs-rls-cm)
- [Azure Databricks release notes, April 2026 (ABAC GA, governed tags GA)](https://learn.microsoft.com/en-us/azure/databricks/release-notes/product/2026/april)
- [Delete records from Delta Lake tables (GDPR)](https://learn.microsoft.com/en-us/azure/databricks/ldp/gdpr)
- [Soft delete for blobs](https://learn.microsoft.com/en-us/azure/storage/blobs/soft-delete-blob-overview)
- [OneLake security for SQL analytics endpoints](https://learn.microsoft.com/en-us/fabric/onelake/security/sql-analytics-endpoint-onelake-security)
- [Integrate Direct Lake security](https://learn.microsoft.com/en-us/fabric/fundamentals/direct-lake-security-integration)
- [OneLake security GA (Fabric Updates Blog)](https://community.fabric.microsoft.com/t5/Fabric-Updates-Blog/OneLake-security-Generally-Available/ba-p/5176756)
- [Learn about Microsoft Purview Unified Catalog (retirement notice)](https://learn.microsoft.com/en-us/purview/unified-catalog)
- [A next step in the evolution of the Microsoft data governance strategy](https://techcommunity.microsoft.com/blog/microsoft-security-blog/a-next-step-in-the-evolution-of-the-microsoft-data-governance-strategy/4572227)
- [Get started with DLP for Fabric and Power BI](https://learn.microsoft.com/en-us/purview/dlp-powerbi-get-started)
- [Governance and compliance in Microsoft Fabric](https://learn.microsoft.com/en-us/fabric/governance/governance-compliance-overview)
- [Azure Databricks release notes, April 2026 (ABAC GA)](https://learn.microsoft.com/en-in/Azure/databricks/release-notes/product/2026/april)
- [ABAC, governed tags and data classification GA (Databricks blog)](https://www.databricks.com/blog/abac-row-filtering-and-column-masking-policies-governed-tags-and-data-classification-are-now)
- [Expectation recommendations and advanced patterns](https://learn.microsoft.com/en-us/azure/databricks/ldp/expectation-patterns)
- [Pipeline event log](https://learn.microsoft.com/en-us/azure/databricks/ldp/monitor-event-logs)
- [Overview of materialized lake views](https://learn.microsoft.com/en-us/fabric/data-engineering/materialized-lake-views/overview-materialized-lake-view)
- [Spark SQL reference for materialized lake views](https://learn.microsoft.com/en-us/fabric/data-engineering/materialized-lake-views/create-materialized-lake-view)
- [Materialized lake views GA (Fabric Updates Blog)](https://community.fabric.microsoft.com/t5/Fabric-Updates-Blog/Materialized-Lake-Views-in-Microsoft-Fabric-Generally-Available/ba-p/5172223)
- [Lakehouse schemas](https://learn.microsoft.com/en-us/fabric/data-engineering/lakehouse-schemas)
- [Implement medallion lakehouse architecture in Fabric](https://learn.microsoft.com/en-us/fabric/onelake/onelake-medallion-lakehouse-architecture)
