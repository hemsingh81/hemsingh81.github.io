---
title: Stakeholder management
track: Daily
date: 2026-12-01
summary: How to find everyone who can affect your project, decide how much attention each needs, keep them in agreement and handle the difficult ones. With the power–interest grid, RACI and real examples.
---

Eleven days before go-live, an email arrives from someone you have never met: "I'm the head of information security. Why am I only hearing about this today?" Your system works. It's your list of people that has a hole. A **stakeholder** is anyone your project affects, or who can affect it. After this page, you can find them before they find you, and give each one the right amount of time.

## Learning objectives

After reading this page, you'll be able to:

- Find everyone who can affect your project
- Place stakeholders on the power and interest grid
- Make roles clear with RACI
- Handle difficult stakeholders calmly

## In short

Projects rarely fail only for technical reasons. They fail because **the wrong people were not involved, the right people were not told, or someone powerful was surprised**. Stakeholder management means: **know who matters, know what they care about, and give each one the right amount of attention.**

The email above came on a Thursday at 11:20, with your sponsor in copy. Every technical decision was good. You just never shared one with the person who can stop it.

## Words you need

| Word | Simple meaning |
|---|---|
| Stakeholder | A person the project affects, or who can affect it |
| Sponsor | The senior person who pays for the project |
| Power | How much someone can change or stop it |
| Interest | How much they care about it |
| Aligned | Agreeing on the same goals |
| RACI | Responsible, Accountable, Consulted, Informed |
| Accountable | The one person who owns the result |
| Sign off | Give formal approval |
| Pre-wire | Talk to key people before the big meeting |
| Blocker | A person or thing that stops progress |

## Key takeaways

- List **everyone** affected, not just the people in your meetings.
- Use the **power–interest grid** to decide how much attention each person needs.
- Learn what each stakeholder **really cares about**: their goals, fears and how they judge success.
- Use **RACI** so everyone knows who decides, who does the work, who gives advice and who is told.
- **No surprises.** Powerful people should hear important news from you first.

## Step 1: Find your stakeholders

Ask: "Who is affected by this project, who can influence it, and who can block it?"

**An everyday comparison:** a wedding guest list. If you forget a cousin, you will hear about it for years. If you forget the person with the keys to the hall, there is no wedding.

Common stakeholders for a solution architect:

| Group | Examples |
|---|---|
| **Client leadership** | Sponsor, CIO, CFO, business heads |
| **Client teams** | Product owner, end users, IT operations, security, compliance |
| **Your company** | Delivery manager, account manager, practice head |
| **Your team** | Developers, testers, offshore leads |
| **Third parties** | Other vendors, platform providers, auditors |

Do not forget the **quiet blockers**: security, compliance (following rules), procurement (buying) and operations. If you ignore them early, they can stop a project late. For example, the team is ready to start. Then procurement writes: "This is a new supplier. Our checks take six weeks."

**Special cases:**

- **The sponsor changes.** The new one never agreed to your plan. Book one meeting to confirm the goals and decisions again.
- **The real decision-maker is not there.** If your contact often says "I'll check", ask: "Who else needs to be comfortable with this?"

## Step 2: Map them on the power–interest grid

