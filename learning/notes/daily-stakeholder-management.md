---
title: Stakeholder management
track: Daily
date: 2026-12-01
summary: How to find everyone who can affect your project, decide how much attention each needs, keep them aligned, and handle the difficult ones, with the power–interest grid, RACI and real scenarios.
---

## In short

Projects rarely fail for technical reasons alone. They fail because **the wrong people weren't involved, the right people weren't informed, or someone powerful was surprised**. Stakeholder management means: **know who matters, know what they care about, and give each the right level of attention.**

Thursday, 11:20, eleven days before go-live. An email arrives from someone you've never met, copied to your sponsor: "I'm the head of information security. Why am I only hearing about this today?" Every technical decision was sound. You just never shared one with them.

## Key takeaways

- List **everyone** affected, not just the people in your meetings.
- Use the **power–interest grid** to decide how much attention each person needs.
- Learn what each stakeholder **really cares about**: their goals, fears and measures of success.
- Use **RACI** so everyone knows who decides, who does the work, who's consulted and who's informed.
- **No surprises.** Powerful people should hear important news from you first.

## Step 1: Find your stakeholders

Ask: "Who is affected by this project, who can influence it, and who can block it?"

**The everyday analogy:** a wedding guest list. Forget a cousin and you'll hear about it for years; forget the person with the venue keys and there's no wedding.

Typical stakeholders for a solution architect:

| Group | Examples |
|---|---|
| **Client leadership** | Sponsor, CIO, CFO, business heads |
| **Client teams** | Product owner, end users, IT operations, security, compliance |
| **Your company** | Delivery manager, account manager, practice head |
| **Your team** | Developers, testers, offshore leads |
| **Third parties** | Other vendors, platform providers, auditors |

Don't forget the **quiet blockers**: security, compliance, procurement and operations. They can stop a project late if they're ignored early.

**Edge cases and exceptions:**

- **The sponsor changes.** The new one never agreed to your plan. Book one meeting to re-confirm goals and decisions.
- **The real decision-maker isn't in the room.** If your contact keeps saying "I'll check", ask: "Who else needs to be comfortable with this?"

## Step 2: Map them on the power–interest grid

