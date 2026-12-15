---
title: Chapter 9 · Operations baseline and hybrid with Azure Arc
track: Azure Infrastructure
date: 2026-12-02
summary: How AetherCorp turned patching chaos, ungoverned backups and an invisible Leeds datacentre into one operations baseline, with a central monitoring design, Azure Update Manager, policy-driven Azure Backup, Azure Arc, Defender for Cloud and a clear RACI between the platform and app teams.
---

## In short

By month 8, AetherCorp's landing zone is real. There are management groups, policy as code, a hub with a firewall, private DNS that works, Bicep and Terraform pipelines, tested DR and a FinOps rhythm. And yet, in one week, three things go wrong that none of that fixed:

- Nobody can say **how many servers are missing a critical patch**, in Azure or in the Leeds datacentre.
- A restore test for the auditors finds **23 production VMs with no backup at all**, and one vault with soft delete switched off.
- The auditor asks for evidence that the **Leeds estate meets the same baseline as Azure**. The honest answer is: Azure Policy can't see Leeds.

This chapter builds the **operations baseline**: the things every workload gets on day one, from the platform, without asking. Think of the landing zone as a new town. Chapters 1 to 8 laid the roads, wrote the building codes and set the budget. Chapter 9 hires the **utilities and maintenance crew**: street lights that show you what's happening (monitoring), a road crew that fixes potholes on a schedule (patching), fire insurance that pays out when a building burns (backup), and an agreement that lets the old town across the river, Leeds, follow the same rules (Azure Arc).

You'll learn:

1. **A platform monitoring baseline.** Azure Monitor Agent, data collection rules (DCRs), and how to choose between one central Log Analytics workspace and one per team. The deep observability story (SLOs, tracing, alert design) belongs to the [Observability and SRE track](#sre-story). Here you build the plumbing it will stand on.
2. **Azure Update Manager.** Assessment, maintenance configurations, dynamic scopes and patch rings across Azure VMs and Leeds servers.
3. **Central Azure Backup governance.** Vault design, backup policies, immutability, multi-user authorisation, and Azure Policy that turns "please enable backup" into "backup is automatic".
4. **Azure Arc.** Projecting on-premises servers and Kubernetes clusters into Azure Resource Manager, so policy, Defender, Update Manager and monitoring reach Leeds.
5. **Defender for Cloud at platform level.** Which plans the platform turns on everywhere, and which ones teams choose.
6. **An operations RACI.** Who is Responsible, Accountable, Consulted and Informed for each operational job, so "I thought you did that" stops being an incident root cause.

> 🔗 **Workload deep dive:** application-level telemetry (OpenTelemetry, correlation IDs, KQL for the war room) lives in [Services Ch 4 · Observability and correlation IDs](#services-observability/h-the-azure-solution). This chapter is the platform layer underneath it.

The *why* (who decides what the baseline is, and how it is funded) lives in the Enterprise Architecture track's [governance chapter](#ea-governance) and [FinOps chapter](#ea-finops). This chapter is the *how*.

## The outage or audit blocker

### Month 8, Tuesday 08:40: "How many are unpatched?"

A critical remote-code-execution vulnerability is published overnight for a widely used OS component. At 08:40 Akhil Dhar, the security architect, posts in the platform channel: *"How many of our servers are exposed, and when will they be patched?"*

Payal Bakshi, the operations and SRE lead, reads it on her phone in the lift. Her honest first answer, which she doesn't send, is "somewhere between forty and four hundred". By 09:15 the CIO has replied to the thread with one word: "Today?"

Payal starts counting. It takes **nine days** to produce a number she trusts, because AetherCorp patches in four different ways:

| Estate | How it was patched | What Payal found |
|---|---|---|
| Azure VMs, early teams | Azure Automation Update Management runbooks | The feature was retired in 2024 (check the current docs for the exact date). The schedules had silently stopped. Nobody had noticed. |
| Azure VMs, newer teams | "Automatic VM guest patching" on some, nothing on others | Each team chose its own. Some VMs rebooted at 14:00 on a weekday. |
| Leeds Windows servers | WSUS plus a spreadsheet | The spreadsheet was last updated by someone who left in spring. |
| Leeds Linux servers | A cron job per server | Different on every box. Two had been failing for a year. |

Nobody did anything wrong on purpose. **The platform had no opinion about patching**, so every team invented one.

### Month 8, Wednesday 15:10: the restore test

Every quarter, AetherCorp proves to its largest customer that it can restore a production system. This quarter, Payal picks the warehouse management system's SQL Server VM at random. Here's what she finds:

- The VM *is* backed up, but into a Recovery Services vault in a **dev subscription**, with a **7-day** retention policy. The contract says 35 days.
- A second vault, owned by another team, has **soft delete switched off** "because it made cleaning up test data slow".
- A Resource Graph query shows **23 production VMs with no backup at all**. They were all built by Terraform after month 5. Before that, people clicked "Enable backup" in the portal when they created a VM. The pipelines never learned that habit.

> **Aha!** Click-ops had been doing a governance job by accident. When chapter 6 replaced the portal with pipelines, it removed the click, and with it the backup. **Every manual habit you automate away must be replaced by a rule.** Otherwise automation quietly deletes your controls.

> **Mini-challenge:** The portal's "create VM" flow did more than offer backup. Name two other controls that clicking through it might have been applying by accident, which AetherCorp's pipelines may have quietly dropped too.

<details><summary>Answer</summary>

Good candidates: **monitoring** (the "enable insights" or diagnostics tick-box that installed an agent), **boot diagnostics**, **auto-shutdown** on dev VMs, **guest patching settings**, and **tags** the portal form prompted for. Each one needs a rule now: a DINE or Modify policy, or a required parameter in the IaC module. The exercise is the point: list what the old click-path did, then make each item a rule or a deliberate "no".

</details>

### Month 8, Thursday 11:00: the auditor's question

AetherCorp is going through an ISO 27001 surveillance audit, and a large manufacturing customer has sent a supplier-security questionnaire. The external auditor asks a simple question: *"Show me that your on-premises servers meet the same configuration baseline as your cloud servers."*

Akhil opens the Azure Policy compliance dashboard. It's beautiful. It shows every subscription, every policy, every non-compliant resource. And it covers **none** of the roughly 180 servers and 2 Kubernetes clusters in Leeds, because Azure Policy can only evaluate resources that exist in Azure Resource Manager. Leeds is invisible.

Jitendra Kaul, the CIO, promised the board an **audit-ready platform**. At 11:45 he asks you for a plan by Monday.

### The real problem: nobody owns "operations" as a product

You spend Friday with Payal, Ishwar Batra (the cloud platform lead) and Madhuri Sule (the network engineer). You draw what you found:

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

Three patterns jump out:

1. **Fourteen workspaces.** Every team that turned on "Insights" in the portal got a new default workspace. Three of them ingest the same security events twice, which is part of the log bill Sunanda Ghai flagged in [chapter 8](#az-cost).
2. **Operations is a per-team hobby.** Patching, backup and monitoring depend on which team built the VM and what they remembered.
3. **The governance plane stops at the Azure border.** Everything from chapters 1 and 2 (policy, RBAC, tags, Defender) only reaches resources that ARM knows about.

You write the goal on the whiteboard in one sentence: **"Every server and cluster AetherCorp runs, in Azure or in Leeds, gets monitoring, patching, backup and security posture from the platform by default, and we can prove it with one query."**

## How Azure does it under the hood

### The operations baseline in one picture

**In plain English:** the operations baseline is the list of things every server gets without anyone asking: monitoring, patching, backup and security checks. The platform switches them on automatically, everywhere, and can prove it.

Here's the destination. The **Management subscription** (under the Platform management group from [chapter 1](#az-hierarchy-alz)) holds the shared operations resources. The **Security subscription** (under the Security management group that Azure Landing Zones added in 2025) holds Microsoft Sentinel and security tooling. Azure Policy, assigned at management-group scope, makes every subscription and every Arc-connected machine join the baseline automatically.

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

The trick is that **almost everything in that picture is a control-plane object**: a DCR, a maintenance configuration, a backup policy, a policy assignment. They are small JSON documents in ARM. The heavy lifting (collecting logs, installing patches, taking snapshots) happens in the **data plane**, on the machine, done by agents and extensions that read their instructions from those documents.

> **Boundary check:** the baseline is a **floor**, not a ceiling. It guarantees every machine is watched, patched and backed up to a minimum standard. It doesn't decide an app's alerts, its restore order or its error budget; those stay with the team that owns the app.

### Control plane vs data plane for operations

You already met this split for networking and storage. It matters even more for operations, because the two planes fail differently.

| | Control plane | Data plane |
|---|---|---|
| **What it is** | ARM resources that *describe* what should happen | Agents, extensions and services that *do* it |
| **Examples** | DCR, DCR association, maintenance configuration, backup policy, Defender pricing setting, policy assignment | Azure Monitor Agent sending logs, the backup extension taking a snapshot, the patch installer, the Defender sensor |
| **Governed by** | Azure RBAC, Azure Policy, deployment stacks | The agent's own identity (usually a managed identity), network reachability, the guest OS |
| **Typical failure** | Wrong scope, missing role on a remediation identity, a DINE policy that never remediated existing resources | Agent can't reach its endpoint through the firewall, the extension failed to install, the guest is out of disk, a proxy strips headers |
| **How you see it** | Policy compliance, Resource Graph | Agent heartbeat, extension status, job history |

> **Analogy:** the control plane is the **rota on the staff-room wall**. The data plane is **the cleaner actually turning up**. A perfect rota doesn't clean anything. And when a room is dirty, you check the rota first (is the room even on it?), then the cleaner (did they get in, did they have a key?).

Most operations incidents are "rota correct, cleaner locked out": the DCR is associated, but the agent can't reach the ingestion endpoint because the firewall from [chapter 3](#az-hub-spoke) doesn't allow it, or the private endpoint DNS from [chapter 4](#az-private-endpoints-dns) points somewhere wrong.

#### Worked example: the Leeds server that was "compliant" and silent

A week after Arc onboarding, `LDS-APP-14` shows as compliant for "AMA installed and DCR associated". The control plane is green. But the workspace has no heartbeat from it. Payal works from rota to cleaner:

1. **Rota:** Resource Graph confirms the DCR association exists. Fine.
2. **Cleaner's key:** the extension status says AMA installed. Fine.
3. **Cleaner's route:** on the server, the agent's log shows TLS failures to the ingestion endpoint. The Leeds proxy is inspecting TLS and presenting its own certificate, which the agent doesn't trust.

Madhuri adds the Azure Monitor endpoints to the proxy's bypass list, and heartbeats appear within minutes. Nothing in the policy dashboard could have shown this.

> **Boundary check:** policy compliance proves the **instructions** exist, never that the work happened. Every baseline item needs a data-plane signal too: a heartbeat for monitoring, an assessment timestamp for patching, a last successful job for backup.

**Edge cases and exceptions:**

- **Stale but present.** A machine that stopped heartbeating last month still has its DCR association and stays "compliant". Alert on missing heartbeats, not just on non-compliance.
- **Half-installed extensions.** An extension can report "provisioning succeeded" and still fail at runtime (out of disk, a blocked endpoint). Check the agent's own health signals, not only the extension's provisioning state.

### Azure Monitor: one agent, one rule, one destination

**In plain English:** an agent on each machine reads a rule saying what to collect and where to send it. The rule lives in Azure, so you change collection for a thousand machines by editing one rule.

**The everyday analogy:** a meter reader with a job sheet. The reader (the agent) visits every house, but the job sheet (the DCR) says which meters to read, which numbers to skip, and which office gets the readings. Change the sheet and every reader does something different tomorrow. Where the analogy breaks: one house can have several job sheets at once, and the reader follows all of them, which is how teams add their own collection without touching the platform's.

Azure Monitor's modern pipeline has three parts:

1. **Azure Monitor Agent (AMA)**, a VM extension on Azure VMs and Arc-enabled servers. It replaced the older Log Analytics agent (often called MMA or OMS), which was retired in 2024. Check the current docs for the exact date and for any remaining migration tooling.
2. **Data collection rules (DCRs)**, ARM resources that say *what* to collect (which Windows event logs, which syslog facilities, which performance counters, which text files), *how* to transform it, and *where* to send it.
3. **DCR associations**, which link a DCR to a machine (or to a whole set of machines, via policy). One machine can have several DCRs, and one DCR can serve thousands of machines.

Some scenarios also need a **data collection endpoint (DCE)**, for example custom text logs or private-link ingestion. Check the current docs, because Microsoft has been moving more scenarios to work without a separate DCE.

Here's what happens when a new VM boots in a landing zone:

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

Two details in that sequence matter for an architect:

- **The agent authenticates with the machine's managed identity.** There are no workspace keys to leak. On Arc-enabled servers, the Connected Machine agent provides an equivalent identity, so the same model works in Leeds.
- **Transformations run on the way in.** A DCR can include a KQL transform that drops columns or rows *before* they're ingested. That's the most powerful cost lever you have: ingestion is what you pay for, so filtering at the source beats deleting later. Akhil's team uses it to drop noisy informational Windows events that no detection rule reads.

**Worked example:** event ID 7036 ("a service entered the running state") fires constantly on busy Windows servers. With illustrative numbers, 300 Windows machines each sending 5,000 of these a day at about 500 bytes each comes to roughly 0.75 GB a day, every day, read by no detection rule and no dashboard. The one-line transform in this chapter's DCR (`source | where EventID != 7036`) stops it at the door. Deleting it after ingestion would save nothing, because ingestion is what's billed.

> **Aha!** With the old agent, "what a machine collects" was a property of the **workspace**: every agent connected to a workspace got the same configuration. With AMA, it's a property of the **DCR**, and you attach DCRs to machines. That's what makes one central workspace practical: the platform DCR collects the baseline for everyone, and a team can add its own DCR for its own app logs without touching anyone else.

> **Boundary check:** a transform drops data **for ever**. If a future investigation needs an event you filtered out, it isn't anywhere. Only drop what you can name a reason to drop, review the transform list with the security team, and prefer a cheaper table plan over deletion for data that's rarely but genuinely useful.

**Edge cases and exceptions:**

- **Two DCRs, one stream, double bill.** If the platform DCR and a team DCR both collect `System` errors into the same workspace, every event is ingested twice. Give the platform DCR clear ownership of the baseline streams and review team DCRs for overlap.
- **The old agent still running.** A machine with both the legacy agent and AMA reporting to the same workspace sends duplicates. Remove the old agent as part of migration, and check for it with a Resource Graph query.
- **Custom text logs.** These need the file path, a table and often a DCE. A wrong path collects nothing and reports no error, so test with a known line.

### Log Analytics workspace design: central vs per team

**In plain English:** a Log Analytics workspace is where logs are stored and queried. You can have one or many. Fewer is simpler and cheaper; you split only when a law or a security rule forces you to.

**The everyday analogy:** one city library with access cards, versus every department building its own library. With one library, a researcher can follow a story across every shelf in an afternoon. With fourteen, they spend the afternoon applying for fourteen cards. Where the analogy breaks: in Log Analytics, the access card can be cut so precisely (per resource, per table) that one building really can keep departments out of each other's shelves.

This is the decision Payal and Ishwar argue about for a week. Fourteen workspaces happened by accident. What's the right number *on purpose*?

The Cloud Adoption Framework's guidance is to use **as few workspaces as you can**, and to add one only when there's a concrete reason. Here are the reasons that count, and the ones that don't:

| Reason to split | Counts? | Why |
|---|---|---|
| **Data residency** (EU data must stay in the EU) | Yes | A workspace lives in one region. EU workloads whose logs contain personal data may need an EU workspace. |
| **Separate security operations** (Sentinel, different retention, different access) | Usually yes | ALZ now has a Security management group and subscription for exactly this. Some organisations run Sentinel on the shared workspace; a separate one is cleaner when SOC access and retention differ. |
| **Different billing owner** | Rarely | Cost allocation can be done with resource-context queries and tags (the tagging standard is in [EA · Tagging and cost allocation](#ea-finops/h-tagging-and-cost-allocation-walls-first-sticky-notes-second)). A separate workspace just for chargeback adds query pain. |
| **"Team A shouldn't see Team B's logs"** | No, on its own | **Resource-context access** lets people query only the logs of resources they have read access to. **Table-level RBAC** restricts specific tables. |
| **Dev vs prod** | Sometimes | Useful if dev logs are huge and low value, so you set a cheaper table plan or a shorter retention. Not needed for access control. |
| **Scale limits** | Rarely | Workspaces have ingestion-rate and query limits, but they're high. Check current limits if you ingest many terabytes a day. |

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

**AetherCorp's decision**, recorded as an ADR:

- **`law-ops-uks`** in UK South, in the Management subscription: platform and workload operational logs for everything outside the EU.
- **`law-ops-weu`** in West Europe: operational logs from EU-hosted workloads, because some application logs contain EU customer identifiers.
- **`law-sec-uks`** in the Security subscription: Microsoft Sentinel, Defender for Cloud continuous export and security event tables, with SOC-only access and longer retention.
- **No per-team workspaces.** Teams get **resource-context access**: an engineer with Reader on the `rg-wms-prod` resource group can query that group's logs, and nothing else. Workspace-based Application Insights resources point at the regional ops workspace.

The fourteen old workspaces become three. Within two months, after DCR transforms remove the duplicated security events, ingestion drops by about **a third** (illustrative), which Sunanda notices before anyone tells her.

Here's what the merge bought in an incident. Before, tracing a failed warehouse order meant querying the app team's workspace for the API error, the platform's workspace for the firewall deny, and a third workspace for the VM's event log, then lining up timestamps by hand. After, it's one KQL query over one workspace with a `join` on time and host, which an on-call engineer can run at 03:00.

> **Boundary check:** resource-context access works only for rows that carry the resource ID of the Azure or Arc resource that sent them. Logs sent by an app directly, or custom tables without that ID, aren't covered, so for those you need table-level RBAC or a different design. And a workspace's region can't be changed later; residency decisions are made once.

**Edge cases and exceptions:**

- **Sentinel on a shared workspace.** Possible, but every table in that workspace is then subject to Sentinel's pricing and the SOC's access model. That's one reason AetherCorp keeps security data in `law-sec-uks`.
- **A team that wants "their own" for privacy.** Ask what data they're protecting from whom. If it's another team, resource-context access does it; if it's the platform admins, a separate workspace doesn't help either, because platform admins can usually grant themselves access to it.

> **Mini-challenge:** The West Europe app team says, "Our logs contain EU customer IDs, so we need our own workspace." Ishwar says, "Use `law-ops-weu`." Who's right?

<details><summary>Answer</summary>

Ishwar. The requirement is **residency** (EU data stays in the EU), not **separation** from other teams. `law-ops-weu` is already in West Europe and already exists for exactly this. The team gets resource-context access to their own logs, and no extra workspace to run, pay for or join against during incidents. A separate workspace would be right only if a different, stricter access or retention rule applied to that data alone.

</details>

> **Watch out!** Log Analytics has several **table plans**: Analytics (full query and alerting), Basic (cheaper ingestion, limited query) and Auxiliary (cheapest, for rarely queried data). Their exact features, query charges and retention rules have changed more than once. Check the current docs before you promise a team "put it in Basic, it's free to query". It isn't.

### Azure Policy: the delivery truck for the baseline

**In plain English:** a DeployIfNotExists policy says "every VM must have X; if it doesn't, deploy X". It turns a checklist into something that happens by itself.

**The everyday analogy:** a council building inspector who, finding a new house with no smoke alarm, doesn't just write a report; she sends an electrician round to fit one. Where the analogy breaks: the inspector visits new and altered houses automatically, but the houses built before the rule only get a visit when you ask for a sweep, which is the remediation task.

How does every VM get AMA, a DCR association, backup and Defender without anyone remembering? **DeployIfNotExists (DINE)** and **Modify** policies, assigned at management-group scope, from [chapter 2](#az-governance-policy).

Remember three facts about how policy evaluates:

1. **DINE and AuditIfNotExists run after the resource provider succeeds.** The VM is created first. Then policy checks whether the related resource (the extension, the DCR association, the backup item) exists. If not, DINE triggers a deployment using the assignment's **managed identity**.
2. **DINE only acts on new or updated resources automatically.** For the 240 VMs that already exist, you must run a **remediation task**. Forgetting this is the most common reason a "deployed" baseline covers half the estate.
3. **The assignment's identity needs the right roles at the right scope.** If the backup DINE identity can read the VM but has no role on the vault's resource group, the deployment fails and the VM stays non-compliant. The policy dashboard says "non-compliant". It doesn't say "your identity is missing a role" unless you look at the remediation task's deployment errors.

Here's the life of one VM against the policy "configure backup on VMs tagged `backup: tier1`":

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

> **AZ-305 exam tip:** if a question asks how to *ensure* every new VM gets monitoring, backup or an extension "with minimal administrative effort", the answer is almost always **Azure Policy with DeployIfNotExists**, assigned at management-group scope, with a **remediation task** for existing resources. "Ask teams to add it to their templates" is the distractor.

**Worked example:** Ishwar assigns the backup policy on a Monday. By Tuesday, the 6 VMs created since are protected. The 23 forgotten VMs are still unprotected, because nothing about them changed. He runs a remediation task: 21 succeed, 2 fail with "vault not found", because they're in Sweden Central, where AetherCorp has no vault. The fix isn't a policy tweak; it's a decision about whether Sweden Central is an approved region at all.

> **Boundary check:** DINE deploys **resources**; it can't make them work. It installs the backup item but can't make the first job succeed, and it installs AMA but can't open the firewall. It also can't stop someone disabling the thing afterwards unless you pair it with deny settings or locks.

**Edge cases and exceptions:**

- **Tags added later.** A VM tagged `backup: tier1` a week after creation is an update, so the policy evaluates it, but give the evaluation cycle time before calling it a failure.
- **Exemptions that never expire.** An exemption without an expiry date becomes a permanent hole. Require an expiry and an owner on every one.

The ALZ accelerators ship a large set of these policies ready to assign, including the Azure Monitor Baseline Alerts (AMBA) initiative for platform alerts such as Service Health, Resource Health and key metric thresholds. Check the current ALZ policy library for exact names: they change between releases.

### Azure Update Manager: assessment, schedules and scopes

**In plain English:** Update Manager checks every machine for missing updates and installs them on a schedule you set, for Azure VMs and Leeds servers alike.

**The everyday analogy:** a council bin-collection calendar organised by street. You don't list every house; you say "Elm Street, second Tuesday", and a house built on Elm Street next year is collected automatically. A dynamic scope is the street; the tag is the address. Where the analogy breaks: bin lorries never knock two houses down at once, but a careless scope can reboot both halves of a cluster together.

Azure Update Manager is the native service for patching Windows and Linux machines in Azure **and** on Arc-enabled servers. It replaced Azure Automation Update Management. It's built from a few control-plane pieces:

- **Periodic assessment.** A setting on each machine (enforceable by policy) that checks for missing updates roughly every 24 hours and reports to Azure Resource Graph. That's the answer to Akhil's question: one Resource Graph query across Azure and Leeds.
- **Maintenance configurations.** ARM resources (`Microsoft.Maintenance/maintenanceConfigurations`) that define a **schedule** (start time, duration, recurrence, time zone), **what to install** (classifications such as Critical and Security, KB or package include and exclude lists) and **reboot behaviour**.
- **Dynamic scopes.** Instead of listing machines, a maintenance configuration can target "all machines in these subscriptions, in these resource groups, in these locations, with these tags". New VMs with the right tag join the schedule automatically.
- **Pre and post events.** Hooks (through Event Grid) to run a runbook or function before and after a window, for example to drain a node from a load balancer and add it back.
- **Hotpatching.** On supported Windows Server editions, some security updates install without a reboot. Which editions and whether Arc-enabled servers qualify have both been changing. Check the current docs.

For Azure VMs, scheduled patching needs the VM's patch orchestration mode set so Update Manager is in charge (the **customer-managed schedules** mode). Check the current docs for the exact property names on Windows and Linux, because getting this wrong means the VM ignores your schedule and patches itself.

**Pricing:** Update Manager is included for Azure VMs. Arc-enabled servers have a per-server charge unless they're covered by certain Defender for Servers plans or other benefits. Check the current pricing page; don't put a number in a business case from memory.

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

Each ring is a maintenance configuration with a dynamic scope on the tag `patch-ring`. Teams choose their ring by setting a tag in their IaC. The platform owns the schedules. Critical out-of-band patches use a one-off **"patch now"** run against the same scopes, so the answer to "how fast can we patch everything?" is a single command, not nine days.

> **Watch out!** Put **both nodes of a cluster in different waves**. A dynamic scope that matches `app: wms, env: prod` will happily reboot both SQL Server nodes in the same window. Use a second tag (`patch-wave: a` or `b`) or zone-based scopes so that redundancy survives patching.

#### Worked example: Akhil's question, asked again in month 10

Another critical vulnerability lands overnight. At 08:40 Akhil asks the same question as in month 8. Payal runs the Resource Graph query from this chapter's CLI section: 412 machines assessed in the last 24 hours, 57 missing the critical update (illustrative figures). She starts a one-off "patch now" run against rings 0 and 1 at 10:00, rings 2a and 2b that evening, and ring 3 the next night, with the app teams told by the existing ring channels. By Thursday morning the count is 2: both Leeds servers whose Arc agents had been offline. The answer took nine minutes instead of nine days, and the two exceptions have names.

> **Boundary check:** Update Manager installs what the machine's update source offers. A Linux server pointed at an internal mirror that stopped syncing reports "nothing missing" with total confidence. It also can't test your app; a patched machine running a broken service is the app team's job to catch, as the RACI says.

**Edge cases and exceptions:**

- **Offline at window time.** An Arc server that's disconnected when its window opens is simply skipped. Alert on disconnected agents before patch week, not after.
- **The window overruns.** Updates that haven't started when the window is nearly over aren't started, so a big cumulative update on a slow server can be postponed month after month. Watch for machines missing the same update twice.
- **Pending reboots.** With `IfRequired`, a reboot that the OS defers can leave a machine "installed, not effective". Report on pending reboots as their own state.

> **Mini-challenge:** A Leeds Linux server has shown "0 missing updates" for three months, yet a scanner finds a known-vulnerable package version on it. Give two likely causes.

<details><summary>Answer</summary>

First, its **update source is stale**: the internal package mirror stopped syncing, so the OS honestly sees nothing newer. Second, **periodic assessment isn't running** on it (not enforced, or the agent is disconnected), so "0" is an old result, not a fresh one. A third possibility is a package installed outside the package manager, which no patch tool sees. Check the assessment timestamp first, then the mirror's last sync.

</details>

### Azure Backup: vaults, policies and the four locks

**In plain English:** a backup vault stores copies of your data and the rules for keeping them. The design problem isn't taking backups; it's making sure nobody, including an attacker with admin rights, can quietly stop or delete them.

**The everyday analogy:** a bank's safe-deposit room. Boxes sit behind a time lock (immutability), deleted boxes go to a holding room for a fortnight before they're destroyed (soft delete), and opening the holding room needs a second key held by a different department (multi-user authorisation). Where the analogy breaks: the bank also keeps a copy of every box in another city (cross-region restore), which no real bank does.

Azure Backup has two vault types:

| Vault | Typical data sources |
|---|---|
| **Recovery Services vault** | Azure VMs, SQL Server and SAP HANA in Azure VMs, Azure Files, on-premises via the MARS agent or MABS |
| **Backup vault** | Azure Disks, Azure Blobs, Azure Database for PostgreSQL, AKS and newer workloads |

Check the current docs for the support matrix, because workloads move between vault types over time.

A **backup policy** lives inside a vault. It sets frequency (daily, or hourly with the Enhanced policy for VMs), retention (daily, weekly, monthly, yearly), and snapshot retention for instant restore. **Policies belong to vaults**, so central governance means a small number of well-designed vaults with a small number of well-named policies, not one vault per team.

Then there are the **four locks** that stop a backup being deleted by an attacker, or by a tired human:

1. **Soft delete.** Deleted backup data is kept for a retention period (14 days by default; configurable) before it's really gone. It can be made "always on" so nobody can turn it off.
2. **Immutable vault.** Prevents operations that would reduce protection, such as shortening retention or deleting recovery points before they expire. Once **locked**, immutability can't be switched off.
3. **Multi-user authorisation (MUA).** Critical operations (turning off soft delete, reducing retention, stopping protection) require approval through a **Resource Guard** in a different subscription, owned by a different team. Even a vault Owner can't do them alone.
4. **Cross-region restore.** On a GRS vault, you can restore in the paired region whenever you need to, not only when Microsoft declares a regional disaster. Combine it with the region thinking in [chapter 7](#az-bcdr).

> 🔗 **Workload deep dive:** how to turn restore tests and failovers into regular game days is in [System Design Ch 11 · DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days).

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

AetherCorp's vault design follows a simple rule: **one vault per region, per environment, per protection tier**, all in a platform-owned `rg-backup-<region>` resource group in each landing-zone subscription. Teams don't create vaults. They tag resources (`backup: tier1`, `tier2`, `none-approved`), and policy does the rest. The `none-approved` value needs an exception ID in another tag, so "no backup" is a decision someone signs, not an accident.

> **Aha!** The Resource Guard is what makes backup governance *central* without making it *slow*. Teams can still restore their own data whenever they like. What they can't do, without a second person from the security team approving, is weaken the protection. That's exactly the line an auditor or a ransomware attacker cares about.

#### Worked example: an attacker with Owner on the subscription

Suppose, in a tabletop exercise, an attacker has phished credentials with Owner on the warehouse subscription. They try, in order:

| Attempt | What stops it |
|---|---|
| Delete the backup items for the SQL Server VM | Soft delete always on: the data stays recoverable for the retention period |
| Turn soft delete off | It's set to always on, and the change needs MUA approval through the Resource Guard |
| Cut retention from 35 days to 1 | Locked immutability forbids reducing retention; MUA also protects it |
| Approve their own MUA request | The Resource Guard lives in the Security subscription, where this account has no role |
| Delete the whole vault | A vault with protected or soft-deleted items can't be deleted |

Each layer covers a hole in the one before. Akhil's team runs this table as a game day once a year.

> **Boundary check:** backup protects against **loss**, not against **downtime**. Restoring 40 VMs one by one is slow and unordered, which is why a 1-hour RTO needs Site Recovery, not backup. And a perfect backup of encrypted ransomware output is still useless; restore tests must check that the restored data is good, not just that a job succeeded.

**Edge cases and exceptions:**

- **Redundancy is decided early.** A vault's storage redundancy generally can't be changed once items are protected in it. Choose GRS for tier 1 before the first backup; check the current docs for exceptions.
- **Locking is permanent.** A locked immutable vault can't be unlocked, and its retention can't be shortened, even when legal later asks for a shorter period. Lock only after sign-off, as the chapter says.
- **Soft-deleted data isn't free.** Data held in soft delete may still be charged for part of its retention period; check the current pricing before choosing a long soft-delete period.

> **Mini-challenge:** A team tags a new VM `backup: none-approved` with no exception ID tag, to "sort out later". What should happen, and which part of the baseline makes it happen?

<details><summary>Answer</summary>

The VM should be **refused or flagged**, not silently left unprotected. A deny (or audit, then deny) policy requires an `exception-id` tag whenever `backup` is `none-approved`, so the deployment fails with a clear message. If the team genuinely needs no backup, they get an exception ID through the agreed process, which records who signed it and when it expires. "No backup" stays possible, but only as a decision with a name on it.

</details>

Microsoft's single view across vaults and regions has been renamed more than once (Backup center, then a broader business continuity centre). Check the current portal naming, but the capability is the same: one place to see what's protected, what isn't, and which jobs failed.

### Azure Arc: bringing Leeds into ARM

**In plain English:** Azure Arc gives a server or cluster outside Azure an identity in Azure, so Azure's management tools can see it and manage it where it stands.

Here's the key idea of this chapter. Azure Policy, RBAC, tags, Defender, Update Manager and Azure Monitor all work on **ARM resources**. So if you can give a Leeds server an ARM resource ID, all of those tools reach it.

That's what **Azure Arc** does. It installs an agent on the machine (or in the cluster) that **projects** it into Azure as a resource:

- An Arc-enabled server becomes `Microsoft.HybridCompute/machines`.
- An Arc-enabled Kubernetes cluster becomes `Microsoft.Kubernetes/connectedClusters`.

> **Analogy:** Arc is an **embassy**. The building (the server) stays on its own soil in Leeds, and AetherCorp's own staff still run it. But it's registered with Azure, it carries an Azure passport (a resource ID and a managed identity), and Azure's rules (policy, RBAC, Defender) apply to it. Azure doesn't run the building. It just gets to inspect it and send it instructions. Where the analogy breaks: an embassy can't be closed by the host country's caretaker, but a local administrator on the server can stop or disconnect the agent, and Azure only notices that it went quiet.

**What's in the agent?** The **Azure Connected Machine agent** (`azcmagent`) runs a few services on the server:

- the **Hybrid Instance Metadata Service (HIMDS)**, which gives the machine a managed identity, like IMDS on an Azure VM;
- the **guest configuration** service, which evaluates Azure Policy machine-configuration rules inside the OS;
- the **extension manager**, which installs and updates VM extensions such as Azure Monitor Agent, the Defender for Endpoint integration and custom scripts.

It talks to Azure **outbound only, over TCP 443**. Nothing in Azure connects *in* to the server. Traffic can go over the internet, through a proxy, over ExpressRoute with **Azure Arc Private Link Scope** (private endpoints for the Arc services), or through the newer **Arc gateway**, which reduces the number of endpoints you must allow. Check the current docs for which services support private link and the gateway; the lists have been growing.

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

The onboarding service principal only needs the **Azure Connected Machine Onboarding** role on the target resource group. After onboarding, the machine authenticates with its own identity and the onboarding secret isn't needed again. Ishwar stores the onboarding credential in Key Vault, rotates it after each wave, and scopes it to one resource group per Leeds site. Better still, use an onboarding method that avoids long-lived secrets where your tooling supports it; check the current onboarding options.

**What Arc gives AetherCorp for the Leeds servers:**

| Capability | How it reaches Leeds | Notes |
|---|---|---|
| **Azure Policy** | Machine configuration (guest configuration) evaluates OS settings; ARM-level policy evaluates tags, location, extensions | The auditor's dashboard now includes Leeds |
| **Azure Monitor** | AMA extension plus the same DCRs as Azure VMs | One workspace, one query language |
| **Update Manager** | Same maintenance configurations and dynamic scopes | Per-server charge for Arc; check current pricing and Defender-plan inclusions |
| **Defender for Servers** | Enabled per subscription; Arc machines in that subscription are covered | Same secure score and recommendations as Azure VMs |
| **RBAC** | Azure roles on the Arc resource, for example who can run commands or install extensions | Separate from local admin rights inside the OS |
| **Inventory and tags** | Resource Graph queries across Azure and Arc | Finally one inventory |
| **Extended Security Updates** | Windows Server 2012 and 2012 R2 ESUs can be bought and delivered through Arc | Check the current ESU terms and dates |

**And for the two Leeds Kubernetes clusters**, Arc-enabled Kubernetes deploys agents into an `azure-arc` namespace. They connect outbound to Azure and enable **cluster extensions**:

- **Azure Policy for Kubernetes** (a Gatekeeper-based admission controller), so the same Kubernetes policies apply in Leeds and on AKS;
- **Flux GitOps** (`microsoft.flux`), GA and long-standing, so cluster configuration comes from Git;
- **Container insights** for monitoring through AMA;
- **Defender for Containers** sensor for runtime threat detection (billed per worker-node vCore; check current pricing);
- **Azure Kubernetes Fleet Manager** membership: Arc-enabled member clusters went GA in June 2026, so the Leeds clusters can join the same fleet as AKS for update orchestration.

An Argo CD extension also exists for AKS and Arc-enabled Kubernetes; its GA status was unclear at the time of writing, so check the current docs before standardising on it. Deep Kubernetes design is covered in the [Kubernetes and AKS track](#k8s-story).

#### Worked example: onboarding wave 1 in Leeds

Ishwar's first wave is 30 test and staging servers. The existing configuration tool runs `azcmagent check`, then `azcmagent connect`. Twenty-seven appear in `rg-arc-leeds-servers` within an hour, tagged `patch-ring: ring1`. Within the next policy cycle, DINE installs AMA, associates the platform DCR, enables periodic assessment and turns on Defender for Servers coverage. Three servers fail the endpoint check: they sit in a network segment the proxy rule doesn't cover. Madhuri fixes the rule, and they join the next afternoon. The auditor's dashboard now shows 27, then 30, Leeds machines alongside the Azure VMs.

> **Boundary check:** Arc is a management channel, not a security boundary. It can't stop a local administrator changing the OS, and machine configuration mostly **reports** drift rather than preventing it. Arc gives the auditor a view of Leeds; it doesn't make Leeds as controlled as a locked-down Azure subscription.

**Edge cases and exceptions:**

- **Extensions you didn't intend.** Anyone with the right Azure role can push an extension, such as a custom script, to every Arc server, which is effectively remote code execution. Restrict those roles, and use the agent's local extension allowlist on sensitive servers (check the current `azcmagent config` options).
- **Long disconnections.** A machine that stays disconnected past the documented period goes "Expired" and must be reconnected. Alert on disconnected status after hours, not weeks.

> **Mini-challenge:** Akhil asks, "If a Leeds administrator stops the Arc agent, can they hide a non-compliant server from the auditor?" What's the honest answer, and what do you put in place?

<details><summary>Answer</summary>

Partly yes: a stopped agent can't report new compliance results or receive new configuration, so the last-known state goes stale. But the resource doesn't vanish; its status turns **Disconnected**, which is itself evidence. Put an alert on disconnected Arc machines, treat "disconnected for more than a few hours" as a security event in the RACI, and restrict who holds local admin on in-scope servers. The auditor's question becomes "show me every disconnected period and what you did about it", which you can answer.

</details>

> **Watch out!** Arc doesn't **migrate** anything and doesn't **run** anything. The servers still run on Leeds hardware, with Leeds power, Leeds backups and Leeds people. Arc gives you a **single control plane** over them. If someone in a design review says "we'll move Leeds to Azure with Arc", they've confused it with Azure Catalyst (formerly Azure Migrate).

### Defender for Cloud at the platform level

**In plain English:** Defender for Cloud does two jobs: it grades how securely things are set up (posture), and it watches running resources for attacks (protection plans, paid per resource).

**The everyday analogy:** a building inspector's report card for every floor, plus security guards you hire per floor. The report card is cheap and tells you which doors are unlocked; the guards cost money and catch someone actually breaking in. Where the analogy breaks: the guards don't lock the doors for you, and neither does Defender; fixing findings is still somebody's job.

Defender for Cloud has two layers:

1. **Cloud security posture management (CSPM).** The free **foundational CSPM** gives secure score and recommendations based on the Microsoft cloud security benchmark for every subscription. The paid **Defender CSPM** plan adds attack-path analysis, agentless scanning, data-aware posture and governance features. The CIEM capability from the retired Entra Permissions Management now lives in Defender for Cloud too.
2. **Workload protection plans.** Per resource type: Defender for Servers (Plan 1 or 2), Containers, Storage, SQL, Key Vault, App Service, Resource Manager, APIs and more. Each is turned on **per subscription** and billed per protected resource. Check the current pricing page for every plan.

The platform decision is **which plans are mandatory everywhere** and which are a team's choice. AetherCorp's ADR:

| Plan | Decision | Why |
|---|---|---|
| Foundational CSPM | Everywhere, free | Secure score is the shared language between Akhil and every team |
| Defender CSPM | Everywhere | Attack paths across subscriptions are only useful if every subscription is in |
| Defender for Servers Plan 2 | All prod and Leeds via Arc | Endpoint detection, vulnerability assessment and file integrity monitoring. Check which Update Manager and other benefits it includes |
| Defender for Containers | Every AKS cluster and both Leeds clusters | Runtime threats and image scanning |
| Defender for Storage, SQL, Key Vault, Resource Manager | Prod subscriptions | Cheap relative to the risk they cover |
| Defender for App Service, APIs | Team choice, platform-recommended | Depends on the workload |

All of it is enabled by **policy** at the Landing Zones and Platform management groups (the ALZ library ships initiatives for this), with **continuous export** of alerts and recommendations to `law-sec-uks`, where Sentinel picks them up. Akhil's team owns the security workspace. Deeper detection and response design is covered in the [Security and Identity track](#sec-story).

**Worked example:** the build team runs a pool of short-lived build agent VMs, about 400 created and destroyed each day. Defender for Servers Plan 2 is billed per protected server per hour, so the cost follows the churn. Akhil and Sunanda compare it with the risk: the agents hold no customer data but do hold signing credentials. The decision is Plan 1 for the build pool, Plan 2 everywhere else, written as a documented per-resource exclusion with an owner and a review date.

> **Boundary check:** a high secure score isn't compliance, and an alert isn't a response. Defender tells you what's wrong and what's happening; the RACI decides who acts, and the controls in the rest of this chapter decide how much damage an attacker can do before they do.

**Edge cases and exceptions:**

- **New subscriptions start bare.** A subscription vended after the plans were set by hand has no plans at all. That's why the platform sets them by policy at management-group scope.
- **Leeds machines need the agent connected.** Arc servers are covered only while connected; a disconnected server quietly drops out of detection as well as patching.

> 🔗 **Workload deep dive:** the service-level half of the same story (managed identities, Key Vault and getting data stores off the internet) is in [Services Ch 10 · Step 9: guardrails at scale with governance](#services-security/h-step-9-guardrails-at-scale-with-governance).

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

### When to use it

Build a platform operations baseline when any of these are true:

- **More than a handful of teams run VMs or clusters.** At two teams, a shared wiki page works. At ten, you get four patching methods and fourteen workspaces.
- **You face an audit or customer assurance questionnaire** (ISO 27001, SOC 2, PCI DSS, a supplier-security review) that asks for *evidence* of patching, backup and configuration baselines across the whole estate.
- **You have an RPO or RTO in a contract.** If a customer contract says 35 days of retention and a 4-hour restore, "teams configure their own backup" is a breach waiting to be discovered.
- **You run anything outside Azure** that is in scope for the same controls. Leeds is AetherCorp's case. Other clouds and edge sites are others. That's the trigger for Arc.

### When NOT to use it (or not yet)

- **Don't Arc-enable servers you're about to migrate next month.** If a server is in the wave-2 migration plan and will be an Azure VM in four weeks, onboarding it to Arc first is busywork. Exception: if you need Arc to buy Windows Server 2012 ESUs or to see it in an inventory for the migration itself.
- **Don't build per-team workspaces "for autonomy".** Autonomy comes from resource-context access and team-owned DCRs, not from separate stores that break cross-team queries during an incident.
- **Don't force Defender plans that protect nothing.** Defender for App Service in a subscription with no App Service plans costs nothing, but Defender for Servers Plan 2 on 400 short-lived build agents might cost more than it's worth. Use exclusions deliberately and write them down.
- **Don't centralise application alerts.** The platform owns alerts about the *platform* (a firewall's health, an ExpressRoute circuit, a vault's failed jobs, Service Health). Alerts about the *app* (error rate, latency, queue depth) belong to the team that can fix it. A central NOC that receives every app alert becomes a forwarding service with a 20-minute delay. The app's own health signals are a design pattern in their own right: see [Design Patterns Ch 12 · Health Endpoint Monitoring](#dp-ops-security/h-pattern-health-endpoint-monitoring).
- **Don't use Arc for a two-server branch office** you're planning to close. Use it where there's a long-lived estate that needs the same governance.

### Hard boundaries, quotas and limits

Check current limits for every number in this section. Those that matter for design:

| Boundary | What bites you | What to do |
|---|---|---|
| **Policy evaluation is not instant** | A new resource is evaluated shortly after creation; a full compliance scan runs on a cycle (roughly daily) or on demand. DINE remediation for existing resources needs a remediation task. | Run `az policy state trigger-scan` after big changes. Schedule remediation tasks in the pipeline after each assignment change. |
| **DINE identity roles** | The assignment's managed identity needs roles on every scope it deploys into, including the vault's resource group or the workspace's subscription. | Grant roles in the same IaC module as the assignment. Alert on failed remediation deployments. |
| **One workspace, one region** | A workspace can't span regions. Cross-region ingestion is allowed technically but may break residency rules and adds data transfer cost. | Pick workspace regions to match residency, not convenience. |
| **Table plans and retention** | Analytics, Basic and Auxiliary differ in query features, alerting support, query charges and retention. Rules have changed. | Decide plans per table in IaC, review twice a year. |
| **AMA and DCR coverage** | Some legacy data sources and solutions took time to move from the old agent to AMA. | Check the current migration status for each solution you rely on before declaring the old agent gone. |
| **Update Manager orchestration mode** | An Azure VM not set to the customer-managed-schedule patch mode won't follow your maintenance configuration. | Enforce the patch mode with a Modify or DINE policy. |
| **Maintenance window duration** | A window has a maximum length, and patching that overruns stops starting new updates. | Size windows realistically. Split big estates into waves. |
| **Backup vault scope** | A Recovery Services vault protects VMs in its own region. Policies live inside a vault. | One vault per region per tier. Don't promise "one vault for everything". |
| **Immutable vault lock** | Once locked, immutability can't be disabled, and retention can't be reduced. | Lock prod tier-1 vaults only after the retention policy has been agreed with legal and finance. |
| **Arc agent cloning** | A VM image or template that already has a *connected* Connected Machine agent produces clones that share an identity. | Install the agent in the image if you like, but connect it on first boot, never before capture. |
| **Arc connectivity** | Agents need outbound 443 to a list of Azure endpoints. Disconnected machines go "Expired" after a period and can't receive new configuration. | Use Arc Private Link Scope or the Arc gateway over ExpressRoute, allow endpoints in the Leeds proxy, and alert on agent status. |
| **Defender plan scope** | Plans are enabled per subscription (with some per-resource options for Servers). | Enable by policy at management group; use per-resource exclusions sparingly and visibly. |

### Mapping to the Well-Architected pillars

| Decision | Reliability | Security | Cost Optimization | Operational Excellence | Performance Efficiency |
|---|---|---|---|---|---|
| Few workspaces, resource-context access | Faster cross-team incident queries | Access follows resource RBAC | Fewer duplicate ingests, commitment tiers possible | One place to look | Queries don't fan out across 14 workspaces |
| DCR transforms at ingestion | n/a | Drop sensitive fields before storage | Biggest single log-cost lever | Collection is code-reviewed | Smaller tables, faster queries |
| Update Manager rings by tag | Redundant nodes never patch together | Critical patches measured in hours, not days | Included for Azure VMs; Arc has a fee | Same process for Azure and Leeds | n/a |
| Backup by policy with Resource Guard | RPO and retention guaranteed | Ransomware can't delete backups | Tiered retention avoids over-keeping | No more click-to-protect | n/a |
| Arc for Leeds | One view of hybrid failures | Same policy, Defender and RBAC everywhere | Per-server fees for some services | One inventory, one patch process | n/a |
| Defender plans by policy | Detects threats that become outages | Posture and threat detection by default | Plans cost per resource; scope consciously | Secure score as a shared KPI | n/a |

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

**In plain English:** a RACI is a table that says, for each job, who does it, who answers for it, who's asked first and who's told after. It removes the gap where everyone assumes someone else has it.

**The everyday analogy:** planning a wedding. Lots of people help with the cake, but exactly one person answers for it turning up on the day. If nobody is that person, the cake arrives on the wrong day and everyone is sure they mentioned it to someone.

The deepest cause of the month-8 week wasn't a missing feature. It was that "operations" belonged to everyone and therefore to no one. The fix is a **RACI** that Jitendra signs and that lives next to the landing-zone code.

The rule behind it is the same split as the rest of the landing zone: **the platform team owns the paved road and the guardrails; app teams own what they build on it.**

- **R**esponsible: does the work.
- **A**ccountable: owns the outcome and signs it off. Exactly one per row.
- **C**onsulted: asked before a decision.
- **I**nformed: told after.

| Activity | Platform team (Ishwar) | Network (Madhuri) | Security (Akhil) | Operations and SRE (Payal) | App team | Finance (Sunanda) |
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

> **Aha!** Notice that **Payal is accountable for patching and backup outcomes**, but **app teams are responsible for choosing a ring and testing their app**. That split is what makes the 9-day question a 9-minute query. The platform can patch everything; only the app team knows whether their app still works afterwards.

> **Boundary check:** a RACI on a wiki changes nothing at 02:00. It only works when it's wired into alert routing, on-call rotas and access rights, so the person marked **R** actually gets the page and has the permissions to act. Review it whenever a team or service is created or retired.

> **Mini-challenge:** A Defender for SQL alert fires at 02:00 on the order database owned by the logistics team. Using the RACI, who gets paged, and who decides whether to isolate the server?

<details><summary>Answer</summary>

The logistics app team is **Responsible** for responding to Defender alerts on their own resources, so their on-call engineer is paged. Akhil's security team is **Accountable**, so a security on-call is paged at the same time and has the authority to decide on isolation if the threat is real. Payal's operations team is **Consulted** because isolating a production database is an availability event. Nobody pages the platform team unless the investigation shows the platform itself (the firewall, the hub, policy) is involved.

</details>

## AZ-305 decision matrix

### Monitoring

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Collect Windows events and performance counters from 500 VMs with the least administrative effort" | **Azure Monitor Agent + DCRs**, deployed and associated by **DINE policy** | The legacy Log Analytics agent is retired. Manual extension installs don't scale and drift. |
| "Teams must only see logs for their own resources" | **One workspace with resource-context access** (and table-level RBAC if needed) | Per-team workspaces work but break cross-team queries and duplicate shared data. |
| "Logs with EU personal data must stay in the EU" | **A workspace in an EU region** for those sources | A single UK workspace breaks residency. A workspace can't span regions. |
| "Reduce log ingestion cost without losing security detections" | **DCR ingestion-time transforms** plus the right **table plan** per table | Shortening retention doesn't reduce ingestion, which is the main charge. |
| "Notify the platform team when Azure has an incident in UK South" | **Service Health alert** with an action group | Resource metrics alerts don't see platform-wide incidents. |
| "Detect and investigate threats across Azure and on-premises" | **Microsoft Sentinel** on a security workspace, fed by Defender for Cloud and AMA | Azure Monitor alerts alone have no detection content, incidents or SOAR. |

### Patching

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Patch Azure VMs and on-premises servers with one tool and one schedule" | **Azure Update Manager** with **Arc-enabled servers** | Automation Update Management is retired. WSUS doesn't cover Linux or Azure. |
| "New VMs should automatically join the right patch schedule" | **Maintenance configuration with a dynamic scope** on tags | Static machine lists miss every VM created after the list was written. |
| "Report missing updates across the estate daily" | **Periodic assessment** enforced by policy, queried with **Azure Resource Graph** | Ad hoc scans give a point-in-time answer only. |
| "Two nodes of a cluster must never reboot together" | **Separate maintenance configurations or waves** per node role or zone | One dynamic scope on the app tag reboots both. |
| "Avoid reboots for monthly security updates where possible" | **Hotpatching** on supported editions (check current support) | Standard patching reboots for most cumulative updates. |

### Backup

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Every production VM must be backed up automatically" | **Built-in Azure Policy for VM backup** (DINE, by tag or by location) to platform vaults | Templates per team forget it, as AetherCorp learnt. |
| "Backups must survive a compromised administrator account" | **Soft delete always on + immutable vault + MUA with a Resource Guard** in another subscription | Soft delete alone can be switched off by a vault Owner unless it's "always on". |
| "Restore VMs in the secondary region at any time" | **GRS vault with cross-region restore** | LRS or ZRS vaults have no secondary copy. ASR is for replication and failover, not long-term retention. |
| "Recover a whole application in another region within 1 hour" | **Azure Site Recovery** with recovery plans (see [chapter 7](#az-bcdr)) | Backup restore of many VMs is too slow and unordered for a 1-hour RTO. |
| "Hourly VM backups" | **Enhanced backup policy** | The standard VM policy is daily. |

### Hybrid and security

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Apply Azure Policy and RBAC to on-premises servers" | **Azure Arc-enabled servers** | Azure Policy can only see ARM resources. |
| "Apply the same Kubernetes policies and GitOps to AKS and on-premises clusters" | **Arc-enabled Kubernetes** with the Azure Policy and Flux extensions | Separate tooling per cluster means two sets of rules. |
| "On-premises servers must reach Azure management services without the internet" | **Arc Private Link Scope** over ExpressRoute or VPN (check which services support it) | Public endpoints violate the requirement; a proxy alone still uses the internet. |
| "Move on-premises servers to Azure" | **Azure Catalyst**, not Arc | Arc manages servers where they are. It doesn't move them. |
| "Show security posture for every subscription at no extra cost" | **Foundational CSPM** in Defender for Cloud | Defender CSPM adds attack paths and more, but it's a paid plan. |
| "Turn on Defender for Servers for every current and future subscription" | **Azure Policy at management-group scope** that sets the Defender pricing tier | Enabling it per subscription by hand misses new subscriptions from the vending machine. |
| "Buy Extended Security Updates for Windows Server 2012 servers that stay on-premises" | **ESUs enabled by Azure Arc** (check current terms) | Without Arc, ESUs come through older volume-licensing routes. |

> **AZ-305 exam tip:** AZ-305 loves the phrase **"minimise administrative effort"**. In operations questions it nearly always points to *policy at management-group scope*, *dynamic scopes*, *AMA with DCRs* and *Arc for anything outside Azure*. If an answer involves a person running a script on each server, it's the distractor.

## Infrastructure as code

Everything in this chapter is a control-plane resource, so everything is code. Ishwar's rule from [chapter 6](#az-iac) holds: **no operations setting is configured in the portal**. The baseline lives in the platform repository, deployed as a deployment stack at the Platform and Landing Zones management groups, with deny settings so that nobody can quietly delete a DCR or a Resource Guard.

All property names and API versions below are **shape only. Check the current API version** and the current provider docs before you copy them.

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

The DCR is associated with machines by policy, not here. The ALZ policy library includes initiatives that install AMA and associate a DCR for VMs, scale sets and Arc-enabled servers. You pass `dcrId` as a parameter to that assignment.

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

> **Watch out!** AzureRM **5.0** (GA in July 2026) no longer auto-registers resource providers by default. A fresh subscription from the vending machine may not have `Microsoft.Maintenance`, `Microsoft.HybridCompute` or `Microsoft.Insights` registered. Register them explicitly in the subscription-vending module, or the first `apply` fails in a confusing way. The parameter name `dcrResourceId` above is illustrative: every initiative names its parameters differently, so read the definition.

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

The second module is a **dynamic scope**. It matches Azure VMs *and* Arc-enabled servers by tag, so a Leeds server tagged `patch-ring: ring3` joins the same schedule as an Azure VM.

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

The vault's link to the **Resource Guard** (for multi-user authorisation) is a separate resource that the security team approves. Check the current provider for the resource that represents it, and keep the Resource Guard itself in the Security subscription, managed by Akhil's team's pipeline, not Ishwar's.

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

# --- The one query Akhil wanted: machines missing critical or security updates ---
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

> **Try this yourself:** in a sandbox subscription, create one VM *without* backup, then assign the built-in "configure backup by tag" policy with a test vault. Tag the VM. Watch the compliance state: it stays non-compliant until you run a remediation task. Now remove the role assignment from the policy's identity and try again. Read the failed deployment in the remediation task. That error message is the one you'll see in production at 2 a.m.

> **Mini-challenge:** In the Terraform backup module above, the policy assignment and its roles deploy cleanly, but the 23 old VMs stay unprotected for a week. What's missing from that module, compared with the monitoring module before it?

<details><summary>Answer</summary>

A **remediation**. The monitoring module ends with `azurerm_management_group_policy_remediation`; the backup module doesn't, so DINE only acts on VMs created or updated after the assignment. The CLI section runs `az policy remediation create` by hand, which works once but isn't repeatable. Add a remediation resource for `vm_backup_tier1` to the module, and alert on failed remediation deployments, as the war story below says.

</details>

### Guardrails checklist

- [ ] **Three workspaces by purpose**, not by team: regional operations workspaces and one security workspace. New workspaces need an ADR.
- [ ] **Resource-context access** is on for every workspace; no team gets workspace-wide Reader by default.
- [ ] **AMA and the platform DCR** are deployed by DINE policy at the Landing Zones and Platform management groups, with remediation tasks run after every assignment change.
- [ ] **DCR transforms** drop known-noisy events; table plans are set per table in IaC and reviewed twice a year.
- [ ] **Platform alerts** (Service Health, Resource Health, firewall, gateways, vault job failures) come from the baseline alerts initiative and route to Payal's on-call. App alerts route to app teams.
- [ ] **Periodic assessment** is enforced on every Azure VM and Arc-enabled server.
- [ ] **Every VM and Arc server has a `patch-ring` tag** enforced by policy; redundant nodes are in different waves.
- [ ] **Critical out-of-band patching** is a rehearsed runbook, tested every quarter.
- [ ] **Every production VM has a `backup` tag**; `none-approved` requires an exception ID.
- [ ] **Vaults**: one per region per environment per tier; soft delete always on; immutability locked on prod tier 1 after retention sign-off; MUA with a Resource Guard owned by security.
- [ ] **Restore tests** run every quarter on a random tier-1 system, recorded with timings.
- [ ] **Every Leeds server and cluster is Arc-enabled**, connected through Private Link Scope or the Arc gateway over ExpressRoute, with an alert on disconnected agents.
- [ ] **Golden images never contain a connected Arc agent.**
- [ ] **Defender plans** are set by policy at management-group scope; exclusions are documented with an owner and an expiry.
- [ ] **The RACI** is signed by the CIO and stored beside the platform code.
- [ ] **One compliance query** answers "what's unpatched, unprotected or non-compliant, anywhere?" and runs on a dashboard.

## War stories

> **War story:** *The DINE policy that never did anything.* A retailer assigned the built-in VM backup policy at the landing-zone management group and reported "100% of new VMs backed up by policy" to its board. Six weeks later, a restore request found nothing. The policy's managed identity had **Backup Contributor on the management group but no role on the vault's resource group**, which sat in a separate platform subscription outside that management group. Every DINE deployment had failed with an authorisation error. The compliance dashboard showed "non-compliant" for every VM, but nobody was watching non-compliance, only assignment status. **Lesson:** a policy assignment is not a control until you've watched it remediate one real resource. Alert on failed remediation deployments, and put the roles in the same module as the assignment.

> **War story:** *Forty servers, one identity.* A manufacturing firm installed and **connected** the Arc agent in its Windows golden image to "save time". Every server built from the image claimed the same Arc resource. In the portal, one machine's name flickered between forty hostnames, heartbeats came from everywhere, and extensions installed on whichever server checked in last. Policy compliance was meaningless. **Lesson:** install the agent in the image if you like, but run `azcmagent connect` on first boot. If a connected machine is ever cloned, disconnect and reconnect the clone so it gets its own identity.

> **War story:** *Both nodes, same Tuesday.* AetherCorp's own near miss. In the first month of Update Manager, Payal's ring-3 dynamic scope matched `app: wms, env: prod`. Both nodes of the Leeds SQL Server Always On cluster were in it. The window started at 22:00; both nodes installed a cumulative update and rebooted within four minutes of each other. The warehouse system was down for eleven minutes during the night shift. **Lesson:** every redundant pair needs a second tag (`patch-wave`), and a pre-event that checks the partner node is healthy before the window starts. Payal added both the next morning, and the post-incident review was blameless: the platform had made the wrong thing easy.

## Interview corner

**Q: A company has 600 Azure VMs and 250 on-premises servers. They want one patching process, one compliance dashboard and minimal administrative effort. What do you propose?**
Arc-enable the on-premises servers so they become ARM resources. Use **Azure Update Manager** with **maintenance configurations** and **dynamic scopes** on a `patch-ring` tag that covers both `Microsoft.Compute/virtualMachines` and `Microsoft.HybridCompute/machines`. Enforce periodic assessment and the tag with Azure Policy at management-group scope. Report from Azure Resource Graph. Mention the Arc per-server fee for Update Manager and check whether Defender for Servers covers it. Practise more scenarios like this in [Tier 3](#az-interview-tier3).

**Q: Should every application team get its own Log Analytics workspace?**
Usually not. Use as few workspaces as possible: split by **data residency** and by **security operations**, not by team. Give teams **resource-context access** so they only see logs for resources they can read, and table-level RBAC where needed. Per-team workspaces duplicate shared data, break cross-team incident queries and make commitment tiers harder to use. The basics are in [Tier 1](#az-interview-tier1).

**Q: How do you stop an attacker with Owner on a subscription from deleting all your backups?**
Turn soft delete to **always on**, enable and **lock immutability** on the vault, and require **multi-user authorisation** through a **Resource Guard** in a different subscription owned by a different team. Keep a GRS vault with cross-region restore for tier 1. Restore-test every quarter. See also the policy questions in [Tier 2](#az-interview-tier2).

**Q: What's the difference between Azure Arc and Azure Catalyst (formerly Azure Migrate)?**
Arc **manages servers where they are**: it projects them into ARM for policy, RBAC, monitoring, patching and Defender. Migrate **moves** servers to Azure: discovery, assessment, replication and cut-over. You often use both: Arc for the estate that stays, Migrate for the waves that move, and sometimes Arc first so you have an inventory before migration.

**Q: Who owns an alert that fires because a VM's disk is full?**
It depends on whose disk. A platform-owned VM (a jump host, a DNS forwarder) belongs to the platform on-call. An application VM belongs to the app team that built it. The platform owns the *baseline alert rule* and the routing; the app team owns the *response*. That's exactly what the RACI is for. More on alert design will come in the [Observability and SRE track](#sre-story); the agent-assisted on-call model is in [Agentic SDLC Ch 7](#agentic-deploy-sre/h-part-3-the-on-call-sre-agent).

## Check your understanding

**1. A DCR is associated with a Leeds server, but no data arrives. Which plane do you check, and where first?**

<details><summary>Answer</summary>

The data plane: the agent's heartbeat and logs on the machine, then network reachability (proxy, firewall, private endpoint DNS). The control plane already says the instructions exist.

</details>

**2. Why does filtering with a DCR transform save more than shortening retention?**

<details><summary>Answer</summary>

Ingestion is the main charge. A transform stops data before it's ingested; shorter retention only deletes data you've already paid to ingest.

</details>

**3. You assign a DINE backup policy. Which VMs are protected the next day without further action?**

<details><summary>Answer</summary>

Only VMs created or updated after the assignment (and only if the policy's identity has the right roles). Existing VMs need a remediation task.

</details>

**4. What happens if one dynamic scope matches both nodes of a SQL Server cluster?**

<details><summary>Answer</summary>

Both nodes can patch and reboot in the same window, and the service goes down. Put redundant nodes in different waves with a second tag or zone-based scopes.

</details>

**5. An attacker has Owner on a subscription. Which combination stops them destroying backups?**

<details><summary>Answer</summary>

Soft delete always on, a locked immutable vault, and multi-user authorisation through a Resource Guard in another subscription owned by another team.

</details>

**6. "Move the Leeds servers to Azure with Arc." What's wrong with that sentence?**

<details><summary>Answer</summary>

Arc manages servers where they are; it moves nothing. Moving them is Azure Catalyst. Arc may still help first, by giving you an inventory and governance before the move.

</details>

## Key takeaways

- **The landing zone isn't finished until operations is a product.** Monitoring, patching, backup and posture must be on by default, delivered by the platform, and provable with a query.
- **Fewest workspaces that respect residency and security separation.** Use resource-context access for team isolation, and DCR transforms for cost.
- **AMA plus DCRs, deployed by policy, is the monitoring baseline.** The old agent and Automation Update Management are retired.
- **Azure Update Manager with dynamic scopes** turns patching into tags. Keep redundant nodes in different waves.
- **Backup governance is vault design plus policy plus four locks**: soft delete, immutability, multi-user authorisation and cross-region restore.
- **Every manual habit you automate away must be replaced by a rule**, or your pipelines quietly delete controls.
- **Azure Arc extends the Azure control plane to Leeds.** It doesn't move or run anything; it makes policy, RBAC, Defender, monitoring and patching reach machines outside Azure.
- **Defender for Cloud is set by policy at management-group scope**, with foundational CSPM everywhere and paid plans chosen deliberately.
- **A RACI signed by the CIO** removes "I thought you did that" from post-incident reviews.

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
