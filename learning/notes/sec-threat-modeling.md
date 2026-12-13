---
title: Chapter 6 · Practical threat modelling with STRIDE
track: Security and Identity
date: 2026-12-02
summary: How to run a 60-minute threat-modelling session before code is written, draw data-flow diagrams with trust boundaries, apply STRIDE per element, build attack trees, score risk honestly, map mitigations to controls and keep the model alive, with a complete, filled-out threat model for VaultPay's instant payouts and a blank template to copy.
---

## In short

Threat modelling is **thinking about what could go wrong while it's still cheap to change**. It's not a document for auditors, a tool you buy or a week-long workshop. At its smallest, it's four questions, asked by the people building the thing, before they build it:

1. **What are we working on?** Draw it: a data-flow diagram with trust boundaries.
2. **What can go wrong?** Walk each element with STRIDE: Spoofing, Tampering, Repudiation, Information disclosure, Denial of service, Elevation of privilege.
3. **What are we going to do about it?** Mitigate, eliminate, transfer or accept each threat, with an owner.
4. **Did we do a good enough job?** Check the mitigations exist, test them, and revisit the model when the design changes.

Those four questions come from Adam Shostack's work and the 2020 Threat Modeling Manifesto. Everything else in this chapter (DFDs, STRIDE tables, attack trees, risk scores, tools) is a way of answering one of them well.

This chapter follows VaultPay's **instant payouts** feature from "we ship on Monday" to a 60-minute session that found four launch-blocking threats, and on to a model that lives in the repository next to the code. You get:

- a facilitator's agenda for a 60-minute session;
- how to draw a DFD in Mermaid, with trust boundaries;
- STRIDE per element, with the categories that apply to each element type;
- attack trees for the goals that matter most;
- risk scoring that's honest about its limits (and why DREAD fell out of favour);
- mitigations mapped to OWASP, PCI DSS and SOC 2 controls;
- tools, including the Microsoft Threat Modeling Tool and threat modelling as code;
- a **complete, filled-out threat model** with 25 threats, owners, residual risk and a review date;
- a **blank template** you can copy into your own repository.