The **power–interest grid** (based on Aubrey Mendelow's work) sorts stakeholders by two things. One is how much **power** they have over the project. The other is how much **interest** they have in it.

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
| **Manage closely** | Sponsor, product owner | Include in decisions. Regular one-to-ones. No surprises |
| **Keep satisfied** | CFO, security head, compliance | Short updates on what matters to them. Ask them before important decisions |
| **Keep informed** | End users, support teams | Regular updates and demos, ask for feedback |
| **Monitor** | Others far from the project | Updates sometimes. Watch if their interest changes |

Arjun, a senior developer, draws this grid for the first time and puts the support team into "Monitor". "They don't decide anything," says Arjun.

"True," says Kavya from support. "But when it breaks at two in the morning, who do the users call?"

Arjun moves the card to "Keep informed", and asks Kavya to join the next demo.

People move between these groups. A security head with low interest becomes **very** interested when you suggest sending data to an AI service.

> **Limit:** the grid shows one moment in time, and only official power. A respected senior developer with no budget can still stop a design by doubting it in private talks. Mitchell, Agle and Wood's 1997 "salience" (importance) model adds two more questions: **legitimacy** (is their claim fair?) and **urgency** (does it need attention now?).

> **Mini-challenge:** an outside auditor (checker) will review the platform once, in month nine. Interest is low today. Which group, and what do you do now?

<details><summary>Answer</summary>

Keep satisfied. Ask now what proof they will want. Then you keep the records as you build, and do not have to make them again later.

</details>

## Step 3: Understand what each one cares about

For each important stakeholder, write down:

| Question | Example: the CFO |
|---|---|
| What's their **goal**? | Reduce cost; predictable spending |
| What do they **fear**? | Budget overruns; projects that never end |
| How do they measure **success**? | ROI, cost per report, headcount effort saved |
| How do they like to **communicate**? | Short email, numbers first, no jargon |
| Who **influences** them? | The COO and the sponsor |

Write the fear as a sentence that the person could really say. For example, not "budget risk", but: "Please don't come back in October and ask for more money."

Then **explain your message in their words**:
- To the **CFO**: "Phase one costs X and saves about 12 hours a week, so it pays back within the year."
- To **security**: "No data leaves your cloud, and every access is logged."
- To **end users**: "No more copying numbers on Monday mornings."
- To the **developers**: "One shared pattern, so no more rewriting the same code for every report."

Same project, four different messages, all true.

> **Limit:** you change what you stress, never the facts. Test it: could all four people read all four messages and find no contradiction?

## Step 4: Agree who does what: RACI

**RACI** makes roles clear for each important decision or piece of work:

- **R: Responsible:** does the work.
- **A: Accountable:** owns the result and signs off (only one person).
- **C: Consulted:** gives advice before the decision.
- **I: Informed:** told after the decision.

**An everyday comparison:** a restaurant kitchen. Cooks are **responsible** for the dishes. The head chef is **accountable** for every plate that goes out. The supplier is **consulted** about what is fresh. The waiters are **informed** what is not available tonight.

| Decision | Architect | Sponsor | Security | Product owner | Dev team |
|---|---|---|---|---|---|
| Overall architecture | **A / R** | I | C | C | C |
| Data hosting location | R | **A** | C | I | I |
| Feature priority | C | I | — | **A / R** | C |
| Go-live decision | C | **A** | C | R | I |

A RACI stops two common problems: two people both think they decide, or nobody thinks they do. The second one sounds like this, on the morning of the go-live:

> "Who said yes?"
> "I thought you did."
> "Me? I was only informed."

With one name in the A column, the same question takes ten seconds.

**Special cases:**

- **A committee (group) as the A.** You cannot hold a group to account. Make the chairperson the A, and the committee C.
- **Too many Cs.** Each C adds delay. If a decision lists six, ask which two would change the result.

Some teams like **DACI** (Driver, Approver, Contributors, Informed) better. It names who moves the decision forward.

> **Mini-challenge:** find the mistake: "Security design: Architect A, Security A, Dev team R, Sponsor I."

<details><summary>Answer</summary>

There are two As. When they disagree, nobody can decide. Choose one, and make the other C.

</details>

## Step 5: Keep them aligned over time

- **Communication plan:** who gets what, how often and in what form.
- **One-to-ones** with your "manage closely" stakeholders, even 15 minutes every two weeks.
- **No surprises:** if something will affect an important stakeholder, tell them **before** the meeting that announces it.
- **Pre-wire big decisions:** talk to key people one by one before the decision meeting. Then the meeting confirms, and does not argue.
- **Close the loop** (tell them what happened): "You raised the logging concern last month. Here's what we changed."

**An everyday comparison:** pre-wiring has a Japanese name, **nemawashi**, from gardening. You dig carefully around a tree's roots before you move it, so it lives. Toyota made this a habit for decisions.

For example, on Monday you ask the support lead: "What would worry you about this plan?" The answer: "Who picks up the phone at night?" On Thursday, the meeting sees a slide with exactly that answer.

**A worked example:** the one-line Friday update for a sponsor who does not join meetings:

> "Green. Data migration 70% done (target 75%). One decision needed by 15 March: keep the old reports for three more months, yes or no?"

It has a status, one number and one decision with a date. It takes 20 seconds to read, so people read it.

> **Limit:** pre-wiring is asking for advice, not secretly pushing people to your side. If others feel the decision was made without them, you lose trust. Pre-wire to hear objections, and change your proposal when they are right.

## Handling difficult stakeholders

| Type | What it looks like | What helps |
|---|---|---|
| **The blocker** | Says no to everything | Find the fear behind it. Include them early. Design around their worry |
| **The disengaged sponsor** | Never attends, then surprises you | Short, regular one-line updates. Ask for 15 minutes each month. Make decisions clear |
| **The micromanager** | Wants every detail | Send organised updates early. Agree what they see and when |
| **The scope expander** | Keeps adding "small" requests | Show the trade-off: "Yes, and here's what moves out." |
| **The silent one** | Agrees in meetings, objects later | Ask privately: "What concerns would you have?" |
| **Two conflicting stakeholders** | Want opposite things | Show the sponsor the conflict with options. Do not decide between them yourself |

The silent one, two minutes after the meeting:

> You: "You were quiet today. What would worry you about this date?"
> They: "Half of my team is on holiday that week."
> You: "Good to know now. Let's look at the calendar."

> **Limit:** these labels are only for your private notes, never for the meeting or an email. Also, the "blocker" is sometimes right. The person who says no to everything may be the only one who has read the law.

## Real-life scenarios

### Scenario 1: The security head who appeared at the end

**The situation:** two weeks before go-live of an AI assistant, the client's security head hears about it for the first time and stops it: "Nobody asked us."

**What went wrong:** security was "high power, low interest", until that changed. Nobody ever asked them.

**What to do now:**
> "You're right, we should have involved you earlier, and I'm sorry. Could we walk you through exactly where data goes and how it's protected? If anything doesn't meet your standards, we'll fix it before go-live, even if that means moving the date."

**What to do next time:** put security in the **Consulted** column of the RACI from day one, and **pre-wire** them before any design decision that touches data.

### Scenario 2: Two business heads want opposite priorities

**The situation:** the Head of Equity wants the new reports first. The Head of Fixed Income wants data integration first. Both push the architect.

**What not to do:** choose one yourself, or quietly try to do both.

**What to do:**
> (to the sponsor) "Equity and Fixed Income have competing priorities for the next sprint. Option A, Equity reports first: visible results in four weeks, integration two weeks later. Option B, integration first: better foundation, reports six weeks out. I recommend A, because it shows value sooner and integration isn't blocked. Could you decide by Thursday, so both teams hear one answer?"

**Why it works:** you **show** the trade-off, give a **recommendation**, and let the **accountable** person decide.

### Scenario 3: Pre-wiring a big decision

**The situation:** you need the steering committee (group that guides the project) to approve a move from on-premises SQL Server to a cloud data warehouse. It is a big change. You do not know what the CFO and IT operations head think.

**What to do, the week before:**
- **CFO (15 minutes):** cost comparison and payback period. Ask: "What would you need to see to be comfortable?"
- **IT operations head (30 minutes):** operational impact, support model, training. Ask: "What worries you most?"
- Update the proposal with their input, and **credit them**: "Following input from IT operations, we've added a three-month parallel run."

**In the meeting:** both have already seen it and helped to shape it. Approval takes ten minutes.

> 🔗 **More detail:** a template you can reuse for this map, from the Enterprise Architecture track: [EA templates — 24. Stakeholder map](#ea-templates/h-24-stakeholder-map).

The pre-wiring week, in order of time:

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

It stops the project late, when changes cost the most. Put security in the C column from day one.

</details>

**4. Two business heads want opposite priorities. Pick one, or escalate?**

<details><summary>Answer</summary>

Not alone either way. Take both options and your recommendation to the accountable sponsor.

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
