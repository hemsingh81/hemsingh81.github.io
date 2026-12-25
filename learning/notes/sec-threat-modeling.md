---
title: Chapter 6 · Practical threat modelling with STRIDE
track: Security and Identity
date: 2026-12-02
summary: How to run a 60-minute threat-modelling session before code is written, draw data-flow diagrams with trust boundaries, apply STRIDE per element, build attack trees, score risk honestly, map mitigations to controls and keep the model alive, with a complete, filled-out threat model for VaultPay's instant payouts and a blank template to copy.
---

It's Thursday evening, the launch is on Monday, and eleven ticks are green. Then somebody types one question into the release channel, and nobody has an answer. A **threat model** is a planned review of what could go wrong and what you'll do about it. After this page, you can run one in an hour, with a whiteboard and the people who build the thing.

## Learning objectives

After reading this page, you'll be able to:

- Ask the four questions of threat modelling
- Draw a data-flow diagram and mark its trust boundaries
- Apply STRIDE to each part of the diagram
- Score risks and match each one to a fix with an owner
- Run a short session and keep the model up to date

## In short

Threat modelling is **thinking about what could go wrong while it is still cheap to change**. It is not a document for auditors, a tool you buy or a week-long workshop. At its smallest, it is four questions. The people building the thing ask them, before they build it:

1. **What are we working on?** Draw it: a data-flow diagram with trust boundaries.
2. **What can go wrong?** Check each element (part) with STRIDE: Spoofing, Tampering, Repudiation, Information disclosure, Denial of service, Elevation of privilege.
3. **What are we going to do about it?** For each threat: reduce it, remove it, pass it to someone else or accept it. Give each one an owner.
4. **Did we do a good enough job?** Check the protections exist, test them, and look at the model again when the design changes.

These four questions come from Adam Shostack's work and the 2020 Threat Modeling Manifesto. Everything else in this chapter (DFDs, STRIDE tables, attack trees, risk scores, tools) is a way to answer one of them well.

This chapter follows VaultPay's **instant payouts** feature. It starts at "we ship on Monday". Then comes a 60-minute session that found four threats serious enough to block the launch. It ends with a model that lives in the repository next to the code. You get:

- a facilitator's agenda for a 60-minute session;
- how to draw a DFD in Mermaid, with trust boundaries;
- STRIDE per element, with the categories that apply to each element type;
- attack trees for the goals that matter most;
- risk scoring that is honest about its limits (and why DREAD is no longer popular);
- protections matched to OWASP, PCI DSS and SOC 2 controls;
- tools, including the Microsoft Threat Modeling Tool and threat modelling as code;
- a **complete, filled-out threat model** with 25 threats, owners, remaining risk and a review date;
- a **blank template** you can copy into your own repository.

