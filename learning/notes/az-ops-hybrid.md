---
title: Chapter 9 · Operations baseline and hybrid with Azure Arc
track: Azure Infrastructure
date: 2026-12-02
summary: How AetherCorp turned patching chaos, ungoverned backups and an invisible Leeds datacentre into one operations baseline, with a central monitoring design, Azure Update Manager, policy-driven Azure Backup, Azure Arc, Defender for Cloud and a clear RACI between the platform and app teams.
---

In a lift, somebody types an honest answer to a simple question, reads it again, and doesn't send it. The question was how many servers are exposed. After this chapter you can answer it in minutes, for Azure and for your own datacentre. And you can make sure that every server is watched, patched and backed up from its first day.

## Learning objectives

After reading this page, you'll be able to:

- Design a monitoring setup with agents, rules and a few workspaces
- Patch machines in safe waves with Azure Update Manager
- Protect backups from deletion
- Explain what Azure Arc does and doesn't do

## In short

By month 8, AetherCorp's landing zone is real. It has management groups, policy as code, a hub with a firewall, private DNS that works, Bicep and Terraform pipelines, tested DR and a regular FinOps routine. Still, in one week, three things go wrong that none of these fixed:

- Nobody can say **how many servers are missing a critical patch** (security update), in Azure or in the Leeds datacentre.
- A restore test for the auditors finds **23 production VMs with no backup at all**, and one vault with soft delete turned off.
- The auditor asks for proof that the **Leeds servers meet the same baseline as Azure**. The honest answer is: Azure Policy cannot see Leeds.

This chapter builds the **operations baseline**: what every workload gets from the platform on day one, without asking. Think of the landing zone as a new town. Chapters 1 to 8 built the roads, wrote the building rules and set the budget. Chapter 9 hires the **service and repair crew**:

- street lights that show what is happening (monitoring);
- a road team that repairs holes on a schedule (patching);
- fire insurance that pays when a building burns (backup);
- an agreement that lets the old town across the river, Leeds, follow the same rules (Azure Arc).