> 🔗 **Deep dive:** threat modelling for AI agents (prompt injection, the lethal trifecta, excessive agency) is covered in Agentic SDLC: [Start with a threat model, not a settings file](#agentic-security/h-start-with-a-threat-model-not-a-settings-file), and for LLM applications in [Chapter 8](#sec-owasp-llm). Where accepted risks go after the session is covered in Enterprise Architecture: [Risk management: deciding which risks to keep, on purpose](#ea-governance/h-risk-management-deciding-which-risks-to-keep-on-purpose).

## The breach or audit failure

### Month 4, Thursday 17:20: "We ship on Monday"

It's 17:20 and the office is emptying. On the big screen by the payments team's desks, the launch checklist for Monday has eleven green ticks: load test passed, feature flag created, runbook written, support briefed. Row twelve says "Threat model: link" and the cell next to it is empty. Nobody has noticed, because nobody reads row twelve.

Instant payouts is VaultPay's most-requested feature. Today, merchants wait two working days for their balance to reach their bank. With instant payouts, they tap a button and the money arrives in seconds over Faster Payments, through a payout partner, for a 1% fee. Sales has three enterprise prospects who've made it a condition. Brijesh Talwar, the CEO, has promised one of them a live demo next Wednesday.

Revati Dixit's API team has built it in five weeks. The code is reviewed, the tests are green, and the launch is on the release calendar for Monday. On Thursday evening, Mukund Saran, the CISO, asks one question in the release channel: "Where's the threat model?"

Revati's reply is honest: "We haven't done one. We'll do it after launch."

Usha Raman, the compliance and audit manager, replies before you do.

> **Auditor's view:** A SOC 2 Type II auditor samples significant changes during the audit period and asks for evidence that risks were assessed before release (the risk-assessment criteria, CC3.1 to CC3.4, and change management, CC8.1). PCI DSS v4.0.1 asks for software engineering techniques that prevent or mitigate common attacks (requirement 6.2.4) and, for flexible requirements, a documented targeted risk analysis (12.3.1). "We'll do it after launch" is a finding in both. A threat model done *before* release, with owners and dates, is exactly the evidence they want.

You ask for 60 minutes on Friday morning with five people. Not a week. Not a committee. One hour.

### Friday 09:00: one hour, one whiteboard

The room: Revati (who knows the code), Aniket Pawar (identity), Keshav Nanda (platform and network), the product manager for payouts, and you as facilitator. Mukund joins for the last ten minutes to hear the result.

In 15 minutes, the group draws the data flows on the whiteboard. In 25 minutes, they walk each element with STRIDE. They find 25 threats. Most already have a control. Four don't, and each could lose real money in the first week:

1. **Account takeover cash-out.** A merchant session stolen by phishing can change the payout bank account and request an instant payout in the same minute. There's no step-up authentication, no cooling-off period for a new bank account, and the money is gone in seconds. Instant payouts turns a slow, reversible fraud into a fast, irreversible one.
2. **Spoofed partner webhook.** The payout partner calls VaultPay back with a status. The webhook endpoint accepts any POST with the right JSON shape. Worse, a "failed" status triggers an automatic retry. A forged "failed" for a payout that actually succeeded makes VaultPay pay twice.
3. **The race.** The Payouts API reads the balance, checks it, then reserves funds in a separate call. Two requests sent at the same moment both pass the check. A merchant with £1,000 can withdraw £2,000.
4. **Fail open.** If the risk service times out, the code logs a warning and carries on. During any risk-service outage, every payout skips fraud checks.

The product manager does the maths out loud: one bad weekend could cost more than the feature earns in a quarter. Mukund asks for a four-day delay. Brijesh isn't happy, but he agrees. The demo moves to Friday, and it goes well.

> **Aha!** None of those four bugs would have been found by a code review. Each line of code was correct. The flaws were in the *design*: in how the pieces fit, in what each one assumed about the others. That's what threat modelling is for.

### What changed after

Three things changed at VaultPay, and they're the subject of this chapter:

- **No significant feature reaches the release calendar without a threat model.** "Significant" has a definition (see [When to use it](#h-when-to-use-it)).
- **The model lives in the repository**, as Markdown with a Mermaid DFD, next to the code it describes. It's reviewed in pull requests like code.
- **Every accepted risk goes to the risk register** with an owner and an expiry date, so "we'll fix it later" has a date attached.

## The protocol and mechanism, step by step

### What threat modelling is, in plain English

Think of a house you're about to build. Before the walls go up, you walk the plans with a locksmith. They don't look at the bricks. They look at the *doors and windows*: where can someone get in, what would they want, and what stops them? A back door hidden from the street, a garage that connects to the kitchen, a key under the mat. Moving a door on paper costs nothing. Moving it after the house is built costs a lot.

A threat model is that walk-through for software. The plans are a **data-flow diagram**. The doors and windows are **trust boundaries**, the places where data crosses from something you trust less to something you trust more. The locksmith's checklist is **STRIDE**.

Where the analogy breaks: a house keeps its doors where you put them. Software grows a new door most sprints: a webhook, an admin button, an SDK that phones home. So a threat model is a habit you repeat, not an inspection you pass once (see [Keeping models alive](#h-keeping-models-alive)).

**A worked example: one flaw, two timings.** Take T07, the balance race from the story. Numbers are illustrative.

| | Found at design time | Found after launch |
|---|---|---|
| Who finds it | Keshav, asking "what if two requests arrive at once?" | A fraud ring with a script that sends 50 requests in parallel |
| What it costs | One sentence in the design doc: "reserve with a single conditional update" | Lost funds, an incident, a hotfix under pressure, a reconciliation of every balance, a note to the regulator |
| Time to fix | Ten minutes of talking | Days, while the feature is switched off |

> **Boundary check:** a threat model finds flaws in the design **you describe**. It can't find code that doesn't match the design, a vulnerable package version or a resource someone misconfigured. Those need code review, dependency scanning and the pen test ([Chapter 7](#sec-owasp-web-api), [Chapter 9](#sec-devsecops)). And an element nobody draws gets no questions at all.

**Edge cases and exceptions:**

- **You're buying, not building.** You still model it, but your elements are the integration points: single sign-on, the data you send, the webhooks back. For the vendor's internals, ask for their SOC 2 report and record it as an assumption.
- **The system is already live.** A retrospective model still pays (it found the invoices BOLA in seconds; see [War stories](#h-war-stories)), but every finding is a rework ticket. Start with the flows that cross a trust boundary.
- **The change is pure infrastructure.** A new VNet peering or firewall rule creates or removes a trust boundary. Give it 15 minutes against the platform model rather than skipping it.

### Running a 60-minute session before code

The most important word in that heading is **before**. A threat model done after the code is written still helps, but every finding is now a rework ticket competing with the next feature. Done at design time, a finding is a sentence changed in a design doc.

**The everyday analogy:** before the first cut, a surgical team stops for a "time out". Everyone says their name and role, the surgeon confirms the patient and the site, and the anaesthetist names the risks. It takes minutes and catches the mistake nobody would make on purpose. A threat-modelling session is that pause for a feature. Where the analogy breaks: the surgical checklist confirms **known** risks; a threat model hunts for ones nobody has named yet, so it needs open questions as well as a script.

**Who's in the room (five to seven people):**

| Role | Who at VaultPay | Job in the session |
|---|---|---|
| Facilitator | You, the security architect | Keeps time, asks the STRIDE questions, stops solutioning |
| Builder | Revati Dixit, API lead | Knows how it really works, corrects the diagram |
| Identity | Aniket Pawar | Knows how users and services authenticate |
| Platform | Keshav Nanda | Knows the network, the pipelines and the cloud resources |
| Product | Payouts product manager | Knows what the business is trying to do, and what a loss costs |
| Scribe | Rotates | Writes every threat down as it's said, without judging |
| Risk owner | Mukund Saran, for the last 10 minutes | Hears the top risks and accepts or rejects residual risk |

**What to bring:** the design doc or a rough architecture sketch, the list of data the feature touches, and the API contract if there is one. Don't bring a finished threat model to review; bring a blank one to fill.

**The agenda:**

```mermaid
gantt
  title The 60-minute threat-modelling session
  dateFormat HH:mm
  axisFormat %H:%M
  section Frame
  Scope, assets and ground rules :a1, 09:00, 09:05
  section Model
  Draw the data-flow diagram together :a2, 09:05, 09:20
  section Break it
  STRIDE per element and per flow :a3, 09:20, 09:45
  section Decide
  Score and rank the threats :a4, 09:45, 09:52
  Owners, blockers and next steps :a5, 09:52, 10:00
```

**Ground rules the facilitator says out loud:**

- **No solutioning in the break-it phase.** Write the threat down, move on. Designing the fix takes the time you need for finding the next threat.
- **No blame.** "The design allows X" not "Revati forgot X".
- **Every threat gets written down**, even if someone says "that's already handled". The scribe notes the existing control; that's evidence too.
- **Dumb questions are the point.** "What stops someone just calling that endpoint?" has found more real bugs than any tool.
- **Stop at 60 minutes.** If you're not done, schedule a second session on the part you didn't reach. Long sessions produce long lists and no action.

> **Watch out!** The most common way a threat-modelling programme dies is a four-hour session that produces 140 threats, a 30-page document, and no owners. Nobody reads it, nothing gets fixed, and the team learns that threat modelling is a waste of time. Small, frequent and owned beats big, rare and complete.

**A worked example: where VaultPay's hour actually went.**

| Time | What happened | What it produced |
|---|---|---|
| 09:00 | The product manager named the assets: "balances, bank details, and the partner's trust in us" | A1 to A6 |
| 09:07 | Revati drew the flows; Keshav added the queue and the Key Vault read nobody had drawn | DF6, DF7, DF13 |
| 09:21 | STRIDE on the BFF and Payouts API; the scribe kept writing while people argued | T01 to T13 |
| 09:31 | The product manager: "Wait, can they change the bank account and pay out in the same minute?" | T01 jumps to the top |
| 09:46 | Scoring: four Highs with no existing control | The launch blockers |
| 09:52 | Mukund joins, hears four sentences, asks for a four-day delay | A decision, with owners |

**Edge cases and exceptions:**

- **The session is remote.** Silence on a video call isn't agreement. Share one Mermaid file and ask each person by name.
- **One senior voice dominates.** Ask the most junior builder first at every element. They often know where the shortcuts are.
- **The builder can't come.** Move the session. Without someone who knows how it really works, you're modelling the design doc, not the system.
- **It won't fit in an hour.** Split it by trust boundary (edge, payments spoke, staff zone), not by team, and book the second hour before you leave the room.

> **Boundary check:** one hour suits one feature. A whole platform, an acquisition or a new regulated product needs a series of sessions and a lighter platform model. And an hour finds the obvious design flaws, not every flaw: the pen test stays in the plan.

### Step 1: scope and assets

Five minutes. Write down three lists on the whiteboard:

- **In scope:** what's being built or changed. For instant payouts: the payout request, the bank account (beneficiary) management it depends on, the payout adapter, the partner webhook, the ops console's "release held payout" action.
- **Out of scope** (and modelled elsewhere): merchant sign-up and KYB, card acquiring, the general ledger's internals.
- **Assets:** what an attacker wants, or what you can't afford to lose. Money (merchant balances, VaultPay's float), bank details, the partner credentials, the audit trail, and availability of payouts.

Assets drive everything that follows. A threat to something nobody values isn't worth an hour.

**The everyday analogy:** before a house move, you write down what can't be replaced (passports, the hard drive with the photos, the cat) and you carry those yourself. Everything else goes in the van. Assets are the passports: they decide what deserves your attention. Where the analogy breaks: you only list what **you** value. An attacker may value something you've never thought about, such as a sole trader's bank details, which are worth more to a fraudster than they are to VaultPay.

**A worked example.** Usha added A4, the audit trail, because a payout dispute is decided on evidence. The product manager added A5, availability, because three enterprise contracts promise payout times. Neither appeared in the engineers' first list, and both produced threats (T08 and T14).

**Edge cases and exceptions:**

- **"Out of scope" leaks in.** KYB was out of scope, yet T21 only works if KYB is fooled. Out of scope means "its internals are modelled elsewhere", not "assume it works". Write the dependency down as an assumption.
- **The neighbour's feature hijacks the hour.** Park it and book its own session.

> **Boundary check:** an asset list ranks what matters; it doesn't price it. "Irreversible money" and "evidence for disputes" are enough to steer the session.

### Step 2: draw the data-flow diagram

A **data-flow diagram (DFD)** has only five kinds of shape. That's deliberate: it's simple enough to draw together in 15 minutes.

| Element | What it is | VaultPay example | Mermaid shape used in this track |
|---|---|---|---|
| **External entity** | Something outside your control that sends or receives data | Merchant user, payout partner, ops staff | Rectangle |
| **Process** | Code that transforms data | Payouts API, Ledger API, webhook receiver | Circle |
| **Data store** | Where data rests | Payouts database, Service Bus queue, Key Vault | Cylinder |
| **Data flow** | Data moving between the above | "POST /payouts", "status webhook" | Labelled arrow |
| **Trust boundary** | Where the level of trust changes | Internet to edge, edge to payments spoke | Subgraph box |

Start with a **context diagram** (level 0): the whole feature as one bubble, with the outside world around it.

```mermaid
flowchart LR
  M["Merchant user<br/>browser or mobile"] -->|"request payout,<br/>manage bank accounts"| IP(("VaultPay<br/>instant payouts"))
  IP -->|"payout status"| M
  OPS["Ops staff<br/>React admin console"] -->|"release held payouts,<br/>change limits"| IP
  IP -->|"send payout, mTLS"| PP["Payout partner"]
  PP -->|"status webhook"| IP
  IP -->|"token validation"| ENTRA["Microsoft Entra ID<br/>and External ID"]
```

Then zoom in (level 1): split the bubble into the processes and stores that matter, number the flows, and draw the trust boundaries. Number everything: "DF6" is faster to say than "the arrow from the Payouts API to the queue".

```mermaid
flowchart LR
  subgraph TB1["TB1 Internet"]
    M["Merchant user"]
    PP["Payout partner"]
  end
  subgraph TB2["TB2 VaultPay edge"]
    BFF(("BFF"))
    GW(("Azure API Management"))
  end
  subgraph TB3["TB3 Payments spoke"]
    PAY(("Payouts API"))
    RISK(("Risk service"))
    LED(("Ledger API"))
    ADP(("Payout adapter"))
    WH(("Webhook receiver"))
    Q[("Service Bus queue")]
    DB[("Payouts database")]
    KV[("Key Vault")]
  end
  subgraph TB4["TB4 Staff zone"]
    OPS["Ops staff"]
  end
  M -->|"DF1 payout request"| BFF
  BFF -->|"DF2 bearer token"| GW
  GW -->|"DF3"| PAY
  PAY -->|"DF4 risk check"| RISK
  PAY -->|"DF5 reserve funds"| LED
  PAY -->|"DF6 payout command"| Q
  Q -->|"DF7"| ADP
  ADP -->|"DF8 mTLS payout"| PP
  PP -->|"DF9 status webhook"| WH
  WH -->|"DF10 settle or release"| LED
  OPS -->|"DF11 release held payout"| GW
  PAY -->|"DF12"| DB
  ADP -->|"DF13 client certificate"| KV
```

**Trust boundaries are where the threats cluster.** Every arrow that crosses a boundary box (DF1, DF2, DF8, DF9, DF11) deserves extra attention. Inside a boundary, components share a trust level; across one, something must be checked. A boundary that has no check on it is a finding before STRIDE even starts.

**The everyday analogy:** a hospital floor plan with the badge-controlled doors marked in red. Corridors are data flows, wards are processes, the pharmacy store is a data store, and every red door is a trust boundary where someone must check who's coming through. Where the analogy breaks: a floor plan shows space, not time. A DFD won't tell you the webhook can arrive before the payout row is saved. That's what the sequence walk in the next section is for.

**A worked example: the arrow nobody drew.** The design doc showed the payout adapter talking to the partner. While drawing, Keshav asked: "Where does the adapter get its client certificate?" That added DF13, the read from Key Vault, and the question "who else can read that key?" became T12. One arrow, one threat, found in under a minute.

**Edge cases and exceptions:**

- **Asynchronous flows.** Draw the queue as a data store, not as an arrow. Data rests there, and resting data can be read, tampered with or replayed (T06).
- **Someone else's code inside your boundary.** A third-party SDK or browser script is a process you didn't write. Draw it, and ask what it can reach.
- **Batch jobs and scripts.** The nightly reconciliation job that writes to balances is an actor with enormous privilege. If it's missing from the diagram, so are its threats.
- **One deployment, two trust levels.** A service that serves both merchants and staff straddles a boundary. Split it on the diagram even if it's one container.

> **Boundary check:** a DFD isn't a deployment diagram. It doesn't show regions, replicas or subnets, and it shouldn't. Draw at the level where trust changes. If you pass about 15 elements, you're modelling too much at once.

> **Mini-challenge:** Keshav suggests deleting TB2 from the diagram: "The BFF and API Management are ours, so why is there a boundary between them and the payments spoke?" What would you lose?
>
> <details><summary>Answer</summary>
>
> TB2 marks where requests that started on the internet enter the zone that holds money. DF2 and DF3 still carry attacker-influenced data (amounts, IDs, beneficiary details), even though VaultPay owns both ends. Delete the boundary and the spoofing and tampering questions on those flows quietly disappear, along with the rule that each service validates the token again ([Chapter 5](#sec-zero-trust)). "We own both ends" describes who runs the code, not how far you trust the data.
>
> </details>

> **Try this yourself:** Before the next sprint planning, draw the level-1 DFD for one feature your team is building, in Mermaid, in ten minutes. Then circle every arrow that crosses a boundary and write next to it what checks the data on the way in. Any arrow with nothing written next to it is your first threat.

### Step 3: STRIDE per element

STRIDE was created at Microsoft in 1999 by Loren Kohnfelder and Praerit Garg. Each letter is a kind of threat, and each one is the opposite of a security property you want:

```mermaid
mindmap
  root((STRIDE))
    Spoofing
      Violates authenticity
      Stolen session or token
      Forged webhook
    Tampering
      Violates integrity
      Changed amount or account
      Race conditions
    Repudiation
      Violates non-repudiation
      I never asked for that payout
      Missing audit trail
    Information disclosure
      Violates confidentiality
      Bank details in logs
      Another merchant's data
    Denial of service
      Violates availability
      Request floods
      Partner outage
    Elevation of privilege
      Violates authorisation
      Viewer acts as owner
      Over-privileged identity
```

**STRIDE per element** is the trick that makes it fast. Not every category applies to every kind of element, so you only ask the questions that make sense:

| Element type | S | T | R | I | D | E |
|---|---|---|---|---|---|---|
| External entity | ✓ | | ✓ | | | |
| Process | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Data store | | ✓ | ✓ (if it holds logs) | ✓ | ✓ | |
| Data flow | | ✓ | | ✓ | ✓ | |

So for the **Payouts API** (a process) you ask all six. For the **queue** (a data store) you ask about tampering, disclosure and denial of service. For **DF9** (the webhook flow) you ask about tampering, disclosure and denial of service *in transit*, and you ask about spoofing on the **Webhook receiver** process that accepts it.

The facilitator's questions, one per letter:

- **S:** "How does this element know who's on the other end? What if they're lying?"
- **T:** "Who can change this data, in transit or at rest? What if two things change it at once?"
- **R:** "If someone denies doing this, what evidence do we have?"
- **I:** "What could leak from here: in responses, logs, errors, timing?"
- **D:** "What happens if this gets 1,000 times the traffic, or its dependency is down?"
- **E:** "Can a caller do more here than they should? What can *this* element do if it's compromised?"

**The everyday analogy:** airport security doesn't ask a suitcase for its passport, and it doesn't X-ray a pilot's licence. Each kind of thing gets the checks that make sense for it. STRIDE per element is the same idea: the element type tells you which questions to ask. Where the analogy breaks: airports check what comes **in**; the E question also asks what an element could do if someone took it over.

**A worked example: all six letters on the Webhook receiver (P7).**

| Letter | Question asked | What the room found |
|---|---|---|
| S | "How do we know it's the partner?" | We don't. Any POST is accepted (T02) |
| T | "Can the body change on the way?" | Yes, behind any proxy. Needs a signature over the body |
| R | "If the partner says it never sent this, what do we show?" | Nothing. Now the receiver logs the event ID and a hash of the raw body |
| I | "What do our responses reveal?" | A 404 for unknown payout IDs told a caller which IDs exist. Now it returns the same response either way |
| D | "What if it's flooded?" | T16 |
| E | "What can its identity do?" | It could settle **any** reservation. Now it has `Ledger.Settle` only, for nothing else |

**Edge cases and exceptions:**

- **A threat fits two letters.** T20 is E and T; T25 is D and E. Don't debate the letter. The letter is a prompt to think, not a classification exam.
- **"R only if it holds logs" is too narrow.** Ask R of any store used as evidence. The payouts table decides disputes, so it's evidence.
- **You trust the partner by contract.** Still ask S. An attacker pretending to be the partner isn't bound by the contract.
- **An element with no owning team.** A shared library or a forgotten legacy endpoint still gets threats. Park them on Shobha's platform backlog until a team claims them, rather than dropping them.

> **Boundary check:** STRIDE per element finds threats **to** elements. It's weak at threats that come from **combinations**: changing a bank account is fine, an instant payout is fine, both in one minute is T01. That's what the product manager's knowledge and attack trees add. STRIDE also covers privacy harms poorly; that's LINDDUN's job (see [Choosing a method](#h-choosing-a-method-stride-isn-t-the-only-one)).

### Walking a flow: where the threats sit

DFDs show structure. For the most important flow, it also helps to draw the sequence and pin threats to the exact step. Think of it as following one parcel through the sorting office with a stopwatch: the floor plan tells you where the belts are, but only the walk shows the moment it sits unattended on a trolley. Here's the payout request, with the threat IDs from the full model below:

```mermaid
sequenceDiagram
  autonumber
  participant M as Merchant browser
  participant BFF as BFF
  participant AP as Azure API Management
  participant PA as Payouts API
  participant RK as Risk service
  participant LG as Ledger API
  participant Q as Service Bus queue
  M->>BFF: POST /bff/payouts, session cookie, X-XSRF-TOKEN, amount 1250.00 GBP
  Note over M,BFF: T01 stolen session, T04 and T22 tampered amount
  BFF->>BFF: auth_time older than 5 minutes, so 401 and step-up first
  BFF->>AP: POST /payouts, Bearer access token, Idempotency-Key 9b1e
  Note over BFF,AP: T14 flood, T17 viewer role tries to pay out
  AP->>PA: POST /payouts after validate-jwt and rate-limit-by-key
  PA->>RK: POST /assessments, merchant, amount, beneficiary age
  RK-->>PA: 200 decision allow, score 12
  Note over PA,RK: T25 risk service down must fail closed
  PA->>LG: POST /reservations with managed identity token
  LG-->>PA: 201 reserved, or 409 insufficient funds
  Note over PA,LG: T07 two requests at the same moment
  PA->>Q: send PayoutRequested, payoutId, idempotency key
  Note over PA,Q: T06 forged or replayed command
  PA-->>BFF: 202 Accepted, Location /payouts/po_8812
  BFF-->>M: 202 Accepted
```

And the webhook, which is where threat T02 lived:

```mermaid
sequenceDiagram
  participant PP as Payout partner
  participant AG as Application Gateway mTLS
  participant WH as Webhook receiver
  participant PT as Partner status API
  participant LG as Ledger API
  PP->>AG: POST /webhooks/payout-status, client cert, X-Signature, X-Timestamp
  AG->>AG: client cert chains to the partner CA, else handshake fails
  AG->>WH: forward with certificate fingerprint header set by the gateway
  WH->>WH: fingerprint pinned, HMAC over timestamp and body matches
  WH->>WH: timestamp within 5 minutes, event evt_77 not seen before
  WH->>PT: GET /v1/payouts/po_8812 over mTLS
  PT-->>WH: 200 status completed
  WH->>WH: webhook said failed, partner API says completed, alert and trust the API
  WH->>LG: POST /reservations/r_552/settle with managed identity token
  WH-->>PP: 204 No Content
```

The fix for T02 has four layers. mTLS proves the caller is the partner. The HMAC proves the body wasn't changed. The timestamp and event ID stop replays. And re-fetching the status from the partner's API means even a perfectly forged webhook can only make VaultPay *ask*; it can't make VaultPay *act* on a lie.

> **Aha!** Treat inbound webhooks as **notifications**, not **instructions**. "Something about payout po_8812 changed; go and look" is safe to accept from a less-trusted channel. "Payout po_8812 failed; retry it" isn't.

**Edge cases and exceptions:**

- **Step-up repeats the request.** After step-up the browser sends the payout again. The BFF reuses the same `Idempotency-Key`, so the second POST returns the first payout instead of creating another.
- **Webhooks arrive out of order.** "Completed" can land before "processing". The receiver keeps a state machine per payout and ignores moves backwards.
- **The webhook beats the database.** A status can arrive before the payout row is committed. Answer with a retryable status so the partner sends it again (check the partner's redelivery contract), or let the re-fetch and the nightly reconciliation catch it.
- **The partner's status API is down.** The receiver can't confirm, so it doesn't act. It parks the event and retries the re-fetch later. Acting on the webhook body alone would undo the whole design.

> **Boundary check:** walk the flows that move money or cross a boundary: the payout, the webhook, the ops release. Walking every read-only endpoint this way costs more than it finds.

> **Mini-challenge:** in the webhook sequence, the partner's API agrees with the webhook: the payout really did fail. Should the receiver now retry the payout automatically?
>
> <details><summary>Answer</summary>
>
> Not automatically. First the ledger must confirm nothing settled for that reservation, and only then is the reservation released. A new attempt is a new payout command, raised by the merchant or by an ops rule, carrying the same idempotency key to the partner so a partner-side duplicate is impossible. That's the "no auto-retry without ledger check" in T02's mitigation. A "failed" that turns out to be "delayed" is exactly how double payouts happen.
>
> </details>

### Attack trees: thinking like the attacker's project plan

STRIDE is defender-centric: it walks your design element by element. An **attack tree** is attacker-centric: it starts from what the attacker wants and works backwards through the ways to get it. Use one for the two or three goals that would hurt most. The root is the goal; children are ways to achieve it. An **OR** node means any child is enough; an **AND** node means all children are needed.

```mermaid
flowchart TB
  G["Goal<br/>steal money through instant payouts"]
  A["OR · take over a real merchant"]
  B["OR · abuse a merchant you control"]
  C["OR · make VaultPay pay twice"]
  D["OR · insider releases a held payout"]
  A1["AND · phish password and MFA<br/>or steal a session"]
  A2["AND · change the payout<br/>bank account"]
  A3["AND · pay out before<br/>the merchant notices"]
  B1["AND · pass KYB with a<br/>synthetic business"]
  B2["AND · fund the balance<br/>with stolen cards"]
  B3["AND · cash out before<br/>chargebacks land"]
  C1["Forge a failed webhook"]
  C2["Race two requests"]
  C3["Replay a payout command"]
  G --> A
  G --> B
  G --> C
  G --> D
  A --> A1
  A --> A2
  A --> A3
  B --> B1
  B --> B2
  B --> B3
  C --> C1
  C --> C2
  C --> C3
```

Attack trees are good at showing **where one control breaks a whole branch**. On the "take over a real merchant" branch, all three steps are needed (AND). A 24-hour cooling-off period on new bank accounts breaks step A3 for most attacks, so it protects the whole branch, even if phishing still succeeds. That's why VaultPay chose it over trying to make phishing impossible.

On the "make VaultPay pay twice" branch, any child is enough (OR), so you must close *every* leaf. One missing fix leaves the branch open.

**The everyday analogy:** a heist film's planning scene. The crew's whiteboard lists every route into the vault, and each route needs every step to go right: the guard distracted **and** the code cracked **and** the van waiting. The defender only has to break one step per route. Where the analogy breaks: a film has one crew with one plan. Real attackers run many cheap attempts in parallel, so a branch that's merely expensive is still open to someone.

**A worked example: pricing the leaves.** Effort ratings are illustrative, the kind of rough estimate the room makes in five minutes:

| Branch | Cheapest path before the fixes | Cheapest path after |
|---|---|---|
| Make VaultPay pay twice | Forge a "failed" webhook: one HTTP request, low effort | Steal the partner's private key **and** HMAC key, then beat the re-fetch: very high |
| Take over a real merchant | Phish, change bank account, pay out at once: medium | Phish, change account, then wait 24 hours unnoticed through alerts: high |
| Abuse a merchant you control | Synthetic KYB plus stolen cards: medium | Same, plus 30 days of account age and caps: high |

The attacker's best option moved from "one request" to "a month of patience". That shift is what you report to Mukund.

**Edge cases and exceptions:**

- **AND nodes with a clock.** The cooling-off breaks A3 only if the merchant sees the alert and acts within 24 hours. A merchant on holiday satisfies the AND. That's why T01's residual risk is 8, not 2.
- **Insiders need a collusion leaf.** Four-eyes approval breaks the insider branch unless two staff collude. Draw that leaf, so the accepted risk (T18) is visible.
- **Leaves owned by someone else.** "Pass KYB" depends on the onboarding team's controls. Mark it as an assumption, and link their model.

> **Boundary check:** attack trees grow fast. Keep to the two or three goals that hurt most, and about three levels deep. They show **where** a single control breaks a branch; they don't give probabilities you can add up and trust.

> **Attacker's view:** I don't care about your STRIDE categories. I care about the cheapest path to my goal. If your account takeover defences are excellent but your webhook takes anyone's JSON, I'll forge webhooks. Attack trees force you to price my options the way I do.

### Step 4: score the risk, honestly

You'll have more threats than time. Scoring tells you which to fix first. Keep it simple: **likelihood × impact**, each on a 1 to 5 scale, written down with the *reason* for the number.

| Score | Likelihood | Impact (illustrative £ for VaultPay) |
|---|---|---|
| 1 | Rare: needs insider access plus luck | Under £1,000, no customer harm |
| 2 | Unlikely: needs skill and a specific condition | £1,000 to £10,000, or a few customers affected |
| 3 | Possible: a motivated attacker could do it | £10,000 to £100,000, or a reportable incident |
| 4 | Likely: known attack pattern, tooling exists | £100,000 to £1m, or regulator attention |
| 5 | Almost certain: it's happening to peers now | Over £1m, licence risk, or loss of enterprise deals |

Risk = likelihood × impact. **15 to 25 is High** (launch blocker unless the risk owner accepts it in writing), **8 to 14 is Medium** (fix within an agreed time, usually this quarter), **1 to 7 is Low** (fix when convenient or accept).

```mermaid
quadrantChart
  title Instant payouts threats before mitigation
  x-axis Unlikely --> Likely
  y-axis Low impact --> High impact
  quadrant-1 Fix before launch
  quadrant-2 Plan and monitor
  quadrant-3 Accept or batch
  quadrant-4 Fix soon, cheap wins
  T01 takeover cash-out: [0.78, 0.95]
  T21 synthetic merchant cash-out: [0.75, 0.9]
  T07 balance race: [0.72, 0.75]
  T02 forged webhook: [0.55, 0.92]
  T25 risk check fails open: [0.55, 0.88]
  T18 phished ops admin: [0.5, 0.86]
  T12 partner key leak: [0.3, 0.9]
  T14 payout flood: [0.55, 0.65]
  T13 verbose errors: [0.55, 0.3]
  T16 webhook flood: [0.5, 0.25]
```

**Why not DREAD?** DREAD scores Damage, Reproducibility, Exploitability, Affected users and Discoverability, each from 1 to 10, and averages them. It was popular in the early 2000s, and you'll still meet it in interviews. Its problems are well known:

- **The scores are subjective and unstable.** Two people rate the same threat 3 and 8. Averaging five unstable numbers produces a precise-looking unstable number.
- **Discoverability rewards obscurity.** "Nobody will find it" lowers the score, which is security by obscurity in a spreadsheet. Many teams set it to 10 always, which tells you it's not doing anything.
- **Reproducibility and exploitability overlap**, so the same factor gets counted twice.
- **Averaging hides the extremes.** A threat with catastrophic damage and low reproducibility averages out to "medium".

Microsoft's own SDL moved away from DREAD in the late 2000s, according to Adam Shostack's accounts. Likelihood × impact has the same subjectivity, but it's smaller, it maps straight onto a risk register, and the conversation it forces ("why do you think that's a 4?") is the useful part.

**What about CVSS?** CVSS scores **vulnerabilities** that exist in shipped software. Threat modelling is about **design threats** that may never become vulnerabilities if you fix the design. Use CVSS for your pen-test findings in [Chapter 7](#sec-owasp-web-api); use likelihood × impact for your design.

**The everyday analogy:** an A&E triage nurse. They don't diagnose; they sort, in about a minute per patient, using a crude, shared scale. The scale isn't precise, but it's consistent, and the short conversation catches the patient who looks fine but isn't. Scoring is triage for threats.

**A worked example: scoring T07 out loud.** Revati opens with a likelihood of 2: "You'd need two requests in the same millisecond." Keshav disagrees: "A script sends 50 in parallel without trying. That's a known pattern with free tooling." The room settles on 4. Impact is 4: a merchant with £1,000 can withdraw £2,000, but the daily cap limits how far one account goes. R = 16, High. The scribe writes the **reason**, "parallel requests are trivial to script; loss bounded by the daily cap", because that sentence is what Mukund and the auditor will read.

**Edge cases and exceptions:**

- **Rare but catastrophic.** T12, the partner key leak, scores 2 × 5 = 10, only Medium. Bands can understate tail risk, so VaultPay's rule is: any impact of 5 gets a named owner and a review date, whatever its band.
- **A peer gets hit.** When a competitor's webhook is forged in public, likelihood for yours becomes "happening to peers now". Re-score that day, not at the six-month review.
- **Many Lows on one element.** Five Low threats on the same webhook receiver can add up to one High exposure. Look at clusters as well as rows.

> **Boundary check:** a score ranks threats **within** a model. Comparing VaultPay's payouts "16" with a marketing site's "16" only means something because the impact bands are shared with the risk register. Without shared bands, scores across teams are just numbers in different currencies.

> **Mini-challenge:** T13 (verbose errors) was scored 3 × 2 = 6, Low. During the pen test, the partner's error body turns out to include VaultPay's float balance and the partner's internal account reference. Re-score it, and say what changes.
>
> <details><summary>Answer</summary>
>
> Likelihood stays about 3; the errors are easy to trigger. Impact rises to 3 or 4: the float balance is confidential business data, and the account reference helps an attacker impersonate VaultPay to the partner. R becomes 9 to 12, Medium, which means an owner and a target date this quarter. The fix is unchanged; the change log records the re-score and why.
>
> </details>

### Step 5: mitigations mapped to controls

For each threat, choose one of four responses:

| Response | Meaning | VaultPay example |
|---|---|---|
| **Mitigate** | Add a control that reduces likelihood or impact | Step-up authentication for payout and bank account changes |
| **Eliminate** | Remove the feature or flow that creates the threat | Removed "auto-retry on failed webhook"; retries now need a ledger check |
| **Transfer** | Move the risk to someone better placed to hold it | Partner's contract covers losses from their own API compromise; fraud insurance |
| **Accept** | Decide, in writing, to live with it for now | Residual account-takeover risk accepted by Mukund until month 10, with monitoring |

**Map every mitigation to a control framework** you're already audited against. It does three things: it proves to auditors that the threat model drives real controls, it stops you inventing controls that already exist, and it gives each mitigation a test. VaultPay maps to:

- **OWASP ASVS** (version 5.0 at the time of writing; check the current release) for application-level verification requirements;
- **OWASP API Security Top 10 2023** for API-specific threats (API1 BOLA, API5 BFLA, API6 sensitive business flows);
- **PCI DSS v4.0.1** requirements, for anything touching payment data or the systems that can affect it;
- **SOC 2 common criteria**, mainly CC6 (logical access), CC7 (system operations) and CC8 (change management).

**The everyday analogy:** your house again. You can fit a better lock (mitigate), brick up the back door nobody uses (eliminate), buy insurance (transfer), or decide the garden shed isn't worth a lock (accept), and write that down so nobody later says you were careless. Where the analogy breaks: insurance moves money, not harm. If a fraudster empties a merchant's balance, the partner's contract may pay VaultPay back, but the merchant still went without their money and the regulator still asks VaultPay why.

**A worked example: the four options for T02.**

| Option | What it would mean | Chosen? |
|---|---|---|
| Mitigate | mTLS, HMAC, timestamp and dedupe on the webhook | Yes |
| Eliminate | Remove auto-retry on "failed" entirely | Yes, the strongest part of the fix |
| Transfer | Ask the partner to cover losses from forged webhooks | No: the forgery isn't the partner's failure |
| Accept | Ship as is and watch for double payouts | No: one weekend could cost more than a quarter's fees |

**Edge cases and exceptions:**

- **A mitigation creates a threat.** The 24-hour cooling-off brings calls to support: "Why can't I get paid?" Callers will ask an agent to skip it. Write the rule now: support can't override it; only a step-up by the merchant can shorten it.
- **Compensating controls must be tested.** T01's residual risk relies on a Sentinel rule. An untested rule is a hope, so it gets a monthly test event (see section 10 of [the complete model](#h-the-complete-threat-model-vaultpay-instant-payouts)).
- **A transfer the contract doesn't support.** Read the partner's liability cap before you write "Transfer". A cap below a bad weekend's loss is a partial accept.

The relationship between threats, mitigations and controls is many-to-many, and it's worth storing that way (more on that in [Keeping models alive](#h-keeping-models-alive)):

```mermaid
erDiagram
  THREAT_MODEL ||--o{ DFD_ELEMENT : contains
  THREAT_MODEL ||--o{ TRUST_BOUNDARY : draws
  DATA_FLOW }o--o{ TRUST_BOUNDARY : crosses
  DFD_ELEMENT ||--o{ THREAT : "exposed to"
  THREAT }o--o{ MITIGATION : "reduced by"
  MITIGATION }o--o{ CONTROL : implements
  MITIGATION ||--|| WORK_ITEM : "tracked as"
  THREAT ||--o| RISK_ACCEPTANCE : "may have"
  RISK_ACCEPTANCE }o--|| RISK_REGISTER_ENTRY : "recorded in"
  OWNER ||--o{ MITIGATION : owns
```

### Choosing a method: STRIDE isn't the only one

STRIDE per element is the best default for engineering teams, because it's quick to learn and works on any DFD. Other methods earn their place for specific questions:

```mermaid
flowchart TD
  Q1{"Is personal data<br/>the main worry?"}
  Q2{"Is it an AI model<br/>or agent system?"}
  Q3{"Do executives need a<br/>business-impact analysis?"}
  Q4{"Is there one attacker goal<br/>that would hurt most?"}
  L["LINDDUN<br/>privacy threats"]
  AI["STRIDE plus the<br/>OWASP LLM Top 10"]
  P["PASTA<br/>risk-centric, seven stages"]
  AT["Attack tree<br/>for that goal"]
  S["STRIDE per element<br/>on a DFD"]
  Q1 -->|"Yes"| L
  Q1 -->|"No"| Q2
  Q2 -->|"Yes"| AI
  Q2 -->|"No"| Q3
  Q3 -->|"Yes"| P
  Q3 -->|"No"| Q4
  Q4 -->|"Yes"| AT
  Q4 -->|"No"| S
```

In practice you combine them. VaultPay ran STRIDE per element on the whole feature, added an attack tree for the "steal money" goal, and did a short LINDDUN pass on the bank-details data store because it holds personal data.

**The everyday analogy:** a toolbox. STRIDE is the screwdriver you use every day. LINDDUN is the stud finder you reach for when you're drilling near pipes, and PASTA is the surveyor you hire before buying the building. Most jobs need the screwdriver and one other tool.

**A worked example: the 15-minute LINDDUN pass.** For a sole trader, an account name is often a person's name, so the bank-details store holds personal data. Walking the store with LINDDUN's privacy categories (check [linddun.org](https://linddun.org/) for the current list) found one thing STRIDE hadn't: every ops user could see full account numbers in the admin console. Now they're masked by default, and "reveal" needs a reason and is logged.

> **Boundary check:** PASTA's seven stages take days and suit a business-wide risk analysis, not a sprint. And no method replaces the builder in the room: a method gives you questions, not knowledge of the system.

### Tools: whiteboard, Microsoft Threat Modeling Tool, and threat modelling as code

**A whiteboard and a Markdown file** is a perfectly good tool. Most of the value is in the conversation, and a tool that slows the conversation down costs more than it gives.

**The Microsoft Threat Modeling Tool** is a free Windows desktop application. You draw a DFD with stencils (including Azure-specific ones), mark trust boundaries, and the tool **generates candidate threats** per element from STRIDE-based templates. You then triage each one: not applicable, mitigated, needs investigation. It exports an HTML report. It's useful for teams new to STRIDE, because the generated list prompts questions nobody thought to ask. Its limits: it's Windows-only, its `.tm7` files don't diff well in Git, and the generated lists are long and generic. Check the current docs for the latest release and templates.

**Threat modelling as code** keeps the model as text in the repository, so it's reviewed, versioned and diffed like code. Options, all hedged because maintenance status changes:

- **Markdown plus Mermaid** (VaultPay's choice): the DFD is a Mermaid block, threats are a Markdown table, and the file sits in `docs/threat-models/`. No new tooling, renders in GitHub and Azure DevOps.
- **OWASP Threat Dragon:** an OWASP project with a web and desktop app that stores models as JSON. A good fit if you want a drawing tool and Git-friendly files.
- **OWASP pytm:** describe the system in Python (actors, servers, data flows, boundaries); it generates DFDs and a list of threats from a rule library.
- **Threagile:** describe the system in YAML; it runs risk rules and produces diagrams and reports. Check the project's current maintenance status before adopting it.

> **Watch out!** Tools that generate threats automatically produce *candidates*, not a threat model. Think of a recipe app: it suggests what to cook, but someone still has to taste the food. A generated list of 140 threats that nobody triaged is worse than a whiteboard list of 15 that the team understands and owns, because it looks like evidence of work that didn't happen.

**Edge cases and exceptions:**

- **Two people edit a `.tm7` file.** The merge is painful because it's not line-based text. Pick one owner per model, or use a text format.
- **Generated threats assume defaults.** A stencil may flag "no encryption in transit" for a flow you know is TLS-only. Triage it as "mitigated" with the reason, so the next reader doesn't repeat the check.

### Keeping models alive

A threat model is true on the day you write it. Then the design changes, and it slowly becomes fiction. VaultPay treats each model as having a lifecycle:

```mermaid
stateDiagram-v2
  [*] --> Draft: feature kick-off
  Draft --> Reviewed: 60-minute session held
  Reviewed --> Mitigating: work items created for every High and Medium
  Mitigating --> SignedOff: blockers closed, residual risk accepted in writing
  SignedOff --> Live: feature ships
  Live --> Stale: a trigger fires
  Stale --> Reviewed: 30-minute delta session
  Live --> Live: 6-monthly review, no change
  Live --> Retired: feature removed
  Retired --> [*]
```

**Triggers that make a model stale** (written into VaultPay's engineering standard):

- a **new trust boundary** crossing: a new external partner, a new public endpoint, a new data store;
- a **new kind of data**: personal data, payment data, credentials;
- a **change to authentication or authorisation** for the feature;
- a **security incident or pen-test finding** in the feature or a similar one;
- a **dependency change** that alters trust: a new SDK that calls home, a new AI model with tool access;
- **six months** with no review.

A **delta session** takes 30 minutes: update the DFD, walk STRIDE only on the new or changed elements, re-score anything whose likelihood or impact moved. Most delta sessions find one or two threats. That's the point: one or two, every time, rather than 40 once a year.

**The everyday analogy:** a car's service book. The car changes as it ages, the stamps prove it was looked after, and a buyer notices a two-year gap straight away. The auditor is the buyer.

**A worked example: a delta session in 30 minutes.** Say the partner announces a second version of its webhook API with a different signing scheme, and both versions will run side by side for a quarter. That's a dependency change that alters trust, so a trigger fires. In the delta session, the room updates DF8 and DF9, walks only the Webhook receiver again, and finds two new threats: an attacker could pick whichever version is weaker during the overlap (a downgrade), and the receiver now holds two keys. Mitigations: the receiver accepts the old version only until a fixed date, and both keys are rotated on the same schedule. The model gets a new version line in its change log.

**Edge cases and exceptions:**

- **Silent drift.** A new data flow added to an existing route doesn't trip the CI route check. The pull-request checkbox and the reviewers have to catch it.
- **The owner leaves.** Name the feature's tech lead **role** as owner, and update the model's front matter in the handover checklist.
- **A mitigation is quietly removed.** "Done" in the table doesn't stop someone deleting the HMAC check. Linking each mitigation to a test means deleting the control fails CI.

> **Boundary check:** a freshness check measures **age**, not **accuracy**. A model edited yesterday can still be wrong, and a three-month-old model can be perfectly right. The triggers matter more than the calendar.

> **Mini-challenge:** which of these fire a trigger? (a) The Payouts API moves from App Service to Container Apps in the same spoke, keeping its managed identity and Private Endpoints. (b) Payouts are added to the mobile app. (c) The fraud team swaps the risk service's scoring model.
>
> <details><summary>Answer</summary>
>
> (a) Probably not a new trust boundary if the network path and identity really are unchanged, but check that claim in 10 minutes: new ingress settings or a new identity would make it one. (b) Yes: a new client type crosses TB1 a new way, so a delta session is due. (c) Not a trust change for payouts, so it belongs in the risk service's own model. Still confirm T25's assumptions hold: the 2-second timeout and fail-closed behaviour must survive a slower model.
>
> </details>

> **Auditor's view:** The best evidence isn't a perfect model. It's a model with a Git history: created before release, updated after a pen-test finding, reviewed six months later, with each High threat linked to a closed work item and each accepted risk linked to a register entry with an expiry. That history shows the control *operating over time*, which is what a Type II report tests.

## Boundaries, trade-offs and traps

### When to use it

VaultPay's definition of a **significant change** that needs a threat model before it reaches the release calendar:

- **Client type or trust boundary:** any new public endpoint, partner integration, webhook, mobile or browser client, or a new way for staff to act on customer data.
- **Data:** any new store or flow of payment data, bank details, credentials, personal data or audit records.
- **Money:** anything that moves, holds or calculates money, fees or limits.
- **Identity:** any change to sign-in, tokens, roles, permissions or service-to-service authentication.
- **AI:** any feature where a model reads untrusted input or can call tools.
- **Compliance trigger:** anything that changes PCI DSS scope, or that a SOC 2 auditor would sample as a significant change.

### When NOT to use it (or not yet)

- **Don't threat model a copy change or a bug fix with no design impact.** A short "security considerations" line in the PR is enough.
- **Don't run a full session on a spike or prototype that will be thrown away.** Do it when the prototype becomes the plan. Do make sure the prototype has no real data and no public endpoint.
- **Don't model the whole platform in one session.** Model features, and keep a separate, lighter platform model that features can reference ("the edge is modelled in the platform model; this feature inherits TB1 and TB2").
- **Don't let the threat model replace pen testing or code review.** It finds design flaws; they find implementation bugs. You need all three.
- **Don't use a tool for a team's first session.** Use a whiteboard. Learn the questions first, then choose a tool if it helps.

### Hard boundaries and security traps

- **Modelling the happy path only.** Threats live in the error paths: timeouts, retries, partial failures, "what if the risk service is down?". OWASP Top 10:2025 added **A10 Mishandling of Exceptional Conditions** for exactly this reason. Ask "and what if it fails?" at every arrow.
- **Forgetting the humans and the pipeline.** Ops staff, support agents, CI/CD and administrators are actors with enormous privilege. VaultPay's T18 (phished ops admin) and T20 (pipeline compromise) were nearly left off.
- **Trusting "internal".** An arrow inside a trust boundary still deserves a spoofing question. Chapter 5's whole story was an "internal" API that wasn't.
- **Confusing authentication with authorisation.** "The user is logged in" isn't a mitigation for "the user can change another merchant's bank account". That's BOLA, the bug that started this track.
- **Token replay and confused deputies** across service boundaries: a token issued for one API accepted by another. Pin audiences (see [Chapter 1](#sec-tokens)).
- **XSS versus CSRF on the BFF.** The BFF moved tokens out of the browser (good for XSS), but cookie sessions bring CSRF back. Ask both questions on DF1.
- **Broad RBAC on workload identities.** "What can *this* element do if it's compromised?" is the elevation question most teams skip.
- **No owner, no date.** A threat without an owner is a wish. A mitigation without a date is a backlog item that will never be picked.
- **Scores as precision.** A "16" isn't more accurate than a "15". Use the bands to decide, and spend the debate on the reason, not the digit.

### How to choose: one rule

**Model before you build, model what crosses a trust boundary, and stop at one hour; a small model with owners beats a complete model without them.** If you only have time for one thing, draw the DFD and ask the six STRIDE questions at every arrow that crosses a boundary.

> **Mini-challenge:** three changes land in the same week. Which need a threat model before the release calendar? (a) Renaming "Instant payout" to "Pay me now" in the app. (b) Letting finance users, not just owners, add a beneficiary. (c) Raising the instant payout daily cap from one value to a higher one for enterprise merchants.
>
> <details><summary>Answer</summary>
>
> (a) No: a copy change with no design impact, so a "security considerations" line in the PR is enough. (b) Yes: it changes authorisation on the riskiest action in the feature, and it reopens T17. (c) Yes, under "Money": limits are asset A6, and raising them changes the impact of T01 and T21. A 30-minute delta session covers both (b) and (c).
>
> </details>

## Templates, policies and threat models

### The complete threat model: VaultPay instant payouts

This is the model as it sits in VaultPay's repository at `docs/threat-models/instant-payouts.md`, after the session and the four-day fix. Copy its structure.

#### 1. Summary

| Field | Value |
|---|---|
| Feature | Instant payouts to merchant bank accounts over Faster Payments, through a payout partner |
| Version | 1.2 |
| Status | Signed off, live |
| Model owner | Revati Dixit, API team lead |
| Security reviewer | You, principal security and identity architect |
| Risk owner | Mukund Saran, CISO |
| Session held | Month 4, week 3 (Friday) |
| Last reviewed | Month 4, week 4 (sign-off after fixes) |
| Next review | Month 10, or earlier on any trigger in the engineering standard |
| Related | [Zero Trust design, Chapter 5](#sec-zero-trust), merchant role model in [Chapter 3](#sec-entra-authz), ADR-031 "Instant payouts eligibility" |

#### 2. Scope

**In scope:** payout request (web and mobile through the BFF), beneficiary (bank account) add and change, Payouts API, Risk service call, Ledger reservation and settlement, Service Bus payout queue, Payout adapter, partner webhook receiver, ops console "release held payout" and "change payout limit" actions.

**Out of scope (modelled elsewhere):** merchant sign-up and KYB (onboarding model), card acquiring (processor-hosted), Ledger internals (ledger model), the edge platform (platform model: Front Door, APIM, hub firewall).

#### 3. Assets

| ID | Asset | Why it matters | Classification |
|---|---|---|---|
| A1 | Merchant available balances | Real money; losses are irreversible once paid out | Financial, critical |
| A2 | Beneficiary bank details | Account number and sort code; enable fraud and are personal data for sole traders | Confidential, personal |
| A3 | Partner mTLS certificate and private key | Lets the holder send payouts as VaultPay | Secret, critical |
| A4 | Payout audit trail | Evidence for disputes, SOC 2 and regulators | Integrity-critical |
| A5 | Payout availability | Merchants depend on it for cash flow; enterprise SLAs | Availability, high |
| A6 | Payout limits and eligibility rules | Changing them unlocks fraud at scale | Integrity-critical |

#### 4. Actors

| Actor | Trust level | Notes |
|---|---|---|
| Merchant owner | Authenticated, External ID, MFA | May request payouts and change beneficiaries |
| Merchant finance user | Authenticated, External ID, MFA | May request payouts; may not change beneficiaries |
| Merchant viewer | Authenticated, External ID | Read-only |
| Ops staff | Workforce tenant, phishing-resistant MFA, compliant device | Release held payouts, change limits through PIM |
| Payout partner | External, contractual | Receives payouts over mTLS, sends status webhooks |
| VaultPay services | Managed identities | Payouts API, Risk, Ledger, adapter, webhook receiver |
| CI/CD pipeline | Workload identity federation | Deploys the services |
| Attacker personas | Untrusted | External fraudster, account-takeover crew, malicious insider, opportunistic scanner |

#### 5. Assumptions

- Merchants are in the Entra External ID tenant and sign in through the BFF; tokens never reach the browser.
- All services run in the payments spoke behind Private Endpoints, as in [Chapter 5](#sec-zero-trust).
- The payout partner is contractually liable for losses caused by compromise of *its* systems.
- Faster Payments payouts are effectively irreversible once accepted by the partner.
- The Risk service is owned by the fraud analytics team and has its own model.

#### 6. Data-flow diagram and trust boundaries

The level-1 DFD is the diagram in [Step 2](#h-step-2-draw-the-data-flow-diagram). Trust boundaries:

| ID | Boundary | What crosses it | Check at the boundary |
|---|---|---|---|
| TB1 | Internet to VaultPay edge | DF1, DF9 | Front Door WAF and BFF session for merchants; Application Gateway mutual authentication for the partner |
| TB2 | Edge to payments spoke | DF2, DF3, DF11 | APIM token validation, Private Endpoints, token validated again in each service |
| TB3 | Payments spoke to payout partner | DF8 | Azure Firewall FQDN rule, mTLS, partner-side IP allow list |
| TB4 | Staff zone to admin API | DF11 | Workforce Conditional Access, PIM, `validate-azure-ad-token` with auth context |
| TB5 | Services to data stores | DF5, DF6, DF12, DF13 | Managed identity with data-plane roles, Private Endpoints |

#### 7. STRIDE threat table

L = likelihood, I = impact, R = risk (L × I) before mitigation. Res = residual risk after mitigation.

| ID | Element | STRIDE | Threat | L | I | R | Mitigation | Controls | Owner | Res | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|
| T01 | E1 merchant, DF1 | S | Phished merchant session changes the bank account and cashes out instantly | 4 | 5 | 20 | Step-up (sign-in within 5 minutes) for beneficiary change and payout; 24-hour cooling-off before a new beneficiary can receive instant payouts; email and push alert on change | API6:2023, ASVS authentication, CC6.1 | Aniket Pawar | 8 | Done |
| T02 | P7 webhook receiver, DF9 | S | Forged "failed" webhook triggers a retry and a double payout | 3 | 5 | 15 | mTLS at Application Gateway, HMAC with timestamp, event-ID dedupe, re-fetch status from partner API, no auto-retry without ledger check | API10:2023, ASVS API, PCI 6.2.4 | Revati Dixit | 4 | Done |
| T03 | P5 Ledger API, DF5 | S | Another internal service calls the reserve endpoint | 2 | 5 | 10 | Managed identity token, app role `Ledger.Reserve`, assignment required, exact audience | API2:2023, CC6.1 | Revati Dixit | 3 | Done |
| T04 | DF1, P3 | T | Client changes amount, fee or currency in the request | 4 | 4 | 16 | Server computes fee and available balance; currency fixed to account; amount must be at most the available balance | API3:2023, ASVS validation | Revati Dixit | 4 | Done |
| T05 | P3, D1 | T | BOLA: merchant A changes merchant B's beneficiary by ID | 3 | 5 | 15 | Tenant-scoped queries; resource-based authorisation handler; per-endpoint BOLA tests in CI | API1:2023, A01:2025, CC6.1 | Revati Dixit | 4 | Done |
| T06 | D2 queue, DF6 | T | Payout command forged or replayed on the queue | 2 | 5 | 10 | Sender role only for Payouts API, Receiver only for adapter; Private Endpoint; adapter checks reservation state and idempotency key | CC6.1, PCI 7.2 | Keshav Nanda | 3 | Done |
| T07 | P3, P5 | T | Two concurrent requests both pass the balance check | 4 | 4 | 16 | Atomic conditional reservation in one statement; unique index on merchant and idempotency key; parallel-request test | API6:2023, ASVS business logic | Revati Dixit | 4 | Done |
| T08 | E1 merchant | R | Merchant denies requesting a payout | 3 | 3 | 9 | Audit event with user ID, auth time, MFA method, device, IP, idempotency key; immutable storage | ASVS logging, CC7.2, PCI 10.2 | Usha Raman | 4 | Done |
| T09 | E3 ops, P8 | R | Ops user releases a held payout and later denies it | 2 | 4 | 8 | Staff object ID and PIM activation ID on every admin action; four-eyes over £10,000 | CC6.3, PCI 10.2 | Mukund Saran | 3 | Done |
| T10 | P3, logs | I | Full bank details in API responses or logs | 3 | 4 | 12 | Mask to last four digits in responses; log redaction processor; never log bodies | A09:2025, CC6.7, SOC 2 C1.1 | Revati Dixit | 3 | Done |
| T11 | P3 | I | BOLA on `GET /payouts/{id}` reveals another merchant's payouts | 3 | 4 | 12 | Same handler as T05; non-sequential IDs reduce enumeration but aren't the control | API1:2023 | Revati Dixit | 3 | Done |
| T12 | D3 Key Vault, P6 | I | Partner mTLS private key exfiltrated | 2 | 5 | 10 | Only the adapter's identity can read it; no standing human access (PIM); rotation every 90 days; alert on reads by other identities | ASVS secret management, CC6.1 | Keshav Nanda | 4 | Done |
| T13 | P3 | I | Stack traces or partner error bodies returned to clients | 3 | 2 | 6 | Global exception handler returns ProblemDetails with a correlation ID only | A10:2025, A02:2025 | Revati Dixit | 2 | Done |
| T14 | P2, P3 | D | Payout flood exhausts the partner's rate limit for everyone | 3 | 4 | 12 | Per-merchant rate limit and daily quota in APIM; queue-based load levelling; partner quota alert | API4:2023, CC7.2 | Keshav Nanda | 4 | Done |
| T15 | P6 adapter | D | Partner outage causes a retry storm and duplicate submissions | 3 | 4 | 12 | Backoff with jitter, circuit breaker, idempotency key sent to partner, dead-letter with ops alert | A10:2025, CC7.4 | Revati Dixit | 4 | Done |
| T16 | P7, DF9 | D | Webhook endpoint flooded with junk | 3 | 2 | 6 | WAF rate rule; mTLS rejects at handshake; 64 KB body limit | API4:2023 | Keshav Nanda | 2 | Done |
| T17 | P3 | E | Viewer or finance user changes beneficiaries (BFLA) | 3 | 5 | 15 | Permissions `Payouts.Request` and `Beneficiaries.Write` checked in code; role matrix tests | API5:2023, CC6.3 | Aniket Pawar | 3 | Done |
| T18 | E3 ops, P8 | E | Phished ops admin raises limits or releases held payouts | 3 | 5 | 15 | Phishing-resistant MFA, compliant device, PIM activation with approval, four-eyes, alert on limit changes | CC6.1, PCI 8.4 | Aniket Pawar | 5 | Done |
| T19 | P3 identity | E | Payouts API identity has broad roles, so a compromise reaches other resources | 2 | 5 | 10 | Data-plane roles on named resources only; quarterly role review | CC6.3, PCI 7.2 | Keshav Nanda | 3 | Done |
| T20 | CI/CD | E, T | Compromised pipeline deploys modified payout code | 2 | 5 | 10 | Workload identity federation; branch protection; two reviewers on payments repo; environment approval; signed artefacts (see [Chapter 9](#sec-devsecops)) | A03:2025, A08:2025, CC8.1 | Keshav Nanda | 4 | Month 5 |
| T21 | E1, P4 | S, E | Synthetic merchant funds balance with stolen cards and cashes out instantly | 4 | 5 | 20 | Eligibility: KYB verified, account at least 30 days old, settled funds only, daily cap; risk velocity rules; hold over threshold | API6:2023 | Fraud analytics lead | 8 | Done |
| T22 | DF1, P3 | T | Negative amounts or rounding tricks credit the merchant | 3 | 3 | 9 | Integer minor units; amount between £1 and the limit; fee rounded up server-side | ASVS validation | Revati Dixit | 2 | Done |
| T23 | D1 database | I | Insider or compromised admin bulk-reads bank details | 2 | 5 | 10 | Entra-only auth; PIM-gated read group; column encryption for account numbers; SQL auditing with bulk-read alert | CC6.1, SOC 2 C1.1, PCI 10.2 | Mukund Saran | 4 | Month 6 |
| T24 | P3 config | E | Feature flag mistake exposes payouts to ineligible merchants or skips checks | 2 | 4 | 8 | Eligibility checked in code regardless of flag; flag store RBAC; flag changes audited | CC8.1 | Revati Dixit | 3 | Done |
| T25 | P3, P4 | D, E | Risk service timeout makes payouts skip fraud checks (fail open) | 3 | 5 | 15 | Fail closed: hold the payout and queue for review; alert on risk-service errors | A10:2025, CC7.2 | Revati Dixit | 3 | Done |

#### 8. Launch blockers (High with no prior control)

| Threat | What was missing | Fix shipped |
|---|---|---|
| T01 | No step-up, no cooling-off | Step-up in the BFF, 24-hour cooling-off, alerts |
| T02 | Unauthenticated webhook with auto-retry | mTLS, HMAC, dedupe, re-fetch, auto-retry removed |
| T07 | Check-then-reserve race | Atomic conditional reservation, unique idempotency index |
| T25 | Fail open on risk timeout | Fail closed to a review queue |

T21 was High, but existing KYB controls applied; the session extended them with eligibility rules and caps.

#### 9. Residual risk and acceptance

| Threat | Residual | Why it's not lower | Decision | Accepted by | Expires | Register |
|---|---|---|---|---|---|---|
| T01 | 8 Medium | Real-time phishing kits can still pass step-up for some merchants | Accept with Sentinel detection on "beneficiary change then payout", and passkeys pilot | Mukund Saran | Month 10 | RR-044 |
| T21 | 8 Medium | Synthetic identities can pass KYB | Accept with fraud monitoring and weekly caps review | Mukund Saran | Month 10 | RR-045 |
| T18 | 5 Low | A determined insider with approval collusion | Accept | Mukund Saran | Month 10 | RR-046 |
| T20 | 4 Low after month 5 | Artefact signing not live until month 5 | Accept interim, tracked to month 5 | Mukund Saran | Month 5 | RR-047 |
| T23 | 4 Low after month 6 | Column encryption lands month 6 | Accept interim, tracked to month 6 | Mukund Saran | Month 6 | RR-048 |

Accepted risks are recorded in the risk register using the format in [Template 5: risk register entry](#ea-governance/h-template-5-risk-register-entry), with expiry dates, as described in [Exceptions with an expiry date](#ea-governance/h-exceptions-with-an-expiry-date).

#### 10. Validation

- T02, T05, T07, T11, T17 have automated tests in CI (webhook signature, BOLA per endpoint, parallel reservation, role matrix).
- T01, T18 have Sentinel analytics rules with a monthly test event.
- The month 5 external penetration test includes instant payouts in scope, with this model shared with the tester.

#### 11. Change log

| Version | When | Change | By |
|---|---|---|---|
| 1.0 | Month 4, week 3 | Session held, 25 threats, 4 blockers | Revati Dixit and you |
| 1.1 | Month 4, week 3 | Blockers fixed, residual risks scored | Revati Dixit |
| 1.2 | Month 4, week 4 | Signed off by Mukund Saran, register entries linked | You |

### The blank template

Copy this into `docs/threat-models/[feature].md`. Delete the guidance in italics as you fill it in.

```markdown
---
feature: [Feature name]
version: 0.1
status: Draft            # Draft, Reviewed, Mitigating, SignedOff, Live, Stale, Retired
model_owner: [Engineer who owns the feature]
security_reviewer: [Security architect]
risk_owner: [Person who can accept risk]
session_date: [When]
next_review: [Date or "6 months after sign-off, or on trigger"]
---

# Threat model: [Feature name]

## 1. Summary
_One paragraph: what it does, for whom, and why it matters._

## 2. Scope
- In scope: ...
- Out of scope (and where it's modelled): ...

## 3. Assets
| ID | Asset | Why it matters | Classification |
|----|-------|----------------|----------------|

## 4. Actors
| Actor | Trust level | Notes |
|-------|-------------|-------|
_Include attacker personas, staff, pipelines and services, not just users._

## 5. Assumptions
- ...
_Every assumption is a threat you've decided not to model. Write them down so they can be challenged._

## 6. Data-flow diagram and trust boundaries
(Mermaid flowchart: external entities as rectangles, processes as circles,
data stores as cylinders, numbered flows DF1..., trust boundaries as subgraphs TB1...)

| ID | Boundary | What crosses it | Check at the boundary |
|----|----------|-----------------|-----------------------|

## 7. STRIDE threat table
| ID | Element | STRIDE | Threat | L | I | R | Mitigation | Controls | Owner | Res | Status |
|----|---------|--------|--------|---|---|---|------------|----------|-------|-----|--------|
_L and I from 1 to 5. R = L x I. High 15-25, Medium 8-14, Low 1-7._

## 8. Launch blockers
| Threat | What was missing | Fix |
|--------|------------------|-----|

## 9. Residual risk and acceptance
| Threat | Residual | Why it's not lower | Decision | Accepted by | Expires | Register |
|--------|----------|--------------------|----------|-------------|---------|----------|

## 10. Validation
- Tests, detections and pen-test scope that prove the mitigations work.

## 11. Change log
| Version | When | Change | By |
|---------|------|--------|----|
```

The same template, in a one-page form, is in the [cheat sheet](#sec-cheatsheet).

### Facilitator's prompt cards

Print these, or paste them into the meeting chat. One card per STRIDE letter, with questions tuned for cloud APIs.

| Card | Ask at every... | Questions |
|---|---|---|
| **S** | External entity, process | Who's calling? How do we know? What if the token is for another API? What if the caller is a forged partner? What if the session is stolen? |
| **T** | Process, store, flow | Can the client change this field? Can two requests race? Can a message be replayed? Who can write to this store? |
| **R** | External entity, process, log store | If they deny it, what do we show? Is the log tamper-evident? Does it record who, when, how they authenticated? |
| **I** | Process, store, flow | What's in the response, the logs, the error? Can one tenant see another's data? What leaks through timing or IDs? |
| **D** | Process, store, flow | What if this gets 1,000 times the traffic? What if its dependency is slow or down? Does it fail closed or open? |
| **E** | Process | Can a low role do a high-role action? What can this element's identity do if it's compromised? Who can change its config? |

### A one-page policy for threat modelling

> **Policy SEC-TM-01 (VaultPay).** Every significant change, as defined in the engineering standard, has a threat model in its repository before it's added to the release calendar. The model is reviewed by a security architect. Every High threat is mitigated or accepted in writing by the CISO before release. Every Medium threat has an owner and a target date. Accepted risks are recorded in the risk register with an expiry of at most six months. Models are reviewed on any listed trigger and at least every six months while the feature is live. Evidence (the model's Git history, linked work items and register entries) is retained for the audit period.

## Microsoft Entra and Azure implementation

Threat modelling is a practice, not a product. The Azure work is in two places: **storing and tracking the model** so it stays alive, and **implementing the mitigations** it calls for. Here are the pieces VaultPay built for instant payouts.

### Threat model as code in the repository

The model is Markdown. A small CI job warns when code under a modelled path changes but the model hasn't been reviewed for six months, and fails the build when a new public route appears with no matching model. Shape only: adapt the paths and the date parsing to your repository.

```yaml
# .github/workflows/threat-model-freshness.yml
name: threat-model-freshness
on:
  pull_request:
    paths:
      - "src/Payouts/**"
      - "src/Webhooks/**"
      - "infra/payments/**"

jobs:
  check:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      pull-requests: write
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - name: Check the instant payouts model is fresh
        run: |
          model=docs/threat-models/instant-payouts.md
          last=$(git log -1 --format=%ct -- "$model")
          now=$(date +%s)
          age_days=$(( (now - last) / 86400 ))
          echo "Model last changed ${age_days} days ago"
          if [ "$age_days" -gt 180 ]; then
            echo "::warning file=$model::Threat model is older than 180 days. Book a 30-minute delta session."
          fi
      - name: New public routes need a model entry
        run: |
          # Any new MapPost/MapPut/MapDelete in this PR must appear in the model's DFD or threat table.
          git diff origin/${{ github.base_ref }}...HEAD -- 'src/**/*.cs' \
            | grep -E '^\+.*Map(Post|Put|Patch|Delete)\("' \
            | sed -E 's/.*Map[A-Za-z]+\("([^"]+)".*/\1/' \
            | while read -r route; do
                if ! grep -qF "$route" docs/threat-models/*.md; then
                  echo "::error::Route $route is not in any threat model."
                  exit 1
                fi
              done
```

And a pull-request template line, so the question is asked every time:

```markdown
## Security
- [ ] This change crosses a trust boundary, adds a data store, touches money or changes auth.
      If ticked, link the threat model update: docs/threat-models/...
```

### Turning threats into work items

Every High and Medium threat becomes a tracked issue with its threat ID, so auditors can trace threat to fix. With the GitHub CLI:

```bash
gh issue create \
  --title "T07 Atomic balance reservation for instant payouts" \
  --label "threat-model,T07,payments,risk-high" \
  --assignee "@me" \
  --body "Threat: two concurrent payout requests both pass the balance check.
Model: docs/threat-models/instant-payouts.md#7-stride-threat-table
Mitigation: single conditional UPDATE for the reservation, unique index on (MerchantId, IdempotencyKey), parallel-request test in CI.
Controls: API6:2023, ASVS business logic.
Done when: test with 20 parallel requests against a 1,000 balance reserves at most 1,000."
```

### A pytm sketch, for teams who prefer code

If you'd rather generate the DFD and a candidate threat list from code, OWASP pytm describes the system in Python. Shape only: class and attribute names vary by version, so check the project's current docs.

```python
from pytm import TM, Actor, Boundary, Dataflow, Datastore, Process

tm = TM("VaultPay instant payouts")
tm.description = "Merchant instant payouts through a payout partner"

internet = Boundary("TB1 Internet")
edge = Boundary("TB2 VaultPay edge")
payments = Boundary("TB3 Payments spoke")

merchant = Actor("Merchant user")
merchant.inBoundary = internet

partner = Actor("Payout partner")
partner.inBoundary = internet

bff = Process("BFF")
bff.inBoundary = edge

payouts = Process("Payouts API")
payouts.inBoundary = payments

ledger = Process("Ledger API")
ledger.inBoundary = payments

db = Datastore("Payouts database")
db.inBoundary = payments

Dataflow(merchant, bff, "DF1 payout request")
Dataflow(bff, payouts, "DF2-3 bearer token")
Dataflow(payouts, ledger, "DF5 reserve funds")
Dataflow(payouts, db, "DF12 write payout")
Dataflow(partner, payouts, "DF9 status webhook")

tm.process()   # run with --dfd to emit a diagram, --report for threats
```

Treat its output as a prompt list for the session, never as the model itself.

### Mitigation T01: step-up in the BFF

The BFF holds the merchant's session and ID token (tokens never reach the browser, per [Chapter 2](#sec-oauth-flows)). Before a payout or a beneficiary change, it checks how recently the merchant authenticated, and if it's too long ago, it sends them back through sign-in with `max_age` so the identity provider re-authenticates them, including MFA. Whether Conditional Access authentication context is available in your External ID tenant is worth checking in the current docs; this approach works either way.

```csharp
using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;

public static class StepUp
{
    private static readonly TimeSpan MaxAge = TimeSpan.FromMinutes(5);

    // auth_time comes from the ID token, which the BFF keeps server-side.
    public static bool IsFresh(ClaimsPrincipal user)
    {
        var authTime = user.FindFirst("auth_time")?.Value;
        return long.TryParse(authTime, out var seconds)
            && DateTimeOffset.UtcNow - DateTimeOffset.FromUnixTimeSeconds(seconds) <= MaxAge;
    }

    public static IResult Challenge(string returnUrl) =>
        Results.Challenge(
            new AuthenticationProperties(new Dictionary<string, string?>
            {
                [".redirect"] = returnUrl
            })
            {
                Parameters = { ["max_age"] = 0 }   // forces a fresh sign-in, including MFA
            },
            [OpenIdConnectDefaults.AuthenticationScheme]);
}

// In the BFF's payout endpoint:
// if (!StepUp.IsFresh(http.User)) return Results.Json(new { stepUp = true }, statusCode: 401);
```

`max_age` needs mapping onto the OpenID Connect request (for example in `OnRedirectToIdentityProvider`, set `context.ProtocolMessage.MaxAge` from the property). Shape only: check the docs for your library version.

**The everyday analogy:** the cashpoint already has your card, but it still asks for your PIN again before a large withdrawal. Step-up is that second PIN: proof that the person is here **now**, not just that a session exists.

**Edge cases and exceptions:**

- **Token refresh isn't re-authentication.** When the BFF refreshes tokens silently, `auth_time` stays at the original sign-in. That's correct: a refreshed session is still an old sign-in.
- **`auth_time` is missing.** `IsFresh` returns false, so the merchant is asked to sign in again. Safe, but if the claim never arrives the merchant loops; OpenID Connect requires `auth_time` when `max_age` was requested, so check the claim is in the ID token.
- **Clocks disagree.** A little skew between the identity provider and the BFF can make a fresh sign-in look stale. Allow a small tolerance.

> **Boundary check:** step-up defeats a stolen session cookie. It doesn't defeat a real-time phishing proxy that relays the MFA prompt while the merchant is fooled. That's why T01 keeps a residual risk of 8, and why the passkeys pilot is in the acceptance.

### Mitigation T02: verifying the partner webhook

```csharp
using System.Security.Cryptography;
using System.Text;

public sealed class WebhookVerifier(byte[] sharedKey, IEventDedupeStore dedupe, TimeProvider clock)
{
    private static readonly TimeSpan Tolerance = TimeSpan.FromMinutes(5);

    public async Task<bool> VerifyAsync(HttpRequest request, string rawBody, CancellationToken ct)
    {
        if (!request.Headers.TryGetValue("X-Timestamp", out var ts) ||
            !request.Headers.TryGetValue("X-Signature", out var sig) ||
            !request.Headers.TryGetValue("X-Event-Id", out var eventId))
            return false;

        if (!long.TryParse(ts, out var unix)) return false;
        var age = clock.GetUtcNow() - DateTimeOffset.FromUnixTimeSeconds(unix);
        if (age.Duration() > Tolerance) return false;                  // stale or future: replay guard

        var expected = HMACSHA256.HashData(sharedKey, Encoding.UTF8.GetBytes($"{ts}.{rawBody}"));
        byte[] provided;
        try { provided = Convert.FromHexString(sig.ToString()); }
        catch (FormatException) { return false; }

        if (!CryptographicOperations.FixedTimeEquals(expected, provided)) return false;

        // First writer wins; a second delivery of the same event is ignored.
        return await dedupe.TryRecordAsync(eventId.ToString(), Tolerance * 2, ct);
    }
}

public interface IEventDedupeStore
{
    Task<bool> TryRecordAsync(string eventId, TimeSpan ttl, CancellationToken ct);
}
```

After verification, the receiver **re-fetches the payout's status from the partner's API** and acts on that, not on the webhook body. The HMAC key lives in Key Vault, read with the receiver's managed identity.

**Edge cases and exceptions:**

- **The body was re-serialised.** The HMAC covers the exact bytes the partner sent. Read the raw body before any JSON model binding; reformatting the JSON, even reordering keys, breaks the signature.
- **The event is recorded, then processing fails.** "First writer wins" means the partner's redelivery is ignored after a crash. Record events as "processing" and mark them done after the ledger call, or rely on the nightly reconciliation against the partner's API to catch the gap.
- **Keys rotate.** During a rotation, accept a signature from either the old or the new key for a short, fixed overlap, and log which key matched.

The same verify, store, acknowledge shape for a payment provider's webhooks is in Finance: [The webhook handler](#fin-payments/h-3-the-webhook-handler-verify-store-acknowledge).

### Mitigation T07: the atomic reservation

The bug was "read balance, check, then reserve" across two round trips. The fix is one statement that only succeeds if the funds are there, plus a unique index that makes a repeated idempotency key a no-op.

```sql
-- One-time: duplicates of the same request can't create two payouts
CREATE UNIQUE INDEX UX_Payouts_Merchant_IdempotencyKey
    ON dbo.Payouts (MerchantId, IdempotencyKey);

-- Per request, inside one transaction
SET XACT_ABORT ON;                          -- any error rolls back the whole transaction, reservation included

UPDATE dbo.Balances
   SET AvailableMinor = AvailableMinor - @AmountMinor,
       ReservedMinor  = ReservedMinor  + @AmountMinor
 WHERE MerchantId     = @MerchantId
   AND AvailableMinor >= @AmountMinor;      -- the check and the change are one operation

IF @@ROWCOUNT = 0
    THROW 50001, 'Insufficient available balance', 1;

INSERT dbo.Payouts (PayoutId, MerchantId, IdempotencyKey, AmountMinor, Status)
VALUES (@PayoutId, @MerchantId, @IdempotencyKey, @AmountMinor, 'Reserved');
```

If the insert fails on the unique index, the transaction rolls back the reservation and the API returns the original payout for that idempotency key. (`SET XACT_ABORT ON` matters here: without it, a unique-key violation ends only the statement, and the reservation would survive unless the caller rolls back.) The general pattern is in Services: [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works).

**The everyday analogy:** a cinema box office that checks the seat is free and sells it in one motion. If two people ask for seat F7 at the same moment, one of them gets it and the other gets "sold out". Nobody is told "it's free" and then turned away at the door.

**Edge cases and exceptions:**

- **Read committed snapshot is on.** The conditional `UPDATE` still checks the row's latest committed value and locks it, so the race stays closed. A separate `SELECT` followed by an `UPDATE` wouldn't be safe; see [RCSI breaks a check-then-insert](#sa-m12/h-q586-rcsi-breaks-a-check-then-insert-policy-number).
- **A hot merchant.** Every payout for one merchant updates one row, so their requests queue behind each other. That's fine at payout rates; it wouldn't be for card authorisations.

### Mitigation T25: fail closed on the risk check

```csharp
public async Task<PayoutDecision> AssessAsync(PayoutRequest req, CancellationToken ct)
{
    try
    {
        using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        cts.CancelAfter(TimeSpan.FromSeconds(2));
        var result = await _risk.AssessAsync(req, cts.Token);
        return result.Allow ? PayoutDecision.Proceed : PayoutDecision.Hold("risk-declined");
    }
    catch (Exception ex) when (ex is TaskCanceledException or HttpRequestException)
    {
        _log.LogWarning(ex, "Risk service unavailable for payout {PayoutId}; holding", req.PayoutId);
        _metrics.RiskUnavailable.Add(1);
        return PayoutDecision.Hold("risk-unavailable");   // fail closed: queue for review, never skip
    }
}
```

The difference between this and the original is one line: the original returned `Proceed` in the `catch`. OWASP Top 10:2025's A10 (Mishandling of Exceptional Conditions) is full of one-line differences like this one.

**The everyday analogy:** a bank vault's time lock. If the power fails, the door stays shut. Nobody would design it to swing open during a power cut, yet that's what the original `catch` did.

**Edge cases and exceptions:**

- **The holds pile up.** During a 30-minute risk outage, every payout lands in the review queue. Size the review team for it, and re-assess held payouts automatically when the risk service recovers.
- **The merchant gave up.** If the caller's own token is cancelled, the payout is also held. That's harmless, but alert on the risk service's errors, not on the hold count, or abandoned requests will page someone.

> **Boundary check:** fail closed is right for actions that move money. For a read, such as showing a balance, failing closed just breaks the page; show a cached value with a timestamp instead. The general rule is in [Fail closed vs fail open](#azure-production/h-fail-closed-vs-fail-open).

### Detective control for residual T01: a Sentinel rule

Residual risk is risk you've chosen to *watch*. This KQL, as a Microsoft Sentinel scheduled analytics rule, flags a beneficiary change followed by a payout within 30 minutes. It assumes the Payouts API writes custom events to a workspace-based Application Insights resource; event and property names are VaultPay's own.

```kusto
let window = 30m;
let changes = AppEvents
    | where Name == "BeneficiaryChanged"
    | project MerchantId = tostring(Properties.merchantId),
              ChangedAt = TimeGenerated,
              ChangedBy = tostring(Properties.userObjectId);
AppEvents
| where Name == "PayoutRequested"
| project MerchantId = tostring(Properties.merchantId),
          RequestedAt = TimeGenerated,
          AmountGbp = todouble(Properties.amountMinor) / 100.0,
          PayoutId = tostring(Properties.payoutId)
| join kind=inner changes on MerchantId
| where RequestedAt between (ChangedAt .. ChangedAt + window)
| project MerchantId, ChangedAt, RequestedAt, AmountGbp, PayoutId, ChangedBy
```

With the 24-hour cooling-off in place, this should never fire for a *new* beneficiary. If it does, either the cooling-off has a bug or someone found a path around it. Either way, you want to know.

**Edge cases and exceptions:**

- **The rule's lookback is too short.** The `changes` side has no time filter of its own, so the rule's query period bounds it. Make the period longer than the 30-minute window plus the run frequency, or a change just before the last run is missed.
- **Events arrive late.** Ingestion can lag. Overlapping query periods catch late events, at the cost of some duplicate alerts.

> **Boundary check:** this is a **detective** control. With instant payouts, the money has gone by the time it fires. It's there to prove the preventive control still works, and to start recovery fast, not to stop the loss.

> **Mini-challenge:** A month after launch, product wants **scheduled payouts via API**: merchants' accounting systems call `POST /payout-schedules` with an API key the merchant creates in the portal. Name three new threats, with STRIDE letters, that this adds to the model, and the boundary they sit on.
>
> <details><summary>Answer</summary>
>
> It adds a new external entity (the accounting system) and a new flow across TB1. Likely threats: (1) **S**, a leaked or stolen API key lets anyone create schedules; mitigate with keys scoped to `Payouts.Schedule` only, short expiry, IP restrictions where possible, and preferably OAuth client credentials instead of static keys. (2) **E**, a schedule-creating key can also change beneficiaries (BFLA); mitigate by making beneficiary changes impossible with API keys, ever. (3) **R**, a merchant denies creating a schedule because "the integration did it"; mitigate by recording which key created it and who created the key. A strong answer also notes **D** (a buggy integration creating thousands of schedules) and that the cooling-off period must apply to scheduled payouts too. Then book a 30-minute delta session.
>
> </details>

### Security checklist

- [ ] Every significant change has a threat model in the repository before it reaches the release calendar.
- [ ] The DFD shows external entities, processes, stores, numbered flows and trust boundaries.
- [ ] Every arrow that crosses a trust boundary has a named check.
- [ ] STRIDE was applied per element, including error paths, humans and the pipeline.
- [ ] Each threat has a likelihood, impact and written reason, not just a number.
- [ ] Every High threat is mitigated or accepted in writing by the risk owner before release.
- [ ] Every mitigation maps to a control (OWASP, PCI DSS or SOC 2) and a tracked work item.
- [ ] Accepted risks are in the risk register with an owner and an expiry date.
- [ ] Mitigations for the top threats have automated tests or detection rules.
- [ ] Inbound webhooks are treated as notifications and verified (mTLS or signature, timestamp, dedupe, re-fetch).
- [ ] Every dependency call has a defined failure mode, and sensitive flows fail closed.
- [ ] The model has a next-review date and a list of triggers, and CI warns when it goes stale.
- [ ] The pen tester receives the model as input.

## War stories

### The BOLA that a threat model would have asked about

Back in week 1, before this track's story starts, the invoices API let one merchant read another's invoices by changing an ID. That's T05 and T11 in this chapter's language. Revati's team had a design doc, a code review and green tests. What they didn't have was anyone asking the **I** question at the invoices process: "Can one tenant see another tenant's data here?"

When you ran a retrospective threat model on the invoices API in month 4, that question was the third one asked, and the answer was obvious in seconds. Revati said it best: "We weren't missing skill. We were missing the question." That's why VaultPay's prompt cards put cross-tenant access under **I** and **E** for every process that takes an ID.

> 🔗 **Deep dive:** the exploit, the fix and the tests for BOLA are in [Chapter 7](#sec-owasp-web-api). The authorisation model that prevents it is in [Chapter 3](#sec-entra-authz).

### The 140-threat document

Before joining VaultPay, Mukund had seen a large retailer's threat-modelling programme fail. A consultancy ran a three-day workshop per system and delivered a 40-page document with 140 threats per system, generated mostly from a tool and triaged in a hurry. The documents went into a SharePoint library. A year later, an auditor asked how many of the Highs had been fixed. Nobody knew, because none of them had owners or tickets, and half no longer matched the architecture.

The programme was cancelled as "too expensive for the value". The lesson Mukund brought to VaultPay: **the unit of threat modelling is the owned mitigation, not the threat count.** A session that produces five owned fixes has done its job. A document with 140 unowned threats hasn't.

### The webhook probe

Three weeks after launch, Keshav notices a burst of failed TLS handshakes in the Application Gateway logs for the webhook listener: a few thousand over an hour, from a handful of IPs, with no client certificate. A mass scanner had found the hostname and was trying common webhook paths with JSON bodies that looked like popular payment providers' events.

Before the threat model, that endpoint accepted any well-formed JSON, and a "failed" status triggered an automatic retry. After it, the scanner never got past the handshake. Nobody can say for certain the scanner would have found the auto-retry. But T02's mitigation cost two days of work, and the alternative was finding out the expensive way.

> **War story:** The most useful sentence in a threat-modelling session is often the product manager's, not the engineers'. At VaultPay, it was "Wait, can they really change the bank account and pay out in the same minute?" Engineers had built both features correctly, in different sprints, for different reasons. Only the person who knew what a fraudster *wanted* saw the combination.

## Interview corner

**Q1. What is STRIDE, and how do you use it in practice?**

STRIDE is a mnemonic for six threat categories, each violating a security property: Spoofing (authenticity), Tampering (integrity), Repudiation (non-repudiation), Information disclosure (confidentiality), Denial of service (availability) and Elevation of privilege (authorisation). In practice you draw a data-flow diagram with trust boundaries, then apply STRIDE per element: external entities get S and R, processes get all six, data stores get T, I, D (and R if they hold logs), and data flows get T, I, D. You focus hardest on flows that cross trust boundaries. A strong answer mentions that STRIDE finds categories of threat, and you still need scoring, owners and follow-up.

**Q2. How would you run a threat-modelling session for a new feature with a team that's never done one?**

Keep it to 60 minutes and five to seven people: a facilitator, the builders, someone from identity and platform, product, and a scribe. Use the four questions: what are we working on, what can go wrong, what will we do about it, did we do a good job. Draw a DFD together on a whiteboard in 15 minutes, walk STRIDE per element for 25, score and assign owners in the last 15. No solutioning during the break-it phase and no blame. Use a whiteboard, not a tool, for the first session. Output: a short list of owned mitigations, launch blockers, and accepted risks with a risk owner's sign-off.

**Q3. Why did DREAD fall out of favour, and what do you use instead?**

DREAD's scores are subjective and unstable between people, Discoverability rewards security by obscurity, Reproducibility and Exploitability overlap, and averaging hides catastrophic-but-unlikely threats. Microsoft's own SDL moved away from it. Most teams now use likelihood times impact on 1 to 5 scales, with written reasons, mapped into bands (High, Medium, Low) that line up with the organisation's risk register. The number matters less than the conversation about why it's that number.

**Q4. How do you keep a threat model from going stale?**

Store it in the repository as text (Markdown with a Mermaid DFD) so it's reviewed in pull requests. Define triggers that make it stale: a new trust boundary, new data types, auth changes, incidents, risky dependency changes, or six months passing. Run 30-minute delta sessions on just the changed parts. Link every High and Medium threat to a work item and every accepted risk to a register entry with an expiry. Add a CI check that warns when modelled code changes and the model is old. Give the model a named owner, the feature's tech lead, not the security team.

**Q5. A partner sends you webhooks that change payout status. What threats do you model, and how do you mitigate them?**

Spoofing (anyone can POST to the URL), tampering (body changed in transit or by a proxy), replay (an old valid webhook resent), denial of service (flooding), and the business-logic threat of acting on a false status, like retrying a payout that actually succeeded. Mitigate with mTLS or at least a signed payload (HMAC over timestamp and body, constant-time comparison), a timestamp tolerance and event-ID deduplication for replay, rate limits and body-size limits, and, most importantly, treat the webhook as a notification: re-fetch the status from the partner's API before acting, and never auto-retry money movement without checking the ledger.

## Check your understanding

1. What are the four questions of threat modelling?

<details><summary>Answer</summary>

What are we working on? What can go wrong? What are we going to do about it? Did we do a good enough job?

</details>

2. Which STRIDE categories do you ask of a data flow, and why not spoofing?

<details><summary>Answer</summary>

Tampering, information disclosure and denial of service. A flow doesn't authenticate anything by itself; spoofing is asked of the process or entity at each end, which is where identity is checked.

</details>

3. What happens if the risk service times out and the code fails open?

<details><summary>Answer</summary>

Every payout during the outage skips fraud checks. An attacker who can slow the risk service down, or simply waits for an outage, gets unchecked payouts. That's T25, and the fix is to hold the payout for review.

</details>

4. A threat scores likelihood 1, impact 5. It's Low by the bands. What do you do?

<details><summary>Answer</summary>

Don't just file it as Low. Any impact of 5 gets a named owner and a review date, and you check the likelihood reason holds. Bands rank threats; they don't make catastrophic outcomes safe.

</details>

5. Your team wants a tool to generate threats for its first session. Which would you choose: the tool, or a whiteboard?

<details><summary>Answer</summary>

A whiteboard. The first session is about learning the questions and owning the answers. A tool's long generated list looks like work and often isn't triaged. Add a tool later if it helps.

</details>

6. Why is a webhook a notification and not an instruction?

<details><summary>Answer</summary>

Because it comes over a less-trusted channel and can be forged, replayed or out of date. Accept it as "something changed", then re-fetch the truth from the partner's API before you move money.

</details>

## Key takeaways

- **Threat modelling is four questions, asked before you build:** what are we working on, what can go wrong, what will we do, did we do enough.
- **One hour, five to seven people, a whiteboard.** Small, frequent and owned beats big, rare and complete.
- **Draw the DFD first, then circle every arrow that crosses a trust boundary.** That's where the threats cluster.
- **Apply STRIDE per element**, and don't skip error paths, humans, pipelines or "internal" flows.
- **Use attack trees for the goals that hurt most**, to find the single control that breaks a whole branch.
- **Score with likelihood × impact and a written reason.** DREAD's precision is false; the conversation is the value.
- **Every threat ends in a decision:** mitigate, eliminate, transfer or accept, with an owner, a control mapping and a date.
- **Accepted risks go to the risk register with an expiry.**
- **Treat webhooks as notifications, fail closed on dependencies, and make check-and-change atomic.** Those three alone would have saved VaultPay's launch.
- **Keep the model in the repository, with triggers and a review date.** A model with a Git history is the best audit evidence you can have.

## Sources

- Adam Shostack, *Threat Modeling: Designing for Security* (Wiley, 2014)
- Threat Modeling Manifesto (2020): https://www.threatmodelingmanifesto.org/
- Microsoft Learn, Microsoft Threat Modeling Tool overview: https://learn.microsoft.com/azure/security/develop/threat-modeling-tool
- Microsoft Learn, Threat Modeling Tool threats (STRIDE categories): https://learn.microsoft.com/azure/security/develop/threat-modeling-tool-threats
- Microsoft Security Development Lifecycle practices: https://www.microsoft.com/securityengineering/sdl/practices
- OWASP Threat Modeling Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html
- OWASP Threat Dragon: https://owasp.org/www-project-threat-dragon/
- OWASP pytm: https://owasp.org/www-project-pytm/
- OWASP Application Security Verification Standard: https://owasp.org/www-project-application-security-verification-standard/
- OWASP Top 10:2025: https://top10.owasp.org/2025/0x00_2025-Introduction
- OWASP API Security Top 10 2023: https://owasp.org/API-Security/editions/2023/en/0x11-t10/
- LINDDUN privacy threat modelling: https://linddun.org/
- MITRE ATT&CK: https://attack.mitre.org/
- MITRE CAPEC (Common Attack Pattern Enumeration and Classification): https://capec.mitre.org/
- NIST SP 800-154 (draft), Guide to Data-Centric System Threat Modeling: https://csrc.nist.gov/pubs/sp/800/154/ipd
- NIST SP 800-30 Rev. 1, Guide for Conducting Risk Assessments: https://csrc.nist.gov/pubs/sp/800/30/r1/final
- RFC 9700, Best Current Practice for OAuth 2.0 Security: https://datatracker.ietf.org/doc/html/rfc9700
- OpenID Connect Core 1.0 (`max_age` and `auth_time`): https://openid.net/specs/openid-connect-core-1_0.html
- PCI Security Standards Council, PCI DSS v4.0.1: https://www.pcisecuritystandards.org/
- Microsoft Learn, Microsoft Sentinel scheduled analytics rules: https://learn.microsoft.com/azure/sentinel/create-analytics-rules
