---
title: Chapter 7 · Governance as code, compliance and technical debt
track: Enterprise Architecture
date: 2026-12-02
summary: A SOC 2 audit, a PCI scope surprise and a public storage account full of claim documents made NexaCorp move from manual checklists to governance as code. It added landing zones, Azure Policy in a pipeline, one control mapped to many frameworks, exceptions with end dates, and a technical debt register that showed the real interest cost.
---

Every box on the checklist says "yes". The auditor nods politely and asks one more question: "What stops a team from changing it the next day?" After this chapter, you can turn a rule into code that checks itself. You can also keep the proof for an audit, and decide what to do with old systems, risks and exceptions.

## Learning objectives

After reading this page, you'll be able to:

- Compare checklists with governance as code.
- Choose between a guardrail and a human approval.
- Explain landing zones and Azure Policy.
- Keep proof for auditors all year.
- Manage technical debt, risk and exceptions.

## In short

**Governance** is how a company makes sure that the things that must be true **stay** true while 22 teams release every day. Examples: data is not public, card numbers are not logged, old runtimes get upgraded.

Most companies do this with **checklists and review meetings**. Checklists are slow for teams and weak for auditors. They prove what someone **said** at one moment, not what was true all year.

> **Related tracks:** [Azure Infrastructure: Ch 2 · Governance as code: Azure Policy, RBAC and deployment stacks](#az-governance-policy). Also see [LLMOps and AI Evaluation: Ch 10 · Enterprise AI governance, compliance and auditability](#llmops-governance).

**Governance as code** turns the rules into automatic **guardrails** (safe limits):

- **Azure Landing Zones** give every workload a ready-made, compliant home inside a **management-group hierarchy** (a tree of subscription groups).
- **Azure Policy** can audit (report), deny, fix or deploy settings automatically. You manage it like any other code, in a repository with a pipeline.
- **Defender for Cloud** shows compliance all the time against standards such as PCI DSS and ISO 27001.
- An **exceptions process** with end dates handles the cases where a rule does not fit.

This chapter also covers another thing nobody owns: **technical debt** (the future cost of shortcuts). You will learn:

- Fowler's **debt quadrant**;
- a **debt register** that records the **interest** (ongoing cost) of each item;
- capacity rules that keep the pay-down going;
- a **risk register** that lets leaders decide which risks to accept, on purpose and in writing.

> **Aha!** A checklist asks people to remember the rule. A guardrail makes the rule impossible to forget. Your job as an architect is to move as many rules as you can from the first kind to the second. Leave the rest to human judgement.

## Words you need

| Word | Simple meaning |
|---|---|
| Governance | Making sure important rules stay true |
| Governance as code | Rules written as code that the platform checks |
| Guardrail | A rule enforced automatically |
| Gate | A point where work waits for a person to say yes |
| Azure Policy | The Azure service that checks and blocks resource settings |
| Landing zone | A ready, safe Azure environment for a workload |
| Management group | A folder for subscriptions; rules flow down from it |
| Compliance | Meeting the rules of a law or standard |
| Control | A step or setting that lowers a risk |
| Evidence | Proof that a control worked |
| PCI scope | The systems that the card security rules apply to |
| Exemption | Permission to break a rule, with an end date |
| Technical debt | Extra work later because of a shortcut now |
| Residual risk | The risk left after controls |
| Risk appetite | How much risk the company is willing to take |

## The organisational crisis

It's month 6 at NexaCorp. One week in the calendar is marked in red: "Auditors here, please be nice."

### Month 6, Tuesday 09:30: the auditor's first question

The audit room is the big one on the fourth floor. Someone has unplugged the good coffee machine so the auditors can use the socket for their laptops. Sanjay has printed his control spreadsheet in colour and spread it across the table. He looks very confident.

Everyone knows how much depends on the next two weeks. Without a clean report, there is no insurer contract. It is the biggest distribution deal anyone has ever offered NexaCorp.

NexaCorp's first **SOC 2 Type II** audit (a check that controls worked over a period) starts this week. A large insurer wants to sell NexaCorp's SMB policies. The contract requires the report. The audit looks at the last six months.

**Sanjay**, the CISO (head of security), has prepared for weeks. He has a control spreadsheet with 140 rows. The wiki has a "cloud security checklist" that every team should complete before go-live. Every quarter, each VP signs that "all controls operated effectively".

The lead auditor starts with a simple request:

> "Show me how you make sure no storage account holding customer data is publicly accessible. And show me evidence that it was true for every day of the observation period, not just today."

Sanjay shows the checklist. Item 14 says: "Storage accounts are private (yes/no)." Every team ticked "yes".

The auditor nods politely. "That tells me what someone answered on the day they answered it. What stops a team from changing it the next day? And how would you know?"

There is no good answer.

### Wednesday 14:10: Arjun's query

**Arjun** is the senior engineer you have been mentoring. He was in the room. He does not trust checklists. That afternoon he runs one Azure Resource Graph query across every subscription. He looks for storage accounts that allow public blob (file) access.

He finds **seven**. Six are harmless: static website files and public documents. The seventh is not harmless.

A team created it in month 2 for a "quick test" while connecting to **ClaimFlow**. One container (folder) in it allows **anonymous read** (anyone can read without signing in). It holds **1,900 claim document exports**, with customer names, addresses and claim details.

The team copied them from production "because test data didn't have realistic edge cases".

Arjun messages you and Sanjay within a minute. Within the hour:

- the container is made private and public access for the account is turned off;
- Sanjay opens a security incident;
- the Data Protection Officer starts a GDPR breach assessment. If a breach must be reported, the 72-hour limit starts when the company becomes **aware** of it.

Then comes the worst discovery. Nobody ever turned on access logging for that storage account. Nobody can prove whether anyone outside NexaCorp read those files. After legal advice, NexaCorp tells the regulator, to be safe.

> **Watch out!** "We can't prove it didn't happen" is one of the most expensive sentences in compliance. If you have no logs, you must assume the worst. Diagnostic settings that send logs to a place where you keep them are a governance control, not just a nice thing for operations.

### Thursday: the PCI scope surprise

NexaCorp takes card payments. The design sends card numbers straight from the customer's browser to the payment service provider (PSP) through **hosted payment fields**. These are input boxes that the PSP runs.

NexaCorp only sees a **token** (a safe code that stands for the card). That keeps NexaCorp's **PCI DSS scope** very small. (PCI DSS is the card industry's security standard. Scope means the systems it applies to.)

On Thursday, a **Qualified Security Assessor (QSA)** does an early check before the real assessment. She asks for a data-flow diagram for every path that touches a card. Amit's team starts drawing one for their payment service and stops halfway.

Two years ago, Amit's team built an **"update your card"** feature for customers whose cards were refused. To release it fast, it sent the full card number to NexaCorp's own API. That API then called the PSP's API.

