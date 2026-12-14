---
title: Chapter 7 · Governance as code, compliance and technical debt
track: Enterprise Architecture
date: 2026-12-02
summary: A SOC 2 audit, a PCI scope surprise and a public storage account full of claim documents pushed NexaCorp from manual checklists to governance as code, with landing zones, Azure Policy in a pipeline, one control mapped to many frameworks, time-boxed exceptions, and a technical debt register that finally put the interest on the table.
---

## In short

**Governance** is how an organisation makes sure the things that must be true (data isn't public, card numbers aren't logged, old runtimes get upgraded) **stay** true while 22 teams ship every day. Most companies do it with **checklists and review meetings**. Checklists are slow for teams and weak for auditors, because they prove what someone **said** at one moment, not what was true all year.

> **Related tracks:** [Azure Infrastructure: Ch 2 · Governance as code: Azure Policy, RBAC and deployment stacks](#az-governance-policy); [LLMOps and AI Evaluation: Ch 10 · Enterprise AI governance, compliance and auditability](#llmops-governance).

**Governance as code** turns the rules into automated **guardrails**:

- **Azure Landing Zones** give every workload a pre-built, compliant home inside a **management-group hierarchy**.
- **Azure Policy** audits, denies, fixes or deploys settings automatically, and is managed like any other code, in a repository with a pipeline.
- **Defender for Cloud** shows continuous compliance against standards such as PCI DSS and ISO 27001.
- An **exceptions process** with expiry dates handles the cases where a rule doesn't fit.

The same chapter tackles the other thing nobody owns: **technical debt**. You'll learn Fowler's **debt quadrant**, a **debt register** that records the **interest** each item costs, capacity rules that keep paydown going, and a **risk register** that lets executives decide which risks to accept, on purpose and in writing.

> **Aha!** A checklist asks people to remember the rule. A guardrail makes the rule impossible to forget. Your job as an architect is to move as many rules as possible from the first kind to the second, and to leave the rest to human judgement.

## The organisational crisis

### Month 6, Tuesday 09:30: the auditor's first question

The audit room is the big one on the fourth floor. Someone has unplugged the good coffee machine to free a socket for the auditors' laptops. Jagdish has printed his control spreadsheet in colour and fanned it across the table like a winning hand. Everyone knows what rides on the next fortnight: no clean report, no insurer contract, and it's the biggest distribution deal NexaCorp has ever been offered.

NexaCorp's first **SOC 2 Type II** audit starts this week. A large insurer that wants to distribute NexaCorp's SMB policies has made the report a condition of the contract. The observation period is the last six months.

**Jagdish Naidu**, the CISO, has prepared for weeks. There's a 140-row control spreadsheet. There's a "cloud security checklist" in the wiki that every team is supposed to complete before go-live. There's a quarterly sign-off where each VP confirms "all controls operated effectively".

The lead auditor opens with a simple request:

> "Show me how you make sure no storage account holding customer data is publicly accessible. And show me evidence that it was true for every day of the observation period, not just today."

Jagdish shows the checklist. Item 14 says: "Storage accounts are private (yes/no)." Every team ticked "yes".

The auditor nods politely. "That tells me what someone answered on the day they answered it. What stops a team from changing it the next day? And how would you know?"

There's no good answer.

### Wednesday 14:10: Saurabh's query

**Saurabh Kohli**, the senior engineer you've been mentoring, was in the room. He doesn't trust checklists. That afternoon he runs a single Azure Resource Graph query across every subscription, looking for storage accounts that allow public blob access.

He finds **seven**. Six are harmless: static website assets and public documentation. The seventh isn't.

It was created in month 2 by a team integrating with **ClaimFlow**, for a "quick test". A container in it allows **anonymous read**. It holds **1,900 claim document exports**, with customer names, addresses and claim details, copied from production "because test data didn't have realistic edge cases".

Saurabh messages you and Jagdish within a minute. Within the hour:

- the container is made private and the account's public access is turned off;
- Jagdish opens a security incident;
- the Data Protection Officer starts a GDPR breach assessment, because the 72-hour notification clock for a reportable breach starts when the company becomes **aware** of it.

The worst discovery comes next. Storage access logging was never switched on for that account. Nobody can prove whether anyone outside NexaCorp read those files. After legal advice, NexaCorp notifies the regulator as a precaution.

> **Watch out!** "We can't prove it didn't happen" is one of the most expensive sentences in compliance. If your logs don't exist, you have to assume the worst. Diagnostic settings that send logs somewhere you keep are a governance control, not an operations nicety.

### Thursday: the PCI scope surprise

NexaCorp takes card payments. The payments architecture was designed so that card numbers go straight from the customer's browser to the payment service provider (PSP) through **hosted payment fields**. NexaCorp only ever sees a **token**. That design keeps NexaCorp's **PCI DSS scope** very small.

On Thursday, a **Qualified Security Assessor (QSA)** runs a pre-assessment. She asks for a data-flow diagram for every path that touches a card. Mohit Chawla's team draws one for their payment service and stops halfway through.

Two years ago, Mohit's team built a **"update your card"** feature for customers whose cards were declined. To ship it fast, it posted the full card number to NexaCorp's own API, which then called the PSP's API. And the debug logger you met in [Chapter 6](#ea-finops), the one that cost £31K a month in log ingestion, was writing **full request bodies** into the shared Log Analytics workspace.

So for months, full card numbers had been sitting in a workspace that 60 engineers could query.

The QSA explains what that means for scope. Anything that **stores, processes or transmits** card data, and anything **connected to** or able to **affect the security of** those systems, is in scope. That now includes:

- Mohit's payment service;
- the shared AKS cluster it runs on, and everything else on that cluster;
- the hub network;
- the Log Analytics workspace, and everyone with access to it;
- the CI/CD pipelines that deploy to all of the above.

NexaCorp's PCI scope just grew from "a hosted payment page and a token" to **most of the platform**.

### Friday: the debt nobody owns

While everyone is looking at controls, the auditors' tooling also lists other findings:

- 31 services running on **runtime versions that are out of support**;
- LedgerOne running on an operating system that will soon stop receiving security patches;
- 9 services with no automated dependency scanning;
- 140 tickets tagged "fix before audit", the oldest from three years ago.

**Nitin Ahluwalia** sums up how engineering feels: "Every one of those tickets was raised by someone who cared. None of them ever beat a feature in sprint planning."

### Friday 16:00: two VPs, one CTO, and you

Jagdish wants a **deployment freeze** until the audit finishes, and a security review of every change after that.

**Gayatri Khanna** says that a freeze would miss the insurer's launch date, the very contract the audit is for. "We'd pass the audit and lose the deal."

**Sushant Grover** turns to you.

> "I don't want a freeze and I don't want another committee. I want the rules built into the platform, so teams can move fast **because** the platform won't let them do the dangerous things. Bring me a plan by Monday."

## The framework in plain English

### Checklists vs governance as code: road signs, guardrails and speed cameras

**In plain English:** governance means the rules that matter stay true every day, not just on the day someone checked. Governance as code means the platform checks them on every change, so nobody has to remember them and the proof builds up by itself.

**The everyday analogy:** think about how a road keeps drivers safe.

- A **road sign** says "Sharp bend, 30 mph". It relies on the driver reading, remembering and obeying. That's a **checklist**.
- A **crash barrier** on the bend physically stops a car going over the edge, whether or not the driver read the sign. That's a **preventive guardrail**, like an Azure Policy **deny**.
- A **speed camera** doesn't stop you, but it records every car, every day, and sends a ticket. That's a **detective control**, like an Azure Policy **audit** feeding a compliance dashboard.
- A road that's **designed** with gentle bends and wide lanes means most drivers never get near the barrier. That's a **landing zone**: a safe default environment.

Governance as code uses all four, and puts most of the weight on design and barriers, because they work every day without anyone remembering anything. Where the analogy breaks: a barrier is the same for every car, but a policy can be scoped, exempted and changed by a pull request, so a barrier nobody owns can be quietly moved.

```mermaid
flowchart LR
  subgraph manual["Checklist governance"]
    M1["Team builds<br/>the resource"]
    M2["Fills in a<br/>checklist once"]
    M3["Quarterly sign-off<br/>by a VP"]
    M4["Auditor asks<br/>for evidence"]
    M5["Weeks of<br/>screenshots"]
  end
  subgraph code["Governance as code"]
    C1["Team deploys<br/>through IaC"]
    C2["Policy checks<br/>in the pipeline"]
    C3["Azure Policy denies<br/>or fixes at deploy"]
    C4["Continuous compliance<br/>dashboard"]
    C5["Evidence exported<br/>automatically"]
  end
  M1 --> M2 --> M3 --> M4 --> M5
  C1 --> C2 --> C3 --> C4 --> C5
```

| | Checklist governance | Governance as code |
|---|---|---|
| When the rule is checked | Once, at go-live | On every deployment and continuously after |
| Who remembers the rule | Every engineer, every time | The platform |
| Evidence for auditors | Screenshots and signatures | Policy compliance history, logs and exports |
| Speed for teams | Waits for reviews | Instant feedback in the pipeline |
| Drift after go-live | Invisible | Detected, and often fixed automatically |
| Cost to change a rule | Retrain 260 engineers | Change one policy, test it, roll it out |

> **Aha!** Governance as code is **faster** for teams, not slower. A pipeline that fails in 40 seconds with "storage accounts must not allow public blob access, see policy NC-STG-01" is far quicker than a review meeting two weeks later. That's how you sell it to Gayatri.

#### Worked example: the ClaimFlow test account, run twice

Replay month 2 in both worlds. The ClaimFlow team, under deadline, ticks "allow anonymous read" so a partner script can fetch files without a key.

| Step | Checklist world (what happened) | Governance-as-code world |
|---|---|---|
| Team deploys the account | Created in seconds, public | Pull-request check fails in about 40 seconds, citing NC-STG-01 |
| Team tries the portal instead | Nothing stops them | Azure Policy deny returns `RequestDisallowedByPolicy`; nothing is created |
| Auditor asks for proof in month 6 | A ticked "yes" from go-live | Compliance history with zero non-compliant days |

The team still gets its test, through a short-lived SAS token or a Sandbox subscription with synthetic data.

> **Boundary check:** Azure Policy sees **resource configuration**, not what's **inside** a resource. A private container full of production claim exports is perfectly compliant. Data controls (Purview scans, synthetic test data, approval to copy production data) cover that gap.

**Edge cases and exceptions:**

- **Data-plane actions slip past.** Uploading files or minting a long-lived SAS token isn't evaluated by Azure Policy. Remove the risky option instead, for example by disabling shared-key access.
- **The dashboard lags.** Deny acts on the request at once, but compliance views update on a cycle (about daily for re-scans; check the docs). See [Azure Infrastructure · Ch 2 — Compliance states and how long they take](#az-governance-policy/h-compliance-states-and-how-long-they-take).

> **Mini-challenge:** NC-STG-01 is assigned at Landing zones. An engineer creates a **private** account, then a week later tries to set one **container** to anonymous read. Does it work? And what could they still do that the policy would never catch?

<details><summary>Answer</summary>

It fails: with public access disallowed at account level, no container can be public, and switching the account setting back on is an update the deny rejects. What policy never catches: copying production exports into the private container, or handing a partner a long-lived SAS token. Both are data-plane actions, so they need data controls.

</details>

### Guardrails vs gates

**In plain English:** a guardrail is a rule the platform enforces automatically, in seconds. A gate is a moment where work stops until a person says yes. You want lots of the first and very few of the second.

**The everyday analogy:** passport e-gates clear most travellers in seconds; the officer in the booth handles the damaged passport and the odd visa. Send everyone to the officer and the queue reaches the car park. Where the analogy breaks: travellers can't route around passport control, but engineers can route around a slow gate, and they will.

The two words get mixed up, and the difference matters.

- A **guardrail** is automatic and always on. It lets you move fast and stops you only at the edge. Teams don't ask permission.
- A **gate** is a point where work **stops** and waits for a human decision.

| | Guardrail | Gate |
|---|---|---|
| Example | Azure Policy denies a public storage account | The CISO approves a new third-party data processor |
| Decision by | Code | A person or a board |
| Speed | Seconds | Hours to weeks |
| Best for | Rules that are clear, common and testable | Decisions that are rare, high-risk and need judgement |
| Risk if overused | Blocks legitimate edge cases (needs exceptions) | Becomes the bottleneck everyone routes around |

NexaCorp's rule, which you put in front of Sushant on Monday:

> **Default to guardrails. Use a gate only when the decision is rare, high-impact, and can't be written as a rule.** Every gate must have an owner, a service level (for example "decided within 3 working days") and a published list of what it covers.

**Worked example:** in month 6, week 3, the claims team sends two requests within an hour. A new storage account for claim photos is common and fully expressible as a rule (private, encrypted, logged, tagged), so the guardrails decide in about 40 seconds. Sending claim documents to a new OCR vendor is rare and needs a judgement about the vendor's security and contract, so it goes to the CISO's gate, which promises 3 working days and decides on day 2. Meanwhile the team builds against the vendor's sandbox with synthetic documents. Both decisions protect customer data; only one needed a human.

> **Boundary check:** a gate with a service level is still a queue. If requests arrive faster than the owner can decide, the queue grows without limit, whatever the promise says; that's how the old board reached nine weeks. When one kind of request keeps arriving, turn it into a rule.

**Edge cases and exceptions:**

- **Common but judgement-heavy**, like new third-party scripts on the checkout page: build a pre-approved list plus a rule, and gate only what's off the list.
- **The owner is on holiday.** A one-person gate stops when they do. Publish a named deputy next to the service level.

> **Mini-challenge:** Guardrail or gate? (1) every storage account sends logs centrally; (2) a team wants to process customer data in a US region; (3) every subscription needs a budget.

<details><summary>Answer</summary>

(1) Guardrail, fixed automatically with deployIfNotExists. (2) Gate: rare, with GDPR transfer questions only a person can weigh. The allowed-regions policy blocks it until the gate says yes, so guardrail and gate work together. (3) Guardrail: the vending pipeline refuses a request without one.

</details>

> 🔗 **Deep dive:** Where human approval gates genuinely belong in an automated delivery flow, and how a paved road makes the safe path the easy one, is covered in [Agentic SDLC · Ch 9 · The enterprise playbook — Human approval gates](#agentic-enterprise/h-human-approval-gates) and [Agentic SDLC · Ch 9 · The enterprise playbook — The paved road](#agentic-enterprise/h-the-paved-road).

> **Ivory tower alert:** The previous EA team's 9-week architecture review from [Chapter 1](#ea-what-is) was a **gate** pretending to be governance. It checked everything, so it had time to check nothing properly. Teams routed around it, which is exactly how a public storage account full of claim documents was created without anyone noticing.

### Azure Landing Zones: a pre-built neighbourhood for every workload

**In plain English:** a **landing zone** is a pre-configured Azure environment that's ready for a workload to move into: identity, network, logging, security and policy are already set up.

**The everyday analogy:** think of a **new housing development**. The roads, water, electricity, fire hydrants and building regulations are in place before anyone builds a house. Each family builds its own house, its own way, inside rules it doesn't have to think about. Where the analogy breaks: a house can't move estates overnight, but a subscription can change management group in seconds, and every rule it lives under changes with it.

The **Azure Landing Zones** conceptual architecture, part of Microsoft's **Cloud Adoption Framework**, organises this with a **management-group hierarchy**. Management groups are folders for subscriptions. Policies and access assigned to a folder are **inherited** by everything inside it.

```mermaid
flowchart TD
  ROOT["Tenant root group"] --> NC["NexaCorp<br/>intermediate root"]
  NC --> PLAT["Platform"]
  NC --> LZ["Landing zones"]
  NC --> SBX["Sandbox"]
  NC --> DEC["Decommissioned"]
  PLAT --> ID["Identity"]
  PLAT --> MGMT["Management<br/>logs and monitoring"]
  PLAT --> CONN["Connectivity<br/>hub network and DNS"]
  LZ --> CORP["Corp<br/>internal workloads"]
  LZ --> ONL["Online<br/>internet-facing"]
  LZ --> PCI["PCI<br/>cardholder data"]
  CORP --> S1["Subscriptions per<br/>team and environment"]
  ONL --> S2["Subscriptions per<br/>team and environment"]
```

There are two kinds of landing zone:

| | **Platform landing zones** | **Application landing zones** |
|---|---|---|
| What lives there | Shared services: identity, the hub network, central logging, DNS, firewalls | Each team's workloads |
| Owned by | Ankita's platform team | Stream-aligned teams |
| Changes | Rare, carefully reviewed | Daily, by teams, inside guardrails |
| Example at NexaCorp | `sub-connectivity-prod`, `sub-management-prod` | `sub-payments-core-prod`, `sub-policy-admin-dev` |

A few design rules from the Cloud Adoption Framework guidance that NexaCorp followed:

- **Keep the hierarchy shallow.** Add a new management group only when it needs **different policy**, not to mirror the org chart. Teams reorganise; policy needs don't.
- **Organise by archetype, not by team.** "Corp", "Online" and "PCI" have different rules. "Payments" and "Policy admin" don't need different folders, just different subscriptions.
- **Sandbox** subscriptions get loose rules, budgets and no connection to the corporate network or production data. That's where the ClaimFlow test should have happened.
- **Decommissioned** is where subscriptions go before deletion, with deny-all policies.

- **Security** is a newer option: since July 2025 the reference hierarchy can include a Security management group under Platform for Microsoft Sentinel and other security tooling. Existing estates can adopt it when it helps; NexaCorp's diagram predates it.

> **Aha!** The **PCI** management group is the one place NexaCorp added depth on purpose. Cardholder-data workloads need stricter policies, separate networks and tighter access. Putting them under their own folder means those rules apply automatically to anything placed there, and to nothing else. It also makes scope visible: if a subscription isn't under PCI, it must not touch card data.

> 🔗 **Deep dive:** The security controls a landing zone bakes in (managed identities, private endpoints, Key Vault and least privilege) are covered in [Services · Ch 10 · Security, secrets and governance — Step 9: guardrails at scale with governance](#services-security/h-step-9-guardrails-at-scale-with-governance) and [Services · Ch 10 — Least privilege and blast radius](#services-security/h-least-privilege-and-blast-radius).

**Worked example:** when vending places `sub-claims-intake-prod` under Landing zones and then Online, it inherits allowed regions, the security benchmark and Activity Log export from the NexaCorp root, then tagging, no public blob access and diagnostics from Landing zones (Template 1). On day one the team owns about a dozen working rules it never asked for. The claims team lead, a month later: "I forgot the rules were there until one of them saved me."

> **Boundary check:** a landing zone gives a workload a compliant **home**, not a compliant **workload**. The card-number logger ran inside a perfectly ordinary subscription.

**Edge cases and exceptions:**

- **Moving a subscription is a policy change.** Its rules and inherited access change at once, and the next deployment may be denied. Treat moves as reviewed changes and preview compliance first.
- **Depth has a limit**: up to six management-group levels below the root (check the docs). Org-chart hierarchies hit it and still go stale at the next reorganisation.

> **Mini-challenge:** Saurabh proposes four management groups under Landing zones (Commerce, Policy, Claims, Data) "so each VP sees their own compliance". Your answer?

<details><summary>Answer</summary>

No to the folders, yes to the view. All four would carry the **same** policies, adding depth without adding a rule. Filter compliance by the `capability` tag or by subscription instead. Add a management group only when workloads need **different policy**, as PCI does.

</details>

### Subscription vending: a landing zone in an hour, not a ticket in a month

**In plain English:** subscription vending is a self-service button for a ready-to-use Azure environment: a short request in a pull request, and about an hour later the environment exists with every safety rule in place.

**The everyday analogy:** at a good hotel you give your name at the desk and the room is already made up, the smoke alarm tested. You choose the room type; the hotel decides what every room of that type includes. Where the analogy breaks: guests check out, but subscriptions rarely leave on their own.

**Subscription vending** is a self-service process that creates a new application landing zone from a template: a new subscription, placed in the right management group, with networking, budgets, tags, access and diagnostic settings already configured. It's the opposite of a ticket queue.

```mermaid
sequenceDiagram
  participant T as Claims team lead
  participant R as Platform repo
  participant P as Vending pipeline
  participant AZ as Azure
  participant FO as Vandana
  T->>R: Pull request with a short request file, archetype online, env dev
  R->>R: Schema check, required tags, budget present
  R->>P: Merge triggers the pipeline
  P->>AZ: Create subscription under Landing zones Online
  P->>AZ: Peer spoke network to the hub, set DNS
  P->>AZ: Assign team RBAC groups and diagnostic settings
  P->>AZ: Create budget and tag the subscription
  AZ-->>P: Policies inherited from the management group
  P-->>T: Subscription ready, links to the paved-road docs
  P-->>FO: New subscription with owner, capability and budget
```

The request file is about ten lines. The team chooses an **archetype** (Corp, Online, PCI or Sandbox) and an environment. The archetype decides which policies apply, so teams don't need to know the policy catalogue.

> **Try this Monday:** Count how long it takes today, from request to first deployment, for a team to get a new Azure environment. If it's more than a day, teams are reusing old subscriptions or creating resources wherever they already have access. That's where your ungoverned resources come from.

> **Boundary check:** vending is only as good as its templates. If the Online template forgets diagnostics, vending stamps out the mistake at pipeline speed. And it retires nothing unless the same pipeline handles the move to Decommissioned.

**Edge cases and exceptions:**

- **Budgets warn; they don't stop spending.** An Azure budget alerts at thresholds. If you want automation to act, wire the alert to an action group yourself.
- **Sandboxes that never die.** Give each one an `expiresOn` tag and a job that warns the owner, then moves it to Decommissioned.

> **Mini-challenge:** A team sets `archetype: pci` in its request "because PCI sounds more secure". What should the pipeline do?

<details><summary>Answer</summary>

Stop and route it to a gate: Jagdish's approval and a check that the workload really handles card data. The PCI folder pulls a workload into PCI scope, with more rules, more audit and more training. "More secure" here means "more expensive", for no benefit if it never touches a card.

</details>

### Azure Policy in plain English

**In plain English:** **Azure Policy** is the rule engine of the landing zone. A **policy definition** is a rule written in JSON: "if a resource looks like *this*, then do *that*". You **assign** it to a scope (a management group, a subscription or a resource group), and it applies to everything inside that scope, including resources created later.

The "do *that*" part is called the **effect**. The effects you'll use most:

| Effect | What it does | Analogy | NexaCorp example |
|---|---|---|---|
| **audit** | Allows the resource but marks it non-compliant | Speed camera | Flag storage accounts without diagnostic logging, in the first month |
| **auditIfNotExists** | Marks non-compliant if a related resource is missing | Inspector checking a smoke alarm is fitted | Audit VMs without the monitoring agent |
| **deny** | Blocks the create or update request | Crash barrier | Deny storage accounts that allow public blob access |
| **modify** | Adds, changes or removes tags or certain properties on create or update, and can fix existing resources with a remediation task | Automatic spell-checker | Inherit the `capability` tag from the resource group |
| **deployIfNotExists** | Deploys a related resource if it's missing, and can remediate existing resources | A builder who fits the smoke alarm for you | Deploy diagnostic settings that send logs to the central workspace |
| **append** | Adds fields to the request | A form that fills in a default | Add a default network rule (often replaced by modify today) |
| **disabled** | Turns the policy off for this assignment | Sign covered with a bag | Testing a new rule in one subscription only |

There are a few more, such as **denyAction**, which blocks specific actions such as deleting a resource, and **manual**, for controls that need a human attestation. **mutate** (for AKS) and **addToNetworkGroup** (for Virtual Network Manager) make eleven in all; see [Azure Infrastructure · Ch 2 — All eleven effects](#az-governance-policy/h-all-eleven-effects). Check the docs for the current list.

```mermaid
flowchart TD
  Q1{"Must this NEVER<br/>happen in this scope?"} -->|"Yes"| Q2{"Can the right setting<br/>be applied automatically?"}
  Q1 -->|"No, but we want to know"| A1["audit or<br/>auditIfNotExists"]
  Q2 -->|"Yes, a tag or property"| A2["modify"]
  Q2 -->|"Yes, a related resource"| A3["deployIfNotExists"]
  Q2 -->|"No, a design choice"| Q3{"Have we measured<br/>the impact in audit?"}
  Q3 -->|"No"| A4["Start with audit<br/>for two to four weeks"]
  Q3 -->|"Yes, few violations"| A5["deny, with an<br/>exception process"]
  A4 --> A5
```

#### Worked example: one request, several policies

A claims engineer deploys a storage account with public blob access on and no `capability` tag. Azure applies **modify** before **deny**, and the "if not exists" effects only after the resource exists:

```mermaid
sequenceDiagram
  participant E as Claims engineer
  participant ARM as Resource Manager
  participant POL as Azure Policy
  E->>ARM: Create storage account, public blob on, no tag
  ARM->>POL: Evaluate assignments in scope
  POL->>POL: modify copies capability tag from the resource group
  POL-->>ARM: deny NC-STG-01
  ARM-->>E: RequestDisallowedByPolicy, nothing created
  E->>ARM: Retry with public blob off
  POL-->>ARM: Allowed, tag added
  POL->>ARM: deployIfNotExists adds diagnostic settings a few minutes later
```

Notice the short window with no diagnostics after creation. If that window matters, use deny so the request must carry the setting. The full order is in [Azure Infrastructure · Ch 2 — The order Azure evaluates effects in](#az-governance-policy/h-the-order-azure-evaluates-effects-in).

Three more ideas complete the picture:

- **Initiatives** (also called policy sets) group related policies so you assign and report them together. NexaCorp has an initiative per archetype ("NexaCorp Online baseline", "NexaCorp PCI baseline") built on top of Microsoft's built-in initiatives, such as the **Microsoft cloud security benchmark**.
- **Exemptions** exclude a specific scope or resource from an assignment, with a category (**Waiver** for "we accept the risk", **Mitigated** for "it's handled another way"), a reason and an **expiry date**. After the expiry date, the exemption no longer applies.
- **Remediation tasks** apply **modify** and **deployIfNotExists** to resources that existed **before** the policy was assigned. They run under a managed identity that needs the right permissions.

> **Watch out!** **deny** only stops **new** creates and updates. It doesn't fix the seven public storage accounts that already exist. For those you need an **audit** to find them, then a fix through the team's IaC or a remediation task, then **deny** to keep them fixed. Order matters: switch on deny first and the next routine deployment of an existing non-compliant resource will fail, usually at the worst moment.

> **Watch out!** **modify** and **deployIfNotExists** change resources outside the team's IaC. If the team's Bicep or Terraform still says something different, the next deployment can flip it back, or the tool reports drift every run. Where you can, publish the compliant setting in the **paved-road IaC modules** too, so policy and code agree.

> **Boundary check:** Azure Policy judges one resource's properties at a time, through **aliases**. It can't express "public only if a WAF sits in front of it in another subscription". Cross-resource and business rules belong in pipeline checks, Resource Graph queries or a gate.

**Edge cases and exceptions:**

- **No alias, no rule.** New or preview properties may have no alias. Check before promising a guardrail; fall back to a pipeline check.
- **Remediation needs rights.** A deployIfNotExists assignment whose managed identity lacks the role reports non-compliance forever and fixes nothing. Grant the role in the same pipeline.

> **Mini-challenge:** Pick an effect: (a) every resource carries its resource group's `capability` tag; (b) every Key Vault sends audit logs centrally; (c) nobody may delete the hub firewall outside the pipeline.

<details><summary>Answer</summary>

(a) **modify**, plus a remediation task for old resources. (b) **deployIfNotExists** with a suitably privileged managed identity. (c) **denyAction** on delete, or a deployment stack with deny settings: see [Azure Infrastructure · Ch 2 — Deployment stacks: lifecycle plus deny settings](#az-governance-policy/h-deployment-stacks-lifecycle-plus-deny-settings).

</details>

### Policy as code: rules in a repository, with a pipeline

**In plain English:** the rules live in Git, change only through reviewed pull requests, and reach Azure through a pipeline that tests them and rolls them out gradually.

**The everyday analogy:** a restaurant chain tries a new recipe in the test kitchen, then one branch, then everywhere. If the first branch sends it back, the other 199 never see it. Where the analogy breaks: the test branch must serve every kind of customer, because a deny policy that only met daytime deployments can still stop a 02:00 batch.

At NexaCorp, policies used to be clicked into the portal by whoever had the access. Nobody knew who changed what. Now every definition, initiative, assignment and exemption lives in a Git repository owned by Ankita's platform team, and reaches Azure only through a pipeline.

```mermaid
flowchart LR
  DEV["Policy change<br/>pull request"] --> GH["GitHub"]
  GH --> CHK["Lint, schema and<br/>unit tests"]
  CHK --> REV["Review by platform<br/>and security owners"]
  REV --> PIPE["Azure DevOps<br/>pipeline"]
  PIPE --> R0["Ring 0<br/>platform test MG"]
  R0 --> R1["Ring 1<br/>Sandbox, audit only"]
  R1 --> R2["Ring 2<br/>Landing zones, audit"]
  R2 --> R3["Ring 3<br/>Landing zones, deny"]
  R3 --> POL["Azure Policy<br/>compliance state"]
  POL --> MON["Azure Monitor<br/>and dashboards"]
  POL --> DFC["Defender for Cloud<br/>regulatory compliance"]
```

The practices that make it work:

- **Test policies like code.** Deploy a known-good and a known-bad resource in a test management group and check that the policy allows one and blocks the other.
- **Roll out in rings.** New rules start in audit, or with the assignment's **enforcement mode** set to `DoNotEnforce`, which evaluates compliance without blocking. Switch to enforcement only when the compliance report shows the impact.
- **Shift left as well.** Run the same rules against Bicep or Terraform in the **team's** pipeline, so engineers find out at pull-request time, not at deployment time. Tools such as PSRule for Azure, Checkov or the Terraform-native checks your teams already use can help. Check each tool's current coverage.
- **Treat exemptions as code too.** An exemption is a pull request with an owner, a reason and an expiry date, reviewed like any other change.

The open-source **Enterprise Policy as Code (EPAC)** project and the policy features of the Azure Landing Zones accelerators are common starting points. Check the current docs for their status and features.

**Worked example:** NC-STG-01 passed Ring 0 in a day (known-good allowed, known-bad denied), sat in Sandbox audit for a week, then ran two weeks in Landing zones audit. That ring found the 7 non-compliant accounts: 6 website assets and the already-fixed incident account. Deny went live in week 4 with zero new violations, the 6 website assets under time-boxed exceptions. Each of those 7 would have been a broken deployment if deny had gone first.

> **Boundary check:** rings are slow. A genuine emergency can't wait four weeks, so keep a documented fast path: deny at a narrow scope the same day, approved by the CISO, followed by a normal rollout.

**Edge cases and exceptions:**

- **Portal changes fight the pipeline.** A hand edit during an incident gets silently reverted by the next run. Limit policy write access to the pipeline and back-port break-glass changes within a day.
- **Blueprints are retiring.** No new Blueprint assignments since 31 October 2026, no edits to assignments from 31 December 2026, and the API is off on 31 January 2027. Move to template specs and deployment stacks: [Azure Infrastructure · Ch 2 — Blueprints: what is retiring and when](#az-governance-policy/h-blueprints-what-is-retiring-and-when).

> **Mini-challenge:** A diagnostics rule shows zero violations after two weeks of audit. Before switching to deny, what one question do you ask?

<details><summary>Answer</summary>

"Has every deployment path run in those two weeks?" A monthly batch or a disaster-recovery runbook may not have run at all, so audit couldn't see it. That's exactly how month-end broke in the war story below. Audit across a full month-end, or use deployIfNotExists instead.

</details>

> 🔗 **Deep dive:** Ideas for AI-specific policy assignments (private endpoints for AI services, disabling local keys, allowed models and regions) are in [Agentic SDLC · Ch 9 · The enterprise playbook — 8. Azure Policy ideas](#agentic-enterprise/h-8-azure-policy-ideas). Human approval gates in pipelines are in [Agentic SDLC · Ch 9 — 10. Approval gates in Azure DevOps](#agentic-enterprise/h-10-approval-gates-in-azure-devops).

### Compliance frameworks in plain English

**In plain English:** a compliance framework is a set of promises an outsider checks. Each asks a slightly different question, but most answers are the same controls.

**The everyday analogy:** a new house is visited by building control, the fire officer and the insurer's surveyor. Each has a different form, but one good smoke alarm ticks a box on all three. Where the analogy breaks: inspectors often accept each other's certificates; auditors mostly don't, so you still present the evidence in each framework's own words.

Compliance frameworks sound intimidating, but each one answers a simple question. Here are the four NexaCorp cares about most.

```mermaid
mindmap
  root((NexaCorp compliance))
    GDPR and UK GDPR
      Lawful basis for personal data
      Data minimisation
      Security of processing
      Breach notice within 72 hours
      Rights of access and erasure
    SOC 2
      Trust Services Criteria
      Security is always in scope
      Availability and confidentiality chosen
      Type II covers a period
    PCI DSS v4.0.1
      Protect cardholder data
      Scope is everything that touches it
      Future dated rules live from March 2025
      Annual scope confirmation
    ISO 27001 2022
      An information security management system
      Risk assessment and treatment
      93 Annex A controls in 4 themes
      Certification with surveillance audits
```

| Framework | The plain-English question | Who asks | What evidence looks like |
|---|---|---|---|
| **GDPR** (and the **UK GDPR** with the Data Protection Act 2018) | "Do you handle people's personal data lawfully, minimally and securely, and can you prove it?" | Regulators such as the UK ICO; customers | Records of processing, DPIAs, retention rules, breach log, security measures |
| **SOC 2** | "Do your controls for security (and any other criteria you chose) actually work, **over a period of time**?" | Business customers, especially in the US and in financial services | An independent auditor's report. Type I is a point in time. Type II covers a period, often 6 to 12 months |
| **PCI DSS v4.0.1** | "If you touch payment card data, is it protected, and is everything that could affect it protected too?" | Card brands, acquiring banks, PSPs | A Report on Compliance by a QSA or a Self-Assessment Questionnaire, depending on volume and design |
| **ISO/IEC 27001:2022** | "Do you run an organised, risk-based **management system** for information security that keeps improving?" | Enterprise customers, especially in the UK and EU | A certificate from an accredited body, a Statement of Applicability, internal audits |

A few details that matter for architects:

- **SOC 2** is built on the AICPA's **Trust Services Criteria**: security, availability, processing integrity, confidentiality and privacy. **Security** (the "common criteria") is always included. NexaCorp chose security, availability and confidentiality.
- **PCI DSS v4.0** was released in 2022, and **v4.0.1** is a limited revision published in 2024. Requirements that were "future-dated" became mandatory on **31 March 2025**. One that architects should know: the entity must document and **confirm its PCI DSS scope** at least once every 12 months and after significant changes. Check the standard for exact requirement numbers.
- **ISO/IEC 27001:2022** reorganised Annex A into **93 controls** in four themes: organisational, people, physical and technological. New controls include threat intelligence, information security for cloud services, configuration management, data masking and data leakage prevention.

> **Aha!** These frameworks overlap heavily. "No public storage holding customer data" is evidence for SOC 2 access controls, an ISO 27001 Annex A control on access restriction, PCI DSS network and access requirements, and GDPR's security of processing. **Build each control once and map it to many frameworks.** That's the single biggest time saver in compliance.

That mapping is a small data model. Here's the one NexaCorp keeps in its GRC tool and in the architecture repository.

```mermaid
erDiagram
  FRAMEWORK ||--o{ REQUIREMENT : contains
  REQUIREMENT }o--o{ CONTROL : "satisfied by"
  CONTROL ||--o{ POLICY_ASSIGNMENT : "implemented by"
  CONTROL ||--o{ PROCEDURE : "implemented by"
  CONTROL ||--|| CONTROL_OWNER : "owned by"
  POLICY_ASSIGNMENT ||--o{ EVIDENCE : produces
  PROCEDURE ||--o{ EVIDENCE : produces
  CONTROL ||--o{ EXCEPTION : "may have"
  CONTROL }o--o{ RISK : mitigates
  FRAMEWORK {
    string name
    string version
  }
  CONTROL {
    string id
    string statement
    string type
  }
  EVIDENCE {
    string source
    date collected
  }
```

**Worked example:** C-LOG-01 in Template 6 ("administrative actions are logged and retained") answers SOC 2's monitoring criteria, ISO 27001's logging control, PCI DSS's logging requirements and GDPR's security of processing with one Activity Log export. Jagdish's team used to build four evidence packs for that one fact; now they build one and spend the saved days on the controls that are actually weak.

> **Boundary check:** mapping isn't equivalence. PCI DSS asks for at least 12 months of audit log history with the latest 3 months immediately available, which SOC 2's general wording doesn't. Map at requirement level and let the strictest framework set each parameter.

**Edge cases and exceptions:**

- **Fixing it now doesn't erase the past.** A SOC 2 Type II report covers the whole period, so the month-2 bucket will appear as an exception, with how you found and fixed it.
- **Test data is still personal data.** GDPR doesn't relax because an environment is called "test".

> **Mini-challenge:** Gayatri asks: "If we switch the deny on today, can the auditor mark the storage control effective for the period?"

<details><summary>Answer</summary>

No. Type II judges whether the control **operated** throughout the period, and for four months it wasn't enforced. NexaCorp can show detection, containment within the hour, notification and an automated control from a stated date. A well-handled exception is normal in a Type II report; hiding one is not.

</details>

### PCI scope reduction: don't protect card numbers you never touch

**The everyday analogy:** a jeweller who never brings the diamonds into the shop needs no vault in the shop; the courier takes them straight to the bank, and the shop keeps a claim ticket worthless to a burglar. Where the analogy breaks: the shop window still matters. NexaCorp's page loads the PSP's fields, so scripts on that page can affect card security, and PCI DSS v4 has payment-page script requirements whose application to embedded fields has been revised; confirm the current position with your QSA.

The cheapest way to secure card data is **never to have it**. PCI DSS applies to systems that store, process or transmit cardholder data, and to systems connected to them. So the architecture question isn't "how do we protect everything?" It's "how do we make sure card numbers touch as little as possible?"

The main techniques:

- **Hosted payment fields or a hosted payment page** from the PSP: the card number goes from the customer's browser straight to the PSP. NexaCorp's page loads the PSP's fields, but NexaCorp's servers never receive the number.
- **Tokenisation**: the PSP returns a **token** that stands in for the card. NexaCorp stores and uses the token for future payments and card updates. A token is useless to a thief outside the PSP.
- **Segmentation**: anything that still must touch card data lives in its own network segment and its own **PCI landing zone**, with tight access and its own logging.

```mermaid
flowchart LR
  subgraph before["Before: month 6"]
    B1["Customer browser"] -->|"full card number"| B2["Payment service B<br/>card update API"]
    B2 -->|"full card number"| B3["Debug logger"]
    B3 --> B4["Shared Log Analytics<br/>60 engineers"]
    B2 -->|"full card number"| B5["PSP API"]
  end
  subgraph after["After: month 8"]
    A1["Customer browser"] -->|"card number in<br/>PSP hosted fields"| A2["PSP"]
    A2 -->|"token only"| A3["Payment service<br/>stores tokens"]
    A3 -->|"token only"| A4["Logs with<br/>redaction rules"]
  end
```

The plan Jagdish and you agreed with the QSA:

1. **Stop new card data** reaching NexaCorp: the card-update feature moves to the PSP's hosted fields within three weeks. Until then, the logger is switched off for that endpoint, the same day.
2. **Find and remove what's already stored**: purge the affected log data (Log Analytics provides a purge capability for personal data; check the current docs and limits), and search other stores for card-number patterns.
3. **Prove the new boundary**: an updated data-flow diagram, evidence that no NexaCorp system receives card numbers, and a scope confirmation.
4. **Prevent it coming back**: a pipeline check and a log redaction rule for card-number patterns, plus a policy that only subscriptions under the **PCI** management group may hold resources tagged `dataClass: pci`.

The two duplicate payment services from [Chapter 2](#ea-capabilities) made this harder: there were two code paths to check, built by two teams with two sets of habits. The consolidation decision got a new argument, and Kamini finally heard one she liked: "one service in PCI scope instead of two".

> **Boundary check:** tokenisation shrinks scope; it doesn't remove PCI DSS. You still complete an assessment, protect the payment page and collect the PSP's compliance evidence. And a token can still take payments and refunds inside the PSP account, so systems using it need strong access control.

**Edge cases and exceptions:**

- **Other doors.** Customers type card numbers into free-text fields, emails and chat. Add pattern scanning and redaction to support tools too.
- **Session replay.** Analytics tools can capture what customers type. Exclude payment pages from them.
- **Copies outlive purges.** Exports and archives don't purge with the workspace. Search everywhere the logs flowed.

> **Mini-challenge:** Saurabh suggests **encrypting** card numbers before logging instead of removing the logger. Is the workspace now out of scope?

<details><summary>Answer</summary>

Not if NexaCorp holds the key: encrypted card data stays in scope for an entity that can decrypt it, and key management joins the scope too. Scoping guidance allows exceptions only in narrow cases with no key access; check the wording with your QSA. Removing card numbers from the path leaves nothing to protect.

</details>

> **Aha!** Scope reduction is the rare case where security, cost and speed all agree. Less scope means fewer controls, smaller audits, fewer engineers needing special training, and a cheaper platform. When you argue for an architecture change, "it shrinks our compliance scope" is one of the strongest business cases you can make.

### Continuous compliance and evidence

**In plain English:** auditors want proof a rule held every day, kept somewhere nobody could quietly edit. Continuous compliance makes that proof pile up as a side effect of running the platform.

**The everyday analogy:** a stamped service book proves four garage visits; a telematics box proves how the car was driven every day, and insurers price on the second. Where the analogy breaks: cloud evidence only exists if someone set up the export before it was needed.

Auditors want evidence that a control worked **for the whole period**. Governance as code produces that evidence as a by-product:

| Evidence the auditor wants | Where it comes from |
|---|---|
| "No public storage accounts holding customer data, every day" | Azure Policy compliance history for the deny and audit assignments, exported daily |
| "Changes to production are authorised" | Pull request approvals and pipeline logs in GitHub or Azure DevOps |
| "Admin access is controlled and reviewed" | Microsoft Entra Privileged Identity Management activation logs and access reviews |
| "Who changed what in Azure" | The **Activity Log**, exported through diagnostic settings to a Log Analytics workspace and long-term storage (the Activity Log itself keeps 90 days by default; check the docs) |
| "Security posture is monitored against the standard" | **Defender for Cloud** regulatory compliance dashboard and its exports |
| "Exceptions are approved and time-limited" | Exemption records in the policy repository, with approvals and expiry dates |

> **Try this Monday:** Pick your three most important controls and ask: "If an auditor asked for proof this worked on every day of the last six months, where would it come from?" If the answer is "a screenshot", that control is a candidate for governance as code.

**Worked example:** auditors commonly test a sample. Say the auditor picks 25 dates and 25 production changes (an illustrative sample). In the checklist era that meant two weeks of team leads chasing screenshots, and no answer at all for "no public storage" on a given date. By month 12 it's 25 rows from the daily compliance export and 25 pull-request links, produced by the platform team in an afternoon.

> **Boundary check:** evidence is only as good as its retention and integrity. The Activity Log keeps 90 days by default, so half a six-month period is gone on audit day unless exported, and evidence any admin can edit convinces nobody. Write exports to immutable storage.

**Edge cases and exceptions:**

- **Exempt isn't compliant.** Auditors will ask to see every exempt resource with its approval.
- **Changing a rule mid-period** breaks comparability. Version definitions and record the change date.

> **Mini-challenge:** The period is months 1 to 6, and the Activity Log export started only in month 6. What can you prove from the Activity Log, and what fills the gap?

<details><summary>Answer</summary>

Only about the last 90 days, roughly months 4 to 6. Pull-request and pipeline history cover changes made through pipelines; changes made by hand earlier can't be proved either way, and the management response should say so.

</details>

### Technical debt: the loan you took without reading the terms

**In plain English:** technical debt is the extra work you'll pay later because of a shortcut now. Some is a smart trade, like a mortgage; some is a payday loan nobody remembers signing.

**The everyday analogy:** **technical debt** is Ward Cunningham's metaphor: when you take a shortcut, you borrow time from the future. The **principal** is the work needed to fix the shortcut. The **interest** is the extra effort, risk and cost you pay **every month** you don't fix it: slower changes, more incidents, audit findings, harder hiring.

Debt isn't always bad. Borrowing to ship the insurer launch on time can be a great decision. The problem is debt that nobody chose, nobody recorded and nobody is paying back. Where the analogy breaks: a bank states the rate when you sign, but software debt hides its rate, and some has a cliff instead: an out-of-support runtime costs almost nothing until the day patches stop.

Martin Fowler's **technical debt quadrant** sorts debt by two questions: was it **deliberate** or **inadvertent**, and was it **prudent** or **reckless**?

| | **Deliberate** | **Inadvertent** |
|---|---|---|
| **Reckless** | "We don't have time for design." | "What's layering?" |
| **Prudent** | "We must ship now and deal with the consequences." | "Now we know how we should have done it." |

Here's how Saurabh placed some of NexaCorp's debt items on the quadrant. The x-axis runs from inadvertent to deliberate. The y-axis runs from reckless to prudent.

```mermaid
quadrantChart
  title NexaCorp debt items on the Fowler quadrant
  x-axis Inadvertent --> Deliberate
  y-axis Reckless --> Prudent
  quadrant-1 Prudent and deliberate
  quadrant-2 Prudent and inadvertent
  quadrant-3 Reckless and inadvertent
  quadrant-4 Reckless and deliberate
  Card update posts PAN: [0.8, 0.15]
  Prod data in a test bucket: [0.65, 0.1]
  Two payment services: [0.3, 0.3]
  Unsupported runtimes: [0.25, 0.45]
  LedgerOne old OS: [0.6, 0.6]
  Monolith policy admin: [0.85, 0.85]
  Cosmos DB chosen for ledgers: [0.2, 0.7]
```

The quadrant tells you **how to talk about** an item, not just how to fix it:

- **Prudent and deliberate** debt (the policy-admin monolith, kept on purpose to ship faster) needs a **repayment plan**, like any loan.
- **Prudent and inadvertent** debt (a data store choice that looked right with what the team knew then) needs a **learning culture**, not blame.
- **Reckless** debt (posting card numbers to an API to ship faster; copying production data into a test bucket) needs **guardrails**, because good intentions alone won't stop it next time.

#### The debt register: principal, interest and a decision

NexaCorp's 140 "fix before audit" tickets had one problem: they all looked equally important. Saurabh and you replaced them with a **debt register**, where every item records its **interest**, so they can be compared with features.

The key columns:

- **Principal**: the effort to fix, in engineer-weeks.
- **Interest**: what carrying it costs per month. That's engineering time lost, incident risk, cloud cost, audit exposure or blocked roadmap items. Put a pound figure on it where you can, even a rough one.
- **Decision**: **pay down**, **carry** (on purpose, with a review date), or **write off** (retire the system instead).

A simple prioritisation emerges: **pay down first the items with the highest interest per unit of principal**. A two-week fix that saves £8K a month and removes an audit finding beats a six-month rewrite that saves £10K.

**Worked example:** take the two items above. Item A costs 2 engineer-weeks and saves £8K a month: about £4K a month for each engineer-week. Item B costs about 26 engineer-weeks and saves £10K a month: about £0.4K. Start both today and by month 12 item A has saved £8K × 11 = £88K, while item B has saved £10K × 6 = £60K, and only after six months of work. Item A also frees 24 engineer-weeks for the next register items. Item B isn't wrong; it goes on the roadmap with its interest stated.

#### Capacity rules: the 20% habit

Debt never wins sprint planning on its own, because the feature always looks more urgent this week. The common fix is a **standing capacity allocation**. NexaCorp agreed:

- **About 20%** of each team's capacity goes to debt, upgrades and operability, every sprint. Teams choose which register items, as long as anything rated **high** interest or **compliance-critical** goes first.
- Some quarters, a team can **bank** the 20% to do a larger item, agreed with its product manager.
- Debt items above about 6 engineer-weeks don't fit in 20%. They go on the **technology roadmap** from [Chapter 5](#ea-tech-strategy) with their interest stated, competing openly with features.

> **Watch out!** "20%" is a habit, not a law of physics. Some teams with very old systems need 40% for a quarter. A brand-new service might need 10%. What matters is that the allocation is **explicit, protected and visible**, so debt isn't paid only when something breaks.

> 🔗 **Deep dive:** How to modernise a legacy system incrementally without a big-bang rewrite is covered in [Design Patterns · Ch 6 · Strangler fig, branch by abstraction and ACL — Pattern: Strangler Fig](#dp-strangler-acl/h-pattern-strangler-fig). A principal-level answer on tech-debt strategy is in [Services · Interview · Principal — Q43](#services-interview-principal/h-q43-what-s-your-strategy-for-tech-debt-and-a-modernisation-roadmap).

> **Boundary check:** not everything awkward is debt. A bug is a bug, and a design you'd simply do differently today isn't debt unless it costs you something every month. If you can't name the interest, it doesn't belong in the register.

**Edge cases and exceptions:**

- **Cliff-edge interest.** End-of-support dates make quiet debt critical on a known day. Add a deadline column and sort by it too.
- **Compounding principal.** Each feature built on a shortcut makes the fix bigger, as the two payment services showed.
- **Write off beats pay off** when retiring the system is cheapest; that links to the TIME model in [Chapter 5](#ea-tech-strategy).

> **Mini-challenge:** Place on Fowler's quadrant: (1) load tests skipped for the insurer launch, recorded in an ADR with a booked follow-up; (2) a team built its own retry library, not knowing the platform had one.

<details><summary>Answer</summary>

(1) Prudent and deliberate: a recorded trade with a repayment plan. (2) Inadvertent and closer to prudent: they did their best with what they knew. The fix is discoverability, through the paved road and tech radar, not blame.

</details>

### Risk management: deciding which risks to keep, on purpose

**The everyday analogy:** a household insures the house (transfer), fits a smoke alarm (reduce), keeps no petrol in the kitchen (avoid) and lives with the chance of a broken window (accept). Where the analogy breaks: households rarely write their choices down; a company must, because whoever accepted the risk may have left when it happens.

Not every risk can or should be removed. **Risk management** is how leaders decide, in writing, which risks to reduce, which to transfer, which to avoid and which to **accept**.

- A **risk register** lists risks with a likelihood, an impact, current controls, the **residual** risk after controls, an owner and a treatment.
- **Risk appetite** is a statement from the top about how much risk of each type the company is willing to carry. NexaCorp's board approved this one in month 7:

| Risk type | Appetite | What it means for architects |
|---|---|---|
| Exposure of customer personal or card data | **Very low** | Guardrails that deny, not just audit. No exceptions without the CISO and an expiry |
| Regulatory non-compliance | **Low** | Controls mapped to frameworks, with continuous evidence |
| Service availability | **Moderate** | SLOs per capability; brief degradation accepted outside peak |
| Delivery speed and innovation | **Moderate to high** | Teams can experiment in Sandbox and with feature flags |
| Technology cost | **Moderate** | Unit-cost targets from [Chapter 6](#ea-finops), not hard caps on everything |

> **Aha!** A risk appetite statement is the best defence against an ivory tower. Without one, every security person defaults to "no", and every product person defaults to "yes". With one, the question becomes "is this within the appetite the board set?", and most decisions make themselves.

**Worked example:** R-017 in Template 5 scored likelihood 4 (it had already happened) and impact 5 before controls: inherent 4 × 5 = 20. The deny policy, logging, synthetic data and Purview scans cut likelihood to 1, but impact stays 5 because a breach would hurt just as much: residual 1 × 5 = 5. Controls usually move likelihood; only design changes, like not holding the data at all, move impact.

> **Boundary check:** these scores are rankings, not measurements. Two risks with the same score can deserve very different treatment, so use the score to sort and the appetite to decide.

**Edge cases and exceptions:**

- **Small risks add up.** Forty low-rated exceptions on customer-data controls can amount to one high risk. Review them as a group.
- **"Owned by IT" means owned by nobody.** Name a person who can fund the treatment.

> **Mini-challenge:** Risk X (a slow internal report: likelihood 5, impact 2) and risk Y (card data in a log again: likelihood 2, impact 5) both score 10. You can fund one. Which?

<details><summary>Answer</summary>

Y. Appetite for card-data exposure is "very low"; availability appetite is "moderate". The appetite statement breaks the tie, which is what it's for.

</details>

### Exceptions with an expiry date

**In plain English:** an exception is time-limited permission to break a rule, for a good reason, with something else covering the risk. The expiry date stops temporary becoming permanent.

**The everyday analogy:** a library book has a due date; renew once online, and the second time you talk to the librarian. Where the analogy breaks: an overdue book costs a fine, but an expired exemption simply stops applying, and with a deny policy the resource's next update is blocked.

Every guardrail will meet a legitimate case it doesn't fit. Without an exceptions process, teams either wait for weeks or find a way around the rule. With a sloppy one, exceptions pile up and never close. NexaCorp's process has five rules:

1. Every exception has an **owner**, a **reason**, **compensating controls** and an **expiry date**, at most 90 days for high-risk controls and 180 days for others.
2. Approval depends on risk: the platform team for low risk, the CISO for anything touching customer or card data.
3. Exceptions are stored as **Azure Policy exemptions in the policy repository**, so they're visible, reviewable and they expire automatically.
4. Seven days before expiry, the owner is reminded. They can **renew once** with a new justification. A second renewal goes to the risk register as an accepted risk, signed off by the executive who owns that risk type.
5. The count and age of open exceptions is a metric in the monthly governance review.

```mermaid
stateDiagram-v2
  [*] --> Requested
  Requested --> Rejected: compensating controls missing
  Requested --> Approved: owner, reason and expiry agreed
  Approved --> Active: exemption merged in policy repo
  Active --> Closed: team fixes the resource
  Active --> ExpiringSoon: 7 days before expiry
  ExpiringSoon --> Active: renewed once with new reason
  ExpiringSoon --> Expired: no renewal
  Expired --> AcceptedRisk: executive accepts in risk register
  Expired --> Closed: resource fixed or removed
  Rejected --> [*]
  Closed --> [*]
```

> **Ivory tower alert:** If getting an exception takes longer than fixing the problem, you've built a gate, not a guardrail. NexaCorp's target is a decision within **2 working days** for low-risk requests. Exceptions are a pressure valve, and a valve that doesn't open is useless.

**Worked example:** EX-2026-041 merged on day 0 with `expiresOn` 90 days out. On day 83 the marketing team lead got the reminder. Had nobody acted, on day 91 the brochures would still be served (deny blocks requests, not existing resources), but the account would show non-compliant and the team's next deployment touching it would fail. In fact the Front Door migration finished in month 8 and the exemption closed early. Good exceptions end that way: fixed, not expired.

> **Boundary check:** an exemption removes a control; it doesn't add one. Compensating controls are promises until something checks them, which is why EX-2026-041 includes a weekly personal-data scan.

**Edge cases and exceptions:**

- **Too-wide scope.** An exemption on a whole subscription covers next month's unreviewed resources. Exempt the narrowest scope that works.
- **Initiatives need precision.** An exemption on an initiative assignment covers every policy in it unless it names specific definitions.

> **Mini-challenge:** EX-2026-041 expires on a Friday; at 17:00 the marketing team's deployment is denied, with a launch page due Monday. Their options, best first?

<details><summary>Answer</summary>

Finish the Front Door migration if it's close. Otherwise use the one renewal, a pull request approved under the 2-working-day target. Or ship the launch page without touching that account. Never ask an admin to delete the assignment "just for the weekend": that's how the 400-exception war story began.

</details>

### Putting it together: the 90-day plan Sushant approved

On Monday you brought Sushant a plan that answered both Jagdish (fix the controls, with evidence) and Gayatri (no freeze, launch on time). Teams kept shipping throughout. The platform got stricter underneath them.

```mermaid
gantt
  title NexaCorp governance plan, first 90 days
  dateFormat YYYY-MM-DD
  axisFormat Week %W
  section Stop the bleeding
  Lock down public storage and turn on logging :a1, 2026-01-05, 5d
  Logger off for card update, purge plan :a2, 2026-01-05, 7d
  section Landing zones and policy
  Management group hierarchy and PCI archetype :b1, 2026-01-12, 21d
  Policy repo and pipeline with rings :b2, 2026-01-12, 21d
  Baseline initiatives in audit mode :b3, after b2, 14d
  Switch top 12 rules to deny :b4, after b3, 14d
  Subscription vending live :b5, after b1, 21d
  section PCI scope
  Card update moves to PSP hosted fields :c1, 2026-01-12, 21d
  Data flow evidence and scope confirmation :c2, after c1, 14d
  section Debt and risk
  Debt register replaces fix-before-audit tickets :d1, 2026-01-19, 14d
  Risk appetite approved by the board :d2, 2026-01-26, 21d
  Runtime upgrades through the 20 percent rule :d3, after d1, 49d
```

And here's how the change felt to the claims team, which is how you'll know if governance is working.

```mermaid
journey
  title Claims team experience of governance, before and after
  section Before, checklist era
    Wait 9 weeks for architecture review: 1: Claims team
    Create a test storage account by hand: 4: Claims team
    Tick the security checklist from memory: 3: Claims team
    Pulled into an incident and an audit: 1: Claims team
  section After, governance as code
    Vend a sandbox subscription in an hour: 5: Claims team
    Pipeline blocks public access with a clear message: 4: Claims team
    Use synthetic test data from the paved road: 4: Claims team
    Request a 30 day exception and get it in a day: 4: Claims team
    Audit evidence produced without the team: 5: Claims team
```

## Boundaries, trade-offs and anti-patterns

### When to use it

| Trigger | Typical threshold | NexaCorp |
|---|---|---|
| Regulated data or payments | Any personal data at scale, any card data, financial or health data | Yes: GDPR, PCI DSS |
| External assurance demanded | Customers require SOC 2, ISO 27001 or similar | Yes: the insurer's contract |
| Many teams provisioning cloud | More than about 5 teams with their own subscriptions | Yes: 22 teams |
| Drift and incidents from misconfiguration | Public resources, missing logs, unmanaged secrets found more than once | Yes |
| Debt is blocking delivery or audits | Unsupported runtimes, repeat audit findings, "fix before audit" backlogs | Yes |

**Rule of thumb:** a handful of baseline policies (public access, logging, allowed regions, tags) is worth it from the **first** production subscription. A full landing-zone hierarchy with vending usually pays off from about **5 teams or 10 subscriptions**. A formal GRC programme with control mapping usually starts with the **first external audit**.

### When NOT to use it (or not yet)

| Situation | Why heavy governance hurts | Do this instead |
|---|---|---|
| A three-person startup with one subscription | A management-group hierarchy and EPAC are overhead nobody can maintain | A few built-in policies, a budget, and the security defaults |
| Sandbox and experimentation | Deny-heavy rules kill learning | Loose rules, no production data, no corporate network, budgets and auto-expiry |
| A new rule with unknown impact | Deny on day one breaks deployments and trust | Audit for two to four weeks, then deny |
| Matters of taste | Policies that enforce naming styles, preferred SKUs or one team's favourite pattern | Paved-road defaults and documentation, not deny |
| Controls nobody can explain | A policy whose reason nobody remembers gets disabled at the first problem | Every policy links to a control, a risk and an owner |

> **Ivory tower alert:** The governance team that writes 400 deny policies has recreated the 40-page architecture document, only now it blocks deployments. Teams will start asking for Owner rights on management groups, or for exemptions on everything, or they'll move workloads to SaaS tools outside your tenant. Measure governance by **risk reduced per unit of friction**, not by number of policies.

### Hard boundaries and failure modes

| Failure mode | What it looks like | Guardrail |
|---|---|---|
| **Compliance theatre** | Passing the audit is the goal; controls exist on paper only | Controls measured by continuous evidence, not by sign-offs |
| **Deny everything** | Hundreds of deny policies; teams can't deploy legitimate designs | Deny only for appetite-critical rules; audit and paved-road defaults for the rest |
| **Policy in the portal** | Rules changed by hand, no history, no tests | Policy as code with rings; portal changes are read-only for most people |
| **Exception sprawl** | Exemptions with no expiry; hundreds open | Expiry dates, one renewal, then risk acceptance by an executive |
| **Gate creep** | Every concern becomes a mandatory review step | Each gate needs an owner, a service level and a list of what it covers |
| **Debt register as graveyard** | Items logged and never touched | Interest stated, 20% capacity, quarterly roadmap review |
| **Framework-by-framework silos** | Separate control lists for SOC 2, ISO and PCI | One control library mapped to many frameworks |
| **Hierarchy mirrors the org chart** | Management groups per department; every reorganisation means moving subscriptions | Archetype-based hierarchy, shallow and stable |

> **Watch out!** Governance as code can create **false confidence**. A green compliance dashboard means "the rules we wrote are met", not "we're secure". The public storage account and the card-number logger both broke rules that nobody had written down. Review the rule set against real incidents and threat models at least twice a year.

### How to choose: one rule

> **Automate what's clear and common as a guardrail, keep human gates for what's rare and requires judgement, and give every rule an owner, a reason and a way out with an expiry date.**

## Templates and artefacts

All six templates are filled in with NexaCorp content. Copy them and replace the details. They also live in the [template library](#ea-templates).

### Template 1: management-group and policy design

```markdown
# NexaCorp management-group and policy design (v2)

Owner: Ankita Bhosale (Platform) · Security approver: Jagdish Naidu · ADR: ADR-034

## Hierarchy
| Management group     | Purpose                                   | Who can deploy          |
|----------------------|-------------------------------------------|-------------------------|
| NexaCorp (int. root) | Tenant-wide baseline                      | Platform pipeline only  |
| Platform/Identity    | Domain services, identity infrastructure  | Platform team           |
| Platform/Management  | Central Log Analytics, automation         | Platform team           |
| Platform/Connectivity| Hub network, firewall, private DNS        | Platform team           |
| Landing zones/Corp   | Internal workloads, no public endpoints   | Team pipelines          |
| Landing zones/Online | Internet-facing workloads behind Front Door | Team pipelines        |
| Landing zones/PCI    | Cardholder data environment (target: empty after month 8) | Approved team pipelines |
| Sandbox              | Experiments; no prod data; auto-expiry    | Engineers directly      |
| Decommissioned       | Pending deletion; deny-all                | Nobody                  |

## Policy assignments by scope
| Scope                | Initiative / policy                                   | Effect          |
|----------------------|-------------------------------------------------------|-----------------|
| NexaCorp             | Allowed regions: UK South, UK West, West Europe, North Europe | deny    |
| NexaCorp             | Microsoft cloud security benchmark (built-in)         | audit           |
| NexaCorp             | Activity Log to central workspace                     | deployIfNotExists |
| Landing zones        | NexaCorp tagging standard (Chapter 6)                 | deny / modify   |
| Landing zones        | Storage: no public blob access; secure transfer only  | deny            |
| Landing zones        | Diagnostic settings for data services                 | deployIfNotExists |
| Landing zones/Corp   | No public IPs; private endpoints for PaaS             | deny            |
| Landing zones/PCI    | PCI DSS v4 initiative (built-in, check availability) + NexaCorp PCI extras | audit + deny |
| Sandbox              | Budget required; no peering to hub; expiresOn tag     | deny / audit    |
| Decommissioned       | Deny all resource creation                            | deny            |

## Rollout rings
Ring 0 platform test MG → Ring 1 Sandbox (audit) → Ring 2 Landing zones (audit, 2–4 weeks)
→ Ring 3 Landing zones (deny). Rollback: revert the PR; pipeline re-applies previous version.
```

### Template 2: policy request

```markdown
# Policy request PR-POL-019 — Deny storage accounts that allow public blob access

Requested by: Jagdish Naidu (CISO) · Platform owner: Ankita Bhosale · Date: month 6, week 2

## Problem
A storage account with anonymous read access held 1,900 claim documents (incident INC-0612).
The checklist control "storage accounts are private" was self-attested and not enforced.

## Control and frameworks
Control C-ACC-07 "Customer data stores are not publicly accessible".
Maps to: SOC 2 CC6 (logical access), ISO/IEC 27001:2022 Annex A access restriction and
network security controls, PCI DSS network and access requirements, GDPR Art. 32.

## Proposed rule
- Built-in: storage accounts should prevent public blob access (check current name).
- Scope: Landing zones management group. Sandbox: audit only.
- Effect: audit for 2 weeks, then deny.

## Expected impact (from audit-mode results)
- 7 existing accounts non-compliant: 6 public website assets, 1 incident account (fixed).
- Public website assets move to Azure Front Door with a private origin, or get a 90-day exception.

## Exception path
Waiver up to 90 days, approved by the CISO, with compensating controls
(no personal data; content reviewed; access logs enabled).

## Success measure
- 0 non-compliant accounts in Landing zones for 30 consecutive days.
- Daily compliance export retained as SOC 2 evidence.
```

### Template 3: exception record

```markdown
# Exception EX-2026-041

Policy: NC-STG-01 Deny storage accounts that allow public blob access
Scope: /subscriptions/sub-marketing-site-prod/resourceGroups/rg-docs-public
Category: Waiver
Requested by: marketing web team lead · Approved by: Jagdish Naidu (CISO)
Approved: month 6, week 3 · Expires: 90 days after approval · Renewals used: 0 of 1

## Why the rule doesn't fit
Public product brochures served directly from blob storage. No personal data.
Migration to Azure Front Door with a private origin is planned for month 8.

## Compensating controls
- Container holds only files published through the marketing CMS pipeline.
- Upload restricted to the pipeline's managed identity.
- Storage logging to the central workspace; weekly scan for personal-data patterns.

## Residual risk
Low. Accepted by the CISO within the board's "very low" appetite for customer data
exposure, because the container cannot hold customer data.

## Closure plan
| Step                                   | Owner             | Due      |
|----------------------------------------|-------------------|----------|
| Front Door profile and private origin  | Marketing web team | Month 8 |
| Remove public access; delete exemption | Marketing web team | Month 8 |
```

### Template 4: technical debt register

```markdown
# NexaCorp technical debt register (extract, month 7)

Owner: you (architecture) with each team · Reviewed: monthly with team leads, quarterly in the roadmap

| ID    | Item | Quadrant | Principal (eng-weeks) | Interest per month (illustrative) | Risk | Owner | Decision | Review |
|-------|------|----------|----------------------:|-----------------------------------|------|-------|----------|--------|
| TD-01 | Card update posts card numbers to our API | Reckless, deliberate | 3 | PCI scope across the platform; audit finding | Critical | Mohit Chawla | Pay down now | Weekly |
| TD-02 | Two payment services with overlapping scope | Reckless, inadvertent | 26 | about £20K cloud + 2 engineers' upkeep; double PCI review | High | Nitin Ahluwalia | Roadmap Q3 (ADR-027) | Monthly |
| TD-03 | 31 services on out-of-support runtimes | Reckless, inadvertent | 18 total | No security patches; SOC 2 and ISO findings | High | Each team | 20% capacity, about 8 per month | Monthly |
| TD-04 | LedgerOne on an ageing OS | Prudent, deliberate | 10 | Extended-support cost; patch risk | Medium | Platform | Carry 2 quarters, then migrate | Quarterly |
| TD-05 | Policy admin monolith | Prudent, deliberate | 40+ | Slower releases for 3 teams | Medium | Policy admin lead | Strangler fig on roadmap year 2 | Quarterly |
| TD-06 | Cosmos DB used for ledger-style data | Prudent, inadvertent | 8 | Higher RU cost; awkward reconciliation queries | Medium | Payments | Revisit after TD-02 | Quarterly |
| TD-07 | Production data copied to test environments | Reckless, deliberate | 4 | GDPR exposure | High | Each team | Synthetic data on the paved road; policy guardrail | Monthly |

## Prioritisation rule
1. Critical and compliance-blocking items first, regardless of size.
2. Then highest interest per engineer-week of principal.
3. Items above 6 engineer-weeks go on the technology roadmap with their interest stated.
```

### Template 5: risk register entry

```markdown
# Risk R-017 — Customer personal data exposed through misconfigured cloud storage

Category: Data protection · Owner: Jagdish Naidu (CISO) · Executive owner: Sushant Grover (CTO)
Appetite for this category: Very low (board-approved, month 7)

## Risk statement (cause → event → consequence)
Because teams can create storage with public access and copy production data into tests,
customer personal data may be exposed to the internet, resulting in regulatory action,
notification costs, customer loss and contract breaches.

## Scoring (1–5)
| Measure     | Likelihood | Impact | Score |
|-------------|-----------:|-------:|------:|
| Inherent    | 4          | 5      | 20    |
| Residual    | 1          | 5      | 5     |

## Controls
| Control  | Type        | Implementation                                       |
|----------|-------------|------------------------------------------------------|
| C-ACC-07 | Preventive  | Azure Policy deny on public blob access (NC-STG-01)  |
| C-LOG-03 | Detective   | Diagnostic settings deployed by policy; alerts on anonymous access |
| C-DAT-02 | Preventive  | Synthetic test data on the paved road; prod-data copy requires approval |
| C-DAT-05 | Detective   | Microsoft Purview scans for personal data in non-prod (Chapter 8) |

## Treatment
Reduce. Target residual score ≤ 5 by month 8.

## Review
Monthly in the governance review; immediately after any related incident.
```

### Template 6: compliance control mapping

| Control ID | Control statement | Implementation | Evidence | SOC 2 | ISO/IEC 27001:2022 | PCI DSS v4.0.1 | GDPR |
|---|---|---|---|---|---|---|---|
| C-ACC-07 | Customer data stores aren't publicly accessible | Azure Policy deny NC-STG-01 at Landing zones | Daily policy compliance export | CC6 logical access | Annex A access restriction; network security | Network security controls; restrict access | Art. 32 |
| C-LOG-01 | Administrative actions in Azure are logged and retained | Activity Log exported by deployIfNotExists to central workspace and archive | Workspace retention settings; sample queries | CC7 system monitoring | Annex A logging; monitoring activities | Log and monitor all access | Art. 32 |
| C-CHG-01 | Production changes are reviewed and approved | Branch protection and pipeline approvals | PR and pipeline history | CC8 change management | Annex A change management | Secure software and change control | Art. 25, 32 |
| C-PAN-01 | No NexaCorp system receives full card numbers | PSP hosted fields and tokens; redaction rule; pipeline check | Data-flow diagram; scan results; scope confirmation | CC6 | Annex A data masking; data leakage prevention | Protect stored account data; scope confirmation | Art. 25 |
| C-IAM-02 | Privileged access is just-in-time and reviewed | Entra PIM, quarterly access reviews | PIM activation logs; review records | CC6 | Annex A privileged access rights | Identify users and authenticate access | Art. 32 |
| C-VUL-01 | Runtimes and dependencies stay in support | Debt register TD-03; dependency scanning in CI | Scan reports; register history | CC7 | Annex A technical vulnerability management | Secure systems and software | Art. 32 |

Criteria and requirement references are summarised. Map to exact clause numbers from the current standards in your GRC tool.

## The Microsoft and Azure ecosystem

```mermaid
flowchart TB
  subgraph build["Build time"]
    GH["GitHub<br/>policy and IaC repos"]
    ADO["Azure DevOps<br/>pipelines"]
  end
  subgraph run["Run time"]
    POL["Azure Policy"]
    MG["Management Groups"]
    ENT["Microsoft Entra ID<br/>and PIM"]
  end
  subgraph assure["Assurance"]
    DFC["Defender for Cloud<br/>regulatory compliance"]
    MON["Azure Monitor<br/>Activity Log"]
    PUR["Microsoft Purview"]
  end
  GH --> ADO
  ADO -->|"definitions and assignments"| POL
  POL -->|"inherited through"| MG
  POL --> DFC
  MON --> DFC
  ENT --> MON
  PUR -->|"sensitive data findings"| DFC
```

| Concept | Microsoft tool | How NexaCorp uses it |
|---|---|---|
| Landing-zone architecture | **Cloud Adoption Framework** and the **Azure Landing Zones** conceptual architecture | The management-group hierarchy and archetypes |
| Landing-zone deployment | **Azure Landing Zones accelerators** in **Bicep** or **Terraform**, increasingly built on **Azure Verified Modules** (names and packaging change; check the current docs) | Ankita's platform repo starts from the Terraform accelerator |
| Subscription vending | The CAF subscription-vending guidance and modules (Bicep and Terraform) | Self-service landing zones through a pull request |
| Rules | **Azure Policy**: definitions, initiatives, assignments, exemptions, remediation tasks, enforcement mode | Every guardrail in this chapter |
| Policy as code | **GitHub** or **Azure DevOps** pipelines; community tooling such as **Enterprise Policy as Code** (check its current status) | Rings, tests and exemptions as pull requests |
| Continuous compliance | **Microsoft Defender for Cloud** regulatory compliance dashboard, with the **Microsoft cloud security benchmark** by default and other standards you add, such as PCI DSS, ISO 27001 and SOC 2 (availability varies; check the current list) | The auditor's first screen |
| Audit trail | **Azure Monitor**: the **Activity Log** exported through diagnostic settings; resource logs; Log Analytics | Evidence of who changed what |
| Inventory and drift | **Azure Resource Graph** | Saurabh's public-storage query, now a scheduled check |
| Identity governance | **Microsoft Entra ID**: Privileged Identity Management, access reviews, Conditional Access | Just-in-time admin access with evidence |
| Data governance | **Microsoft Purview**: data map, catalogue, sensitivity labels, DLP (product names have changed; check the docs) | Finding personal and card data where it shouldn't be. Covered in [Chapter 8](#ea-data-ai) |
| Work tracking | **Azure Boards** or **GitHub Issues and Projects** | The debt register and exceptions as tracked work items |
| Architecture repository | EA tools such as **SAP LeanIX** or **Ardoq** | Linking applications to capabilities, controls and risks, depending on product features. Check what your edition supports |
| Design review | **Well-Architected Framework** security and reliability pillars | Questions in the ADR template |

Saurabh's query, now a scheduled check that posts to the security channel (property names can vary by API version, so test it in your tenant):

```kusto
resources
| where type =~ 'microsoft.storage/storageaccounts'
| extend publicBlob = tobool(properties.allowBlobPublicAccess)
| where isnull(publicBlob) or publicBlob == true
| project subscriptionId, resourceGroup, name, location, tags
| order by subscriptionId asc
```

An exemption, stored as code in the policy repository (shape only; the expiry is set 90 days after approval):

```json
{
  "properties": {
    "policyAssignmentId": "/providers/Microsoft.Management/managementGroups/nexacorp-landingzones/providers/Microsoft.Authorization/policyAssignments/nc-stg-01",
    "exemptionCategory": "Waiver",
    "displayName": "EX-2026-041 public brochures until Front Door migration",
    "description": "No personal data. Compensating controls in EX-2026-041.",
    "expiresOn": "2027-03-02T00:00:00Z",
    "metadata": {
      "requestedBy": "marketing-web",
      "approvedBy": "CISO",
      "riskId": "R-017"
    }
  }
}
```

> 🔗 **Deep dive:** Getting data stores off the public internet with private endpoints is covered step by step in [Services · Ch 10 · Security, secrets and governance — Step 4: get the data stores off the internet](#services-security/h-step-4-get-the-data-stores-off-the-internet), and the per-service checklist is in [The new-service security checklist](#services-security/h-the-new-service-security-checklist). Governance for AI agents and the AI gateway is in [Agentic SDLC · Ch 9 · The enterprise playbook — Guardrails checklist](#agentic-enterprise/h-guardrails-checklist) and [Agentic SDLC · Ch 11 · Agent security and the threat model](#agentic-security). Data residency rules for multi-region designs are in [System Design · Ch 11 — Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty).

## War stories

> **War story:** **The deny that broke month-end.** In month 7, the platform team switched "diagnostic settings required" from audit to deny across Landing zones on a Thursday afternoon, skipping the audit ring because "everyone already complies". The policy-admin team's month-end batch created temporary storage accounts through an old script that didn't set diagnostics. Month-end billing failed at 02:00 on Friday. **Lesson:** every new deny goes through audit first, and the compliance report must show zero violations from **every** deployment path, including scripts and batch jobs, before enforcement. The fix was a **deployIfNotExists** policy for diagnostics, not a deny.

> **War story:** **Four hundred exceptions.** A previous attempt at policy at NexaCorp, before your time, used deny for everything and exemptions with no expiry. Within a year there were over 400 exemptions, several at subscription scope, effectively switching the rules off. The auditors treated the exemption list as the real control set. **Lesson:** an exemption without an expiry date is a deleted rule with extra paperwork. NexaCorp now tracks open exceptions by age in the monthly governance review, and any exception renewed twice becomes an executive risk acceptance.

> **War story:** **The debt item that paid for itself.** Saurabh's debt register showed that TD-03, the 31 services on out-of-support runtimes, wasn't just an audit finding. Each one had its own patched base image, its own vulnerability exceptions and its own build quirks, costing about two engineer-days a month across teams. Upgrading them through the 20% rule took four months. The SOC 2 finding closed, and the interest stopped. When you presented it to Kamini, you led with the interest, not the runtime versions, and she asked why it hadn't been done years ago. **Lesson:** debt with a stated interest gets funded. Debt described in technical terms doesn't. You'll see this again in [Chapter 9](#ea-exec-communication).

## Interview corner

**Q1. Your company relies on manual security checklists and has a SOC 2 Type II audit in three months. What do you do?**

Don't freeze delivery. Map the checklist items to controls and pick the ones that can be expressed as rules: public access, encryption, logging, allowed regions, tags. Implement them as Azure Policy in audit mode at the right management-group scope, fix what's non-compliant through teams' IaC, then switch the critical ones to deny with an exceptions process. Make sure evidence is continuous: policy compliance history, Activity Log exports, pull-request approvals, PIM logs. Keep human gates only for rare, judgement-heavy decisions. More in [Interview bank · Tier 1](#ea-interview-tier1).

**Q2. How would you reduce PCI DSS scope for a platform that takes card payments?**

Stop card numbers reaching your systems: use the PSP's hosted fields or hosted page and store tokens only. Segment anything that must still touch card data into its own landing zone with stricter policies. Find and remove card data that's already stored, especially in logs. Document data flows and confirm scope at least annually and after significant changes, as PCI DSS v4 requires. Scope reduction lowers cost, audit effort and risk at the same time, which makes it an easy business case.

**Q3. What's the difference between a guardrail and a gate, and when do you use each?**

A guardrail is automatic and always on, such as an Azure Policy deny. A gate is a human decision point, such as a CISO approval for a new data processor. Use guardrails for rules that are clear, common and testable, and gates only for decisions that are rare, high-impact and need judgement. Every gate needs an owner, a service level and a published scope, or it becomes the bottleneck teams route around.

**Q4. How do you get technical debt funded?**

Record it in a register with **principal** and **interest**, and put the interest in business terms: engineering time, incident risk, cloud cost, audit exposure, blocked roadmap items. Classify it with Fowler's quadrant so you know whether it needs a repayment plan, a guardrail or just learning. Protect a standing capacity allocation (about 20% is common) for smaller items, and put large items on the technology roadmap with their interest stated, competing openly with features. See [Interview bank · Tier 2](#ea-interview-tier2) for modernisation scenarios.

**Q5. How do you stop governance becoming an ivory tower?**

Make the paved road the easiest road: subscription vending, compliant IaC modules and policies that give clear, fast feedback in the pipeline. Start every rule in audit. Give every rule an owner, a reason and a time-boxed exception path. Measure governance by risk reduced and by friction (time to a new landing zone, time to an exception decision), not by the number of policies. Executive-level scenarios are in [Interview bank · Tier 3](#ea-interview-tier3).

## Check your understanding

1. A **deny** for public blob access is assigned today. What happens to the six public accounts that already exist?

<details><summary>Answer</summary>

Nothing at once: deny blocks creates and updates. They show non-compliant and their next update is denied. Find them in audit, fix them or give them time-boxed exceptions, then let deny keep them fixed.

</details>

2. Guardrail or gate: the allowed-regions policy, and the CISO approving a new data processor?

<details><summary>Answer</summary>

The policy is a guardrail: automatic and rule-based. The approval is a gate: rare and judgement-heavy, so it needs an owner, a service level and a published scope.

</details>

3. What's the test for adding a management group?

<details><summary>Answer</summary>

Workloads that need **different policy**. Mirroring the org chart adds depth without rules and breaks at every reorganisation.

</details>

4. What happens if a new rule goes straight to deny?

<details><summary>Answer</summary>

Existing non-compliant resources fail on their next routine deployment, often in a path nobody thought of, like month-end. Audit long enough to see every path run first.

</details>

5. Why do hosted fields and tokens make the PCI audit cheaper, not just safer?

<details><summary>Answer</summary>

If no NexaCorp server receives a card number, most of the platform leaves scope: fewer controls to evidence, fewer people to train, a smaller assessment.

</details>

## Key takeaways

- A checklist proves what someone **said**. Governance as code proves what was **true**, every day, and gives teams faster feedback.
- **Guardrails by default, gates by exception.** Every gate needs an owner, a service level and a published scope.
- **Azure Landing Zones** give every workload a compliant home. Keep the management-group hierarchy **shallow** and **archetype-based**, not a copy of the org chart. **Subscription vending** makes the compliant path the fastest path.
- **Azure Policy** effects each have a job: **audit** to see, **deny** to prevent, **modify** and **deployIfNotExists** to fix. Group them in **initiatives**, roll out in **rings**, and manage everything, exemptions included, **as code**.
- **Build each control once and map it to many frameworks**: GDPR, SOC 2, PCI DSS v4.0.1 and ISO/IEC 27001:2022 overlap heavily.
- The best PCI control is **not having card data**: hosted fields, tokenisation and segmentation shrink scope, cost and risk together.
- **Exceptions need expiry dates.** An exemption without one is a deleted rule.
- Track technical debt with **principal and interest**, classify it with **Fowler's quadrant**, protect **capacity** for paydown, and put large items on the **roadmap**.
- A board-approved **risk appetite** turns endless "yes vs no" arguments into "is this within appetite?"
- A green dashboard means "our rules are met", not "we're secure". Review the rules against real incidents and threat models.

## Sources

- Microsoft Learn, *Cloud Adoption Framework: Azure landing zones* (conceptual architecture, management groups, subscription vending, design areas).
- Microsoft Learn, *Azure Policy documentation*: definition structure, effects, initiatives, exemptions, remediation and enforcement mode.
- Microsoft Learn, *Microsoft Defender for Cloud: regulatory compliance* and the *Microsoft cloud security benchmark*.
- Microsoft Learn, *Azure Monitor: Activity Log* and diagnostic settings; *Azure Resource Graph*.
- Microsoft Learn, *Microsoft Purview* documentation; *Microsoft Entra Privileged Identity Management*.
- Microsoft Learn, *Well-Architected Framework*: security and reliability pillars.
- Azure Verified Modules and the Azure Landing Zones accelerators (Bicep and Terraform) on GitHub; Enterprise Policy as Code on GitHub. Check current status and names.
- PCI Security Standards Council, *PCI DSS v4.0.1* (2024) and its guidance on scoping and segmentation.
- AICPA, *Trust Services Criteria* for SOC 2.
- ISO/IEC 27001:2022, *Information security, cybersecurity and privacy protection: Information security management systems: Requirements*.
- Regulation (EU) 2016/679 (GDPR); UK GDPR and the Data Protection Act 2018; the UK ICO's guidance on personal data breaches.
- Martin Fowler, *TechnicalDebtQuadrant* (martinfowler.com, 2009); Ward Cunningham, *The WyCash Portfolio Management System* (OOPSLA 1992), origin of the debt metaphor.
- The Open Group, *The TOGAF Standard, 10th Edition* (2022), Phase G Implementation Governance and Phase H Architecture Change Management.
- Tanya Reilly, *The Staff Engineer's Path* (O'Reilly, 2022), on making the case for technical investment.