> 🔗 **Workload deep dive:** application telemetry (OpenTelemetry, correlation IDs, KQL queries for incident teams) is in [Services Ch 4 · Observability and correlation IDs](#services-observability/h-the-azure-solution). This chapter is the platform layer under it.

The *why* (who decides the baseline and how it is paid for) is in the Enterprise Architecture track's [governance chapter](#ea-governance) and [FinOps chapter](#ea-finops). This chapter is the *how*.

## Words you need

| Word | Simple meaning |
|---|---|
| Baseline | The minimum that every server gets from the platform |
| Patch | A software update that fixes a flaw |
| Log Analytics workspace | The place where logs are stored and searched |
| Agent | A small program on a machine that does a job for Azure |
| DCR | Data collection rule: what to collect and where to send it |
| Control plane / data plane | The settings that say what to do / the parts that do it |
| DINE | DeployIfNotExists: a policy that adds what is missing |
| Remediation task | A job that applies a policy to existing resources |
| Vault | The store that keeps backups |
| Immutable / soft delete | Cannot be changed / deleted items are kept for a while |
| Azure Arc | Registers servers outside Azure so Azure can manage them |
| Maintenance window | The time when updates may be installed |
| On-premises | Run in your own building, not in the cloud |
| RACI | Who does, who answers for, who is asked and who is told |

## The outage or audit blocker

The new town is built. Now somebody asks who repairs the street lights.

### Month 8, Tuesday 08:40: "How many are unpatched?"

During the night, news comes out of a critical flaw in a widely used operating system part. It lets attackers run code from far away. At 08:40 Sanjay, the security architect, writes in the platform channel: *"How many of our servers are exposed, and when will they be patched?"*

Kiran, the operations and SRE lead, reads it on her phone in the lift. Her honest first answer, which she does not send, is "somewhere between forty and four hundred". By 09:15 the CIO has replied with one word: "Today?"

Kiran starts counting. It takes **nine days** to get a number that she trusts, because AetherCorp patches in four different ways:

| Estate | How it was patched | What Kiran found |
|---|---|---|
| Azure VMs, early teams | Azure Automation Update Management runbooks (scripts) | The feature was retired in 2024 (check the current docs for the exact date). The schedules had stopped without any message. Nobody had noticed. |
| Azure VMs, newer teams | "Automatic VM guest patching" on some, nothing on others | Each team chose for itself. Some VMs restarted at 14:00 on a weekday. |
| Leeds Windows servers | WSUS (a Windows update server) plus a spreadsheet | The spreadsheet was last updated by someone who left in spring. |
| Leeds Linux servers | A cron job (scheduled task) on each server | Different on every machine. Two had been failing for a year. |

Nobody did anything wrong on purpose. **The platform gave no rule about patching**, so every team made up its own.

### Month 8, Wednesday 15:10: the restore test

Every three months, AetherCorp proves to its largest customer that it can restore a production system. This time, Kiran picks a SQL Server VM of the warehouse management system at random. This is what she finds:

- The VM *is* backed up, but into a Recovery Services vault in a **dev subscription**, with a **7-day** keeping period. The contract says 35 days.
- A second vault, owned by another team, has **soft delete turned off** "because it made cleaning up test data slow".
- A Resource Graph query shows **23 production VMs with no backup at all**. Terraform built all of them after month 5. Before that, people clicked "Enable backup" in the portal when they created a VM. The pipelines never learned that habit.

> **Aha!** Manual work in the portal had been protecting the company by accident. Chapter 6 replaced the portal with pipelines, which removed the click, and the backup went with it. **Replace every manual habit that you automate away with a rule.** If not, automation removes your protections without telling you.

> **Mini-challenge:** The portal's "create VM" steps did more than offer backup. Name two other protections that clicking through it may have added by accident, which AetherCorp's pipelines may also have dropped.

<details><summary>Answer</summary>

Good answers:

- **monitoring** (the "enable insights" or diagnostics tick-box that installed an agent);
- **boot diagnostics**;
- **auto-shutdown** on dev VMs;
- **guest patching settings**;
- **tags** that the portal form asked for.

Each one now needs a rule: a DINE (deploy if not exists) or Modify policy, or a required parameter in the IaC module. The point of the exercise is this: list what the old clicks did. Then make each item a rule, or decide clearly "no".

</details>

### Month 8, Thursday 11:00: the auditor's question

AetherCorp is having an ISO 27001 surveillance audit (a yearly security-standard check). A large manufacturing customer has also sent a list of security questions for suppliers. The external auditor asks a simple question: *"Show me that your on-premises servers meet the same configuration baseline as your cloud servers."*

Sanjay opens the Azure Policy compliance dashboard. It looks great. It shows every subscription, every policy and every resource that breaks a rule. And it covers **none** of the about 180 servers and 2 Kubernetes clusters in Leeds. Azure Policy can only check resources that exist in Azure Resource Manager. Leeds is invisible.

Sandeep, the CIO, promised the board an **audit-ready platform**. At 11:45 he asks you for a plan by Monday.

### The real problem: nobody owns "operations" as a product

You spend Friday with Kiran, Manoj (the cloud platform lead) and Ritu (the network engineer). You draw what you found:

```mermaid
flowchart TB
  subgraph az["Azure, 9 subscriptions"]
    LA1["Log Analytics<br/>14 workspaces"]
    UM["Update Automation<br/>retired, silently off"]
    RSV["Recovery Services vault<br/>6 vaults, 4 policies"]
    VM["Virtual Machines<br/>about 240"]
  end
  subgraph leeds["Leeds datacentre"]
    WSUS["WSUS and spreadsheet"]
    CRON["cron per Linux box"]
    SRV["About 180 servers"]
    K8S["2 Kubernetes clusters"]
  end
  VM --> LA1
  VM --> UM
  VM --> RSV
  SRV --> WSUS
  SRV --> CRON
  POL["Azure Policy<br/>compliance dashboard"] --> VM
  AUD["Auditor"] --> POL
```

Three patterns stand out:

1. **Fourteen workspaces.** Every team that turned on "Insights" in the portal got a new default workspace. Three of them receive the same security events twice. That is part of the log bill that Seema raised in [chapter 8](#az-cost).
2. **Each team does operations its own way.** Patching, backup and monitoring depend on which team built the VM and what they remembered.
3. **Governance stops at the Azure border.** Everything from chapters 1 and 2 (policy, RBAC, tags, Defender) reaches only resources that ARM knows about.

You write the goal on the whiteboard in one sentence: **"Every server and cluster that AetherCorp runs, in Azure or in Leeds, gets monitoring, patching, backup and security posture from the platform by default. And we can prove it with one query."**

## How Azure does it under the hood

Monitoring, patching, backup and security checks are four jobs with one place to control them. **Azure Arc** brings them to servers outside Azure.

> [!NOTE]
> Azure Arc doesn't move or run your servers. It only lets Azure manage them.

### The operations baseline in one picture

**In plain English:** the operations baseline is the list of things every server gets without anyone asking: monitoring, patching, backup and security checks. The platform turns them on automatically, everywhere, and can prove it.

"So what must my team do to get all this?" asks Amit.

"Nothing," says Manoj. "Your server joins on the day it's created."

Three things make that work:

- The **Management subscription** (under the Platform management group from [chapter 1](#az-hierarchy-alz)) holds the shared operations resources.
- The **Security subscription** (under the Security management group that Azure Landing Zones added in 2025) holds Microsoft Sentinel (security monitoring) and security tools.
- Azure Policy, assigned at management-group scope, makes every subscription and every Arc-connected machine join the baseline automatically.

```mermaid
flowchart LR
  subgraph mgmt["Management subscription"]
    LAW["Log Analytics<br/>central workspace"]
    DCR["Data collection rules"]
    MC["Maintenance configurations<br/>Update Manager"]
  end
  subgraph sec["Security subscription"]
    SEN["Microsoft Sentinel<br/>security workspace"]
  end
  POL["Azure Policy<br/>assigned at Management Group"] --> LZ
  POL --> ARC
  subgraph LZ["Landing zone subscriptions"]
    VM["Virtual Machines"]
    RSV["Recovery Services vault<br/>per region per tier"]
  end
  subgraph ARC["Leeds via Azure Arc"]
    AS["Arc-enabled servers"]
    AK["Arc-enabled Kubernetes"]
  end
  VM --> LAW
  AS --> LAW
  AK --> LAW
  DCR --> VM
  DCR --> AS
  MC --> VM
  MC --> AS
  VM --> RSV
  LAW --> SEN
```

The key idea: **almost everything in that picture is a control-plane object** (a description). A DCR, a maintenance configuration, a backup policy and a policy assignment are small JSON documents in ARM. The real work (collecting logs, installing patches, taking snapshots) happens in the **data plane**, on the machine. For example, a backup policy is only a page of text. It has never copied a single file.

Agents and extensions (small add-on programs) do it, reading their instructions from those documents.

> **Boundary check:** the baseline is a **minimum**, not a limit. It guarantees that every machine is watched, patched and backed up to a basic standard. It does not decide an app's alerts, its restore order or its error budget (allowed failures). Those stay with the team that owns the app.

### Control plane vs data plane for operations

You already saw this split for networking and storage. It matters even more for operations, because the two planes fail in different ways.

| | Control plane | Data plane |
|---|---|---|
| **What it is** | ARM resources that *describe* what should happen | Agents, extensions and services that *do* it |
| **Examples** | DCR, DCR association, maintenance configuration, backup policy, Defender pricing setting, policy assignment | Azure Monitor Agent sending logs, the backup extension taking a snapshot, the patch installer, the Defender sensor |
| **Governed by** | Azure RBAC, Azure Policy, deployment stacks | The agent's own identity (usually a managed identity), network reachability, the guest OS |
| **Typical failure** | Wrong scope, missing role on a remediation identity, a DINE policy that never fixed existing resources | Agent cannot reach its endpoint through the firewall, the extension failed to install, the guest has no disk space, a proxy removes headers |
| **How you see it** | Policy compliance, Resource Graph | Agent heartbeat, extension status, job history |

> **Analogy:** the control plane is the **cleaning schedule on the staff-room wall**. The data plane is **the cleaner really arriving**. A perfect schedule cleans nothing. When a room is dirty, first check the schedule (is the room even on it?). Then check the cleaner (did they get in, did they have a key?).

Most operations incidents are "schedule correct, cleaner locked out". The DCR is linked, but the agent cannot reach the ingestion endpoint (where logs are received). The firewall from [chapter 3](#az-hub-spoke) does not allow it, or the private endpoint DNS from [chapter 4](#az-private-endpoints-dns) points to the wrong place.

#### Worked example: the Leeds server that was "compliant" and silent

A week after it joins Arc, `LDS-APP-14` shows as compliant for "AMA installed and DCR associated". The control plane is green. But the workspace receives no heartbeat (regular "I am alive" signal) from it. Kiran works from schedule to cleaner:

1. **Schedule:** Resource Graph confirms that the DCR association (link) exists. Fine.
2. **Cleaner's key:** the extension status says AMA is installed. Fine.
3. **Cleaner's route:** on the server, the agent's log shows TLS failures to the ingestion endpoint. The Leeds proxy opens and checks TLS traffic and shows its own certificate, which the agent does not trust.

Ritu adds the Azure Monitor endpoints to the proxy's bypass list (addresses it does not inspect). Heartbeats appear within minutes. Nothing in the policy dashboard could have shown this.

> **Boundary check:** policy compliance proves that the **instructions** exist, never that the work happened. Every baseline item also needs a signal from the data plane: a heartbeat for monitoring, a last assessment time for patching, a last successful job for backup.

**Edge cases and exceptions:**

- **Old but still "there".** A machine that stopped sending heartbeats last month still has its DCR association and stays "compliant". Alert on missing heartbeats, not only on non-compliance.
- **Half-installed extensions.** An extension can report "provisioning succeeded" and still fail while running (disk full, a blocked endpoint). Check the agent's own health signals, not only the extension's install state.

### Azure Monitor: one agent, one rule, one destination

**In plain English:** an agent on each machine reads a rule that says what to collect and where to send it. The rule is stored in Azure. So you change what a thousand machines collect by editing one rule.

**The everyday analogy:** a meter reader with a job sheet. The reader (the agent) visits every house. The job sheet (the DCR) says which meters to read, which numbers to skip and which office gets the readings. Change the sheet, and every reader does something different tomorrow. One house can also have several job sheets at once, and the reader follows all of them. This is how teams add their own collection without touching the platform's.

Azure Monitor's modern pipeline has three parts:

1. **Azure Monitor Agent (AMA)**, a VM extension on Azure VMs and Arc-enabled servers. It replaced the older Log Analytics agent (often called MMA or OMS), which was retired in 2024. Check the current docs for the exact date and for any migration tools that remain.
2. **Data collection rules (DCRs)** are ARM resources. They say *what* to collect (which Windows event logs, syslog facilities, performance counters and text files). They say *how* to change it, and *where* to send it.
3. **DCR associations**, which link a DCR to a machine (or to many machines, through policy). One machine can have several DCRs, and one DCR can serve thousands of machines.

Some cases also need a **data collection endpoint (DCE)**, for example custom text logs or private-link ingestion. Check the current docs, because Microsoft has been changing more cases to work without a separate DCE.

This is what happens when a new VM starts in a landing zone:

```mermaid
sequenceDiagram
  participant P as Azure Policy
  participant VM as Virtual Machine
  participant AMA as Azure Monitor Agent
  participant ARM as Azure Resource Manager
  participant LAW as Log Analytics workspace
  P->>VM: DINE installs AMA extension and managed identity
  P->>ARM: DINE creates DCR association for this VM
  AMA->>AMA: Get token from IMDS using managed identity
  AMA->>ARM: Which DCRs are associated with me?
  ARM-->>AMA: DCR platform-baseline and DCR security-events
  AMA->>AMA: Collect events, syslog and counters
  AMA->>AMA: Apply ingestion transform from the DCR
  AMA->>LAW: Send to ingestion endpoint over 443
  LAW-->>AMA: Accepted
```

Two details in those steps matter to an architect:

- **The agent signs in with the machine's managed identity.** There are no workspace keys that can leak. On Arc-enabled servers, the Connected Machine agent gives a similar identity, so the same model works in Leeds.
- **Transformations run as data arrives.** A DCR can include a KQL (query language) transform that removes columns or rows *before* they are stored. This is your strongest cost control: you pay for ingestion (data received), so filtering early is better than deleting later. Sanjay's team uses it to drop noisy information-level Windows events that no detection rule reads.

**Worked example:** event ID 7036 ("a service entered the running state") appears all the time on busy Windows servers. With illustrative numbers:

- 300 Windows machines each send 5,000 of these events a day;
- each event is about 500 bytes;
- together that is about 0.75 GB a day, every day, read by no detection rule and no dashboard.

The one-line transform in this chapter's DCR (`source | where EventID != 7036`) stops it at the entrance. Deleting it after ingestion would save nothing, because you pay for ingestion.

> **Aha!** With the old agent, "what a machine collects" was a setting of the **workspace**: every agent connected to it got the same configuration. With AMA, it is a setting of the **DCR**, and you attach DCRs to machines. This is what makes one central workspace practical. The platform DCR collects the baseline for everyone. A team can add its own DCR for its own app logs without affecting anyone else.

> **Boundary check:** a transform removes data **for ever**. If a later investigation needs an event that you filtered out, it does not exist anywhere. Drop only what you can give a reason for, and review the list with the security team. For data that is rarely but really useful, use a cheaper table plan instead of removing it.

**Edge cases and exceptions:**

- **Two DCRs, one stream, double bill.** If the platform DCR and a team DCR both collect `System` errors into the same workspace, every event is stored twice. Make the platform DCR the clear owner of the baseline data, and check team DCRs for overlap.
- **The old agent still running.** A machine with both the old agent and AMA reporting to the same workspace sends everything twice. Remove the old agent during the move, and check for it with a Resource Graph query.
- **Custom text logs.** These need the file path, a table and often a DCE. A wrong path collects nothing and shows no error, so test with a known line.

### Log Analytics workspace design: central vs per team

**In plain English:** a Log Analytics workspace is where logs are stored and searched. You can have one or many. Fewer is simpler and cheaper. Split them only when a law or a security rule forces you to.

**The everyday analogy:** one city library with access cards, or every department with its own library. With one library, a researcher can follow a story across every shelf in one afternoon. With fourteen, they spend the afternoon applying for fourteen cards. In Log Analytics, the access card can be very precise (per resource, per table). So one building really can keep departments away from each other's shelves.

Kiran and Manoj argue about this decision for a week. Fourteen workspaces happened by accident. What is the right number *on purpose*?

The Cloud Adoption Framework advises **as few workspaces as you can**. Add one only when there is a real reason. These are the reasons that count and the ones that do not:

| Reason to split | Counts? | Why |
|---|---|---|
| **Data residency** (EU data must stay in the EU) | Yes | A workspace is in one region. EU workloads whose logs contain personal data may need an EU workspace. |
| **Separate security operations** (Sentinel, different keeping time, different access) | Usually yes | ALZ now has a Security management group and subscription for this. Some companies run Sentinel on the shared workspace. A separate one is cleaner when SOC (security team) access and keeping time differ. |
| **Different billing owner** | Rarely | You can split costs with resource-context queries and tags (the tagging standard is in [EA · Tagging and cost allocation](#ea-finops/h-tagging-and-cost-allocation-walls-first-sticky-notes-second)). A separate workspace only for chargeback makes queries harder. |
| **"Team A must not see Team B's logs"** | No, not by itself | **Resource-context access** lets people query only the logs of resources they can read. **Table-level RBAC** limits access to certain tables. |
| **Dev vs prod** | Sometimes | Useful if dev logs are huge and of little value, so you can set a cheaper table plan or a shorter keeping time. Not needed for access control. |
| **Scale limits** | Rarely | Workspaces have limits on ingestion rate and queries, but they are high. Check current limits if you ingest many terabytes a day. |

```mermaid
flowchart TB
  Q1{"Do logs contain data<br/>that must stay in one region?"}
  Q1 -->|"yes"| R1["One workspace per<br/>residency region"]
  Q1 -->|"no"| Q2{"Does the SOC need<br/>different access and retention?"}
  R1 --> Q2
  Q2 -->|"yes"| R2["Add a security workspace<br/>in the Security subscription"]
  Q2 -->|"no"| R3["Keep security data<br/>in the central workspace"]
  R2 --> R4["Teams use resource-context<br/>access, not their own workspace"]
  R3 --> R4
```

**AetherCorp's decision**, written down as an ADR (decision record):

- **`law-ops-uks`** in UK South, in the Management subscription: operational logs of the platform and workloads for everything outside the EU.
- **`law-ops-weu`** in West Europe: operational logs of workloads hosted in the EU, because some application logs contain EU customer IDs.
- **`law-sec-uks`** in the Security subscription: Microsoft Sentinel, Defender for Cloud continuous export and security event tables. Only the SOC can access it, and data is kept longer.
- **No workspaces per team.** Teams get **resource-context access**: an engineer with Reader on the `rg-wms-prod` resource group can query that group's logs, and nothing else. Workspace-based Application Insights resources point to the regional ops workspace.

The fourteen old workspaces become three. Within two months, after DCR transforms remove the security events that arrived twice, ingestion falls by about **a third** (illustrative). Seema notices before anyone tells her.

This is what the merge gave during an incident.

- **Before:** to trace a failed warehouse order, you queried three places. These were the app team's workspace for the API error, the platform's workspace for the firewall block, and a third one for the VM's event log. Then you matched the times by hand.
- **After:** it is one KQL query over one workspace, with a `join` on time and host. An on-call engineer can run it at 03:00.

> **Boundary check:** resource-context access works only for rows that carry the resource ID of the Azure or Arc resource that sent them. It does not cover logs that an app sends directly, or custom tables without that ID. For those you need table-level RBAC or a different design. Also, you cannot change a workspace's region later. You decide residency only once. For example, somebody creates it in UK South and the logs belong in the EU. Then you need a new workspace.

**Edge cases and exceptions:**

- **Sentinel on a shared workspace.** This is possible. But then every table in that workspace is charged at Sentinel's prices and follows the SOC's access rules. This is one reason AetherCorp keeps security data in `law-sec-uks`.
- **A team that wants "their own" for privacy.** Ask which data they protect, and from whom. From another team: resource-context access does it. From the platform admins: a separate workspace does not help either, because platform admins can usually give themselves access.

> **Mini-challenge:** The West Europe app team says, "Our logs contain EU customer IDs, so we need our own workspace." Manoj says, "Use `law-ops-weu`." Who is right?

<details><summary>Answer</summary>

Manoj. The need is **residency** (EU data stays in the EU), not **separation** from other teams. `law-ops-weu` is already in West Europe and exists for exactly this.

The team gets resource-context access to their own logs. They do not get an extra workspace to run, pay for or join during incidents. A separate workspace would be right only if a different, stricter access or keeping rule applied to that data alone.

</details>

> **Watch out!** Log Analytics has several **table plans**:
>
> - Analytics (full query and alerting);
> - Basic (cheaper ingestion, limited query);
> - Auxiliary (cheapest, for data you rarely query).
>
> Their exact features, query charges and keeping rules have changed more than once. Check the current docs before you tell a team "put it in Basic, it is free to query". It is not.

### Azure Policy: the delivery truck for the baseline

**In plain English:** a DeployIfNotExists policy says "every VM must have X; if it does not, deploy X". It turns a checklist into something that happens by itself.

**The everyday analogy:** a town building inspector finds a new house with no smoke alarm. She does not only write a report; she sends an electrician to fit one. She visits new and changed houses automatically. But houses built before the rule get a visit only when you ask for a check of all of them, which is the remediation task.

How does every VM get AMA, a DCR association, backup and Defender without anyone remembering? With **DeployIfNotExists (DINE)** and **Modify** policies, assigned at management-group scope, from [chapter 2](#az-governance-policy).

Remember three facts about how policy works:

1. **DINE and AuditIfNotExists run after the resource provider succeeds.** First the VM is created. Then policy checks if the related resource (the extension, the DCR association, the backup item) exists. If not, DINE starts a deployment using the assignment's **managed identity**.
2. **DINE acts automatically only on new or changed resources.** For the 240 VMs that already exist, you must run a **remediation task**. Forgetting this is the most common reason a "deployed" baseline covers only half of the machines.
3. **The assignment's identity needs the right roles at the right scope.** Say the backup DINE identity can read the VM but has no role on the vault's resource group. Then the deployment fails and the VM stays non-compliant. The dashboard says "non-compliant". It does not say "your identity is missing a role", unless you read the remediation task's deployment errors.

This is the life of one VM under the policy "configure backup on VMs tagged `backup: tier1`":

```mermaid
stateDiagram-v2
  [*] --> Created: VM deployed by pipeline
  Created --> Evaluating: RP succeeds, policy evaluation starts
  Evaluating --> Compliant: backup item already exists
  Evaluating --> NonCompliant: no backup item
  NonCompliant --> Remediating: DINE deployment or remediation task
  Remediating --> Compliant: protection enabled in vault
  Remediating --> Failed: identity lacks role or vault missing
  Failed --> NonCompliant: alert fires, platform fixes cause
  Compliant --> Drifted: someone stops protection
  Drifted --> NonCompliant: next evaluation cycle
  Compliant --> [*]: VM decommissioned
```

> **AZ-305 exam tip:** a question asks how to *make sure* every new VM gets monitoring, backup or an extension "with minimal administrative effort". The answer is almost always **Azure Policy with DeployIfNotExists**, assigned at management-group scope, with a **remediation task** for existing resources. "Ask teams to add it to their templates" is the wrong answer put there to trick you.

**Worked example:**

- Manoj assigns the backup policy on a Monday. By Tuesday, the 6 VMs created since then are protected.
- The 23 forgotten VMs are still unprotected, because nothing about them changed.
- He runs a remediation task: 21 succeed, and 2 fail with "vault not found". They are in Sweden Central, where AetherCorp has no vault.

A small policy change does not fix this. AetherCorp must decide if Sweden Central is an approved region at all.

> **Boundary check:** DINE deploys **resources**; it cannot make them work.
>
> - It creates the backup item but cannot make the first job succeed.
> - It installs AMA but cannot open the firewall.
> - It cannot stop someone turning it off later, unless you add deny settings or locks.

**Edge cases and exceptions:**

- **Tags added later.** A VM tagged `backup: tier1` a week after creation counts as a change, so the policy checks it. But give the check time to run before you call it a failure.
- **Exemptions that never end.** An exemption (exception) without an end date becomes a permanent hole. For example, "two weeks, for a test" is still there two years later. Require an end date and an owner on every one.

The ALZ accelerators include many of these policies, ready to assign. One is the Azure Monitor Baseline Alerts (AMBA) initiative (a group of policies) for platform alerts, such as Service Health, Resource Health and important metric limits. Check the current ALZ policy library for exact names, because they change between releases.

### Azure Update Manager: assessment, schedules and scopes

**In plain English:** Update Manager checks every machine for missing updates and installs them on a schedule that you set. It works for Azure VMs and for Leeds servers.

**The everyday analogy:** a town's rubbish collection calendar, organised by street. You do not list every house. You say "Elm Street, second Tuesday". A house built on Elm Street next year is then collected automatically. A dynamic scope is the street; the tag is the address. A rubbish lorry never knocks down two houses at once. But a careless scope can restart both halves of a cluster together.

Azure Update Manager is the Azure service for patching Windows and Linux machines in Azure **and** on Arc-enabled servers. It replaced Azure Automation Update Management. It has a few control-plane parts:

- **Periodic assessment.** A setting on each machine (policy can force it) that checks for missing updates about every 24 hours and reports to Azure Resource Graph. This answers Sanjay's question: one Resource Graph query across Azure and Leeds.
- **Maintenance configurations.** ARM resources (`Microsoft.Maintenance/maintenanceConfigurations`) that set:
  - a **schedule** (start time, length, how often, time zone);
  - **what to install** (types such as Critical and Security, and lists of KB numbers or packages to include or leave out);
  - **restart behaviour**.
- **Dynamic scopes.** You do not list machines. A maintenance configuration can target "all machines in these subscriptions, resource groups and locations, with these tags". New VMs with the right tag join the schedule automatically.
- **Pre and post events.** Hooks (through Event Grid) that run a runbook or function before and after a window. For example, take a server out of a load balancer, then add it back.
- **Hotpatching.** On some Windows Server editions, some security updates install without a restart. Which editions and whether Arc-enabled servers can use it have both been changing. Check the current docs.

For Azure VMs, scheduled patching needs the VM's patch orchestration mode (who controls patching) set so that Update Manager is in charge (the **customer-managed schedules** mode). Check the current docs for the exact property names on Windows and Linux. If you get this wrong, the VM ignores your schedule and patches itself.

**Pricing:** Update Manager is included for Azure VMs. Arc-enabled servers cost extra per server, unless certain Defender for Servers plans or other benefits cover them. Check the current price page; do not put a number from memory in a business case.

AetherCorp builds **patch rings** with tags and dynamic scopes:

```mermaid
gantt
  title AetherCorp monthly patch rings, illustrative
  dateFormat YYYY-MM-DD
  axisFormat %d
  section Ring 0
  Dev and sandbox VMs            :r0, 2026-12-09, 1d
  section Ring 1
  Test and staging in Azure and Leeds :r1, 2026-12-11, 1d
  section Ring 2
  Prod wave A zone 1 nodes        :r2, 2026-12-15, 1d
  Prod wave B zone 2 and 3 nodes  :r3, 2026-12-16, 1d
  section Ring 3
  Leeds prod and SQL clusters     :r4, 2026-12-18, 1d
```

Each ring is a maintenance configuration with a dynamic scope on the tag `patch-ring`. Teams choose their ring by setting a tag in their IaC. The platform owns the schedules.

Urgent patches outside the schedule use a one-off **"patch now"** run on the same scopes. So "how fast can we patch everything?" is answered with a single command, not nine days.

> **Watch out!** Put **the two nodes of a cluster in different waves**. A dynamic scope that matches `app: wms, env: prod` will happily restart both SQL Server nodes in the same window. Use a second tag (`patch-wave: a` or `b`) or zone-based scopes, so that one copy keeps running during patching.

#### Worked example: Sanjay's question, asked again in month 10

Another critical flaw appears during the night.

- At 08:40 Sanjay asks the same question as in month 8.
- Kiran runs the Resource Graph query from this chapter's CLI section: 412 machines checked in the last 24 hours, 57 missing the critical update (illustrative figures).
- At 10:00 she starts a one-off "patch now" run on rings 0 and 1. Rings 2a and 2b follow that evening, and ring 3 the next night. The app teams are told through the usual ring channels.
- By Thursday morning the count is 2: two Leeds servers whose Arc agents had been offline.

The answer took nine minutes instead of nine days, and the two exceptions have names.

> **Boundary check:** Update Manager installs what the machine's update source offers. A Linux server pointed at an internal copy (mirror) that stopped syncing reports "nothing missing" with total confidence. Update Manager also cannot test your app. A patched machine with a broken service is for the app team to catch, as the RACI says.

**Edge cases and exceptions:**

- **Offline at window time.** An Arc server that is disconnected when its window opens is simply skipped. Alert on disconnected agents before patch week, not after.
- **The window runs out.** Updates that have not started when the window is almost over are not started. So a big cumulative update on a slow server can be delayed month after month. Watch for machines that miss the same update twice.
- **Waiting restarts.** With `IfRequired`, a restart that the operating system delays can leave a machine "installed but not active". Report waiting restarts as a separate state.

> **Mini-challenge:** A Leeds Linux server has shown "0 missing updates" for three months. But a scanner finds a package version with a known flaw on it. Give two likely causes.

<details><summary>Answer</summary>

First, its **update source is out of date**: the internal package mirror stopped syncing, so the system honestly sees nothing newer. Second, **periodic assessment is not running** on it (not enforced, or the agent is disconnected), so "0" is an old result.

A third possibility is a package installed outside the package manager, which no patch tool can see. Check the assessment time first, then the mirror's last sync.

</details>

### Azure Backup: vaults, policies and the four locks

**In plain English:** a backup vault stores copies of your data and the rules for keeping them. Taking backups is not the hard design problem. The hard part is making sure that nobody, even an attacker with admin rights, can quietly stop or delete them.

**The everyday analogy:** a bank's strong room for customers' boxes.

- Boxes sit behind a time lock (immutability).
- Deleted boxes wait two weeks in a holding room before they are destroyed (soft delete).
- Opening the holding room needs a second key held by another department (multi-user authorisation).

And one thing no real bank does: here, a copy of every box can wait in another city (cross-region restore).

Azure Backup has two vault types:

| Vault | Typical data sources |
|---|---|
| **Recovery Services vault** | Azure VMs, SQL Server and SAP HANA in Azure VMs, Azure Files, on-premises via the MARS agent or MABS |
| **Backup vault** | Azure Disks, Azure Blobs, Azure Database for PostgreSQL, AKS and newer workloads |

Check the current docs for the support list, because workloads move between vault types over time.

A **backup policy** is stored inside a vault. It sets how often to back up (daily, or hourly with the Enhanced policy for VMs). It sets how long to keep copies (daily, weekly, monthly, yearly). It also sets how long to keep snapshots for fast restore.

**Policies belong to vaults.** So central control means a few well-designed vaults with a few well-named policies, not one vault per team.

Then there are **four locks** that stop an attacker, or a tired person, from deleting a backup:

1. **Soft delete.** Deleted backup data is kept for a period (14 days by default; you can change it) before it is really gone. You can make it "always on", so nobody can turn it off.
2. **Immutable vault.** It blocks actions that would weaken protection, such as keeping data for a shorter time or deleting recovery points before they expire. Once **locked**, immutability cannot be turned off.
3. **Multi-user authorisation (MUA).** Some actions are dangerous: turning off soft delete, keeping data for less time, stopping protection. These need approval through a **Resource Guard** in another subscription, owned by another team. Even a vault Owner cannot do them alone.
4. **Cross-region restore.** On a GRS vault, you can restore in the paired region whenever you need to, not only when Microsoft declares a regional disaster. Use it together with the region ideas in [chapter 7](#az-bcdr).

> 🔗 **Workload deep dive:** [System Design Ch 11 · DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days) explains how to make restore tests and failovers a regular practice.

```mermaid
flowchart LR
  VM["Virtual Machine<br/>tag backup tier1"] --> RSV["Recovery Services vault<br/>rsv-prod-uks-tier1"]
  RSV --> POL1["Backup policy<br/>daily, 35 days, 12 monthly"]
  RSV --> SD["Soft delete<br/>always on"]
  RSV --> IMM["Immutable vault<br/>locked"]
  RG["Resource Guard<br/>Security subscription"] --> RSV
  RSV --> GRS["Paired region copy<br/>cross-region restore"]
  RSV --> LAW["Log Analytics<br/>backup reports"]
```

AetherCorp's vault design has a simple rule: **one vault per region, per environment, per protection tier**. They are all in a `rg-backup-<region>` resource group, owned by the platform, in each landing-zone subscription.

- Teams do not create vaults. They tag resources (`backup: tier1`, `tier2`, `none-approved`), and policy does the rest.
- The `none-approved` value needs an exception ID in another tag. So "no backup" is a decision that someone signs, not an accident.

> **Aha!** The Resource Guard makes backup control *central* without making it *slow*. Teams can still restore their own data whenever they like. What they cannot do, without approval from a second person in the security team, is weaken the protection. This is exactly what an auditor or a ransomware attacker cares about.

#### Worked example: an attacker with Owner on the subscription

In a tabletop exercise (a talk-through), imagine an attacker who stole the sign-in details of an Owner on the warehouse subscription. They try these, in order:

| Attempt | What stops it |
|---|---|
| Delete the backup items for the SQL Server VM | Soft delete always on: the data stays recoverable for the retention period |
| Turn soft delete off | It's set to always on, and the change needs MUA approval through the Resource Guard |
| Cut retention from 35 days to 1 | Locked immutability does not allow shorter keeping time; MUA also protects it |
| Approve their own MUA request | The Resource Guard lives in the Security subscription, where this account has no role |
| Delete the whole vault | A vault with protected or soft-deleted items cannot be deleted |

Each layer covers a gap in the one before. Sanjay's team practises this table as a game day once a year.

> **Boundary check:** backup protects against **loss**, not against **downtime**. Restoring 40 VMs one by one is slow and has no set order. For example, at 15 minutes each, the last one is back after 10 hours. That is why a 1-hour RTO needs Site Recovery, not backup. Also, a perfect backup of data that ransomware encrypted is useless. Restore tests must check that the restored data is good, not only that the job succeeded.

**Edge cases and exceptions:**

- **Choose redundancy early.** You usually cannot change a vault's storage redundancy after items are protected in it. Choose GRS for tier 1 before the first backup; check the current docs for exceptions.
- **Locking is permanent.** A locked immutable vault cannot be unlocked. Its keeping time cannot be shortened, even if the legal team later asks for that. Lock only after approval, as the chapter says.
- **Soft-deleted data is not free.** Data in soft delete may still be charged for part of its keeping time. Check the current price before you choose a long soft-delete period.

> **Mini-challenge:** A team tags a new VM `backup: none-approved` with no exception ID tag, to "sort out later". What should happen, and which part of the baseline makes it happen?

<details><summary>Answer</summary>

The VM should be **refused or flagged**, not left unprotected without anyone knowing. A deny policy (or audit first, then deny) requires an `exception-id` tag whenever `backup` is `none-approved`. So the deployment fails with a clear message.

If the team really needs no backup, they get an exception ID through the agreed process. It records who approved it and when it ends. "No backup" is still possible, but only as a decision with a name on it.

</details>

Microsoft's single view across vaults and regions has been renamed more than once (Backup center, then a wider business continuity centre). Check the current portal name. The ability is the same: one place to see what is protected, what is not and which jobs failed.

### Azure Arc: bringing Leeds into ARM

**In plain English:** Azure Arc gives a server or cluster outside Azure an identity in Azure. Then Azure's management tools can see and manage it where it is.

This is the key idea of the chapter. Azure Policy, RBAC, tags, Defender, Update Manager and Azure Monitor all work on **ARM resources**. So if a Leeds server has an ARM resource ID, all of these tools can reach it.

**Azure Arc** does this. It installs an agent on the machine (or in the cluster) that **registers** it in Azure as a resource:

- An Arc-enabled server becomes `Microsoft.HybridCompute/machines`.
- An Arc-enabled Kubernetes cluster becomes `Microsoft.Kubernetes/connectedClusters`.

> **Analogy:** Arc is an **embassy**. The building (the server) stays in its own country, Leeds, and AetherCorp's own staff still run it. But it is registered with Azure. It carries an Azure passport (a resource ID and a managed identity), and Azure's rules (policy, RBAC, Defender) apply to it. Azure does not run the building. It can only check it and send it instructions. But a local administrator on the server can stop or disconnect the agent, and Azure only notices that it went quiet.

**What is in the agent?** The **Azure Connected Machine agent** (`azcmagent`) runs a few services on the server:

- the **Hybrid Instance Metadata Service (HIMDS)**, which gives the machine a managed identity, like IMDS (the local identity service) on an Azure VM;
- the **guest configuration** service, which checks Azure Policy machine-configuration rules inside the operating system;
- the **extension manager**, which installs and updates VM extensions such as Azure Monitor Agent, the Defender for Endpoint link and custom scripts.

It talks to Azure **outbound only, over TCP 443**. Nothing in Azure connects *in* to the server. Traffic can go:

- over the internet or through a proxy;
- over ExpressRoute with **Azure Arc Private Link Scope** (private endpoints for the Arc services);
- through the newer **Arc gateway**, which means you must allow fewer addresses.

Check the current docs for which services support private link and the gateway. The lists have been growing.

```mermaid
sequenceDiagram
  participant OPS as Onboarding script
  participant SRV as Leeds server
  participant AG as azcmagent
  participant ENT as Microsoft Entra ID
  participant ARM as Azure Resource Manager
  OPS->>SRV: Install Connected Machine agent package
  OPS->>AG: azcmagent connect with service principal
  AG->>ENT: Authenticate onboarding service principal
  AG->>ARM: Create HybridCompute machine resource
  ARM-->>AG: Resource ID and system-assigned identity
  AG->>AG: HIMDS starts serving tokens locally
  ARM->>AG: Policy assigns AMA and Defender extensions
  AG->>ARM: Report extension status and heartbeat
```

The onboarding service principal (the app identity used to join servers) needs only the **Azure Connected Machine Onboarding** role on the target resource group. After a machine joins, it signs in with its own identity and the joining secret is not needed again.

Manoj stores it in Key Vault, replaces it after each wave, and limits it to one resource group for each Leeds site. Better still, use a joining method without long-lived secrets where your tools support it. Check the current options.

**What Arc gives AetherCorp for the Leeds servers:**

| Capability | How it reaches Leeds | Notes |
|---|---|---|
| **Azure Policy** | Machine configuration (guest configuration) checks operating system settings; ARM-level policy checks tags, location, extensions | The auditor's dashboard now includes Leeds |
| **Azure Monitor** | AMA extension plus the same DCRs as Azure VMs | One workspace, one query language |
| **Update Manager** | Same maintenance configurations and dynamic scopes | Arc has a charge per server; check current prices and what Defender plans include |
| **Defender for Servers** | Turned on per subscription; Arc machines in that subscription are covered | Same secure score (security rating) and recommendations as Azure VMs |
| **RBAC** | Azure roles on the Arc resource, for example who can run commands or install extensions | Separate from local admin rights inside the OS |
| **Inventory and tags** | Resource Graph queries across Azure and Arc | Finally one inventory |
| **Extended Security Updates** | Windows Server 2012 and 2012 R2 ESUs can be bought and delivered through Arc | Check the current ESU terms and dates |

**For the two Leeds Kubernetes clusters**, Arc-enabled Kubernetes installs agents in an `azure-arc` namespace. They connect outbound to Azure and allow **cluster extensions**:

- **Azure Policy for Kubernetes** (based on Gatekeeper, which checks each request before the cluster accepts it), so the same Kubernetes rules apply in Leeds and on AKS;
- **Flux GitOps** (`microsoft.flux`), GA for a long time, so cluster settings come from Git;
- **Container insights** for monitoring through AMA;
- **Defender for Containers** sensor for runtime threat detection (billed per worker-node vCore; check current pricing);
- **Azure Kubernetes Fleet Manager** membership: Arc-enabled member clusters went GA in June 2026. So the Leeds clusters can join the same fleet as AKS to run updates in order.

An Argo CD extension also exists for AKS and Arc-enabled Kubernetes. Its GA status was not clear at the time of writing, so check the current docs before you make it your standard. Deeper Kubernetes design is in the [Kubernetes and AKS track](#k8s-story).

#### Worked example: onboarding wave 1 in Leeds

Manoj's first wave is 30 test and staging servers. The existing configuration tool runs `azcmagent check`, then `azcmagent connect`. Within an hour, 27 appear in `rg-arc-leeds-servers`, tagged `patch-ring: ring1`.

In the next policy cycle, DINE:

- installs AMA;
- links the platform DCR;
- turns on periodic assessment;
- turns on Defender for Servers coverage.

Three servers fail the endpoint check: they are in a part of the network that the proxy rule does not cover. Ritu fixes the rule, and they join the next afternoon. The auditor's dashboard now shows 27, then 30, Leeds machines next to the Azure VMs.

> **Boundary check:** Arc is a way to manage, not a security wall. It cannot stop a local administrator from changing the operating system. Machine configuration mostly **reports** drift and does not prevent it. For example, someone changes a setting on Monday. The dashboard turns red, and the setting stays until a person changes it back. Arc lets the auditor see Leeds. It does not make Leeds as controlled as a locked-down Azure subscription.

**Edge cases and exceptions:**

- **Extensions you did not plan.** Anyone with the right Azure role can push an extension, such as a custom script, to every Arc server. That is in effect running any code on them from far away. Limit those roles. On sensitive servers, use the agent's local list of allowed extensions (check the current `azcmagent config` options).
- **Long disconnections.** A machine that stays disconnected longer than the documented period becomes "Expired" and must be connected again. Alert on disconnected status after hours, not weeks.

> **Mini-challenge:** Sanjay asks, "If a Leeds administrator stops the Arc agent, can they hide a non-compliant server from the auditor?" What is the honest answer? What do you put in place?

<details><summary>Answer</summary>

Partly yes. A stopped agent cannot report new compliance results or receive new settings, so the last known state gets old. But the resource does not disappear. Its status changes to **Disconnected**, and that is itself proof.

- Alert on disconnected Arc machines.
- Treat "disconnected for more than a few hours" as a security event in the RACI.
- Limit who has local admin on the servers in scope.

The auditor's question becomes "show me every disconnected period and what you did about it", and you can answer that.

</details>

> **Watch out!** Arc does not **move** anything and does not **run** anything. The servers still run on Leeds hardware, with Leeds power, Leeds backups and Leeds people. Arc gives you **one control plane** over them. If someone in a design review says "we will move Leeds to Azure with Arc", they have mixed it up with Azure Catalyst (before, Azure Migrate).

### Defender for Cloud at the platform level

**In plain English:** Defender for Cloud does two jobs. It scores how safely things are set up (posture). And it watches running resources for attacks (protection plans, paid per resource).

**The everyday analogy:** an inspector's report card for every floor of a building, plus security guards that you hire for each floor. The report card is cheap and tells you which doors are unlocked. The guards cost money and catch someone who really breaks in. But guards do not lock the doors for you, and Defender does not either. Someone still has to fix the findings.

Defender for Cloud has two layers:

1. **Cloud security posture management (CSPM).**
   - The free **foundational CSPM** gives every subscription a secure score and advice based on the Microsoft cloud security benchmark.
   - The paid **Defender CSPM** plan adds attack-path analysis (how an attacker could move), scanning without agents, data-aware posture and governance features.
   - The CIEM (managing who has which cloud rights) feature from the retired Entra Permissions Management is now in Defender for Cloud too.
2. **Workload protection plans.** One per resource type: Defender for Servers (Plan 1 or 2), Containers, Storage, SQL, Key Vault, App Service, Resource Manager, APIs and more. Each is turned on **per subscription** and charged per protected resource. Check the current price page for every plan.

"Our score is green," says Sandeep. "So nobody can break in?"

"It means that most doors are locked," says Sanjay. "It doesn't tell you who is trying the handles. For that, we pay for guards."

The platform must decide **which plans are required everywhere** and which each team chooses. AetherCorp's ADR:

| Plan | Decision | Why |
|---|---|---|
| Foundational CSPM | Everywhere, free | Secure score is the common language between Sanjay and every team |
| Defender CSPM | Everywhere | Attack paths across subscriptions help only if every subscription is included |
| Defender for Servers Plan 2 | All prod and Leeds via Arc | Endpoint detection, vulnerability assessment and file integrity monitoring. Check which Update Manager and other benefits it includes |
| Defender for Containers | Every AKS cluster and both Leeds clusters | Runtime threats and image scanning |
| Defender for Storage, SQL, Key Vault, Resource Manager | Prod subscriptions | Cheap compared with the risk they cover |
| Defender for App Service, APIs | Team choice, platform-recommended | Depends on the workload |

**Policy** turns all of this on at the Landing Zones and Platform management groups (the ALZ library includes initiatives for this). **Continuous export** sends alerts and recommendations to `law-sec-uks`, where Sentinel picks them up. Sanjay's team owns the security workspace. Deeper detection and response design is in the [Security and Identity track](#sec-story).

**Worked example:** the build team runs a pool of short-lived build agent VMs. About 400 are created and deleted each day. Defender for Servers Plan 2 is charged per protected server per hour, so the cost follows how often VMs come and go.

Sanjay and Seema compare it with the risk. The agents hold no customer data, but they do hold signing keys.

The decision: Plan 1 for the build pool and Plan 2 everywhere else. It is written down as an exclusion for those resources, with an owner and a review date.

> **Boundary check:** a high secure score is not compliance, and an alert is not a response. Defender tells you what is wrong and what is happening. The RACI decides who acts. The protections in the rest of this chapter decide how much harm an attacker can do before someone acts.

**Edge cases and exceptions:**

- **New subscriptions start with nothing.** If plans were set by hand, a subscription created later has none. So the platform sets them by policy at management-group scope.
- **Leeds machines need the agent connected.** Arc servers are covered only while connected. A disconnected server quietly loses both detection and patching.

> 🔗 **Workload deep dive:** for the service half of the same story (managed identities, Key Vault and taking data stores off the internet), see one page. It is [Services Ch 10 · Step 9: guardrails at scale with governance](#services-security/h-step-9-guardrails-at-scale-with-governance).

### Service Health and Resource Health: is it Azure or is it us?

At 3 a.m. the first question is who broke it. Your own alerts show that something is wrong. They don't say whether Azure has a problem. Two free parts of **Azure Service Health** answer that.

**An everyday example:** when the lights go out, you check whether the whole street is dark. If only your house is dark, you look at your own fuse box.

The table shows how the three views differ.

| View | What it covers | Alert? |
|---|---|---|
| Azure status page | Wide outages, for everyone in the world | No |
| Service Health | Incidents, planned maintenance, health and security advisories for your subscriptions | Yes, as activity log alerts |
| Resource Health | The state of one resource of yours, such as one VM or one database | Yes, as a separate kind of alert |

To set it up:

1. Create an **action group** (the list of who to tell) that pages the platform team.
2. Create a Service Health alert for each subscription, ideally by policy at the management group.
3. Select all services and all regions. You only hear about places where you run something.
4. Add Resource Health alerts for the few resources whose failure hurts most.
5. Send planned maintenance and advisories to a ticket queue, not to the pager.

This Bicep shape shows one alert for every Service Health event in a subscription. Shape only: check the current docs.

```bicep
param actionGroupId string

resource serviceHealth 'Microsoft.Insights/activityLogAlerts@2020-10-01' = {
  name: 'ala-servicehealth-platform'
  location: 'global'
  properties: {
    scopes: [ subscription().id ]
    condition: {
      allOf: [ { field: 'category', equals: 'ServiceHealth' } ]
    }
    actions: {
      actionGroups: [ { actionGroupId: actionGroupId } ]
    }
  }
}
```

**When to use it, and when not.** Every production subscription should have it. It doesn't replace monitoring of your own app: a bad release will never show up in Service Health. A quiet Service Health page also doesn't prove that Azure is fine for your one resource.

**The mistake people make:** setting it up by hand in two subscriptions and forgetting the next ten. The second mistake is using only the public status page, which can stay green while your region has a smaller problem.

### Putting it together: the baseline as a concept map

```mermaid
mindmap
  root((Operations baseline))
    Monitor
      Azure Monitor Agent
      Data collection rules
      Three workspaces by purpose
      Baseline alerts
    Patch
      Periodic assessment
      Maintenance configurations
      Dynamic scopes by tag
      Rings and waves
    Protect
      Vault per region per tier
      Backup policies
      Soft delete and immutability
      Resource Guard
    Secure
      Foundational CSPM
      Defender plans by policy
      Continuous export to Sentinel
    Extend
      Arc-enabled servers
      Arc-enabled Kubernetes
      Same policy in Leeds
    Own
      RACI
      Runbooks
      One compliance query
```

## Boundaries and the Well-Architected lens

A baseline is work, too. Somebody must build it, pay for it and keep it.

### When to use it

Build a platform operations baseline when any of these is true:

- **More than a few teams run VMs or clusters.** With two teams, a shared wiki page is enough. With ten, you get four patching methods and fourteen workspaces.
- **You face an audit or a customer security questionnaire** (ISO 27001, SOC 2, PCI DSS, a supplier-security review). It asks for *proof* of patching, backup and configuration baselines for every system.
- **A contract sets an RPO or RTO.** Say a customer contract requires 35 days of keeping and a 4-hour restore. Then "teams set up their own backup" will break the contract sooner or later.
- **You run anything outside Azure** that must follow the same controls. For AetherCorp, that is Leeds. Others have other clouds or edge sites. This is the reason to use Arc.

### When NOT to use it (or not yet)

- **Do not Arc-enable servers that you will move next month.** A server may be in the second migration wave and become an Azure VM in four weeks. Then joining it to Arc first is wasted work. There is an exception. You need Arc to buy Windows Server 2012 ESUs (extended security updates), or to see it in an inventory for the migration.
- **Do not create workspaces per team "for independence".** Teams get independence from resource-context access and their own DCRs. Separate stores break queries across teams during an incident.
- **Do not force Defender plans that protect nothing.** Defender for App Service in a subscription with no App Service plans costs nothing. But Defender for Servers Plan 2 on 400 short-lived build agents might cost more than it is worth. Use exclusions on purpose and write them down.
- **Do not centralise application alerts.**
  - The platform owns alerts about the *platform*: a firewall's health, an ExpressRoute circuit, a vault's failed jobs, Service Health.
  - Alerts about the *app* (error rate, delay, queue length) belong to the team that can fix it.

  A central operations centre (NOC) that gets every app alert only forwards them, 20 minutes late. The app's own health signals are a design pattern of their own: see [Design Patterns Ch 12 · Health Endpoint Monitoring](#dp-ops-security/h-pattern-health-endpoint-monitoring).
- **Do not use Arc for a two-server branch office** that you plan to close. Use it for systems that will stay a long time and need the same governance.

### Hard boundaries, quotas and limits

Check current limits for every number in this section. These matter for design:

| Boundary | What causes trouble | What to do |
|---|---|---|
| **Policy checks are not instant** | A new resource is checked soon after creation. A full compliance scan runs on a schedule (about daily) or when you ask. Fixing existing resources with DINE needs a remediation task. | Run `az policy state trigger-scan` after big changes. Schedule remediation tasks in the pipeline after each assignment change. |
| **DINE identity roles** | The assignment's managed identity needs roles on every scope where it deploys, including the vault's resource group or the workspace's subscription. | Give roles in the same IaC module as the assignment. Alert on failed remediation deployments. |
| **One workspace, one region** | A workspace cannot cover several regions. Sending logs across regions is technically allowed, but it may break residency rules and adds transfer cost. | Choose workspace regions to match residency, not convenience. |
| **Table plans and retention** | Analytics, Basic and Auxiliary differ in query features, alerting support, query charges and retention. Rules have changed. | Decide plans per table in IaC, review twice a year. |
| **AMA and DCR coverage** | Some old data sources and solutions took time to move from the old agent to AMA. | Check the current move status of each solution you depend on before you say the old agent is gone. |
| **Update Manager orchestration mode** | An Azure VM that is not in the customer-managed-schedule patch mode will not follow your maintenance configuration. | Force the patch mode with a Modify or DINE policy. |
| **Maintenance window length** | A window has a maximum length. Patching that runs too long stops starting new updates. | Set sensible window sizes. Split large groups of servers into waves. |
| **Backup vault scope** | A Recovery Services vault protects VMs in its own region. Policies live inside a vault. | One vault per region per tier. Do not promise "one vault for everything". |
| **Immutable vault lock** | Once locked, immutability cannot be turned off, and keeping time cannot be shortened. | Lock production tier-1 vaults only after legal and finance agree the keeping policy. |
| **Copying a VM with the Arc agent** | An image or template that already has a *connected* Connected Machine agent creates copies that share one identity. | You may install the agent in the image, but connect it at first start, never before you capture the image. |
| **Arc connectivity** | Agents need outbound port 443 to a list of Azure addresses. Disconnected machines become "Expired" after a while and cannot get new settings. | Use Arc Private Link Scope or the Arc gateway over ExpressRoute, allow the addresses in the Leeds proxy, and alert on agent status. |
| **Defender plan scope** | Plans are turned on per subscription (with some per-resource options for Servers). | Turn them on by policy at management group. Use per-resource exclusions rarely and visibly. |

### Mapping to the Well-Architected pillars

"I only need the cost column," says Seema.

"Read the first row to the end," says Kiran. "The workspaces that save you money also save me time at 03:00."

| Decision | Reliability | Security | Cost Optimization | Operational Excellence | Performance Efficiency |
|---|---|---|---|---|---|
| Few workspaces, resource-context access | Faster incident queries across teams | Access follows resource RBAC | Less data stored twice, commitment tiers possible | One place to look | One query does not need to search 14 workspaces |
| DCR transforms at ingestion | n/a | Drop sensitive fields before storage | Biggest single log-cost lever | Collection is code-reviewed | Smaller tables, faster queries |
| Update Manager rings by tag | Spare servers are never patched together | Critical patches measured in hours, not days | Included for Azure VMs; Arc has a fee | Same process for Azure and Leeds | n/a |
| Backup by policy with Resource Guard | RPO and keeping time guaranteed | Ransomware cannot delete backups | Different keeping times per tier avoid keeping too much | Nobody has to click to protect | n/a |
| Arc for Leeds | One view of failures across Azure and Leeds | Same policy, Defender and RBAC everywhere | Fees per server for some services | One list of machines, one patch process | n/a |
| Defender plans by policy | Finds threats before they become outages | Posture and threat detection by default | Plans cost per resource; choose the scope with care | Secure score as a shared measure | n/a |

```mermaid
quadrantChart
  title Coverage vs running cost of baseline options, illustrative
  x-axis Low running cost --> High running cost
  y-axis Narrow coverage --> Broad coverage
  quadrant-1 Worth it for tier 1
  quadrant-2 Sweet spot
  quadrant-3 Gaps and false comfort
  quadrant-4 Money without value
  Central workspace with transforms: [0.3, 0.85]
  Per team workspaces: [0.7, 0.45]
  Foundational CSPM only: [0.1, 0.4]
  Defender CSPM plus Servers P2: [0.65, 0.9]
  Update Manager on Azure VMs: [0.15, 0.7]
  Arc for all Leeds servers: [0.45, 0.8]
  Everything in Analytics plan forever: [0.9, 0.6]
  Manual backup per team: [0.35, 0.2]
```

### The operations RACI: who owns what

**In plain English:** a RACI is a table. For each job, it says who does it, who answers for it, who is asked first and who is told after. It removes the gap where everyone thinks someone else has the job.

**The everyday analogy:** planning a wedding. Many people help with the cake, but exactly one person answers for it arriving on the day. If nobody is that person, the cake arrives on the wrong day, and everyone is sure they told someone.

The deepest cause of the month-8 week was not a missing feature. "Operations" belonged to everyone, so it belonged to no one.

"Who looks after the backups?" asks Sandeep.

"Kiran," says Manoj. "Manoj," says Kiran. They say it at the same moment.

The fix is a **RACI** that Sandeep signs and that is kept next to the landing-zone code.

The rule is the same split as in the rest of the landing zone. **The platform team owns the standard route and the protections; app teams own what they build on it.**

- **R**esponsible: does the work.
- **A**ccountable: owns the result and approves it. Exactly one for each row.
- **C**onsulted: asked before a decision.
- **I**nformed: told after.

| Activity | Platform team (Manoj) | Network (Ritu) | Security (Sanjay) | Operations and SRE (Kiran) | App team | Finance (Seema) |
|---|---|---|---|---|---|---|
| Workspace design, DCR baseline, table plans | **A**, R | I | C | C | I | C |
| App telemetry, app DCRs, app alerts | C | I | I | C | **A**, R | I |
| Platform alerts (firewall, ExpressRoute, vaults, Service Health) | R | R for network | I | **A** | I | I |
| Patch schedules, rings and maintenance configurations | R | C | C | **A** | C | I |
| Choosing a ring and testing the app after patching | I | I | I | C | **A**, R | I |
| Emergency critical-patch run | R | I | C | **A** | I | I |
| Backup vaults, policies, Resource Guard | R | I | C | **A** | I | C |
| Tagging resources with the right backup tier | C | I | I | C | **A**, R | I |
| Restore testing | C | I | I | **A** | R | I |
| Arc onboarding of Leeds servers and clusters | **A**, R | R for proxy and Private Link | C | C | I | I |
| Defender plan choice and policy | R | I | **A** | I | I | C |
| Responding to Defender alerts on an app's resources | I | I | **A** | C | R | I |
| Secure score remediation on platform resources | **A**, R | R | C | I | I | I |
| Secure score remediation on app resources | C | I | C | I | **A**, R | I |
| Log and Defender cost reporting | C | I | C | C | I | **A**, R |

> **Aha!** See that **Kiran is accountable for the results of patching and backup**, but **app teams are responsible for choosing a ring and testing their app**. This split turns the 9-day question into a 9-minute query. The platform can patch everything. Only the app team knows if their app still works afterwards.

> **Boundary check:** a RACI on a wiki changes nothing at 02:00. It works only when it is built into alert routing, on-call schedules and access rights. Then the person marked **R** really gets the call and has the rights to act. For example, a backup job fails, and the message goes to somebody who left in spring. No table repairs that. Review it each time a team or service is created or removed.

> **Mini-challenge:** At 02:00 a Defender for SQL alert fires on the order database that the logistics team owns. Using the RACI, who is called, and who decides whether to isolate the server (cut it off)?

<details><summary>Answer</summary>

The logistics app team is **Responsible** for responding to Defender alerts on their own resources, so their on-call engineer is called. Sanjay's security team is **Accountable**. So a security on-call is called at the same time and has the power to decide on isolation if the threat is real.

Kiran's operations team is **Consulted**, because isolating a production database affects availability. Nobody calls the platform team unless the investigation shows that the platform itself (firewall, hub, policy) is involved.

</details>

## AZ-305 decision matrix

### Monitoring

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Collect Windows events and performance counters from 500 VMs with the least administrative effort" | **Azure Monitor Agent + DCRs**, installed and linked by **DINE policy** | The old Log Analytics agent is retired. Installing extensions by hand does not scale, and machines drift. |
| "Teams must only see logs for their own resources" | **One workspace with resource-context access** (and table-level RBAC if needed) | Workspaces per team work, but break queries across teams and copy shared data. |
| "Logs with EU personal data must stay in the EU" | **A workspace in an EU region** for those sources | A single UK workspace breaks residency. A workspace cannot cover several regions. |
| "Reduce log ingestion cost without losing security detections" | **DCR ingestion-time transforms** plus the right **table plan** per table | A shorter keeping time does not reduce ingestion, which is the main charge. |
| "Notify the platform team when Azure has an incident in UK South" | **Service Health alert** with an action group | Resource metric alerts do not see incidents of the whole platform. |
| "Detect and investigate threats across Azure and on-premises" | **Microsoft Sentinel** on a security workspace, fed by Defender for Cloud and AMA | Azure Monitor alerts alone have no detection content, incidents or SOAR (automated response). |

### Patching

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Patch Azure VMs and on-premises servers with one tool and one schedule" | **Azure Update Manager** with **Arc-enabled servers** | Automation Update Management is retired. WSUS does not cover Linux or Azure. |
| "New VMs should automatically join the right patch schedule" | **Maintenance configuration with a dynamic scope** on tags | Fixed machine lists miss every VM created after the list was written. |
| "Report missing updates for all servers every day" | **Periodic assessment** forced by policy, queried with **Azure Resource Graph** | One-off scans only answer for that moment. |
| "Two nodes of a cluster must never restart together" | **Separate maintenance configurations or waves** per node role or zone | One dynamic scope on the app tag restarts both. |
| "Avoid restarts for monthly security updates where possible" | **Hotpatching** on supported editions (check current support) | Normal patching restarts for most cumulative updates. |

### Backup

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Every production VM must be backed up automatically" | **Built-in Azure Policy for VM backup** (DINE, by tag or by location) to platform vaults | Templates per team forget it, as AetherCorp learnt. |
| "Backups must survive a stolen administrator account" | **Soft delete always on + immutable vault + MUA with a Resource Guard** in another subscription | A vault Owner can turn soft delete off, unless it is "always on". |
| "Restore VMs in the secondary region at any time" | **GRS vault with cross-region restore** | LRS or ZRS vaults have no second copy. ASR is for replication and failover, not long-term keeping. |
| "Recover a whole application in another region within 1 hour" | **Azure Site Recovery** with recovery plans (see [chapter 7](#az-bcdr)) | Restoring many VMs from backup is too slow and has no set order for a 1-hour RTO. |
| "Hourly VM backups" | **Enhanced backup policy** | The standard VM policy is daily. |

### Hybrid and security

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Apply Azure Policy and RBAC to on-premises servers" | **Azure Arc-enabled servers** | Azure Policy can only see ARM resources. |
| "Apply the same Kubernetes policies and GitOps to AKS and on-premises clusters" | **Arc-enabled Kubernetes** with the Azure Policy and Flux extensions | Separate tooling per cluster means two sets of rules. |
| "On-premises servers must reach Azure management services without the internet" | **Arc Private Link Scope** over ExpressRoute or VPN (check which services support it) | Public endpoints violate the requirement; a proxy alone still uses the internet. |
| "Move on-premises servers to Azure" | **Azure Catalyst**, not Arc | Arc manages servers where they are. It does not move them. |
| "Show security posture for every subscription at no extra cost" | **Foundational CSPM** in Defender for Cloud | Defender CSPM adds attack paths and more, but it is a paid plan. |
| "Turn on Defender for Servers for every current and future subscription" | **Azure Policy at management-group scope** that sets the Defender pricing tier | Turning it on by hand per subscription misses new subscriptions from the vending process. |
| "Buy Extended Security Updates for Windows Server 2012 servers that stay on-premises" | **ESUs enabled by Azure Arc** (check current terms) | Without Arc, ESUs come through older volume-licensing routes. |

> **AZ-305 exam tip:** AZ-305 often uses the phrase **"minimise administrative effort"**. In operations questions it almost always points to *policy at management-group scope*, *dynamic scopes*, *AMA with DCRs* and *Arc for anything outside Azure*. An answer where a person runs a script on each server is wrong. It is there to trick you.

## Infrastructure as code

"It's one tick in the portal," says a new colleague. "Two seconds!"

"And in a year, nobody knows who ticked it, or why," says Manoj.

Everything in this chapter is a control-plane resource, so everything is code. Manoj's rule from [chapter 6](#az-iac) applies: **no operations setting is made in the portal**. The baseline is in the platform repository.

It is deployed as a deployment stack at the Platform and Landing Zones management groups. It has deny settings, so that nobody can quietly delete a DCR or a Resource Guard.

All property names and API versions below show the **shape only. Check the current API version** and the current provider docs before you copy them.

### 1. The central workspace and the platform DCR (Bicep)

```bicep
// modules/ops/workspace-dcr.bicep  (shape only: check the current API versions)
@description('Region for the workspace, chosen for data residency')
param location string = 'uksouth'
param workspaceName string = 'law-ops-uks'
@minValue(30)
param retentionDays int = 90

resource law 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: workspaceName
  location: location
  properties: {
    sku: { name: 'PerGB2018' }
    retentionInDays: retentionDays
    features: {
      // Resource-context access: people see logs for resources they can read
      enableLogAccessUsingOnlyResourcePermissions: true
    }
  }
}

resource dcr 'Microsoft.Insights/dataCollectionRules@2023-03-11' = {
  name: 'dcr-platform-baseline-${location}'
  location: location
  properties: {
    dataSources: {
      windowsEventLogs: [
        {
          name: 'sysAndApp'
          streams: [ 'Microsoft-Event' ]
          xPathQueries: [
            'System!*[System[(Level=1 or Level=2 or Level=3)]]'
            'Application!*[System[(Level=1 or Level=2 or Level=3)]]'
          ]
        }
      ]
      syslog: [
        {
          name: 'linuxSyslog'
          streams: [ 'Microsoft-Syslog' ]
          facilityNames: [ 'auth', 'authpriv', 'daemon', 'kern' ]
          logLevels: [ 'Warning', 'Error', 'Critical', 'Alert', 'Emergency' ]
        }
      ]
      performanceCounters: [
        {
          name: 'coreCounters'
          streams: [ 'Microsoft-Perf' ]
          samplingFrequencyInSeconds: 60
          counterSpecifiers: [
            '\\Processor(_Total)\\% Processor Time'
            '\\Memory\\Available MBytes'
            '\\LogicalDisk(_Total)\\% Free Space'
          ]
        }
      ]
    }
    destinations: {
      logAnalytics: [
        { name: 'central', workspaceResourceId: law.id }
      ]
    }
    dataFlows: [
      {
        streams: [ 'Microsoft-Event' ]
        destinations: [ 'central' ]
        // Ingestion-time transform: drop a noisy event ID nobody queries
        transformKql: 'source | where EventID != 7036'
      }
      { streams: [ 'Microsoft-Syslog', 'Microsoft-Perf' ], destinations: [ 'central' ] }
    ]
  }
}

output workspaceId string = law.id
output dcrId string = dcr.id
```

Policy links the DCR to machines, not this code. The ALZ policy library includes initiatives that install AMA and link a DCR for VMs, scale sets and Arc-enabled servers. You pass `dcrId` as a parameter to that assignment.

### 2. The same baseline in Terraform

```hcl
# modules/ops-baseline/main.tf  (shape only: check the AzureRM 5.x docs)
variable "location" {
  type    = string
  default = "uksouth"
}
variable "workspace_name" {
  type    = string
  default = "law-ops-uks"
}
variable "platform_mg_id"  { type = string } # e.g. /providers/Microsoft.Management/managementGroups/aether-landingzones
variable "ama_initiative_id" { type = string } # ALZ or built-in "enable AMA with DCR" initiative
variable "ama_dcr_reference_id" { type = string } # reference ID of the DINE policy inside that initiative

resource "azurerm_resource_group" "ops" {
  name     = "rg-ops-${var.location}"
  location = var.location
}

resource "azurerm_log_analytics_workspace" "ops" {
  name                = var.workspace_name
  location            = var.location
  resource_group_name = azurerm_resource_group.ops.name
  sku                 = "PerGB2018"
  retention_in_days   = 90
  allow_resource_only_permissions = true
}

resource "azurerm_monitor_data_collection_rule" "baseline" {
  name                = "dcr-platform-baseline-${var.location}"
  location            = var.location
  resource_group_name = azurerm_resource_group.ops.name

  destinations {
    log_analytics {
      name                  = "central"
      workspace_resource_id = azurerm_log_analytics_workspace.ops.id
    }
  }

  data_flow {
    streams       = ["Microsoft-Event"]
    destinations  = ["central"]
    transform_kql = "source | where EventID != 7036"
  }

  data_sources {
    windows_event_log {
      name           = "sysAndApp"
      streams        = ["Microsoft-Event"]
      x_path_queries = ["System!*[System[(Level=1 or Level=2 or Level=3)]]"]
    }
  }
}

# Assign the AMA + DCR initiative at the Landing Zones management group
resource "azurerm_management_group_policy_assignment" "ama" {
  name                 = "deploy-ama-dcr"
  management_group_id  = var.platform_mg_id
  policy_definition_id = var.ama_initiative_id
  location             = var.location
  identity { type = "SystemAssigned" }
  parameters = jsonencode({
    dcrResourceId = { value = azurerm_monitor_data_collection_rule.baseline.id }
  })
}

# The remediation identity needs roles, or DINE fails silently
resource "azurerm_role_assignment" "ama_contrib" {
  for_each             = toset(["Virtual Machine Contributor", "Monitoring Contributor", "Azure Connected Machine Resource Administrator"])
  scope                = var.platform_mg_id
  role_definition_name = each.value
  principal_id         = azurerm_management_group_policy_assignment.ama.identity[0].principal_id
}

# Bring existing VMs and Arc machines into line
resource "azurerm_management_group_policy_remediation" "ama" {
  name                 = "remediate-ama-dcr"
  management_group_id  = var.platform_mg_id
  policy_assignment_id = azurerm_management_group_policy_assignment.ama.id
  # An initiative assignment needs the policy to remediate; add one remediation per DINE policy in it
  policy_definition_reference_id = var.ama_dcr_reference_id
}
```

> **Watch out!** AzureRM **5.0** (GA in July 2026) no longer registers resource providers by itself. A new subscription from the vending process may not have `Microsoft.Maintenance`, `Microsoft.HybridCompute` or `Microsoft.Insights` registered. Register them clearly in the subscription-vending module. If not, the first `apply` fails in a confusing way. The parameter name `dcrResourceId` above is illustrative: each initiative names its parameters differently, so read the definition.

### 3. Patch rings with dynamic scopes (Bicep)

```bicep
// modules/ops/patch-ring.bicep  (shape only: check the current API version)
param location string = 'uksouth'
@allowed([ 'ring0', 'ring1', 'ring2a', 'ring2b', 'ring3' ])
param ring string
param startDateTime string        // e.g. '2026-12-15 22:00'
param recurEvery string = '1Month Third Tuesday'  // check the exact recurrence syntax
param durationHours string = '03:55'

resource mc 'Microsoft.Maintenance/maintenanceConfigurations@2023-04-01' = {
  name: 'mc-patch-${ring}'
  location: location
  properties: {
    maintenanceScope: 'InGuestPatch'
    extensionProperties: { InGuestPatchMode: 'User' }
    maintenanceWindow: {
      startDateTime: startDateTime
      duration: durationHours
      timeZone: 'GMT Standard Time'
      recurEvery: recurEvery
    }
    installPatches: {
      rebootSetting: 'IfRequired'
      windowsParameters: { classificationsToInclude: [ 'Critical', 'Security', 'UpdateRollup' ] }
      linuxParameters: { classificationsToInclude: [ 'Critical', 'Security' ] }
    }
  }
}

output maintenanceConfigurationId string = mc.id
```

```bicep
// modules/ops/patch-scope.bicep  (deployed once per subscription)
targetScope = 'subscription'
param maintenanceConfigurationId string
param ring string

resource scope 'Microsoft.Maintenance/configurationAssignments@2023-04-01' = {
  name: 'scope-${ring}'
  properties: {
    maintenanceConfigurationId: maintenanceConfigurationId
    filter: {
      resourceTypes: [ 'Microsoft.Compute/virtualMachines', 'Microsoft.HybridCompute/machines' ]
      tagSettings: {
        tags: { 'patch-ring': [ ring ] }
        filterOperator: 'All'
      }
    }
  }
}
```

The second module is a **dynamic scope**. It matches Azure VMs *and* Arc-enabled servers by tag. So a Leeds server tagged `patch-ring: ring3` joins the same schedule as an Azure VM.

### 4. Central backup by policy (Terraform)

```hcl
# modules/backup-baseline/main.tf  (shape only: check the AzureRM 5.x docs and the built-in definition)
variable "location"        { type = string }
variable "lz_sub_id"       { type = string }
variable "lz_mg_id"        { type = string }
variable "resource_guard_id" { type = string } # lives in the Security subscription

resource "azurerm_resource_group" "backup" {
  name     = "rg-backup-${var.location}"
  location = var.location
}

resource "azurerm_recovery_services_vault" "tier1" {
  name                         = "rsv-prod-${var.location}-tier1"
  location                     = var.location
  resource_group_name          = azurerm_resource_group.backup.name
  sku                          = "Standard"
  storage_mode_type            = "GeoRedundant"
  cross_region_restore_enabled = true
  soft_delete_enabled          = true
  immutability                 = "Unlocked" # lock only after retention is signed off
}

resource "azurerm_backup_policy_vm" "tier1_daily" {
  name                = "pol-vm-tier1-daily-35d"
  resource_group_name = azurerm_resource_group.backup.name
  recovery_vault_name = azurerm_recovery_services_vault.tier1.name
  policy_type         = "V2" # Enhanced policy
  timezone            = "GMT Standard Time"
  backup {
    frequency = "Daily"
    time      = "23:00"
  }
  retention_daily   { count = 35 }
  retention_monthly {
    count    = 12
    weekdays = ["Sunday"]
    weeks    = ["First"]
  }
}

data "azurerm_policy_definition" "vm_backup_by_tag" {
  # Built-in: configure backup on VMs with a given tag to an existing vault in the same location.
  # Check the exact display name and parameter names in the current built-in list.
  display_name = "Configure backup on virtual machines with a given tag to an existing recovery services vault in the same location"
}

resource "azurerm_management_group_policy_assignment" "vm_backup_tier1" {
  name                 = "backup-tier1-${var.location}"
  management_group_id  = var.lz_mg_id
  policy_definition_id = data.azurerm_policy_definition.vm_backup_by_tag.id
  location             = var.location
  identity { type = "SystemAssigned" }
  parameters = jsonencode({
    vaultLocation     = { value = var.location }
    inclusionTagName  = { value = "backup" }
    inclusionTagValue = { value = ["tier1"] }
    backupPolicyId    = { value = azurerm_backup_policy_vm.tier1_daily.id }
  })
}

# Without this, the 23 forgotten VMs stay forgotten
resource "azurerm_role_assignment" "backup_dine" {
  for_each             = toset(["Backup Contributor", "Virtual Machine Contributor"])
  scope                = var.lz_mg_id
  role_definition_name = each.value
  principal_id         = azurerm_management_group_policy_assignment.vm_backup_tier1.identity[0].principal_id
}
```

The link from the vault to the **Resource Guard** (for multi-user authorisation) is a separate resource that the security team approves. Check the current provider for the resource type that does this. Keep the Resource Guard itself in the Security subscription. Sanjay's team's pipeline manages it, not Manoj's.

### 5. Arc onboarding, Kubernetes extensions and Defender (CLI)

```bash
# --- Arc-enabled servers: run on each Leeds server (via the existing config tool) ---
# Read the onboarding secret from the environment, never from the command history.
azcmagent connect \
  --service-principal-id "$ARC_SP_ID" \
  --service-principal-secret "$ARC_SP_SECRET" \
  --tenant-id "$TENANT_ID" \
  --subscription-id "$SUB_ID" \
  --resource-group rg-arc-leeds-servers \
  --location uksouth \
  --tags "site=leeds,env=prod,patch-ring=ring3,backup=onprem-mabs"

azcmagent show            # status, resource ID, last heartbeat
azcmagent check           # tests reachability of the required endpoints

# --- Arc-enabled Kubernetes: run with kubeconfig for the Leeds cluster ---
az connectedk8s connect \
  --name k8s-leeds-01 \
  --resource-group rg-arc-leeds-k8s \
  --location uksouth \
  --tags site=leeds env=prod

az k8s-extension create \
  --cluster-type connectedClusters --cluster-name k8s-leeds-01 \
  --resource-group rg-arc-leeds-k8s \
  --extension-type Microsoft.PolicyInsights --name azurepolicy

az k8s-configuration flux create \
  --cluster-type connectedClusters --cluster-name k8s-leeds-01 \
  --resource-group rg-arc-leeds-k8s \
  --name platform-baseline --namespace flux-system --scope cluster \
  --url https://example.invalid/aethercorp/k8s-platform.git --branch main \
  --kustomization name=baseline path=./clusters/leeds prune=true

# --- Defender for Cloud: normally set by policy; CLI for a one-off check ---
az security pricing show --name VirtualMachines
az security pricing create --name VirtualMachines --tier standard --subplan P2

# --- The one query Sanjay wanted: machines missing critical or security updates ---
az graph query -q "
patchassessmentresources
| where type =~ 'microsoft.compute/virtualmachines/patchassessmentresults'
   or type =~ 'microsoft.hybridcompute/machines/patchassessmentresults'
| extend crit = toint(properties.availablePatchCountByClassification.critical),
         sec  = toint(properties.availablePatchCountByClassification.security)
| where crit > 0 or sec > 0
| summarize machines = count() by tostring(split(id, '/')[2])
" --management-groups aether-root

# --- Kick off remediation and a fresh compliance scan after changing assignments ---
az policy remediation create --name remediate-backup-tier1 \
  --management-group aether-landingzones \
  --policy-assignment backup-tier1-uksouth
az policy state trigger-scan --no-wait
```

> **Try this yourself:**
>
> 1. In a sandbox subscription, create one VM *without* backup.
> 2. Assign the built-in "configure backup by tag" policy with a test vault, and tag the VM.
> 3. Watch the compliance state: it stays non-compliant until you run a remediation task.
> 4. Remove the role assignment from the policy's identity and try again.
> 5. Read the failed deployment in the remediation task.
>
> That error message is the one you will see in production at 2 a.m.

> **Mini-challenge:** In the Terraform backup module above, the policy assignment and its roles deploy without errors. But the 23 old VMs stay unprotected for a week. What is missing from this module, compared with the monitoring module before it?

<details><summary>Answer</summary>

A **remediation**. The monitoring module ends with `azurerm_management_group_policy_remediation`; the backup module does not. So DINE acts only on VMs created or changed after the assignment.

The CLI section runs `az policy remediation create` by hand. That works once but is not repeated. Add a remediation resource for `vm_backup_tier1` to the module, and alert on failed remediation deployments, as the war story below says.

</details>

### Guardrails checklist

- [ ] **Three workspaces by purpose**, not by team: regional operations workspaces and one security workspace. A new workspace needs an ADR.
- [ ] **Resource-context access** is on for every workspace. No team gets Reader on a whole workspace by default.
- [ ] **AMA and the platform DCR** are installed by DINE policy at the Landing Zones and Platform management groups. Remediation tasks run after every assignment change.
- [ ] **DCR transforms** drop events known to be noise. Table plans are set per table in IaC and reviewed twice a year.
- [ ] **Platform alerts** (Service Health, Resource Health, firewall, gateways, failed vault jobs) come from the baseline alerts initiative and go to Kiran's on-call. App alerts go to app teams.
- [ ] **Periodic assessment** is forced on every Azure VM and Arc-enabled server.
- [ ] **Every VM and Arc server has a `patch-ring` tag**, forced by policy. Spare (redundant) nodes are in different waves.
- [ ] **Urgent patching outside the schedule** has a practised runbook, tested every three months.
- [ ] **Every production VM has a `backup` tag**; `none-approved` needs an exception ID.
- [ ] **Vaults**: one per region, per environment, per tier. Soft delete always on. Immutability locked on prod tier 1 after the keeping period is approved. MUA with a Resource Guard owned by security.
- [ ] **Restore tests** run every three months on a random tier-1 system, with times recorded.
- [ ] **Every Leeds server and cluster is Arc-enabled**, connected through Private Link Scope or the Arc gateway over ExpressRoute, with an alert on disconnected agents.
- [ ] **Golden images** (standard server images) **never contain a connected Arc agent.**
- [ ] **Defender plans** are set by policy at management-group scope. Exclusions are written down with an owner and an end date.
- [ ] **The RACI** is signed by the CIO and stored next to the platform code.
- [ ] **One compliance query** answers "what is unpatched, unprotected or non-compliant, anywhere?" and feeds a dashboard.

## War stories

In all three stories, the setup looked right to the people who built it.

> **War story:** *The DINE policy that never did anything.*
>
> - A retailer assigned the built-in VM backup policy at the landing-zone management group. It told its board "100% of new VMs are backed up by policy".
> - Six weeks later, a restore request found nothing.
> - The policy's managed identity had **Backup Contributor on the management group but no role on the vault's resource group**. That group was in a separate platform subscription, outside the management group.
> - Every DINE deployment had failed with a permission error.
> - The dashboard showed "non-compliant" for every VM. But people watched only that the policy was assigned, not the compliance state.
>
> **Lesson:** a policy assignment protects nothing until you have watched it fix one real resource. Alert on failed remediation deployments, and put the roles in the same module as the assignment.

> **War story:** *Forty servers, one identity.*
>
> - A manufacturing company installed and **connected** the Arc agent in its Windows golden image to "save time".
> - Every server built from the image claimed to be the same Arc resource.
> - In the portal, one machine's name kept changing between forty host names. Heartbeats came from everywhere, and extensions installed on whichever server checked in last.
> - Policy compliance meant nothing.
>
> **Lesson:** you may install the agent in the image, but run `azcmagent connect` at first start. If a connected machine is ever copied, disconnect and reconnect the copy, so it gets its own identity.

> **War story:** *Both nodes, same Tuesday.* This is AetherCorp's own near miss.
>
> - In the first month of Update Manager, Kiran's ring-3 dynamic scope matched `app: wms, env: prod`.
> - Both nodes of the Leeds SQL Server Always On cluster were in it.
> - The window started at 22:00. Both nodes installed a cumulative update and restarted within four minutes of each other.
> - The warehouse system was down for eleven minutes during the night shift.
>
> **Lesson:** every redundant pair needs a second tag (`patch-wave`), and a pre-event that checks the other node is healthy before the window starts. Kiran added both the next morning. The review after the incident blamed no person: the platform had made the wrong thing easy.

## Interview corner

"The platform team," says a candidate. The question was who fixes a full disk.

"Whose disk is it?" asks the interviewer. So practise saying who does what after an incident, and why.

**Q: A company has 600 Azure VMs and 250 on-premises servers. They want one patching process, one compliance dashboard and minimal administrative effort. What do you propose?**
Arc-enable the on-premises servers so that they become ARM resources. Then:

- use **Azure Update Manager** with **maintenance configurations** and **dynamic scopes** on a `patch-ring` tag that covers both `Microsoft.Compute/virtualMachines` and `Microsoft.HybridCompute/machines`;
- force periodic assessment and the tag with Azure Policy at management-group scope;
- report from Azure Resource Graph.

Mention the Arc fee per server for Update Manager, and check if Defender for Servers covers it. Practise more cases like this in [Tier 3](#az-interview-tier3).

**Q: Should every application team get its own Log Analytics workspace?**
Usually not. Use as few workspaces as possible. Split by **data residency** and by **security operations**, not by team. Give teams **resource-context access**, so they see only logs of resources they can read, and use table-level RBAC where needed. Workspaces per team store shared data twice, break incident queries across teams and make commitment tiers harder to use. The basics are in [Tier 1](#az-interview-tier1).

**Q: How do you stop an attacker with Owner on a subscription from deleting all your backups?**
Set soft delete to **always on**. Turn on and **lock immutability** on the vault. Require **multi-user authorisation** through a **Resource Guard** in another subscription owned by another team. Keep a GRS vault with cross-region restore for tier 1. Test a restore every three months. See also the policy questions in [Tier 2](#az-interview-tier2).

**Q: What is the difference between Azure Arc and Azure Catalyst (formerly Azure Migrate)?**
Arc **manages servers where they are**. It registers them in ARM for policy, RBAC, monitoring, patching and Defender. Migrate **moves** servers to Azure: discovery, assessment, replication and switch-over. You often use both: Arc for the servers that stay, Migrate for the groups that move. Sometimes you use Arc first, so you have an inventory before the migration.

**Q: Who owns an alert that fires because a VM's disk is full?**
It depends on who owns the disk. A VM that the platform owns (a jump host, a DNS forwarder) belongs to the platform on-call. An application VM belongs to the app team that built it. The platform owns the *baseline alert rule* and the routing; the app team owns the *response*. That is exactly what the RACI is for. More on alert design will come in the [Observability and SRE track](#sre-story). The on-call model with an AI agent is in [Agentic SDLC Ch 7](#agentic-deploy-sre/h-part-3-the-on-call-sre-agent).

## Check your understanding

**1. A DCR is associated with a Leeds server, but no data arrives. Which plane do you check, and where first?**

<details><summary>Answer</summary>

The data plane. First check the agent's heartbeat and logs on the machine, then whether it can reach Azure (proxy, firewall, private endpoint DNS). The control plane already says the instructions exist.

</details>

**2. Why does a DCR transform save more money than keeping data for a shorter time?**

<details><summary>Answer</summary>

Ingestion is the main charge. A transform stops data before it is ingested. A shorter keeping time only deletes data that you already paid to ingest.

</details>

**3. You assign a DINE backup policy. Which VMs are protected the next day without any further action?**

<details><summary>Answer</summary>

Only VMs created or changed after the assignment (and only if the policy's identity has the right roles). Existing VMs need a remediation task.

</details>

**4. What happens if one dynamic scope matches both nodes of a SQL Server cluster?**

<details><summary>Answer</summary>

Both nodes can patch and restart in the same window, and the service goes down. Put redundant nodes in different waves with a second tag or zone-based scopes.

</details>

**5. An attacker has Owner on a subscription. Which combination stops them destroying backups?**

<details><summary>Answer</summary>

Soft delete always on, a locked immutable vault, and multi-user authorisation through a Resource Guard in another subscription owned by another team.

</details>

**6. "Move the Leeds servers to Azure with Arc." What is wrong with that sentence?**

<details><summary>Answer</summary>

Arc manages servers where they are; it moves nothing. Moving them is Azure Catalyst. Arc may still help first, by giving you a list of servers and governance before the move.

</details>

## Key takeaways

- **The landing zone is not finished until operations is a product.** Monitoring, patching, backup and posture must be on by default. The platform must give them, and you must be able to prove it with a query.
- **As few workspaces as residency and security separation allow.** Use resource-context access to keep teams apart, and DCR transforms to control cost.
- **AMA plus DCRs, installed by policy, is the monitoring baseline.** The old agent and Automation Update Management are retired.
- **Azure Update Manager with dynamic scopes** turns patching into a matter of tags. Keep redundant nodes in different waves.
- **Backup control is vault design plus policy plus four locks**: soft delete, immutability, multi-user authorisation and cross-region restore.
- **Replace every manual habit that you automate away with a rule.** If not, your pipelines remove protections without telling you.
- **Azure Arc extends the Azure control plane to Leeds.** It does not move or run anything. It makes policy, RBAC, Defender, monitoring and patching reach machines outside Azure.
- **Defender for Cloud is set by policy at management-group scope**, with foundational CSPM everywhere and paid plans chosen on purpose.
- **A RACI signed by the CIO** removes "I thought you did that" from incident reviews.

## Next steps

- [Chapter 8 · Cloud economics and cost optimisation architecture](#az-cost)
- [The AetherCorp story and cross-link map](#az-story)

## Sources

- Microsoft Learn, Cloud Adoption Framework: Manage methodology and the operations baseline: https://learn.microsoft.com/azure/cloud-adoption-framework/manage/
- Microsoft Learn, Azure Landing Zones, management and monitoring design area: https://learn.microsoft.com/azure/cloud-adoption-framework/ready/landing-zone/design-area/management
- Azure Landing Zones documentation and policy library: https://azure.github.io/Azure-Landing-Zones/
- Microsoft Learn, Azure Monitor Agent overview: https://learn.microsoft.com/azure/azure-monitor/agents/azure-monitor-agent-overview
- Microsoft Learn, Data collection rules in Azure Monitor: https://learn.microsoft.com/azure/azure-monitor/essentials/data-collection-rule-overview
- Microsoft Learn, Design a Log Analytics workspace architecture: https://learn.microsoft.com/azure/azure-monitor/logs/workspace-design
- Azure Monitor Baseline Alerts: https://azure.github.io/azure-monitor-baseline-alerts/
- Microsoft Learn, Azure Update Manager overview: https://learn.microsoft.com/azure/update-manager/overview
- Microsoft Learn, Azure Backup overview: https://learn.microsoft.com/azure/backup/backup-overview
- Microsoft Learn, Azure Site Recovery overview: https://learn.microsoft.com/azure/site-recovery/site-recovery-overview
- Microsoft Learn, Azure Arc-enabled servers: https://learn.microsoft.com/azure/azure-arc/servers/overview
- Microsoft Learn, Azure Arc-enabled Kubernetes: https://learn.microsoft.com/azure/azure-arc/kubernetes/overview
- Microsoft Learn, Microsoft Defender for Cloud: https://learn.microsoft.com/azure/defender-for-cloud/
- Microsoft Learn, Azure Policy effects: https://learn.microsoft.com/azure/governance/policy/concepts/effect-basics
- Microsoft Learn, Deployment stacks: https://learn.microsoft.com/azure/azure-resource-manager/bicep/deployment-stacks
- Microsoft Learn, Azure Well-Architected Framework: https://learn.microsoft.com/azure/well-architected/
- Microsoft Learn, Azure Architecture Center: https://learn.microsoft.com/azure/architecture/
- Microsoft Learn, AZ-305 study guide: https://learn.microsoft.com/credentials/certifications/resources/study-guides/az-305
- Bicep documentation: https://learn.microsoft.com/azure/azure-resource-manager/bicep/
- Terraform AzureRM provider: https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs
- HashiCorp, Terraform AzureRM provider 5.0 GA: https://www.hashicorp.com/blog/terraform-azurerm-provider-50-now-generally-available
- Microsoft Learn, Create Service Health alerts: https://learn.microsoft.com/azure/service-health/alerts-activity-log-service-notifications-portal
