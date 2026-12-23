---
title: Module 17 answers · Data Engineering and Lakehouse Pipelines (Q801–Q850)
track: Solution Architect Interview Encyclopedia
date: 2026-12-11
summary: Full architecture answers to the Module 17 scenarios. They are about running data pipelines that stay correct at large size. Topics: Azure Data Factory integration runtimes, Mapping Data Flows and tumbling windows, the move to Fabric Data Factory and its capacity model, OneLake shortcuts and mirroring, Delta Lake concurrency, file layout, liquid clustering, deletion vectors and VACUUM, Spark on Databricks and Fabric, change data capture and streaming, and governance, erasure and quality gates. Each answer gives the root cause, the production fix, the trade-offs and a follow-up from a strict senior interviewer.
---

This page answers 50 interview cases about data pipelines and lakehouses. It covers Azure Data Factory, Fabric, Delta Lake and Databricks, where hidden limits and defaults often cause the trouble.

## Learning objectives

After reading this page, you'll be able to:

- Find the real bottleneck in copy, data flow and capacity problems
- Plan moves from Data Factory to Fabric and check what is missing
- Keep Delta tables healthy with clustering, compaction and clean-up
- Run Spark and streaming jobs that handle skew, state and changes safely
- Protect, delete and check the quality of data in every layer

## In short