You met the debug logger in [Chapter 6](#ea-finops), the one that cost £31K a month in log ingestion. It was writing **full request bodies** into the shared Log Analytics workspace.

So for months, full card numbers had been in a workspace that 60 engineers could search.

The QSA explains what this means for scope. Anything that **stores, processes or sends** card data is in scope. So is anything **connected to** those systems, or able to **affect their security**. That now includes:

- Amit's payment service;
- the shared AKS cluster it runs on, and everything else on that cluster;
- the hub network;
- the Log Analytics workspace, and everyone with access to it;
- the CI/CD pipelines that release to all of these.

NexaCorp's PCI scope just grew from "a hosted payment page and a token" to **most of the platform**.

### Friday: the debt nobody owns

While everyone looks at controls, the auditors' tools also list other findings:

- 31 services run on **runtime versions that are out of support**;
- LedgerOne runs on an operating system that will soon get no more security patches;
- 9 services have no automatic scanning of dependencies (libraries they use);
- 140 tickets have the tag "fix before audit", the oldest from three years ago.

**Sandeep** says how engineering feels: "Every one of those tickets was raised by someone who cared. None of them ever beat a feature in sprint planning."

### Friday 16:00: two VPs, one CTO, and you

Sanjay wants a **deployment freeze** (no releases) until the audit ends. After that, he wants a security review of every change.

**Divya** says a freeze would miss the insurer's launch date. That is the very contract the audit is for. "We'd pass the audit and lose the deal."

**Vikram** turns to you.

> "I don't want a freeze and I don't want another committee. I want the rules built into the platform, so teams can move fast **because** the platform won't let them do the dangerous things. Bring me a plan by Monday."

## The framework in plain English

Keep the auditor's question in mind: what stops a team from changing it the next day? Every idea below is a part of the answer.

### Checklists vs governance as code: road signs, guardrails and speed cameras

**In plain English:** governance means the important rules stay true every day, not only on the day someone checked. Governance as code means the platform checks them on every change. So nobody has to remember them, and the proof builds up by itself.

**The everyday example:** think about how a road keeps drivers safe.

- A **road sign** says "Sharp bend, 30 mph". The driver must read it, remember it and obey it. That is a **checklist**.
- A **crash barrier** on the bend stops a car going over the edge, even if the driver did not read the sign. That is a **preventive guardrail**, like an Azure Policy **deny**.
- A **speed camera** does not stop you. It records every car, every day, and sends a fine. That is a **detective control** (it finds problems), like an Azure Policy **audit** that feeds a compliance dashboard.
- A road **designed** with gentle bends and wide lanes means most drivers never get near the barrier. That is a **landing zone**: a safe default environment.

Governance as code uses all four. It relies most on design and barriers, because they work every day without anyone remembering anything.

But a barrier is the same for every car. A policy can be limited to some places, exempted and changed by a pull request. So a barrier that nobody owns can be moved quietly.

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
| When the rule is checked | Once, at go-live | On every deployment and all the time after |
| Who remembers the rule | Every engineer, every time | The platform |
| Evidence for auditors | Screenshots and signatures | Policy compliance history, logs and exports |
| Speed for teams | Waits for reviews | Answer at once in the pipeline |
| Drift (settings changing) after go-live | Nobody sees it | Found, and often fixed automatically |
| Cost to change a rule | Retrain 260 engineers | Change one policy, test it, roll it out |

> **Aha!** Governance as code is **faster** for teams, not slower. A pipeline may fail in 40 seconds with "storage accounts must not allow public blob access, see policy NC-STG-01". That is much quicker than a review meeting two weeks later. That is how you sell it to Divya.

#### Worked example: the ClaimFlow test account, run twice

Replay month 2 in both worlds. The ClaimFlow team has a deadline. It ticks "allow anonymous read" so that a partner's script can get files without a key.

| Step | Checklist world (what happened) | Governance-as-code world |
|---|---|---|
| Team creates the account | Created in seconds, public | The pull-request check fails in about 40 seconds and names NC-STG-01 |
| Team tries the portal instead | Nothing stops them | Azure Policy deny returns `RequestDisallowedByPolicy`; nothing is created |
| Auditor asks for proof in month 6 | A ticked "yes" from go-live | Compliance history with zero non-compliant days |

The team can still run its test. It uses a short-lived SAS token (a temporary access link), or a Sandbox subscription with synthetic (made-up) data.

> **Boundary check:** Azure Policy sees **how a resource is set up**, not what is **inside** it. A private container full of production claim exports is fully compliant. Data controls cover that gap: Purview scans, synthetic test data, and approval before copying production data.

**Edge cases and exceptions:**

- **Data-plane actions get through.** Data-plane means work on the data itself. Azure Policy does not check uploading files or creating a long-lived SAS token. Instead, remove the risky option, for example by disabling shared-key access.
- **The dashboard is late.** Deny acts on the request at once. Compliance views update in cycles (about daily for re-scans; check the docs). See [Azure Infrastructure · Ch 2 — Compliance states and how long they take](#az-governance-policy/h-compliance-states-and-how-long-they-take).

> **Mini-challenge:** NC-STG-01 is assigned at Landing zones. An engineer creates a **private** account. A week later they try to set one **container** to anonymous read. Does it work? And what could they still do that the policy would never catch?

<details><summary>Answer</summary>

It fails. Public access is not allowed at account level, so no container can be public. Turning the account setting back on is an update, and the deny rejects it.

The policy never catches these: copying production exports into the private container, or giving a partner a long-lived SAS token. Both are data-plane actions, so they need data controls.

</details>

### Guardrails vs gates

**In plain English:** a guardrail is a rule the platform enforces automatically, in seconds. A gate is a point where work stops until a person says yes. You want many guardrails and very few gates.

**The everyday example:** automatic passport gates let most travellers through in seconds. The officer in the booth handles the damaged passport and the unusual visa. If you send everyone to the officer, the queue reaches the car park.

The difference: travellers cannot go around passport control. Engineers can find a way around a slow gate, and they will.

"So a gate is a guardrail with a person in it?" asks Divya.

"No," says Ritu. "With a guardrail, you keep driving. At a gate, you switch off the engine and wait."

"I know that place," says Divya. "We waited there for nine weeks."

- A **guardrail** is automatic and always on. It lets you move fast and stops you only at the edge. Teams do not ask for permission.
- A **gate** is a point where work **stops** and waits for a person to decide.

| | Guardrail | Gate |
|---|---|---|
| Example | Azure Policy blocks a public storage account | The CISO approves a new outside company that processes data |
| Decision by | Code | A person or a board |
| Speed | Seconds | Hours to weeks |
| Best for | Rules that are clear, common and testable | Rare, high-risk decisions that need judgement |
| Risk if used too much | Blocks fair special cases (needs exceptions) | Becomes the bottleneck everyone goes around |

On Monday you showed Vikram this rule for NexaCorp:

> **Default to guardrails. Use a gate only when the decision is rare, high-impact, and can't be written as a rule.** Every gate must have an owner and a service level (for example "decided within 3 working days"). It must also have a published list of what it covers.

**Worked example:** in week 3 of month 6, the claims team sends two requests within an hour.

| Request | Type | Who decides | Result |
|---|---|---|---|
| A new storage account for claim photos | Common, and fully written as a rule (private, encrypted, logged, tagged) | Guardrails | Decided in about 40 seconds |
| Sending claim documents to a new OCR (text reading) supplier | Rare; needs judgement about the supplier's security and contract | The CISO's gate, which promises 3 working days | Decided on day 2 |

While they wait, the team builds against the supplier's sandbox (test system) with synthetic documents. Both decisions protect customer data. Only one needed a person.

> **Boundary check:** a gate with a service level is still a queue. If requests arrive faster than the owner can decide them, the queue grows without limit, whatever the promise says. That is how the old board reached nine weeks. When one kind of request keeps coming, turn it into a rule.

**Edge cases and exceptions:**

- **Common but needing judgement**, such as new outside scripts on the checkout page. Make a pre-approved list plus a rule. Use a gate only for things not on the list.
- **The owner is on holiday.** A one-person gate stops when that person is away. Publish a named deputy next to the service level.

> **Mini-challenge:** Guardrail or gate? (1) Every storage account sends logs to a central place. (2) A team wants to process customer data in a US region. (3) Every subscription needs a budget.

<details><summary>Answer</summary>

1. Guardrail. It is fixed automatically with deployIfNotExists.
2. Gate. It is rare, and only a person can judge the GDPR questions about moving data abroad. The allowed-regions policy blocks it until the gate says yes. So the guardrail and the gate work together.
3. Guardrail. The vending pipeline (which creates new subscriptions) refuses a request without a budget.

</details>

> 🔗 **Deep dive:** Some human approval gates really belong in an automated delivery flow. A paved road (a ready, supported way of working) makes the safe way the easy way. See [Agentic SDLC · Ch 9 · The enterprise playbook — Human approval gates](#agentic-enterprise/h-human-approval-gates) and [Agentic SDLC · Ch 9 · The enterprise playbook — The paved road](#agentic-enterprise/h-the-paved-road).

> **Ivory tower alert:** The earlier EA team's 9-week architecture review from [Chapter 1](#ea-what-is) was a **gate** that pretended to be governance. It checked everything, so it had no time to check anything properly. Teams went around it. That is exactly how a public storage account full of claim documents appeared without anyone noticing.

### Azure Landing Zones: a pre-built neighbourhood for every workload

**In plain English:** a **landing zone** is an Azure environment set up in advance, ready for a workload to move in. Identity, network, logging, security and policy are already there.

**The everyday example:** think of a **new housing estate**. Roads, water, electricity, fire hydrants (water points for firefighters) and building rules are in place before anyone builds a house. Each family builds its own house in its own way, inside rules it does not have to think about.

The difference: a house cannot move to another estate overnight. A subscription can change management group in seconds, and all its rules change with it.

The **Azure Landing Zones** design is part of Microsoft's **Cloud Adoption Framework**. It uses a **management-group hierarchy**. Management groups are folders for subscriptions. Policies and access given to a folder are **inherited** by everything inside it.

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
| Owned by | Ritu's platform team | Stream-aligned teams (product teams) |
| Changes | Rare, carefully reviewed | Daily, by teams, inside guardrails |
| Example at NexaCorp | `sub-connectivity-prod`, `sub-management-prod` | `sub-payments-core-prod`, `sub-policy-admin-dev` |

NexaCorp followed these design rules from the Cloud Adoption Framework guidance:

- **Keep the tree shallow.** Add a new management group only when something needs a **different policy**, not to copy the org chart. Teams get reorganised; policy needs do not.
- **Group by archetype (type of workload), not by team.** "Corp", "Online" and "PCI" have different rules. "Payments" and "Policy admin" do not need different folders, only different subscriptions.
- **Sandbox** subscriptions get loose rules, budgets, and no connection to the company network or production data. The ClaimFlow test should have happened there.
- **Decommissioned** is where subscriptions go before deletion. Its policies deny everything.
- **Security** is a newer option. Since July 2025 the reference tree can include a Security management group under Platform, for Microsoft Sentinel and other security tools. Existing setups can add it when it helps. NexaCorp's diagram was made before it.

> **Aha!** The **PCI** management group is the one place where NexaCorp added a level on purpose. Card data workloads need stricter policies, separate networks and tighter access. Under their own folder, those rules apply automatically to anything placed there, and to nothing else. It also makes scope easy to see. A subscription that is not under PCI must not touch card data.

> 🔗 **Deep dive:** A landing zone includes security controls. Examples are managed identities, private endpoints, Key Vault and least privilege (only the access needed). See [Services · Ch 10 · Security, secrets and governance — Step 9: guardrails at scale with governance](#services-security/h-step-9-guardrails-at-scale-with-governance) and [Services · Ch 10 — Least privilege and blast radius](#services-security/h-least-privilege-and-blast-radius).

**Worked example:** vending places `sub-claims-intake-prod` under Landing zones and then Online. It inherits:

- from the NexaCorp root: allowed regions, the security benchmark and Activity Log export;
- from Landing zones: tagging, no public blob access and diagnostics (Template 1).

On day one the team has about a dozen working rules it never asked for. A month later, the claims team lead said: "I forgot the rules were there until one of them saved me."

> **Boundary check:** a landing zone gives a workload a compliant **home**, not a compliant **workload**. The card-number logger ran inside a completely normal subscription.

**Edge cases and exceptions:**

- **Moving a subscription changes its policy.** Its rules and inherited access change at once, and the next deployment may be denied. Review each move and check compliance before you move.
- **There is a depth limit**: up to six management-group levels below the root (check the docs). Trees that copy the org chart hit this limit, and still go out of date at the next reorganisation.

> **Mini-challenge:** Arjun proposes four management groups under Landing zones (Commerce, Policy, Claims, Data) "so each VP sees their own compliance". Your answer?

<details><summary>Answer</summary>

No to the folders, yes to the view. All four would have the **same** policies, so you add a level without adding a rule. Filter compliance by the `capability` tag or by subscription instead. Add a management group only when workloads need a **different policy**, as PCI does.

</details>

### Subscription vending: a landing zone in an hour, not a ticket in a month

**In plain English:** subscription vending is a self-service button for a ready Azure environment. The team makes a short request in a pull request. About an hour later, the environment exists with every safety rule in place.

**The everyday example:** at a good hotel you give your name at the desk. The room is already made up and the smoke alarm is tested. You choose the room type. The hotel decides what every room of that type has. The difference: hotel guests leave, but subscriptions rarely leave on their own.

**Subscription vending** is a self-service process that creates a new application landing zone from a template. You get a new subscription in the right management group, with networking, budgets, tags, access and diagnostic settings already set up. It is the opposite of a ticket queue.

```mermaid
sequenceDiagram
  participant T as Claims team lead
  participant R as Platform repo
  participant P as Vending pipeline
  participant AZ as Azure
  participant FO as Anita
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

The request file is about ten lines long. The team chooses an **archetype** (Corp, Online, PCI or Sandbox) and an environment. The archetype decides which policies apply. So teams do not need to know the list of policies.

> **Try this Monday:** Find out how long it takes today for a team to get a new Azure environment, from request to first deployment. If it is more than a day, teams are reusing old subscriptions, or creating resources wherever they already have access. That is where your ungoverned resources come from.

> **Boundary check:** vending is only as good as its templates. If the Online template forgets diagnostics, vending copies that mistake very fast. And it removes nothing unless the same pipeline also handles the move to Decommissioned.

**Edge cases and exceptions:**

- **Budgets warn; they do not stop spending.** An Azure budget sends alerts at set levels. If you want automation to act, connect the alert to an action group yourself.
- **Sandboxes that never end.** Give each one an `expiresOn` tag, and a job that warns the owner and then moves it to Decommissioned.

> **Mini-challenge:** A team sets `archetype: pci` in its request "because PCI sounds more secure". What should the pipeline do?

<details><summary>Answer</summary>

Stop and send it to a gate. That means Sanjay's approval, and a check that the workload really handles card data. The PCI folder pulls a workload into PCI scope, with more rules, more audits and more training. If it never touches a card, "more secure" here only means "more expensive", with no benefit.

</details>

### Azure Policy in plain English

**In plain English:** **Azure Policy** is the rule engine of the landing zone. A **policy definition** is a rule written in JSON: "if a resource looks like *this*, then do *that*". You **assign** it to a scope (a management group, a subscription or a resource group). It then applies to everything inside that scope, including resources created later.

The "do *that*" part is called the **effect**. These are the effects you will use most:

| Effect | What it does | Analogy | NexaCorp example |
|---|---|---|---|
| **audit** | Allows the resource but marks it non-compliant | Speed camera | In the first month, flag storage accounts without diagnostic logging |
| **auditIfNotExists** | Marks non-compliant if a related resource is missing | An inspector checking that a smoke alarm is there | Audit VMs without the monitoring agent |
| **deny** | Blocks the create or update request | Crash barrier | Deny storage accounts that allow public blob access |
| **modify** | Adds, changes or removes tags or some properties on create or update. It can fix old resources with a remediation (fix) task. | Automatic spell-checker | Copy the `capability` tag from the resource group |
| **deployIfNotExists** | Creates a related resource if it is missing, and can fix old resources | A builder who fits the smoke alarm for you | Create diagnostic settings that send logs to the central workspace |
| **append** | Adds fields to the request | A form that fills in a default | Add a default network rule (today modify is often used instead) |
| **disabled** | Turns the policy off for this assignment | A road sign covered with a bag | Testing a new rule in one subscription only |

Sanjay points at the first row. "Audit lets the bad account through? Then what is it good for?"

"It tells you on Friday who would be blocked on Monday," says Ritu. "So you can call them first."

There are a few more:

- **denyAction**, which blocks certain actions such as deleting a resource;
- **manual**, for controls where a person must confirm that they are done;
- **mutate** (for AKS) and **addToNetworkGroup** (for Virtual Network Manager).

That makes eleven in all. See [Azure Infrastructure · Ch 2 — All eleven effects](#az-governance-policy/h-all-eleven-effects). Check the docs for the current list.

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

A claims engineer deploys a storage account with public blob access on and no `capability` tag. Azure runs **modify** before **deny**. The "if not exists" effects run only after the resource exists:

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

Notice the short time after creation when there are no diagnostics. If that time matters, use deny, so the request must include the setting. The full order is in [Azure Infrastructure · Ch 2 — The order Azure evaluates effects in](#az-governance-policy/h-the-order-azure-evaluates-effects-in).

Three more ideas complete the picture:

- **Initiatives** (also called policy sets) group related policies, so you assign and report them together. NexaCorp has one initiative per archetype ("NexaCorp Online baseline", "NexaCorp PCI baseline"). Each is built on top of Microsoft's built-in initiatives, such as the **Microsoft cloud security benchmark**.
- **Exemptions** remove one scope or resource from an assignment. Each has a category, a reason and an **end date**. **Waiver** means "we accept the risk". **Mitigated** means "it is handled another way". After the end date, the exemption no longer applies.
- **Remediation tasks** apply **modify** and **deployIfNotExists** to resources that existed **before** the policy was assigned. They run under a managed identity (an Azure-managed account) that needs the right permissions.

> **Watch out!** **deny** only stops **new** creates and updates. It does not fix the seven public storage accounts that already exist. For those you need:
>
> 1. an **audit** to find them;
> 2. then a fix through the team's IaC (infrastructure as code) or a remediation task;
> 3. then **deny** to keep them fixed.
>
> The order matters. If you turn on deny first, the next normal deployment of a non-compliant resource will fail, usually at the worst time.

> **Watch out!** **modify** and **deployIfNotExists** change resources outside the team's IaC. The team's Bicep or Terraform may still say something different. Then the next deployment can change it back, or the tool reports drift every time. Where you can, also put the compliant setting in the **paved-road IaC modules** (shared ready-made code), so that policy and code agree.

> **Boundary check:** Azure Policy checks one resource's properties at a time, through **aliases** (names for properties that policy can read). It cannot say "public only if a WAF (web firewall) in another subscription sits in front of it". Rules across resources and business rules belong in pipeline checks, Resource Graph queries or a gate.

**Edge cases and exceptions:**

- **No alias, no rule.** New or preview properties may have no alias. Check before you promise a guardrail. If there is none, use a pipeline check.
- **Remediation needs permissions.** A deployIfNotExists assignment may have a managed identity without the right role. Then it reports non-compliance for ever and fixes nothing. Give the role in the same pipeline.

> **Mini-challenge:** Pick an effect for each:
> (a) every resource has its resource group's `capability` tag;
> (b) every Key Vault sends audit logs to a central place;
> (c) nobody may delete the hub firewall outside the pipeline.

<details><summary>Answer</summary>

- (a) **modify**, plus a remediation task for old resources.
- (b) **deployIfNotExists**, with a managed identity that has enough rights.
- (c) **denyAction** on delete, or a deployment stack with deny settings. See [Azure Infrastructure · Ch 2 — Deployment stacks: lifecycle plus deny settings](#az-governance-policy/h-deployment-stacks-lifecycle-plus-deny-settings).

</details>

### Policy as code: rules in a repository, with a pipeline

**In plain English:** the rules live in Git. They change only through reviewed pull requests. A pipeline tests them and rolls them out to Azure step by step.

**The everyday example:** a restaurant chain tries a new recipe in the test kitchen, then in one branch, then everywhere. If the first branch sends it back, the other 199 never see it. The difference: your test must meet every kind of customer.

A deny policy that only saw daytime deployments can still stop a 02:00 batch job.

At NexaCorp, anyone with access used to click policies into the portal. Nobody knew who changed what. For example, a rule could disappear on a Tuesday, and three people would each think that somebody else had a reason. Now every definition, initiative, assignment and exemption lives in a Git repository owned by Ritu's platform team. It reaches Azure only through a pipeline.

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

These practices make it work:

- **Test policies like code.** In a test management group, deploy one good and one bad resource. Check that the policy allows one and blocks the other.
- **Roll out in rings (stages).** New rules start in audit, or with the assignment's **enforcement mode** set to `DoNotEnforce`. That checks compliance without blocking. Turn on enforcement only when the compliance report shows the effect.
- **Shift left too** (check earlier). Run the same rules against Bicep or Terraform in the **team's** pipeline. Then engineers find out at pull-request time, not at deployment time. Tools such as PSRule for Azure, Checkov or the Terraform checks your teams already use can help. Check what each tool covers today.
- **Treat exemptions as code too.** An exemption is a pull request with an owner, a reason and an end date, reviewed like any other change.

Common starting points are the open-source **Enterprise Policy as Code (EPAC)** project and the policy features of the Azure Landing Zones accelerators (starter kits). Check the current docs for their status and features.

**Worked example:** this is how NC-STG-01 was rolled out.

1. Ring 0 took a day: the good case was allowed and the bad case was denied.
2. It stayed in Sandbox audit for a week.
3. It then ran two weeks in Landing zones audit. This found the 7 non-compliant accounts: 6 website asset accounts and the already-fixed incident account.
4. Deny went live in week 4 with zero new violations. The 6 website accounts had exceptions with end dates.

If deny had gone first, each of those 7 would have been a broken deployment.

> **Boundary check:** rings are slow. A real emergency cannot wait four weeks. So keep a written fast path: deny at a small scope on the same day, approved by the CISO, and then a normal rollout.

**Edge cases and exceptions:**

- **Portal changes fight the pipeline.** A hand edit during an incident gets silently undone by the next run. Let only the pipeline write policy. Copy emergency (break-glass) changes back into Git within a day.
- **Blueprints are being retired.** No new Blueprint assignments since 31 October 2026. No edits to assignments from 31 December 2026. The API is turned off on 31 January 2027. Move to template specs and deployment stacks: [Azure Infrastructure · Ch 2 — Blueprints: what is retiring and when](#az-governance-policy/h-blueprints-what-is-retiring-and-when).

> **Mini-challenge:** A diagnostics rule shows zero violations after two weeks of audit. Before you switch to deny, what one question do you ask?

<details><summary>Answer</summary>

"Has every deployment path run in those two weeks?" A monthly batch or a disaster-recovery runbook may not have run at all, so audit could not see it. That is exactly how month-end broke in the war story below. Run audit across a full month-end, or use deployIfNotExists instead.

</details>

> 🔗 **Deep dive:** For ideas for AI policy assignments, see [Agentic SDLC · Ch 9 · The enterprise playbook — 8. Azure Policy ideas](#agentic-enterprise/h-8-azure-policy-ideas). The ideas cover private endpoints for AI services, turning off local keys, and allowed models and regions. For human approval gates in pipelines, see [Agentic SDLC · Ch 9 — 10. Approval gates in Azure DevOps](#agentic-enterprise/h-10-approval-gates-in-azure-devops).

### Compliance frameworks in plain English

**In plain English:** a compliance framework is a set of promises that an outsider checks. Each asks a slightly different question, but most answers are the same controls.

**The everyday example:** a new house gets visits from the building inspector, the fire officer and the insurer's surveyor. Each has a different form. But one good smoke alarm ticks a box on all three.

The difference: inspectors often accept each other's certificates. Auditors mostly do not, so you still present the proof in each framework's own words.

"Four frameworks," says Seema. "So we pay for the same smoke alarm four times?"

"One alarm, four forms," says Sanjay. "The forms are the boring part. We want to fill them from one list."

Each framework asks one simple question. These are the four NexaCorp cares about most.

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
| **GDPR** (and the **UK GDPR** with the Data Protection Act 2018) | "Do you handle people's personal data legally, using as little as needed and safely, and can you prove it?" | Regulators such as the UK ICO; customers | Records of processing, DPIAs (privacy risk reviews), retention rules, breach log, security measures |
| **SOC 2** | "Do your controls for security (and any other criteria you chose) really work, **over a period of time**?" | Business customers, especially in the US and in financial services | An independent auditor's report. Type I is one point in time. Type II covers a period, often 6 to 12 months |
| **PCI DSS v4.0.1** | "If you touch payment card data, is it protected, and is everything that could affect it protected too?" | Card brands, acquiring banks (the shop's card bank), PSPs | A Report on Compliance by a QSA, or a Self-Assessment Questionnaire, depending on volume and design |
| **ISO/IEC 27001:2022** | "Do you run an organised, risk-based **management system** for information security that keeps getting better?" | Enterprise customers, especially in the UK and EU | A certificate from an approved body, a Statement of Applicability (list of controls you use), internal audits |

Some details that matter for architects:

- **SOC 2** is built on the AICPA's **Trust Services Criteria**: security, availability, processing integrity, confidentiality and privacy. **Security** (the "common criteria") is always included. NexaCorp chose security, availability and confidentiality.
- **PCI DSS v4.0** was released in 2022. **v4.0.1** is a small revision published in 2024. Some requirements were "future-dated" (required only later). They became required on **31 March 2025**. Architects should know one of them: the company must write down and **confirm its PCI DSS scope** at least once every 12 months and after big changes. Check the standard for exact requirement numbers.
- **ISO/IEC 27001:2022** reorganised Annex A into **93 controls** in four themes: organisational, people, physical and technological. New controls include threat intelligence, information security for cloud services, configuration management, data masking and data leakage prevention.

> **Aha!** These frameworks overlap a lot. "No public storage holding customer data" is proof for:
> - SOC 2 access controls;
> - an ISO 27001 Annex A control on limiting access;
> - PCI DSS network and access requirements;
> - GDPR's security of processing.
>
> **Build each control once and map it to many frameworks.** That is the biggest time saver in compliance.

That mapping is a small data model. NexaCorp keeps this one in its GRC (governance, risk and compliance) tool and in the architecture repository.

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

**Worked example:** C-LOG-01 in Template 6 says "administrative actions are logged and retained". One Activity Log export answers SOC 2's monitoring criteria, ISO 27001's logging control, PCI DSS's logging requirements and GDPR's security of processing.

Sanjay's team used to build four evidence packs for that one fact. Now they build one. They use the saved days on the controls that are really weak.

> **Boundary check:** mapping does not mean they are the same. PCI DSS asks for at least 12 months of audit log history, with the latest 3 months available at once. SOC 2's general wording does not. Map each requirement, and let the strictest framework set each value.

**Edge cases and exceptions:**

- **Fixing it now does not remove the past.** A SOC 2 Type II report covers the whole period. So the month-2 public storage account will appear as an exception, with how you found and fixed it.
- **Test data is still personal data.** GDPR still applies when an environment is called "test".

> **Mini-challenge:** Divya asks: "If we switch the deny on today, can the auditor mark the storage control effective for the period?"

<details><summary>Answer</summary>

No. Type II judges whether the control **worked** during the whole period, and for four months it was not enforced. NexaCorp can show that it found the problem, contained it within the hour and told the regulator.

It has also had an automatic control since a stated date. A well-handled exception is normal in a Type II report. Hiding one is not.

</details>

### Audit logs: record what the assessor needs

**In plain English:** an audit log is a record of who did what, and when. Recording everything sounds safest, but it costs speed and storage, and buries the useful lines.

**The everyday example:** a shop camera watches the till and the doors. It doesn't film every shelf from every angle all day.

On a database, each logged statement is extra work on the path that writes data. So start from the question, not from the settings:

1. **List what must be proved.** For example: who read card data, who changed rights, who changed the structure, and failed sign-ins (these come from PostgreSQL's own log, not from pgAudit). Agree this list with the assessor.
2. **Log by class.** In PostgreSQL, the pgAudit extension lets you choose classes such as `role` (rights), `ddl` (structure), `write` and `read`.
3. **Narrow by object.** pgAudit can also audit only chosen tables, through a special audit role. Sensitive tables get detail, and busy harmless ones don't.
4. **Include the powerful accounts.** Administrators may need wider logging than applications.
5. **Protect the log.** Send it off the server, to a store that admins of the database can't edit.
6. **Keep proof that logging was on.** Alert when the setting changes or when logs stop arriving. A gap you can't explain is a finding.

Then measure. Run your normal load before and after, and compare response time and log volume.

**When to log more:** during an incident, or for a short investigation. Set an end date.

**The mistake people make:** they turn on every class to pass the review. The database slows down, someone switches logging off, and now there is no proof at all.

### EU rules on resilience: NIS2, DORA and the Cyber Resilience Act

The four frameworks above are not the whole list. Newer EU laws ask how you survive an attack or outage, and how fast you report it. An architect has to know which ones apply, because they change the design.

**The everyday example:** a theatre needs working fire exits, and also a plan for who calls the fire brigade. Inspectors ask to see both.

This table gives the short version of each law. It isn't legal advice, so ask your legal team what applies to you.

| Law | Who it is mainly for | What it asks, in short |
|---|---|---|
| NIS2 directive | Medium and large organisations in 18 critical sectors | Risk measures, incident reporting, accountable top management |
| DORA regulation (applies since January 2025) | Financial firms in the EU | Manage IT risk, test resilience, control IT suppliers, report incidents |
| Cyber Resilience Act | Makers of products with digital parts, including software sold as a product | Secure by design, handle vulnerabilities, report exploited ones |

NIS2 is a directive, so each EU country writes it into its own law. Details can differ between countries.

**Dates and clocks to remember:**

- NIS2 expects an early warning within 24 hours and a fuller notification within 72 hours.
- Cyber Resilience Act reporting started on 11 September 2026: a 24-hour early warning, then 72 hours.
- Its main duties apply from 11 December 2027.

**What this changes in your architecture:**

1. Keep a list of important services, with an owner and the suppliers behind each.
2. Keep a parts list (SBOM) for what you ship, so you can tell who is affected by a flaw.
3. Make detection and logging good enough to know what happened within hours.
4. Write the reporting path and practise it, including at a weekend.
5. Put reporting and exit terms into supplier contracts.

For illustration, NexaCorp sells a claims tool to EU brokers. Sanjay asks legal whether it counts as a product under the Act. Meanwhile Vikram's teams add an SBOM step to the build.

**When to act:** check scope when you enter a new country or sector, or start to sell software. **Don't** build a separate project for each law. Map them to the controls you already have, then fill the gaps.

**The common mistake** is to treat these as the security team's paperwork. A 24-hour warning is impossible if nobody can say which systems and customers are affected.

### Impact tolerances: proving you can recover in time

Operational resilience means you keep your important services running, or bring them back, when something serious goes wrong. An impact tolerance is the longest disruption a service can suffer before the harm to customers or the market becomes too great. UK and EU financial rules ask firms to show this with evidence. Ask your compliance team which rules apply to you.

It usually goes wrong in the same way. There's a recovery plan, and there are backups, but nobody has run them end to end. A test restores one database and calls it done. The payment service also needs identity, DNS, queues, people and an outside supplier.

**The steps.**

1. Name the services that customers depend on.
2. Set a tolerance for each one, agreed by senior leaders.
3. Map what each service needs, including suppliers and people.
4. Test severe but believable events, such as a lost region or corrupted data.
5. Record the time taken, the gaps, an owner and a date for each gap.

A test record can be short. These numbers are for illustration.

| Scenario | Tolerance | Measured recovery | Result |
|---|---|---|---|
| Payment database corrupted | 4 hours | 6 hours | Gap: restore is too slow |

A technical recovery target, such as a recovery time of one hour for a database, isn't the same thing. The tolerance covers the whole service as the customer sees it.

**How to see that it works.** Keep dated evidence from each test, with real timings. A failed test is still useful if the repair is funded and tested again. If someone outside the team can't follow the evidence, a regulator probably can't either.

### PCI scope reduction: don't protect card numbers you never touch

**The everyday example:** a jeweller who never brings diamonds into the shop needs no safe there. The courier takes them straight to the bank. The shop keeps only a ticket that is worth nothing to a thief.

The difference: the shop window still matters. NexaCorp's page loads the PSP's fields, so scripts on that page can affect card security. PCI DSS v4 has requirements for scripts on payment pages.

How they apply to embedded fields has been revised. Confirm the current position with your QSA.

The cheapest way to secure card data is **never to have it**. PCI DSS applies to systems that store, process or send cardholder data, and to systems connected to them. So the design question is not "how do we protect everything?" It is "how do we make sure card numbers touch as few things as possible?"

The main methods:

- **Hosted payment fields or a hosted payment page** from the PSP. The card number goes from the customer's browser straight to the PSP. NexaCorp's page loads the PSP's fields, but NexaCorp's servers never get the number.
- **Tokenisation**: the PSP sends back a **token** that stands for the card. NexaCorp stores and uses the token for later payments and card updates. A thief cannot use the token outside the PSP.
- **Segmentation** (separation): anything that still must touch card data lives in its own network segment and its own **PCI landing zone**. It has tight access and its own logging.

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

This is the plan you and Sanjay agreed with the QSA:

1. **Stop new card data** reaching NexaCorp. The card-update feature moves to the PSP's hosted fields within three weeks. Until then, the logger is turned off for that endpoint (API address), on the same day.
2. **Find and remove what is already stored.** Purge (permanently delete) the affected log data. Log Analytics can purge personal data; check the current docs and limits. Also search other stores for patterns that look like card numbers.
3. **Prove the new boundary.** Provide an updated data-flow diagram, proof that no NexaCorp system receives card numbers, and a scope confirmation.
4. **Stop it coming back.** Add a pipeline check and a log rule that hides card-number patterns. Add a policy that only subscriptions under the **PCI** management group may hold resources tagged `dataClass: pci`.

The two duplicate payment services from [Chapter 2](#ea-capabilities) made this harder. There were two code paths to check, built by two teams with two sets of habits. The case for merging them got a new argument. Seema finally heard one she liked: "one service in PCI scope instead of two".

> **Boundary check:** tokenisation makes scope smaller. It does not remove PCI DSS. You still complete an assessment, protect the payment page and collect the PSP's compliance proof. A token can still take payments and refunds inside the PSP account. So systems that use it need strong access control.

**Edge cases and exceptions:**

- **Other ways in.** Customers type card numbers into free-text fields, emails and chat. Add pattern scanning and hiding to support tools too.
- **Session replay.** Analytics tools can record what customers type. Leave payment pages out of them.
- **Copies stay after a purge.** Exports and archives are not purged with the workspace. Search everywhere the logs went.

> **Mini-challenge:** Arjun suggests **encrypting** card numbers before logging them, instead of removing the logger. Is the workspace now out of scope?

<details><summary>Answer</summary>

Not if NexaCorp holds the key. Encrypted card data stays in scope for a company that can decrypt it, and key management joins the scope too. The scoping guidance allows exceptions only in narrow cases with no access to the key.

Check the wording with your QSA. If card numbers are removed from the path, there is nothing to protect.

</details>

> **Aha!** Reducing scope is the rare case where security, cost and speed all agree. Less scope means fewer controls, smaller audits, fewer engineers who need special training, and a cheaper platform. When you argue for a design change, "it shrinks our compliance scope" is one of the strongest business arguments you can make.

### Continuous compliance and evidence

**In plain English:** auditors want proof that a rule held every day, kept where nobody could quietly edit it. With continuous compliance, that proof builds up by itself while you run the platform.

**The everyday example:** a stamped service book proves four garage visits. A black box in the car proves how it was driven every day, and insurers set prices on the second. The difference: cloud evidence exists only if someone set up the export before it was needed.

"Was it private on a Tuesday in month 3?" asks an auditor.

Sanjay looks at his printed sheet. "Month 3 has one column," he says. "And it says yes."

Auditors want evidence that a control worked **for the whole period**. Governance as code produces that evidence automatically:

| Evidence the auditor wants | Where it comes from |
|---|---|
| "No public storage accounts holding customer data, every day" | Azure Policy compliance history for the deny and audit assignments, exported daily |
| "Changes to production are authorised" | Pull request approvals and pipeline logs in GitHub or Azure DevOps |
| "Admin access is controlled and reviewed" | Microsoft Entra Privileged Identity Management activation logs and access reviews |
| "Who changed what in Azure" | The **Activity Log**, exported through diagnostic settings to a Log Analytics workspace and long-term storage (the Activity Log itself keeps 90 days by default; check the docs) |
| "Security posture is monitored against the standard" | **Defender for Cloud** regulatory compliance dashboard and its exports |
| "Exceptions are approved and time-limited" | Exemption records in the policy repository, with approvals and end dates |

> **Try this Monday:** Pick your three most important controls. Ask: "If an auditor asked for proof this worked on every day of the last six months, where would it come from?" If the answer is "a screenshot", that control should probably become governance as code.

**Worked example:** auditors usually test a sample. Say the auditor picks 25 dates and 25 production changes (an illustrative sample).

- In the checklist days, team leads chased screenshots for two weeks. There was no answer at all for "no public storage" on a given date.
- By month 12, it is 25 rows from the daily compliance export and 25 pull-request links. The platform team produces them in an afternoon.

> **Boundary check:** evidence is only as good as how long you keep it and whether it can be changed. The Activity Log keeps 90 days by default. So unless you export it, half of a six-month period is gone on audit day. Evidence that any admin can edit convinces nobody. For example, a spreadsheet turns green with one click. Write exports to immutable storage (storage that cannot be changed).

**Edge cases and exceptions:**

- **Exempt is not the same as compliant.** Auditors will ask to see every exempt resource with its approval.
- **Changing a rule during the period** means you cannot compare before and after. Give definitions versions and record the date of each change.

> **Mini-challenge:** The period is months 1 to 6, and the Activity Log export started only in month 6. What can you prove from the Activity Log, and what fills the gap?

<details><summary>Answer</summary>

Only about the last 90 days, roughly months 4 to 6. Pull-request and pipeline history cover changes made through pipelines. Earlier changes made by hand cannot be proved either way, and the management response should say so.

</details>

### Technical debt: the loan you took without reading the terms

**In plain English:** technical debt is the extra work you will pay later because of a shortcut now. Some is a smart trade, like a home loan. Some is a very expensive quick loan that nobody remembers taking.

**The everyday example:** **technical debt** is Ward Cunningham's comparison. When you take a shortcut, you borrow time from the future.

- The **principal** is the work needed to fix the shortcut.
- The **interest** is the extra effort, risk and cost you pay **every month** you do not fix it: slower changes, more incidents, audit findings, harder hiring.

Debt is not always bad. Borrowing to release the insurer launch on time can be a great decision. The problem is debt that nobody chose, nobody recorded and nobody is paying back.

A bank tells you the interest rate when you sign. Software debt hides its rate. Some debt has a cliff (a sudden big cost) instead. An out-of-support runtime costs almost nothing until the day patches stop.

Martin Fowler's **technical debt quadrant** (four boxes) sorts debt with two questions. Was it **deliberate** (on purpose) or **inadvertent** (by accident)? Was it **prudent** (sensible) or **reckless** (careless)?

| | **Deliberate** | **Inadvertent** |
|---|---|---|
| **Reckless** | "We don't have time for design." | "What's layering?" |
| **Prudent** | "We must ship now and deal with the consequences." | "Now we know how we should have done it." |

This is how Arjun placed some of NexaCorp's debt items on the chart. The x-axis goes from inadvertent to deliberate. The y-axis goes from reckless to prudent.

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

The quadrant tells you **how to talk about** an item, not only how to fix it:

- **Prudent and deliberate** debt needs a **repayment plan**, like any loan. Example: the policy-admin monolith, kept on purpose to release faster.
- **Prudent and inadvertent** debt needs a **learning culture**, not blame. Example: a data store choice that looked right with what the team knew then.
- **Reckless** debt needs **guardrails**, because good intentions will not stop it next time. Examples: sending card numbers to an API to release faster; copying production data into a test storage container.

#### The debt register: principal, interest and a decision

NexaCorp's 140 "fix before audit" tickets had one problem: they all looked equally important. Arjun and you replaced them with a **debt register**. Every item records its **interest**, so you can compare it with features.

The key columns:

- **Principal**: the work to fix it, in engineer-weeks.
- **Interest**: what keeping it costs per month. This means lost engineering time, incident risk, cloud cost, audit exposure or blocked roadmap items. Put a pound figure on it where you can, even a rough one.
- **Decision**: **pay down**, **carry** (keep on purpose, with a review date), or **write off** (retire the system instead).

This gives a simple order of priority. **Pay first the items with the highest interest for each unit of principal.** Compare two fixes. One takes two weeks, saves £8K a month and removes an audit finding. It is better than a six-month rewrite that saves £10K.

**Worked example:** take the two items above.

| | Item A | Item B |
|---|---|---|
| Cost to fix | 2 engineer-weeks | about 26 engineer-weeks |
| Saving each month | £8K | £10K |
| Saving for each engineer-week | about £4K a month | about £0.4K |
| Total saved by month 12, if both start today | £8K × 11 = £88K | £10K × 6 = £60K, and only after six months of work |

Item A also frees 24 engineer-weeks for the next items in the register. Item B is not wrong. It goes on the roadmap with its interest written down.

#### Capacity rules: the 20% habit

Debt never wins sprint planning by itself, because the feature always looks more urgent this week. The common fix is a **fixed share of capacity**. NexaCorp agreed:

- **About 20%** of each team's capacity goes to debt, upgrades and operability (making it easier to run), every sprint. Teams choose register items. But anything rated **high** interest or **compliance-critical** goes first.
- In some quarters, a team can **save up** the 20% for a bigger item, agreed with its product manager.
- Debt items above about 6 engineer-weeks do not fit in 20%. They go on the **technology roadmap** from [Chapter 5](#ea-tech-strategy) with their interest written down, and compete openly with features.

> **Watch out!** "20%" is a habit, not a law of nature. Some teams with very old systems need 40% for a quarter. A brand-new service might need 10%. What matters is that the share is **clear, protected and visible**. Then debt is not paid only when something breaks.

> 🔗 **Deep dive:** To modernise an old system step by step, without one big rewrite, see [Design Patterns · Ch 6 · Strangler fig, branch by abstraction and ACL — Pattern: Strangler Fig](#dp-strangler-acl/h-pattern-strangler-fig). For a principal-level answer on tech-debt strategy, see [Services · Interview · Principal — Q43](#services-interview-principal/h-q43-what-s-your-strategy-for-tech-debt-and-a-modernisation-roadmap).

> **Boundary check:** not everything awkward is debt. A bug is a bug. A design you would just do differently today is not debt unless it costs you something every month. For example, "I don't like these folder names" is not debt. "Each release takes two hours longer because of them" is. If you cannot name the interest, it does not belong in the register.

**Edge cases and exceptions:**

- **Sudden interest.** End-of-support dates make quiet debt critical on a known day. Add a deadline column and sort by it too.
- **Growing principal.** Each feature built on a shortcut makes the fix bigger, as the two payment services showed.
- **Writing off is better than paying** when retiring the system is cheapest. This links to the TIME model in [Chapter 5](#ea-tech-strategy).

> **Mini-challenge:** Place these on Fowler's quadrant: (1) load tests were skipped for the insurer launch, recorded in an ADR with a booked follow-up; (2) a team built its own retry library. It did not know the platform had one.

<details><summary>Answer</summary>

1. Prudent and deliberate: a recorded trade with a repayment plan.
2. Inadvertent and closer to prudent: they did their best with what they knew. The fix is to make the platform library easy to find, through the paved road and tech radar, not blame.

</details>

### Risk management: deciding which risks to keep, on purpose

**The everyday example:** a family deals with risks in four ways. It insures the house (transfer). It fits a smoke alarm (reduce).

It keeps no petrol in the kitchen (avoid). It lives with the chance of a broken window (accept). The difference: families rarely write their choices down.

A company must, because the person who accepted the risk may have left when it happens.

You cannot and should not remove every risk. **Risk management** is how leaders decide, in writing, which risks to reduce, which to transfer, which to avoid and which to **accept**.

- A **risk register** lists risks. Each has a likelihood, an impact, current controls, the **residual** risk (what is left after controls), an owner and a treatment.
- **Risk appetite** is a statement from the top about how much risk of each type the company is willing to carry. NexaCorp's board approved this one in month 7:

| Risk type | Appetite | What it means for architects |
|---|---|---|
| Exposure of customer personal or card data | **Very low** | Guardrails that deny, not only audit. No exceptions without the CISO and an end date |
| Regulatory non-compliance | **Low** | Controls mapped to frameworks, with evidence all the time |
| Service availability | **Moderate** | SLOs (reliability targets) per capability; short slow-downs accepted outside peak |
| Delivery speed and innovation | **Moderate to high** | Teams can experiment in Sandbox and with feature flags |
| Technology cost | **Moderate** | Unit-cost targets from [Chapter 6](#ea-finops), not strict limits on everything |

> **Aha!** A risk appetite statement is the best defence against an ivory tower (rules made far from real work). Without one, every security person says "no" by default, and every product person says "yes". With one, the question becomes "is this within the appetite the board set?", and most decisions become easy. For example, Divya wants to try an idea in Sandbox with made-up data. The board said "moderate to high" for that, so she can start today.

**Worked example:** this is how R-017 in Template 5 was scored.

- Before controls: likelihood 4 (it had already happened) and impact 5. Inherent risk (before controls) = 4 × 5 = 20.
- The deny policy, logging, synthetic data and the scans cut likelihood to 1.
- Impact stays 5, because a breach would hurt just as much.
- After controls: residual = 1 × 5 = 5.

Controls usually change likelihood. Only design changes change impact, such as not holding the data at all.

> **Boundary check:** these scores are a ranking, not a measurement. Two risks with the same score may need very different treatment. So use the score to sort and the appetite to decide.

**Edge cases and exceptions:**

- **Small risks add up.** Forty low-rated exceptions on customer-data controls can add up to one high risk. Review them as a group.
- **"Owned by IT" means owned by nobody.** Name a person who can pay for the treatment.

> **Mini-challenge:** Risk X is a slow internal report (likelihood 5, impact 2). Risk Y is card data in a log again (likelihood 2, impact 5). Both score 10. You can pay to fix one. Which?

<details><summary>Answer</summary>

Y. The appetite for card-data exposure is "very low". The appetite for availability is "moderate". The appetite statement decides between equal scores. That is what it is for.

</details>

### Exceptions with an expiry date

**In plain English:** an exception is permission to break a rule for a limited time, for a good reason, with something else covering the risk. The end date stops "temporary" becoming "permanent". For example, the marketing team may serve its public brochures the old way, but only until the new way is ready.

**The everyday example:** a library book has a due date. You renew once online. The second time, you talk to the librarian. The difference: a late book costs a fine. An expired exemption simply stops applying, and with a deny policy the resource's next update is blocked.

Every guardrail will meet a fair case that it does not fit. Without an exceptions process, teams wait for weeks or find a way around the rule. With a weak process, exceptions pile up and never close. NexaCorp's process has five rules:

1. Every exception has an **owner**, a **reason**, **compensating controls** (other protections) and an **expiry date**. The limit is 90 days for high-risk controls and 180 days for others.
2. Who approves depends on risk: the platform team for low risk, the CISO for anything touching customer or card data.
3. Exceptions are stored as **Azure Policy exemptions in the policy repository**. So people can see and review them, and they end automatically.
4. Seven days before the end date, the owner gets a reminder. They can **renew once** with a new reason. A second renewal goes to the risk register as an accepted risk. The executive who owns that risk type signs it.
5. The number and age of open exceptions is a measure in the monthly governance review.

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

> **Ivory tower alert:** If getting an exception takes longer than fixing the problem, you have built a gate, not a guardrail. NexaCorp's target is a decision within **2 working days** for low-risk requests. Exceptions are a safety valve, and a valve that does not open is useless.

**Worked example:** EX-2026-041 was merged on day 0 with `expiresOn` 90 days later.

- On day 83 the marketing team lead got the reminder.
- If nobody had acted, on day 91 the brochures would still be served, because deny blocks requests, not existing resources.
- But the account would show as non-compliant, and the team's next deployment that touched it would fail.

In fact, the Front Door migration finished in month 8 and the exemption closed early. Good exceptions end that way: fixed, not expired.

> **Boundary check:** an exemption removes a control. It does not add one. Compensating controls are only promises until something checks them. That is why EX-2026-041 includes a weekly personal-data scan.

**Edge cases and exceptions:**

- **Scope too wide.** An exemption on a whole subscription also covers next month's resources that nobody has reviewed. Exempt the smallest scope that works.
- **Initiatives need care.** An exemption on an initiative assignment covers every policy in it, unless it names specific definitions.

> **Mini-challenge:** EX-2026-041 ends on a Friday. At 17:00 the marketing team's deployment is denied, and a launch page is due on Monday. What are their options, best first?

<details><summary>Answer</summary>

1. Finish the Front Door migration, if it is nearly done.
2. If not, use the one renewal: a pull request approved within the 2-working-day target.
3. Or release the launch page without touching that account.

Never ask an admin to delete the assignment "just for the weekend". That is how the 400-exception war story began.

</details>

### Putting it together: the 90-day plan Vikram approved

On Monday you brought Vikram a plan that answered both Sanjay (fix the controls, with evidence) and Divya (no freeze, launch on time). Teams kept releasing the whole time. Under them, the platform became stricter.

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

This is how the change felt to the claims team. That is how you will know if governance is working.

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

Too much governance slows teams, and too little causes harm. The right amount depends on what you have to lose. For example, a page with opening hours needs less care than 1,900 claim documents.

**Think of it like this:** a railing on a bridge protects everyone without stopping them. A guard who checks each walker causes a queue.

> [!TIP]
> Start a new rule in audit mode. It shows what would be blocked before anything is.

### When to use it

| Trigger | Typical threshold | NexaCorp |
|---|---|---|
| Regulated data or payments | Any large amount of personal data, any card data, money or health data | Yes: GDPR, PCI DSS |
| Customers demand outside proof | Customers require SOC 2, ISO 27001 or similar | Yes: the insurer's contract |
| Many teams creating cloud resources | More than about 5 teams with their own subscriptions | Yes: 22 teams |
| Drift and incidents from wrong settings | Public resources, missing logs, unmanaged secrets found more than once | Yes |
| Debt is blocking delivery or audits | Unsupported runtimes, repeat audit findings, "fix before audit" backlogs | Yes |

**Rule of thumb:**

- A few basic policies (public access, logging, allowed regions, tags) are worth it from the **first** production subscription.
- A full landing-zone tree with vending usually pays off from about **5 teams or 10 subscriptions**.
- A formal GRC programme with control mapping usually starts with the **first external audit**.

### When NOT to use it (or not yet)

"A friend has a startup," says Sandeep. "Three people, one subscription. Shall I send them our whole management-group tree?"

"Only if you want to lose a friend," says Ritu. "Send the first row of this table."

| Situation | Why heavy governance hurts | Do this instead |
|---|---|---|
| A three-person startup with one subscription | A management-group tree and EPAC are extra work nobody can maintain | A few built-in policies, a budget, and the security defaults |
| Sandbox and experiments | Rules that deny a lot stop learning | Loose rules, no production data, no company network, budgets and automatic expiry |
| A new rule with unknown effect | Deny on day one breaks deployments and trust | Audit for two to four weeks, then deny |
| Matters of taste | Policies that force naming styles, preferred SKUs (product sizes) or one team's favourite pattern | Paved-road defaults and documentation, not deny |
| Controls nobody can explain | A policy whose reason nobody remembers gets turned off at the first problem | Every policy links to a control, a risk and an owner |

> **Ivory tower alert:** A governance team that writes 400 deny policies has rebuilt the 40-page architecture document, only now it blocks deployments. Teams will ask for Owner rights on management groups, or exemptions for everything. Or they will move workloads to SaaS tools outside your tenant. Measure governance by **risk reduced for each unit of friction** (extra trouble), not by the number of policies.

### Hard boundaries and failure modes

| Failure mode | What it looks like | Guardrail |
|---|---|---|
| **Compliance theatre (show only)** | Passing the audit is the goal; controls exist only on paper | Measure controls by continuous evidence, not by sign-offs |
| **Deny everything** | Hundreds of deny policies; teams cannot deploy fair designs | Deny only for rules critical to risk appetite; audit and paved-road defaults for the rest |
| **Policy in the portal** | Rules changed by hand, no history, no tests | Policy as code with rings; most people can only read in the portal |
| **Too many exceptions** | Exemptions with no end date; hundreds open | End dates, one renewal, then risk acceptance by an executive |
| **More and more gates** | Every worry becomes a required review step | Each gate needs an owner, a service level and a list of what it covers |
| **Debt register nobody uses** | Items written down and never touched | Interest written down, 20% capacity, quarterly roadmap review |
| **One list per framework** | Separate control lists for SOC 2, ISO and PCI | One control library mapped to many frameworks |
| **Tree copies the org chart** | Management groups per department; every reorganisation means moving subscriptions | A tree based on archetypes, shallow and stable |

> **Watch out!** Governance as code can create **false confidence**. A green compliance dashboard means "the rules we wrote are met", not "we're secure". The public storage account and the card-number logger both broke rules that nobody had written down. At least twice a year, check the rules against real incidents and threat models (lists of possible attacks).

### How to choose: one rule

> **Automate what's clear and common as a guardrail. Keep human gates for what's rare and requires judgement. Give every rule an owner, a reason and a way out with an expiry date.**

## Templates and artefacts

All six templates are filled in with NexaCorp content. Copy them and change the details. You can also find them in the [template library](#ea-templates).

### Template 1: management-group and policy design

```markdown
# NexaCorp management-group and policy design (v2)

Owner: Ritu (Platform) · Security approver: Sanjay · ADR: ADR-034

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

Requested by: Sanjay (CISO) · Platform owner: Ritu · Date: month 6, week 2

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
Requested by: marketing web team lead · Approved by: Sanjay (CISO)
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
| TD-01 | Card update posts card numbers to our API | Reckless, deliberate | 3 | PCI scope across the platform; audit finding | Critical | Amit | Pay down now | Weekly |
| TD-02 | Two payment services with overlapping scope | Reckless, inadvertent | 26 | about £20K cloud + 2 engineers' upkeep; double PCI review | High | Sandeep | Roadmap Q3 (ADR-0013) | Monthly |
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

Category: Data protection · Owner: Sanjay (CISO) · Executive owner: Vikram (CTO)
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
| C-DAT-05 | Detective   | Defender for Cloud scans for personal data in non-prod (Chapter 8) |

## Treatment
Reduce. Target residual score ≤ 5 by month 8.

## Review
Monthly in the governance review; immediately after any related incident.
```

### Template 6: compliance control mapping

| Control ID | Control statement | Implementation | Evidence | SOC 2 | ISO/IEC 27001:2022 | PCI DSS v4.0.1 | GDPR |
|---|---|---|---|---|---|---|---|
| C-ACC-07 | Customer data stores are not publicly accessible | Azure Policy deny NC-STG-01 at Landing zones | Daily policy compliance export | CC6 logical access | Annex A access restriction; network security | Network security controls; restrict access | Art. 32 |
| C-LOG-01 | Administrative actions in Azure are logged and retained | Activity Log exported by deployIfNotExists to central workspace and archive | Workspace retention settings; sample queries | CC7 system monitoring | Annex A logging; monitoring activities | Log and monitor all access | Art. 32 |
| C-CHG-01 | Production changes are reviewed and approved | Branch protection and pipeline approvals | PR and pipeline history | CC8 change management | Annex A change management | Secure software and change control | Art. 25, 32 |
| C-PAN-01 | No NexaCorp system receives full card numbers | PSP hosted fields and tokens; redaction rule; pipeline check | Data-flow diagram; scan results; scope confirmation | CC6 | Annex A data masking; data leakage prevention | Protect stored account data; scope confirmation | Art. 25 |
| C-IAM-02 | Privileged access is just-in-time and reviewed | Entra PIM, quarterly access reviews | PIM activation logs; review records | CC6 | Annex A privileged access rights | Identify users and authenticate access | Art. 32 |
| C-VUL-01 | Runtimes and dependencies stay in support | Debt register TD-03; dependency scanning in CI | Scan reports; register history | CC7 | Annex A technical vulnerability management | Secure systems and software | Art. 32 |

The criteria and requirement references are shortened here. In your GRC tool, map them to the exact clause numbers from the current standards.

## The Microsoft and Azure ecosystem

Nearly every idea in this chapter has a Microsoft tool behind it. Follow one policy change through the picture, from the pull request to the dashboard.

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

"Thirteen rows," says Vikram. "Which one do I open on Monday morning?"

"Defender for Cloud," says Ritu. "The auditor opens it first, too. It's nice to know what they will see."

| Concept | Microsoft tool | How NexaCorp uses it |
|---|---|---|
| Landing-zone design | **Cloud Adoption Framework** and the **Azure Landing Zones** conceptual architecture | The management-group tree and archetypes |
| Landing-zone deployment | **Azure Landing Zones accelerators** in **Bicep** or **Terraform**, more and more built on **Azure Verified Modules** (names and packaging change; check the current docs) | Ritu's platform repo starts from the Terraform accelerator |
| Subscription vending | The CAF subscription-vending guidance and modules (Bicep and Terraform) | Self-service landing zones through a pull request |
| Rules | **Azure Policy**: definitions, initiatives, assignments, exemptions, remediation tasks, enforcement mode | Every guardrail in this chapter |
| Policy as code | **GitHub** or **Azure DevOps** pipelines; community tools such as **Enterprise Policy as Code** (check its current status) | Rings, tests and exemptions as pull requests |
| Continuous compliance | **Microsoft Defender for Cloud** regulatory compliance dashboard, with the **Microsoft cloud security benchmark** by default, and other standards you add, such as PCI DSS, ISO 27001 and SOC 2 (availability varies; check the current list) | The auditor's first screen |
| Audit trail | **Azure Monitor**: the **Activity Log** exported through diagnostic settings; resource logs; Log Analytics | Evidence of who changed what |
| Inventory and drift | **Azure Resource Graph** | Arjun's public-storage query, now a scheduled check |
| Identity governance | **Microsoft Entra ID**: Privileged Identity Management, access reviews, Conditional Access | Admin access only when needed, with evidence |
| Data protection | **Microsoft Purview**: sensitivity labels, DLP (stops data leaving). For a catalogue, use the **OneLake catalog**: the catalogue part of Purview retires in November 2027 | Finding personal and card data where it should not be. Covered in [Chapter 8](#ea-data) |
| Work tracking | **Azure Boards** or **GitHub Issues and Projects** | The debt register and exceptions as tracked work items |
| Architecture repository | EA tools such as **SAP LeanIX** or **Ardoq** | Linking applications to capabilities, controls and risks, depending on product features. Check what your edition supports |
| Design review | **Well-Architected Framework** security and reliability pillars | Questions in the ADR template |

This is Arjun's query. It is now a scheduled check that posts to the security channel. Property names can differ between API versions, so test it in your tenant:

```kusto
resources
| where type =~ 'microsoft.storage/storageaccounts'
| extend publicBlob = tobool(properties.allowBlobPublicAccess)
| where isnull(publicBlob) or publicBlob == true
| project subscriptionId, resourceGroup, name, location, tags
| order by subscriptionId asc
```

This is an exemption, stored as code in the policy repository. It shows only the shape. The end date is set 90 days after approval:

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

> 🔗 **Deep dive:** For taking data stores off the public internet with private endpoints, see [Services · Ch 10 · Security, secrets and governance — Step 4: get the data stores off the internet](#services-security/h-step-4-get-the-data-stores-off-the-internet). For the checklist for each service, see [The new-service security checklist](#services-security/h-the-new-service-security-checklist).
>
> For governance for AI agents and the AI gateway, see [Agentic SDLC · Ch 9 · The enterprise playbook — Guardrails checklist](#agentic-enterprise/h-guardrails-checklist) and [Agentic SDLC · Ch 11 · Agent security and the threat model](#agentic-security). Data residency means where data must stay. For its rules in multi-region designs, see [System Design · Ch 11 — Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty).

## War stories

Three stories from NexaCorp. In each one, somebody had a reason that sounded good.

> [!WARNING]
> Don't switch a policy from audit to deny without a safe rollout. It can stop critical work.

> **War story:** **The deny that broke month-end.** In month 7, on a Thursday afternoon, the platform team changed one policy across Landing zones. They switched "diagnostic settings required" from audit to deny. They skipped the audit ring because "everyone already complies".
>
> The policy-admin team's month-end batch created temporary storage accounts with an old script. That script did not set diagnostics. Month-end billing failed at 02:00 on Friday.
>
> **Lesson:** every new deny goes through audit first. Before you enforce it, the compliance report must show zero violations from **every** deployment path, including scripts and batch jobs. The fix was a **deployIfNotExists** policy for diagnostics, not a deny.

> **War story:** **Four hundred exceptions.** Before your time, NexaCorp once tried policy with deny for everything and exemptions with no end date. Within a year there were over 400 exemptions, several for whole subscriptions. In effect, the rules were switched off. The auditors treated the exemption list as the real set of controls.
>
> **Lesson:** an exemption without an end date is a deleted rule with extra paperwork. NexaCorp now tracks the age of open exceptions in the monthly governance review. Any exception renewed twice becomes an executive risk acceptance.

> **War story:** **The debt item that paid for itself.** Arjun's debt register showed that TD-03 was not only an audit finding. TD-03 is the 31 services on out-of-support runtimes. Each one had its own patched base image, its own vulnerability exceptions and its own build problems. This cost about two engineer-days a month across teams. Upgrading them with the 20% rule took four months. The SOC 2 finding closed, and the interest stopped. When you showed it to Seema, you started with the interest, not the runtime versions. She asked why nobody had done it years ago.
>
> **Lesson:** debt with a stated interest gets money. Debt described only in technical words does not. You will see this again in [Chapter 10](#ea-exec-communication).

## Interview corner

Arjun practises the first question with you. "First, I'd stop all releases," he says.

"And what does Divya say?" you ask.

Arjun thinks for a moment. "Can I start again?"

**Q1. Your company relies on manual security checklists and has a SOC 2 Type II audit in three months. What do you do?**

Do not freeze delivery.

1. Map the checklist items to controls. Pick those that can be written as rules: public access, encryption, logging, allowed regions, tags.
2. Create them as Azure Policy in audit mode at the right management-group scope.
3. Fix what does not comply through the teams' IaC.
4. Switch the critical ones to deny, with an exceptions process.

Make sure evidence builds up all the time: policy compliance history, Activity Log exports, pull-request approvals, PIM logs. Keep human gates only for rare decisions that need judgement. More in [Interview bank · Tier 1](#ea-interview-tier1).

**Q2. How would you reduce PCI DSS scope for a platform that takes card payments?**

Stop card numbers reaching your systems. Use the PSP's hosted fields or hosted page and store only tokens. Put anything that must still touch card data into its own landing zone with stricter policies.

Find and remove card data that is already stored, especially in logs. Write down the data flows. Confirm scope at least every year and after big changes, as PCI DSS v4 requires.

Reducing scope lowers cost, audit work and risk at the same time, so it is an easy business case.

**Q3. What's the difference between a guardrail and a gate, and when do you use each?**

A guardrail is automatic and always on, such as an Azure Policy deny. A gate is a point where a person decides, such as the CISO approving a new data processor. Use guardrails for rules that are clear, common and testable.

Use gates only for rare, high-impact decisions that need judgement. Every gate needs an owner, a service level and a published scope. If not, it becomes the bottleneck that teams go around.

**Q4. How do you get technical debt funded?**

Record it in a register with **principal** and **interest**. Put the interest in business words: engineering time, incident risk, cloud cost, audit exposure, blocked roadmap items. Sort it with Fowler's quadrant.

Then you know if it needs a repayment plan, a guardrail or only learning. Protect a fixed share of capacity (about 20% is common) for smaller items. Put large items on the technology roadmap with their interest written down, where they compete openly with features. See [Interview bank · Tier 2](#ea-interview-tier2) for modernisation scenarios.

**Q5. How do you stop governance becoming an ivory tower?**

Make the paved road the easiest road: subscription vending, compliant IaC modules, and policies that give clear, fast feedback in the pipeline. Start every rule in audit. Give every rule an owner, a reason and an exception path with a time limit.

Measure governance by risk reduced and by friction (time to get a new landing zone, time to decide an exception). Do not measure it by the number of policies. Executive-level scenarios are in [Interview bank · Tier 3](#ea-interview-tier3).

## Check your understanding

1. A **deny** for public blob access is assigned today. What happens to the six public accounts that already exist?

<details><summary>Answer</summary>

Nothing at once: deny blocks creates and updates. They show as non-compliant, and their next update is denied. Find them in audit. Fix them, or give them exceptions with end dates. Then let deny keep them fixed.

</details>

2. Guardrail or gate: the allowed-regions policy, and the CISO approving a new data processor?

<details><summary>Answer</summary>

The policy is a guardrail: automatic and based on a rule. The approval is a gate: rare and needs judgement. So it needs an owner, a service level and a published scope.

</details>

3. What's the test for adding a management group?

<details><summary>Answer</summary>

Are there workloads that need a **different policy**? Copying the org chart adds depth without rules, and it breaks at every reorganisation.

</details>

4. What happens if a new rule goes straight to deny?

<details><summary>Answer</summary>

Existing non-compliant resources fail at their next normal deployment, often in a path nobody thought of, like month-end. First run audit long enough to see every path run.

</details>

5. Why do hosted fields and tokens make the PCI audit cheaper, not just safer?

<details><summary>Answer</summary>

If no NexaCorp server gets a card number, most of the platform leaves scope. There are fewer controls to prove, fewer people to train and a smaller assessment.

</details>

## Key takeaways

- A checklist proves what someone **said**. Governance as code proves what was **true**, every day, and gives teams faster feedback.
- **Guardrails by default, gates by exception.** Every gate needs an owner, a service level and a published scope.
- **Azure Landing Zones** give every workload a compliant home. Keep the management-group tree **shallow** and **based on archetypes**, not a copy of the org chart. **Subscription vending** makes the compliant way the fastest way.
- Each **Azure Policy** effect has a job: **audit** to see, **deny** to prevent, **modify** and **deployIfNotExists** to fix. Group them in **initiatives**, roll out in **rings**, and manage everything, exemptions too, **as code**.
- **Build each control once and map it to many frameworks**: GDPR, SOC 2, PCI DSS v4.0.1 and ISO/IEC 27001:2022 overlap a lot.
- The best PCI control is **not having card data**: hosted fields, tokenisation and segmentation reduce scope, cost and risk together.
- **Exceptions need end dates.** An exemption without one is a deleted rule.
- Track technical debt with **principal and interest**, sort it with **Fowler's quadrant**, protect **capacity** to pay it down. Put large items on the **roadmap**.
- A **risk appetite** approved by the board turns endless "yes or no" arguments into "is this within appetite?"
- A green dashboard means "our rules are met", not "we're secure". Check the rules against real incidents and threat models.

## Next steps

- [Chapter 8 · Data governance: owners, products and contracts](#ea-data)
- [The template library](#ea-templates)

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
- European Commission, [NIS2 Directive](https://digital-strategy.ec.europa.eu/en/policies/nis2-directive) and [Cyber Resilience Act reporting](https://digital-strategy.ec.europa.eu/en/policies/cra-reporting).
- EUR-Lex, Regulation (EU) 2022/2554 (DORA).
- [PostgreSQL Audit Extension (pgAudit)](https://github.com/pgaudit/pgaudit)