The **power–interest grid** (based on Aubrey Mendelow's work) sorts stakeholders by how much **power** they have over the project and how much **interest** they have in it.

```mermaid
flowchart TB
  subgraph HIGH["High power"]
    KS["Keep satisfied<br/>High power, low interest<br/>e.g. CFO, security head"]
    MC["Manage closely<br/>High power, high interest<br/>e.g. sponsor, product owner"]
  end
  subgraph LOW["Low power"]
    MO["Monitor<br/>Low power, low interest<br/>e.g. other departments"]
    KI["Keep informed<br/>Low power, high interest<br/>e.g. end users, support team"]
  end
```

| Quadrant | Who | What to do |
|---|---|---|
| **Manage closely** | Sponsor, product owner | Involve in decisions; regular one-to-ones; no surprises |
| **Keep satisfied** | CFO, security head, compliance | Short, targeted updates on what matters to them; consult before key decisions |
| **Keep informed** | End users, support teams | Regular updates, demos, ask for feedback |
| **Monitor** | Others on the edges | Occasional updates; watch for changes in interest |

People move between quadrants. A security head with low interest becomes **very** interested the day you propose sending data to an AI service.

> **Boundary check:** the grid is a snapshot, and it only sees formal power. A respected senior developer with no budget can still sink a design by doubting it in the corridor. Mitchell, Agle and Wood's 1997 "salience" model adds two more lenses: **legitimacy** (is their claim valid?) and **urgency** (does it need attention now?).

> **Mini-challenge:** an external auditor will review the platform once, in month nine. Interest is low today. Which quadrant, and what do you do now?

<details><summary>Answer</summary>

Keep satisfied. Ask now what evidence they'll want, so you build the records in rather than reconstruct them later.

</details>

## Step 3: Understand what each one cares about

For each key stakeholder, write down:

| Question | Example: the CFO |
|---|---|
| What's their **goal**? | Reduce cost; predictable spending |
| What do they **fear**? | Budget overruns; projects that never end |
| How do they measure **success**? | ROI, cost per report, headcount effort saved |
| How do they like to **communicate**? | Short email, numbers first, no jargon |
| Who **influences** them? | The COO and the sponsor |

Then **frame your message in their terms**:
- To the **CFO**: "Phase one costs X and saves about 12 hours a week, so it pays back within the year."
- To **security**: "No data leaves your cloud, and every access is logged."
- To **end users**: "No more copying numbers on Monday mornings."
- To the **developers**: "One shared pattern, so no more rewriting the same code for every report."

Same project, four different messages, all true.

> **Boundary check:** framing changes the emphasis, never the facts. Test it: could all four people read all four messages without spotting a contradiction?

## Step 4: Agree who does what: RACI

**RACI** makes roles clear for each key decision or deliverable:

- **R: Responsible:** does the work.
- **A: Accountable:** owns the outcome and signs off (only one person).
- **C: Consulted:** gives input before the decision.
- **I: Informed:** told after the decision.

**The everyday analogy:** a restaurant kitchen. Line cooks are **responsible** for the dishes; the head chef is **accountable** for every plate that leaves; the supplier is **consulted** about what's fresh; front of house is **informed** what's off the menu tonight.

| Decision | Architect | Sponsor | Security | Product owner | Dev team |
|---|---|---|---|---|---|
| Overall architecture | **A / R** | I | C | C | C |
| Data hosting location | R | **A** | C | I | I |
| Feature priority | C | I | — | **A / R** | C |
| Go-live decision | C | **A** | C | R | I |

A RACI prevents the classic problems: two people both thinking they decide, or nobody thinking they do.

**Edge cases and exceptions:**

- **A committee as the A.** A committee can't be held to account. Name the chair as the A, and the committee as C.
- **Too many Cs.** Every C adds delay. If a decision lists six, ask which two would change the outcome.

Some teams prefer **DACI** (Driver, Approver, Contributors, Informed), which names who drives the decision forward.

> **Mini-challenge:** spot the bug: "Security design: Architect A, Security A, Dev team R, Sponsor I."

<details><summary>Answer</summary>

Two As: when they disagree, nobody settles it. Pick one, and make the other C.

</details>

## Step 5: Keep them aligned over time

- **Communication plan:** who gets what, how often, in what format.
- **One-to-ones** with your "manage closely" stakeholders, even 15 minutes every two weeks.
- **No surprises:** if a key stakeholder will be affected, tell them **before** the meeting where it's announced.
- **Pre-wire big decisions:** talk to key people individually before the decision meeting, so the meeting confirms rather than debates.
- **Close the loop:** "You raised the logging concern last month. Here's what we changed."

**The everyday analogy:** pre-wiring has a Japanese name, **nemawashi**, from gardening: digging carefully around a tree's roots before moving it, so it survives the move. Toyota made it a habit for decisions.

**A worked example:** the one-line update for a disengaged sponsor, every Friday:

> "Green. Data migration 70% done (target 75%). One decision needed by 15 March: keep the old reports for three more months, yes or no?"

Status, one number, one dated decision: 20 seconds to read, so it gets read.

> **Boundary check:** pre-wiring is consultation, not lobbying in secret. If people outside the circle feel the meeting was decided without them, you've lost trust. Pre-wire to hear objections, and change the proposal when they're right.

## Handling difficult stakeholders

| Type | What it looks like | What helps |
|---|---|---|
| **The blocker** | Says no to everything | Find their underlying fear; involve them early; design around their concern |
| **The disengaged sponsor** | Never attends, then surprises you | Short, regular one-line updates; ask for 15 minutes monthly; make decisions explicit |
| **The micromanager** | Wants every detail | Proactive, structured updates; agree what they'll see and when |
| **The scope expander** | Keeps adding "small" requests | Make the trade-off visible: "Yes, and here's what moves out." |
| **The silent one** | Agrees in meetings, objects later | Ask privately: "What concerns would you have?" |
| **Two conflicting stakeholders** | Want opposite things | Make the conflict visible to the sponsor with options; don't decide between them yourself |

> **Boundary check:** these labels are for your private notes, never for the room or an email. And the "blocker" is sometimes right: the person who says no to everything may be the only one who has read the regulation.

## Real-life scenarios

### Scenario 1: The security head who appeared at the end

**The setting:** Two weeks before go-live of an AI assistant, the client's security head hears about it for the first time and blocks it: "Nobody asked us."

**What went wrong:** security was "high power, low interest", until it wasn't. They were never consulted.

**What to do now:**
> "You're right, we should have involved you earlier, and I'm sorry. Could we walk you through exactly where data goes and how it's protected? If anything doesn't meet your standards, we'll fix it before go-live, even if that means moving the date."

**What to do next time:** put security in the **Consulted** column of the RACI from day one, and **pre-wire** them before any design decision that touches data.

### Scenario 2: Two business heads want opposite priorities

**The setting:** The Head of Equity wants the new reports first; the Head of Fixed Income wants data integration first. Both pressure the architect.

**What not to do:** pick one yourself, or quietly try to do both.

**What to do:**
> (to the sponsor) "Equity and Fixed Income have competing priorities for the next sprint. Option A, Equity reports first: visible results in four weeks, integration two weeks later. Option B, integration first: better foundation, reports six weeks out. I recommend A, because it shows value sooner and integration isn't blocked. Could you decide by Thursday, so both teams hear one answer?"

**Why it works:** you make the trade-off **visible**, give a **recommendation**, and let the **accountable** person decide.

### Scenario 3: Pre-wiring a big decision

**The setting:** You need the steering committee to approve moving from on-premises SQL Server to a cloud data warehouse. It's a big change, and the CFO and IT operations head are unknowns.

**What to do, the week before:**
- **CFO (15 minutes):** cost comparison and payback period. Ask: "What would you need to see to be comfortable?"
- **IT operations head (30 minutes):** operational impact, support model, training. Ask: "What worries you most?"
- Update the proposal with their input, and **credit them**: "Following input from IT operations, we've added a three-month parallel run."

**In the meeting:** both have already seen it and shaped it. Approval takes ten minutes.

> 🔗 **Deep dive:** a reusable template for this mapping, from the Enterprise Architecture track: [EA templates — 24. Stakeholder map](#ea-templates/h-24-stakeholder-map).

The pre-wiring week in time order:

```mermaid
sequenceDiagram
  participant Y as You
  participant C as CFO
  participant O as IT operations head
  participant S as Steering committee
  Note over Y,O: The week before
  Y->>C: 15 minutes on cost comparison and payback period
  Y->>C: What would you need to see to be comfortable?
  C-->>Y: What it would take to be comfortable
  Y->>O: 30 minutes on operational impact, support model, training
  Y->>O: What worries you most?
  O-->>Y: Input that leads to a three-month parallel run
  Y->>Y: Update the proposal and credit their input
  Note over Y,S: The meeting
  Y->>S: Proposal both have already seen and shaped
  S-->>Y: Approved in ten minutes
```

## Check your understanding

**1. What are the four quadrants of the power–interest grid?**

<details><summary>Answer</summary>

Manage closely, keep satisfied, keep informed, monitor.

</details>

**2. How many Accountable people should a decision have?**

<details><summary>Answer</summary>

Exactly one.

</details>

**3. What happens if security is "low interest" and never consulted?**

<details><summary>Answer</summary>

It blocks late, when changes cost the most. Put security in the C column from day one.

</details>

**4. Two business heads want opposite priorities. Pick one, or escalate?**

<details><summary>Answer</summary>

Neither alone: take both options and your recommendation to the accountable sponsor.

</details>

**5. What's the risk of pre-wiring?**

<details><summary>Answer</summary>

It can look like a decision made in secret. Use it to hear objections, and change the proposal when they're right.

</details>

## Self-check

- Can I name the five people with the **most power** over my current project?
- Do I know what each of them **fears** most?
- Is there anyone who could **block** my project who hasn't heard from me this month?
- Is there a clear **Accountable** person for every major decision?

## Sources

- Aubrey Mendelow, "Stakeholder Mapping" (1991): the power–interest grid.
- Project Management Institute, *PMBOK Guide*: stakeholder identification and engagement; responsibility assignment (RACI) matrices.
- R. Edward Freeman, *Strategic Management: A Stakeholder Approach* (1984).
- Ronald K. Mitchell, Bradley R. Agle and Donna J. Wood, "Toward a Theory of Stakeholder Identification and Salience", *Academy of Management Review* (1997).