This page has the full answers to Module 17 of the [Solution Architect Interview Encyclopedia](#sa-index-4). The questions ask you to run data pipelines that stay correct at large size:

- Data Factory runtimes, data flows, triggers and concurrency (work at the same time).
- The move to Fabric Data Factory, OneLake and capacity.
- How Delta Lake works inside.
- Databricks and Spark at large size.
- CDC (change data capture), Debezium and streaming.
- Governance, security and medallion design (bronze, silver and gold layers).

**All 50 answers are here: Q801–Q850.** The next module is in [Module 18 answers](#sa-m18). The titles are also listed in [Index Part 4](#sa-index-4/h-module-17-data-engineering-etl-lakehouse-pipelines-q801-q850).

Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid).

[Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns), [Module 6 answers](#sa-m06) (messaging and event streaming).

[Module 7 answers](#sa-m07) (GenAI, LLMs and RAG), [Module 8 answers](#sa-m08) (AI agents and Responsible AI), [Module 9 answers](#sa-m09) (.NET runtime and concurrency).

[Module 10 answers](#sa-m10) (.NET web APIs and data access), [Module 11 answers](#sa-m11) (caching and distributed state), [Module 12 answers](#sa-m12) (Azure SQL and SQL Server).

[Module 13 answers](#sa-m13) (PostgreSQL at scale), [Module 14 answers](#sa-m14) (NoSQL and globally distributed databases), [Module 15 answers](#sa-m15) (cloud data warehouses, Snowflake and analytics).

[Module 16 answers](#sa-m16) (vector databases and hybrid search).

We checked product behaviour, defaults, limits, versions and retirement dates in December 2026. We used Microsoft Learn and the documents for Azure Databricks, Delta Lake, Apache Spark and Debezium. The pages we used are listed under Sources.

- Some scenarios assume something the documents do not confirm. The answer says so.
- Anything we could not confirm is marked "check the current docs".
- SQL, JSON, Python or shell snippets marked "shape only" show the idea. They are not tested scripts.
- Times and data sizes that are not in a scenario are illustrative.
- We give no prices.
- All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening. The hidden limit or link between parts. How to prove it with a metric, log or query. |
| **2. Production architectural fix** | First reduce the harm. Then make the lasting fix. Then add a guardrail (a check that stops it coming back). It gives the exact Azure settings, and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs, and when you would choose something else. |
| **Follow-up** | The next question from a strict senior interviewer, with a 2–3 sentence answer. |

> **Interview tip:** Say your answer out loud before you read ours. Spend 30 seconds on the root cause and how you would prove it. Spend two minutes on the fix, in order. Spend 30 seconds on trade-offs. Interviewers notice if you ask for a bigger SKU (size tier) before you name the real limit.

## Azure Data Factory: integration runtimes, Mapping Data Flows, tumbling windows and concurrency (Q801–Q810)

**Azure Data Factory** moves and transforms data on a schedule. These cases show where its machines, clusters, regions and time windows cause surprises.

### Q801. Saturated four-core self-hosted IR

> **Scenario.** A building society copies 40 on-premises SQL Server databases nightly through one self-hosted integration runtime (copy agent) on a four-core VM. After adding a branch ledger source, copies queue for hours at 100% CPU and the 06:00 regulator extract is late. What is full? How do you add machines and remove the single point of failure?

> **The idea:** A **self-hosted integration runtime** does the copy work on your own machine. When it's full, add nodes and check the job limits.

#### Architectural answer

**1. Root cause / core challenge**

The self-hosted IR (SHIR) is the program that does the copy. It does not just pass data on. For every copy, the node (the machine) uses its own CPU to read, convert, serialise (turn into file bytes) and upload.

Four cores and 8 GB is the *recommended minimum* from Microsoft. This machine now carries 40 databases plus a heavy new source.

Two limits affect each other:

- **The concurrent jobs limit** (how many jobs may run at once). Each node gets a default limit, based on its cores and RAM. Extra jobs wait in the IR queue.
- **CPU.** The branch-ledger copies probably read in parallel (`parallelCopies` or partitioned source reads). So one copy runs many threads. The node reaches 100% CPU *before* it reaches its job limit. So every job becomes slower and the queue grows.

A SHIR cannot give one job priority over another. So the 06:00 extract waits behind the jobs that arrived first.

There is only one node. So one patch, hibernation or expired version stops all the night's work.

**How to prove it:**

- Look at these Azure Monitor metrics for each node: `IntegrationRuntimeCpuPercentage`, `IntegrationRuntimeAvailableMemory`, `IntegrationRuntimeQueueLength` and `IntegrationRuntimeAverageTaskPickupDelay` (shown as "queue duration").
- The node view shows "Concurrent Jobs (Running/Limit)".
- Open the output of each copy. `durationInQueue.integrationRuntimeQueue` and the queue stage in `executionDetails` show how long the extract waited. Compare that with how long it really ran.
- Compare one week before the branch-ledger change with one week after.

**2. Production architectural fix**

1. **Protect tomorrow's 06:00 run first.**
   - Start the regulatory extract before the branch-ledger loads.
   - Set a low ForEach `batchCount` for the branch ledger, for example 4. The default is 20 and the maximum is 50.
   - Lower its `parallelCopies`.
   - Do *not* raise the concurrent jobs limit. Microsoft Learn says to raise it only when CPU and memory are not fully used. Here the CPU is at 100%.
2. **Add machines and remove the single point of failure.**
   - Add nodes to the same logical SHIR, up to the **four-node maximum**.
   - Put each node on a different host and patch them at different times. Make each much bigger than the minimum (8 cores is illustrative).
   - Turn on "Remote access to intranet" on the first node before you register the others.
   - The IR's job limit becomes the sum of the node limits. All nodes work at the same time (active-active). One of them hands out the work (dispatcher).
   - With several nodes, auto-update updates one node at a time. So updates cause no downtime.
   - Keep linked-service (connection) credentials in Key Vault. Then the nodes can never end up with different copies of them.
3. **Separate the heavy source.** You cannot send a SHIR job to one chosen node. So to separate the work you need **separate IRs**:
   - `shir-ledger` on its own VMs for the branch ledger.
   - `shir-core` for the other 40 databases and the regulatory extract.
   - You can install only one SHIR on a machine. So each IR needs its own VMs.
4. **Plan the order by time.**
   - Run the regulatory extract from its own trigger, with spare time, for example at 04:30.
   - Start the branch-ledger loads only after the extract succeeds. Or stop them at a fixed cut-off time.
5. **Guardrails.**
   - Alert when CPU is above 80% for 15 minutes, when queue duration is above zero for 10 minutes, or when fewer than 2 nodes are available.
   - Alert if the extract has not finished by 05:30. Load-test every new source.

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
| More nodes in one IR | High availability and more throughput, with one name to manage | Only up to four nodes. More Windows VMs to patch and license |
| A separate IR for the ledger | The heavy source cannot take resources from the regulatory extract | Two IRs to monitor and update |
| Only a bigger VM | Quick | Still a single point of failure |
| Ordering jobs by schedule | No extra spend | Breaks easily if data keeps growing |

If a source keeps growing, move less data before you buy more nodes. Use incremental or CDC extraction (read only what changed).

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise the concurrent jobs limit to 40, so that nothing waits?
>
> **Quick answer:** The node is short of CPU. The job limit is not the problem. More jobs at once would add CPU switching work and more load on the source databases, and every copy would become slower. Microsoft Learn keeps that setting for nodes that have spare CPU and memory but still have activities timing out.

> 🔗 **Go deeper:** [Integration runtimes: Azure, Self-Hosted and Managed VNet](#de-adf-orchestration/h-integration-runtimes-azure-self-hosted-and-managed-vnet) · [Hard boundaries and costs](#de-adf-orchestration/h-hard-boundaries-and-costs)

### Q802. Parquet sink exposes missing Java on hosts

> **Scenario.** A delivery company changes its on-premises copy output from CSV to Parquet in ADLS Gen2. Every copy through its self-hosted integration runtime now fails, while the same pipeline works on the Azure IR for cloud sources. Which hidden software need on the machine did this expose, and how do you build machines so it never returns?

> **The idea:** Your own runtime machine writes the output files, so it needs the right software. Some file formats need Java.

#### Architectural answer

**1. Root cause / core challenge**

With a self-hosted IR, the IR machine creates the output file. CSV needs nothing extra. But to write Parquet or ORC files, the **machine needs a Java runtime**.

The Azure IR works because Microsoft manages those machines. CSV output never needed Java, so nobody noticed it was missing.

How the IR finds Java:

- First it looks in the registry key `SOFTWARE\JavaSoft\Java Runtime Environment\{Current Version}\JavaHome` for a JRE.
- If it finds none there, it reads the system variable `JAVA_HOME` for OpenJDK.
- The 64-bit IR needs a **64-bit** Java.
- ORC also needs the Microsoft Visual C++ 2010 Redistributable.

**The documents disagree on the Java version.**

- The SHIR prerequisites page now asks for a Java 11 runtime (Microsoft Build of OpenJDK 11 or Eclipse Temurin 11). `JAVA_HOME` must point to the JDK folder, and `bin` must be on `PATH`.
- The Parquet format page still lists 64-bit JRE 8, JDK 23 (with `bin` and `bin\server` on `PATH`), or OpenJDK on IR 3.13 or later.

Choose one supported 64-bit build. Test it and keep that exact version.

**The second problem.** After you install Java, the JVM heap (Java's working memory) has a default minimum of 64 MB and a **maximum of 1 GB**. Tables with many columns then fail with `java.lang.OutOfMemoryError: Java heap space`.

**How to prove it:**

- The copy error says that a JRE is missing. Microsoft Learn calls it `UserErrorJreNotFound`.
- On *every* node, check `JAVA_HOME` and check that `jvm.dll` exists. A job can run on any node. So one node without Java causes failures that seem random.

**2. Production architectural fix**

1. **Get it working tonight.**
   - Install the chosen 64-bit OpenJDK on every node. Set `JAVA_HOME` for the whole machine.
   - Restart the IR service (`dmgcmd -Restart`) and run one table again.
2. **Choose the heap size on purpose.**
   - Set `_JAVA_OPTIONS` for the whole machine. The Microsoft Learn example is `-Xms256m -Xmx16g`.
   - Plan the heap against the machine's RAM and the node's concurrent jobs limit. Then load-test the widest table.
3. **Build one standard machine image (golden image).**
   - Build it with Azure VM Image Builder or Packer.
   - Include these items:
     a fixed IR installer (MSI) version and a fixed JDK version,
     the VC++ 2010 redistributable if you write ORC,
     the environment variables and a power plan with no hibernate,
     and proxy and firewall settings.
   - End the image build with a simple test (smoke test).
4. **Register new machines with code.**
   - At first start, a script reads the IR authentication key from Key Vault. It uses the VM's managed identity (an Azure login with no password).
   - It runs `dmgcmd -RegisterNewNode` and `-EnableRemoteAccess` to join the high availability (HA) cluster.
   - Keep linked-service secrets in Key Vault, so a new node needs no copying of credentials. Define the VMs in Bicep.
5. **Replace nodes. Do not patch them.**
   - Four nodes is the maximum, so run two or three. That leaves space to add a node from the new image before you remove an old one.
6. **Choose an update policy.**
   - ADF releases a new IR version about once a month. Auto-update installs a stable version every three months. You choose the time of day, and the service chooses the date.
   - Each version expires after **one year**. You get a warning 90 days before. An expired IR shows as offline.
   - Auto-update never updates Java. So Java security updates are still your job, through the image.
7. **Watch for machines that change over time (drift).** Every night, run a small test pipeline that writes a one-row Parquet file through each SHIR. You can also check on-premises machines with Azure Machine Configuration through Azure Arc (check the current docs).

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
| Golden image, and replace machines | No machine is set up in its own special way. Fast rebuild | You must own an image pipeline. You rebuild for every Java security flaw (CVE) |
| Auto-update on | Never expires. No downtime with several nodes | The version changes without you, about every three months |
| Fixed version, updated by hand | You control changes | The one-year expiry becomes your deadline |
| Windows container | The build is the same every time | Microsoft Learn lists no auto-update, no HTTP proxy and no node TLS in containers |

#### Follow-up question and quick answer

> **Follow-up:** Could you avoid installing Java on the machines at all?
>
> **Quick answer:** Yes. Use the SHIR to write delimited text files into a raw zone. Then convert them to Parquet with a second Copy on the Azure IR, or with Spark, so Java runs on machines that Microsoft manages. The price is an extra step, extra storage, and weaker data types in CSV for decimals and timestamps.

> 🔗 **Go deeper:** [Q40. Trusted Launch golden image pipeline rebuild](#sa-m01/h-q40-trusted-launch-golden-image-pipeline-rebuild) · [Integration runtimes: Azure, Self-Hosted and Managed VNet](#de-adf-orchestration/h-integration-runtimes-azure-self-hosted-and-managed-vnet) · [Production checklist](#de-adf-orchestration/h-production-checklist)

### Q803. Auto-resolve IR running outside UK South

> **Scenario.** A UK health scheduling software company promises to keep appointment data in the UK. Monitoring shows that a copy between two UK South stores ran on a runtime in another region. How does the auto-resolve Azure IR choose where to run? How do you fix, enforce and prove data location for every pipeline?

> **The idea:** An auto-resolve runtime picks a region for you. If data must stay in a country, choose the region yourself and check the runs.

#### Architectural answer

**1. Root cause / core challenge**

"Auto-resolve" means Azure picks the region for you, as well as it can. It does not guarantee where data stays. Microsoft Learn describes the rules like this:

- **Copy.** The service tries to find the region of the **sink** (the destination). It uses the IR in that region if there is one. If not, it uses the closest one in the same geography. If it **cannot find** the sink region, it uses the IR in the **factory's region**.
- **Lookup, GetMetadata, Delete, external dispatch and authoring** (test connection, browse and data preview) run in the factory's region.
- **Data Flow** on auto-resolve runs in the factory's region.
- **Managed VNet with auto-resolve** runs in the factory's region. A managed virtual network is supported **only in the factory's region**.

So this factory is almost certainly outside the UK (for example West Europe). And the service could not find the sink region for this store.

Even when it finds the region, it may choose UK West as the "closest in the same geography". That is still in the UK, but write it into the customer contract.

The factory's metadata is stored only in the factory's region. Assume run history is there too, including activity inputs and outputs. Lookup outputs can contain rows of data.

**How to prove it:**

- The copy output has `effectiveIntegrationRuntime` in the form `IR name (region)`, for example `DefaultIntegrationRuntime (West Europe)`.
- The sink entry in `executionDetails` shows the region that was found.
- ADF keeps run data for only 45 days. So send diagnostic logs to Log Analytics before you try to report on a whole year.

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

1. **Fix the compute location now.**
   - Create an Azure IR with `Location` set to UK South.
   - Point **every** linked service to it with `connectVia`, for both source and sink. Microsoft Learn's own UK South example does this.
   - Set `integrationRuntime` on every Execute Data Flow activity to a UK South IR.
   - Lookup and GetMetadata run on the IR of their linked service. So fixing the linked services fixes them too.
2. **Move the factory into UK South.**
   - Authoring actions and metadata stay with the factory. A managed VNet IR cannot run outside the factory's region.
   - Deploy again from Git or the ARM template into a new UK South factory. Then remove the old one (check the current move guidance).
3. **Use private network paths.**
   - Use a managed VNet Azure IR, which is now in UK South with the factory.
   - Connect to the stores through managed private endpoints that the store owners approve. Then turn off public network access on the stores.
   - Microsoft Learn notes that an ADF managed VNet leaves all outbound ports open. So you need another control to stop data being sent out.
4. **Make the rule impossible to break.**
   - **A check in the build (CI gate) on the published ARM template.** Fail the build if any linked service has no `connectVia`. Fail it if any Managed IR has location `AutoResolve` or anything other than UK South. Fail it if a data flow activity has no IR.
   - **Built-in Azure Policy rules:** a list of allowed linked-service types, "public network access should be disabled" and "should use private link". Also Allowed locations for the factory, and the preview allowed-domains policy for outbound traffic. That last one blocks traffic, but reports no compliance while in preview.
   - **A custom policy on IR location**, only if a policy alias (a name Azure Policy can check) exists for that property. Check with `Get-AzPolicyAlias`.
5. **Proof.** A scheduled KQL (query language) report alerts on any non-UK value. Keep the monthly export for auditors.

```kusto
// shape only - assumes diagnostic logs in Log Analytics
ADFActivityRun
| where TimeGenerated > ago(30d) and ActivityType == "Copy"
| extend ir = tostring(parse_json(Output).effectiveIntegrationRuntime)
| where isnotempty(ir) and ir !contains "UK South"
| project TimeGenerated, PipelineName, ActivityName, ir
```

**3. Key trade-offs**

- **With a fixed location you lose "closest to the sink"** for destinations outside the UK. An EU pipeline needs its own IR.
- **A new factory** means you must move triggers, credentials and managed private endpoints, and plan a switch-over time.
- **A managed VNet IR starts more slowly.** A TTL (time to live: keep the machines warm) hides this. But you pay for the reserved compute during the TTL.
- **Policy cannot check values that are worked out at run time.** A linked service with run-time parameters can get past a fixed check. So the KQL report stays as your last safety net.

#### Follow-up question and quick answer

> **Follow-up:** One pipeline writes to an online CRM product (SaaS). ADF cannot find its region. Does the fixed UK South IR make that copy compliant?
>
> **Quick answer:** It fixes where ADF processes the data, which is UK South. The data is still stored wherever the CRM account is hosted. Where it stays for that step depends on the SaaS contract and the region of your account. So record the CRM supplier as a separate processor in your data map.

> 🔗 **Go deeper:** [Q309. EU residency across Global, Data Zone and regional](#sa-m07/h-q309-eu-residency-across-global-data-zone-and-regional) · [Integration runtimes: Azure, Self-Hosted and Managed VNet](#de-adf-orchestration/h-integration-runtimes-azure-self-hosted-and-managed-vnet) · [Anatomy of a private endpoint](#az-private-endpoints-dns/h-anatomy-of-a-private-endpoint)

### Q804. Sixty small data flows waiting on Spark

> **Scenario.** An insurer's nightly pipeline runs 60 small Mapping Data Flows one after another in a ForEach, each under 100 MB. It takes three hours, mostly waiting for Spark clusters to start. Do you set a time-to-live on the runtime, merge the flows, or move to Copy activities or notebooks, and why?

> **The idea:** Each data flow can start its own Spark cluster. For many small flows, start-up time costs far more than the work.

#### Architectural answer

**1. Root cause / core challenge**

Mapping Data Flows start their compute only when needed. Each Execute Data Flow activity gets its own separate Spark cluster. Microsoft Learn says start-up "generally takes 3-5 minutes".

The maths:

- 60 flows × 3 minutes = 180 minutes.
- That is the whole three hours.
- Processing less than 100 MB in each flow takes only seconds.

The slow starts have two causes:

- The flows probably run on the **auto-resolve IR**, where time-to-live (TTL) **is not available**. TTL keeps a cluster warm after a job ends.
- The ForEach runs one flow at a time. So no flow can start up while another is working.

The deeper problem is that Spark is the wrong tool for 60 tiny jobs. You pay the cluster start cost 60 times. One Copy activity or one Spark session could do this work.

**How to prove it:**

- The data flow monitoring view shows cluster start-up time in its top-right corner. It is separate from the stage times.
- For one night's 60 runs, add up start-up time and compare it with processing time.
- Group the 60 flows by what they really do: only mapping and type changes, a shared pattern, or real joins and totals.

**2. Production architectural fix**

Do all three, and choose for each flow (numbers illustrative):

1. **Move simple data moves to Copy.**
   - Some flows only rename, change types and save data (say 35 of them). Make them Copy activities on the Azure IR, using column mapping and type conversion.
   - Copy does not start a Spark cluster.
   - Run them in a parallel ForEach. `batchCount` has a default of 20 and a maximum of 50.
2. **Merge only the flows that follow the same pattern.**
   - Microsoft Learn suggests you stage the data and process it in **one** flow with wildcard paths. This is better than running the same flow many times in a ForEach.
   - Combine the (say) 20 similar flows into one or two flows with parameters.
   - Do not merge *different* logic into one large flow. Microsoft Learn warns that this mixes separate jobs, is harder to monitor and debug, and lets one failure fail everything.
3. **Keep the rest on a warm IR of their own.**
   - Run the other complex flows (say 5) one after another on a separate Azure IR with a TTL.
   - Microsoft Learn's recommended minimum for most production work is General Purpose 8+8 (16 vCores) with a **10-minute TTL**.
   - A new job during the TTL uses the same cluster again. This cuts start-up time a lot. Each activity still gets a new Spark context.
   - "Quick re-use" is no longer a separate switch. A Microsoft product manager said in 2022 that the IR turns it on by itself when you set a TTL. Microsoft Learn now only says start-up is "greatly reduced". Measure it.
   - Choose **General**. You could not create new Memory Optimized runtimes after 2024-04-01, and Memory Optimized retires on 2027-04-01.
4. **Use a notebook only where code is better anyway.** One Databricks or Fabric notebook that loops over the tables starts one session only. But you then own code, tests and a second platform.
5. **Guardrail.** Add a design rule: no new data flow for less than 1 GB of data, unless it needs joins, totals or schema drift (columns that change). Add a dashboard of start-up time against processing time for each IR.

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

| Option | Total time | How you pay | Risk |
|---|---|---|---|
| TTL only | First flow starts slowly, then warm | You pay while the cluster is alive, including the idle TTL time at the end | Money wasted if flows later run in parallel |
| Merge similar flows | One start | Fewest vCore-hours | Too much merging means one failure affects more |
| Copy for simple moves | No Spark start | Billed in DIU-hours (Copy compute units) | Only limited changes to data |
| Notebook loop | One session | Cheap compute | You own the code and a second platform |

You pay for TTL. Each chain of flows run one after another ends with one idle period. A TTL on parallel work leaves several warm clusters idle.

#### Follow-up question and quick answer

> **Follow-up:** Later the team makes the ForEach run in parallel to go faster. Do you keep the TTL?
>
> **Quick answer:** No, not on that IR. A cluster runs only one job at a time, so parallel flows start their own clusters anyway. Microsoft Learn warns that a TTL then leaves warm clusters that nobody uses. Use one IR with a TTL for the one-at-a-time chain. Use a separate IR without a TTL for parallel bursts.

> 🔗 **Go deeper:** [Control flow vs data flow](#de-adf-orchestration/h-control-flow-vs-data-flow) · [The key activities, one by one](#de-adf-orchestration/h-the-key-activities-one-by-one) · [Hard boundaries and costs](#de-adf-orchestration/h-hard-boundaries-and-costs)

### Q805. Broadcast join on a 3 GB tariff dimension

> **Scenario.** A telecom's Mapping Data Flow joins 800 million call records to a price table and ran well for a year. The price table grows from 50 MB to 3 GB, and every run fails with out of memory errors. Which join setting became dangerous, and how do you re-split the flow for the new data?

> **The idea:** A **broadcast join** copies one side to every machine. It's fast for a small table and fails when that table grows.

#### Architectural answer

**1. Root cause / core challenge**

To broadcast means to copy the smaller stream to every node. Then the 800 million calls never have to be shuffled (moved between nodes).

The join's Optimize tab has three settings:

- **Auto**, the default: Spark decides.
- **Fixed**: always broadcasts the stream you choose.
- **Off**.

When the tariff table was 50 MB, someone sensibly chose **Fixed** on the tariff side. Fixed does not check the size again. The table is now 3 GB on disk (compressed, stored by columns).

In memory, the lookup table (hash table) is even larger. Every executor (worker process) must hold a full copy, so the executors run out of memory.

There is a second way to fall into the same trap. The join may compare the call time with `valid_from` and `valid_to`. That is a **non-equi join** (a join that does not use "equals").

Microsoft Learn says a non-equi join *requires* Fixed broadcast of one stream. So you cannot just turn broadcast off. You must change the shape of the join.

The growth itself is a clue. A dimension (lookup table) that grows 60 times is usually gaining SCD2 history (old versions of rows) or many extra copied columns.

**Do not trust the old fix.** The Microsoft Learn join guide still says to use memory-optimised clusters for broadcast out-of-memory (OOM) errors. But you could not create new Memory Optimized runtimes after 2024-04-01, and that compute type retires on 2027-04-01.

**How to prove it:**

- In the data flow script, look for `broadcast: 'right'` (or `'left'`) on the join.
- The step that fails in monitoring is the join.
- The tariff source's row count and size grow month by month.

**2. Production architectural fix**

1. **Stop the failures.** If the join uses "equals" (equi-join), set broadcast to **Off**, or to Auto. The run becomes a shuffle join: slower, but it finishes.
2. **Make the dimension smaller before you join.**
   - Keep only the columns you need (tariff key, rate fields, validity dates).
   - Keep only the versions that are valid during tonight's calls.
   - If the smaller stream is back to tens of MB, broadcasting is safe again. It is still the fastest plan.
3. **Turn it into an equi-join.** Join on `tariff_id` only. Then use a Filter to keep rows where `call_ts` is inside the valid dates. A tariff has only a few versions, so the in-between result stays small.
4. **Split both sides by the join key (partition).**
   - In the Optimize tab, use Hash on `tariff_id`, with the same number of partitions on both streams.
   - Set the **Shuffle partitions** custom property on the IR. It accepts 50 to 2,000. Microsoft Learn suggests about 1.5 GB per partition, so the default of 200 suits about 300 GB.
   - As an illustration: 800 million rows × 250 bytes is about 200 GB. So start at around 200 partitions. Raise it if tasks write temporary data to disk (spill).
5. **Watch for uneven data (skew).** A few popular tariffs can overload one partition.
   - Monitoring shows skewness (aim for between −3 and 3) and kurtosis (aim for below 10).
   - If either is outside that range, spread the busy keys (salting). Add a random number from 0 to N−1 to each call, and copy the small dimension N times.
6. **Choose the compute size last.**
   - General Purpose core counts go from 8 to 272 (8, 16, 32, 48, 80, 144, 272).
   - Add cores only after you fix the data shape. More cores than partitions gives no benefit.
7. **Guardrail.**
   - Before the flow, a Lookup records the dimension's row count and size. Alert above an agreed limit (500 MB, illustrative), so someone checks the broadcast setting again.
   - Keep these normal values for data size with the pipeline.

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

- **Broadcast off** shuffles 800 million rows. It uses more network, disk and time, but memory use has a limit.
- **Making the dimension smaller** gives the biggest gain. But the flow now has a filter that you must change when the business needs more columns.
- **Salting** fixes skew, but adds more rows and makes the flow harder to read.
- **More cores** cost more per minute. And no amount of compute fixes a forced 3 GB broadcast.

#### Follow-up question and quick answer

> **Follow-up:** Would a Databricks job with AQE just handle this by itself?
>
> **Quick answer:** Partly. AQE (Adaptive Query Execution, Spark changing its plan while running) switches to a broadcast join only when one side is small at run time. The limit is the adaptive threshold, which by default is the 10 MB broadcast threshold. It also splits uneven partitions. So it would not try to broadcast 3 GB and crash, but making the dimension smaller and fixing the join still do most of the work.

> 🔗 **Go deeper:** [Join strategies and broadcast thresholds](#de-spark-internals/h-join-strategies-and-broadcast-thresholds) · [3. Killer three: OOM](#de-spark-internals/h-3-killer-three-oom) · [Q743. Store ID distribution skew in a dedicated pool](#sa-m15/h-q743-store-id-distribution-skew-in-a-dedicated-pool)

### Q806. Retiring Memory Optimized data flows per flow

> **Scenario.** A media company runs 120 Mapping Data Flows on Memory Optimized compute, which retires on 2027-04-01. You can use General Purpose, upgrade to Fabric Dataflow Gen2 with MDF transforms, or move the logic to Spark notebooks. Which do you choose per flow, and how do you prove equal speed and cost before switching?

> **The idea:** When a compute type retires, decide flow by flow where each one goes. Prove equal results, speed and cost first.

#### Architectural answer

**1. Root cause / core challenge**

The date is correct. The Data Factory team's notice says Memory Optimized data flows are **fully retired on 2027-04-01**. You could not create new Memory Optimized integration runtimes after 2024-04-01. Old ones run until the retirement date.

The official action is small: move old and new flows to Azure IRs with **General Purpose** compute. The notice says General Purpose now performs better than Memory Optimized, at a lower price. You have about 16 weeks.

**Mapping Data Flow (MDF) transforms in Dataflow Gen2 are now generally available (GA)**. So is the built-in tool that upgrades ADF pipelines with Mapping Data Flows. Microsoft Learn lists firm limits:

- No flowlets (reusable flow parts), Data Flow Library or user-defined functions.
- No managed private endpoints, and no on-premises or VNet data gateways.
- They run only through a Dataflow activity in a Fabric pipeline.
- "Not all" Mapping Data Flow features are supported.

So there is not one single destination for all flows. A few flows needed the extra memory for a big join. Most just copied an IR setting from another flow.

Each flow needs the cheapest target that keeps the same network path and gives exactly the same output. The risk is in a few flows. The work is spread over all 120.

**How to prove it.** Make a list from the factory's JSON files in Git. For each flow, record its IR, cores, connectors, use of a self-hosted IR or managed private endpoint, flowlets, user-defined functions (UDFs) and broadcast settings. Add 30 days of run times and failures from `ADFActivityRun`.

**2. Production architectural fix**

1. **Sort the flows in week one.** Every flow goes to General Purpose unless the list gives a reason not to:

| Type of flow | Target | Why |
|---|---|---|
| Self-hosted IR, managed private endpoints, flowlets, UDFs or library | General Purpose IR in ADF | Only a settings change. MDF transforms cannot run it today |
| Supported connectors, no private networking, team already uses Fabric | Dataflow Gen2 MDF transforms | The upgrade converts the logic and does not change the ADF originals |
| The heaviest flows, uneven data or out-of-memory risk, or logic that needs unit tests | Spark notebook, Fabric or Databricks | Code, join hints, AQE, tests |
| A copy with renamed columns and no joins | Copy activity or Copy job | No Spark cluster at all |

2. **Choose the General Purpose size on purpose.**
   - Start with the same total cores (8, 16, 32, 48, 80, 144 or 272).
   - If a flow then runs out of memory, fix the join first. Do not broadcast a large side ([Q805](#sa-m17/h-q805-broadcast-join-on-a-3-gb-tariff-dimension)).
   - Next, raise the **Shuffle partitions** custom property (50–2,000). Microsoft Learn suggests about 1.5 GB per partition.
   - Add cores last.
   - Set a time-to-live on IRs that run flows one after another. The auto-resolve IR cannot do this ([Q804](#sa-m17/h-q804-sixty-small-data-flows-waiting-on-spark)).
3. **Build a test that proves old and new give the same result, for every moved flow:**
   - Run old and new on one fixed copy of the input. Write to separate test outputs (shadow sinks).
   - Compare row counts per partition, checksums that ignore row order, and the schema. If they differ, run `EXCEPT ALL` in both directions.
   - Run the new flow again to prove that a repeat run changes nothing (idempotent).
   - Record the middle run time (p50) and the slow run time (p95) over five or more runs.
   - Record compute: vCore-hours (cores × billed minutes) in ADF, CU-seconds (capacity units) from the Fabric Capacity Metrics app, DBUs on Databricks.
   - Agree the pass rules first: zero differences (or a written rounding tolerance), p95 inside the SLA, and compute within an agreed ratio.
4. **Switch over in groups**, General Purpose first. Keep the old IR for one business cycle. Aim to finish by mid-March.
5. **Guardrail.** A check in the build (CI) rejects any IR definition with `computeType` `MemoryOptimized`. The comparison job runs on every flow change.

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

- **General Purpose** is the fastest move and keeps ADF networking. But you stay on ADF while Microsoft puts new work into Fabric.
- **MDF transforms** keep the visual logic. But they share capacity units (CU) with Power BI and Spark, and cannot reach private sources.
- **Notebooks** give control and tests, but you must rewrite, and that needs Spark skills.
- **Choose differently** if there is already a dated plan to move this factory to Fabric in 2027. Then send the flows that qualify straight to MDF transforms, so you do not migrate twice.

#### Follow-up question and quick answer

> **Follow-up:** One three-hour flow runs 40% slower on General Purpose. What now?
>
> **Quick answer:** Open the step times in data flow monitoring. The cause is usually a broadcast or an uneven join, so fix the partitioning before you buy cores. If it is still slow, move that one flow to a notebook that handles the uneven data itself.

> 🔗 **Go deeper:** [ADF's status in 2026, and the Fabric path](#de-adf-orchestration/h-adf-s-status-in-2026-and-the-fabric-path) · [Join strategies and broadcast thresholds](#de-spark-internals/h-join-strategies-and-broadcast-thresholds) · [Q748. Synapse Spark to Fabric Runtime 2.0 order](#sa-m15/h-q748-synapse-spark-to-fabric-runtime-2-0-order)

### Q807. Late settlement files missed by tumbling windows

> **Scenario.** A payments company loads settlement files with a 15-minute tumbling window trigger (back-to-back time slots). About 1% of files arrive after their window ran, so the morning check finds gaps, yet every run shows Succeeded. Why does the design miss them? How do you handle late files with delays, file-triggered loads or controlled reruns?

> **The idea:** A **tumbling window** starts because of time, not because data has arrived. Late files need their own route.

#### Architectural answer

**1. Root cause / core challenge**

A tumbling window trigger (fixed time blocks that do not overlap) starts because of **time, not data**. The window 10:00–10:15 UTC starts its pipeline at 10:15 plus `delay`, which is `00:00:00` by default. The pipeline lists the folder for that window and loads what is there.

Suppose a file for that window arrives at 10:21. There are two ways to pick files:

- By business window: nobody ever reads this file.
- By arrival time: the next window loads it under the wrong settlement period.

In both cases, a short or empty file list is not an error. The tumbling window run shows the same result as its pipeline run, so it shows **Succeeded**.

Microsoft Learn says tumbling windows are "100% reliability". That means no *window* is skipped. It does not mean the window's data is complete. Retries cannot help, because nothing failed.

**How to prove it.**

- For every file, work out how late it arrived. Take the blob creation time (from `StorageBlobLogs` or `LastModified`) minus the end time of its window.
- The files missing this morning should be exactly the files that arrived later than the delay.
- Draw a chart of the lateness values. It shows whether any delay could ever catch the last late files.

**2. Production architectural fix**

1. **Today: find the gaps and run them again.**
   - First make the window pipeline idempotent (safe to run twice): replace the window's partition, or `MERGE` on a file key.
   - Then run each window with a gap again, from Monitor or with `az datafactory trigger-run rerun`.
   - A rerun uses the latest published trigger definition and checks dependencies again.
2. **Set `delay` from real data.** Use the measured p99.9 lateness (99.9% of files arrive within this time), for example 20 minutes (illustrative). This moves the start time, not the window edges. It is cheap, but it only reduces the number of missed files.
3. **Handle file arrival separately from windows.**
   - Add a **storage event trigger** on `Microsoft.Storage.BlobCreated`, with a path filter and `ignoreEmptyBlobs`.
   - It runs a pipeline for each file. The pipeline saves the file in bronze (the raw layer).
   - It then records the path, ETag (version tag), size and the **business period read from the file header** in a list of files (file registry).
   - Event Grid delivers **at least once**, in no fixed order. After its retry limits, it drops events it could not deliver, unless you set up dead-lettering (a place for failed events).
   - So remove duplicates by path plus ETag. Also add an hourly **sweep** that loads any file in the landing zone that is not in the registry.
   - The 15-minute window now becomes a *close* step. It builds silver (the cleaned layer) for period W from the registry, not from a folder list.
4. **Make "Succeeded" mean "complete".**
   - Get the expected file count for each period from the payment scheme's control file, or from file sequence numbers.
   - If the sender gives neither, ask them to. You cannot prove completeness without it.
   - The close step ends with a check. If the loaded files differ from the expected files, a **Fail** activity fails the run and lists the missing sequence numbers.
5. **Handle files that arrive after close.** A file for a closed period marks that period *Reopened*. A correction pipeline then processes the period again for later steps. It replaces data safely and records this in an audit table. The gold layer shows each period as *provisional* or *final*.
6. **Guardrail.** Run the matching check as a pipeline that can fail, not as a report. Alert when the p99 lateness gets close to the delay.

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
| Larger `delay` | Only one setting | Every settlement waits because of 1% of files. Very late files are still missed |
| Load bronze as files arrive | Nothing is missed on arrival | You must run event handling, duplicate removal and a sweep |
| Completeness check | The status is honest | The sender must give a list of files (manifest). More failed runs at first |
| Reopen and process again | Correct history | Teams that use the data must accept changed periods |

Use only a delay when you know files are never later than a small limit.

#### Follow-up question and quick answer

> **Follow-up:** Why not set the delay to two hours and finish there?
>
> **Quick answer:** Then 99% of settlements are two hours later, only to catch 1%. And a file can still arrive days late. A delay buys *probable* completeness with slower results, and only a count that you check makes the green status true.

> 🔗 **Go deeper:** [Triggers: schedule, tumbling window and storage event](#de-adf-orchestration/h-triggers-schedule-tumbling-window-and-storage-event) · [Q270. Data Lake BlobCreated events before files are committed](#sa-m06/h-q270-data-lake-blobcreated-events-before-files-are-committed) · [Q729. Late-arriving usage billing with auditable re-runs](#sa-m15/h-q729-late-arriving-usage-billing-with-auditable-re-runs)

### Q808. Daylight saving shifts in daily tumbling windows

> **Scenario.** A European energy trader's daily tumbling window pipeline should cover each local trading day. Twice a year, gold tables miss or double-count an hour of trades, and a later window starts before its input is complete. What is the root cause, and how do you line up windows, dependencies and the business calendar?

> **The idea:** Tumbling windows use UTC and a fixed length. A local business day changes length when clocks change.

#### Architectural answer

**1. Root cause / core challenge**

**Tumbling windows use UTC and have a fixed size.** The trigger has no time-zone setting, and the SDK reference says "Only UTC time is currently supported". The frequency is `Minute`, `Hour` or `Month`, so a "daily" window is 24 × `Hour`. You cannot change frequency or interval after you publish.

A Central European trading day starts at 23:00 UTC in winter and at 22:00 UTC in summer. When clocks go forward in spring, the day is **23 hours long** (2026-03-29, 2027-03-28). When clocks go back in autumn, it is **25 hours long** (2026-10-25, 2027-10-31).

A 24-hour UTC window can match local days in only one season.

The problem twice a year usually comes from moving the start time by hand. The window cannot be edited, so someone creates a new trigger with a new `startTime`:

- **Spring:** the old windows end at 23:00 UTC and the new ones start at 22:00. So the hour 22:00–23:00 loads twice.
- **Autumn:** the old windows end at 22:00 and the new ones start at 23:00. So that hour is never loaded.

If nobody moves the start time, every summer day is wrong by one hour instead.

**The dependency also starts gold too early.** The daily gold trigger depends on the hourly trigger with `size` `24:00:00`. On a 25-hour day, 24 hourly windows already satisfy it. So gold starts one hour before the last local hour is loaded.

Size and offset are fixed lengths of time. They cannot say "all the hours of trading day D".

**How to prove it.** For each trading day in silver, count the different UTC hours. Compare with the expected 23, 24 or 25. The errors are on the clock-change dates. Git history shows the trigger being created again around those dates.

**2. Production architectural fix**

1. **Repair old data.** Calculate gold again from silver for each wrong trading day. Replace one day at a time, safe to repeat (`replaceWhere trading_day = D`).
2. **Make the UTC hour the unit of work.** An hourly tumbling window in UTC has no clock-change problem. Keep its self-dependency (waiting for its own earlier window) if hourly order matters. Silver stores `trade_ts_utc` and takes `trading_day` from a calendar table, never by calculating from windows.
3. **Build a business calendar table.**
   - It has one row for each UTC hour, with the trading day, the local hour number and a daylight saving (DST) flag.
   - Create it with `AT TIME ZONE 'W. Europe Standard Time'`, or load the market operator's published calendar.
   - Add holidays and settlement periods if gold needs them.
4. **Close a day only when it is complete, not by a fixed dependency.**
   - A *close day D* pipeline runs only when every calendar hour of D shows Succeeded in the run log, whether that is 23, 24 or 25 hours.
   - Start it with a **schedule trigger** in `W. Europe Standard Time` at, say, 01:30 local time.
   - Microsoft Learn says schedule triggers that repeat daily or less often adjust for daylight saving automatically. Hourly and minute schedules do not.
   - If the check fails, the pipeline retries and alerts. It never builds part of a day.
5. **Guardrail.**
   - Add a test in the build (CI) that runs the calendar and the check against the next two clock changes.
   - Add a daily check that each gold day's hour count matches the calendar.
   - Each spring and autumn, run a fake clock-change day in a non-production environment.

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

- **Hourly windows plus a check** need more runs and a calendar to maintain. In return, the 23- and 25-hour days are only data, not special code.
- **The schedule trigger** just starts a run. It keeps no window state and has no backfill (loading past data). So your run log holds the state for each day, and the trigger is only the alarm clock.
- **Choose differently** if the business day is fixed in UTC, as in some cross-country reporting. Then a 24-hour tumbling window is already correct.

#### Follow-up question and quick answer

> **Follow-up:** Could you keep the daily tumbling window and just add a one-hour offset to the dependency on clock-change days?
>
> **Quick answer:** No. Offsets and sizes are fixed in each trigger definition, and you cannot change the window length. You would edit triggers by hand twice a year, which is exactly the process that made the gap and the double count.

> 🔗 **Go deeper:** [Triggers: schedule, tumbling window and storage event](#de-adf-orchestration/h-triggers-schedule-tumbling-window-and-storage-event) · [Idempotency: the property that makes retries boring](#de-elt-medallion/h-idempotency-the-property-that-makes-retries-boring)

### Q809. Two-year tumbling window backfill storm

> **Scenario.** After fixing a source bug, a shop reloads two years of hourly tumbling windows. Data Factory starts many at once, the on-premises till database runs out of worker threads and shop tills time out. How do the trigger's start date, maximum concurrency and self-dependency interact? How do you reload safely?

> **The idea:** A start date in the past creates every missed window at once. Limit how many run, and keep reloads apart from live loads.

#### Architectural answer

**1. Root cause / core challenge**

**The start date created all the work.** Microsoft Learn gives this formula: M = (now − startTime) / window size. Two years of hourly windows is about 2 × 365 × 24 = **17,520 windows**, all due at once.

They run oldest first. **All past windows run before any future window.** The backfill (loading past data) may use the same trigger as the live hourly load. If so, live loads wait behind all the old ones.

**`maxConcurrency` (runs at the same time) set how much damage happened.** It must be set, from 1 to 50. At 50, the trigger starts 50 pipeline runs together.

- Say each run copies six tables with four partitioned reads each (illustrative).
- 50 × 6 × 4 = **1,200 queries at the same time** against the point-of-sale server.
- A parallel query plan uses several workers (threads) per query.
- On a 16-core 64-bit SQL Server, the default `max worker threads` is **704**.
- The workers run out. New requests and logins wait on `THREADPOOL`, and the tills time out.

Microsoft Learn says to find what is holding the workers before you raise that setting.

**Self-dependency is the opposite extreme.** With offset `-01:00:00`, window N waits for window N−1 to succeed. That forces one window at a time, whatever `maxConcurrency` says. At 4 minutes per window (illustrative), 17,520 windows take about 49 days.

One failure stops everything behind it, and a window waits seven days on its dependency before it fails. Use self-dependency only when hour N needs the output of hour N−1, as in running balances.

**How to prove it.** The trigger-run monitor shows dozens of windows Running at once. The SQL server shows `THREADPOOL` in `sys.dm_os_wait_stats` and a `work_queue_count` above zero in `sys.dm_os_schedulers`, both exactly from the start time.

**2. Production architectural fix**

1. **Stop the damage.** Stop the backfill trigger and cancel its Running windows. Do not touch the live trigger. If the server does not respond, use the dedicated admin connection (a reserved emergency login) to end the backfill sessions.
2. **Never backfill with the live trigger.** Microsoft Learn itself recommends a separate first load of history for long backfills. Use a separate backfill pipeline and trigger with an `endTime`.
3. **Make the windows bigger.** Backfill windows of 24 hours give about 730 runs instead of 17,520. Each run is an indexed range read per table. Rebuild the hourly partitions in a later step.
4. **Keep the backfill away from the live server.**
   - Best: restore last night's backup to a test (staging) server and backfill from that. The tills notice nothing.
   - Next best: read from an Always On readable secondary (a read-only copy).
   - Last choice: limit the ETL login on the live server with Resource Governor (`MAX_DOP`, `GROUP_MAX_REQUESTS`). Check that your SQL Server edition supports it.
5. **Set limits at every layer.** Set backfill `maxConcurrency` to 1–2, keep `parallelCopies` low and ForEach `batchCount` small. Use a separate group of self-hosted IR nodes with a low concurrent jobs limit, so the backfill cannot take resources from live copies.
6. **Run outside shop opening hours.** The first step of the backfill pipeline reads a control row with a time slot and a stop switch. It waits until the slot opens. The database administrator (DBA) can pause it without a deployment.
7. **Guardrail.** Before any backfill starts, multiply windows × tables × parallel reads. Compare that with the number of queries the source team agreed to allow.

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

Suppose 2 day-windows run at once, and each takes about 20 minutes (illustrative). Then 730 windows take about 122 hours. With 8-hour slots each night, that is about 15 nights.

**3. Key trade-offs**

- **A restored copy** costs a server and a restore. It is the only option with no risk to the tills.
- **Big windows** mean larger single queries, and a failed day runs 24 hours of data again. You cannot rerun small pieces.
- **Low concurrency** makes the backfill take weeks. So first agree with the business the date when corrected history must be ready.
- **Choose self-dependency** only when the order of hours matters. Otherwise it forces everything into a single line.

#### Follow-up question and quick answer

> **Follow-up:** Halfway through, the bug fix itself needs a change. What happens to the windows already done?
>
> **Quick answer:** They stay Succeeded. A rerun uses the latest published definition, so you can rerun exactly the windows that are affected. This is safe only because each window replaces its own day partition, so plan the reruns as a list from the control table.

> 🔗 **Go deeper:** [The backfill storm, in numbers](#de-adf-orchestration/h-the-backfill-storm-in-numbers) · [Tuesday 10:05: the backfill storm](#de-adf-orchestration/h-tuesday-10-05-the-backfill-storm) · [Q279. Backfill reader drains shared Standard egress](#sa-m06/h-q279-backfill-reader-drains-shared-standard-egress)

### Q810. Hidden queues in a 2,500-tenant fan-out

> **Scenario.** A software platform starts one pipeline per customer at 01:00 for 2,500 customers. Runs sit in Queued for hours while the Azure IR looks idle, and some activities fail with concurrency errors. Where are the hidden queues and limits, and how do you redesign to finish by 05:00?

> **The idea:** Runs can wait in the scheduling layer before they reach any compute. Find which limit holds the queue.

#### Architectural answer

**1. Root cause / core challenge**

The Azure IR looks idle because the jobs wait **before** they reach compute. They wait in the orchestration layer (the part that schedules the steps). The Microsoft Learn table of ADF limits shows where:

| Layer | Limit | Scope |
|---|---|---|
| Pipeline `concurrency` property | Extra runs wait until earlier ones finish | Per pipeline |
| Queued runs | 100 maximum | Per pipeline |
| Concurrent pipeline runs | 10,000 | Per factory |
| Pipeline activities: Lookup, Get Metadata, Delete | 1,000 concurrent | Per subscription per IR region |
| External activities: stored procedure, Web, Databricks | 3,000 concurrent | Per subscription per IR region |
| Data Integration Units (DIU, copy compute units) | 6,000, 3,000 or 1,500 by region group | Per subscription per IR region |
| Mapping data flows | 50 concurrent | Per integration runtime |
| ForEach | `batchCount` 20 by default, 50 maximum. No ForEach inside a ForEach | Per loop |

Each tenant (customer) run probably has a Lookup, a copy and a data flow. So 2,500 runs at 01:00 hit several of these limits at once:

- **Data flows.** 2,500 data flows against a limit of 50 per IR cause the throttling error that Microsoft Learn documents: "substantial concurrent MappingDataflow executions". Those are the concurrency failures.
- **Copies.** These wait for free DIUs. For example, 2,500 × 4 DIUs = 10,000, but a region in group 1 allows 6,000.
- **Pipeline queue.** Someone may have set pipeline `concurrency` to protect a destination. Then only 100 runs can wait in its queue.
- **Start calls.** A launcher (a program that starts runs) that calls `createRun` 2,500 times also hits Azure Resource Manager throttling. The limits table lists 1,200 write calls an hour. Check how your caller is counted.

**How to prove it.** The copy output reports `durationInQueue` and a `queuingDuration` stage. In Log Analytics, use `ADFActivityRun` to chart waiting time against start time. You will see seconds of work after hours of waiting.

**2. Production architectural fix**

1. **Stop starting everything at 01:00.** One dispatcher pipeline (it hands out the work) reads a **control table**. The table has tenant, tier, expected run time (a moving average), priority, status and attempts. A Lookup returns at most 5,000 rows and 4 MB, so read it one wave (group) at a time.
2. **Group the tenants, and do the heavy work on all of them together (set-based).** Replace 2,500 per-tenant data flows with a few Spark jobs. Each job processes all tenants loaded that night, partitioned by `tenant_id`. That is only a few cluster starts instead of 2,500. Copies are still per tenant, in groups of, say, 25 tenants per child run (illustrative).
3. **Set the number of parallel runs from the deadline.**
   - For example, 2,500 tenants × 6 minutes = 15,000 tenant-minutes.
   - Over 240 minutes, that needs about 63 running at once on average (illustrative).
   - Plan for about 100, so there is spare room for retries.
   - Run 2 lanes × `batchCount` 50 through Execute Pipeline child pipelines. This is well below the activity and DIU limits.
4. **Order by priority, longest first.** Premium tenants and tenants with a service-level agreement (SLA) go first. Inside one tier, starting the longest tenants first makes the total time shorter. A failed tenant goes back in the queue and waits a little before retrying (backoff).
5. **Know what more factories do and do not give you.** Activity and DIU limits are **per subscription per region**. So a second factory in the same subscription does not raise them. It does add data flow IRs, and a failure affects fewer tenants. Use more subscriptions only when you need real separation, and remember where data must stay.
6. **Guardrail.** Alert on waiting time and on the predicted finish time, not only on failures. After each group of new tenants joins, run a load test with 2,500 fake tenants.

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

- **Grouping** means one tenant's bad data can fail a whole group. Handle each tenant's failure on its own and put it back in the queue.
- **One Spark job for all tenants** is far cheaper than a cluster per tenant. But keeping tenants apart now depends on your code and tests: filters, row-level checks, and a separate output path for each tenant.
- **More subscriptions** give more quota. The price is more work on networking, identity and cost management.
- **Choose differently** if contracts require strict separation: use per-tenant pipelines, started at different times, across regions.

#### Follow-up question and quick answer

> **Follow-up:** Would moving this to Fabric Data Factory remove the limits?
>
> **Quick answer:** No, it replaces them with capacity units (CU), smoothing and throttling on a shared capacity, so the same 01:00 peak becomes a capacity problem. The dispatcher, control table and all-tenants-together design move over unchanged. That design is the fix. The platform is not.

> 🔗 **Go deeper:** [Hard boundaries and costs](#de-adf-orchestration/h-hard-boundaries-and-costs) · [5. The master pipeline](#de-adf-orchestration/h-5-the-master-pipeline) · [Q551. Month-end grocery tenant swamps a 260-database pool](#sa-m12/h-q551-month-end-grocery-tenant-swamps-a-260-database-pool)

## Fabric Data Factory, OneLake and capacity (Q811–Q820)

**Microsoft Fabric** puts data tools on shared capacity with one storage layer, OneLake. These cases cover moving there, sharing capacity and linking data.

### Q811. Bank ADF estate to Fabric in waves

> **Scenario.** A bank runs 400 ADF pipelines, 30 SSIS packages on the Azure-SSIS IR, a managed virtual network with private endpoints and many global parameters. New work must now go in Fabric Data Factory. What moves cleanly, what has no Fabric equal yet, and what side-by-side and migration order do you advise?

> **The idea:** A move between platforms is many small decisions. Check for missing features first, then move in waves.

#### Architectural answer

**1. Root cause / core challenge**

"Move to Fabric" sounds like one decision. It is really 400 decisions, and Fabric does not yet cover three features that this bank uses. The Microsoft Learn comparison page (updated 2026-11-17) says it clearly:

- **Managed virtual networks and private endpoints:** "To be determined". The documented replacement is a **virtual network data gateway** that you install into your own VNet (up to seven nodes). Fabric does have managed private endpoints, but only for Data Engineering items and Eventstream, not for pipelines.
- **Azure-SSIS IR** (runs old SQL Server Integration Services packages): also "To be determined". There is a new **Invoke SSIS Package** activity, but it is in **preview**. In the preview:
  - Packages must be stored in OneLake.
  - It cannot reach on-premises or private-endpoint sources.
  - It does not run custom or third-party components.
  - Each workspace gets a fixed 4 vCores.

  A bank's packages almost certainly break at least one of these rules.
- **Global parameters:** these become **variable libraries**. Neither the built-in upgrade nor the PowerShell module converts them. So you must rewrite every `@globalParameters('x')` by hand.

Smaller traps:

- Tumbling window triggers become interval schedules. You must design the watermark (how far you have loaded) and backfill logic again.
- Custom event triggers and chained triggers are not upgraded.
- User-assigned managed identities are replaced by the workspace identity.
- Each different set of values for a parameterised linked service becomes its own connection.

**How to prove it.** Run **Assess and Upgrade**. It changes nothing (read-only). It marks each pipeline as Ready, Needs review, Coming soon or Not compatible.

Then match the report with an ARM template export. Count the pipelines that use the managed VNet IR, Execute SSIS Package, `globalParameters(` or tumbling window triggers. That count is your migration plan.

**2. Production architectural fix**

1. **Mount first** (show the old factory inside Fabric). Add the factory as an **Azure Data Factory item** in a Fabric workspace. Pipelines still run and are billed in ADF. Viewing them uses no capacity, and you can unmount at any time. Global parameters are not visible in this view.
2. **Build the base setup (landing zone) before wave 1:**
   - Workspaces for each business area and stage, each with a workspace identity.
   - Variable libraries for each stage, with value sets chosen by deployment pipelines.
   - A VNet data gateway in a delegated subnet in a spoke network. The security team must approve this first (see [Q812](#sa-m17/h-q812-proving-private-paths-for-fabric-data-factory)).
3. **Wave 1: Ready pipelines with public or storage-only sources.**
   - Use the built-in upgrade. It turns linked services into connections and upgrades schedule and storage event triggers. It leaves them **disabled** on purpose.
   - Run old and new side by side for one cycle. Compare row counts and checksums. Only then turn on the Fabric trigger and turn off the ADF one.
   - Mapping Data Flows that qualify are converted to **MDF transforms** in Dataflow Gen2, which are generally available (GA).
4. **Wave 2: private sources.** Move their connections to the VNet data gateway only after the security team accepts the network proof.
5. **Keep in ADF:** the SSIS packages, tumbling window backfill pipelines and anything marked Not compatible.
   - Fabric can run them through the new **Invoke pipeline** activity, which can call ADF pipelines.
   - The Azure-SSIS IR stays in its managed VNet, as Microsoft's planning guide suggests for SSIS.
6. **Guardrails:**
   - Stop all new development in ADF.
   - Run the assessment again every three months against the comparison page.
   - Remove ADF for a business area only after its last pipeline has moved.

```text
ADF:    @concat(globalParameters('lakeRoot'), '/raw/')
Fabric: @concat(pipeline.libraryVariables.lakeRoot, '/raw/')
```

*Shape only: you must also add the library variable to the pipeline. Check the variable library documents.*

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
| Mount and wait | No risk. One list of pipelines | Still two places to manage |
| Waves, with some pipelines kept in ADF | Moves 70–80% early (illustrative) | Two bills, ADF pricing plus Fabric capacity. Monitoring across two platforms |
| Rebuild SSIS as Fabric features | Removes the Azure-SSIS IR | Months of rewriting for 30 packages |
| Move everything at once | One platform sooner | Breaks private network paths and backfills |

#### Follow-up question and quick answer

> **Follow-up:** Is ADF being retired, so the bank must finish by a fixed date?
>
> **Quick answer:** No. Microsoft Learn says ADF stays fully supported, with "no forced upgrade and no deadline", and new features only arrive in Fabric. Set each wave's date by when Fabric gives the same result, and accept the pipelines kept in ADF as a fine final state until then.

> 🔗 **Go deeper:** [ADF's status in 2026, and the Fabric path](#de-adf-orchestration/h-adf-s-status-in-2026-and-the-fabric-path) · [The same framework on Fabric Data Factory](#de-adf-orchestration/h-11-the-same-framework-on-fabric-data-factory)

### Q812. Proving private paths for Fabric Data Factory

> **Scenario.** A government agency's Data Factory reaches every source only through managed private endpoints. After a trial move to Fabric Data Factory, the security architect blocks launch, because traffic cannot be shown to stay private. What are the separation gaps today, and what do virtual network and on-premises data gateways change?

> **The idea:** A private connection for one kind of item doesn't cover the others. Prove the network path for every source.

#### Architectural answer

**1. Root cause / core challenge**

In ADF, privacy belonged to the runtime. The managed VNet IR reached each source through a managed private endpoint. The source owner approved it, and public access was turned off. So each source had its own proof.

Fabric Data Factory has nothing equal yet. The comparison page lists managed VNets and private endpoints as "To be determined". The similar-looking features do something else:

- **Fabric managed private endpoints** work only for Data Engineering items (notebooks, lakehouses, Spark job definitions) and Eventstream. The outbound protection page says clearly that managed private endpoints "aren't supported for Data Factory workloads".
- **Private links for a workspace or tenant** work only for *inbound* traffic. They control who can reach Fabric, not how Fabric reaches your sources.
- **Trusted workspace access** is generally available (GA), but only on F SKUs. It lets a workspace identity pass a Blob or ADLS firewall by using a resource instance rule. That is an exception in the firewall, not a private path. It also covers storage only.

So the test (proof-of-concept) connections were almost certainly cloud connections. They went from Fabric's shared compute to public endpoints.

**How to prove it.** List every connection that the test items use. Note whether each one is a cloud connection or a gateway connection. The source logs will show public client IP addresses, not your subnet's addresses.

**2. Production architectural fix**

1. **Use the VNet data gateway for every Azure source.**
   - Register `Microsoft.PowerPlatform` and delegate a separate subnet to `Microsoft.PowerPlatform/vnetaccesslinks`.
   - Subnet size: 5 reserved addresses plus one per gateway member. Two clusters of three need 11, so use a /27.
   - Allow traffic inside the subnet, including TCP 10065.
   - Link the privatelink DNS zones, so the gateway finds each source's private endpoint.
   - It works with pipelines, Copy job, Dataflow Gen2 and mirroring. It supports up to seven nodes.
   - Then turn off public network access on each source. Now the source *itself* refuses every other path.
2. **Use the on-premises data gateway only for sources that really are on-premises.**
   - You cannot register one while tenant Private Link is turned on. Plan that change time with the agency.
3. **Turn on workspace outbound access protection** (it controls what the workspace can connect to).
   - Block outbound public access.
   - Add data connection rules that block every connector. Allow only gateway V1 and named Fabric workspaces.
   - Workspace staging does not work under outbound protection. So use your own staging storage behind a private endpoint.
   - The Teams and Outlook activities are not supported.
4. **Notebooks:** give them managed private endpoints, under the same outbound protection.
5. **Inbound:** a workspace private link, so authors reach the workspace only from the agency network.
6. **Build a set of proof documents**, and update it on a schedule:
   - The admin API **List Networking Communication Policies**.
   - The private endpoint connections on each source.
   - VNet flow logs for the gateway subnet.
   - Firewall logs, if a user-defined route (UDR) sends the traffic through the central hub network (see [Q113](#sa-m03/h-q113-proving-sql-private-endpoint-traffic-crosses-the-firewall)).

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

**What you still cannot prove:**

- The gateway's control and return connection to Fabric is managed by Microsoft. I could not find a documented private path for it, or for the gateway's writes into OneLake. Ask Microsoft for a written statement.
- The Invoke SSIS Package preview supports no private network sources.
- The Fabric Apache Airflow job supports no virtual networks.

Record each of these as an accepted risk, or keep that work in ADF.

**3. Key trade-offs**

- **You now own the network.** Subnet, NSG (network security group), DNS and scaling are your job. In ADF's managed VNet, Microsoft did this.
- **The gateway has limits:** 1,000 data sources per user per gateway, a fixed region, and no OAuth2 token refresh for dataflows. Capacity is also used for the time it is running.
- **Outbound protection is all or nothing for a workspace.** A workspace with unsupported items cannot turn it on. Put sensitive pipelines in their own workspace.
- **Choose differently:** if the auditor requires a managed private endpoint for each source on every step, keep those pipelines in ADF. Look again when Fabric has the same features.

#### Follow-up question and quick answer

> **Follow-up:** Is trusted workspace access not enough for the ADLS sources?
>
> **Quick answer:** It keeps the storage firewall closed to everyone except named workspaces, using resource instance rules (at most 200). But the traffic still goes from Fabric to a public storage endpoint, and pipelines cannot write to OneLake table shortcuts that use it. If the rule is "private endpoints only", send the traffic through the VNet data gateway instead.

> 🔗 **Go deeper:** [Three ways to make PaaS private](#az-private-endpoints-dns/h-three-ways-to-make-paas-private-and-why-they-re-not-the-same-thing) · [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round)

### Q813. Gateway clusters replacing containerised SHIRs

> **Scenario.** A manufacturer runs its self-hosted integration runtimes as autoscaled Windows containers for 300 nightly copies. Moving to Fabric, it learns the on-premises data gateway runs only on Windows machines, not containers, in clusters of limited size. How do you size, group and patch the gateways, and what flexibility do you lose?

> **The idea:** A **data gateway** runs on Windows machines in clusters. You must size, group and patch them yourself.

#### Architectural answer

**1. Root cause / core challenge**

The claim in the scenario is correct. The gateway install page says gateways "aren't supported on Windows containers". They also cannot run on Server Core or on a domain controller.

| Need | Requirement |
|---|---|
| Minimum | .NET Framework 4.8 on Windows 10/11 or Server 2019/2022/2025 |
| Recommended | 8 cores, 8 GB of RAM, 64-bit Windows Server, SSD for temporary data (spooling) |
| Cluster size | Up to **10 members**, one standard gateway per machine |
| Fabric pipelines | Gateway version 3000.214.2 or later, plus outbound access to `*.frontend.clouddatahub.net` |

The comparison page shows what is different from a self-hosted IR (SHIR):

| | SHIR | On-premises data gateway |
|---|---|---|
| Containers | Supported | Not supported |
| Nodes | Up to 4 (ADF documents. The Fabric comparison page says 8) | Up to 10 |
| Registration | Key | Entra account |
| Auto-update | Supported | Not supported |
| Credentials | Local or Key Vault | Gateway cloud service. No Key Vault |
| Load balancing | Per task, to workers that are free | Per query, random or in turn (round robin) |
| Version support | Last 12 months | Last six monthly releases |

There is another effect. You lose automatic scaling. Containers added more copies at night and removed them in the morning. A gateway cluster is a fixed set of machines. You size it for the busiest time and patch it every month.

**2. Production architectural fix**

1. **Size from how many copies really run at once, not from the total number of copies.**
   - Take last month's copy run times from ADF monitoring.
   - As an illustration, 300 copies with an average of 12 minutes, in a 4-hour window: 300 × 12 / 240 = 15 at once on average.
   - Allow about 2.5× that for the peak, so about 38.
2. **Know when to add machines.** Microsoft Learn names these warning signs for scaling out:
   - CPU above 80% for long periods.
   - Free RAM often below 20%.
   - Free disk below 5 GB.
   - More than 40 queries at once on a node.

   So plan three active members with 8 cores and 16 GB each. Add a fourth as a spare (N+1) for patching time.
3. **Use separate clusters, so a problem affects less.**
   - Production ETL (data loading), Power BI refresh and development each get their own cluster, as Microsoft Learn recommends.
   - Do not fill one cluster up to the 10-member limit. Add a second ETL cluster for another plant or business area.
4. **Load balancing.**
   - Turn on "Distribute requests across all active gateways".
   - Set `CPUUtilizationPercentageThreshold` and `MemoryUtilizationPercentageThreshold` to around 80 (illustrative). Both are 0 by default, which means off. Then a busy member passes the work to another instead of failing it.
   - Disable or remove offline members, because the service may try them first.
5. **Patch every month.**
   - Install each release on the development cluster first. Run it for at least 24 hours.
   - Then update production one member at a time: disable it, wait about 30 minutes for its jobs to finish (drain), update, enable.
   - Keep all members on the same version.
   - You can start updates from the screen (UI) or with `Update-DataGatewayClusterMember`, from the November 2025 version onwards.
   - Firm rule: never be more than five releases behind, because only the last six are supported.
6. **Rebuild machines, do not repair them by hand, even without containers.**
   - Use a standard VM image built by a pipeline. Keep the recovery key in a vault.
   - The `DataGateway` PowerShell module (PowerShell 7.0.6 or later) can install and register members (shape only: check the command names).

```powershell
# shape only - check DataGateway module cmdlets
Connect-DataGatewayServiceAccount
Update-DataGatewayClusterMember -GatewayClusterId $clusterId `
  -MemberGatewayId $memberId
Update-DataGatewayClusterMember -GatewayClusterId $clusterId -CheckStatus
```

**3. Key trade-offs**

**What you lose:**

- Scaling down to zero, and adding machines automatically when work arrives.
- Updates by replacing containers that never change.
- Registration with a key, with no person needed.
- Auto-update.
- Credentials held in Key Vault.
- Private Link for the control traffic, which the comparison page lists for the SHIR only.

**What you gain:**

- CPU and memory limits (throttling) for each member.
- A recovery key.
- One gateway shared by Fabric and Power BI in the tenant.
- A choice of region and your own Azure Relay.

**Choose differently** for sources hosted in Azure. A VNet data gateway is fully managed, so you patch no VMs at all.

#### Follow-up question and quick answer

> **Follow-up:** Can you put the gateway VMs in a scale set, add them at night and remove them in the morning?
>
> **Quick answer:** Each member must register with the cluster's recovery key. The service may also send work to members that are offline. So adding and removing machines often is risky. Keep a fixed set sized for the peak plus one spare (N+1). Add a second cluster instead of turning members on and off.

> 🔗 **Go deeper:** [Integration runtimes: Azure, Self-Hosted and Managed VNet](#de-adf-orchestration/h-integration-runtimes-azure-self-hosted-and-managed-vnet) · [Hard boundaries and costs](#de-adf-orchestration/h-hard-boundaries-and-costs)

### Q814. Leaving Managed Airflow and Airflow 2

> **Scenario.** A travel group's 200 DAGs (job graphs) run on ADF Workflow Orchestration Manager, closed to new instances. They use Airflow 2, which reached end of life in April 2026. The Fabric Apache Airflow job offers only Airflow 2.10.5 and no private network. Do you move there, run Airflow 3 yourself, or move to Fabric pipelines or Lakeflow Jobs?

> **The idea:** A managed service stuck on an old version is a risk too. Compare each new home by version, network and rework.

#### Architectural answer

**1. Root cause / core challenge**

All three claims in the scenario are correct, and together they make a trap.

- **Workflow Orchestration Manager** (the managed Airflow service in ADF):
  - You cannot create new instances from 2026-01-01. Microsoft recommended that you move to Fabric by 2025-12-31.
  - Its page, now under previous versions, lists only Airflow **2.6.3**.
  - You cannot change the version of an existing environment. The only way was to create a new one, and that is now closed.
  - Its data sources must be on public endpoints.
- **Apache Airflow:** version 2 reached end of life (no more fixes) on **2026-04-22**. It had only limited maintenance from 2025-10-22. Its last release is 2.11.2, and Airflow 3 is at 3.4.1.
- **Fabric Apache Airflow job** (concepts page, June 2026):
  - Lists only **2.10.5** on Python 3.12.
  - Says "private networks and virtual networks aren't supported".
  - Cannot change version in an existing job.

So "move to Fabric" does not get you off Airflow 2. You would move 200 DAGs (Airflow workflows) now and again for Airflow 3. You would also lose private networking on the way. The real question is not which Airflow to run. It is which of these DAGs need Airflow at all.

**How to prove it.** Read the DAG folder with a script. Mark each DAG with:

- The operators (task types) it uses.
- The hooks and connections it uses.
- Whether it needs a private source.
- Whether it uses dynamic task mapping, sensors (tasks that wait for something) or dependencies across systems.

**2. Production architectural fix**

1. **Sort the 200 DAGs into groups** (illustrative split):

   | Group | Typical DAG | Target |
   |---|---|---|
   | Databricks only | Chains of notebooks | **Lakeflow Jobs**: built-in tasks. Triggers for schedule, file arrival, table update and continuous running |
   | Copy then call | Save files, run SQL | **Fabric pipelines** with Copy job, on the VNet data gateway for private sources |
   | A lot of code, many systems | Sensors, APIs, dynamic mapping | **Self-hosted Airflow 3** (you run it) |

2. **Set up Airflow 3 on AKS (Azure Kubernetes Service) for the last group.**
   - Use the official Helm chart (install package). Put the metadata database on Azure Database for PostgreSQL Flexible Server.
   - Use workload identity (login with no password) for Azure access, and private endpoints for sources.
   - Run at least two schedulers, the DAG processor and the API server, which replaces the web server. Put them behind internal ingress (no public entry).
   - Keep DAG versions in Git, and deploy them by syncing.
3. **Move in groups, and allow for Airflow 3 changes:**
   - Tasks no longer read or write the metadata database directly. They use the Task SDK.
   - SLAs (time limits) become Deadline Alerts.
   - Catchup (running missed past dates) is off by default.
   - Run ruff (a code checker) with the AIR301 and AIR302 rules in the build. The upgrade guide finds breaking changes this way.
   - At switch-over, set `catchup=False` and clear start dates, so nothing runs past dates by surprise.
4. **Run both for a while, then switch.**
   - Pause each DAG in Workflow Orchestration Manager only after its new version has given matching results for a full cycle.
   - Remove the environment when it is empty.
   - I found no published end-of-support date for existing environments. So act as if the deadline is now.
5. **Use the Fabric Airflow job only where it fits.** That means DAGs that use only public endpoints and already belong on Fabric. Use it only as a short-term step, until Microsoft lists Airflow 3.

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

| Option | Good side | Bad side |
|---|---|---|
| Fabric Airflow job | Managed. Quick | Airflow 2 is end of life. No private networks. You must move again later |
| Airflow 3 on AKS | Current, private, can move elsewhere | You own upgrades, the database, high availability and security patching (CVE) |
| Lakeflow Jobs | Built-in lineage (data history), retries, compute | Makes sense only for work centred on Databricks |
| Fabric pipelines | Little code. Billed by capacity | No DAGs written as code. Tumbling windows become interval schedules |

**Choose differently** if fewer than about 20 DAGs (illustrative) still need a lot of code. Then a managed Airflow 3 service from another company may cost less than running AKS yourself.

#### Follow-up question and quick answer

> **Follow-up:** Why not just upgrade Workflow Orchestration Manager to 2.11.2 and get more time?
>
> **Quick answer:** You cannot. You cannot change the version of an existing environment, and you cannot create the new one you would need. Even 2.11.2 is end of life with no more fixes, so waiting means running code with no security patches. Spend the effort on sorting the DAGs instead.

> 🔗 **Go deeper:** [The Airflow situation in late 2026](#de-adf-orchestration/h-the-airflow-situation-in-late-2026) · [Choosing an orchestrator](#de-adf-orchestration/h-choosing-an-orchestrator)

### Q815. Morning throttling from overnight background smoothing

> **Scenario.** A home furnishing shop's 02:00 Spark and Warehouse loads on an F64 capacity finish on time. But from 09:00, Power BI users get capacity limit errors, though the live CU chart looks quiet. How do smoothing and carryforward cause this delayed failure? Which fix do you choose: separate capacities, new times, bigger size or overage?

> **The idea:** **Smoothing** spreads a job's cost over later hours. Heavy night work can throttle daytime users.

#### Architectural answer

**1. Root cause / core challenge**

The 02:00 jobs do not use up the capacity at 02:00. Their cost is spread over the next 24 hours.

**Smoothing.** Fabric spreads the CU cost (capacity units, Fabric's compute measure) of each operation over future 30-second time slots (timepoints):

- Background work is spread over **24 hours**. Almost all Warehouse operations are counted as background.
- Interactive work, such as Power BI queries, is spread over at least 5 minutes and up to 64.

The maths (illustrative):

```text
F64 = 64 CU; 64 x 24 = 1,536 CU-hours per day
Night loads: 1,150 CU-hours / 24 h = 48 CU
  = 75% of every timepoint until about 02:00 tomorrow
Left for all daytime work: 16 CU
```

**Throttling** (slowing or refusing work). It starts because of *future* usage:

| Stage | Trigger | Effect |
|---|---|---|
| Overage protection | Up to 10 minutes of future capacity used | No throttling |
| Interactive delay | More than 10 minutes | New interactive operations wait 20 seconds |
| Interactive rejection | More than 60 minutes | New interactive operations are refused |
| Background rejection | More than 24 hours | Everything new is refused |

At 09:00, Power BI adds interactive load on top of the steady 75%. Usage goes above 100%, and the extra becomes **carryforward** (a debt). The debt is paid off only in time slots that have spare CU, and there are none. When the next hour is fully booked, users see `CapacityLimitExceeded`.

**Why the chart looks quiet.** A live view shows what is *running*. Throttling looks at what has been *spread forward and is still owed*.

**How to prove it,** on the Compute page of the Capacity Metrics app:

- **Utilization** shows a background band of about 75% from early morning.
- The **Interactive rejection** throttling chart goes above 100% near 09:00.
- **System events** shows the overloaded states.
- Open one time slot. It lists the Spark and Warehouse operations that make up the steady load.

**2. Production architectural fix**

1. **Stop today's throttling.**
   - Make the SKU (size) bigger for a short time, which pays off the debt faster.
   - Or pause and resume. This bills all the future usage at once and takes content offline. So use it only in an emergency.
2. **Know that moving the job time does not help.** A background job's cost is spread evenly over 24 hours, whenever it runs. So moving it from 02:00 to 22:00 still books the 09:00 time slots. Changing times helps only with interactive peaks.
3. **Move the ETL out of the shared pool.** Two options:
   - **On-demand billing for Spark.** Spark stops using capacity CU. It runs with no bursting (short use above the limit) and no smoothing, up to a maximum that an admin sets. Background jobs wait in a queue at that limit. For the Warehouse, the wider **on-demand billing** has a Data Warehouse category, but it is in **preview**.
   - **A separate capacity for ETL.** Throttling is per capacity. When one capacity creates data in OneLake and another reads it, the reader's throttling state applies.
4. **Add a safety net.**
   - **Capacity overage** is generally available and on by default for new F capacities. It has a 24-hour rolling limit, 25% by default. It pays for allowed extra usage instead of throttling, at three times the pay-as-you-go price. Use it for short peaks, not for a permanent load.
   - **Workspace-level surge protection** limits development and ad hoc (one-off) workspaces. Mark the BI workspace as Mission critical.
5. **Add guardrails.**
   - Alert on Capacity Overview Events in the Real-Time hub.
   - Check the 24-hour background percentage every day at 06:00. Alert at 60% (illustrative).

**3. Key trade-offs**

| Fix | Effect at 09:00 | Cost and risk |
|---|---|---|
| Change job times | None for background work | Free but useless |
| Scale to F128 | Steady load falls to about 38% | Double the capacity cost all day |
| Separate ETL capacity | BI fully separated | Two capacities to size. ETL alone needs about 48 CU |
| Spark on-demand billing | Removes the Spark part | Pay-as-you-go. Jobs queue at the CU limit |
| Overage | Takes short peaks | Higher price. Hides steady growth |
| Capacity surge protection | Protects BI | Refuses the night loads themselves |

**My choice:** Spark on-demand billing, with overage as the safety net. Add a separate capacity when the Warehouse part alone becomes too high.

#### Follow-up question and quick answer

> **Follow-up:** Could you pause the capacity at 08:55 each day to clear the debt?
>
> **Quick answer:** Pausing bills all the future spread usage immediately and makes content unavailable while paused. You pay the same CU hours in one amount and have an outage, and background work such as mirroring stops ([Q742](#sa-m15/h-q742-paused-capacity-leaves-monday-mirror-stale)). It is an emergency action, not a design.

> 🔗 **Go deeper:** [Fabric capacity: F SKUs, bursting, smoothing and throttling](#de-warehouse-showdown/h-fabric-capacity-f-skus-bursting-smoothing-and-throttling) · [How Fabric capacity works](#de-interview-tier2/h-q37-how-does-microsoft-fabric-capacity-work-cus-bursting-smoothing-and-throttling)

### Q816. Spark bursts throttling a shared F128

> **Scenario.** A software analytics firm's one-off Spark bursts keep slowing the F128 capacity that also serves customer reports. Options are a bigger size, a separate capacity for data engineering, or pay-per-use billing for Spark, still in preview. How do bursting, smoothing and cost predictability differ? What would you try first?

> **The idea:** Work on a shared capacity draws from one meter. One team's burst can slow another team's reports.

#### Architectural answer

**1. Root cause / core challenge**

Spark and the customer reports are counted on one meter. And the people who use too much are not the ones who get throttled.

- **Bursting** (short use above the normal limit). One CU equals two Spark vCores, so an F128 gives 256 vCores. The 3× burst factor allows 768. If a pool is sized to that maximum, one notebook can take all 768.
- **Smoothing.** Spark is a **background** operation. So its cost is spread over the next 24 hours of 30-second time slots.
- **Maths (illustrative).**
  - An F128 has 128 × 24 = 3,072 CU-hours a day.
  - One job at 768 vCores (384 CU) for two hours uses 768 CU-hours.
  - That is 25% of the day, added to every time slot.
  - Three such bursts leave the reports about a quarter of the capacity.
- **Who pays.** Reports are **interactive**.
  - After 10 minutes of future capacity is used, new interactive requests wait 20 seconds.
  - After 60 minutes they are refused.
  - After 24 hours everything is refused.
  - Running jobs are never throttled. So Spark finishes, while customers get `CapacityLimitExceeded`.

**How to prove it.** On the Compute page of the Capacity Metrics app, the Throttling charts go above 60 minutes. Opening a time slot shows that Notebook and Spark Job Definition items make up most background use. System events show interactive rejection.

**The claim about preview is out of date.** The Microsoft Learn pages for **On-demand billing for Spark** (old name: Autoscale Billing for Spark) have no preview label. The Fabric Updates blog has announced it as generally available.

The separate **on-demand billing** model that is set by category (hybrid and F0 capacities) is still in preview. Confirm it for your region.

**2. Production architectural fix**

1. **Limit the damage this week.**
   - In the Spark compute settings, turn on **Disable job-level bursting**. One job is then limited to the base 256 vCores.
   - Lower the maximum number of nodes on the ad hoc pools.
   - Turn on **workspace-level surge protection** to limit each workspace's share of CU over a rolling 24 hours. It is checked every five minutes, so the limit is soft. Mark the customer reporting workspace **Mission critical**.
2. **Try it first: a small, separate capacity with on-demand billing for Spark, only for the ad hoc workspaces.**
   - Spark on that capacity does not burst or smooth, and does not touch the F128.
   - You set a **maximum CU** limit. At the limit, interactive notebooks are throttled and batch jobs wait in a queue. The queue holds as many jobs as the maximum CU value.
   - Spark cost shows on its own meter in Cost Analysis.
   - Turning on-demand billing on or off, or lowering the maximum CU, cancels running on-demand Spark jobs. So change it outside working hours. It is not supported on trial or P SKUs.
   - Run it for two to four weeks to get real cost-per-job data. It is a setting on one capacity, so it is easy to undo.
3. **Keep the scheduled data loading (ELT) on reserved capacity.** It is predictable, and smoothing pays for its peaks from capacity you already own. Reading data across capacities works. Usage is billed to the capacity of the item that runs, and the reading capacity's throttling state decides whether a call is throttled.
4. **Decide from data.** Compare the on-demand meter with a reserved F SKU sized for the ad hoc peak, and with an F256. Then place workspaces by type: customer BI, scheduled data engineering and ad hoc work.
5. **Guardrails.** Set budgets on the on-demand meter and alerts on Real-Time hub capacity events. Set a pool rule: autoscale from one node, with a maximum below the burst limit.

**3. Key trade-offs**

| Option | Bursting and smoothing | Can you predict cost? | Separation |
|---|---|---|---|
| Bigger SKU (F256) | Both apply. The burst maximum doubles to 1,536 vCores | Fixed and can be reserved | None: Spark grows into the new space |
| Separate data engineering capacity | Both apply inside it | Fixed, two bills | Full, because throttling is per capacity |
| On-demand billing for Spark | Neither applies to Spark | Changes, but limited to maximum CU × hours | Full for Spark. Jobs queue at the limit |

If ad hoc demand is steady all day, reserved capacity costs less than pay-as-you-go. On-demand is better when demand comes in peaks and is mostly idle.

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn on capacity overage?
>
> **Quick answer:** Overage is generally available and on by default on new capacities, with a 25% rolling 24-hour limit. So check whether it is already on and billing you without anyone noticing. It charges a higher price for extra use instead of throttling. But it does not separate Spark from the reports: you pay to hide the problem. Keep it as an emergency buffer, not as the design.

> 🔗 **Go deeper:** [Fabric capacity: F SKUs, bursting, smoothing and throttling](#de-warehouse-showdown/h-fabric-capacity-f-skus-bursting-smoothing-and-throttling) · [9. Fabric: a BI-only capacity and a T-SQL mart](#de-warehouse-showdown/h-9-fabric-a-bi-only-capacity-and-a-t-sql-mart) · [Q742. Paused capacity leaves Monday mirror stale](#sa-m15/h-q742-paused-capacity-leaves-monday-mirror-stale)

### Q817. Mirrored table history vacuumed after an outage

> **Scenario.** A parcel company builds silver tables step by step by reading older versions (time travel) of Fabric-mirrored Azure SQL tables. After a three-day pipeline outage, the job fails because needed versions are gone, and a full reload takes a day. What removed them, and how should step-by-step reads from mirrored data be designed?

> **The idea:** Mirroring cleans up old file versions on its own schedule. Don't build a pipeline that needs versions longer than that.

#### Architectural answer

**1. Root cause / core challenge**

Mirroring (a live copy of a database into Fabric) looks after its Delta tables for you. That includes `VACUUM` (deleting old, unused files).

- Microsoft Learn says mirroring "automatically runs vacuum". It removes files that the current Delta log no longer uses, once they are older than the retention time.
- For mirrors created in the portal after the middle of June 2025, the default retention is **one day**. Older mirrors have a default of seven. The REST API page still says seven, so read the real value.
- The copy process merges source changes into the target table all the time, as often as every 15 seconds. Every merge makes a new version and leaves some files unused.

The job compared `VERSION AS OF` its saved version with the current one. Within a day of the outage, the files for the saved version were deleted. The design depended on a retention time that it did not control.

There is a second trap. **Change data feed (CDF, a record of row changes) does not avoid this by itself.** Delta's `_change_data` files "follow the retention policy of the table". A CDF reader that is later than the retention time fails in exactly the same way.

**How to prove it.** Read the **Delta table management** setting (or `retentionInDays` in the item definition). Then run `DESCRIBE HISTORY` through a lakehouse shortcut (a link to the table). Compare the commit time of the saved version with the retention time.

**2. Production architectural fix**

1. **Today: increase the retention.** Set `retentionInDays` higher than the longest outage you want to survive, for example 7 to 14 days. The API allows 1 to 30. Then do one full reload. Mirroring storage is free up to 1 TB per CU, so extra history mostly uses up free storage space.
2. **Read changes, not full copies.** Turn on **Delta change data feed** for the mirrored database. Microsoft Learn lists these extended features as generally available, billed by the compute used to process real changes.
   - CDF records only changes made after you turn it on.
   - Read it from Spark through a **lakehouse shortcut** to the mirrored table. Microsoft Learn says you cannot query CDF directly on the mirrored item.
   - Keep the last processed version in a control table that you own. Move it forward only after the silver (cleaned data) write is committed.
3. **Keep your own log of changes.**
   - Add each CDF batch, with `_change_type` and `_commit_version`, to a bronze (raw) Delta table in your own lakehouse, with a long retention.
   - Build silver from bronze. Then a rebuild never needs the mirror's history again.
4. **Before reading, check that the start version still exists.**
   - If it is gone, do not fall back to a full reload that takes a day. Do a limited catch-up instead.
   - Read by **watermark** (the last change time you processed) on a `LastModifiedUtc` column that the source maintains.
   - Also compare keys on both sides to find deleted rows, which a watermark cannot see.
   - If mirroring reloads a table from the start (reseeds), treat its history as broken and use the same catch-up. Check the Azure SQL mirroring documents for what causes a reseed.
5. **Guardrail.** The orchestrator (the scheduler), not the job itself, alerts when the last processed commit is older than half of the retention time.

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

- **Longer retention** costs storage and has a maximum of 30 days. It gives you more time, but does not make the design correct.
- **CDF** is a paid extra. It writes extra `_change_data` files and records nothing before you turn it on. But you no longer compare whole tables.
- **Your own bronze change log** means one more copy and one more job to run. It is the only part where you choose the retention.
- **Watermarks** miss deletes, and clock differences (skew) can cause errors. Keep them as a backup, not the main path.
- **If silver can be one day old,** a watermark copy directly from Azure SQL avoids mirroring completely. The cost is extra load on the source.

#### Follow-up question and quick answer

> **Follow-up:** Why not stream from the mirrored table with Structured Streaming and a checkpoint (saved position)?
>
> **Quick answer:** A Delta streaming source follows the same retention time. If the stream is down longer than that, the files at its saved position are gone, and it fails or skips data, depending on the options. Streaming is a good way to read, but you still need retention longer than your longest outage, and your own bronze log.

> 🔗 **Go deeper:** [Time travel and the two retention clocks](#de-delta-streaming/h-time-travel-and-the-two-retention-clocks) · [Fabric mirroring: zero-ETL replication](#de-oltp-ingestion/h-fabric-mirroring-zero-etl-replication) · [Watermark rules that prevent lost rows](#de-cheatsheet/h-watermark-rules-that-prevent-lost-rows)

### Q818. ADLS shortcut identity exposes HR files

> **Scenario.** A bank adds an ADLS Gen2 shortcut (link) to a Fabric lakehouse, through a connection using a service principal with wide read rights. Analysts with no access lists on that storage can now read restricted HR files. Why does the shortcut skip storage permissions? How do you redesign connections and OneLake security roles?

> **The idea:** A shortcut with a stored login reads storage as that login. Access must then be limited inside Fabric.

#### Architectural answer

**1. Root cause / core challenge**

ADLS shortcuts (links from OneLake to files in storage) always use **delegated** access. The person who creates the shortcut gives it a credential (a login). Microsoft Learn says "all access to that shortcut is authorized by using that credential".

So storage checks its permissions (RBAC roles and ACLs) for the service principal (an app login), never for the analyst. The analysts' missing permissions were never checked.

After storage says yes to the service principal, Fabric decides who may read the shortcut path:

- **Workspace Admins, Members and Contributors.** OneLake security roles do not limit them at all. If analysts are Contributors, no role can protect HR.
- **Viewers and users with item ReadAll.** They get data through the lakehouse's default **DefaultReader** role. That role covers everything in the item, including the shortcut.
- **SQL analytics endpoint in delegated mode, and Direct Lake on SQL.** These read with the item owner's identity, and then apply OneLake security roles.

So the design gave every lakehouse reader the service principal's wide read rights. This is called the "confused deputy" problem: a powerful middle system acts for people that the storage cannot see.

**How to prove it:**

- In the storage account's `StorageBlobLogs`, reads of the HR path show the service principal's object ID, not the analysts' IDs.
- In Fabric, list the workspace roles. Check the lakehouse's OneLake security roles for a DefaultReader that nobody changed.

```kusto
// shape only - check column names in the StorageBlobLogs reference
StorageBlobLogs
| where TimeGenerated > ago(14d) and Uri has "/hr/"
| summarize reads=count() by RequesterObjectId, AuthenticationType
```

**2. Production architectural fix**

1. **Stop the leak.**
   - Delete the shortcut. The files stay in storage.
   - Remove the service principal's data role on the whole account, and change its secret (rotate).
   - Use the storage logs to report what was read, and by which Fabric work.
2. **Give the connection identity access to only the data, not the whole account.**
   - Choose a **workspace identity** (it belongs to one workspace), or one service principal for each data area.
   - Give it **Storage Blob Delegator** on the account. Add ACLs (folder permissions) only on the folders that this data area may show. Microsoft Learn documents this "Delegator + ACL" model for ADLS shortcuts.
   - The identity needs the *Generate a user delegation key* action. Microsoft Learn warns that this requirement will be enforced.
3. **Keep sensitive shortcuts separate.**
   - Put HR in its own workspace and lakehouse, reached through its own connection.
   - Only HR data owners may *use* that connection. You need permission on a connection to use it in a shortcut. So connection permissions control who can create new paths to HR.
4. **Fix workspace roles.** In any workspace with sensitive shortcuts, analysts should be **Viewers**, never Contributors.
5. **Replace DefaultReader.**
   - Edit or delete DefaultReader. OneLake security refuses access unless a role allows it. So without DefaultReader, readers see only what a role gives them.
   - Create OneLake security roles for folders or tables. Add row-level security (RLS) and column-level security (CLS) where tables need them.
   - Share HR data with other teams only as prepared tables, through a OneLake-to-OneLake shortcut. By default it passes the caller's own identity.
6. **Close the gaps in the query engines.**
   - Set the SQL analytics endpoint to **user's identity** mode.
   - Build semantic models (Power BI data models) with **Direct Lake on OneLake**, so OneLake roles apply the whole way.
7. **Guardrails.**
   - Run a scheduled job that lists shortcuts and their connections through the REST APIs. It flags any connection whose identity has data roles on a whole account.
   - Require approval for every new external connection.

```mermaid
flowchart LR
  A["Analyst"] --> L["Lakehouse shortcut path"]
  L --> R{"OneLake security<br/>role allows path?"}
  R -->|"no"| D["Denied"]
  R -->|"yes"| C["Connection identity<br/>Delegator plus ACLs"]
  C --> S["Storage Account<br/>HR directory excluded"]
```

**3. Key trade-offs**

- **More connections and workspaces** mean more identities to rotate and more roles to maintain. Use workspace identities, so you do not handle secrets.
- **Delegator plus ACLs** is exact, but new ACL rules are not copied to files that already exist. Set default ACLs, and update the old files once.
- **Removing DefaultReader** stops current readers until you give them new roles. Do it in steps. Role changes take about five minutes to apply, and group membership changes about an hour.
- **Choose differently** if the bank needs storage ACLs to be the only rule for each user. Then do not use shortcuts for HR. Instead, copy prepared data with names removed (de-identified) into Fabric.

#### Follow-up question and quick answer

> **Follow-up:** Can't we make the ADLS shortcut pass the analyst's own identity, so that storage ACLs apply?
>
> **Quick answer:** Not for external shortcuts: Microsoft Learn lists them as delegated only. Passing the user's identity works only for OneLake-to-OneLake shortcuts in the same tenant. If storage ACLs for each user must decide access, query storage directly with the user's credentials, outside OneLake, or copy those ACL rules into OneLake roles.

> 🔗 **Go deeper:** [Q739. Open engine bypassing masking via storage](#sa-m15/h-q739-open-engine-bypassing-masking-via-storage) · [Identity is the perimeter](#sec-zero-trust/h-identity-is-the-perimeter) · [Managed identities and workload identity federation](#azs-security/h-managed-identities-and-workload-identity-federation)

### Q819. S3 shortcut egress after 2 GB compaction

> **Scenario.** A streaming media company links 400 TB of Amazon S3 click data into OneLake with shortcuts. The data team then merges files into 2 GB each, as Spark guidance said, and AWS outgoing costs rise six times. This happens because notebooks reread the same data. Why did merging make it worse, and when should you copy instead?

> **The idea:** A local cache only holds files up to a size limit. Bigger files can be fetched from the other cloud again and again.

#### Architectural answer

**1. Root cause / core challenge**

The shortcut cache (a saved local copy) has a size limit for each file. Compaction (joining small files into big ones) made every file larger than that limit.

How OneLake **shortcut caching** works:

- You turn it on for each workspace (Workspace settings, OneLake tab).
- It keeps files read through an S3, S3-compatible, GCS or on-premises gateway shortcut for 1 to 28 days. Each access starts the time again.
- It fetches a file again when the remote copy is newer.
- Microsoft Learn: "Individual files greater than 1 GB in size aren't cached."

Before compaction, most clickstream (website click) files were small enough to cache. The first read paid egress (the charge for data leaving AWS). Later notebook reads came from OneLake.

At 2 GB, **no file can be cached**. Now every read by every notebook leaves AWS.

S3 shortcuts are read-only, so the compaction ran in AWS. But it replaced every file, so the warm cache became useless at once.

The Spark advice was right, but for the wrong place. Large files help reads where the data lives. Across two clouds, repeated reads matter most.

The sixfold cost is simply the number of repeat reads. For example, notebooks may read the same busy 30 days about six times a week (illustrative).

**How to prove it:**

- List the file sizes: every file is above 1 GB.
- In each workspace that reads the shortcut, check if caching is on and how long it keeps files.
- Turn on S3 server access logs or CloudTrail data events. The same files are read again and again by the IAM user (AWS login) of the Fabric connection.

**2. Production architectural fix**

1. **Today: stop the repeated reads.**
   - Turn on caching in every workspace that reads the data. Keep files long enough to match how often they are used again, for example 7 to 14 days.
   - Move readers into fewer workspaces. The cache belongs to one workspace. So readers elsewhere, for example through OneLake-to-OneLake shortcuts, may not benefit. Test it.
2. **Rewrite the busy period with files below the cache limit.**
   - On the AWS side, compact recent partitions again to about 256 to 512 MB (illustrative), well under 1 GB.
   - This pays egress for the busy period one more time, but then the cache works.
   - Agree the file size of the AWS compaction job in writing with the team that produces the data.
3. **Copy the data that is busy and read again and again.**
   - Save the busy period, say the last 90 days, as a Delta table that Fabric owns. Use a Spark job or Copy job that reads only new S3 folders (incremental).
   - Then you pay egress **once per byte**, not once per read.
   - You can arrange this copy for Fabric engines (V-Order, adaptive file sizes). It also gets OneLake security like any lakehouse table.
4. **Keep the shortcut for old data** that is rarely read, such as for audits and occasional backfills.
5. **Guardrails.**
   - A weekly report from AWS logs of bytes read for each external shortcut, and a budget alert on reads between clouds.
   - A "shortcut or copy" review when you add any dataset above a few TB (illustrative).

**When to copy and when to use a shortcut:**

| Sign | Shortcut | Copy |
|---|---|---|
| Reads of each byte | About once | Many, by several teams |
| Freshness | Must see source changes at once | A delay from batch loading is fine |
| File sizes | Under 1 GB, or reads are rare | Large files, or a layout you cannot control |
| Ownership | The source team must stay the official record | You need your own layout, maintenance and retention |
| Where data may be stored | Data must not be stored outside AWS | It may be stored in Azure |

**3. Key trade-offs**

- **Copying** adds OneLake storage, a pipeline to run and a second copy to control, including deleting data for privacy requests. In return, a changing egress cost becomes a fixed one-time cost.
- **Smaller files under the cache limit** make reads on the S3 side a bit less efficient and create more files. The cache helps only if the same workspace reads again within the retention time.
- **Cached data is checked for freshness.** OneLake fetches a file again when the remote copy is newer, so it is safe. But each new fetch costs egress.
- **Choose differently** if data really is read only once, such as for a monthly model training run. Then a shortcut with no cache is cheapest.

#### Follow-up question and quick answer

> **Follow-up:** Could the AWS side just make egress cheaper instead?
>
> **Quick answer:** You can negotiate network prices and private links with the providers, but that does not change how many times you read. The design problem is reading the same bytes many times across two clouds. Fix that first, with a copy or a cache, and then negotiate the price.

> 🔗 **Go deeper:** [Q741. Removing the nightly Snowflake to OneLake copy](#sa-m15/h-q741-removing-the-nightly-snowflake-to-onelake-copy) · [4. Killer four: small files](#de-spark-internals/h-4-killer-four-small-files) · [OPTIMIZE: paying the small-file tax](#de-delta-streaming/h-optimize-paying-the-small-file-tax)

### Q820. Databricks gold tables slow in Direct Lake

> **Scenario.** A sportswear brand's gold (final) tables are written by Azure Databricks and shown in Fabric through shortcuts for Direct Lake reports. Report charts are slow, while the same tables rewritten by Fabric Spark are fast. What differs in file layout, and where should gold tables be built to serve Power BI?

> **The idea:** **Direct Lake** loads lake files into Power BI's memory. File and row group layout then affects report speed.

#### Architectural answer

**1. Root cause / core challenge**

Direct Lake (a Power BI mode that reads lake files) does not query Parquet files directly. It **converts** (transcodes) column data into VertiPaq segments (Power BI's memory format). So some file details matter a lot to it, which other tools hardly notice:

- **Row groups become segments.** Each Parquet row group (a block of rows) becomes one column segment. Microsoft Learn recommends 1 to 16 million rows per row group, and warns that small or uneven row groups slow queries. Many row groups also mean many small value lists (dictionaries) to merge into each column's main dictionary on a first (cold) load.
- **V-Order.** Fabric's V-Order sorts and encodes Parquet so it compresses better (RLE compression). Power BI's engine can then work on compressed data, and loading is faster. V-Order is added by Fabric when it writes files. Databricks does not add it. Databricks files are valid Parquet, but tuned for its own engine.
- **Deletion vectors** (markers for deleted rows). Databricks `MERGE`, `UPDATE` and `DELETE` on such tables only mark rows as deleted. Direct Lake must load these markers on every cold load. Direct Lake can read both deletion vectors and column mapping, so this costs time but the results are correct.
- **Background rewrites.** Predictive optimisation and liquid clustering `OPTIMIZE` rewrite files in the background. Each rewrite breaks **incremental framing** (loading only what changed). So the model is converted again from the start.
- **File skipping does not carry over.** Microsoft Learn says Direct Lake does not use Delta or Parquet statistics to skip files or row groups. Liquid clustering helps Databricks SQL, not the report.

The Fabric Spark rewrite was fast because of V-Order and Fabric's file and row group layout. V-Order is **off by default** in new Fabric workspaces. So confirm that the rewrite ran with it on, through a read-heavy resource profile, a setting or `OPTIMIZE ... VORDER`.

**How to prove it.** Run Delta Analyzer (from semantic-link-labs) on both copies. Compare file counts, row group counts and sizes, and the V-Order flag. Then compare cold and warm times of the report visuals, and check `INFO.STORAGETABLECOLUMNSEGMENTS()` after a framing.

**2. Production architectural fix**

1. **Decide where the data for reports is created.** Keep Databricks as the producer of silver and of the shared gold business logic. Create a **copy for reports that Fabric owns**, of the tables that Power BI reads. Microsoft Learn's own advice for mirrored catalogs is to think about an extra V-Ordered layer, modelled for reports, when the source layout cannot meet speed needs.
2. **Choose the engine for that copy.**
   - **Fabric Spark** if the team writes PySpark. Set V-Order on the table, or use the `readHeavyForPBI` resource profile. Keep runtime defaults such as adaptive file size and auto compaction.
   - **Fabric Warehouse** if the gold logic is T-SQL. V-Order is on by default and maintenance is automatic. Turning V-Order off applies to the whole warehouse and cannot be undone.
3. **Load only changes.** Read the Databricks gold tables through the shortcut, preferably with change data feed. Add rows or `MERGE` into the report table. Prefer designs that **mostly add rows**, because overwriting destroys incremental framing.
4. **Do not let two engines maintain one table.** Running Fabric `OPTIMIZE` on the Databricks table through a writable shortcut gives two writers at the same time. Databricks predictive optimisation would also undo the layout. One table needs one maintainer.
5. **Guardrails.**
   - Run Delta Analyzer checks in the build (CI). Check the row group size range and V-Order. Also check file count against the Direct Lake limit for your SKU (5,000 files and row groups per table on F64 and F128).
   - Use Direct Lake on OneLake, which fails instead of silently switching to a slower method.
   - Run compaction weekly, not every night.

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

| Option | Good side | Cost |
|---|---|---|
| Read Databricks gold through a shortcut | One copy, one pipeline | No V-Order. Rewrites cause cold reloads. Slow visuals |
| Copy for reports, made with Fabric Spark | Fast Direct Lake. Mostly adds rows | A second copy, more Fabric CU, data history across two platforms |
| Copy for reports in Fabric Warehouse | V-Order and maintenance by default | Rewrite gold in T-SQL. Warehouse CU |
| Import mode (data loaded into Power BI) | The fastest queries | Refresh time slots and duplicated data |

Stay on the shortcut if the tables are small, a few million rows, where the conversion cost is small.

#### Follow-up question and quick answer

> **Follow-up:** Would a mirrored Azure Databricks catalog fix it, instead of raw ADLS shortcuts?
>
> **Quick answer:** It fixes control of access and finding data, because it syncs Unity Catalog metadata. But it still uses shortcuts to the files that Databricks wrote, so the layout problem stays; Microsoft Learn says mirrored catalogs keep the source layout. You still need a V-Ordered copy for heavy Direct Lake use.

> 🔗 **Go deeper:** [Predictive optimization: maintenance you don't schedule](#de-delta-streaming/h-predictive-optimization-maintenance-you-don-t-schedule) · [Fabric Warehouse vs Fabric Lakehouse](#de-warehouse-showdown/h-fabric-warehouse-vs-fabric-lakehouse) · [9. Fabric: a gold aggregate as a materialized lake view](#de-elt-medallion/h-9-fabric-a-gold-aggregate-as-a-materialized-lake-view-spark-sql-shape-only)

## Delta Lake internals: concurrency, small files, clustering, deletion vectors and VACUUM (Q821–Q829)

**Delta Lake** adds a transaction log on top of data files. These cases show how writes, file layout and clean-up affect speed and safety.

### Q821. Six streaming MERGEs colliding on one trips table

> **Scenario.** A taxi platform runs six streaming MERGE jobs at once into one Delta trips table partitioned by date. At peak, 30% of micro-batches fail with concurrent modification conflicts, and retries pile up. Why does optimistic concurrency reject them? Do you fix it with partition filters, row-level concurrency or a single writer?

> **The idea:** Delta lets writers work without locks, then checks for clashes when saving. Keep writers apart, or use one writer.

#### Architectural answer

**1. Root cause / core challenge**

Delta has no lock server. Each MERGE (update and insert in one step) records the version it read and the files it read. It then writes new files and tries to save (commit) the next version. If another commit got there first, the loser checks whether that commit changed something it read:

- **`ConcurrentAppendException`**: another writer added files in a partition that this MERGE read (anywhere, in a table with no partitions).
- **`ConcurrentDeleteReadException`**: another writer removed (rewrote) a file that this MERGE read.

At busy times, all six jobs update trips that started today. So all six read today's `date` partition. One commit succeeds and the others fail. The failed job restarts and runs the same small batch (micro-batch) again, while more commits arrive. That is the storm of retries.

Two things often make it worse:

- **A MERGE condition only on `trip_id`.** Nothing limits which files the MERGE reads. So even a late fare correction for last Tuesday collides with today's writers.
- **Compaction without deletion vectors.** On such tables, MERGE and OPTIMIZE (including auto compaction) can conflict.

Row-level concurrency (checking conflicts per row) is not a switch you can just turn on here. It finds conflicts by row instead of by file. But Microsoft Learn requires Databricks Runtime 14.3 LTS or above, deletion vectors, and **a table with no partitions**.

The liquid clustering page adds that turning off row tracking also turns it off.

Even then, two jobs that update the *same trip row* still conflict. That is exactly what six streams for trip stages (accepted, started, location, completed, fare, rating) do.

**How to prove it:**

- Group the failed batches by exception class.
- In `DESCRIBE HISTORY`, find which job won each conflicting version.
- Check the six streams for the same `trip_id`s within one trigger interval. If there is a lot of overlap, row-level concurrency cannot be the fix.

**2. Production architectural fix**

1. **Stop the storm today.**
   - Add clear partition filters to the MERGE condition, built from the dates in each batch.
   - Make the MERGE safe to repeat (idempotent) with a sequence check, so a repeated batch does no harm.
   - Retry at the job level with a random wait (jitter), not in a fast loop.
   - Turn on deletion vectors, once every reader supports them, so OPTIMIZE stops colliding with the MERGEs. Never run ZORDER on this table: MERGE plus `OPTIMIZE ZORDER BY` can conflict even with row-level concurrency.
2. **Lasting fix: one writer.**
   - Change the six streams into one event shape and join them with `unionByName`. Then reduce each micro-batch to one row per `trip_id` with the latest value of each field.
   - Run **one MERGE per micro-batch** from one checkpoint (saved position). A single writer cannot conflict with itself.
   - To limit the damage from one bad source, let each source only add rows (blind append) to a `trip_events` bronze table. Plain INSERTs never conflict under the default WriteSerializable isolation level. The single MERGE stream then reads that table.
3. **Change the layout for more room.** Move the table to liquid clustering (see [Q822](#sa-m17/h-q822-device-by-hour-partitions-to-liquid-clustering)). Then row-level concurrency lets the few other writers, such as GDPR deletes and backfills, work at the same time on different rows.
4. **Guardrail.**
   - Alert on the number of conflict errors per hour.
   - Make "one streaming writer for each table that gets updates" a design review rule.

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

- **Partition filters** cost almost nothing, but they help only when writers touch different dates. At busy times they all touch today.
- **Row-level concurrency** needs a new table layout, a recent runtime and readers that support deletion vectors. Microsoft Learn notes it can add run time. It does nothing for updates to the same row.
- **A single writer** adds one step to combine the data, and ties the six sources together. One bad source can stop all of them, unless bronze sits between them.
- **Serializable isolation** (the strictest level) only adds conflicts. Stay on WriteSerializable.
- **Choose differently** when writers really own separate rows, such as one stream per region. Then parallel writers on a liquid clustered table work well.

#### Follow-up question and quick answer

> **Follow-up:** Why not make the six jobs take turns with an external lock, such as a blob lease?
>
> **Quick answer:** A lock held for a whole MERGE gives you one writer at a time, with more ways to fail. The lease can expire during a commit, and the slowest job may never get a turn. You pay the cost of working one at a time. You don't get the gain of putting six streams into one MERGE. Build the single writer on purpose instead.

> 🔗 **Go deeper:** [Optimistic concurrency: how two writers agree](#de-delta-streaming/h-optimistic-concurrency-how-two-writers-agree) · [Deletion vectors](#de-delta-streaming/h-deletion-vectors-crossing-out-a-line-instead-of-reprinting-the-book) · [Idempotency patterns](#de-cheatsheet/h-idempotency-patterns)

### Q822. Device-by-hour partitions to liquid clustering

> **Scenario.** A vehicle data company partitions an 800 GB Delta table by device and hour. It now has 40 million files, queries spend minutes planning and listing, and the nightly OPTIMIZE never finishes. What was wrong with the partition choice? How do you move to liquid clustering without stopping data loading?

> **The idea:** Too many partitions create millions of tiny files. **Liquid clustering** organises data without fixed folders.

#### Architectural answer

**1. Root cause / core challenge**

The partition key multiplies two counts of different values (cardinality). As an illustration, 5,000 devices × 8,760 hours gives about 44 million possible partitions a year. Each holds only a few kilobytes.

The numbers confirm it: 800 GB ÷ 40 million files is about **20 KB per file**. The Microsoft Learn advice is clear:

- Do not partition a table smaller than 1 TB.
- Each partition should hold at least 1 GB.

Three costs follow:

- **Planning.** Queries read the Delta log, not the folders. But the log snapshot has one entry, with statistics, for each file. The driver (the main Spark machine) must rebuild and filter forty million entries before any task starts.
- **Listing.** `VACUUM` in its default FULL mode lists the whole table folder: millions of folders.
- **OPTIMIZE cannot succeed.** It cannot combine files from different partitions, and each device-hour folder has only a few tiny files. So it visits tens of millions of partitions, creates files that are still small, and starts again the next night.

**How to prove it:**

- `DESCRIBE DETAIL` gives `numFiles` and `sizeInBytes`.
- In `system.query.history`, compare `compilation_duration_ms` (loading metadata and planning) with `execution_duration_ms` for the slow queries.

**2. Production architectural fix**

1. **Limit the damage tonight.**
   - Stop the OPTIMIZE of the whole table.
   - Switch to `VACUUM … LITE` (Databricks Runtime 16.1 and above). It finds files to delete from the transaction log instead of listing folders.
2. **Choose the new layout.**
   - Cluster (group related rows in the same files) by `(device_id, event_ts)`. Microsoft Learn says to use the original timestamp, not an hour column made from it.
   - At 800 GB, keep to two keys.
   - For a Unity Catalog managed table, `CLUSTER BY AUTO` is another choice.
3. **Path A, change the table in place (Databricks Runtime 18.1 and above):** `ALTER TABLE … REPLACE PARTITIONED BY WITH CLUSTER BY`.
   - Batch readers have no downtime. Batch writers have none on 15.4 LTS and above.
   - Streams must restart. With schema tracking, they continue without losing commits. Without it, restart them with a new checkpoint and a start version.
   - Partition columns that you keep become **hierarchical** keys (keys applied first). Microsoft Learn warns against such keys with very many different values. So remove that property for `device_id`.
   - Then cluster all data again with `OPTIMIZE … FULL`. Changing columns causes a big first clustering run, which is fine at 800 GB.
   - To go back, use `RESTORE`. So do not VACUUM the old files until you have approved the result.
4. **Path B, a second copy of the table (shadow table).** Use it for older runtimes, or for a Lakeflow streaming table, which cannot be converted. For those, change the pipeline definition to `CLUSTER BY` instead.
   - Create `telemetry_lc` with `CLUSTER BY`.
   - Copy old data from `VERSION AS OF V` with INSERTs of one day at a time. Above the size limits, they cluster the data as they write.
   - Copy new commits with a stream that reads the old table from `startingVersion` V+1. This works when data is only added. Use the change data feed if MERGEs also write to the table.
   - To switch over, pause ingestion for a few minutes and let the copy stream finish. Then swap names with `ALTER TABLE … RENAME TO`, and restart ingestion on the new table.
5. **Guardrail.**
   - Require a review for any `PARTITIONED BY` on tables under 1 TB.
   - Alert when `sizeInBytes / numFiles` falls below a set minimum.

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

| Choice | Good side | Cost or risk |
|---|---|---|
| Change the table in place | No copy, very little downtime | Needs 18.1+. Moves to writer 7 and reader 3, and you cannot go back: `DROP FEATURE` cannot remove row tracking ([Q826](#sa-m17/h-q826-liquid-clustering-upgrades-the-table-protocol)) |
| Shadow table | Works on any runtime. Easy to undo | Double storage for a while. Copy logic. A short pause for writers |
| CLUSTER BY AUTO | Keys follow how you use the data | Managed tables only. Needs predictive optimization and query history |

#### Follow-up question and quick answer

> **Follow-up:** Why not partition by date and Z-order by device instead?
>
> **Quick answer:** At 800 GB, daily partitions hold about 2 GB each, so the partition size is fine. But Z-order rewrites whole partitions, predictive optimization never runs it, and a partitioned table gets no row-level concurrency. Liquid clustering on `(device_id, event_ts)` skips the same files and does the work in small steps.

> 🔗 **Go deeper:** [OPTIMIZE: paying the small-file tax](#de-delta-streaming/h-optimize-paying-the-small-file-tax) · [Killer four: small files](#de-spark-internals/h-4-killer-four-small-files) · [Q710. Random device UUID clustering key never converges](#sa-m15/h-q710-random-device-uuid-clustering-key-never-converges)

### Q823. Nightly four-column Z-order on 60 TB

> **Scenario.** A card company runs OPTIMIZE ZORDER BY on four columns of a 60 TB transaction table every night. Each run takes nine hours and rewrites most of the table, and skipping files by any one column barely improved. Why does Z-ordering behave this way, and what proof would justify moving to liquid clustering?

> **The idea:** Sorting by many columns helps each one less. Rewriting the same data every night costs a lot for little gain.

#### Architectural answer

**1. Root cause / core challenge**

**Z-order sorts whole partitions again.** It puts each row's four values on one curve that fills all the space. Then it rewrites files so that rows close together on the curve are in the same files.

Microsoft Learn says Z-ordering is "not idempotent but aims to be an incremental operation". So its run time may not go down. A repeat run does nothing only on a partition that got *no* new data.

A card ledger (record of card payments) gets more than new swipes. Payments being settled, reversals and refunds disputed by customers (chargebacks) are MERGEd into weeks of history every night. So most partitions, or the whole table if it has none, count as "changed".

They are sorted again in full. That explains nine hours and most of 60 TB rewritten.

**Four columns weaken the grouping.** Microsoft Learn says Z-order "effectiveness drops with each extra column". With four columns mixed, each file still has a wide min/max range on any *one* column. So a filter on `card_id` alone still matches most files. Z-ordering a column without statistics (by default, columns after the first 32) wastes compute.

**Other costs:**

- `OPTIMIZE ZORDER BY` can conflict with MERGEs running at the same time, even on tables with deletion vectors or row-level concurrency.
- Predictive optimization never runs ZORDER and ignores Z-ordered files. So the table gets no automatic maintenance.

**2. Production architectural fix**

Collect the proof first. That is what the senior interviewer is really asking.

1. **Measure how much is rewritten for each new byte.** From `DESCRIBE HISTORY`, take `numRemovedBytes` for each OPTIMIZE run. Compare it with the data that arrived that night. As an illustration, 40 TB rewritten for 300 GB of new and changed data is about 130×.
2. **Measure file skipping for each column.** In `system.query.history`, calculate `pruned_files / (pruned_files + read_files)` for types of query that filter on one column. Do this before and after a nightly run. Open the query profile of two important queries to see how many files are skipped at the scan.
3. **Test on a sample (pilot).**
   - Make a deep clone (full copy) of a typical part, for example 90 days.
   - Run `ALTER TABLE … CLUSTER BY` with two to four possible keys, then `OPTIMIZE … FULL`.
   - Run a week of real queries and a week of incremental loads again.
   - Compare with limits you agreed before: files skipped for each column, minutes of OPTIMIZE per day and bytes rewritten per day.
   - Think about the sample size. Microsoft Learn says more keys hurt filters on one column in tables under 10 TB, and the difference almost disappears as tables grow. So a small test can make four keys look worse than they will be at 60 TB.
4. **Move over.**
   - Stop the nightly ZORDER first, because clustering and ZORDER do not work together.
   - If the table has no partitions, use `ALTER TABLE … CLUSTER BY` directly.
   - If it is partitioned by date, use `REPLACE PARTITIONED BY WITH CLUSTER BY` (18.1 and above). The date becomes a hierarchical key, which suits a column with few different values.
   - Cluster history again in parts with `OPTIMIZE … FULL WHERE`, newest first, over several nights. You can still read the old Z-ordered files during this time.
5. **Normal running.** Run incremental OPTIMIZE every hour or two, or use predictive optimization on a managed table. You can also use `CLUSTER BY AUTO`, starting with the four columns. Set targets (SLOs) for nightly bytes rewritten and for file skipping.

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

- **Liquid clustering** needs writer version 7 and reader version 3. Every outside reader of the table must support them, so list those readers first.
- **The one-time full clustering** of 60 TB takes hours of compute. Spread it out with `FULL WHERE` parts.
- **Incremental clustering** leaves the newest data partly unclustered between runs. That is fine for nightly reports, but check fraud queries that scan the last hour.
- **Choose differently:** if queries really filter on only one or two columns, Z-order only the newest partitions (`OPTIMIZE … WHERE`) as a cheap short-term fix. It still gets worse where late MERGEs change data.

#### Follow-up question and quick answer

> **Follow-up:** The test shows that liquid clustering skips only slightly more files than Z-order. Do you still move?
>
> **Quick answer:** Probably yes, if nightly rewrite volume and OPTIMIZE time fall a lot. The same file skipping for much less maintenance cost, plus row-level concurrency for the settlement MERGEs, is a clear gain. If neither cost nor conflicts improve, keep Z-order and use it only on recent partitions.

> 🔗 **Go deeper:** [ZORDER (legacy) vs liquid clustering](#de-delta-streaming/h-zorder-legacy-vs-liquid-clustering) · [Q28. Liquid clustering vs partitioning and ZORDER](#de-interview-tier2/h-q28-liquid-clustering-vs-partitioning-and-zorder-what-changed-and-how-would-you-migrate) · [Q711. Scattered MERGE churn on a balance table](#sa-m15/h-q711-scattered-merge-churn-on-a-balance-table)

### Q824. Predictive optimization coverage gaps

> **Scenario.** After moving to Unity Catalog, an online shop team turns off its nightly OPTIMIZE and VACUUM jobs, because predictive optimization is on by default. Three months later, storage has doubled and queries on half the tables are slower. Which tables did predictive optimization skip, why, and how do you check its coverage?

> **The idea:** Automatic maintenance covers only some tables. Check which ones qualify before you switch off your own jobs.

#### Architectural answer

**1. Root cause / core challenge**

"On by default" means that *tables that qualify get the setting from above*. Predictive optimization (Databricks running maintenance for you) runs `OPTIMIZE`, `VACUUM` and `ANALYZE` (and refreshes full-text indexes) **only on Unity Catalog managed tables**. Microsoft Learn's limits leave out **external tables** (files you manage yourself) and tables that you receive through OpenSharing.

A move to Unity Catalog usually registers the existing ADLS folders as external tables with `LOCATION`. That is very likely the "half". Those tables have had no compaction, no statistics and no file clean-up since the nightly jobs stopped.

Other reasons a table is left out:

- **No commit since it was turned on.** A table needs a commit from Azure Databricks compute before predictive optimization applies. So tables that are not used are never checked.
- **A `DISABLE` setting** on the catalog, schema or table. It wins over the account setting, even if the account is turned on later.
- **Serverless compute cannot reach the storage.** A firewall or Private Link gap makes operations fail with `FAILED: PRIVATE_LINK_SETUP_ERROR`.
- **Z-ordered tables.** Predictive optimization does not run ZORDER and ignores Z-ordered files. So their layout gets worse over time.
- **Region or plan.** You need the Premium plan and a supported region.
- **Skipped because not worth it.** The operation was checked and judged to cost more than it gains.

Storage can double even where it *does* run:

- VACUUM follows `delta.deletedFileRetentionDuration`. So a table set to 90 days keeps 90 days of rewritten files.
- Conversions with `SET MANAGED` keep the old data for 14 days.
- Soft delete on the storage account can keep files that VACUUM deleted. Check that separately.

**2. Production architectural fix**

1. **Make a list.** Join `system.information_schema.tables` to the operations history (snippet below). Then:
   - On Databricks Runtime 18 LTS and above, read the skip reasons with `DESCRIBE TABLE EXTENDED … AS JSON` (the `predictive_optimization_evaluations` field) or the **History** tab.
   - Run `DESCRIBE CATALOG|SCHEMA|TABLE EXTENDED` to see which settings come from above and which were set directly.
2. **Act today.** Bring back scheduled OPTIMIZE and `VACUUM … LITE` jobs for the external tables that change the most.
3. **Convert the tables, instead of scheduling jobs for ever.** Use `ALTER TABLE … SET MANAGED` (17.3 LTS and above, or serverless):
   - It copies while readers and writers keep working, then blocks writes for a short time at the switch.
   - Streams must restart, and access by file path is redirected.
   - The converted table gets predictive optimization.
   - Cancel any OPTIMIZE jobs on the table during conversion.
   - Check that outside clients can read managed tables.
4. **Fix the network.** Give serverless compute a private connection to the storage accounts.
5. **Wake up unused tables.** Run `VACUUM` once. After that, predictive optimization checks the table every day.
6. **Move Z-ordered tables to liquid clustering** ([Q823](#sa-m17/h-q823-nightly-four-column-z-order-on-60-tb)).
7. **Guardrail.**
   - Publish a coverage report every week.
   - Alert on any `FAILED:` status.
   - Make managed tables the default for new tables.
   - Any retention above 7 days must be a clear decision with a named owner.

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

- **Conversion** puts the files in Unity Catalog's managed location. Code that uses file paths keeps working through redirects. Microsoft Learn says this adds several hundred milliseconds to each access, so change the code to use table names.
- **Keeping external tables** gives you full control of the folder layout, but you must own the maintenance jobs for ever.
- **Serverless maintenance** is billed on a serverless jobs SKU. Watch `usage_quantity` for each catalog in the same system table.
- **Choose differently** for tables written by engines outside Databricks that cannot use the managed table APIs. Keep them external, with your own jobs.

#### Follow-up question and quick answer

> **Follow-up:** Auditors need 90 days of time travel (reading old versions) on orders. Do you turn predictive optimization off for that table?
>
> **Quick answer:** No. Set `delta.deletedFileRetentionDuration` to 90 days, with `logRetentionDuration` at least as long (required from Runtime 18.0), and predictive optimization's VACUUM follows it. Work out the cost of the extra storage. For legal record keeping, keep regular deep clone copies, because Microsoft Learn warns against using table history as a backup.

> 🔗 **Go deeper:** [Predictive optimization: maintenance you don't schedule](#de-delta-streaming/h-predictive-optimization-maintenance-you-don-t-schedule) · [Retention, time travel and VACUUM](#de-cheatsheet/h-retention-time-travel-and-vacuum) · [Unity Catalog: one front desk for every table](#de-delta-streaming/h-unity-catalog-one-front-desk-for-every-table)

### Q825. CLUSTER BY AUTO versus hand-picked keys

> **Scenario.** A game company moves 200 Delta tables to liquid clustering. One group wants CLUSTER BY AUTO everywhere. The other picks keys by hand from today's dashboards, including a unique event ID. Which tables get which method, which keys are traps, and how do you prove that file skipping improved?

> **The idea:** Good clustering keys match how queries filter. Automatic choice needs query history, and hand picks can go stale.

#### Architectural answer

**1. Root cause / core challenge**

Each group is half right.

**`CLUSTER BY AUTO`** has firm requirements:

- A Unity Catalog **managed** Delta table, on Databricks Runtime 15.4 LTS or above.
- **Predictive optimization turned on.**

It reads the table's query history. It changes keys only when the expected saving from skipping files is bigger than the clustering cost. Microsoft Learn lists when it may choose **no keys at all**. The table is too small, the layout already works well, queries are rare, or the jobs use older runtimes.

So "AUTO everywhere" does nothing on external tables, without any message, and little on tables that are rarely used.

**Keys chosen by hand** fix today's dashboards into the layout. Watch for these bad keys:

- **The unique event ID.** Clustering on it gives a narrow range in each file. But that only helps when you look up one single row. A random UUID has no link with time. So it takes one of at most four key slots and weakens grouping on the columns that dashboards really filter. A time-ordered ID repeats `event_ts`, and Microsoft Learn says to keep only one of two closely linked columns.
- **Columns made from other columns.** Use `event_ts`, not `event_date`.
- **Too many keys on small tables.** Under 10 TB, four keys filter on one column worse than two keys do.
- **Columns that cannot be keys.** Keys need statistics (by default, only the first 32 columns on external tables), and map or array items cannot be keys.
- **A popular column with few values**, such as `platform`. Make it a hierarchical key (Runtime 17.1 and above), not an equal of `player_id`.

**2. Production architectural fix**

1. **Sort the 200 tables with a rule, not a vote.**

| Type of table | Approach |
|---|---|
| Managed, predictive optimization on, varied or changing queries | `CLUSTER BY AUTO`, with today's filter columns as hints (starting suggestions) |
| New managed tables with no query history | Hint keys set by hand, then `ALTER TABLE … CLUSTER BY AUTO` |
| External tables, managed Iceberg v2 | Keys set by hand. Better: convert to managed first |
| Lakeflow streaming tables and materialized views | `CLUSTER BY AUTO` in the pipeline definition |
| Tables with strict SLAs and a filter that does not change, such as a leaderboard | Keys set by hand, hierarchical on season or date |
| Small dimension tables | Nothing: grouping by arrival time is enough |

2. **Serve event ID lookups another way.**
   - Most lookups come with a timestamp. So add an `event_ts` range to the support tool's query.
   - If you truly need very fast lookups by key, serve them from an operational database.
3. **Record a starting point (baseline) before you change anything.** Take two weeks of `system.query.history`. It covers SQL warehouses, serverless and Lakeflow pipelines, not classic all-purpose clusters. For each dashboard, collect:
   - `pruned_files` and `read_files`.
   - `read_files_bytes`.
   - p95 `total_duration_ms`.
4. **Check what AUTO really chose.**
   - The `AUTO_CLUSTERING_COLUMN_SELECTION` rows in `system.storage.predictive_optimization_operations_history` show `new_clustering_columns`, `has_column_selection_changed` and `additional_reason`.
   - The `CLUSTERING` rows show how many bytes it rewrote.
5. **Prove it on the most important queries.** In the query profile, compare the files and bytes skipped at the scan, before and after. For a proof of concept, `OPTIMIZE … EXTENDED` (Beta) chooses keys when you ask.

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

- **AUTO** costs serverless maintenance compute, and you give up control. Keys can change without you, which changes your comparison baseline.
- **Keys set by hand** are predictable, but someone must own a review every three months.
- **Results served from cache** have no query profile. Leave them out, or the "after" numbers look better than they are.
- **In both cases, the table protocol (the feature version readers need) is upgraded and cannot go back.** List readers outside Databricks first ([Q826](#sa-m17/h-q826-liquid-clustering-upgrades-the-table-protocol)).
- **Choose keys by hand** where predictive optimization cannot run, or where a contract SLA needs a fixed layout.

#### Follow-up question and quick answer

> **Follow-up:** AUTO chose `session_id`, and the analytics lead disagrees. Do you override it?
>
> **Quick answer:** First read `additional_reason` in the operations history, and compare file skipping on the queries you disagree about. If you still override, `ALTER TABLE … CLUSTER BY (cols)` turns AUTO off and fixes the keys. Or set the keys as hints and turn AUTO on again, and accept that it may change them again.

> 🔗 **Go deeper:** [ZORDER (legacy) vs liquid clustering](#de-delta-streaming/h-zorder-legacy-vs-liquid-clustering) · [Q710. Random device UUID clustering key never converges](#sa-m15/h-q710-random-device-uuid-clustering-key-never-converges) · [Q712. Phone number lookups in a 60 TB call table](#sa-m15/h-q712-phone-number-lookups-in-a-60-tb-call-table)

### Q826. Liquid clustering upgrades the table protocol

> **Scenario.** A container shipping company turns on liquid clustering on a shipment table. Next morning, a partner's Flink job on an old Delta Standalone connector and an Iceberg reader using UniForm both fail, though no data changed. What did clustering switch on underneath? How do you plan table feature upgrades for shared tables?

> **The idea:** A new table feature can change who is able to read or write the table. Check every client before turning it on.

#### Architectural answer

**1. Root cause / core challenge**

`ALTER TABLE … CLUSTER BY` is not just a layout hint. It is a **protocol upgrade** (it changes what a reader or writer must support). It changes nothing in the rows.

- The open Delta protocol defines `clustering` as a writer feature that needs `domainMetadata`.
- On Databricks, turning on clustering also turns on `v2Checkpoint` by default from DBR 14.3 LTS. You can override this with `delta.checkpointPolicy = 'classic'` before you turn clustering on. It also turns on **deletion vectors** and **row tracking** by default, unless you override them first.
- Microsoft Learn warns clearly. Liquid clustering tables use **writer version 7 and reader version 3**. Clients that do not support them "cannot read these tables", and you cannot lower protocol versions. Microsoft Learn also says streaming reads fail when they meet a commit that changes table metadata.

**The Flink job.** Delta Standalone (an old Java library) is deprecated in favour of Delta Kernel. In practice it is older than the table features protocol. It sees reader version 3 and stops. That is correct: if it guessed, it would return deleted rows.

**The Iceberg reader** (Iceberg is another open table format). Microsoft Learn says you cannot turn on deletion vectors on a table with `IcebergCompatV2`. So probably one of two things happened:

- Someone kept clustering's defaults by moving the table to `IcebergCompatV3` (DBR 18 LTS and above). That publishes Iceberg v3 metadata, with deletion vectors and row lineage (row history), which a reader that knows only v2 cannot open.
- Creating the Iceberg metadata failed or was late after the upgrade commit.

**How to prove it:**

- Run `DESCRIBE DETAIL`. Compare `minReaderVersion`, `minWriterVersion` and `tableFeatures` with the `protocol` action in the previous commit in `_delta_log`.
- `DESCRIBE HISTORY` shows the `CLUSTER BY` commit at the time the failures started.
- For Iceberg, check `SHOW TBLPROPERTIES` for `enableIcebergCompatV2` or `V3`. Then check `converted_delta_version` in the "Delta Uniform Iceberg" section of `DESCRIBE EXTENDED`.

**2. Production architectural fix**

1. **Make the partner able to read again first.**
   - `CLUSTER BY NONE` only stops future clustering. It removes no features.
   - On DBR 16.3 and above, `DROP FEATURE` can remove `deletionVectors` and `v2Checkpoint`.
   - `clustering`, `domainMetadata` and `rowTracking` are not on the list of features you can drop.
   - Each drop conflicts with writes running at the same time. So pause ingestion, and restart streams afterwards.
   - Dropping leaves a `checkpointProtection` writer feature. Microsoft Learn says it does not block read-only open source (OSS) clients.
   - Check `minReaderVersion` again afterwards. Do not assume it went down. Microsoft Learn says liquid clustering itself needs reader version 3, while the Delta protocol defines `clustering` as writer only.
2. **Fix the Iceberg side to match its reader.**
   - If the reader knows only v2, keep `IcebergCompatV2` and leave deletion vectors off.
   - If the table was moved to v3, the Microsoft Learn way back is `RESTORE` with `protocolDowngradeAllowed`. That commit changes data, so warn your streaming readers first (see [Q829](#sa-m17/h-q829-restore-under-streaming-readers-doubles-gold)).
3. **Stop the partner reading storage files directly.**
   - Offer OpenSharing, or Unity Catalog's Iceberg REST catalog, which hands out short-term credentials (credential vending).
   - Otherwise require a connector built on Delta Kernel. The Kernel-based Flink connector is still new, so read its release notes before you depend on it.
4. **Treat feature changes like a release.** For every shared table, keep a list of consumers (engine, connector version and access method). Take it from Unity Catalog lineage and audit logs. Practise each upgrade on a clone, and point each consumer at it:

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
   - Run a daily job that compares `tableFeatures` on shared tables with an approved list, and alerts on any change.
   - Make sure only the table owner's group can `ALTER` shared tables.
   - Set the workspace setting that turns on deletion vectors automatically to a clear value, because its default differs by region.

**3. Key trade-offs**

- **Overriding the defaults** keeps older readers working. But turning off deletion vectors or row tracking also turns off row-level concurrency. MERGE becomes slower and conflicts more.
- **Dropping features** keeps history readable through protected checkpoints. A full downgrade for old *writers* needs `TRUNCATE HISTORY`, which throws away history older than 24 hours.
- **Sharing through a catalog** adds a dependency on Unity Catalog. But the partner no longer has to depend on whatever library they happen to run.
- **Choose differently** if the table has no outside readers: take all the defaults.

#### Follow-up question and quick answer

> **Follow-up:** Can't we just set `delta.minReaderVersion` back to 1?
>
> **Quick answer:** No. Microsoft Learn says changing those properties does not stop upgrades and does not downgrade the table. Only `DROP FEATURE` removes a feature, and only for features on its supported list.

> 🔗 **Go deeper:** [UniForm and Iceberg interoperability](#de-delta-streaming/h-uniform-and-iceberg-interoperability) · [ZORDER (legacy) vs liquid clustering](#de-delta-streaming/h-zorder-legacy-vs-liquid-clustering) · [One Iceberg estate across three engines](#sa-m15/h-q740-one-iceberg-estate-across-three-engines)

### Q827. Deletion vectors pile up after cheap MERGEs

> **Scenario.** After turning on deletion vectors (delete marks), a billing company's hourly MERGE drops from 25 minutes to 4. But over a month, dashboards become three times slower and storage keeps growing. What is building up in the table, and how do you schedule purge and compaction without losing the faster writes?

> **The idea:** A **deletion vector** marks old rows instead of rewriting files. The marks and dead data pile up until you clean them.

#### Architectural answer

**1. Root cause / core challenge**

Deletion vectors change **copy-on-write** (rewrite the file when data changes) into **merge-on-read** (mark the change now, combine it when you read). Without them, a MERGE that changes one row rewrites the whole Parquet file. With them, it does two cheap things:

- It writes a small map of bits (bitmap) that marks the old row position as deleted.
- It writes the new row version to a new file.

That is why the MERGE time fell from 25 minutes to 4. The cost has moved to reads, and it keeps growing. With 720 hourly MERGEs a month, three things pile up:

1. **Dead rows inside live files.** Readers still read them, then remove them using the bitmap. A subscription row updated every day leaves about 30 dead copies a month.
2. **Small files of new row versions, not clustered.** These weaken file skipping, so dashboards open more files.
3. **Storage that VACUUM cannot free.** A file with dead rows is still part of the current version. So VACUUM does not touch it until something rewrites it.

Microsoft Learn adds a warning: compaction gives "no strict guarantees" of applying deletion vectors. A file that compaction does not pick keeps its dead rows.

**How to prove it:**

- In `DESCRIBE HISTORY`, the `operationMetrics` of the MERGE rows show `numTargetDeletionVectorsAdded` growing and `numTargetRowsCopied` near zero.
- `DESCRIBE DETAIL` shows `numFiles` and `sizeInBytes` growing faster than the number of live rows.
- The dashboard query profile shows many more rows read than rows returned.
- Check that maintenance is really running. Predictive optimization covers only Unity Catalog **managed** tables. Look in `system.storage.predictive_optimization_operations_history`, or at the skip reasons in `DESCRIBE TABLE EXTENDED … AS JSON` (DBR 18 LTS and above).

**2. Production architectural fix**

1. **Remove the dead rows once, at a quiet time.**
   - Run `REORG TABLE … APPLY (PURGE)`. It rewrites every file that has rows marked as deleted.
   - Set `spark.databricks.delta.reorg.purgeMode = rows`, so it reads only those files and not every Parquet file footer.
   - Then run `OPTIMIZE` and measure the dashboards again.
2. **Keep deletion vectors on.** Faster writes are the reason to have them. Turning them off brings back the 25-minute MERGE and also removes row-level concurrency.
3. **Make each MERGE touch less data.**
   - Cluster the table on the MERGE keys, for example `account_id`, and add those keys to the `ON` clause.
   - Fewer files touched means fewer bitmaps and fewer spread-out rows.
   - Do not use Hive-style partitions (one folder per value) here. Microsoft Learn notes that MERGE on a partitioned table may rewrite small touched files instead of writing deletion vectors. Liquid clustered tables keep using deletion vectors.
4. **Schedule the two jobs separately.**
   - If the table is managed, let predictive optimization run `OPTIMIZE` and `VACUUM`. If not, schedule `OPTIMIZE` every one or two hours, which Microsoft Learn suggests for tables with many updates.
   - Add a **daily** `REORG … APPLY (PURGE)` in a quiet time between two MERGE runs. Daily is an illustrative choice. Adjust it by the share of dead rows.
   - Use row-level concurrency, plus a gap in the schedule, so the purge and the hourly MERGE do not conflict.
5. **Get the storage back.** VACUUM removes the rewritten files only after `delta.deletedFileRetentionDuration`, which is 7 days by default. So expect storage to fall about a week after the first purge, not the same day.
6. **Guardrail.** Alert when the share of dead rows passes a limit, for example 10% (illustrative). Also alert on files per GB and on the p95 dashboard time.

```python
# shape only: dead-row ratio from the latest snapshot's add actions
adds = spark.read.json(f"{table_path}/_delta_log/*.json").where("add IS NOT NULL")
(adds.selectExpr("add.deletionVector.cardinality AS dead",
                 "get_json_object(add.stats,'$.numRecords') AS rows")
     .selectExpr("sum(dead)/sum(rows) AS dead_ratio").show())
# a real check must use the checkpoint plus later commits, not all JSON
```

**3. Key trade-offs**

| Action | Gain | Cost |
|---|---|---|
| Daily REORG PURGE | Dead rows stay under a limit | Rewrites the touched files each day. It can conflict with MERGE |
| Frequent OPTIMIZE | Fewer small files | Compute. Does not guarantee that DVs (deletion vectors) are applied |
| Clustering on MERGE keys | Each MERGE touches fewer files | One-time cost to cluster again |
| Longer retention | Time travel goes further back | More storage, kept longer |

- **Choose differently** for a table that is read thousands of times for each write. Copy-on-write, with deletion vectors off, can be cheaper overall.

#### Follow-up question and quick answer

> **Follow-up:** A customer asks to have their data erased. Is `REORG … APPLY (PURGE)` enough?
>
> **Quick answer:** No. It removes the rows from the current files, but older files still keep them for time travel. The Microsoft Learn order is purge, then `VACUUM` once those files are older than the retention time, so your erasure deadline (SLA) must allow for that wait.

> 🔗 **Go deeper:** [Deletion vectors: crossing out a line](#de-delta-streaming/h-deletion-vectors-crossing-out-a-line-instead-of-reprinting-the-book) · [Predictive optimization](#de-delta-streaming/h-predictive-optimization-maintenance-you-don-t-schedule) · [Scattered MERGE churn on a balance table](#sa-m15/h-q711-scattered-merge-churn-on-a-balance-table)

### Q828. Zero-retention VACUUM on a points table

> **Scenario.** To cut storage cost, an engineer at an airline loyalty scheme turns off the keeping-time safety check. Then they vacuum a points table with zero keeping time. A long streaming reader and a four-hour report fail with missing files, and nobody can restore yesterday's version after a bad MERGE. Explain what broke and the keeping rule you set.

> **The idea:** `VACUUM` deletes files the current version no longer uses. With no keeping time, readers and recovery lose them.

#### Architectural answer

**1. Root cause / core challenge**

A Delta version is a list of files in the log. VACUUM deletes files that the current version no longer uses, once they are older than the retention time. With the safety check turned off and `RETAIN 0 HOURS`, it deletes **every file that is not in the latest version**.

Each failure comes from this same fact:

- **The streaming reader** was still reading older versions. Their files were gone, so it failed with `DELTA_FILE_NOT_FOUND_DETAILED`. Microsoft Learn says such a stream must be reset with a full refresh, and that `ignoreMissingFiles` "silently produces incorrect results".
- **The four-hour report** fixed its view of the table (snapshot) when it started. Any MERGE saved during that time made some of those files unused. VACUUM removed them while the query was running.
- **RESTORE failed** because the log still describes yesterday's version (`delta.logRetentionDuration` is 30 days by default), but its data files are gone. Microsoft Learn says you cannot restore to a version whose files were deleted.
- **Writes in progress are at risk too.** Microsoft Learn warns that files not yet committed by long-running writers can be deleted.

Two details make this worse:

- **On DBR 18, VACUUM ignores the retention value you give *except* 0 hours.** The only value that still overrides the table setting is the dangerous one.
- **The saving was small.** VACUUM removes only files of old versions, so at most about 7 days of changes. On a 2 TB table that changes 40 GB a day (illustrative), that is about 280 GB.

**How to prove it:** `DESCRIBE HISTORY` shows `VACUUM START` and `VACUUM END` with the files deleted. VACUUM audit logging is on by default for Unity Catalog managed tables.

**2. Production architectural fix**

1. **Recover what you can.**
   - Reset the stream with a new checkpoint (and a new `txnAppId` if it uses `foreachBatch`).
   - Run the report again.
   - For the bad MERGE, rebuild the affected accounts from bronze (raw data) or from the source record of points.
   - If blob soft delete was on for the storage account, you may be able to get deleted files back. Check that it works for your account type (hierarchical namespace) before you rely on it.
2. **Set retention from the slowest reader, not from cost:**
   - `delta.deletedFileRetentionDuration` must be at least your longest query, plus the longest stream outage you accept, plus the time you need to "undo a bad change". For example, 14 days.
   - `delta.logRetentionDuration` must be at least as long. DBR 18 forces this.
   - The Microsoft Learn warning applies: time travel is not a backup.
3. **Take real backups.** Run an incremental deep clone (full copy, updating only changes) into a separate catalog, with its own long retention. This follows the Microsoft Learn archiving pattern. The clone has its own history, so a VACUUM on the source cannot touch it.
4. **Let predictive optimization run VACUUM.** It follows the table setting, so no person needs to run VACUUM on this table.
5. **Protect the safety check.**
   - Fix `spark.databricks.delta.retentionDurationCheck.enabled = true` in compute policies.
   - A session `SET` may still override a policy value (check this on your compute types). So the real control is access rights: only the platform service principal has `MODIFY` on production tables.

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

- **Retention costs storage.** The cost is about daily changes × retention days. So 14 days at 40 GB a day is about 560 GB (illustrative). It does not grow with table size.
- **Deep clones** double the basic storage and need their own data erasure. You must delete erased members there too.
- **Long retention conflicts with erasure.** Retention time plus purge time must fit inside the erasure deadline (SLA).
- **Choose differently** for temporary or derived tables that nobody reads and that are cheap to rebuild. A short retention is fine there, but still not zero while anything is running.

#### Follow-up question and quick answer

> **Follow-up:** Could the engineer have lowered the cost safely?
>
> **Quick answer:** Yes. They could use `VACUUM … DRY RUN` to see how much space it would free. They could compact the small files. They could also lower retention, through the table setting, to what the slowest reader really needs. On a table that changes a lot, most "storage cost" is dead rows and small files, not old versions.

> 🔗 **Go deeper:** [Time travel and the two retention clocks](#de-delta-streaming/h-time-travel-and-the-two-retention-clocks) · [Retention, time travel and VACUUM](#de-cheatsheet/h-retention-time-travel-and-vacuum) · [Recovering from an UPDATE without a WHERE clause](#sa-m15/h-q714-recovering-from-an-update-without-a-where-clause)

### Q829. RESTORE under streaming readers doubles gold

> **Scenario.** A bad MERGE damages 3% of a pension company's contribution table, so an engineer restores yesterday's version. Later streaming readers fail on a change that is not only adding rows. Restarted with the error hidden, they double the gold totals. What went wrong, and how should you repair a table that streams read?

> **The idea:** Restoring a table is a new write in its history. Streaming readers may see the restored rows as new data.

#### Architectural answer

**1. Root cause / core challenge**

RESTORE looks like "undo", but in the log it is a new commit. That commit:

- **removes** every current file.
- **adds back** yesterday's files with `dataChange = true`.

Microsoft Learn says this directly: "Restore is a data-changing operation and might result in duplicate data for downstream workloads". Its example shows a restored table that sends rows again, although the stream had already processed them.

A Delta streaming source accepts only added rows. So the readers stopped at the first commit that did something else. How the error was then "switched off" decides the damage:

- **`ignoreChanges`** sends again every row of every file that was rewritten or added back. RESTORE added back the files with all of yesterday's contributions, including the 97% that were never wrong. So gold totals that only add up counted them twice. Microsoft Learn lists it as an old option (replaced by `skipChangeCommits` from DBR 12.2 LTS), and delta.io marks it deprecated.
- **`skipChangeCommits`** would not double anything. It skips both the bad MERGE and the RESTORE without saying so. So gold slowly differs from silver with no error.

The deeper problem is the design. The gold layer keeps **running totals** fed by a stream that only adds. So the only change it can handle is new rows.

**How to prove it:**

- `DESCRIBE HISTORY` shows the `RESTORE` commit, with `num_restored_files` close to the whole table.
- The stream's progress for the first batch after the restart shows input rows near the full table size.
- Gold minus silver, grouped by contribution month, is about +100% for the restored period.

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

1. **Limit the damage.** Stop the gold streams and freeze the reports that use them, before the month-end statements are sent.
2. **Rebuild gold from silver, not from the stream.**
   - Calculate the affected contribution periods again from silver's current data, which is now correct. Do it as a batch that is safe to repeat: `replaceWhere` on the period column.
   - Check totals against silver for each pension scheme and month.
3. **Restart from a known version.**
   - Start each stream with a **new checkpoint** and `startingVersion` set to the commit after the RESTORE, so nothing runs twice.
   - If it uses `foreachBatch` with `txnAppId`, use a new `txnAppId`. Microsoft Learn warns that a new checkpoint starts batch IDs at 0 again, and Delta would skip them as duplicates.
4. **Next time, fix forward.** Do not RESTORE a table that streams read. Correct only the damaged rows with a MERGE from the last good version (the Microsoft Learn repair pattern with time travel):

```sql
-- correct the 3% in place: an UPDATE commit, not a table swap
MERGE INTO pension.silver.contributions AS t
USING (SELECT * FROM pension.silver.contributions VERSION AS OF 40
       WHERE batch_id IN (SELECT batch_id FROM ops.bad_merge_scope)) AS s
ON t.contribution_id = s.contribution_id
WHEN MATCHED THEN UPDATE SET *;
-- rows the bad MERGE inserted need a matching DELETE
```

5. **Make corrections reach later tables.**
   - Gold reads silver's **change data feed**, so a fix arrives as `update_preimage` and `update_postimage` pairs (the row before and after).
   - Gold applies them with a MERGE on the key, or calculates the totals of the changed keys again. It never uses `+=`.
   - Another choice: gold becomes a materialized view (a saved query result) that recalculates when data changes.
6. **Guardrail.**
   - Write a runbook (written steps) that bans `ignoreChanges` on financial pipelines.
   - Limit who can RESTORE production tables.
   - Every night, compare silver with gold, and call the on-call person if they differ.

**3. Key trade-offs**

| Repair | Good for | Risk |
|---|---|---|
| RESTORE plus full rebuild of later tables | Small tables with no streams | Long rebuild. Any stream left running counts twice |
| Correcting MERGE plus CDF | Streamed, regulated tables | Needs readers of the change feed, and careful repair logic |
| Gold as a materialized view | Simple totals | Slower to update. Managed by a pipeline |

CDF adds some write and storage cost. That is small compared with sending corrected pension statements.

#### Follow-up question and quick answer

> **Follow-up:** How do you stop the bad MERGE from reaching silver at all?
>
> **Quick answer:** Use write-audit-publish (write to a test copy, check it, then publish). Run the MERGE on a shallow clone, check row counts, totals and unique keys against what you expect, then apply it to silver. Also set an alert limit on `numTargetRowsUpdated` against the expected batch size.

> 🔗 **Go deeper:** [Structured Streaming: a table that never stops growing](#de-delta-streaming/h-structured-streaming-a-table-that-never-stops-growing) · [Idempotency: the property that makes retries boring](#de-elt-medallion/h-idempotency-the-property-that-makes-retries-boring) · [Schema swap release breaks streams and double-counts](#sa-m15/h-q718-schema-swap-release-breaks-streams-and-double-counts)

## Azure Databricks and Spark at scale (Q830–Q836)

**Spark** splits work across many machines. These cases show what happens with uneven data, new engines and network limits.

### Q830. One straggler task AQE never splits

> **Scenario.** A grocery chain's daily join of four billion sales lines to promotions runs three hours. 1,999 tasks finish in minutes while one runs two and a half hours. Adaptive skew join handling is on but never starts. Why might AQE not see this uneven data? Do you salt, separate the busy key or broadcast?

> **The idea:** One very common key sends most rows to one task. Automatic skew handling only works for some kinds of join.

#### Architectural answer

**1. Root cause / core challenge**

The 2,000 tasks match a fixed `spark.sql.shuffle.partitions` value of 2,000. One key value always goes to one partition. In grocery data, that key is almost always the special value for **"no promotion"** (a null or `0` `promo_id`), or one national multi-buy offer.

AQE's handling of skew (one partition much bigger than the others) works only in narrow conditions:

1. **The join must be a shuffle join.** Microsoft Learn says AQE handles skew only in sort-merge and shuffle-hash joins, and "never" in broadcast joins.
2. **The partition must pass both size tests.** It must be over `skewedPartitionFactor` (5) times the median (middle) size **and** over `skewedPartitionThresholdInBytes` (256 MB).
3. **The join type must allow splitting the skewed side.** For `LEFT OUTER`, only the left side can be split. For `RIGHT OUTER`, only the right. `FULL OUTER` cannot be split on either side.
4. **Splitting must not add a shuffle.** The join may feed a total or window grouped by `promo_id`. Then splitting would break the data grouping that step needs. Spark then skips the rule unless `spark.sql.adaptive.forceOptimizeSkewedJoin` (default `false`) is on.
5. **The slow task may not be in the join at all.** It could be a `groupBy` or window after the join. Skew join handling never touches those.

**How to prove it:**

- In the Spark UI, compare the shuffle read size of the long task with the median.
- Look at `DataFrame.explain()` after the run (not `SQL EXPLAIN`, which shows only the first plan). Look for `SortMergeJoin` with `isSkew=true`. If it is missing, or an `Exchange` or `HashAggregate` on `promo_id` comes right after the join, that explains why.
- Run `SELECT promo_id, count(*) … GROUP BY 1 ORDER BY 2 DESC LIMIT 10` to find the busy key.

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

1. **Separate the busy key first.** This gives exact results and costs nothing extra. Rows with no promotion do not need the join. Filter them out, join the rest, then add them back with `unionByName`, with nulls in the promotion columns.
   - Null keys never match in an inner join, so they were moved around for nothing.
2. **Broadcast the small side.**
   - Promotions filtered to the trading dates are usually small. A `BROADCAST(p)` hint removes the shuffle of four billion rows completely.
   - Microsoft Learn advises adding the hint yourself, because AQE switches only after it has shuffled both sides.
   - In an outer join, you cannot broadcast the side whose rows are all kept. The side you broadcast must fit in memory.
3. **Let AQE work where it can.**
   - If a later total is what blocks it, set `forceOptimizeSkewedJoin = true` and accept the extra shuffle.
   - Or rewrite the total as two stages.
4. **Salt the real busy keys** (add a random number to spread them). Use this when the busy keys are real promotions and the promotions side is too big to broadcast. Spread the big side's busy keys over N groups, and copy the promotion rows for those keys N times:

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

5. **Do not depend on the SKEW hint.** Databricks documents its `SKEW` hint only in its old archive, and Microsoft Learn says AQE handling "usually performs better".
6. **Guardrail.**
   - Alert on the slowest task time divided by the median task time in each job.
   - Check how key values are spread in silver.
   - Stop writing a fixed number of shuffle partitions. Databricks can choose the number when you set it to `auto`.

**3. Key trade-offs**

| Fix | Cost | Choose when |
|---|---|---|
| Separate the special value | A union and some code | The busy key needs no lookup |
| Broadcast | Memory on every executor | The small side fits easily |
| Force AQE to split | An extra shuffle | The join type allows the split |
| Salting | N copies of the busy lookup rows. Harder to read | Real busy keys, big lookup table |

#### Follow-up question and quick answer

> **Follow-up:** Why not just lower `skewedPartitionFactor` to 2?
>
> **Quick answer:** It helps only when AQE can already act: a shuffle join, with a side that can be split and no extra shuffle. It does nothing for a broadcast, a window or a `FULL OUTER` join. It also splits too much in other places.

> 🔗 **Go deeper:** [Adaptive Query Execution](#de-spark-internals/h-adaptive-query-execution) · [Killer one: skew](#de-spark-internals/h-1-killer-one-skew) · [Store ID distribution skew in a dedicated pool](#sa-m15/h-q743-store-id-distribution-skew-in-a-dedicated-pool)

### Q831. SCD Type 2 join fan-out inflating shuffle

> **Scenario.** A software company's nightly Spark job sees shuffle writes (data moved between machines) grow from 40 GB to 3 TB in a week. Costs rise eight times. The team plans bigger clusters. The only recent change was to how a customer table keeps history. Why is shuffle a symptom, not the cause, and how do you find the fault?

> **The idea:** More data moving between machines can mean the query is creating rows. A history table joined without a current-row check does that.

#### Architectural answer

**1. Root cause / core challenge**

Shuffle bytes are the number of rows × row width that moves between machines. The input hardly grew, but shuffle grew 75 times (40 GB to 3 TB). So something inside the query plan is *creating* rows.

The history change is the likely cause:

- `dim_customer` (the customer lookup table) changed from Type 1 (overwrite) to Type 2 (keep every version). So `customer_id` is no longer unique.
- Joins written as `f.customer_id = d.customer_id`, with no check for the current or the dated version, became many-to-many without anyone noticing.
- Suppose the history tracks a column that changes often, such as `last_login_at`. Then active customers get a new version every night. After a week there are about eight per key (illustrative), so each fact row matches eight.
- The table is joined twice, for bill-to and ship-to customer. That is 8 × 8 = 64. With wider rows, shuffle grows near 75 times. Cost grew less, eight times, because reading and writing did not grow.

The join creates the extra rows (fan-out). The shuffle only moves them on. A bigger cluster moves duplicates faster. AQE's skew handling splits partitions but removes no rows. The real problem is wrong results: every gold total built on this join has been too high for a week.

**How to prove it:**

- **Spark UI, SQL/DataFrame tab.** On the join step, compare "number of output rows" with the input rows from the fact (events) table. For a many-to-one join it should be 1.0 times. Here it is about 8 and growing.
- **Check that the join key is unique** (snippet below). Use `DESCRIBE HISTORY dim_customer` to find the date when written rows jumped.
- **Compare** yesterday's billed revenue in gold with the billing system.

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

1. **Stop adding machines.** Pause the affected gold tables. Tell users which reports show too much, and since when.
2. **Fix the join condition.** There are two types of join:
   - **Current state** ("segment now"): join a published `dim_customer_current` view of open versions. That is `__END_AT IS NULL` for an AUTO CDC target, or `is_current = true` for a hand-built table.
   - **At that time** ("segment when invoiced"): add `f.invoice_ts >= d.__START_AT AND (f.invoice_ts < d.__END_AT OR d.__END_AT IS NULL)`, if the history is ordered by timestamp.
   - Even better, find a surrogate key (your own ID for one version) `customer_sk` once, when you load the fact table.
3. **Track history only for business columns:** `TRACK HISTORY ON` in SQL AUTO CDC, `track_history_column_list` in Python, or the list of compared columns in a MERGE you wrote.
4. **Correct** the week's gold partitions with `replaceWhere`, and check totals before you publish again.
5. **Guardrails:**
   - A unique-value test on every join key (dbt `unique`, or a check query that fails the run).
   - A row count check: after a many-to-one join, rows out must equal fact rows in.
   - Alerts on shuffle bytes and join output rows against the normal recent level.
   - Do not rely on `PRIMARY KEY`: on Azure Databricks, key rules are information only and are not enforced. Never mark one `RELY` unless you can guarantee it, because the query optimiser may trust it.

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

- **The checks cost** one count and one GROUP BY per run. That is far less than another week of 3 TB shuffles.
- **Surrogate keys at load time** make joins to history safe. But the fact load needs an extra lookup, and a rule for lookup rows that arrive late.
- **Date-range joins** are slower than "equals" joins. Use them only where the business needs history as it was at the event time.
- **Tracking fewer columns** loses detail on columns that change often. If auditors need it, keep it in a table of events.

#### Follow-up question and quick answer

> **Follow-up:** Couldn't you just add `DISTINCT` after the join and release tonight?
>
> **Quick answer:** It hides the problem with another full shuffle. It also removes real duplicate facts, such as two identical order lines, and still picks any one version of the customer. Fix the join condition, and keep the row count check so the next change cannot cause it again.

> 🔗 **Go deeper:** [Slowly changing dimensions: types 1, 2 and 3 with real rows](#de-elt-medallion/h-slowly-changing-dimensions-types-1-2-and-3-with-real-rows) · [Narrow vs wide transformations and the shuffle](#de-spark-internals/h-narrow-vs-wide-transformations-and-the-shuffle) · [dbt: a model contract, data tests and a unit test](#de-quality-governance/h-6-dbt-a-model-contract-data-tests-and-a-unit-test)

### Q832. Serverless Photon versus Python UDFs and streaming

> **Scenario.** A bank moves 300 Databricks jobs to serverless compute, where Photon is always on, expecting faster and cheaper runs. SQL-heavy jobs improve. Jobs using Python UDFs (your own functions) and stateful streaming are no faster and cost more. Why, and how do you choose serverless or classic per workload?

> **The idea:** A faster engine only speeds up work it supports. Your own Python functions may run outside it.

#### Architectural answer

**1. Root cause / core challenge**

The claim in the scenario is correct. Microsoft Learn says Photon (Databricks' fast query engine) is on for serverless compute, SQL warehouses and serverless pipelines. Serverless jobs turn on autoscaling and Photon automatically. But Photon only speeds up the operations that it supports.

**Python UDFs** (your own functions written in Python). The Photon documents say clearly that Photon does not support UDFs, RDD APIs or Dataset APIs. A stage with a Python UDF goes back to the normal Spark engine and sends rows to Python worker processes.

On serverless, PySpark UDFs run in isolated sandboxes, each with a fixed 1 GiB memory limit that you cannot change. So these jobs get no gain from Photon, and they pay serverless prices for time spent converting rows.

**Stateful streaming** (streams that remember past data). Photon supports only stateless streaming. Serverless notebooks and jobs also accept only `Trigger.AvailableNow()` or the deprecated `Trigger.Once()`.

`ProcessingTime` and `Continuous` raise `INFINITE_STREAMING_TRIGGER_NOT_SUPPORTED`. So the moved streams became frequent short runs. Each run pays start-up time, loads its state again and plans again.

Performance-optimised mode, the default, is the mode used to keep delay low.

**How you pay (no prices).**

- Classic compute is DBUs (Databricks usage units) plus the Azure VMs that you choose. You can use VM reservations or Spot (cheap, can be taken back) capacity.
- Serverless DBUs include the compute, and the platform chooses its size.
- Performance-optimised mode uses more DBUs than standard mode for the same work, at the same price per DBU.

**How to prove it, for each job:**

- The serverless query profile shows the percentage of task time spent in Photon. On classic compute, the Spark UI colours the Photon steps.
- `system.billing.usage` gives DBUs per run, including `product_features.performance_target`.
- For classic runs, also join the Azure cost export to get the VM cost.

**2. Production architectural fix**

1. **Measure before you move more jobs.** Run each job on both compute types with the same inputs, three to five times. Compare cost per successful run, p95 run time and Photon share.
2. **Sort the 300 jobs:**

| Type of work | Default place | Why |
|---|---|---|
| SQL or DataFrame batch, mostly Photon | Serverless, standard mode if the SLA allows | No idle clusters. Starts in 4–6 minutes and uses fewer DBUs |
| Many Python UDFs, after trying to rewrite them | Classic jobs compute, Photon off | No gain from Photon. You choose the VM size and Spot |
| Stateful stream that always runs | Classic jobs compute, or a Lakeflow pipeline in continuous mode | Serverless jobs cannot run time-based triggers |
| Incremental stream every few minutes | Serverless `AvailableNow` on a schedule | Cheapest serverless streaming pattern according to Microsoft Learn |
| Needs RDDs, R, init scripts, Spark UI, most Spark settings, or runs over 7 days | Classic | Not supported on serverless |

3. **Rewrite UDFs first.** Built-in functions and SQL expressions run in Photon. Where you must use Python, vectorised pandas or Arrow UDFs (they work on many rows at once) reduce conversion cost. They still run outside Photon.
4. **Turn Photon off on purpose on classic compute** for jobs that are limited by UDFs. Photon machine types use DBUs at a different rate, so paying that rate for work that does not use Photon gives nothing. Through the API, Photon is on only if `runtime_engine` is `PHOTON`.
5. **Check retries.** Serverless auto-optimisation retries failed tasks by default. Turn it off for jobs that are not safe to run twice.
6. **Guardrail.** Every month, run a query that finds serverless jobs with low Photon share and high DBUs, and classic clusters that are mostly idle. Then move them.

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

- **Serverless** removes cluster tuning, idle cost and waiting for start-up. It also removes your controls: Spark settings, VM choice, reservations and the Spark UI.
- **Classic** gives control and VM discounts. But you own sizing, policies and idle time, which is the waste that serverless was meant to remove.
- **Using both** needs two cost models and two sets of runbooks. Keep the rule for choosing simple, and review it as Photon and serverless features change.
- **Choose all serverless** when the main limit is the number of operations staff, and UDF jobs are a small part of the spend.

#### Follow-up question and quick answer

> **Follow-up:** The streaming team says they will keep the stateful streams on serverless and schedule `AvailableNow` every minute. Is that wrong?
>
> **Quick answer:** It works if data one minute old is good enough. But each run pays start-up and a state reload, so compare DBUs per hour with a small classic cluster that stays on. For streams that always run and need low delay, Microsoft Learn points to Lakeflow pipelines in continuous mode or a continuous job, not a very frequent schedule.

> 🔗 **Go deeper:** [Photon](#de-spark-internals/h-photon) · [Job compute vs all-purpose compute vs serverless](#de-spark-internals/h-job-compute-vs-all-purpose-compute-vs-serverless) · [Compute cost levers](#de-quality-governance/h-compute-cost-levers)

### Q833. Serverless egress to on-premises SQL Server

> **Scenario.** A life sciences manufacturer adopts a Databricks serverless workspace. Its serverless jobs cannot reach an on-premises SQL Server behind a firewall, and the network team refuses wide Azure address ranges. How does serverless compute reach outside networks? How do you design outbound control and private connections that auditors accept?

> **The idea:** Serverless compute runs outside your network. Reaching private systems needs a designed path, not wide address ranges.

#### Architectural answer

**1. Root cause / core challenge**

Serverless compute runs in a network area that Databricks manages (the serverless compute plane), not in your VNet. With no extra setup, traffic leaves it in one of three ways:

- **Service endpoints** to Azure Storage in the same region, allowed through a network security perimeter and the `AzureDatabricksServerless` service tag.
- **Public NAT IPs** (shared public addresses) to everything else. They are published as regional address ranges in `ip-ranges.json`. Updates can be published every 30 days, new IPs can start being used 60 days later, and the old "stable IPs" list is being removed.
- **Private endpoints** created through a network connectivity configuration (NCC, the settings for serverless networking). These point to Azure resources, such as Azure SQL or storage, not directly to a machine on your premises.

So the network team is right. The default path means allowing changing address ranges for the whole platform, not only your account. It allows them into a validated system (formally approved for regulated use) that is not on the internet anyway.

What is missing is a private path that you own, from the serverless area into your central (hub) network.

**How to prove it:** save a failed test connection from a serverless notebook. Confirm that the workspace's NCC has no gateway or rule for the SQL Server's name. Read the connections that the on-premises firewall dropped.

**2. Production architectural fix**

1. **Choose the private path:**
   - **Private network gateway (Microsoft Learn recommends it for on-premises. Public Preview, Premium. Billing starts on or after 2026-12-01).**
     - Delegate a new `/28` subnet, in a spoke network connected to the hub, to `Microsoft.Databricks/workspaces`. Then create the gateway in the NCC.
     - Use `SPECIFIC_DESTINATIONS` mode with `sqlprod01.corp.example.com`. Traffic goes through your VNet, hub firewall and ExpressRoute (private line). So the on-premises firewall allows one `/28` range that you own.
     - Limits: two gateways per NCC, 100 destinations and two DNS resolvers per gateway, and only some regions.
   - **Private Link service (the backup choice if validation rules do not allow a preview).**
     - Build a Standard Load Balancer with HAProxy VMs (forwarding servers) behind it, which pass TCP 1433 to on-premises. Put a Private Link service in front.
     - Add an NCC private endpoint rule with the service's resource ID and the domain name. Then approve the connection.
     - You own the high availability and patching of these servers. Private domain endings such as `.internal` are not supported. The SQL Server sees the IP addresses of the forwarding servers (see Q117).
2. **Restrict outgoing traffic.**
   - Attach a network policy in **Restricted access** mode. It allows only Unity Catalog external locations, listed full domain names (FQDNs, up to 100) and storage destinations (up to 100).
   - Gateway destinations and Private Link service domains are allowed automatically. Microsoft's own private endpoints without domain names, such as Azure SQL, need their FQDNs added.
   - Run in **dry-run** (log only) first, then enforce. Changes usually apply within an hour, but allow up to 24.
3. **Check traffic at the hub.** Send the gateway subnet through Azure Firewall, with a rule that allows only the SQL Server on port 1433.
4. **Keep credentials out of code.** Store the SQL login in a Unity Catalog connection or secret. Give `USE` only to the job's service principal (shape only: check the connector you use).
5. **Collect proof for the auditors:**
   - The NCC, gateway and policy as Terraform code (`databricks_account_network_policy`), with change history.
   - `system.access.outbound_network`: `DROP` rows are refused connections, `DRY_RUN_DENIAL` rows are what dry-run would refuse.
   - Firewall logs that show only one source address range, and a scheduled test that expects to be refused.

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
| Private network gateway | Source IPs that you own, one setup for many servers, managed | Preview status in a regulated (GxP) system. Gateway charges |
| Private Link service | Uses generally available parts | You run the forwarding servers, a load balancer and high availability. One rule for each target |
| Allow the published address ranges | Nothing to build | Ranges cover the whole platform and change. Fails the audit |
| Classic compute inside your VNet for this job | Well-proven pattern | You lose serverless benefits for this work |

Azure Databricks also charges network costs when serverless connects to your resources. Include that in the business case.

#### Follow-up question and quick answer

> **Follow-up:** Quality assurance will not accept a preview feature on a validated system. What now?
>
> **Quick answer:** Use the Private Link service pattern for the validated jobs, or keep those jobs on classic compute inside your VNet. Write the choice in the validation plan. Watch for the gateway to become generally available. The NCC and network policy stay the same. So changing later only changes the route, not the design.

> 🔗 **Go deeper:** [Q117. Recovering caller identity behind Private Link service](#sa-m03/h-q117-recovering-caller-identity-behind-private-link-service) · [Azure to on-premises: the outbound endpoint and rulesets](#az-private-endpoints-dns/h-azure-to-on-premises-the-outbound-endpoint-and-rulesets) · [Unity Catalog: one front desk for every table](#de-delta-streaming/h-unity-catalog-one-front-desk-for-every-table)

### Q834. Lakeflow pipelines versus jobs and dbt by layer

> **Scenario.** An insurer runs 80 Delta Live Tables pipelines, 300 notebook jobs and a dbt project, and wants one method. Do you use Lakeflow Spark Declarative Pipelines with AUTO CDC and expectations, keep jobs plus dbt, or split by layer? What changes for portability now the engine is part of open-source Spark?

> **The idea:** Each tool suits a different job. Choose layer by layer, and weigh how easily you could move later.

#### Architectural answer

**1. Root cause / core challenge**

There are three tools, and each has a natural use:

- **Lakeflow pipelines** (old name DLT). You describe the tables. The engine controls order, checkpoints, retries and state. `import dlt` still works, but `from pyspark import pipelines as dp` is recommended. AUTO CDC replaces APPLY CHANGES with the same syntax.
- **Notebook jobs**: you write each step yourself. You can do anything Python can do, and you must make it safe to run again (idempotent).
- **dbt**: a tool to build data models in SQL, with tests, documentation and lineage (data history). On Databricks it can build `materialized_view` and `streaming_table` models. These run on the pipelines engine and need Unity Catalog and serverless SQL warehouses.

The claim about moving elsewhere (portability) needs care:

- **Spark Declarative Pipelines** (SDP) arrived in Apache Spark 4.1 (SPARK-51727).
- **For planning, treat AUTO CDC as Databricks only.** The Microsoft Learn AUTO CDC page says Apache Spark Declarative Pipelines does not support the AUTO CDC APIs.
- **Open source Spark is changing.** The Apache 4.3.0 release notes (2026-10-30) list Auto CDC with SCD Type 2 in open source SDP, on catalogs such as Iceberg. Neither runtime here includes 4.3, and nobody documents that the APIs are the same. So treat it as a possible way out in the future.
- **Expectations (data quality rules) are Databricks only too.** So are AUTO CDC FROM SNAPSHOT, bitemporal history (two time lines), serverless and the event log. The open source guide does not document expectations.
- **The portable part is the dataset definitions.** These are streaming tables, materialized views and flows written with `dp`. Databricks Runtime 18 LTS and Fabric Runtime 2.0 both run Spark 4.1, which has these definitions but no Auto CDC.

**Editions matter.** On classic compute, CDC needs Pro and expectations need Advanced. Serverless pipelines require Advanced.

The real task is to put each layer where a failure costs the least, and to know which lines work only on Databricks.

**2. Production architectural fix**

1. **Divide by layer:**
   - **Bronze (raw) and silver (cleaned): Lakeflow pipelines.** Use Auto Loader (picks up new files), and AUTO CDC for SCD Type 2 with few `track_history` columns. Use expectations with a quarantine table (for bad rows). Hand-written MERGE for history is what causes the failures in Q831.
   - **Gold (report tables): dbt** on a SQL warehouse. Actuaries (insurance risk experts) and analysts own the models, with `unique` and relationship tests, contracts and documentation.
   - **Notebook jobs: keep them for what they do well.** That means preparing machine learning (ML) inputs, API calls and operations tasks.
   - **One orchestrator** (scheduler). Lakeflow Jobs runs the pipeline task, then the dbt task, then notebooks, with one view of data history and alerts.
2. **Update the 80 pipelines where they are.** Change to the `dp` decorators and AUTO CDC names, and move to serverless where it is worth it (see Q832).
3. **Move the 300 notebooks by type, not all at once.** Notebooks that merge CDC changes become AUTO CDC flows. Plain SQL changes become dbt models. The others stay as jobs.
4. **Keep the Databricks-only parts separate:**
   - Keep the data change logic in plain SQL or DataFrame code inside the dataset functions.
   - Keep expectations and Databricks-only flow types in small, separate files.
   - Keep tables readable by other tools through UniForm or Iceberg.
   - Write down the cost of leaving: "replace expectations with batch tests; replace AUTO CDC and AUTO CDC FROM SNAPSHOT with MERGE, unless upstream Auto CDC proves equivalent".
5. **Guardrail.** A code check in the repository rejects new hand-written SCD2 MERGE in silver, and new gold logic outside dbt, unless an architecture exception is approved.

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
| All Lakeflow pipelines | Managed CDC, state and quality numbers | Rewrites 300 notebooks. Pipeline code cannot do step-by-step writes. Advanced edition cost |
| Only jobs plus dbt | Flexible, well known, portable SQL | You build CDC, SCD2 and checkpoints yourself |
| Divide by layer | Each layer uses its best tool | Two tools to teach, plus an agreed handover between them |

Choose all pipelines for a small team with mostly streaming CDC. Choose jobs plus dbt if leaving Databricks within two years is a stated goal.

#### Follow-up question and quick answer

> **Follow-up:** dbt has tests too. Why not remove expectations and test everything in dbt?
>
> **Quick answer:** dbt tests run after the model is built, so bad rows are already stored and must be removed. Expectations check each row as data flows: they warn, drop the row or fail the whole update safely, and they record numbers in the event log. Use expectations for row rules in silver, and dbt tests for rules about whole sets in gold, such as unique values and links between tables.

> 🔗 **Go deeper:** [Lakeflow Spark Declarative Pipelines: declare the tables, not the jobs](#de-delta-streaming/h-lakeflow-spark-declarative-pipelines-declare-the-tables-not-the-jobs) · [The same SCD2 declared in a Lakeflow pipeline](#de-elt-medallion/h-5-the-same-scd2-declared-in-a-lakeflow-pipeline-python-shape-only) · [Lakeflow pipeline row rules, quarantine and a batch gate](#de-quality-governance/h-3-lakeflow-pipeline-row-rules-quarantine-and-a-batch-gate)

### Q835. Spark 4 ANSI defaults across Fabric and Databricks

> **Scenario.** A telecom moves 150 notebooks from Spark 3.5 to Fabric Runtime 2.0 and Databricks Runtime 18. Jobs now fail with cast and overflow errors where they once returned empty values, and two jobs silently change totals. What changed in Spark 4's defaults, and how do you upgrade without surprises?

> **The idea:** Strict SQL rules turn silent empty values into errors. Test for both new failures and changed totals.

#### Architectural answer

**1. Root cause / core challenge**

**Versions.** Databricks Runtime 18 LTS runs Spark 4.1.0 (released 2026-06-10, supported to 2029-06-10). Fabric Runtime 2.0 is generally available (GA) and the default, with Spark 4.1, Delta 4.2, Java 21 and Scala 2.13.

**ANSI mode** (strict standard SQL rules). Spark 4.0 made `spark.sql.ansi.enabled` true by default, and Databricks Runtime 17.0 and above do the same. With ANSI on:

- `CAST('a' AS INT)` raises the error `CAST_INVALID_INPUT` instead of returning null.
- A number too big for its type (integer overflow) raises `ARITHMETIC_OVERFLOW` instead of wrapping around.
- Division by zero raises an error.

**What the scenario misses:** Fabric Runtime 2.0 keeps `spark.sql.ansi.enabled` **false** on purpose. The cast errors come from Databricks, or from Fabric sessions that turn ANSI on. The same notebook now gives two "correct" totals on two platforms.

**Silent changes, which raise no error:**

- **Automatic type conversion.** A `UNION` or `COALESCE` of a string and an integer now gives BIGINT, not STRING. So `'007'` and `7` become one value, and counts of different values go down.
- **`size(NULL)`** returns NULL under ANSI instead of -1, so sums that use it change.
- **SQL Server JDBC** (database connection). `DATETIMEOFFSET` is now read as a timestamp instead of a string. So call records move into the session time zone and cross midnight, and daily totals change. `TINYINT` is now read as `ShortType`.
- **Java 21.** The Databricks Runtime 18 notes say `Double.toString()` can differ from JDK 17 in rare cases. So keys made from decimal numbers (doubles) changed to strings can group differently.

**How to prove it:** run each changed job again on fixed input, under Spark 3.5 and 4.1. Compare totals by day. Then change one setting at a time (ANSI, the old JDBC mapping) until the difference goes away.

**2. Production architectural fix**

1. **Set the SQL behaviour clearly.**
   - Set `spark.sql.ansi.enabled` in the Fabric environment item and in the Databricks job or cluster policy. Then neither platform's default decides.
   - Aim for ANSI on in both. It shows bad data instead of hiding it.
   - Serverless Databricks turns on ANSI by default and limits turning it off, so plan for it.
2. **Build a comparison tool before you move more jobs.**
   - Fix the inputs with Delta time travel or a shallow clone.
   - Run each notebook on the old runtime (Databricks Runtime 16.4 LTS, Fabric Runtime 1.3 while it is still there) and on the new one.
   - Compare schemas, including number precision and whether nulls are allowed, row counts, totals by key and day, and a row-by-row `EXCEPT ALL`.
3. **Fix the code, not the settings.**
   - Use clear casts (type changes). Use `try_cast`, `try_divide` and `try_add` only where you have decided that null is the right answer. Send rejected rows to a quarantine table.
   - Remove automatic comparisons of strings with numbers. Set a JDBC `customSchema`, or convert time zones yourself.
   - Old-behaviour flags such as `spark.sql.legacy.mssqlserver.datetimeoffsetMapping.enabled` are only for finding the cause of a failure. The Fabric migration guide says not to keep them.
4. **Handle the other parts.**
   - Build Scala JAR files again for 2.13 and Java 21.
   - On Fabric, replace the Event Hubs connector with the Kafka endpoint.
   - Test restarting streams from copies of their checkpoints.
   - Do not turn on Delta 4.2 table features until every reader supports them.
5. **Roll out in groups.** Test on Fabric's early access release channel. Move item by item, and change the workspace default last. Keep the old environments so you can go back.
6. **Guardrail.** Tests in the build (CI) that compare each notebook's output with saved correct output. Alert on unusual changes in row count, share of nulls and totals in each run.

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

| Choice | Good side | Bad side |
|---|---|---|
| ANSI on everywhere | Bad data fails clearly. Code works on data warehouses too | More fixes at the start. Serverless leaves little choice anyway |
| ANSI off everywhere | Fewer failures today | Hides overflow and cast problems. Differs from open source Spark and serverless |
| Platform defaults | No work | Same code, two answers |
| Keeping old-behaviour flags | Jobs pass quickly | A debt that the next runtime will remove |

#### Follow-up question and quick answer

> **Follow-up:** Finance wants the old totals back by Friday. Can you just turn ANSI off on Databricks?
>
> **Quick answer:** Yes, on classic compute, as a dated and recorded exception. But turning ANSI off does not undo a `DATETIMEOFFSET` time zone change or a Java 21 string change, so the old totals may not come back. Show finance the row-by-row differences, agree which total is right, then fix the code and remove the flag.

> 🔗 **Go deeper:** [Q748. Synapse Spark to Fabric Runtime 2.0 order](#sa-m15/h-q748-synapse-spark-to-fabric-runtime-2-0-order) · [Spark 4.x: what changed that matters here](#de-spark-internals/h-spark-4-x-what-changed-that-matters-here) · [Quarantine: let good data flow, hold bad data for a human](#de-quality-governance/h-quarantine-let-good-data-flow-hold-bad-data-for-a-human)

### Q836. Fabric shortcuts to Unity Catalog managed tables

> **Scenario.** A hotel group moves its Databricks tables to Unity Catalog managed tables. Then Fabric reports reading them through ADLS shortcuts to storage paths fail or show old data. Why does access by path no longer work? How do you share the tables instead: mirrored catalog, OpenSharing or Iceberg REST?

> **The idea:** A **managed table** lives where the catalog decides. Share it through the catalog, not through a storage path.

#### Architectural answer

**1. Root cause / core challenge**

The shortcuts still point to the old external folders, and nothing writes there any more.

- **The conversion moved the table.** `ALTER TABLE ... SET MANAGED` copies the data files and the Delta log into managed storage. Then it switches the table to the new location. Managed storage uses folders with generated names, such as `<storage-root>/__unitystorage/catalogs/<uuid>/...`.
- **The old folder stops changing.** Its log ends at the conversion version, so Fabric shows old data. Databricks keeps the old data for 14 days, so you can go back. After that, predictive optimization deletes the data files but keeps the old log. A reader that follows that log then finds missing files and fails.
- **Path redirection does not help Fabric.** It sends reads of the old path to the new location, but only for Databricks Runtime 18.1 and above. Fabric's reader is not Databricks Runtime.

Pointing the shortcut at the new generated folder is not the fix either. Microsoft Learn says clearly that path access to managed tables "isn't supported because it bypasses Unity Catalog access controls and prevents managed table features from working properly". Two features matter here:

- **Deletion vectors.** Turning them on upgrades the table protocol. Clients that do not support them cannot read the table.
- **Catalog commits** (`catalogManaged`). These make Unity Catalog control every commit. After Databricks Runtime 15.4 LTS reaches end of support on 2027-08-19, Databricks will upgrade every managed table to catalog commits.

**How to prove it:** `DESCRIBE DETAIL` shows a `__unitystorage` location and the `tableFeatures` that a reader must support. `DESCRIBE HISTORY` shows the conversion version. The same command on the shortcut in Fabric Spark stops at that version.

**2. Production architectural fix**

1. **Short-term fix for one urgent report: Compatibility Mode.** It writes a read-only copy to an external location, which any Delta or Iceberg reader can open by path. It refreshes every hour by default, or after every commit with `0 MINUTES`. It refuses tables with row filters or column masks, and the copy has no time travel. Treat it as temporary.
2. **Lasting path into Fabric: a Mirrored Azure Databricks catalog.**
   - Fabric copies only the list of catalogs and tables, and reads data through shortcuts that it manages. It gives a SQL analytics endpoint and Direct Lake. No data is copied.
   - **Needed first:** turn on external data access on the metastore (the top Unity Catalog store). Grant `EXTERNAL USE SCHEMA` and `SELECT` to the connection's identity.
   - **Behind a storage firewall:** Fabric passes it with the workspace identity. So allow that identity through trusted workspace access.
   - **Limits:** views, tables with row or column rules, and Delta Sharing tables are not mirrored. Changes take seconds to minutes to appear.
   - **Security:** create the access rules again with OneLake security roles, mapped to the same Entra groups that Unity Catalog uses.
3. **Partners outside your tenant: OpenSharing (old name Delta Sharing).** The name in the question's title is right: the Azure Databricks documents now use it. Recipients who do not use Databricks (Databricks-to-Open) read with Power BI, pandas or Spark. Tables with row filters or column masks cannot be shared, so share a dynamic view.
4. **Other engines, such as Snowflake or Trino: the Iceberg REST catalog.** It gives out short-term credentials with the caller's Unity Catalog rights. Delta tables are read-only through it, and need Iceberg reads turned on.
5. **Guardrail.** Delete the path shortcuts. Remove data access roles on managed storage from people and one-off identities. Limit the mirrored item's storage connection to the catalog folder.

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

| Option | Copy? | Access control | Best for |
|---|---|---|---|
| Mirrored catalog | No | Unity Catalog grants, plus OneLake roles that you maintain | Fabric reports and Direct Lake |
| Compatibility Mode | Yes, read-only | None on the path | An old reader that you cannot change yet |
| OpenSharing | No | Shares and recipients, which you can remove | Outside partners |
| Iceberg REST | No | Short-term credentials | Snowflake, Trino, Spark |

The mirrored catalog means two permission systems to keep the same. If row filters control the reports, serve those tables from a Databricks SQL warehouse instead.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the 20 tables that Fabric reads as external tables, and leave the shortcuts alone?
>
> **Quick answer:** You can, but then you lose predictive optimization, catalog commits and transactions across many tables on exactly the tables that you share most. Every reader that uses a path also gets around Unity Catalog permissions. Mirror external tables too, so that there is one controlled route.

> 🔗 **Go deeper:** [Unity Catalog: one front desk for every table](#de-delta-streaming/h-unity-catalog-one-front-desk-for-every-table) · [OpenSharing: share the table, not a copy](#de-delta-streaming/h-opensharing-share-the-table-not-a-copy) · [Running platforms together: Iceberg, UniForm and catalogs](#de-warehouse-showdown/h-running-platforms-together-iceberg-uniform-and-catalogs)

## CDC, Debezium and streaming (Q837–Q844)

**CDC**, or change data capture, streams database changes. These cases show how changes get lost, repeated or applied in the wrong order.

### Q837. Debezium offset purged by CDC cleanup

> **Scenario.** An electronics shop stops its Debezium SQL Server connector over a long weekend. On restart, it says its saved position (offset) is invalid. An engineer resets to the latest position, and finance later finds three days of orders missing. What expired on SQL Server, and how do you watch for it?

> **The idea:** Database change data is kept for only a few days. A reader that stops longer loses changes, and resetting hides the gap.

#### Architectural answer

**1. Root cause / core challenge**

Debezium (a tool that streams database changes) does not read the SQL Server transaction log. It queries the CDC **change tables**. The SQL Server Agent capture job fills these from the log. Another Agent job, the **cleanup job**, deletes old rows from them.

- **The defaults.** The cleanup job runs every day at 02:00 and keeps **4,320 minutes (3 days)**.
- **How it chooses what to delete.** It takes the commit time of the newest captured transaction, subtracts the retention time, and deletes everything older.
- **It knows nothing about readers.** One job uses one retention time for every capture instance in the database. A PostgreSQL replication slot keeps data for a stopped reader. SQL Server has nothing like that.

The timeline (illustrative):

- The connector stopped at 18:00 on Friday.
- It restarted at 08:00 on Tuesday, 86 hours later.
- The capture job kept running all weekend.
- Tuesday's 02:00 cleanup deleted everything older than about 02:00 on Saturday.

So the saved LSN (log position number) was now older than the oldest data left. That is what "offset invalid" meant. The Debezium documents describe this case for `when_needed` mode: the recorded position is "not available on the server".

Then the reset made it worse. "Latest" skipped all 86 hours, including about 78 hours that were still in the change tables.

**How to prove it:**

- Take the connector's last committed `commit_lsn` from the Connect offsets topic. Compare it with `sys.fn_cdc_get_min_lsn('dbo_Orders')`.
- Read the cleanup job's retention time in `msdb.dbo.cdc_jobs`.
- Check the Agent job history for the 02:00 run on Tuesday.

**2. Production architectural fix**

1. **Recover the missing data.**
   - Send an `execute-snapshot` signal through the signalling table (`signal.data.collection`). This starts an **incremental snapshot** (a re-read in small parts) of `dbo.Orders`.
   - Add `additional-conditions` with a filter such as `OrderDate >= '<Friday>'`, so it reads only the outage period.
   - The snapshot runs in small parts while streaming continues. Watermarks (markers) remove duplicates against live events.
2. **Handle what a snapshot cannot recover.** A snapshot sends only the *current* state of each row.
   - Updates that happened in between are lost for ever. So mark the affected SCD Type 2 history as rebuilt.
   - Rows deleted during the gap never appear. Find them by looking for keys from that period that are in silver but not in the source (anti-join).
   - Finance approves the checked counts and totals for each day.
3. **Increase retention** so it covers the longest outage you can expect, plus a margin. For example, 10 days is 14,400 minutes. The maximum is 52,494,800 minutes.
   - The change applies only after you stop and restart the job.
   - Change tables grow with the retention time. So give them their own filegroup (set of database files).
4. **Watch the time left, not just the delay (lag).**
   - Time left (headroom) = commit time of the connector's LSN minus commit time of `fn_cdc_get_min_lsn`. Alert at 50% of retention.
   - A stopped connector sends no numbers. So run the check from the SQL side. Also alert on the task state from the Kafka Connect REST status address.
   - While it runs, track `MilliSecondsBehindSource`.
5. **Write down the rules.**
   - **Planned stops:** increase retention first, and let the connector finish reading before you stop it.
   - **Recovery choices:** "reset to latest" needs approval from the data owner. Choose on purpose between failing with a clear error (`initial`) and taking a new snapshot automatically (`when_needed`). Set `heartbeat.interval.ms`, so that tables with few changes keep their saved positions up to date.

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

- **Longer retention** costs disk and clean-up work in the live (OLTP) database. But each extra day lets you survive one more day of outage. It is the cheapest protection you can buy.
- **`when_needed`** recovers with nobody doing anything. But it can snapshot a large table again at the worst time, as in [Q291](#sa-m06/h-q291-debezium-re-snapshot-after-uncompacted-connect-topics). For financial tables, it is safer to fail clearly and follow a runbook.
- **Incremental snapshots** need a signalling table in the source database, and write access to it.
- **Choose differently** when the source cannot afford longer retention. Then make the connector highly available, so outages stay short.

#### Follow-up question and quick answer

> **Follow-up:** The database administrator (DBA) refuses 10 days, because change tables already use 400 GB. Now what?
>
> **Quick answer:** Work out the size: daily change volume × number of days, on a separate filegroup. Reduce the volume with `@captured_column_list` in a new capture instance. If that is still not enough, keep retention shorter and rely on operations instead. Set an alert that calls someone when 50% of the time is left. Set a rule that no connector may stay down longer than that.

> 🔗 **Go deeper:** [SQL Server CDC: reading the transaction log](#de-oltp-ingestion/h-sql-server-cdc-reading-the-transaction-log) · [Retention, log growth and the cost to OLTP](#de-oltp-ingestion/h-retention-log-growth-and-the-cost-to-oltp) · [4. T-SQL: watch CDC and Change Tracking health](#de-oltp-ingestion/h-4-t-sql-watch-cdc-and-change-tracking-health)

### Q838. New column missing from SQL Server CDC

> **Scenario.** A housing association adds a column that allows empty values to a tenancy table, captured by Debezium from SQL Server CDC (change data capture). The app fills it, but it never appears in change events or the lakehouse, with no errors. What does CDC need when a table changes, and how do you roll out changes safely?

> **The idea:** A capture setup records the columns that existed when it was made. A new column needs its own rollout step.

#### Architectural answer

**1. Root cause / core challenge**

SQL Server CDC fixes the columns of a change table when the capture instance (one table's capture setup) is created. Microsoft Learn says the capture process does this by "ignoring any new columns not identified for capture when the source table was enabled". Other schema changes (table structure changes) behave differently:

- A **dropped** column gets NULLs in later change rows.
- A **changed data type** is passed on to the change table.
- An **added** column is left out, with no message.

Debezium reads the change table, so it never sees the column. Its documents add that "you cannot use Debezium to update capture tables": a SQL Server operator with `db_owner` rights must do it.

There is no error, because nothing failed. CDC did record the `ALTER` in `cdc.ddl_history`, but nobody reads that table.

There is another effect. Every tenancy row changed since the `ALTER` already has the new value in the source, but the lakehouse does not have it. Fixing capture alone will not fill in those rows.

**How to prove it:** `sys.sp_cdc_get_ddl_history` shows the `ALTER TABLE ... ADD`. `cdc.captured_columns` for `dbo_Tenancy` does not list the column. The `after` part of recent events has no field for it.

**2. Production architectural fix**

1. **Create a second capture instance.**
   - A table can have at most **two** capture instances, and each name must be unique.
   - Use Debezium's **online** procedure. The source table is already changed, so enable `dbo_Tenancy_v2`. Debezium sees both instances and logs that it is moving to the new change table.
   - Wait for its message that it has finished reading the old instance. Then disable `dbo_Tenancy`.
   - Events between the `ALTER` and the new instance still lack the field.
2. **Fill the gap (backfill).** Send an incremental snapshot signal for `dbo.Tenancy`. If there is a modified-date column, filter on it from the time of the `ALTER`. The snapshot sends the current rows again, with the new column.
3. **Change later tables on purpose.**
   - Add the column to silver with `ALTER TABLE ... ADD COLUMNS`, or use `MERGE WITH SCHEMA EVOLUTION` (Databricks Runtime 15.4 LTS and above).
   - Do not use the session-wide auto-merge setting. Databricks calls it legacy.
   - A schema change stops streams that read the table. So restart them on purpose.
   - If you use a schema registry (a store of message formats), add the field as optional with a default value, so that compatibility checks pass.
4. **Make it a written release step, not something only a few people know.**
   - Any database change on a CDC table starts a checklist: new capture instance, data contract update, silver table change, backfill, then checks.
   - Use the **offline** procedure when readers cannot accept a gap: pause writes, let Debezium finish reading, stop it, change the table, create the new instance, then restart.
   - Renamed columns and changes to whether nulls are allowed need the same steps.
5. **Guardrail.** Every night, run a check that compares `sys.columns` with the captured columns of each instance. Call the on-call person if they differ.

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

- **Online or offline.** Online means no downtime, but some events lack the field and you must backfill them. Offline means no gap, but writers must pause.
- **Two instances** write twice as many change rows for that table while both exist. Keep that time short.
- **Automatic schema change in MERGE** is easy, but it lets any new source column through. For controlled silver tables, change the schema yourself.
- **Choose differently** if schema changes happen often. Then Fabric mirroring or a managed connector that handles schema changes may cost less to run. Check its limits on schema changes first.

#### Follow-up question and quick answer

> **Follow-up:** A second change arrives while two capture instances already exist. What happens?
>
> **Quick answer:** `sp_cdc_enable_table` fails, because the limit is two. Finish the first move and remove the old instance before you start the next one. Put related table changes into one release, so each table needs only one move.

> 🔗 **Go deeper:** [SQL Server CDC: reading the transaction log](#de-oltp-ingestion/h-sql-server-cdc-reading-the-transaction-log) · [Debezium into Event Hubs over the Kafka protocol](#de-oltp-ingestion/h-debezium-into-event-hubs-over-the-kafka-protocol) · [Schema enforcement vs schema evolution](#de-delta-streaming/h-schema-enforcement-vs-schema-evolution)

### Q839. Ordering Debezium changes before MERGE

> **Scenario.** A ticket marketplace saves Debezium change events as files and MERGEs them into silver tables every five minutes. A few seat records keep old prices, always when several updates to one row arrive close together. Why does MERGE apply them in the wrong order, and which ordering key and pattern fix it?

> **The idea:** Time stamps can be equal, so they can't order changes. Use the database's own change position.

#### Architectural answer

**1. Root cause / core challenge**

A Delta `MERGE` allows only one source row to update a target row. So the job reduces each batch to one row per seat. The bug is in how it picks that row.

**Time is the wrong key for ordering.**

- `source.ts_ms` is the commit time. Every change in one transaction has the same value, and separate commits in the same millisecond also tie.
- The message wrapper's `ts_ms` is when the connector processed the event.
- The file name, or the time Event Hubs received the message, shows arrival order, not commit order.

When two times are equal, `row_number()` or `dropDuplicates` keeps any one of the rows. That is why only fast groups of updates go wrong.

**Arrival order is not commit order.**

- Retries, rebalances (partitions moving between readers) and the order files are listed can put an older event in a *later* batch.
- A `WHEN MATCHED THEN UPDATE` with no condition then replaces the newer price with the older one.
- A late update after a delete brings the row back.

**The right key comes from the database log.** Debezium orders SQL Server changes by `commit_lsn`, then `change_lsn`. `event_serial_no` separates events with the same position, and an update has 2. So order by (`commit_lsn`, `change_lsn`, `event_serial_no`). This is the same order in which the database committed.

**How to prove it:** for the seats with old prices, list that key's events in bronze (raw data), ordered by that key. You will find one of two things. Either the winning row is not the highest LSN in its batch, or a higher LSN row arrived one batch earlier.

**2. Production architectural fix**

1. **Keep the ordering fields in bronze.** Store `commit_lsn`, `change_lsn`, `event_serial_no` and `op` as columns. Never remove them.
   - Debezium writes LSNs as hexadecimal parts separated by colons. Check on a sample that they have a fixed width before you compare them as strings. If not, convert them to binary.
2. **Remove duplicates inside the batch**, keeping the highest key for each seat.
3. **Protect the MERGE across batches.**
   - Store the key as `seq` in silver.
   - Update or delete only `WHEN MATCHED AND s.seq > t.seq`. Databricks Runtime 16.0 and above also uses `WHEN MATCHED` conditions when it looks for duplicate matches.
   - Write deletes as markers (soft tombstones: `is_deleted`, `seq`), so that a late, older event cannot bring the seat back. Remove the markers only after a time longer than any likely delay.
4. **Or let the engine do it.** Lakeflow `AUTO CDC ... SEQUENCE BY STRUCT(commit_lsn, change_lsn, event_serial_no)` orders by the first field, then the next, and drops late, older updates. Note that `AUTO CDC` is a Databricks API, not part of Apache Spark Declarative Pipelines.
5. **Keep the order earlier in the flow.**
   - Keep the Debezium message key as the primary key, so each seat stays in one partition.
   - For Debezium Server's Event Hubs output (sink), prove that messages are routed by key. Its documents say it sends events in turn (round-robin) when no partition ID or key is set, and that dynamic routing uses the record key. So test which one you get.
   - Use idempotent producers (retries do not create duplicates or change order), as in [Q295](#sa-m06/h-q295-retries-and-in-flight-requests-reorder-price-updates).
6. **Guardrail.**
   - In every batch, count "stale rejects" (rows where `s.seq <= t.seq`).
   - Every night, compare a sample of seats with the source.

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

- **The guard column** adds a little storage per row and one comparison per match. That is very small compared with wrong prices.
- **Tombstones** keep deleted keys in silver. Gold views must filter on `is_deleted`, and a clean-up job must run.
- **`AUTO CDC`** removes the ordering code you write yourself, but ties you to Lakeflow on Databricks.
- **Choose differently** if the source cannot give LSNs, for example when you poll (query again and again). Then use a row version that only goes up, such as `rowversion`, never clock time.

#### Follow-up question and quick answer

> **Follow-up:** Can you just order by `ts_ms` and use the Kafka offset (message position) when times are equal?
>
> **Quick answer:** The offset orders events only inside one partition, and only while that topic exists. Creating the topic again, changing the partitions or taking a new snapshot breaks it. The LSN is the database's own commit order and is still correct after all of these, so use it.

> 🔗 **Go deeper:** [9. PySpark: apply the changes to silver, ordered by LSN, deletes included](#de-oltp-ingestion/h-9-pyspark-apply-the-changes-to-silver-ordered-by-lsn-deletes-included) · [3. The returns job as a safe, idempotent MERGE](#de-delta-streaming/h-3-the-returns-job-as-a-safe-idempotent-merge) · [Q285. Capture hour folders mistaken for de-duplicated truth](#sa-m06/h-q285-capture-hour-folders-mistaken-for-de-duplicated-truth)

### Q840. Purging national insurance numbers from CDC

> **Scenario.** A lender streams its customer table through Debezium into Event Hubs and a bronze (raw) lakehouse. A privacy review finds national insurance numbers and full addresses in every change event, kept in topics, files and stream checkpoints. Where do you hide or drop sensitive columns, and how do you delete what is already there?

> **The idea:** Capture copies every column to many places by default. Drop or mask sensitive fields at the start.

#### Architectural answer

**1. Root cause / core challenge**

Strictly, nothing was set up wrongly. The defaults capture everything:

- `sp_cdc_enable_table` with a NULL `@captured_column_list` puts every column in the change table.
- Debezium sends every captured column, in both the `before` and `after` copies of the row.

So the data is now stored at every step, and each place has its own retention time:

- **SQL Server change tables**, for 3 days by default.
- **Event Hubs**, for up to 7 days on Standard or 90 days on Premium. Events "can't be explicitly deleted".
- **Capture Avro files and the bronze Delta files**, plus every older version kept for time travel.
- **The Delta transaction log.** Its statistics for each file store the smallest and largest values of the first 32 columns. Log files stay 30 days by default, whatever `VACUUM` does.
- **Checkpoints.** Kafka source offsets contain no message data. But **state stores** (the stream's memory) do, if a step such as de-duplication or a running total keeps these columns.

Kafka Connect's offsets topic and the SQL Server schema history hold positions and table changes, not rows.

**How to prove it:** read sample events from each hub. Check bronze's statistics settings with `DESCRIBE DETAIL`. List the `state/` folders under each checkpoint. Search error logs and dead-letter topics (failed messages).

**2. Production architectural fix**

1. **Agree the goal with the data protection officer (DPO) first.** For each column, decide what to do. Remove it, replace it with a code (pseudonymise), or keep it on a restricted path. Agree what proof you will give.
   - A salted hash (scrambled code) of a national insurance number is still personal data. It is pseudonymised, not anonymous.
2. **Stop it at the source.**
   - Create a new capture instance with a `@captured_column_list` that leaves out the address lines and the raw number. Follow the Q838 procedure.
   - In Debezium, set `column.exclude.list` for columns that nobody needs.
   - Set `column.mask.hash.<algorithm>.with.salt.<salt>` where analysts need a key to join on.
   - Set `column.mask.with.<n>.chars` where a field must exist but stay blank.
   - The salt is part of the setting name, so keep the connector settings in Key Vault.
   - Primary key columns always stay in the message key, even if you remove them from the value. So never use the number as a key.
   - If fraud checks need the real value, send it on a separate hub with strict access rules (RBAC) and short retention.
3. **Delete it from later steps, in order: source, then Event Hubs, then lake, then checkpoints.**
   - **Event Hubs:** once all readers have passed the last event with personal data, lower the retention. The change applies to existing events. Or delete the hub and create it again. Delete the Capture blobs, including soft-deleted copies and old versions.
   - **Bronze:** rebuild it instead of patching it. Create a new table from the old one without the columns (CTAS), swap names, then drop the old table. That removes the old files *and* the old log. Set the schema's recovery time for dropped tables (`RETAIN DROPPED`), which is in Public Preview, so the files are deleted quickly.
   - **If you patch instead:** set the columns to null, run `REORG TABLE ... APPLY (PURGE)`, then run `VACUUM` after the retention time. Statistics in the log stay until the log is cleaned up.
   - **Clones:** drop shallow clones of bronze first. In Unity Catalog, `VACUUM` keeps source files that any shallow clone still uses.
   - **Checkpoints:** start new checkpoints from a chosen offset after the last event with personal data, then delete the old folders. If you restart from the earliest offset, you would load the old events from the hub again.
4. **Guardrails.**
   - Label sensitive columns in the data contract.
   - Make the build (CI) reject connector settings that do not mask them.
   - Leave them out of `delta.dataSkippingStatsColumns`.
   - On a schedule, search bronze for values that look like national insurance numbers.
   - Record every deletion step with its time, for the DPO.

```json
{
  "connector.class": "io.debezium.connector.sqlserver.SqlServerConnector",
  "table.include.list": "dbo.Customer",
  "column.exclude.list": "dbo.Customer.AddressLine1,dbo.Customer.AddressLine2",
  "column.mask.hash.SHA-256.with.salt.REPLACE_FROM_KEY_VAULT": "dbo.Customer.NiNumber",
  "column.mask.with.8.chars": "dbo.Customer.MobileNumber"
}
```

*Shape only: check the column name format for your connector version.*

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Leave out at the capture instance | The data never leaves SQL Server | Needs a switch to a new capture instance |
| Debezium masking | One setting change | Values still stay in change tables for the retention time |
| Rebuild bronze | Removes files and log together | Readers have downtime. Streams restart |
| REORG plus VACUUM | Table stays in place | Log statistics stay, and you must wait for retention |
| Create the hub again | Deletes immediately | Readers must reset their offsets |

Choose differently if analysts really need the real values. Then use a restricted silver table with Unity Catalog column masks, and keep all earlier steps free of real values.

#### Follow-up question and quick answer

> **Follow-up:** Next month one customer asks for their data to be erased. Can this design handle it?
>
> **Quick answer:** Earlier steps now hold no real identity numbers. Events expire with hub retention, and the restricted table needs a `DELETE` plus `REORG` and `VACUUM` within the agreed time. If the hashed key must also go, change the salt or use a key for each person, and record each step as proof.

> 🔗 **Go deeper:** [Q647. National insurance numbers in a 30-day CDC stream](#sa-m13/h-q647-national-insurance-numbers-in-a-30-day-cdc-stream) · [GDPR in an append-only world](#messaging-kafka/h-gdpr-in-an-append-only-world) · [7. Audit snapshots, history and erasure](#de-delta-streaming/h-7-audit-snapshots-history-and-erasure)

### Q841. Choosing a SQL Server CDC path into Fabric

> **Scenario.** A distributor needs 70 on-premises SQL Server tables in a Fabric lakehouse within 15 minutes, 12 with SCD Type 2 history (keep old versions). Options are Fabric mirroring, a Copy job in CDC mode, Debezium Server to Event Hubs, or Eventstream with DeltaFlow, still in preview. Which do you choose on running, history, order and gateway needs?

> **The idea:** Keeping a fresh copy and keeping history are separate needs. One tool may not do both well.

#### Architectural answer

**1. Root cause / core challenge**

Keeping 70 tables fresh is a copying (replication) problem. Keeping history for 12 tables is a data design (modelling) problem. No single tool is the best at both.

- **Mirroring** is generally available (GA) for SQL Server. It uses CDC on 2016–2022, and the Fabric change feed (with Azure Arc) on 2025. It goes through an on-premises or virtual network data gateway. Changes can be published as often as every 15 seconds. The result is **only a copy of the current state**: updates replace data and deletes remove it. Delta change data feed on mirrored tables is a paid "extended capability" that is still in preview.
- **Copy job CDC** lists on-premises SQL Server as a CDC source and supports SCD Type 2 as a way to write. Microsoft Learn marks that write method as **preview**. It captures **net changes only** (the final result since the last run), so history is per run, not per change. It supports only the default capture instance, and SCD2 does not work if you create the destination schema yourself first.
- **Eventstream with DeltaFlow** is in preview. Its SQL Server CDC source lists SQL Server on Azure VMs, Amazon RDS and Cloud SQL, reached over a public address or through connector VNet injection. On-premises SQL Server is not listed. The connector supports only Basic authentication (user name and password). DeltaFlow's metadata has a timestamp, not an LSN.
- **Debezium Server** gives one event for each change, ordered by commit LSN and then change LSN, but you run all of it yourself.

**How to prove it.** On the 12 tables, count the updates per key in each run interval. If auditors need every version in between, keeping one version per run is not enough.

**2. Production architectural fix**

| | Mirroring | Copy job CDC | Debezium Server | Eventstream DeltaFlow |
|---|---|---|---|---|
| Status | GA | CDC listed. SCD2 preview | Open source, you run it | Preview |
| Gateway | Yes | Yes | No. Sends out to Event Hubs | On-premises source not listed |
| History | Current state | SCD2 per run | Every change | Every change, in an Eventhouse |
| Ordering | Managed | Managed | Your job: key routing and LSN | Timestamp only |
| Work to operate | Lowest | Low | Highest | Low, but preview |

1. **Build a gateway cluster** of at least two machines near the source. Watch the source's transaction log: open transactions stop the log from being cleared.
2. **Mirror the 58 current-state tables.** There is no schedule, and the copy compute does not use capacity units. A paused capacity stops replication.
3. **Use Copy job CDC for the 12 SCD2 tables**, in their own job, because SCD2 applies to every table in a job. Run it every 5 minutes (illustrative) and let it create the destination tables. Keep the two sets of tables separate, so each table has exactly one capture owner.
4. **A way out if needed.** If audit needs every version, or preview status is not acceptable, move only those 12 tables to Debezium:
   - Use the `eventhubs` output (sink) with routing by key. The Debezium Server documents describe both round-robin (in turn) sending and key-based dynamic routing as the default. So test which one you get: round-robin breaks the order for each key.
   - Store offsets (read positions) in lasting storage. The default is a local file.
   - Move schema history away from Kafka, which is its default.
   - Add rows to bronze, then MERGE into SCD2 ordered by `commit_lsn, change_lsn`.
5. **Guardrails:**
   - A freshness measure (SLI) per table (now minus the last commit time), with an alert at 10 minutes.
   - An alert on the CDC cleanup job and on gateway health.
   - A daily comparison of row counts with the source.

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

- **Two tools** means two places to monitor. But each table has one owner, and most tables use the generally available path.
- **Copy job SCD2 is in preview and records one version per run.** Running more often gives finer history. But you pay for more runs and put more load on the gateway.
- **Debezium** gives the most accurate history and needs no gateway. The price is a Java service, offset storage, key routing and MERGE code that you own.
- **DeltaFlow** fails today on network access, login method and ordering. Look again when it is generally available.

#### Follow-up question and quick answer

> **Follow-up:** Why not mirror all 70 tables, turn on change data feed and build SCD2 in Spark?
>
> **Quick answer:** It works, but the change data feed feature is in preview and paid, and it records mirror commits, which may already combine several source changes. It is a fair second choice if the business accepts one history version per mirror batch.

> 🔗 **Go deeper:** [Fabric mirroring: zero-ETL replication](#de-oltp-ingestion/h-fabric-mirroring-zero-etl-replication) · [Debezium into Event Hubs over the Kafka protocol](#de-oltp-ingestion/h-debezium-into-event-hubs-over-the-kafka-protocol) · [Q742. Paused capacity leaves Monday mirror stale](#sa-m15/h-q742-paused-capacity-leaves-monday-mirror-stale)

### Q842. New checkpoint silently skips idempotent Delta writes

> **Scenario.** A fraud team redeploys a Structured Streaming job with a new checkpoint location to fix a bug, keeping its repeat-safe foreachBatch Delta writes. The job runs green, but no new rows reach the table for six hours. Why did Delta silently skip the writes, and what is the safe way when a checkpoint must change?

> **The idea:** Delta skips writes it thinks it has already seen. A new checkpoint restarts the batch numbers, so change the writer's ID.

#### Architectural answer

**1. Root cause / core challenge**

Idempotent writes (safe to repeat) in `foreachBatch` pass two options:

- `txnAppId`, a fixed string.
- `txnVersion`, usually the `batch_id`.

Delta records this pair in the transaction log as a transaction ID. It ignores any write with a pair that it has seen before. That is what makes a repeated batch harmless.

A new checkpoint (saved stream position) **starts batch IDs again at 0**. The code kept the same `txnAppId`, and the log remembers that app ID at, say, version 2,160. So every batch from 0 to 2,160 looks like a duplicate, and is thrown away with no error.

Databricks warns about exactly this: with a new checkpoint you must give a different `txnAppId`.

With a 10-second trigger, 2,160 batches take about 6 hours (illustrative). After that, writes "start working" again. That explains the six-hour gap.

The rows are not late. For the stream, they are **lost**. The new checkpoint recorded those source positions as processed.

There is a second gap. A new query over the Kafka protocol (also Event Hubs) starts at `startingOffsets`, and the default for streaming is `latest`. Events that arrived between the old job stopping and the new one starting were never read.

**How to prove it:**

- Query progress shows `numInputRows > 0` and a growing `batchId`.
- `DESCRIBE HISTORY` shows no new versions.
- The last `txn` entry for the app ID in `_delta_log` has a version higher than the current `batchId`.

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

1. **Stop, and measure the loss.**
   - From the old checkpoint's last `offsets` and `commits` files, read the last committed offset of each partition.
   - From the new checkpoint, find the offsets of the first batch that committed.
   - Confirm that the source still keeps the data at both ends (retention).
2. **Fill the gap (backfill)** with a batch read between those offsets, using `startingOffsets` and `endingOffsets` as JSON for each partition. Write it with a new, one-time `txnAppId`, or with a MERGE that only inserts, on `transaction_id`. Then any overlap does no harm.
3. **Link the app ID to the checkpoint**, so a new checkpoint can never reuse an old ID:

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

   Another way is to keep the app ID and add a fixed number to `txnVersion` (last recorded version + 1 + `batch_id`). That works, but it is easier to get wrong.

4. **Write a runbook (written steps) for changing a checkpoint:**
   - First check if the change really needs a new checkpoint. Changes to filters, rate limits and triggers usually do not. Changes to sources, stateful steps and sink (output) types do.
   - If it does: stop the old query and record its offsets. Start the new query with clear `startingOffsets` and a new app ID. Check the first Delta commit before you leave. Keep the old checkpoint, read-only, for a week.
5. **Guardrails:**
   - **Freshness alert:** rows are read, but no table commit for 15 minutes.
   - **Check at start:** on batch 0, read the latest `txn` version for `APP_ID`. Fail with a clear error if it already exists.

**3. Key trade-offs**

- **An app ID built from the checkpoint** is automatic. But renaming the checkpoint path now changes the identity, on purpose. Write that down.
- **A version offset** keeps one app ID for tracking history. But a wrong number causes the same bug in the other direction.
- **Safety through MERGE** survives any checkpoint mistake, but costs a join per batch. Use it for tables that move money.
- **Backfill** depends on source retention. If Event Hubs or Kafka retention is shorter than the time you take to notice, the data is lost for ever.

#### Follow-up question and quick answer

> **Follow-up:** Could you just make old transaction IDs expire with `delta.setTransactionRetentionDuration`?
>
> **Quick answer:** It limits how long Delta remembers app IDs; Databricks lists no default, so they are kept with no time limit. But a short limit weakens the duplicate protection that retries need, and it would not have acted within six hours anyway. Fix the ID, not the memory.

> 🔗 **Go deeper:** [Structured Streaming: a table that never stops growing](#de-delta-streaming/h-structured-streaming-a-table-that-never-stops-growing) · [Idempotency patterns](#de-cheatsheet/h-idempotency-patterns) · [Q282. Recreated checkpoint container silently skips six hours](#sa-m06/h-q282-recreated-checkpoint-container-silently-skips-six-hours)

### Q843. Dedup state versus hours-late meter readings

> **Scenario.** A smart meter platform removes duplicate readings in Structured Streaming with no watermark (late-data limit). After six weeks, saved state is hundreds of gigabytes and micro-batches take minutes. A ten-minute watermark fixes that but drops rural readings arriving hours late. How do you balance state size against late data?

> **The idea:** To remove duplicates, a stream must remember keys. The **watermark** decides how long, and how late data may be.

#### Architectural answer

**1. Root cause / core challenge**

`dropDuplicates(["meter_id", "reading_ts"])` without a watermark (a limit on how late data may be) never removes anything from state (the stream's memory). Every reading is a new key. So state grows for as long as the query runs.

As an illustration:

- 2 million meters × 96 readings a day is 192 million keys a day.
- Six weeks is about 8 billion keys.
- Every micro-batch must then save and upload state of that size, so batches slow down to minutes.

The ten-minute watermark limits the size by **throwing data away**. The stream has one watermark: the newest event time seen, minus 10 minutes. City meters keep that close to "now".

A countryside reading that arrives three hours late is older than the watermark. So it is thrown away **before the duplicate check**, even if it is the first and only copy.

There is no queue for failed messages. The only sign of the loss is in `stateOperators.numRowsDroppedByWatermark`.

So the real choice is where to keep the memory for duplicates. It can be in stream state, which must be limited by time. Or it can be in the table, which needs no limit.

**How to prove it:**

- Draw a chart of `numRowsDroppedByWatermark` for each batch.
- Draw how `ingest_ts - reading_ts` is spread, by region. Its p99.9 is the lateness you must accept, say 26 hours (illustrative).

**2. Production architectural fix**

1. **Stop losing data now.** Save everything in a bronze (raw) table that only adds rows, with no duplicate removal and no watermark. It holds every reading, late or not.
2. **Move the main duplicate removal into the table.** Run an insert-only MERGE in `foreachBatch`:
   - Remove duplicates inside the micro-batch first, because MERGE does not.
   - Limit the search of the target table to a date range wider than the longest lateness. Cluster the table on `reading_date, meter_id`.
   - No state is needed, so any lateness inside the date range is fine. Send readings older than that to a daily batch check, or they would be inserted as duplicates.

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

3. **Keep a fast path if dashboards need data in seconds.** Use `dropDuplicatesWithinWatermark(["meter_id", "reading_ts"])` with a short watermark on RocksDB (a state store on disk). Label its output as provisional. Silver (the cleaned table) stays the official truth, and late readings correct it there.
4. **Another choice: make the watermark as long as the lateness.** A 26-hour watermark holds about 1.1 days of keys, about 210 million (illustrative). RocksDB keeps them on local disk, not in Java memory. It is the default from DBR 17.3 LTS. Readings more than 26 hours late still go to a matching job.
5. **Think about a time limit based on clock time (processing-time TTL).** `transformWithState` (DBR 16.2 and above) can keep each key with a TTL in `ProcessingTime` mode. Then late event times never cause a reading to be thrown away. A duplicate is caught if it arrives within, say, 48 real hours of the first one. TTL is not supported in `EventTime` mode.
6. **Guardrails:**
   - Alert if `numRowsDroppedByWatermark` is ever above zero on the main path.
   - Alert when state memory or disk grows for any step.
   - Plan for a new checkpoint. Changing a duplicate removal step needs one, and that brings back the `txnAppId` trap if you use idempotent writes.

**3. Key trade-offs**

| Option | State | Late data | Cost |
|---|---|---|---|
| MERGE into the table | None | Kept, inside the MERGE date range | A join per batch. Clustering matters |
| Long watermark plus RocksDB | About one day of keys | Kept, up to the watermark | Local disk. Slower restarts |
| Processing-time TTL | Keys for the TTL period | Kept, based on arrival time | Your own code. DBR 16.2 and above |
| Short watermark | Very small | Thrown away without a message | Only for provisional views |

Choose the long watermark when speed matters more than the cost of joins. Choose the MERGE when billing must be correct.

#### Follow-up question and quick answer

> **Follow-up:** Why not give countryside meters their own input stream with a longer watermark?
>
> **Quick answer:** It works, because each input has its own watermark, and the default overall rule, `min`, follows the slowest one. But it doubles the jobs, and a meter that changes group breaks the split, so keep the table-based duplicate check as the safety net.

> 🔗 **Go deeper:** [Streaming semantics](#de-cheatsheet/h-streaming-semantics) · [4. POS events: Event Hubs to bronze, then a watermarked aggregate with restatement](#de-delta-streaming/h-4-pos-events-event-hubs-to-bronze-then-a-watermarked-aggregate-with-restatement)

### Q844. Auto Loader evolution modes and rescued data alerts

> **Scenario.** A marketplace's Auto Loader stream fails each time a seller feed adds a column, and on-call restarts it at 03:00. Another feed changed a column's type, and its values went into the rescued data column for three weeks unseen. How do you choose how each feed handles new columns, and how do you alert on rescued data?

> **The idea:** A stream can stop for a new column or set odd values aside. Choose per feed, and alert on what's set aside.

#### Architectural answer

**1. Root cause / core challenge**

In both incidents, Auto Loader (Databricks' tool that picks up new files) worked as documented. Nobody was watching the right signal.

- **The 03:00 failure is intended.** `addNewColumns` is the default when you give no schema (list of columns and types). In this mode, Auto Loader first adds the new column to the saved schema. Then it stops the stream with `UnknownFieldException`. A restart continues with the new schema. Databricks recommends running such streams as Lakeflow Jobs that restart automatically. This job had no retry, so a person had to be the retry.
- **The type change was saved aside, not refused.** A schema hint or automatic type guessing expected `price` to be a decimal number. The feed started sending text such as "12.50 GBP", so the column became null. The original value went into `_rescued_data`, a JSON field that holds the column name and the source file path. Nothing failed, so nothing alerted.

The modes:

| Mode | On a new column | On a wrong type |
|---|---|---|
| `addNewColumns` | Updates the schema, fails once, continues after restart | Rescued |
| `addNewColumnsWithTypeWidening` | Same, and also makes types wider, such as `int` to `long` (Public Preview, DBR 16.4 and above) | Changes it cannot make are rescued |
| `rescue` | Never changes the schema and never fails. Puts the column in rescued data | Rescued |
| `failOnNewColumns` | Fails, and stays failed until you change the schema or remove the file | Rescued only if `rescuedDataColumn` is set |
| `none` | Ignored, and not rescued unless `rescuedDataColumn` is set | Depends on that setting |

When you give a schema, `none` is the default, and `addNewColumns` is not allowed. Schema hints still work with it.

**How to prove it:** count the rows with rescued data for each feed for each day. The field also names the source file.

```sql
SELECT feed_id, date(_ingest_ts) AS d, count(*) AS rescued
FROM bronze.seller_feeds
WHERE _rescued_data IS NOT NULL
GROUP BY ALL ORDER BY d;
```

**2. Production architectural fix**

1. **Make the restart automatic.** Run each stream as a Lakeflow Jobs task with retries, or inside a Lakeflow pipeline. The pipeline also manages schema locations and checkpoints (check how its update retries handle the restart). Then an added column costs one retry, not a night call.
2. **Choose a mode for each type of feed, and record it in a feed list (registry):**
   - **Open marketplace feeds** (extra optional fields): `addNewColumns` with retries. Add an alert on schema location changes that tells the feed's owner a column arrived.
   - **Many small feeds that you do not trust:** `rescue`. The stream never stops. Add a column to the schema only after a review.
   - **Finance and payout feeds with a contract:** `failOnNewColumns` with a schema that you give. Stopping is correct here. So send the alert to the owning team's queue for working hours, not to the 03:00 pager.
   - **Number type changes on trusted feeds:** think about `addNewColumnsWithTypeWidening`, when its preview status is acceptable.
3. **Fix the important types** with `cloudFiles.schemaHints`, for example `price DECIMAL(12,2), seller_id STRING`. Then bad values are rescued, where the alert below can see them.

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
   - For **important columns**, call the on-call person if the count is above zero.
   - For **other columns**, create a ticket when the share passes a limit for each feed per hour.
   - Add a warning-only rule (expectation) `_rescued_data IS NULL` in silver, so the rate is recorded.
   - Send rescued rows to a quarantine table.
5. **Repair the three weeks from the JSON field.** The original values are still in `_rescued_data`. So an UPDATE with `try_cast` recovers them without reading the files again.

**3. Key trade-offs**

- **`addNewColumns` with retries** adds columns quickly, but bronze schemas grow with no review.
- **`rescue`** never stops. But useful new data stays in JSON until someone moves it into a column. Without an alert, nobody may see it, as this incident showed.
- **`failOnNewColumns`** protects contracts, but every change blocks a feed.
- **Type widening** is in preview, so wait for general availability on regulated feeds.

#### Follow-up question and quick answer

> **Follow-up:** Why not let `cloudFiles.inferColumnTypes` guess every type, and skip the hints?
>
> **Quick answer:** The guess is made from a sample, by default 50 GB or 1,000 files, and then kept. So one strange file can choose the type for ever. Hints state the contract clearly. Then wrong values go to rescued data, where your alert can see them.

> 🔗 **Go deeper:** [Auto Loader: files in, exactly once](#de-delta-streaming/h-auto-loader-files-in-exactly-once) · [Schema drift: three kinds, three responses](#de-quality-governance/h-schema-drift-three-kinds-three-responses) · [Quarantine: let good data flow, hold bad data for a human](#de-quality-governance/h-quarantine-let-good-data-flow-hold-bad-data-for-a-human)

## Governance, security and medallion design (Q845–Q850)

These cases are about who can see data, how it is deleted and how its quality is checked.

### Q845. ABAC GA masks data behind owner-rights views

> **Scenario.** Unity Catalog ABAC (access by attributes) became GA. A bank's finance dashboards, built on views owned by a powerful service account, start showing hidden account numbers and fewer rows to analysts. The views did not change. What changed in how rules apply, and how do you redesign access to be intended and auditable?

> **The idea:** Access rules now apply as the person running the query. Views no longer lend their owner's wider access.

#### Architectural answer

**1. Root cause / core challenge**

ABAC (attribute-based access control, rules based on tags) became generally available on **2026-04-28**. The release note warns of a breaking change. It applies when a user queries a view or function over ABAC-protected tables. Row filters and column masks are now checked with the identity of the **user who runs the query**, not the owner.

Two identities are now involved:

- **The owner's.** Unity Catalog still checks that the view owner can read the base tables. So analysts do not need direct permissions.
- **The person running the query.** Rules are matched against this person: their `TO`/`EXCEPT` group membership, plus tags and conditions.

Customers that Databricks found to be affected had three months before the change applied. Everyone else got the new behaviour at once.

Before general availability, these views worked with the owner's rights. Usually the service principal (app login) was in the `EXCEPT` list of the rules. So everyone who could select from the view saw full account numbers and the rows of every business unit. Nothing in the views changed. The identity that is checked changed.

For a bank, this is more likely a security gap that was closed than a bug. **Decide that first.**

**How to prove it:**

- Run the same view as an analyst and as the service principal.
- Run `SHOW EFFECTIVE POLICIES` on the base tables, and `DESCRIBE POLICY` on each one that matches.
- Check the audit table to see which identity ran the dashboard queries.
- Check the date on which your account left the three-month waiting period.

**2. Production architectural fix**

1. **Sort it out with the data owner. Do not just give access back.** For each masked column and filtered table, record who should see it and why. Do not give dashboard users the service principal's identity. That would create the same gap again with a different name.
2. **Label data clearly with governed tags** (controlled labels), which are generally available:
   - Use keys such as `pii=account_number` (pii means personal data) and `domain=finance`.
   - Limit who has `ASSIGN` on those tags. Whoever can tag a column can move it into or out of a rule.
3. **Write a few wide rules (policies) at catalog or schema level:**
   - A column mask on `pii=account_number`, `TO` `account users`, `EXCEPT` a small group that does account matching.
   - A row filter based on business unit.
   - Each user should match **at most one** different row filter per table and one mask per column. Otherwise queries fail with a conflict error.
   - The limit is 20 principals (users or groups) per rule, so use groups.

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

4. **Keep exceptions for service principals small:**
   - Exempt only the identities that run the ETL and pipelines. A materialized view or streaming table that is refreshed by a masked identity stores masked data for ever.
   - Exempt the owners of clones and shares only where needed.
   - Never exempt the identity behind interactive dashboards. Run dashboards with each viewer's own credentials, so the rules apply to the person.
5. **Add rules on views only where needed.** ABAC rules on views are generally available and need DBR 19 or above. One query can stack at most 5 rules. Stop building views that use the owner's rights as a way to give access.
6. **Make it easy to audit:**
   - Keep the rules as code in Git, reviewed by the data owner.
   - Run tests in the build (CI) with test accounts that check masked and unmasked results.
   - Every week, compare the output of `SHOW EFFECTIVE POLICIES` with last week's.
   - Query `system.access.audit` for changes to rules and tags, and the query history by `executed_by`. Check the exact audit action names in the current docs.
7. **Check the compute.** ABAC needs DBR 16.4 or above, or serverless. Older runtimes refuse access (fail closed). So check the BI warehouses and every job cluster.

**3. Key trade-offs**

- **Checking the person who runs the query** is safer and easier to explain. But views can no longer give extra access. Real needs must become clear group exceptions.
- **Exempt identities** see raw data. So each one is a powerful identity to review every three months.
- **Dynamic views** (views with access logic inside) are flexible and run filters early. But they lack a `SecureView` barrier and audit by tag. Use them to reshape data, not to protect it.
- **Identity-attribute and DENY policies** are in Beta. Plan for them, but do not depend on them.

#### Follow-up question and quick answer

> **Follow-up:** A gold materialized view now shows masked account numbers to the account matching (reconciliation) team, who are exempt. Why?
>
> **Quick answer:** The materialized view was refreshed by a pipeline identity that the mask rule covers, so it stored masked values. Add that identity to `EXCEPT`, apply the rule to the materialized view itself, and run a full refresh.

> 🔗 **Go deeper:** [8. Unity Catalog: grants, tags, an ABAC mask and a lineage query](#de-delta-streaming/h-8-unity-catalog-grants-tags-an-abac-mask-and-a-lineage-query) · [Unity Catalog: one front desk for every table](#de-delta-streaming/h-unity-catalog-one-front-desk-for-every-table) · [Q739. Open engine bypassing masking via storage](#sa-m15/h-q739-open-engine-bypassing-masking-via-storage)

### Q846. Erasure that survives DELETE in Delta

> **Scenario.** An EU clothing shop handles deletion requests by running DELETE on its Delta customer tables and marking them done. An auditor recovers deleted customers through time travel and by reading Parquet files directly from storage. Why are the rows still there? What deletion process can you prove, including clones and shared copies?

> **The idea:** A `DELETE` writes a new version and leaves old files behind. Deletion isn't done until those files and copies are gone.

#### Architectural answer

**1. Root cause / core challenge**

A Delta `DELETE` writes a new table version. It does not wipe the stored data. Two things keep the customer's data alive:

- **Old versions.** The files behind earlier versions stay in storage until `VACUUM` removes those older than `delta.deletedFileRetentionDuration` (default 7 days). On Databricks Runtime 18, that table setting controls retention. `delta.logRetentionDuration` (default 30 days) must be at least as long, and time travel past the deleted-file period is blocked. But blocking time travel is not erasure. Until `VACUUM` runs, the files are still in storage, and older clients can still read them.
- **Deletion vectors.** With deletion vectors on, `DELETE` marks rows as removed without rewriting the Parquet file. The *current* file still holds the row. So anyone who reads the Parquet file directly, ignoring the Delta log, sees it. Databricks says you must run `REORG TABLE ... APPLY (PURGE)` and then `VACUUM` to remove the data physically.

Then there are copies that nobody listed:

- **Shallow clones** (copies that point to the same files) in Unity Catalog keep source files "valid" for `VACUUM` while any clone uses them.
- **Deep clones** are separate full copies, often archives kept for a long time.
- **OpenSharing** (the name Databricks now uses for Delta Sharing) recipients can read old versions of tables that are shared with history. They may also keep their own copies.
- **Other places:** raw landing files, exports, backups, and ADLS blob soft delete, which keeps deleted files for 1–365 days. Change data feed files in `_change_data` keep the deleted rows until `VACUUM`. A cluster's disk cache can still serve removed data until the cluster restarts.

**How to prove it:** `DESCRIBE HISTORY` shows `DELETE` commits with no later `REORG` or `VACUUM`. `SHOW TBLPROPERTIES` shows that deletion vectors are on.

**2. Production architectural fix**

1. **"Complete" means you have checked it, not only that you ran `DELETE`.**
2. **Keep a list of erasure requests by person (subject-key register).** Record each request with its keys (customer ID, email hash, loyalty ID), the date received and the legal deadline. Next to it, keep a **list of tables with personal data (PII)**. Build it from Unity Catalog tags, data classification and lineage (data history). It lists every table, volume and export that holds those keys.
3. **Delete in order, driven by that list.** Follow the Databricks order: bronze (raw) first, then pass it on.
   - Use `MERGE ... WHEN MATCHED THEN DELETE` against the request list.
   - Delete raw landing files and source topics (message streams) too.
   - **Streaming tables:** delete in each table, and set `skipChangeCommits` on the streaming reads.
   - **Materialized views:** refresh them.
   - Run `REORG ... APPLY (PURGE)` on every table with deletion vectors.
4. **Finish the physical removal.**
   - Let `VACUUM` run after the retention period. Predictive optimization does this on Unity Catalog managed tables. Otherwise, schedule it.
   - Keep the 7-day limit. Do not force 0 hours. Include the soft delete period in your deadline.
   - Restart clusters that run for a long time, or clear their disk cache.
5. **Clones and shares:**
   - Do the same steps in every deep clone.
   - Drop and create again any shallow clones made before the erasure.
   - Tell OpenSharing recipients and export recipients, and record their confirmation.
6. **Keep a run log that only adds entries.** For each request and table, record the `DELETE`, `REORG` and `VACUUM` commit versions, the check counts, and who ran it. That log is your proof.
7. **Guardrails:** keep personal data in narrow tables, linked by a surrogate ID (your own made-up key). For archives kept for a long time, use crypto-shredding (delete the encryption key so the data cannot be read). Stop people from reading storage directly (use managed tables and give out no account keys).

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

**For the data protection officer (DPO). This is not legal advice:** GDPR Article 12(3) asks for action without undue delay and within one month (which can be extended in some cases). A 7-day `VACUUM` period plus storage soft delete fits inside this, if you design for it.

The DPO decides whether it is acceptable to keep a backup, not used, until it expires.

**3. Key trade-offs**

- **`REORG ... PURGE` for each request** rewrites files and is heavy on big tables. Group requests daily or weekly, inside the deadline.
- **Keeping 7-day retention** delays the physical removal. Never force 0 hours on tables with live streams.
- **Surrogate keys and crypto-shredding** cost design work and key management. They are worth it for fact tables and archives kept for years.

#### Follow-up question and quick answer

> **Follow-up:** The finance team keeps a deep clone archive with 3,650-day retention for audit. Does erasure break it?
>
> **Quick answer:** Only if the archive holds data that identifies people. Erase the person in the archive too: `DELETE`, `REORG` and `VACUUM` with its own retention. Or design the archive to hold only surrogate keys, with the link to personal data stored separately, so deleting the link makes the archive anonymous.

> 🔗 **Go deeper:** [Q828. Zero-retention VACUUM on a points table](#sa-m17/h-q828-zero-retention-vacuum-on-a-points-table) · [Q827. Deletion vectors pile up after cheap merges](#sa-m17/h-q827-deletion-vectors-pile-up-after-cheap-merges) · [Q715. Erasure versus Time Travel, Fail-safe and clones](#sa-m15/h-q715-erasure-versus-time-travel-fail-safe-and-clones)

### Q847. SQL endpoint bypassing OneLake security

> **Scenario.** An insurer uses OneLake security roles so each broker sees only its own policies. Spark notebooks follow the rules. A Power BI report on the lakehouse's SQL analytics endpoint shows every broker's rows to everyone. Which identity does that path use, and how do you close the gap without breaking the report?

> **The idea:** The same data can be read through paths with different identities. Each path must enforce the rules.

#### Architectural answer

**1. Root cause / core challenge**

The SQL analytics endpoint (the SQL way into a lakehouse) has two data access modes:

- **Delegated identity mode**, the default for new endpoints. SQL checks its own `GRANT`s (permissions) and security policies. Then it reads OneLake **as the owner of the lakehouse or endpoint**. Microsoft Learn says clearly that OneLake security rules "will not apply" on this path.
- **User's identity mode.** This passes the signed-in user on to OneLake. So OneLake roles, including row-level security (RLS), decide what each user reads.

Spark notebooks call OneLake as the broker, so the RLS works there. The report reaches the data through the endpoint, so the read happens as the owner, who sees every row. If the semantic model (Power BI data model) also uses a cloud connection with one **fixed identity**, every viewer sees what that identity sees.

A second trap: OneLake security mainly limits **Viewers**. Admins, Members and Contributors keep Read and ReadAll.

**How to prove it:**

- **Endpoint mode:** open the endpoint's Security tab and check the data access mode.
- **Model connection:** check if it uses single sign-on (SSO) or a fixed identity.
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

1. **Stop the leak today.** Remove the brokers' access to the report until the fix is tested. Treat it as a data incident: check the audit logs to see who viewed what.
2. **Option A (best): OneLake security everywhere.**
   - Switch the endpoint to **user's identity mode**. This disrupts the whole workspace: its SQL endpoints are unavailable for a short time and running queries are cancelled. Existing SQL roles are deleted and inline functions are removed. So save them as scripts first, and switch outside working hours.
   - Build the model again as **Direct Lake on OneLake with SSO**. It checks the broker's OneLake roles in memory.
   - Do not stay on Direct Lake on SQL. With OneLake security behind an SSO endpoint, Microsoft Learn says it falls back to DirectQuery (query the source each time) 100% of the time.
   - Know the limit: OneLake RLS allows one filter condition per table, and no dynamic RLS (a filter based on who is signed in). So you need one role for each broker, created by code.
3. **Option B: keep delegated mode and define RLS in SQL.**
   - Use `CREATE SECURITY POLICY` with a filter that joins a table that maps brokers to users. That gives one dynamic rule.
   - The costs: Direct Lake on SQL falls back to DirectQuery for those tables. And you must now keep Spark rules (OneLake) and SQL rules the same.
4. **Option C: brokers only view reports.**
   - Use RLS in the semantic model with `USERPRINCIPALNAME()` and a mapping table.
   - Connect the model with a fixed identity, with SSO off. Give brokers no permission on the lakehouse.
   - Microsoft Learn recommends this pattern for users who only read.
5. **Guardrails:**
   - Brokers are Viewers only.
   - A scheduled test signs in as two test brokers and compares row counts in Spark, the endpoint and the report.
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

| Option | Good side | Cost |
|---|---|---|
| A: user identity mode with Direct Lake on OneLake | One set of rules for every engine. Fast, in-memory | Downtime when you switch mode. One role for each broker |
| B: delegated mode with SQL RLS | Dynamic rules. Familiar T-SQL | Falls back to DirectQuery. Two sets of rules |
| C: model RLS with a fixed identity | Dynamic. Fast. Brokers are kept away from the lake | Rules apply only in this model |

Choose A when brokers also use notebooks or SQL. Choose C when there are hundreds of brokers who only view reports.

#### Follow-up question and quick answer

> **Follow-up:** One broker is a workspace Contributor. Is that broker covered after you switch to user identity mode?
>
> **Quick answer:** Only partly. RLS in user identity mode applies to all users of the endpoint. But a Contributor still has Read and ReadAll in OneLake and can read the files directly from Spark. Outside brokers should be Viewers with the single item shared with them, never workspace members.

> 🔗 **Go deeper:** [Q624. Row-level security bypassed by the owner role](#sa-m13/h-q624-row-level-security-bypassed-by-the-owner-role) · [Fabric Warehouse vs Fabric Lakehouse](#de-warehouse-showdown/h-fabric-warehouse-vs-fabric-lakehouse)

### Q848. Governance after Purview Unified Catalog

> **Scenario.** A national rail company keeps its glossary, data products and lineage (data history) in Microsoft Purview Unified Catalog, beside Databricks Unity Catalog. Purview Unified Catalog ends support on 2027-11-12. Do you move to the Fabric OneLake catalog, rely on Unity Catalog or run both? What happens to sensitivity labels and DLP?

> **The idea:** Data governance tools and data security tools are different things. Check exactly what's retiring before you move.

#### Architectural answer

**1. Root cause / core challenge**

The claim in the scenario is correct. Microsoft announced the change in November 2026, and Microsoft Learn says:

- **What retires:** Purview Unified Catalog and classic data governance.
- **What does not:** Purview as a whole. Its **data security and compliance** features are not affected. These include sensitivity labels, DLP (data loss prevention) and audit.
- **Accounts:** no new data governance accounts can be created.
- **Timeline:** existing accounts stay in maintenance mode until **2027-11-12**.
- **Direction:** governance moves together into Fabric, built on the **OneLake catalog**. The announcement says clearly that some needs "reach beyond what's in Fabric today". So it does not replace every feature.

The real problem: one catalogue was the official record for three things. These were business meaning (glossary, critical data elements, data products), technical metadata and lineage (where data came from), and protection. Each now has a different natural owner:

- **Unity Catalog** already controls the Databricks systems: column lineage, plus governed tags, data classification and ABAC (tag-based access rules), which became generally available in 2026.
- **The OneLake catalog** controls Fabric items, and data reached through OneLake with shortcuts, mirroring or a mirrored Azure Databricks catalog. Its Govern section offers domains, endorsement (approval marks), tags, lineage, impact analysis and governance insights.
- **Purview security** stays where it is.

The Microsoft Learn overview of Fabric governance lists no business glossary, critical data elements or data quality rules. Treat those as the gap.

**How to size the work:** export the list of items in Unified Catalog. Mark each item as Databricks only, Fabric only or across both platforms.

**2. Production architectural fix**

1. **Stop adding now.** No new glossary trees, data products or scans in Unified Catalog. Every new one is more migration work later.
2. **Run two catalogues, each the official one for its own engine.**
   - Unity Catalog owns Databricks tables, lineage and access (ABAC on governed tags).
   - The OneLake catalog owns Fabric workspaces, semantic models and reports. Organise them in domains that match the operator's business areas (timetabling, assets, revenue).
   - Mirror the Unity Catalog catalogs into Fabric, so analysts can find them in one place. Only metadata is copied, and data is read through shortcuts.
3. **Keep the business meaning outside any one tool.**
   - Put glossary terms, critical data elements and data product definitions in Git, as data contracts (ODCS) and product description files.
   - Publish them into both catalogues: Unity Catalog tags and comments, and OneLake catalog descriptions, tags and endorsement.
   - Move quality rules into the pipelines as expectations, owned by the teams that produce the data.
4. **Keep labels and DLP where they are.**
   - Sensitivity labels keep working in Fabric, with default labels, inherited labels and labelling through an API.
   - DLP for Fabric covers semantic models, lakehouses, warehouses, KQL databases, mirrored and SQL databases, and Cosmos databases.
   - Know the limits: Delta tables only, no DirectQuery or live connection models, and no advanced classifiers such as exact data match.
   - Databricks tables get no Purview label inside Databricks. Protect them with Unity Catalog classification and ABAC masks, and let labels apply when the data appears in Fabric or Power BI.
5. **Lineage proof for the regulator:**
   - Unity Catalog lineage system tables for Databricks.
   - Fabric lineage and the scanner APIs for Fabric.
   - OpenLineage events (an open standard) for anything else.
6. **Run both for a time, then keep only the new one.** For three months, answer lineage and ownership questions from both old and new sources. Then remove the old one, by about 2027-08-31 to keep spare time (illustrative). If you must have one glossary across both platforms, look at the third-party catalogues that Fabric connects to.

| Feature | New home |
|---|---|
| Databricks metadata, lineage, access | Unity Catalog |
| Fabric items, domains, endorsement | OneLake catalog |
| Glossary, critical data elements, data products | Contracts in Git, published to both |
| Quality rules | Pipeline expectations |
| Labels, DLP, audit | Purview (unchanged) |

**3. Key trade-offs**

- **Two catalogues** means two places to look. The mirrored catalog and shared contracts make this easier.
- **Contracts in Git** give one source of truth that you can move anywhere. But business data owners (stewards) need a review process that they will really use.
- **Using only the OneLake catalog** works if Databricks only sends data in. It is wrong while most data products live in Unity Catalog.
- **A third-party catalogue** adds licence cost and integration work. Choose it only when one glossary across both platforms is required.

#### Follow-up question and quick answer

> **Follow-up:** The safety regulator asks for column-level lineage from the signalling feed to a published punctuality (on time) figure that crosses both platforms. How do you answer after Purview is gone?
>
> **Quick answer:** Join two lineage graphs at a named handover point. Unity Catalog system tables give column lineage up to the gold table. Fabric lineage covers the mirrored catalog through to the semantic model and report. The data contract names the handover table. So the proof is two queries plus one contract, not a screenshot.

> 🔗 **Go deeper:** [Purview data governance is retiring](#de-quality-governance/h-purview-data-governance-is-retiring-what-it-means-and-where-to-move) · [Lineage and catalogue options](#de-quality-governance/h-lineage-and-catalogue-options) · [Classification and lineage: labels and the family tree](#ea-data-ai/h-classification-and-lineage-labels-and-the-family-tree)

### Q849. Quality gates between drop and fail

> **Scenario.** A delivery platform's silver data pipeline drops rows that break its rules (expectations). After an app release, 18% of orders are silently dropped for a week, and revenue falls with no alert. A similar pipeline that stops on a bad row halts every night. How do you design quality checks, quarantine and alerts between these?

> **The idea:** Dropping bad rows silently hides problems, and failing stops everything. Set bad rows aside and alert on how many.

#### Architectural answer

**1. Root cause / core challenge**

Lakeflow expectations (data quality rules) have three actions:

| Action | SQL | Python | What happens to bad rows |
|---|---|---|---|
| Warn (default) | `EXPECT` | `expect` | Written to the target |
| Drop | `EXPECT ... ON VIOLATION DROP ROW` | `expect_or_drop` | Removed. The count is logged as `dropped_records` |
| Fail | `EXPECT ... ON VIOLATION FAIL UPDATE` | `expect_or_fail` | The update fails and the table change is undone |

Both pipelines did exactly what they were told:

- **The drop pipeline** finished successfully every night. The 18% showed only in the event log's `flow_progress` data quality numbers, which nobody checked. The dropped orders were not stored anywhere.
- **The fail pipeline** treats one bad row like a broken feed. And a failing expectation records no numbers.

The design mistake: **a rule about one row had an effect on the whole batch.** "Drop" had no alarm, and "fail" allowed no bad rows at all.

**How to prove it:**

- From the published event log, draw `dropped_records` against output rows for each run. The sudden jump is on the release date.
- Group `failed_records` by expectation name to find the rule that broke, for example a new status value or a renamed currency field.
- Compare gold revenue with the daily total from the order service.

**2. Production architectural fix**

1. **Recover the week.** Bronze (raw data) still holds the raw orders.
   - Fix the rule or the field mapping.
   - Process the affected bronze period again with a one-time backfill that MERGEs into silver by order key.
   - Calculate that week's gold partitions again. Then check them with finance before you announce the corrected numbers.
2. **Sort every rule by what a broken rule means:**
   - **Critical row rules** (no order ID, an amount that cannot be read): **quarantine** (put aside), never drop.
   - **Known junk** (test orders): drop, with the reason written down and counted.
   - **Soft rules** (missing courier rating): warn.
3. **Quarantine with the Databricks pattern.** A private table marks each row with `is_quarantined`. A "valid" view and an "invalid" view split it. Save the invalid rows with the failed rule, contract version and source batch, so they can be fixed and processed again.
4. **Fail on problems in the whole batch, not on single rows.**
   - A separate check pipeline tests facts that must always be true: quarantine rate under a limit, primary keys unique, and silver row count matching bronze.
   - It uses `expect_or_fail`, and the job makes gold wait for it.
   - It must be a separate pipeline. Microsoft Learn warns that a check table in the same pipeline does not block later tables. This replaces the other pipeline's fail on single rows.
5. **Alert on rates and changes.** After every update, a job task queries the event log for each expectation:
   - Send a notice above 0.5% quarantined or dropped (illustrative).
   - Call the on-call person above 2%, or above three times the normal level of the last 28 days.
   - Call when quarantined rows are older than 24 hours.
   - Call when gold revenue is outside the expected range compared with the source total.
6. **Stop the next release from breaking it.** Agree a data contract (written rules for the data) with the app team, with contract tests in their build (CI). Then a field change fails their pull request, not your pipeline.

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

*Shape only: also save the invalid rows to a quarantine table with a reason column.*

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

- **Quarantine needs an owner.** A table that nobody reads is only a slower drop. Age limits and on-call alerts make it real.
- **Limits are a judgement.** Too low, and you are back to night calls every time. Set them for each feed from its normal levels.
- **The batch check** adds a pipeline and makes gold a little later.
- **Choose to fail on every bad row** only for feeds that move money or go to regulators. There, old but correct data is better than new but incomplete data.

#### Follow-up question and quick answer

> **Follow-up:** Why not just use warn everywhere and let gold filter?
>
> **Quick answer:** Warn writes the bad rows into silver. Then every user of silver must repeat the filter, and the first one who forgets reports wrong numbers. Quarantine keeps silver clean, keeps the proof, and still gives you the counts.

> 🔗 **Go deeper:** [Quarantine: let good data flow, hold bad data for a human](#de-quality-governance/h-quarantine-let-good-data-flow-hold-bad-data-for-a-human) · [Lakeflow pipeline: row rules, quarantine and a batch gate](#de-quality-governance/h-3-lakeflow-pipeline-row-rules-quarantine-and-a-batch-gate) · [Freshness and correctness SLIs](#de-quality-governance/h-7-freshness-and-correctness-slis)

### Q850. Greenfield lakehouse on Fabric or Databricks

> **Scenario.** A new education group with 12 data engineers must build a lakehouse for 40 sources and Power BI. Choose Fabric or Databricks, one lakehouse with schemas or a workspace per layer, and materialized lake views or notebooks for silver and gold. What do you advise, and where do quality checks and ownership sit?

> **The idea:** With a small team, fewer moving parts matter most. Choose by who will run it and make every table's owner clear.

#### Architectural answer

**1. Root cause / core challenge**

The real limit is people, not tools. Twelve engineers and 40 sources means about three or four sources each to build, run and be responsible for, plus on-call duty. The design must keep platform work small and make ownership clear.

Three facts affect the choice:

- **Power BI is the main user of the data.** Direct Lake reads Delta tables in OneLake straight into memory, with no import refresh. Direct Lake needs a Fabric capacity, whichever engine builds the data.
- **Materialized lake views (MLVs, saved query results that Fabric refreshes) are generally available** (March 2026). You write them as Spark SQL that describes the result, and they refresh in order of dependency. Refresh loads only changes when the sources have change data feed on. Rules are `CHECK ... ON MISMATCH DROP | FAIL`, and the default is **FAIL**. There is no warn mode, UDFs are not supported, and writing them in PySpark is still in preview, with full refresh only.
- **Layout.** MLVs need lakehouses with schemas turned on, which is the default in the portal. Microsoft's medallion (bronze, silver, gold) advice recommends each layer's lakehouse in its own workspace "for more control and better governance".

**2. Production architectural fix**

My advice: **Fabric**, because a team of 12 should run one platform that already holds the reporting (BI) layer.

1. **Separate workspaces where access is different. Separate schemas where it is the same.** Make one set for each environment (dev, test, prod), each on its own capacity, as Fabric's governance advice suggests:

   | Workspace | Holds | Who has access |
   |---|---|---|
   | Ingest | Bronze lakehouse, one schema per source system. Pipelines, Copy jobs and mirroring | Engineers only, because raw data holds students' personal data (PII) |
   | Curated | One lakehouse with `silver_*` and `gold_*` schemas for each subject area (admissions, attendance, finance) | Engineers |
   | BI | Semantic models and reports | Readers as Viewers, with OneLake security on gold |

   Silver and gold in one lakehouse keeps MLV lineage (data history) and refresh in one place. Bronze data comes in through **schema shortcuts** (links to a whole schema). Before you decide, check that MLVs support shortcut sources and CDF.
2. **Use MLVs by default, and notebooks as the exception.**
   - **MLVs** for work that fits SQL: cleaning, removing duplicates, joins and gold totals.
   - **Notebooks** for SCD Type 2 MERGEs (keeping history), Python parsing, API sources and anything that needs a UDF.
   - Expect most silver and gold tables to be MLVs (illustrative).
   - Schedule MLV refresh from the lakehouse lineage view, not from notebooks.
3. **Quality checks in three places:**
   - **Ingest:** a data contract (agreed structure) for each source (ODCS in Git). A change in structure fails the load for that source only.
   - **Silver:** MLV `DROP` only for known, documented junk. Important bad rows need a notebook step that puts them aside (quarantine), because MLVs cannot warn or quarantine.
   - **Gold publish:** matching checks (row counts and control totals against the source) run before reports see new data. Turn off Direct Lake automatic updates, and refresh (reframe) the model only after the checks pass.
4. **Ownership.**
   - Four small teams of three engineers. Each owns about ten sources from start to end: loading, silver, contract and on-call.
   - Each gold subject area has a named business owner who approves the semantic model (endorsement).
   - Link Fabric domains to these owners.
5. **Operations.** Use Git integration and deployment pipelines between environments. Watch the capacity metrics app for throttling (slowing down). Separate the BI and engineering capacity when they start to compete.

**When I would choose Databricks instead:**

- A lot of streaming or machine learning (ML).
- Engineers who already know Databricks well.
- Many users of the data that are not Power BI.
- A need for Lakeflow's warn, drop and fail expectations with quarantine, or Unity Catalog ABAC (tag-based access rules) across engines.

Power BI would then read gold through a mirrored Azure Databricks catalog or a SQL warehouse.

**3. Key trade-offs**

| Decision | Good side | Cost |
|---|---|---|
| Fabric | One platform. Direct Lake. Billing by capacity | Throttling on shared capacity. Engineering tools that are less mature |
| One workspace for each access boundary | Personal data clearly separated. Each layer deployed on its own | More items, shortcuts and roles |
| One curated lakehouse | MLV lineage in one place | Silver and gold share one item's permissions |
| MLVs | Less code. Order is worked out automatically | No warn mode or UDFs. Loading only changes needs CDF |

#### Follow-up question and quick answer

> **Follow-up:** In year two, data scientists want Databricks for ML on the same data. Was choosing Fabric wrong?
>
> **Quick answer:** No, if the data stays in open Delta tables. Add Databricks as a reader of gold through OneLake, check the supported access method and how it handles identity, and control the handover with the same contracts. Copy nothing, and do not move the BI systems.

> 🔗 **Go deeper:** [Q750. Choosing the 2027 warehouse for an airline](#sa-m15/h-q750-choosing-the-2027-warehouse-for-an-airline) · [Where to build the medallion](#de-elt-medallion/h-where-to-build-the-medallion) · [Data analytics: Fabric, Databricks or Data Factory?](#azs-chooser/h-data-analytics-fabric-databricks-or-data-factory)


> **Module 17 is complete.** The answers continue in [Module 18 answers · Identity Protocols](#sa-m18).

## Summary

- Find where the work actually waits or runs before adding compute.
- Shared capacity spreads and delays costs, so watch who uses it.
- Delta maintenance and table features affect every reader, writer and recovery plan.
- Streams and change feeds need saved positions, clear ordering and handling for late or new data.
- Check access and deletion on every path and every copy.

## Next steps

- [Module 18 answers](#sa-m18)
- [Module 16 answers](#sa-m16)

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