> 🔗 **Deep dive:** Agentic SDLC covers threat modelling for AI agents (prompt injection, the lethal trifecta, excessive agency). See [Start with a threat model, not a settings file](#agentic-security/h-start-with-a-threat-model-not-a-settings-file).
> For LLM applications, see [Chapter 8](#sec-owasp-llm).
> Where do accepted risks go after the session? Enterprise Architecture covers this: [Risk management: deciding which risks to keep, on purpose](#ea-governance/h-risk-management-deciding-which-risks-to-keep-on-purpose).

## Words you need

| Word | Simple meaning |
|---|---|
| Threat | Something bad that could happen |
| Mitigation | A step that makes a threat less likely or less harmful |
| STRIDE | Six kinds of threat, used as a checklist |
| DFD | Data-flow diagram. A drawing of where data goes |
| Trust boundary | A line where data moves to a more trusted place |
| Element | One part of the drawing: a person, process, store or flow |
| Asset | Something valuable that you must protect |
| Spoofing | Pretending to be someone else |
| Tampering | Changing data without permission |
| Repudiation | Denying that you did something |
| Residual risk | The risk left after your protections |
| Attack tree | A diagram of the ways to reach an attacker's goal |
| Webhook | A message a partner sends to your server |
| Step-up | An extra sign-in check for a sensitive action |
| Race condition | The result depends on which request gets there first |

## The breach or audit failure

Every part in this story was built with care. While you read, look for the places where two good parts meet.

### Month 4, Thursday 17:20: "We ship on Monday"

It is 17:20 and the office is emptying. The big screen by the payments team shows the launch checklist for Monday. It has eleven green ticks: load test passed, feature flag created, runbook written, support briefed.

Row twelve says "Threat model: link", and the cell next to it is empty. Nobody has noticed, because nobody reads row twelve.

Instant payouts is the feature VaultPay's merchants ask for most. Today, merchants wait two working days for their balance to reach their bank. With instant payouts, they tap a button and the money arrives in seconds.

It goes over Faster Payments, through a payout partner, for a 1% fee. Sales has three large company prospects who require it. Rajesh, the CEO, has promised one of them a live demo next Wednesday.

Anjali's API team has built it in five weeks. The code went through review, the tests pass, and the launch is in the release calendar for Monday. On Thursday evening, Sanjay, the CISO, asks one question in the release channel: "Where is the threat model?"

Anjali's reply is honest: "We have not done one. We will do it after launch."

Rekha, the compliance and audit manager, replies before you do.

> **Auditor's view:** A SOC 2 Type II auditor samples important changes during the audit period. They ask for proof that risks were checked before release (the risk assessment criteria, CC3.1 to CC3.4, and change management, CC8.1). PCI DSS v4.0.1 asks for software engineering methods that prevent or reduce common attacks (requirement 6.2.4). For flexible requirements, it asks for a documented, focused risk analysis (12.3.1). "We will do it after launch" is a finding in both. A threat model done *before* release, with owners and dates, is exactly the evidence they want.

You ask for 60 minutes on Friday morning with five people. Not a week. Not a committee. One hour.

### Friday 09:00: one hour, one whiteboard

The room: Anjali (who knows the code), Vivek (identity), Amit (backend and platform), the product manager for payouts, and you as facilitator. Sanjay joins for the last ten minutes to hear the result.

In 15 minutes, the group draws the data flows on the whiteboard. In 25 minutes, they check each element with STRIDE. They find 25 threats. Most already have a protection. Four do not, and each could lose real money in the first week:

1. **Account takeover cash-out.** A merchant session stolen by phishing can change the payout bank account and ask for an instant payout in the same minute. There is no step-up authentication (extra check) and no waiting time for a new bank account. The money is gone in seconds. Instant payouts turns a slow fraud you can reverse into a fast one you cannot.
2. **Fake partner webhook.** The payout partner calls VaultPay back with a status. The webhook endpoint accepts any POST with the right JSON shape. Worse, a "failed" status starts an automatic retry. A fake "failed" for a payout that really succeeded makes VaultPay pay twice.
3. **The race.** The Payouts API reads the balance, checks it, then reserves funds in a separate call. Two requests sent at the same moment both pass the check. A merchant with £1,000 can take out £2,000.
4. **Fail open** (carry on when a check breaks). If the risk service times out, the code logs a warning and carries on. While the risk service is down, every payout skips the fraud checks.

The product manager does the maths aloud: one bad weekend could cost more than the feature earns in three months. Sanjay asks for a four-day delay.

"Four days? I've promised a demo on Wednesday," says Rajesh.

"Then show it on Friday," says Sanjay. "With the money still there."

Rajesh is not happy, but he agrees. The demo moves to Friday, and it goes well.

> **Aha!** A code review would not have found any of those four bugs. Each line of code was correct. The flaws were in the *design*: how the parts fit, and what each one assumed about the others. That is what threat modelling is for.

### What changed after

Three things changed at VaultPay. This chapter is about them:

- **No significant feature goes into the release calendar without a threat model.** "Significant" has a definition (see [When to use it](#h-when-to-use-it)).
- **The model lives in the repository**, as Markdown with a Mermaid DFD, next to the code it describes. It is reviewed in pull requests like code.
- **Every accepted risk goes to the risk register** with an owner and an expiry date. So "we will fix it later" has a date.

## The protocol and mechanism, step by step

This section walks through the method on VaultPay's instant payouts, from scope to mitigations.

> [!IMPORTANT]
> The useful result is a fix with an owner. A long list of threats that nobody owns changes nothing.

### What threat modelling is, in plain English

Think of a house you are going to build. Before the walls go up, you go through the plans with a locksmith. They do not look at the bricks.

They look at the *doors and windows*. Where can someone get in, what would they want, and what stops them? Examples are a back door hidden from the street, a garage that opens into the kitchen, a key under the mat.

Moving a door on paper costs nothing. Moving it after the house is built costs a lot.

A threat model is that check for software:

- the plans are a **data-flow diagram**;
- the doors and windows are **trust boundaries**, where data moves from a place you trust less to a place you trust more;
- the locksmith's checklist is **STRIDE**.

But a house keeps its doors where you put them. Software gets a new door in most sprints: a webhook, an admin button, an SDK that sends data back to its maker. So a threat model is a habit you repeat, not a test you pass once (see [Keeping models alive](#h-keeping-models-alive)).

**A worked example: one flaw found at two different times.** Take T07, the balance race from the story. Numbers are examples.

| | Found at design time | Found after launch |
|---|---|---|
| Who finds it | Amit, asking "what if two requests arrive at once?" | A fraud ring with a script that sends 50 requests in parallel |
| What it costs | One sentence in the design document: "reserve with a single conditional update" | Lost money, an incident, a rushed fix, checking every balance again, a note to the regulator |
| Time to fix | Ten minutes of talking | Days, while the feature is switched off |

> **Boundary check:** a threat model finds flaws in the design **you describe**. It cannot find code that does not match the design, a vulnerable package version or a resource someone set up wrongly. Those need code review, dependency scanning and the pen test ([Chapter 7](#sec-owasp-web-api), [Chapter 9](#sec-devsecops)). And if nobody draws an element, nobody asks questions about it.

**Edge cases and exceptions:**

- **You are buying, not building.** You still model it. Your elements are the joining points: single sign-on, the data you send, the webhooks back. For the vendor's inside, ask for their SOC 2 report and record it as an assumption.
- **The system is already live.** A model made afterwards is still worth it (it found the invoices BOLA in seconds; see [War stories](#h-war-stories)). But every finding means redoing work. Start with the flows that cross a trust boundary.
- **The change is only infrastructure.** A new VNet peering or firewall rule creates or removes a trust boundary. Spend 15 minutes on it against the platform model. Do not skip it.

### Running a 60-minute session before code

The most important word in that heading is **before**. A threat model done after the code is written still helps. But every finding is then rework that competes with the next feature. Done at design time, a finding is one changed sentence in a design document.

**The everyday analogy:** before the first cut, a surgical team stops for a "time out". Everyone says their name and role. The surgeon confirms the patient and the body part. The anaesthetist names the risks. It takes minutes and catches mistakes nobody would make on purpose. A threat modelling session is that pause for a feature. One thing is different: the surgical checklist confirms **known** risks. A threat model looks for risks nobody has named yet. So it needs open questions as well as a script.

**Who's in the room (five to seven people):**

| Role | Who at VaultPay | Job in the session |
|---|---|---|
| Facilitator | You, the security architect | Keeps time, asks the STRIDE questions, stops people designing fixes |
| Builder | Anjali, API lead | Knows how it really works, corrects the diagram |
| Identity | Vivek | Knows how users and services authenticate |
| Platform | Amit | Knows the network, the pipelines and the cloud resources |
| Product | Payouts product manager | Knows what the business is trying to do, and what a loss costs |
| Scribe | Rotates | Writes every threat down as it's said, without judging |
| Risk owner | Sanjay, for the last 10 minutes | Hears the top risks and accepts or rejects the remaining risk |

**What to bring:** the design document or a rough architecture drawing, the list of data the feature touches, and the API contract if there is one. Do not bring a finished threat model to review. Bring an empty one to fill.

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

**Ground rules that the facilitator says aloud:**

- **No fixing while you look for problems.** Write the threat down and move on. Designing the fix now uses the time you need to find the next threat.
- **No blame.** Say "The design allows X", not "Anjali forgot X".
- **Every threat is written down**, even if someone says "that is already handled". The scribe notes the existing protection. That is evidence too.
- **Simple questions are the point.** "What stops someone just calling that endpoint?" has found more real bugs than any tool.
- **Stop at 60 minutes.** If you are not finished, book a second session for the part you did not reach. Long sessions make long lists and no action.

> **Watch out!** This is the most common way a threat modelling programme dies. A four-hour session produces 140 threats, a 30-page document and no owners. Nobody reads it and nothing gets fixed. The team learns that threat modelling is a waste of time. Small, frequent and owned is better than big, rare and complete.

**A worked example: where VaultPay's hour actually went.**

| Time | What happened | What it produced |
|---|---|---|
| 09:00 | The product manager named the assets: "balances, bank details, and the partner's trust in us" | A1 to A6 |
| 09:07 | Anjali drew the flows; Amit added the queue and the Key Vault read nobody had drawn | DF6, DF7, DF13 |
| 09:21 | STRIDE on the BFF and Payouts API; the scribe kept writing while people argued | T01 to T13 |
| 09:31 | The product manager: "Wait, can they change the bank account and pay out in the same minute?" | T01 jumps to the top |
| 09:46 | Scoring: four Highs with no existing control | The launch blockers |
| 09:52 | Sanjay joins, hears four sentences, asks for a four-day delay | A decision, with owners |

**Edge cases and exceptions:**

- **The session is remote.** Silence on a video call does not mean agreement. Share one Mermaid file and ask each person by name.
- **One senior voice takes over.** At every element, ask the most junior builder first. They often know where the shortcuts are.
- **The builder cannot come.** Move the session. Without someone who knows how it really works, you model the design document, not the system.
- **It will not fit in an hour.** Split it by trust boundary (edge, payments spoke, staff zone), not by team. Book the second hour before you leave the room.

> **Boundary check:** one hour suits one feature. A whole platform, a company purchase or a new regulated product needs several sessions and a lighter platform model. Also, an hour finds the clear design flaws, not every flaw. The pen test stays in the plan.

### Step 1: scope and assets

Five minutes. Write three lists on the whiteboard:

- **In scope:** what is being built or changed. For instant payouts, this means the payout request and the management of the bank account (beneficiary) it depends on. It also means the payout adapter, the partner webhook, and the ops console's "release held payout" action.
- **Out of scope** (modelled elsewhere): merchant sign-up and KYB (checking a business), card acquiring, the inside of the general ledger.
- **Assets:** what an attacker wants, or what you can't afford to lose. Money (merchant balances, VaultPay's float), bank details, the partner credentials, the audit trail, and availability of payouts.

Assets decide everything that follows. A threat to something nobody values is not worth an hour. For example, nobody loses sleep if a stranger reads the public price list. The bank details of a dental practice are another matter.

**The everyday analogy:** before you move house, you write down what cannot be replaced (passports, the hard drive with the photos, the cat), and you carry those yourself. Everything else goes in the van. Assets are the passports: they decide what needs your attention. But be careful: you list only what **you** value. An attacker may value something you never thought of. A sole trader's bank details are worth more to a fraudster than to VaultPay.

**A worked example.** Rekha added A4, the audit trail, because a payout dispute is decided on evidence. The product manager added A5, availability, because three enterprise contracts promise payout times. Neither appeared in the engineers' first list, and both produced threats (T08 and T14).

**Edge cases and exceptions:**

- **"Out of scope" leaks in.** KYB was out of scope, but T21 works only if KYB is fooled. Out of scope means "its inside is modelled elsewhere", not "assume it works". Write the dependency down as an assumption.
- **The team next door's feature takes over the hour.** Set it aside and book its own session.

> **Boundary check:** an asset list puts things in order of importance. It does not put a price on them. "Money you cannot get back" and "evidence for disputes" are enough to guide the session.

### Step 2: draw the data-flow diagram

A **data-flow diagram (DFD)** has only five kinds of shape. That is on purpose: it is simple enough to draw together in 15 minutes.

| Element | What it is | VaultPay example | Mermaid shape used in this track |
|---|---|---|---|
| **External entity** | Something outside your control that sends or receives data | Merchant user, payout partner, ops staff | Rectangle |
| **Process** | Code that transforms data | Payouts API, Ledger API, webhook receiver | Circle |
| **Data store** | Where data rests | Payouts database, Service Bus queue, Key Vault | Cylinder |
| **Data flow** | Data moving between the above | "POST /payouts", "status webhook" | Labelled arrow |
| **Trust boundary** | Where the level of trust changes | Internet to edge, edge to payments spoke | Subgraph box |

Start with a **context diagram** (level 0): the whole feature as one circle, with the outside world around it.

```mermaid
flowchart LR
  M["Merchant user<br/>browser or mobile"] -->|"request payout,<br/>manage bank accounts"| IP(("VaultPay<br/>instant payouts"))
  IP -->|"payout status"| M
  OPS["Ops staff<br/>React admin console"] -->|"release held payouts,<br/>change limits"| IP
  IP -->|"send payout, mTLS"| PP["Payout partner"]
  PP -->|"status webhook"| IP
  IP -->|"token validation"| ENTRA["Microsoft Entra ID<br/>and External ID"]
```

Then zoom in (level 1). Split the circle into the processes and stores that matter. Number the flows and draw the trust boundaries. Number everything: "DF6" is faster to say than "the arrow from the Payouts API to the queue".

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

**Trust boundaries are where the threats gather.** Every arrow that crosses a boundary box (DF1, DF2, DF8, DF9, DF11) needs extra attention. Inside a boundary, parts share a trust level. Across one, something must be checked. A boundary with no check on it is a finding, even before STRIDE starts.

**The everyday analogy:** a hospital floor plan with the badge-controlled doors marked in red. Corridors are data flows, wards are processes and the pharmacy store is a data store. Every red door is a trust boundary where someone must check who comes through.
But a floor plan shows space, not time. A DFD will not tell you that the webhook can arrive before the payout row is saved. The sequence walk in the next section is for that.

**A worked example: the arrow nobody drew.** The design document showed the payout adapter talking to the partner. While drawing, Amit asked: "Where does the adapter get its client certificate?" That added DF13, the read from Key Vault.

The question "who else can read that key?" became T12. One arrow gave one threat, in under a minute.

**Edge cases and exceptions:**

- **Asynchronous flows (not waiting for a reply).** Draw the queue as a data store, not as an arrow. Data rests there, and resting data can be read, changed or sent again (T06).
- **Someone else's code inside your boundary.** A third-party SDK or browser script is a process you did not write. Draw it, and ask what it can reach.
- **Batch jobs and scripts.** The nightly job that checks and writes balances is an actor with very large rights. If it is missing from the diagram, so are its threats.
- **One deployment, two trust levels.** A service that serves both merchants and staff sits on a boundary. Split it on the diagram, even if it is one container.

> **Boundary check:** a DFD is not a deployment diagram. It does not show regions, replicas or subnets, and it should not. Draw at the level where trust changes. If you pass about 15 elements, you are modelling too much at once.

> **Mini-challenge:** Amit suggests removing TB2 from the diagram. He says: "The BFF and API Management are ours, so why is there a boundary between them and the payments spoke?" What would you lose?
>
> <details><summary>Answer</summary>
>
> TB2 marks where requests that started on the internet enter the zone that holds money. DF2 and DF3 still carry data an attacker can influence (amounts, IDs, bank account details), even though VaultPay owns both ends. If you delete the boundary, the spoofing and tampering questions on those flows quietly disappear. So does the rule that each service checks the token again ([Chapter 5](#sec-zero-trust)). "We own both ends" says who runs the code, not how much you trust the data.
>
> </details>

> **Try this yourself:** Before the next sprint planning, draw the level-1 DFD for one feature your team is building, in Mermaid, in ten minutes. Then circle every arrow that crosses a boundary. Next to it, write what checks the data on the way in. An arrow with nothing next to it is your first threat.

### Step 3: STRIDE per element

STRIDE was created at Microsoft in 1999 by Loren Kohnfelder and Praerit Garg. Each letter is a kind of threat. Each one is the opposite of a security property you want:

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

**STRIDE per element** is what makes it fast. Not every category applies to every kind of element. So you ask only the questions that make sense:

| Element type | S | T | R | I | D | E |
|---|---|---|---|---|---|---|
| External entity | ✓ | | ✓ | | | |
| Process | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Data store | | ✓ | ✓ (if it holds logs) | ✓ | ✓ | |
| Data flow | | ✓ | | ✓ | ✓ | |

So for the **Payouts API** (a process) you ask all six. For the **queue** (a data store) you ask about tampering, disclosure and denial of service. For **DF9** (the webhook flow) you ask about tampering, disclosure and denial of service *while the data travels*.

You ask about spoofing on the **Webhook receiver** process that accepts it.

The facilitator's questions, one for each letter:

- **S:** "How does this element know who is on the other end? What if they are lying?"
- **T:** "Who can change this data, while it travels or while stored? What if two things change it at once?"
- **R:** "If someone denies doing this, what evidence do we have?"
- **I:** "What could leak from here: in responses, logs, errors, timing?"
- **D:** "What happens if this gets 1,000 times the traffic, or something it depends on is down?"
- **E:** "Can a caller do more here than they should? What can *this* element do if someone takes it over?"

**The everyday analogy:** airport security does not ask a suitcase for its passport, and does not X-ray a pilot's licence. Each kind of thing gets the checks that make sense for it. STRIDE per element is the same idea: the element type tells you which questions to ask. But airports check what comes **in**. The E question also asks what an element could do if someone took it over.

**A worked example: all six letters on the Webhook receiver (P7).**

| Letter | Question asked | What the room found |
|---|---|---|
| S | "How do we know it's the partner?" | We don't. Any POST is accepted (T02) |
| T | "Can the body change on the way?" | Yes, behind any proxy. Needs a signature over the body |
| R | "If the partner says it never sent this, what do we show?" | Nothing. Now the receiver logs the event ID and a hash (fingerprint) of the raw body |
| I | "What do our responses show?" | A 404 for unknown payout IDs told a caller which IDs exist. Now it returns the same response in both cases |
| D | "What if it's flooded?" | T16 |
| E | "What can its identity do?" | It could settle **any** reservation. Now it has `Ledger.Settle` only, for nothing else |

**Edge cases and exceptions:**

- **A threat fits two letters.** T20 is E and T. T25 is D and E. Do not argue about the letter. The letter helps you think. It is not an exam about sorting.
- **"R only if it holds logs" is too narrow.** Ask R about any store used as evidence. The payouts table decides disputes, so it is evidence.
- **You trust the partner because of a contract.** Still ask S. An attacker who pretends to be the partner is not bound by the contract.
- **An element with no owning team.** A shared library or a forgotten old endpoint still gets threats. Put them on Meera's platform task list until a team claims them. Do not drop them.

> **Boundary check:** STRIDE per element finds threats **to** elements. It is weak at threats that come from **combinations**. Changing a bank account is fine. An instant payout is fine. Both in one minute is T01. The product manager's knowledge and attack trees add that. STRIDE also covers privacy harm poorly. That is LINDDUN's job (see [Choosing a method](#h-choosing-a-method-stride-isn-t-the-only-one)).

### Walking a flow: where the threats sit

DFDs show structure. For the most important flow, it also helps to draw the sequence and mark threats at the exact step. It is like following one parcel through a sorting office with a stopwatch.

The floor plan shows where the belts are. Only the walk shows the moment the parcel sits alone on a trolley. Here is the payout request, with the threat IDs from the full model below:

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

And the webhook, which is where threat T02 was:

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

The fix for T02 has four layers:

- mTLS proves the caller is the partner;
- the HMAC (a signature made with a shared key) proves the body was not changed;
- the timestamp and event ID stop replays (sending it again);
- fetching the status again from the partner's API means even a perfect fake webhook can only make VaultPay *ask*. It cannot make VaultPay *act* on a lie.

> **Aha!** Treat incoming webhooks as **notifications**, not **instructions**. "Something about payout po_8812 changed; go and look" is safe to accept from a less trusted channel. "Payout po_8812 failed; retry it" is not.

**Edge cases and exceptions:**

- **Step-up repeats the request.** After step-up the browser sends the payout again. The BFF uses the same `Idempotency-Key`. So the second POST returns the first payout and does not create another.
- **Webhooks arrive in the wrong order.** "Completed" can arrive before "processing". The receiver keeps a state machine (a list of allowed states and moves) per payout and ignores moves backwards.
- **The webhook arrives before the database is ready.** A status can arrive before the payout row is saved. Answer with a status that means "retry", so the partner sends it again (check the partner's redelivery contract). Or let the second fetch and the nightly reconciliation catch it.
- **The partner's status API is down.** The receiver cannot confirm, so it does not act. It stores the event and tries the fetch again later. Acting on the webhook body alone would undo the whole design.

> **Boundary check:** walk through the flows that move money or cross a boundary: the payout, the webhook, the ops release. Walking every read-only endpoint this way costs more than it finds.

> **Mini-challenge:** in the webhook sequence, the partner's API agrees with the webhook: the payout really failed. Should the receiver now retry the payout automatically?
>
> <details><summary>Answer</summary>
>
> No, not automatically. First the ledger must confirm that nothing settled for that reservation. Only then is the reservation released. A new attempt is a new payout command, started by the merchant or by an ops rule. It carries the same idempotency key to the partner, so the partner cannot create a duplicate. This is the "no auto-retry without ledger check" in T02's mitigation. A "failed" that is really "delayed" is exactly how double payouts happen.
>
> </details>

### Attack trees: thinking like the attacker's project plan

STRIDE looks from the defender's side: it walks through your design one element at a time. An **attack tree** looks from the attacker's side. It starts from what the attacker wants and works backwards through the ways to get it. For example, the root says "make VaultPay pay twice", and one branch is the fake webhook from the story. Use one for the two or three goals that would hurt most.

- The root is the goal.
- The children are ways to reach it.
- An **OR** node means any one child is enough.
- An **AND** node means all children are needed.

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

Attack trees are good at showing **where one protection breaks a whole branch**. On the "take over a real merchant" branch, all three steps are needed (AND). A 24-hour waiting time on new bank accounts breaks step A3 for most attacks.

So it protects the whole branch, even if phishing still works. That is why VaultPay chose it, instead of trying to make phishing impossible.

On the "make VaultPay pay twice" branch, any one child is enough (OR). So you must close *every* leaf (end point). One missing fix leaves the branch open.

**The everyday analogy:** the planning scene in a film about a bank robbery. The crew's whiteboard lists every route into the vault. Each route needs every step to go right: the guard distracted **and** the code broken **and** the van waiting. The defender only has to break one step on each route. The picture has a limit: a film has one crew with one plan. Real attackers make many cheap attempts at once. So a branch that is only expensive is still open to someone.

**A worked example: putting a price on the leaves.** The effort ratings are examples, the kind of rough guess the room makes in five minutes:

| Branch | Cheapest path before the fixes | Cheapest path after |
|---|---|---|
| Make VaultPay pay twice | Fake a "failed" webhook: one HTTP request, low effort | Steal the partner's private key **and** HMAC key, then beat the second fetch: very high |
| Take over a real merchant | Phish, change bank account, pay out at once: medium | Phish, change account, then wait 24 hours without the alerts being noticed: high |
| Abuse a merchant you control | Synthetic KYB plus stolen cards: medium | Same, plus 30 days of account age and caps: high |

The attacker's best option changed from "one request" to "a month of waiting". That change is what you report to Sanjay.

**Edge cases and exceptions:**

- **AND nodes with a time limit.** The waiting time breaks A3 only if the merchant sees the alert and acts within 24 hours. A merchant on holiday meets the AND. That is why T01's remaining risk is 8, not 2.
- **Insiders need a leaf for two people working together.** Four-eyes approval (two people must agree) breaks the insider branch, unless two staff cheat together. Draw that leaf, so the accepted risk (T18) can be seen.
- **Leaves owned by someone else.** "Pass KYB" depends on the onboarding team's checks. Mark it as an assumption, and link their model.

> **Boundary check:** attack trees grow fast. Keep to the two or three goals that hurt most, and about three levels deep. They show **where** one protection breaks a branch. They do not give probabilities that you can add up and trust.

> **Attacker's view:** I do not care about your STRIDE categories. I care about the cheapest way to my goal. If your account takeover defences are excellent but your webhook accepts anyone's JSON, I will fake webhooks. Attack trees make you price my options the way I do.

### Step 4: score the risk, honestly

You will have more threats than time. Scoring tells you which to fix first. Keep it simple: **likelihood × impact** (how probable × how bad), each on a 1 to 5 scale. Write down the *reason* for each number.

| Score | Likelihood | Impact (illustrative £ for VaultPay) |
|---|---|---|
| 1 | Rare: needs insider access plus luck | Under £1,000, no customer harm |
| 2 | Unlikely: needs skill and a specific condition | £1,000 to £10,000, or a few customers affected |
| 3 | Possible: a motivated attacker could do it | £10,000 to £100,000, or a reportable incident |
| 4 | Likely: known attack pattern, tooling exists | £100,000 to £1m, or regulator attention |
| 5 | Almost certain: it's happening to peers now | Over £1m, licence risk, or loss of enterprise deals |

Risk = likelihood × impact.

- **15 to 25 is High:** blocks the launch, unless the risk owner accepts it in writing.
- **8 to 14 is Medium:** fix within an agreed time, usually this quarter.
- **1 to 7 is Low:** fix when convenient, or accept.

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

**Why not DREAD?** DREAD scores Damage, Reproducibility, Exploitability, Affected users and Discoverability, each from 1 to 10, and takes the average. It was popular in the early 2000s, and you may still be asked about it in interviews. Its problems are well known:

- **The scores are personal opinion and change easily.** Two people rate the same threat 3 and 8. The average of five unsteady numbers looks exact but is still unsteady.
- **Discoverability rewards hiding.** "Nobody will find it" lowers the score. That is security by hiding, in a spreadsheet. Many teams always set it to 10, which shows it does nothing.
- **Reproducibility and exploitability overlap**, so the same thing is counted twice.
- **Averaging hides the extremes.** A threat with very bad damage and low reproducibility averages out to "medium".

Adam Shostack reports that Microsoft's own SDL (Security Development Lifecycle) stopped using DREAD in the late 2000s. Likelihood × impact is also a matter of opinion, but there is less of it. It fits straight into a risk register.

And the talk it forces ("why do you think that is a 4?") is the useful part.

**What about CVSS?** CVSS scores **vulnerabilities** that exist in released software. Threat modelling is about **design threats**, which may never become vulnerabilities if you fix the design. Use CVSS for your pen test findings in [Chapter 7](#sec-owasp-web-api). Use likelihood × impact for your design.

**The everyday analogy:** a triage nurse in a hospital emergency room. The nurse does not diagnose. They sort patients, in about a minute each, using a simple shared scale. The scale is not exact, but it is used the same way every time. The short talk catches the patient who looks fine but is not. Scoring is triage for threats.

**A worked example: scoring T07 aloud.** Anjali starts with a likelihood of 2: "You would need two requests in the same millisecond." Amit disagrees: "A script sends 50 at once without trying. That is a known pattern, and the tools are free."
The room agrees on 4.

Impact is 4. A merchant with £1,000 can take out £2,000, but the daily limit caps how far one account can go. R = 16, High.

The scribe writes the **reason**: "parallel requests are very easy to script; loss limited by the daily cap". Sanjay and the auditor will read that sentence.

**Edge cases and exceptions:**

- **Rare but very bad.** T12, the leak of the partner key, scores 2 × 5 = 10, only Medium. Bands can make rare, huge risks look small. So VaultPay's rule is: any impact of 5 gets a named owner and a review date, whatever its band.
- **Another company is attacked.** When a competitor's webhook is faked in public, the likelihood for yours becomes "happening to similar companies now". Score it again that day, not at the six-month review.
- **Many Lows on one element.** Five Low threats on the same webhook receiver can add up to a High total risk. Look at groups, not only single rows.

> **Boundary check:** a score puts threats in order **within** one model. Comparing VaultPay payouts' "16" with a marketing site's "16" means something only because the impact bands are shared with the risk register. Without shared bands, scores from different teams are like amounts in different currencies.

> **Mini-challenge:** T13 (error messages with too much detail) was scored 3 × 2 = 6, Low. During the pen test, the partner's error body turns out to include VaultPay's float balance and the partner's internal account reference. Score it again, and say what changes.
>
> <details><summary>Answer</summary>
>
> Likelihood stays about 3, because the errors are easy to trigger. Impact rises to 3 or 4. The float balance is private business data, and the account reference helps an attacker pretend to be VaultPay to the partner. R becomes 9 to 12, Medium. So it needs an owner and a target date this quarter. The fix does not change. The change log records the new score and why.
>
> </details>

### Step 5: mitigations mapped to controls

For each threat, choose one of four answers:

| Response | Meaning | VaultPay example |
|---|---|---|
| **Mitigate** | Add a protection that lowers likelihood or impact | Step-up authentication for payout and bank account changes |
| **Eliminate** | Remove the feature or flow that creates the threat | Removed "auto-retry on failed webhook"; retries now need a ledger check |
| **Transfer** | Move the risk to someone better placed to hold it | Partner's contract covers losses from their own API compromise; fraud insurance |
| **Accept** | Decide, in writing, to live with it for now | Residual account-takeover risk accepted by Sanjay until month 10, with monitoring |

**Match every mitigation to a control framework** that you are already audited against. This does three things:

- it shows auditors that the threat model drives real protections;
- it stops you inventing protections that already exist;
- it gives each mitigation a test.

VaultPay uses:

- **OWASP ASVS** (version 5.0 at the time of writing; check the current release) for checks on application security;
- **OWASP API Security Top 10 2023** for API threats (API1 BOLA, API5 BFLA, API6 sensitive business flows);
- **PCI DSS v4.0.1** requirements, for anything touching payment data or the systems that can affect it;
- **SOC 2 common criteria**, mainly CC6 (logical access), CC7 (system operations) and CC8 (change management).

**The everyday analogy:** your house again. You can:

- fit a better lock (mitigate);
- brick up the back door nobody uses (eliminate);
- buy insurance (transfer);
- decide the garden shed is not worth a lock (accept), and write that down, so nobody later says you were careless.

But insurance moves money, not harm. If a fraudster empties a merchant's balance, the partner's contract may pay VaultPay back. But the merchant was still without their money, and the regulator still asks VaultPay why.

**A worked example: the four options for T02.**

| Option | What it would mean | Chosen? |
|---|---|---|
| Mitigate | mTLS, HMAC, timestamp and dedupe on the webhook | Yes |
| Eliminate | Remove auto-retry on "failed" completely | Yes, the strongest part of the fix |
| Transfer | Ask the partner to cover losses from fake webhooks | No: the fake is not the partner's failure |
| Accept | Ship as it is and watch for double payouts | No: one weekend could cost more than three months of fees |

**Edge cases and exceptions:**

- **A mitigation creates a threat.** The 24-hour waiting time brings support calls: "Why can I not get paid?" Callers will ask an agent to skip it. Write the rule now: support cannot override it. Only a step-up by the merchant can make it shorter.
- **Backup protections must be tested.** T01's remaining risk relies on a Sentinel rule. An untested rule is only a hope. So it gets a test event every month (see section 10 of [the complete model](#h-the-complete-threat-model-vaultpay-instant-payouts)).
- **A transfer the contract does not support.** Read the partner's limit on liability before you write "Transfer". If the limit is below the loss of a bad weekend, you are partly accepting the risk.

Threats, mitigations and controls link in many-to-many ways. It is worth storing them that way (more in [Keeping models alive](#h-keeping-models-alive)):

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

STRIDE per element is the best default for engineering teams. It is quick to learn and works on any DFD. Other methods are worth using for certain questions:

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

In practice you combine them. VaultPay ran STRIDE per element on the whole feature. It added an attack tree for the "steal money" goal. It did a short LINDDUN (privacy threat) pass on the bank details store, because it holds personal data.

**The everyday analogy:** a toolbox. STRIDE is the screwdriver you use every day. LINDDUN is the tool you take out to find pipes before you drill. PASTA is the surveyor you hire before you buy a building. Most jobs need the screwdriver and one other tool.

**A worked example: the 15-minute LINDDUN pass.** For a sole trader (a one-person business), an account name is often a person's name. So the bank details store holds personal data. The room went through LINDDUN's privacy categories (check [linddun.org](https://linddun.org/) for the current list). Then Rekha asked something that STRIDE had not.

"Who can see a full account number in the admin console?"

"Every ops user," said Anjali.

"And how many of them need it?"

Nobody knew. Now the numbers are hidden by default. "Reveal" needs a reason and is logged.

> **Boundary check:** PASTA has seven stages, takes days and suits a risk study for a whole business, not a sprint. And no method replaces the builder in the room. A method gives you questions, not knowledge of the system.

### Tools: whiteboard, Microsoft Threat Modeling Tool, and threat modelling as code

**A whiteboard and a Markdown file** make a very good tool. Most of the value is in the talk. A tool that slows the talk costs more than it gives.

**The Microsoft Threat Modeling Tool** is a free Windows desktop app. You draw a DFD with ready-made shapes (some for Azure) and mark trust boundaries. The tool **suggests possible threats** for each element from STRIDE templates. You then sort each one: does not apply, already handled, needs checking. It exports an HTML report.

It is useful for teams new to STRIDE, because the list raises questions nobody thought to ask.

Its limits:

- it runs only on Windows;
- its `.tm7` files are hard to compare in Git;
- the lists it makes are long and general.

Check the current docs for the latest release and templates.

**Threat modelling as code** keeps the model as text in the repository. So it is reviewed, versioned and compared like code. The options below may change, because how well each is maintained changes:

- **Markdown plus Mermaid** (VaultPay's choice): the DFD is a Mermaid block, threats are a Markdown table, and the file is in `docs/threat-models/`. No new tools, and it displays in GitHub and Azure DevOps.
- **OWASP Threat Dragon:** an OWASP project with a web and desktop app that stores models as JSON. A good choice if you want a drawing tool and files that work well in Git.
- **OWASP pytm:** you describe the system in Python (actors, servers, data flows, boundaries). It creates DFDs and a list of threats from a set of rules.
- **Threagile:** you describe the system in YAML. It runs risk rules and produces diagrams and reports. Check whether the project is still maintained before you choose it.

> **Watch out!** Tools that create threats automatically give *ideas*, not a threat model. Think of a recipe app: it suggests what to cook, but someone still has to taste the food. A generated list of 140 threats that nobody sorted is worse than a whiteboard list of 15 that the team understands and owns. It looks like proof of work that never happened.

**Edge cases and exceptions:**

- **Two people edit a `.tm7` file.** Merging is painful, because the file is not line-based text. Choose one owner per model, or use a text format.
- **Generated threats assume default settings.** A shape may flag "no encryption in transit" for a flow you know is TLS only. Mark it "mitigated" with the reason, so the next reader does not check it again.

### Keeping models alive

A threat model is true on the day you write it. Then the design changes, and it slowly stops matching reality.

"The model is signed off, so that one is finished," says Vivek, a few weeks after the launch.

"Is last week's new report export in the drawing?" you ask. It isn't.

So VaultPay treats each model as having a life cycle:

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

**Events that make a model out of date** (written into VaultPay's engineering standard):

- a **new trust boundary** to cross: a new outside partner, a new public endpoint, a new data store;
- a **new kind of data**: personal data, payment data, credentials;
- a **change to authentication or authorisation** for the feature;
- a **security incident or pen-test finding** in the feature or a similar one;
- a **dependency change** that changes trust: a new SDK that sends data back to its maker, a new AI model that can use tools;
- **six months** with no review.

A **delta session** (a short update session) takes 30 minutes. Update the DFD, run STRIDE only on new or changed elements, and score again anything whose likelihood or impact moved. Most delta sessions find one or two threats. That is the point: one or two every time, not 40 once a year.

**The everyday analogy:** a car's service book. The car changes as it gets older. The stamps show it was looked after, and a buyer notices a two-year gap at once. The auditor is the buyer.

**A worked example: a delta session in 30 minutes.** Say the partner announces a second version of its webhook API with a different signing method. Both versions will run side by side for three months. That changes trust, so a trigger fires.

In the delta session, the room updates DF8 and DF9 and checks only the Webhook receiver again. They find two new threats:

- an attacker could choose whichever version is weaker while both run (a downgrade);
- the receiver now holds two keys.

The mitigations: the receiver accepts the old version only until a fixed date, and both keys are rotated on the same plan. The model gets a new version line in its change log.

**Edge cases and exceptions:**

- **Silent changes.** A new data flow added to an existing route does not trigger the CI route check. The pull request checkbox and the reviewers have to catch it.
- **The owner leaves.** Name the **role** of the feature's tech lead as owner, and update the model's front matter in the handover checklist.
- **A mitigation is quietly removed.** "Done" in the table does not stop someone deleting the HMAC check. If each mitigation is linked to a test, deleting the protection makes CI fail.

> **Boundary check:** a freshness check measures **age**, not **accuracy**. A model edited yesterday can still be wrong. A model three months old can be exactly right. The triggers matter more than the calendar.

> **Mini-challenge:** which of these are triggers? (a) The Payouts API moves from App Service to Container Apps in the same spoke, keeping its managed identity and Private Endpoints. (b) Payouts can also be requested from a new smartwatch app. (c) The fraud team changes the risk service's scoring model.
>
> <details><summary>Answer</summary>
>
> - (a) Probably not a new trust boundary, if the network path and identity really are unchanged. But check that in 10 minutes. New incoming traffic settings or a new identity would make it one.
> - (b) Yes. A new kind of client crosses TB1 in a new way, so a delta session is due.
> - (c) It does not change trust for payouts, so it belongs in the risk service's own model. Still confirm that T25's assumptions hold: the 2-second timeout and fail-closed behaviour must still work with a slower model.
>
> </details>

> **Auditor's view:** The best evidence is not a perfect model. It is a model with a Git history: created before release, updated after a pen test finding and reviewed six months later. Each High threat links to a closed work item. Each accepted risk links to a register entry with an expiry date. That history shows the control *working over time*, which is what a Type II report tests.

### Protecting the sign-in page from stolen password lists

**Credential stuffing** means trying user names and passwords stolen from other sites, in large numbers, against your sign-in page. It works because people reuse passwords. It can also hurt people who are never broken into: the flood uses up your sign-in request limits, so real customers can't get in.

In a STRIDE model, this is both spoofing and denial of service on the same entry point. Account lockout alone is a weak answer. It counts failures for each account, and the attacker tries each account only once or twice.

So add layers in front of the sign-in for VaultPay:

- limit the rate by network address and by client fingerprint, with a challenge rather than a hard block;
- close any direct address that goes around the firewall;
- ask for MFA or passkeys, so a stolen password isn't enough;
- check new and changed passwords against known leaked ones, where your provider supports it;
- plan for busy events, and let already signed-in users stay signed in.

Be careful with blocking by address. Many honest users can share one address, and attackers change theirs often.

**How you see it works:** watch the share of failed sign-ins, the number of different user names per address, and throttling errors. Alert when they jump. Run a load test on your own test tenant before a big event, and check that real journeys still complete.

### Security review before you buy another company

When VaultPay buys a small company, it also buys that company's accounts, secrets, code and legal duties. **Security due diligence** is the check before the deal closes. There is rarely time to review everything, so look for what could harm the buyer once the two are connected.

Work in rounds, most valuable first:

1. **What matters:** which customer data they hold, where it lives, and what contracts and laws cover it.
2. **Who can get in:** identity provider, admin accounts, MFA, personal accounts that own cloud resources, leavers, and secrets in code.
3. **What runs:** cloud settings, public endpoints, dependencies, backups, logging and any past incidents.

Ask for read-only access and evidence, not only questionnaire answers. A claim of "everyone uses MFA" should come with a report that shows it.

Deliver a short ranked list, not a long scan dump. For each finding give the risk to the buyer, the fix, an owner and a date. Then set **integration gates**: no network peering, identity trust or shared data until named critical items are fixed. Add a plan for 30, 60 and 90 days. Serious findings also go to the people negotiating the deal, who may change its terms. Ask the contract team about that part.

**How you see it works:** each gate has a test you can run, such as "all their admins have phishing-resistant MFA". Run it again before you connect anything.

## Boundaries, trade-offs and traps

Here you learn when threat modelling is worth the time, and how it can go wrong.

### When to use it

"What is a significant change?" asks Anjali. "My team says no change is, and Rekha says every change is."

So VaultPay wrote it down. For example, a second payout partner is significant, but a new colour for the payout button is not. A change needs a threat model before it goes into the release calendar if it touches one of these:

- **Client type or trust boundary:** any new public endpoint, partner connection, webhook, mobile or browser client, or a new way for staff to act on customer data.
- **Data:** any new store or flow of payment data, bank details, credentials, personal data or audit records.
- **Money:** anything that moves, holds or calculates money, fees or limits.
- **Identity:** any change to sign-in, tokens, roles, permissions or service-to-service authentication.
- **AI:** any feature where a model reads untrusted input or can call tools.
- **Compliance trigger:** anything that changes the PCI DSS scope, or that a SOC 2 auditor would sample as a significant change.

### When NOT to use it (or not yet)

Rajesh has a worry: "Does every small change now wait for five people and a whiteboard?"

"No," says Sanjay. "If we ask for an hour every time, people will stop asking us at all." These are the cases where a full session is too much, or comes at the wrong time:

- **Do not threat model a text change or a bug fix with no effect on the design.** A short "security considerations" line in the PR is enough.
- **Do not run a full session on a test experiment or prototype that will be thrown away.** Do it when the prototype becomes the plan. But make sure the prototype has no real data and no public endpoint.
- **Do not model the whole platform in one session.** Model features. Keep a separate, lighter platform model that features can refer to ("the edge is modelled in the platform model; this feature takes TB1 and TB2 from it").
- **Do not let the threat model replace pen testing or code review.** It finds design flaws. They find coding bugs. You need all three.
- **Do not use a tool for a team's first session.** Use a whiteboard. Learn the questions first, then choose a tool if it helps.

### Hard boundaries and security traps

"How many of our tests switch the risk service off?" Anjali asks the team. It gets quiet. "Then we have only drawn the good day." That is the first trap here, and the others are just as easy to miss:

- **Modelling only the success path.** Threats live in the failure paths: timeouts, retries, partial failures, "what if the risk service is down?". OWASP Top 10:2025 added **A10 Mishandling of Exceptional Conditions** for exactly this reason. At every arrow ask "and what if it fails?".
- **Forgetting the people and the pipeline.** Ops staff, support agents, CI/CD and administrators are actors with very large rights. VaultPay's T18 (phished ops admin) and T20 (pipeline taken over) were nearly left out.
- **Trusting "internal".** An arrow inside a trust boundary still needs a spoofing question. All of Chapter 5's story was about an "internal" API that was not internal.
- **Mixing up authentication and authorisation.** "The user is signed in" does not protect against "the user can change another merchant's bank account". That is BOLA, the bug that started this track.
- **Token replay and confused deputies** (a service tricked into using its power for someone else) across service boundaries. A token made for one API is accepted by another. Fix the audience (see [Chapter 1](#sec-tokens)).
- **XSS and CSRF on the BFF.** The BFF moved tokens out of the browser (good against XSS). But cookie sessions bring CSRF back. Ask both questions on DF1.
- **Broad RBAC on workload identities.** "What can *this* element do if someone takes it over?" is the elevation question most teams skip.
- **No owner, no date.** A threat without an owner is only a wish. A mitigation without a date is a task nobody will ever pick up. For example, "we should sign the webhook" helps nobody. "Anjali, by Wednesday" does.
- **Scores treated as exact.** A "16" is not more correct than a "15". Use the bands to decide, and spend the discussion on the reason, not the digit.

### How to choose: one rule

**Model before you build. Model what crosses a trust boundary. Stop at one hour. A small model with owners is better than a complete model without them.** You may have time for only one thing. Then draw the DFD and ask the six STRIDE questions at every arrow that crosses a boundary.

> **Mini-challenge:** three changes arrive in the same week. Which need a threat model before the release calendar? (a) Renaming "Instant payout" to "Pay me now" in the app. (b) Letting finance users, not only owners, add a beneficiary. (c) Raising the daily limit for instant payouts to a higher value for large merchants.
>
> <details><summary>Answer</summary>
>
> - (a) No. It is a text change with no effect on the design, so a "security considerations" line in the PR is enough.
> - (b) Yes. It changes authorisation on the riskiest action in the feature, and it opens T17 again.
> - (c) Yes, under "Money". Limits are asset A6, and raising them changes the impact of T01 and T21.
>
> One 30-minute delta session covers both (b) and (c).
>
> </details>

## Templates, policies and threat models

First comes a model that is really filled in, then the empty one for your own feature. Read the filled one like a colleague's homework: which reason would you question?

> [!TIP]
> Keep the session short and repeat it when the design changes. Small and frequent works better than big and rare.

### The complete threat model: VaultPay instant payouts

This is the model as it is in VaultPay's repository at `docs/threat-models/instant-payouts.md`, after the session and the four-day fix. Copy its structure.

#### 1. Summary

| Field | Value |
|---|---|
| Feature | Instant payouts to merchant bank accounts over Faster Payments, through a payout partner |
| Version | 1.2 |
| Status | Signed off, live |
| Model owner | Anjali, API team lead |
| Security reviewer | You, principal security and identity architect |
| Risk owner | Sanjay, CISO |
| Session held | Month 4, week 3 (Friday) |
| Last reviewed | Month 4, week 4 (sign-off after fixes) |
| Next review | Month 10, or earlier on any trigger in the engineering standard |
| Related | [Zero Trust design, Chapter 5](#sec-zero-trust), merchant role model in [Chapter 3](#sec-entra-authz), ADR-031 "Instant payouts eligibility" |

#### 2. Scope

**In scope:** payout request (web and mobile through the BFF), and beneficiary (bank account) add and change. Also the Payouts API, Risk service call, Ledger reservation and settlement, and Service Bus payout queue. Also the Payout adapter, partner webhook receiver, and ops console "release held payout" and "change payout limit" actions.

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

- Merchants are in the Entra External ID tenant and sign in through the BFF. Tokens never reach the browser.
- All services run in the payments spoke behind Private Endpoints, as in [Chapter 5](#sec-zero-trust).
- The payout partner is legally liable for losses caused when *its* systems are taken over.
- Once the partner accepts a Faster Payments payout, it practically cannot be reversed.
- The fraud analytics team owns the Risk service, and it has its own model.

#### 6. Data-flow diagram and trust boundaries

The level-1 DFD is the diagram in [Step 2](#h-step-2-draw-the-data-flow-diagram). Trust boundaries:

| ID | Boundary | What crosses it | Check at the boundary |
|---|---|---|---|
| TB1 | Internet to VaultPay edge | DF1, DF9 | Front Door WAF and BFF session for merchants; Application Gateway mutual authentication for the partner |
| TB2 | Edge to payments spoke | DF2, DF3, DF11 | APIM token validation, Private Endpoints, token validated again in each service |
| TB3 | Payments spoke to payout partner | DF8 | Azure Firewall FQDN rule, mTLS, partner-side IP allow list |
| TB4 | Staff zone to admin API | DF11 | Workforce Conditional Access, PIM, `validate-azure-ad-token` with auth context |
| TB5 | Services to data stores | DF5, DF6, DF12, DF13 | Managed identity with data-plane roles, Private Endpoints |

> **Why Application Gateway for the partner webhook, and not Front Door?** Front Door is right for the merchants, who sit everywhere. The payout partner is one caller, and it proves itself with a client certificate. This check belongs near the app, and Application Gateway does it inside VaultPay's own network. The price is a second entry with its own rules. **I'd change when** the partner signs its calls and no certificate is needed. [Duel in detail](#why-network/h-front-door-or-application-gateway)

#### 7. STRIDE threat table

L = likelihood, I = impact, R = risk (L × I) before mitigation. Res = residual (remaining) risk after mitigation.

| ID | Element | STRIDE | Threat | L | I | R | Mitigation | Controls | Owner | Res | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|
| T01 | E1 merchant, DF1 | S | Phished merchant session changes the bank account and cashes out instantly | 4 | 5 | 20 | Step-up (sign-in within 5 minutes) for beneficiary change and payout; 24-hour cooling-off before a new beneficiary can receive instant payouts; email and push alert on change | API6:2023, ASVS authentication, CC6.1 | Vivek | 8 | Done |
| T02 | P7 webhook receiver, DF9 | S | Forged "failed" webhook triggers a retry and a double payout | 3 | 5 | 15 | mTLS at Application Gateway, HMAC with timestamp, event-ID dedupe, re-fetch status from partner API, no auto-retry without ledger check | API10:2023, ASVS API, PCI 6.2.4 | Anjali | 4 | Done |
| T03 | P5 Ledger API, DF5 | S | Another internal service calls the reserve endpoint | 2 | 5 | 10 | Managed identity token, app role `Ledger.Reserve`, assignment required, exact audience | API2:2023, CC6.1 | Anjali | 3 | Done |
| T04 | DF1, P3 | T | Client changes amount, fee or currency in the request | 4 | 4 | 16 | Server computes fee and available balance; currency fixed to account; amount must be at most the available balance | API3:2023, ASVS validation | Anjali | 4 | Done |
| T05 | P3, D1 | T | BOLA: merchant A changes merchant B's beneficiary by ID | 3 | 5 | 15 | Tenant-scoped queries; resource-based authorisation handler; per-endpoint BOLA tests in CI | API1:2023, A01:2025, CC6.1 | Anjali | 4 | Done |
| T06 | D2 queue, DF6 | T | Payout command forged or replayed on the queue | 2 | 5 | 10 | Sender role only for Payouts API, Receiver only for adapter; Private Endpoint; adapter checks reservation state and idempotency key | CC6.1, PCI 7.2 | Amit | 3 | Done |
| T07 | P3, P5 | T | Two concurrent requests both pass the balance check | 4 | 4 | 16 | Atomic conditional reservation in one statement; unique index on merchant and idempotency key; parallel-request test | API6:2023, ASVS business logic | Anjali | 4 | Done |
| T08 | E1 merchant | R | Merchant denies requesting a payout | 3 | 3 | 9 | Audit event with user ID, auth time, MFA method, device, IP, idempotency key; immutable storage | ASVS logging, CC7.2, PCI 10.2 | Rekha | 4 | Done |
| T09 | E3 ops, P8 | R | Ops user releases a held payout and later denies it | 2 | 4 | 8 | Staff object ID and PIM activation ID on every admin action; four-eyes over £10,000 | CC6.3, PCI 10.2 | Sanjay | 3 | Done |
| T10 | P3, logs | I | Full bank details in API responses or logs | 3 | 4 | 12 | Mask to last four digits in responses; log redaction processor; never log bodies | A09:2025, CC6.7, SOC 2 C1.1 | Anjali | 3 | Done |
| T11 | P3 | I | BOLA on `GET /payouts/{id}` reveals another merchant's payouts | 3 | 4 | 12 | Same handler as T05; non-sequential IDs reduce enumeration but aren't the control | API1:2023 | Anjali | 3 | Done |
| T12 | D3 Key Vault, P6 | I | Partner mTLS private key exfiltrated | 2 | 5 | 10 | Only the adapter's identity can read it; no standing human access (PIM); rotation every 90 days; alert on reads by other identities | ASVS secret management, CC6.1 | Amit | 4 | Done |
| T13 | P3 | I | Stack traces or partner error bodies returned to clients | 3 | 2 | 6 | Global exception handler returns ProblemDetails with a correlation ID only | A10:2025, A02:2025 | Anjali | 2 | Done |
| T14 | P2, P3 | D | Payout flood exhausts the partner's rate limit for everyone | 3 | 4 | 12 | Per-merchant rate limit and daily quota in APIM; queue-based load levelling; partner quota alert | API4:2023, CC7.2 | Amit | 4 | Done |
| T15 | P6 adapter | D | Partner outage causes a retry storm and duplicate submissions | 3 | 4 | 12 | Backoff with jitter, circuit breaker, idempotency key sent to partner, dead-letter with ops alert | A10:2025, CC7.4 | Anjali | 4 | Done |
| T16 | P7, DF9 | D | Webhook endpoint flooded with junk | 3 | 2 | 6 | WAF rate rule; mTLS rejects at handshake; 64 KB body limit | API4:2023 | Amit | 2 | Done |
| T17 | P3 | E | Viewer or finance user changes beneficiaries (BFLA) | 3 | 5 | 15 | Permissions `Payouts.Request` and `Beneficiaries.Write` checked in code; role matrix tests | API5:2023, CC6.3 | Vivek | 3 | Done |
| T18 | E3 ops, P8 | E | Phished ops admin raises limits or releases held payouts | 3 | 5 | 15 | Phishing-resistant MFA, compliant device, PIM activation with approval, four-eyes, alert on limit changes | CC6.1, PCI 8.4 | Vivek | 5 | Done |
| T19 | P3 identity | E | Payouts API identity has broad roles, so a compromise reaches other resources | 2 | 5 | 10 | Data-plane roles on named resources only; quarterly role review | CC6.3, PCI 7.2 | Amit | 3 | Done |
| T20 | CI/CD | E, T | Compromised pipeline deploys modified payout code | 2 | 5 | 10 | Workload identity federation; branch protection; two reviewers on payments repo; environment approval; signed artefacts (see [Chapter 9](#sec-devsecops)) | A03:2025, A08:2025, CC8.1 | Amit | 4 | Month 5 |
| T21 | E1, P4 | S, E | Synthetic merchant funds balance with stolen cards and cashes out instantly | 4 | 5 | 20 | Eligibility: KYB verified, account at least 30 days old, settled funds only, daily cap; risk velocity rules; hold over threshold | API6:2023 | Fraud analytics lead | 8 | Done |
| T22 | DF1, P3 | T | Negative amounts or rounding tricks credit the merchant | 3 | 3 | 9 | Integer minor units; amount between £1 and the limit; fee rounded up server-side | ASVS validation | Anjali | 2 | Done |
| T23 | D1 database | I | Insider or compromised admin bulk-reads bank details | 2 | 5 | 10 | Entra-only auth; PIM-gated read group; column encryption for account numbers; SQL auditing with bulk-read alert | CC6.1, SOC 2 C1.1, PCI 10.2 | Sanjay | 4 | Month 6 |
| T24 | P3 config | E | Feature flag mistake exposes payouts to ineligible merchants or skips checks | 2 | 4 | 8 | Eligibility checked in code regardless of flag; flag store RBAC; flag changes audited | CC8.1 | Anjali | 3 | Done |
| T25 | P3, P4 | D, E | Risk service timeout makes payouts skip fraud checks (fail open) | 3 | 5 | 15 | Fail closed: hold the payout and queue for review; alert on risk-service errors | A10:2025, CC7.2 | Anjali | 3 | Done |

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
| T01 | 8 Medium | Real-time phishing kits can still pass step-up for some merchants | Accept with Sentinel detection on "beneficiary change then payout", and passkeys pilot | Sanjay | Month 10 | RR-044 |
| T21 | 8 Medium | Synthetic identities can pass KYB | Accept with fraud monitoring and weekly caps review | Sanjay | Month 10 | RR-045 |
| T18 | 5 Low | A determined insider with approval collusion | Accept | Sanjay | Month 10 | RR-046 |
| T20 | 4 Low after month 5 | Artefact signing not live until month 5 | Accept interim, tracked to month 5 | Sanjay | Month 5 | RR-047 |
| T23 | 4 Low after month 6 | Column encryption lands month 6 | Accept interim, tracked to month 6 | Sanjay | Month 6 | RR-048 |

Accepted risks are written in the risk register using the format in [Template 5: risk register entry](#ea-governance/h-template-5-risk-register-entry), with expiry dates, as described in [Exceptions with an expiry date](#ea-governance/h-exceptions-with-an-expiry-date).

#### 10. Validation

- T02, T05, T07, T11, T17 have automated tests in CI (webhook signature, BOLA per endpoint, parallel reservation, role matrix).
- T01, T18 have Sentinel analytics rules with a monthly test event.
- The month 5 external penetration test includes instant payouts in scope, with this model shared with the tester.

#### 11. Change log

| Version | When | Change | By |
|---|---|---|---|
| 1.0 | Month 4, week 3 | Session held, 25 threats, 4 blockers | Anjali and you |
| 1.1 | Month 4, week 3 | Blockers fixed, residual risks scored | Anjali |
| 1.2 | Month 4, week 4 | Signed off by Sanjay, register entries linked | You |

### The blank template

Copy this into `docs/threat-models/[feature].md`. Delete the help text in italics as you fill it in. If you have only 20 minutes, fill in sections 6 and 7: the drawing and the threats.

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

Print these, or paste them into the meeting chat. Each STRIDE letter has one card. For example, hand the **D** card to the person who talks least. "What if its dependency is down?" is a question that anybody can read aloud, and it finds T25.

| Card | Ask at every... | Questions |
|---|---|---|
| **S** | External entity, process | Who's calling? How do we know? What if the token is for another API? What if the caller is a forged partner? What if the session is stolen? |
| **T** | Process, store, flow | Can the client change this field? Can two requests race? Can a message be replayed? Who can write to this store? |
| **R** | External entity, process, log store | If they deny it, what do we show? Is the log tamper-evident? Does it record who, when, how they authenticated? |
| **I** | Process, store, flow | What's in the response, the logs, the error? Can one tenant see another's data? What leaks through timing or IDs? |
| **D** | Process, store, flow | What if this gets 1,000 times the traffic? What if its dependency is slow or down? Does it fail closed or open? |
| **E** | Process | Can a low role do a high-role action? What can this element's identity do if it's compromised? Who can change its config? |

### A one-page policy for threat modelling

"One page, please," says Rekha. "Nobody has ever quoted page two of a policy to me."

> **Policy SEC-TM-01 (VaultPay).**
>
> - Every significant change, as defined in the engineering standard, has a threat model in its repository before it is added to the release calendar.
> - A security architect reviews the model.
> - Every High threat is mitigated, or accepted in writing by the CISO, before release.
> - Every Medium threat has an owner and a target date.
> - Accepted risks are written in the risk register with an expiry of at most six months.
> - Models are reviewed on any listed trigger, and at least every six months while the feature is live.
> - Evidence (the model's Git history, linked work items and register entries) is kept for the audit period.

## Microsoft Entra and Azure implementation

This section turns the planned fixes into settings and code in Azure.

Threat modelling is a practice, not a product. The Azure work is in two places: **storing and tracking the model** so it stays up to date, and **building the protections** it asks for. Here is what VaultPay built for instant payouts.

### Threat model as code in the repository

The model is Markdown. A small CI job warns when code under a modelled path changes and the model has not been reviewed for six months. It fails the build when a new public route appears with no matching model. Shape only: change the paths and the date reading to fit your repository.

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

There is also a line in the pull request template, so the question is asked every time:

```markdown
## Security
- [ ] This change crosses a trust boundary, adds a data store, touches money or changes auth.
      If ticked, link the threat model update: docs/threat-models/...
```

### Turning threats into work items

Every High and Medium threat becomes a tracked issue with its threat ID, so auditors can follow a threat to its fix. With the GitHub CLI:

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

If you would rather create the DFD and a list of possible threats from code, OWASP pytm describes the system in Python. Shape only: class and attribute names differ between versions, so check the project's current docs.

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

Use its output as a list of questions for the session, never as the model itself.

### Mitigation T01: step-up in the BFF

The BFF holds the merchant's session and ID token (tokens never reach the browser, as in [Chapter 2](#sec-oauth-flows)). Before a payout or a bank account change, it checks how long ago the merchant signed in.

"So we ask our best customers to sign in twice?" asks Rajesh. "Only when money moves," says Vivek. "Not when they read an invoice."

If the last sign-in was too long ago, the BFF sends them back through sign-in with `max_age`. Then the identity provider authenticates them again, including MFA. Check in the current docs whether Conditional Access authentication context is available in your External ID tenant. This method works either way.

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

`max_age` must be added to the OpenID Connect request. For example, in `OnRedirectToIdentityProvider`, set `context.ProtocolMessage.MaxAge` from the property. Shape only: check the docs for your library version.

**The everyday analogy:** the cash machine already has your card, but it still asks for your PIN again before a large withdrawal. Step-up is that second PIN. It proves the person is here **now**, not only that a session exists.

**Edge cases and exceptions:**

- **Refreshing a token is not signing in again.** When the BFF refreshes tokens silently, `auth_time` (time of sign-in) stays at the first sign-in. That is correct: a refreshed session is still an old sign-in.
- **`auth_time` is missing.** `IsFresh` returns false, so the merchant is asked to sign in again. That is safe. But if the claim never arrives, the merchant goes round in a loop. OpenID Connect requires `auth_time` when `max_age` was requested, so check the claim is in the ID token.
- **Clocks disagree.** A small time difference between the identity provider and the BFF can make a new sign-in look old. Allow a small margin.

> **Boundary check:** step-up defeats a stolen session cookie. It does not defeat a real-time phishing proxy that passes on the MFA prompt while the merchant is fooled. That is why T01 keeps a remaining risk of 8, and why the passkeys pilot is part of the acceptance.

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

After checking, the receiver **fetches the payout's status again from the partner's API** and acts on that, not on the webhook body. The HMAC key is in Key Vault and is read with the receiver's managed identity.

**Edge cases and exceptions:**

- **The body was rewritten.** The HMAC covers the exact bytes the partner sent. Read the raw body before any JSON model binding. Reformatting the JSON, even changing the key order, breaks the signature.
- **The event is recorded, then processing fails.** "First writer wins" means that after a crash, the partner's redelivery is ignored. Record events as "processing" and mark them done after the ledger call. Or rely on the nightly reconciliation with the partner's API to find the gap.
- **Keys rotate.** During a rotation, accept a signature from the old or the new key for a short, fixed period, and log which key matched.

The same verify, store and acknowledge pattern for a payment provider's webhooks is in Finance: [The webhook handler](#fin-payments/h-3-the-webhook-handler-verify-store-acknowledge).

### Mitigation T07: the atomic reservation

The bug was "read balance, check, then reserve" in two trips to the database. The fix is one statement that works only if the money is there, plus a unique index that makes a repeated idempotency key do nothing.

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

If the insert fails on the unique index, the transaction undoes the reservation. The API then returns the first payout for that idempotency key.
(`SET XACT_ABORT ON` matters here. Without it, a unique key error ends only the statement. The reservation would stay unless the caller rolls back.) The general pattern is in Services: [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works).

**The everyday analogy:** a cinema ticket desk that checks the seat is free and sells it in one action. If two people ask for seat F7 at the same moment, one gets it and the other hears "sold out". Nobody is told "it is free" and then turned away at the door.

**Edge cases and exceptions:**

- **Read committed snapshot is on.** The conditional `UPDATE` still checks the row's newest committed value and locks it, so the race stays closed. A separate `SELECT` then `UPDATE` would not be safe; see [RCSI breaks a check-then-insert](#sa-m12/h-q586-rcsi-breaks-a-check-then-insert-policy-number).
- **A very busy merchant.** Every payout for one merchant updates one row, so their requests wait in a queue. That is fine at payout volumes. It would not be for card authorisations.

### Mitigation T25: fail closed on the risk check

In this code, read the `catch` first. It decides what happens to the money when no answer comes.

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

The difference from the original is one line: the original returned `Proceed` in the `catch`. OWASP Top 10:2025's A10 (Mishandling of Exceptional Conditions) has many one-line differences like this.

**The everyday analogy:** the time lock on a bank vault. If the power fails, the door stays shut. Nobody would design it to swing open in a power cut, but that is what the original `catch` did.

**Edge cases and exceptions:**

- **Held payouts pile up.** During a 30-minute risk service outage, every payout goes to the review queue. Make the review team big enough, and check held payouts again automatically when the risk service recovers.
- **The merchant gave up.** If the caller's own token is cancelled, the payout is also held. That is harmless. But raise alerts on the risk service's errors, not on the number of holds, or abandoned requests will wake someone.

> **Boundary check:** fail closed is right for actions that move money. For a read, such as showing a balance, failing closed just breaks the page. Show a cached value with a time stamp instead. The general rule is in [Fail closed vs fail open](#azure-production/h-fail-closed-vs-fail-open).

### Detective control for residual T01: a Sentinel rule

Residual risk is risk you have chosen to *watch*. This KQL query, as a Microsoft Sentinel scheduled analytics rule, flags a bank account change followed by a payout within 30 minutes. It assumes the Payouts API writes custom events to a workspace-based Application Insights resource. The event and property names are VaultPay's own.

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

With the 24-hour waiting time in place, this should never fire for a *new* bank account. If it does, either the waiting time has a bug or someone found a way round it. Either way, you want to know.

**Edge cases and exceptions:**

- **The rule looks back too little.** The `changes` part has no time filter of its own, so the rule's query period limits it. Make the period longer than the 30-minute window plus the run frequency. Otherwise a change just before the last run is missed.
- **Events arrive late.** Logs can take time to arrive. Overlapping query periods catch late events, but cause some repeated alerts.

> **Boundary check:** this is a **detective** control (it finds, it does not stop). With instant payouts, the money is already gone when it fires. It is there to prove the preventive control still works, and to start recovery quickly, not to stop the loss.

> **Mini-challenge:** A month after launch, the product team wants **scheduled payouts through an API**. Merchants' accounting systems call `POST /payout-schedules` with an API key that the merchant creates in the portal. Name three new threats, with STRIDE letters, that this adds to the model, and the boundary they are on.
>
> <details><summary>Answer</summary>
>
> It adds a new external entity (the accounting system) and a new flow across TB1. Likely threats:
>
> 1. **S:** a leaked or stolen API key lets anyone create schedules. Mitigate with keys limited to `Payouts.Schedule` only, short expiry, IP limits where possible, and better, OAuth client credentials instead of fixed keys.
> 2. **E:** a key that creates schedules can also change bank accounts (BFLA). Mitigate by never allowing bank account changes with API keys.
> 3. **R:** a merchant denies creating a schedule because "the integration did it". Mitigate by recording which key created it and who created the key.
>
> A strong answer also notes **D** (a faulty integration creating thousands of schedules), and that the waiting time for new accounts must apply to scheduled payouts too. Then book a 30-minute delta session.
>
> </details>

### Security checklist

Rekha never asks for thirteen ticks. "Pick one, and show me what is behind it." So tick a line only if you could open the proof right now:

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

One question would have caught the first story. The second one had 140 answers and still failed.

### The BOLA that a threat model would have asked about

Back in week 1, before this track's story starts, the invoices API let one merchant read another's invoices by changing an ID. In this chapter's terms, that is T05 and T11. Anjali's team had a design document, a code review and passing tests.

Nobody had asked the **I** question at the invoices process: "Can one tenant see another tenant's data here?"

In month 4 you ran a threat model on the invoices API after the fact. That question was the third one asked, and the answer was clear in seconds. Anjali said it best: "We were not missing skill. We were missing the question." That is why VaultPay's prompt cards put access across tenants under **I** and **E** for every process that takes an ID.

> 🔗 **Deep dive:** the attack, the fix and the tests for BOLA are in [Chapter 7](#sec-owasp-web-api). The authorisation model that prevents it is in [Chapter 3](#sec-entra-authz).

### The 140-threat document

Before joining VaultPay, Sanjay had seen a large retailer's threat modelling programme fail. A consulting company ran a three-day workshop for each system. It delivered a 40-page document with 140 threats per system, mostly made by a tool and sorted in a hurry.

The documents went into a SharePoint library. A year later, an auditor asked how many of the Highs had been fixed. Nobody knew, because none had owners or tickets, and half no longer matched the architecture.

The programme was stopped as "too expensive for the value". Sanjay brought this lesson to VaultPay. **The unit of threat modelling is the mitigation with an owner, not the number of threats.** A session that produces five fixes with owners has done its job. A document with 140 threats and no owners has not.

### The webhook probe

Three weeks after launch, Amit notices a sudden group of failed TLS connections in the Application Gateway logs for the webhook listener. There were a few thousand in an hour, from a few IPs, with no client certificate.

An automatic scanner had found the host name. It was trying common webhook paths with JSON bodies that looked like events from popular payment providers.

Before the threat model, that endpoint accepted any well-formed JSON, and a "failed" status started an automatic retry. After it, the scanner never got past the TLS connection. Nobody can say for sure that the scanner would have found the auto-retry.

But T02's fix took two days of work. The other way was to find out at great cost.

> **War story:** The most useful sentence in a threat modelling session often comes from the product manager, not the engineers. At VaultPay, it was "Wait, can they really change the bank account and pay out in the same minute?"
> Engineers had built both features correctly, in different sprints, for different reasons. Only the person who knew what a fraudster *wanted* saw the two together.

## Interview corner

Practise walking through a design and naming its risks. Then compare with the model answer.

**Q1. What is STRIDE, and how do you use it in practice?**

STRIDE is a memory word for six kinds of threat. Each one breaks a security property:

- Spoofing (authenticity);
- Tampering (integrity);
- Repudiation (non-repudiation, so people cannot deny actions);
- Information disclosure (confidentiality);
- Denial of service (availability);
- Elevation of privilege (authorisation).

In practice you draw a data-flow diagram with trust boundaries, then apply STRIDE per element. External entities get S and R. Processes get all six.

Data stores get T, I, D (and R if they hold logs). Data flows get T, I, D. You look hardest at flows that cross trust boundaries.

A strong answer says that STRIDE finds kinds of threat, and you still need scoring, owners and follow-up.

**Q2. How would you run a threat-modelling session for a new feature with a team that's never done one?**

Keep it to 60 minutes and five to seven people: a facilitator, the builders, someone from identity and platform, product, and a scribe.

Use the four questions: what are we working on, what can go wrong, what will we do about it, did we do a good job. Draw a DFD together on a whiteboard in 15 minutes.

Walk STRIDE per element for 25. Score and give owners in the last 15. No designing fixes while looking for problems, and no blame.

Use a whiteboard, not a tool, for the first session. The output is a short list of mitigations with owners, launch blockers, and accepted risks signed off by a risk owner.

**Q3. Why did DREAD fall out of favour, and what do you use instead?**

DREAD's scores are personal opinion and differ between people. Discoverability rewards security by hiding. Reproducibility and Exploitability overlap. Averaging hides threats that are very bad but unlikely. Microsoft's own SDL stopped using it.

Most teams now use likelihood times impact on 1 to 5 scales, with written reasons. They put the result into bands (High, Medium, Low) that match the organisation's risk register. The talk about why it is that number matters more than the number.

**Q4. How do you keep a threat model from going stale?**

Store it in the repository as text (Markdown with a Mermaid DFD), so it is reviewed in pull requests. Define events that make it out of date: a new trust boundary, new data types, auth changes, incidents, risky dependency changes, or six months passing. Run 30-minute delta sessions on only the changed parts.

Link every High and Medium threat to a work item, and every accepted risk to a register entry with an expiry. Add a CI check that warns when modelled code changes and the model is old. Give the model a named owner: the feature's tech lead, not the security team.

**Q5. A partner sends you webhooks that change payout status. What threats do you model, and how do you mitigate them?**

The threats:

- spoofing (anyone can POST to the URL);
- tampering (the body changed on the way or by a proxy);
- replay (an old real webhook sent again);
- denial of service (flooding);
- the business logic threat of acting on a false status, such as retrying a payout that really succeeded.

Mitigate with mTLS, or at least a signed payload (HMAC over time stamp and body, compared in constant time). Add a time stamp limit and removal of repeated event IDs against replay. Add rate limits and body size limits.

Most important: treat the webhook as a notification. Fetch the status again from the partner's API before acting, and never retry money movement automatically without checking the ledger.

## Check your understanding

1. What are the four questions of threat modelling?

<details><summary>Answer</summary>

What are we working on? What can go wrong? What are we going to do about it? Did we do a good enough job?

</details>

2. Which STRIDE categories do you ask of a data flow, and why not spoofing?

<details><summary>Answer</summary>

Tampering, information disclosure and denial of service. A flow does not authenticate anything by itself. Spoofing is asked of the process or entity at each end, which is where identity is checked.

</details>

3. What happens if the risk service times out and the code fails open?

<details><summary>Answer</summary>

Every payout during the outage skips fraud checks. An attacker who can slow the risk service down, or just waits for an outage, gets payouts with no checks. That is T25, and the fix is to hold the payout for review.

</details>

4. A threat scores likelihood 1, impact 5. It's Low by the bands. What do you do?

<details><summary>Answer</summary>

Do not just file it as Low. Any impact of 5 gets a named owner and a review date, and you check that the reason for the likelihood is true. Bands put threats in order. They do not make very bad results safe.

</details>

5. Your team wants a tool to generate threats for its first session. Which would you choose: the tool, or a whiteboard?

<details><summary>Answer</summary>

A whiteboard. The first session is about learning the questions and owning the answers. A tool's long generated list looks like work and often is not sorted. Add a tool later if it helps.

</details>

6. Why is a webhook a notification and not an instruction?

<details><summary>Answer</summary>

Because it comes over a less trusted channel and can be fake, repeated or out of date. Accept it as "something changed", then fetch the truth again from the partner's API before you move money.

</details>

## Key takeaways

- **Threat modelling is four questions, asked before you build:** what are we working on, what can go wrong, what will we do, did we do enough.
- **One hour, five to seven people, a whiteboard.** Small, frequent and owned beats big, rare and complete.
- **Draw the DFD first, then circle every arrow that crosses a trust boundary.** That is where the threats gather.
- **Apply STRIDE per element**, and do not skip error paths, people, pipelines or "internal" flows.
- **Use attack trees for the goals that hurt most**, to find the one protection that breaks a whole branch.
- **Score with likelihood × impact and a written reason.** DREAD's exactness is false. The value is in the talk.
- **Every threat ends in a decision:** mitigate, eliminate, transfer or accept, with an owner, a control mapping and a date.
- **Accepted risks go to the risk register with an expiry.**
- **Treat webhooks as notifications, fail closed when a dependency breaks, and make check-and-change one step.** Those three alone would have saved VaultPay's launch.
- **Keep the model in the repository, with triggers and a review date.** A model with a Git history is the best audit evidence you can have.

## Next steps

- [Chapter 7 · OWASP Top 10 for web and APIs, with exploits and fixes](#sec-owasp-web-api)
- [Chapter 9 · Secure SDLC, supply chain and security incident response](#sec-devsecops)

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
