---
title: Chapter 9 · AI governance: front door, risk tiers and register
track: Enterprise Architecture
date: 2026-12-30
summary: In month 7 at NexaCorp, seventeen AI pilots run on customer data, and nobody approved them. So you build a fast front door with four risk tiers, a model and agent register, real human oversight, test evidence and a paved AI road, without stopping the good pilots.
---

"Your claim history was reviewed with the help of AI," says the renewal letter. A plumber in Leeds reads that line twice and writes back: "Which AI? What did it see?" After this chapter, you can build a company that answers such a letter. You can check risky AI uses closely, and let the small ideas through quickly.

## Learning objectives

After reading this page, you'll be able to:

- Give every AI idea one fast front door.
- Sort AI ideas into risk tiers.
- Keep a register of models and agents.
- Design human oversight and test evidence that hold up.
- Govern in proportion to who could be hurt.

## In short

Every company wants AI. Very few can say **which AI they already have**.

> **Related tracks:** [LLMOps and AI Evaluation: Ch 10 · Enterprise AI governance, compliance and auditability](#llmops-governance) builds the proof behind these rules. The data under all this is in [Chapter 8 · Data governance](#ea-data).

In month 7, NexaCorp finds seventeen AI pilots (trials) running on customer data. Nobody approved them, and no list shows them.

At the same time, the EU AI Act is starting to apply in stages. So NexaCorp must govern (control) AI **without becoming the department that always says no**. Six ideas help:

- **The data comes first.** You cannot govern AI on data that nobody owns. Owners, labels and lineage are the work of [Chapter 8](#ea-data). AI governance is a thin layer on top.
- **AI gets a front door, not a wall.** One short intake form gives every use case a risk tier (level). Low-risk ideas get an answer in two days at most. High-risk ones get the full process: risk assessment, DPIA (privacy impact check), human oversight and evaluation evidence.
- **A register is your memory.** Every model and agent in production has an entry. It lists the owner, purpose, data, tier, test results and a kill switch (a way to turn it off).
- **Proof beats feeling.** A test with a pass mark runs after every change. And a person who checks the AI needs time and the right to say no.
- **Use standards as references, not as holy rules.** ISO/IEC 42001 and the NIST AI RMF give you shared words and checklists. The EU AI Act gives you deadlines. The Digital Omnibus (Regulation (EU) 2026/1744) has moved the high-risk ones to December 2027 and August 2028. Check EUR-Lex for later changes.
- **The paved road beats policy.** A paved road is a ready, supported way of working. The fastest way to stop shadow AI (hidden, unapproved AI) is a governed AI platform that is easier to use than a personal credit card.

> 🔗 **Deep dive:** This chapter stays at company level. The building details are in the [Azure AI Playbook · Production-ready and bulletproof](#azure-production) and the [Agentic SDLC · Ch 9 · The enterprise playbook](#agentic-enterprise).

## Words you need

| Word | Simple meaning |
|---|---|
| Use case | One job that an AI does for somebody |
| Intake | The short form where every AI idea starts |
| Risk tier | A level that decides how much checking an AI use gets |
| Register | The list of every AI model and agent in use |
| Agent | AI that takes actions, not only writes text |
| Kill switch | A way to turn an AI off in minutes |
| Evaluation | A repeatable test of the AI with a pass mark |
| Human oversight | A person who can see, judge and stop the AI |
| DPIA | A check of privacy risks before you build |
| Deployer | The company that uses an AI system |
| Shadow AI | AI tools used without approval |
| Paved road | A ready, supported way that is quicker than a shortcut |

## The organisational crisis

NexaCorp has just learned whose its data is. Now another letter arrives, and it asks who has been reading it.

### Monday, month 7: the spreadsheet nobody wanted

It starts at 09:05 on a wet Monday, the last one of the month, with a support ticket.

A customer emails NexaCorp's data protection officer. It's the plumber from Leeds again, the one with six records in [Chapter 8](#ea-data). Her question is simple: *"Your renewal letter said my claim history was 'reviewed with the help of AI'. Which AI? What did it see? Who decided my premium?"*

This is really a subject access request (a person asking to see their data). So the time limit has already started. Under GDPR, NexaCorp has one month to answer her.

The DPO forwards it to Sanjay, the CISO. Sanjay forwards it to Nisha, the Head of Data. Nisha spends two days finding out.

On Wednesday she walks into your office with a spreadsheet and closes the door.

"I asked every team lead one question," she says. "Are you using AI on customer data? I expected three answers. I got seventeen."

You read the list. It is worse than seventeen rows.

| # | Pilot | Team | Data used | Where it runs | Approved by |
|---|---|---|---|---|---|
| 1 | Claims summariser | Claims operations | Full claim files, including injury notes | A public chatbot, by copy and paste | Nobody |
| 2 | Renewal "risk nudge" (a small push on the price) | Pricing | Claim history and payment behaviour | A notebook in a personal Azure subscription | A team lead, by word of mouth |
| 3 | Support copilot (assistant) | Amit's team | Ticket history with parts of card numbers | Azure OpenAI in a sandbox subscription | Amit |
| 4 | AI copywriter | Marketing | 40,000 customer emails and names | A SaaS tool (online software) bought on a credit card | Marketing manager |
| 5 | Fraud signals agent | Payments | Transaction data | Microsoft Foundry, prototype | Sandeep, in a Teams chat |
| 6 | Underwriting assistant (helps decide cover) | Commercial lines | Business financials and owner details | Spreadsheet plus a plugin | Nobody |
| 7–17 | Meeting bots, code assistants, a CV screener, a churn (customers leaving) model… | Various | Various | Various | Mostly nobody |

Two rows really worry you:

- **Row 6** helps decide whether NexaCorp offers **premium finance** (paying the insurance price in instalments) to small businesses. Many of these are sole traders (people trading under their own name), so they are natural persons. An AI system that judges whether natural persons can pay back credit is on the EU AI Act's high-risk list.
- **Row 17** is a **CV screener** that the people team tried out for hiring engineers. AI used for hiring is high-risk too.

Neither team knew. Why would they? Nobody told them.

> **War story:** The claims summariser in row 1 was the most popular tool in the company. Claims handlers loved it because it cut their reading time in half. It was also the most dangerous. Every pasted claim file left NexaCorp's control. This included injury details. These are health data, so they are special-category (extra sensitive) data under GDPR. The handlers were not careless. There was no paved road, so they made their own.

### How deep does it go?

You spend the rest of the week behind the seventeen rows. The data has owners now, so you can ask them. The Head of Claims reads the first row and says, "I didn't know. I'd have said yes, but not like this."

| Symptom | What you found | What is missing |
|---|---|---|
| Nobody can answer the plumber | No system records which AI touched which record | No AI register |
| Claim files in a public chatbot | The good tool would have taken months to get, so people took the quick one | No approved platform that is fast |
| Two pilots may be high-risk | Nobody asked what the AI decides, or about whom | No check before the start |
| "It's really accurate" | No pilot has a test with a pass mark | No evaluation evidence |
| AI costs hidden | £38K (illustrative) of Azure OpenAI spend last month, across 6 subscriptions | No chargeback (billing the team) |
| No legal reason recorded | The marketing copywriter used customer emails for a purpose nobody told customers about | No privacy review in the path of AI work |

All six lead to the same root cause: **there is no door**. Nobody could ask for permission, even if they wanted to, because there was no place to ask. So nobody was careless. They were only alone.

Seema, the CFO, notices the AI spend line before anyone else. She has been watching the cloud bill since [Chapter 6](#ea-finops). "We've just got the £400K under control," she says. "I'm not having a second one grow in the dark."

### The meeting with Rajesh

On Friday, Vikram, the CTO, takes you and Nisha to see Rajesh, the CEO.

Rajesh has read one page about the plumber's email. That is all he reads.

"Let me be clear about two things," he says. "One: I want AI in this business. Our competitors are shipping it, and our claims team is faster because of it. Two: I do not want to read about NexaCorp in the press because a chatbot leaked an injury report. I don't want a lecture on regulation either. I want a plan in two weeks that keeps the good pilots alive and makes the bad ones safe."

Then he looks at you. "And I don't want a committee that takes nine weeks to say yes. I've heard about the last architecture team."

On the way out, Sanjay stops you. "The EU AI Act," he says quietly. "The banned practices already apply. General-purpose AI rules already apply. The high-risk duties were due in August 2026, and the Digital Omnibus moved them to December 2027. Our lawyers say whether our pilots are high-risk 'depends'. I need an inventory (a full list) either way, because I can't classify what I can't see."

You now have three jobs that pull in different directions:

1. **Keep the value.** The claims summariser alone saves real hours every week.
2. **Close the risk.** Customer data is leaving the company, and two pilots may be high-risk systems.
3. **Don't become the bottleneck.** Divya, the VP Product, has already told Vikram she'll "route around anything that looks like a committee".

> **Aha!** The hard part was done two weeks ago, in [Chapter 8](#ea-data). With owners, labels and lineage, AI governance is a thin, fast layer on top. AI only moves data faster and further than any report did. If you skip the data work, every AI review becomes a long search through old systems.

## The framework in plain English

The data has an owner. Now each AI use needs one, too, and a way to get a quick yes.

### AI governance in one picture

**In plain English:** AI governance is a small set of habits. With them, a company can answer three questions at any moment. Which AI do we have, and what is it for? Who could it hurt? Does it still behave well? Everything else in this chapter is a way to answer those questions quickly, without a meeting.

Think again of the restaurant kitchen from [Chapter 8](#ea-data/h-data-governance-in-one-picture). The boxes have labels, and the head chef knows whose they are. Now the cooks bring ideas.

- **New dishes** are AI use cases. Each one is tasted before it goes on the menu.
- **The riskier the dish, the stricter the tasting.** A new salad needs one spoon. A dish with raw fish needs a lot more.
- **The menu** is the register: what isn't on it, isn't served.
- **The food-safety inspector** is governance. They check the kitchen without cooking every meal.

A good kitchen does not make the inspector taste every plate. It makes the safe way the quick way.

```mermaid
flowchart LR
  subgraph use["1 · Use safely"]
    D["AI use-case intake<br/>one short form"] --> E["Risk tier<br/>0 to 3"]
    E --> F["Controls scaled<br/>to the tier"]
  end
  subgraph run["2 · Run and prove"]
    G["Register the model<br/>or agent"] --> H["Evaluate and<br/>monitor"]
    H --> I["Review, retrain<br/>or retire"]
  end
  DATA["Data products<br/>with an owner"] --> D
  F --> G
  I -->|"lessons feed back"| D
```

There are two loops, and both stand on the data work:

1. **Use it safely**, with a fast front door for AI.
2. **Run and prove** that each model or agent still behaves well.

None of this is new. What is new is doing it at the speed product teams expect.

### AI governance: a front door, not a wall

**In plain English:** every AI idea comes in through the same quick door. It is sorted by how much harm it could do, and gets checks to match. Most ideas walk straight through. A few get a proper interview.

With ownership, classification and contracts in place ([Chapter 8](#ea-data)), AI governance becomes very simple. It has five parts:

1. **Intake:** every AI use case comes in through one short form.
2. **Risk tiering:** the answers on the form put it in a tier.
3. **Controls by tier:** low tiers get a light process, high tiers get the full one.
4. **Registration:** everything that goes live is in the model and agent register.
5. **Evidence over time:** evaluations, monitoring and regular review.

The intake must be **fast**. You and Vikram agree this rule with Divya: *a Tier 0 or Tier 1 decision within two working days, with no meeting*. If intake is slower than buying a SaaS tool with a credit card, teams will buy the SaaS tool.

```mermaid
flowchart TB
  A["Team has an AI idea"] --> B["Intake form<br/>about 15 minutes"]
  B --> C{"Prohibited practice<br/>or red line?"}
  C -->|"yes"| X["Stop<br/>explain why"]
  C -->|"no"| D{"Customer data or<br/>decisions about people?"}
  D -->|"no"| T0["Tier 0<br/>auto-approve on the platform"]
  D -->|"yes"| E{"Affects access to services,<br/>jobs, credit or prices?"}
  E -->|"no"| T1["Tier 1<br/>steward review in 2 days"]
  E -->|"yes"| HR{"On the EU AI Act<br/>high-risk list?"}
  HR -->|"yes or unsure"| T3
  HR -->|"no"| F{"Automated decision<br/>without a human?"}
  F -->|"no"| T2["Tier 2<br/>risk assessment and DPIA"]
  F -->|"yes"| T3["Tier 3<br/>AI risk council and legal"]
```

The high-risk-list question comes before the question about autonomy (acting alone) on purpose. Judging the credit of natural persons, and hiring, are Tier 3 whether or not a person reviews the output. So premium-finance scoring cannot slip into Tier 2 just because an underwriter clicks "accept".

**The everyday example:** a hospital emergency department. A triage nurse (who sorts patients by urgency) sees everyone within minutes. A hurt wrist goes to the minor injuries line.

Chest pain goes straight in. Nobody gets heart tests for a splinter, and nobody with chest pain waits behind the splinters. The difference: patients come even if sorting is slow.

AI ideas do not. If the desk is slow, they leave and use the public chatbot.

#### Worked example: Amit's support copilot through the door

| Question on the flowchart | Answer for the support copilot | Effect |
|---|---|---|
| Banned practice or red line? | No | Continue |
| Customer data or decisions about people? | Yes: ticket history | Continue |
| Affects access to services, jobs, credit or prices? | No: it drafts replies that a person sends | **Tier 1** |

But the crisis table says the ticket history contains **parts of card numbers**, and card data never goes to a model. So the steward decides "approved, with a condition": remove the card parts before tickets are indexed. The tier set the level of review. The classification set the data rule.

> **Boundary check:** the tier decides how much review a use case gets, not which data rules apply. A Tier 1 use case still cannot send data to a place its classification forbids. The front door only controls ideas that walk through it. So add DLP and Azure Policy to close the side doors.

> **Mini-challenge:** ClaimFlow, the claims SaaS, emails to say its next release turns on "AI claim triage" for every customer by default. Nobody at NexaCorp wrote any code. Does it need an intake?

<details><summary>Answer</summary>

Yes. It is bought AI that puts people's claims in order and routes them. That affects their access to a service, so it is at least a Tier 2 candidate.

NexaCorp is the **deployer** (the company that uses the AI system). Ask ClaimFlow to keep it off until it has been assessed. Check the processor terms (the data handling contract), and ask for the supplier's evaluation evidence.

</details>

### Risk tiering: four tiers, mapped to the law

**In plain English:** risk tiers are four groups that decide how much checking an AI use case gets. It depends on who could be hurt, how badly, and whether a person makes the final decision.

"My idea only suggests a price, and a person clicks OK," says Divya. "So it's Tier 1, yes?"

"Who pays that price?" asks Nisha.

"The customer."

"Then it needs more than a quick look. A click doesn't make the price smaller."

NexaCorp's internal tiers are simple on purpose. They are **based on ideas from** the EU AI Act's risk categories, but they are not the same thing. Your internal tiers also cover risks that the law does not, such as cost, reputation and data leaks.

**The everyday example:** building rules. A garden shed needs nothing. A new room in the roof needs an inspector.

A block of flats needs structural engineers and fire-safety approval before anyone moves in. The difference: a building's risk is fixed once it is built. An AI use case can quietly move up a tier when someone lets it act alone or adds a data source. So check the tier again after every important change.

| Tier | Typical NexaCorp example | Required controls | Who approves | Target time |
|---|---|---|---|---|
| **Tier 0 · Minimal** | Code assistant on the paved road; summarising public documents | Use the approved platform; no Confidential data | Automatic | Same day |
| **Tier 1 · Limited** | Internal support copilot drafting replies that a person sends; marketing text from customer group data | Intake, data owner sign-off, basic evaluation, a notice if customers see AI output | Data steward plus platform team | 2 working days |
| **Tier 2 · Elevated** | Claims summariser with health data; fraud signals that send cases to people | AI risk assessment, DPIA, evaluation evidence, human oversight design, monitoring plan | Data owner, DPO, security, EA | 2–3 weeks |
| **Tier 3 · High** | Premium-finance credit checks for sole traders; CV screening; any automatic decision with legal or similar effect | Everything in Tier 2, plus legal classification under the EU AI Act, conformity (proof of meeting the law) planning, and a fundamental rights impact assessment where required | AI risk council, chaired by the CISO, with legal | 4–8 weeks |

Where do the EU AI Act categories fit? In plain words:

- **Prohibited practices** are banned completely. Examples: social scoring, manipulative methods that cause harm, and reading emotions at work (with narrow exceptions). These match the red-line "Stop" box.
- **High-risk systems** include those listed in the Act's Annex III. Examples: judging the credit of natural persons, risk assessment and pricing for life and health insurance, and hiring. They have heavy duties on risk management, data quality, logging, human oversight, accuracy and documents. These match Tier 3.
- **Transparency obligations** (duties to tell people) apply, for example, when people talk to a chatbot or see content made by AI. NexaCorp's Tier 1 includes the notice.
- **Minimal-risk** systems have no special duties under the Act.

Also, NexaCorp is mostly a **deployer** of AI systems, not a provider (the maker). Deployers have lighter but real duties. If you change a high-risk system a lot, or put your own name on it, you can become a provider, with much heavier duties.

> **Watch out!** Don't let engineers classify their own systems under the EU AI Act and stop there. Classification is a **legal** judgement. Your intake form marks *possible* high-risk cases, and lawyers confirm them. The architecture job is to make sure every possible case gets marked.

> **Boundary check:** internal tiers are not a legal classification. Calling a use case Tier 3 does not make it high-risk under the Act. Calling it Tier 1 does not make it safe from the Act. Tiers also judge a **use**, not a model. The same model deployment can serve a Tier 0 use and a Tier 3 use on the same afternoon.

**Edge cases and exceptions:**

- **Indirect influence.** The claims summariser decides nothing, but its summaries affect claim decisions. Treat indirect effects on decisions about people as "yes", as Template 3 does.
- **Narrow exceptions in the Act.** The Act has exceptions for some Annex III systems that only do a narrow procedural or preparation task. Lawyers must decide if one applies. So the form marks the possible case and the legal team decides. Check the current text.

For how the same tier idea becomes release gates for engineers, see [LLMOps · Ch 10 · Model risk tiers: controls proportional to harm](#llmops-governance/h-model-risk-tiers-controls-proportional-to-harm).

This is how the tiers relate to impact and autonomy:

```mermaid
quadrantChart
  title AI use cases by impact on people and autonomy
  x-axis Human decides --> AI decides
  y-axis Low impact on people --> High impact on people
  quadrant-1 Tier 3, high risk
  quadrant-2 Tier 2, oversight heavy
  quadrant-3 Tier 0 or 1, light path
  quadrant-4 Tier 1 or 2, watch autonomy
  Code assistant: [0.25, 0.1]
  Marketing copy: [0.3, 0.25]
  Support copilot: [0.35, 0.4]
  Claims summariser: [0.3, 0.65]
  Fraud signals agent: [0.6, 0.6]
  Premium finance scoring: [0.75, 0.88]
  CV screener: [0.65, 0.85]
  Invoice auto-coding: [0.8, 0.2]
```

### The model and agent register: your memory

**In plain English:** the register is a list of every AI system in use. For each one it says who owns it, what it reads and what it can do. It also says how well it was last tested, and how to turn it off.

The register is a simple idea that most companies skip. It is one place that lists every AI model and agent in production. For each one it records:

- the **use case** it serves and its **risk tier**;
- the **owner** (a person, not a team email);
- the **model** and version, and the **provider** (for example a model deployed in Microsoft Foundry);
- the **data products** it reads, and whether it can **act** (write, send, pay);
- the **evaluation evidence**: latest results, pass marks, date;
- the **human oversight** design: who reviews what;
- **monitoring** and the **kill switch**: how to turn it off in minutes;
- the **review date**: when someone must look again.

Agents (AI that takes actions) need extra fields, because they **act**. An agent's entry also lists its tools, its identity and permissions, its spending limits and what it is never allowed to do.

**The everyday example:** an airline's list of planes and their technical logs. Every plane has a registration, an operator, a repair history and a procedure to stop it flying. When a safety order arrives for one engine type, the airline lists every affected plane in minutes.

The difference: planes do not change engines overnight without a signature. A model behind a floating version alias (a name that moves to the newest version) can change without you knowing. So pin (fix) versions and record them in the entry.

The register is also how you answer the plumber. "Renewal risk nudge v2" processed her renewal. The register shows that it reads the claims and payments data products.

It makes a *suggestion* that an underwriter accepts or rejects. It was last tested in month 8. That is a real answer, sent within the legal one-month limit for a subject access request.

#### Worked example: the model retirement drill

Suppose the provider says that a model version NexaCorp uses will be retired in three months. With the register, the work is a filter and a checklist:

1. Filter the register by model version. Say it returns four entries (illustrative): the fraud signals agent, the claims summariser, the support copilot and the renewal risk nudge.
2. For each entry, read the tier and the test set. Every Tier 2 entry needs a full new run against its agreed pass marks, and the owner's sign-off. A Tier 1 entry needs the tests to pass.

> **Boundary check:** a register records what people told it. It goes out of date unless the platform creates entries and blocks deployments without one. It is also not an audit log. The register says what a system is **allowed** to do. The logs say what it **did**. You need both to answer the plumber.

```mermaid
stateDiagram-v2
  [*] --> Proposed
  Proposed --> Approved: intake and tier controls met
  Proposed --> Rejected: red line or no lawful basis
  Approved --> Pilot: limited users, full logging
  Pilot --> Production: evaluation thresholds met
  Pilot --> Retired: value not proven
  Production --> UnderReview: drift, incident or review date
  UnderReview --> Production: evidence refreshed
  UnderReview --> Suspended: kill switch used
  Suspended --> Production: fix verified
  Suspended --> Retired: not worth fixing
  Production --> Retired: replaced or no longer needed
  Retired --> [*]
  Rejected --> [*]
```

> 🔗 **Deep dive:** A model-risk team checks AI models. For an evaluation evidence pack that such a team will really accept, see [Agentic SDLC · Ch 12 · ApexBank: the model-risk evidence pack](#agentic-evals/h-apexbank-the-model-risk-evidence-pack).

### Human oversight: in, on or out of the loop

**In plain English:** human oversight means a real person can see what the AI is doing, has time to judge it and can stop or change it. Anything less is only for show.

"Keep a human in the loop" is the most repeated and least defined phrase in AI governance. Someone who clicks "approve" on 400 suggestions an hour is not oversight. That is approval without looking.

**The everyday example:** a driving school car with two sets of brakes. The teacher's brake is oversight only if the teacher watches the road and not a phone, and may use it without filling in a form.

The difference: a teacher watches one learner at a time. An AI reviewer may face thousands of outputs a day. So oversight needs sampling and measuring that no teacher ever needs.

There are three patterns:

| Pattern | What the human does | Good for | Failure mode |
|---|---|---|---|
| **Human in the loop** | Approves each output before it takes effect | Claims summaries, credit decisions, customer letters | Automation bias (trusting the machine too much): the person stops reading |
| **Human on the loop** | Watches a stream of automatic actions and can step in or stop them | Fraud flags, invoice coding | Alert fatigue (too many alerts, so people ignore them); nobody watching at 3 a.m. |
| **Human out of the loop** | Reviews samples and measures afterwards | Low-risk sorting, internal search | Drift (slowly getting worse) goes unnoticed for weeks |

Real oversight is **designed**, and has four features:

1. **The person can understand the output:** the claims summary shows the quotes from the file it is based on.
2. **The person has time:** the workload is small enough that they can really read.
3. **The person has authority:** changing the AI's answer is easy and never punished.
4. **Changes are measured:** if handlers accept 99.8% of suggestions, either the AI is excellent or nobody is reading. You take samples to find out which.

#### Worked example: sizing the reviewers

Start with the maths behind "400 an hour": 3,600 seconds ÷ 400 = **9 seconds per item**. Nobody reads an injury section in 9 seconds.

Now size it honestly, with illustrative numbers:

- 120 drafted fraud cases a day × 6 minutes each = 12 reviewer hours.
- That is about one and a half full-time analysts.

If the team has one analyst, you have three honest choices:

- raise the agent's threshold, so it drafts fewer cases;
- add an analyst;
- or accept that some drafts wait until tomorrow.

Quietly letting the analyst skim (read too fast) is not one of the choices.

> **Boundary check:** human review does not fix a bias (unfair lean) that the person shares with the model. For example, both may trust one postcode less than another. Then two checks are really one. A review does not count as real review under Article 22 if the person cannot really change the result. And it limits how much you can process. So oversight is a capacity decision, not a tick box on a form.

> **Mini-challenge:** Fraud analysts accept 98% of the cases the fraud agent drafts. Sandeep is delighted. Look at the agent's register entry in Template 5. What doesn't add up?

<details><summary>Answer</summary>

The entry says precision on the labelled test set is **0.71**. (Precision is the share of flagged cases that are really fraud.) So about 29% of drafted cases are false positives (false alarms).

If analysts accept 98%, then one of these is true:

- production is much better than the test set (possible, but you would want proof);
- analysts are accepting cases they should reject;
- "accept" just means "open for investigation", not "confirmed fraud".

Take a sample of accepted cases and define "accept" before you celebrate.

</details>

> 🔗 **Deep dive:** For the approval pause in an agent, see [Azure AI Playbook · Ch 4 · Step 4: Run it, with the approval pause](#azure-agents/h-step-4-run-it-with-the-approval-pause). To see where people should decide for agents that act, read [Agentic SDLC · Ch 11 · Where the human-in-the-loop boundaries sit](#agentic-security/h-where-the-human-in-the-loop-boundaries-sit).

### Letting a system decide without a person

**In plain English:** you don't have to choose between "people decide everything" and "the machine decides everything". You give the system a small, safe part first, and widen it as the evidence grows.

**The everyday example:** a new cashier may accept returns below a small amount alone. Larger ones need a manager, until trust is earned.

Sort the decisions by how much a wrong answer hurts, and who it hurts. This table shows a common starting line.

| Kind of case | Who decides |
|---|---|
| Small, frequent, clear, and the answer is "yes" | The system alone |
| Refusals | A person |
| Harm to people, large sums, unusual cases | A person |

The line is drawn at "yes" because a wrong "no" can harm someone who has no easy way to protest. Some laws also give people rights about decisions made only by machines, so ask your legal team.

Then move in steps:

1. **Run silently.** The system decides, staff decide as before, and nobody acts on the system's answer. Compare the two and study the differences.
2. **Switch on the narrowest group.** Keep a way to turn it off at once.
3. **Check a random sample** of automatic decisions every week.
4. **Watch the edges.** If many requests sit just below the automatic limit, someone may be shaping them to avoid a person.
5. **Widen only when** the measured error rate stays within the limit you agreed beforehand.

**Where to stop:** stop where you can't measure whether the answer was right, or can't undo it.

**The mistake people make:** they report the share of cases handled automatically as success. Also count the wrong decisions, complaints and reversals.

### Evaluation evidence: prove it, don't feel it

**In plain English:** evaluation evidence is a repeatable test with a pass mark set in advance. It runs every time the AI changes. The results are kept where an auditor can find them.

The claims team says the summariser is "really accurate". Sanjay asks how they know. They say, "We'd notice if it wasn't."

**The everyday example:** a driving test, not your mum saying you drive well. The examiner follows a fixed route and marks agreed mistakes. One serious mistake fails you, however good the rest was.

What the claims team said is not evidence. Evaluation evidence means:

- a **test set** written before you look at results: real claim files with names removed, with summaries checked by senior handlers;
- **measures that match the risk**: for a claims summary, did it miss any injury? Did it invent a fact? Is every statement grounded (supported) in the file?
- **pass marks agreed in advance**: "zero invented facts in 200 test files; at least 97% of important facts present";
- **running again after every change**: a new model version, prompt or search setting starts the tests in CI;
- **signals from production**: how often people override it, complaints, and human review of samples.

At EA level, your job is not to design the tests. Your job is to make sure **no Tier 2 or 3 use case reaches production without them**. Also make sure the evidence is in the register, not in someone's notebook.

#### Worked example: a 98% summariser that fails

This is a release candidate (a version ready to release) scored against the Template 4 pass marks. The counts are illustrative:

| Measure | Threshold agreed in advance | Result | Verdict |
|---|---|---|---|
| Important facts present | At least 97% | 1,801 of 1,840, so 97.9% | Pass |
| Statements not supported by the file | Zero in 200 files | 1 | **Fail** |

The headline would say "98% accurate", and the release still fails. The two pass marks measure different harms, so you do not average them.

Even a pass has a limit. Zero failures in 200 files does not mean the real failure rate is zero. The "rule of three" says:

- the rate is probably below about 3 in 200;
- that is 1.5%.

If that is too high for invented facts in a claim file, you need more test files, not more confidence. The statistics are in [LLMOps · Ch 2 · The rule of three](#llmops-golden-datasets/h-the-rule-of-three-and-why-the-asr-gate-needs-red-teaming).

> **Boundary check:** a test set proves behaviour only on files like the ones in it. New claim types, very long files and other languages need their own groups of tests. And offline scores do not replace signals from production. A model can pass in CI and get worse in production as real inputs change.

> 🔗 **Deep dive:** To learn how to build test suites, CI gates and Foundry evaluations, see [Azure AI Playbook · Ch 6 · Evaluation: prove it, don't feel it](#azure-production/h-7-evaluation-prove-it-don-t-feel-it) and [Agentic SDLC · Ch 12 · Evaluating agents](#agentic-evals). This includes precision and recall (how many real cases you find).

### Standards as references, not religion

**In plain English:** three documents give AI governance its shared words. One is an international standard you can be certified against. One is a US framework of good practice. One is an EU law you must obey. Use them to check you have not missed anything, not as a project plan.

Sanjay puts three thick documents on the table. Vikram looks at the clock. "Which one do I have to read tonight?"

"None," says Sanjay. "One is a law, and our lawyers are reading it. The other two are good lists. They show us what we forgot."

Use them as **shared words and checklists**, not as a project to "implement" for a year.

**The everyday example:** a recipe book, a cooking school course and the food hygiene law. The law is not optional. The course and the book help you cook well, and nobody cooks every recipe in the book.

| Reference | What it is | How NexaCorp uses it |
|---|---|---|
| **ISO/IEC 42001:2023** | An international standard you can be certified against, for an **AI management system**: policies, roles, risk and impact assessment, controls across the whole AI life cycle. It has a structure like ISO/IEC 27001. | Sanjay already runs an ISO 27001 programme. So the AI management system reuses the same parts: risk register, internal audit, management review. Certification is a year-2 decision, depending on customer demand. |
| **NIST AI Risk Management Framework (AI RMF 1.0)** | A voluntary US framework with four functions: **Govern, Map, Measure, Manage**. NIST also published a Generative AI Profile in 2024. | The four functions shape the risk assessment template: map the context, measure the risks, manage them with controls, govern all of it. |
| **EU AI Act** | An EU law with duties based on risk for providers and deployers of AI systems, and separate rules for general-purpose AI models. | The legal minimum for EU customers. The intake form marks possible high-risk systems for legal review. |

```mermaid
mindmap
  root((AI governance references))
    ISO IEC 42001
      AI management system
      Policies and roles
      Impact assessment
      Certifiable
    NIST AI RMF
      Govern
      Map
      Measure
      Manage
    EU AI Act
      Prohibited practices
      High-risk obligations
      Transparency duties
      General-purpose AI rules
    Internal policy
      Intake and tiers
      Register
      Evaluation evidence
```

NexaCorp also works in the UK, which has no single AI law. UK regulators apply their current rules to AI. Examples are the ICO for data protection and the FCA for financial services. In practice, these cover most of what NexaCorp's UK products need:

- the UK GDPR;
- the ICO's guidance on AI and data protection;
- the FCA's expectations on treating customers fairly.

Check the current position, because UK policy is still changing.

> **Boundary check:** mapping your controls to a standard does not make them work. Certification proves that a management system exists, not that a certain model is fair or accurate. For example, a kitchen can have a clean certificate, and the soup can still be too salty.

### The EU AI Act timeline, with the hedge

**In plain English:** the Act's duties arrive in stages. Some already apply. The heaviest ones, for high-risk systems, have been moved later. Plan for the earliest date that could apply to you, and keep checking, because the dates have already moved once.

These are the dates that matter, as of December 2026:

```mermaid
timeline
  title EU AI Act, key dates
  section In force
    1 Aug 2024 : Act enters into force
    2 Feb 2025 : Prohibited practices apply
               : AI literacy duty applies
    2 Aug 2025 : General-purpose AI model rules apply
  section High-risk, as originally scheduled
    2 Aug 2026 : Original date for Annex III high-risk obligations
  section Digital Omnibus, Regulation 2026/1744
    27 Jul 2026 : Omnibus enters into force
    2 Dec 2027 : Annex III stand-alone high-risk obligations apply
    2 Aug 2028 : Annex I product-embedded high-risk obligations apply
```

> **Watch out!** The "Digital Omnibus", Regulation (EU) 2026/1744, has been in force since 27 July 2026. It moves the high-risk duties like this:
> - Annex III (stand-alone) systems: to 2 December 2027;
> - Annex I (built into products) systems: to 2 August 2028.
>
> **Check EUR-Lex for later amendments before you plan around either date.** Your governance should not depend on the date anyway. The inventory, the tiers and the evidence are worth having in any case. The extra time is a chance to do them well, not a reason to stop.

How do you explain this to Rajesh, who reads one page? Like this:

> *"Some AI uses are banned already; we checked, and we don't do any of them. Two of our pilots, premium-finance scoring and the CV screener, may count as 'high-risk' under EU law. The rules for those were due this August, and EU law has now moved them to December 2027. Either way, we're pausing both until legal confirms, and building the evidence they'll need. Everything else carries on through a two-day approval."*

That is the whole board update. One paragraph, no article numbers.

Counting from today, mid-December 2026, the Annex III date is a little under twelve months away. For premium-finance scoring, you need legal classification, evidence, oversight design and a practice audit. These fit in twelve months, but not if you start in the autumn.

> **Boundary check:** this timeline is the EU's. UK customers come under the UK GDPR and sector regulators instead. So a product sold in both markets must meet the stricter rule for each feature. And the dates in an EU law can change again: check EUR-Lex before you build a plan on them.

### Privacy by design: lawful basis, DPIAs and the right questions

**In plain English:** privacy by design means asking data protection questions while you design the AI feature, so the answers can still change it. After launch, the only answers left are "stop" and "sorry".

AI governance and privacy are not the same, but they share a lot. GDPR (and the UK GDPR) asks a few questions that every AI use case must answer.

**The everyday example:** asking for building permission, or getting an order to remove what you built. If you ask before you build, the council may ask for a smaller window. If you build first, it may ask you to pull the new room down.

The difference: building permission is given once, for one building. A lawful basis is tied to a **purpose**. A new purpose for the same data needs a new answer.

**1. What's the lawful basis?** GDPR Article 6 gives six: consent, contract, legal obligation, vital interests, public task and legitimate interests. For NexaCorp's AI pilots:

| Pilot | Likely basis | The catch |
|---|---|---|
| Claims summariser | Contract (handling the customer's claim) | Injury notes are health data, so you also need an Article 9 condition. UK law has conditions for insurance; confirm with the DPO. |
| Fraud signals | Legitimate interests, or legal obligation for some anti-fraud duties | Needs a written legitimate interests assessment |
| Marketing copywriter | Legitimate interests for some marketing to existing customers; consent for some electronic marketing | Customers must be told; the 40,000 emails pasted into a SaaS tool had no processor contract |
| CV screener | Legitimate interests at best | Candidates must be told; rejecting people automatically without a person is a serious problem |

**2. Is the new purpose compatible?** You cannot automatically reuse data collected to handle a claim to train a marketing model. GDPR's **purpose limitation** principle asks if the new use fits with the original one.

**3. Is there automated decision-making?** Article 22 gives people rights about decisions made **only** by automatic processing that have legal or similarly important effects, such as refusing credit. If a person really reviews it, it is not only automatic. Approving without looking does not count.

**4. Is a DPIA required?** Article 35 requires a **data protection impact assessment** when the processing is likely to create a high risk to people's rights. Examples are large amounts of special-category data, regular automatic judging of people, or new technology.

The ICO says many AI uses of personal data are likely to need one. At NexaCorp, every Tier 2 and Tier 3 use case gets a DPIA. Tier 1 gets a short check.

**5. Who is the processor?** A processor handles data for you. When a model provider does this, you need a data processing agreement and you need to know where the data goes.

"But we paid for that tool," says a marketing manager.

"With a card," says the data protection officer. "And where are the 40,000 emails now?"

It gets quiet. That was the marketing team's real problem: a SaaS tool, no contract, and customer data on someone else's servers.

#### Worked example: the CV screener through the five questions

| Question | The CV screener's answer | Consequence |
|---|---|---|
| 1. Lawful basis? | Legitimate interests at best | Needs a written test that balances both sides |
| 2. Purpose compatible? | People sent CVs to apply for the job, so screening fits | Fine, but only for that job |
| 3. Fully automatic decision? | Yes: it rejected candidates and no person looked | Article 22 problem; must change |
| 4. DPIA needed? | Yes: regular automatic judging of people | Write one before you restart |
| 5. Who is the processor? | The screening supplier | Check that the processing agreement exists |

> **Boundary check:** a lawful basis makes processing legal. It does not make it fair or needed. So data minimisation (use as little as possible) still applies. And a DPIA is a living document. When the model, the data or the purpose changes, you open it again. For example, you open it when the claims summariser starts to read photos, too.

> **Mini-challenge:** Pricing wants to fine-tune (further train) a model on five years of claim notes to predict renewal risk. Name three problems. One of them is hiding in [Template 1 of Chapter 8](#ea-data/h-template-1-data-product-canvas).

<details><summary>Answer</summary>

1. **Purpose:** notes collected to handle claims would now be used for pricing. This new purpose needs a compatibility assessment and probably a new legal basis.
2. **Special-category data:** injury notes are health data. So you need an Article 9 condition and a DPIA. If it prices cover automatically, Article 22 and Tier 3 apply.
3. **Retention:** Template 1 says free-text notes are kept for **3 years**. Five years of notes should not exist. If they do, that breaks the retention rule. Fix that first. Do not use them as training data.

</details>

> 🔗 **Deep dive:** When you call a model through Microsoft Foundry, where does the data really go? And how is PII (personal information) checked before a prompt leaves? See [Agentic SDLC · Ch 9 · Where the data actually goes](#agentic-enterprise/h-where-the-data-actually-goes) and [Azure AI Playbook · Guard 3: redact private data with Azure AI Language](#azure-production/h-guard-3-redact-private-data-with-azure-ai-language).


> **Aha!** The DPIA and the AI risk assessment overlap by about 60%. Don't make teams fill in both from nothing. NexaCorp's AI risk assessment template has a privacy section. When it is complete, it **is** the DPIA draft. The DPO reviews one document, not two.

### The AI platform as a paved road

**In plain English:** the AI platform is a ready, approved way to use AI models. It is quicker to start with than any shortcut, and the safety checks are already built in.

This is the most important idea in the chapter, and it is not really governance. **The best control against shadow AI is a better road.**

"Why did you use a public chatbot?" you ask a claims team lead.

"It took 30 seconds," they say. "How long does yours take?"

You think about the answer. It's months. You will not win that fight with a policy. You win it by making the governed way **faster** than the ungoverned way.

**The everyday example:** a road crossing placed where people already walk. Councils learn that if you put a fence across a well-used path over the grass, people climb the fence. If you put the crossing on the path, it is safe and people use it.

Ritu, Head of Platform Engineering, already owns the paved road for apps and landing zones. Together you add an **AI lane** to it:

```mermaid
flowchart LR
  subgraph teams["Product teams"]
    T1["Claims team"]
    T2["Payments team"]
    T3["Support team"]
  end
  subgraph road["AI paved road, owned by Platform"]
    GW["AI gateway<br/>identity, quotas, metering"]
    F["Microsoft Foundry<br/>approved models"]
    CS["Content Safety<br/>and Prompt Shields"]
    EV["Evaluation<br/>templates"]
    REG["Model and agent<br/>register"]
  end
  subgraph data["Governed data"]
    DP["Data products<br/>with owner and label"]
  end
  T1 --> GW
  T2 --> GW
  T3 --> GW
  GW --> CS
  CS --> F
  DP --> F
  F --> EV
  EV --> REG
```

This is what a team gets on day one, from one request:

- a Foundry project in their landing zone, with private networking and a managed identity;
- access to **approved models** through the AI gateway, with a quota and a cost tag already set;
- content safety and prompt-injection protection (against hidden instructions in text) turned on by default;
- an evaluation template for their type of project;
- a register entry, already filled in from the intake form.

What they **don't** get: public endpoints, API keys pasted into code, or Confidential data without a registered use case.

| Step for the claims team | Before the paved road | After the paved road (illustrative) |
|---|---|---|
| Get a model to try | 30 seconds on a public chatbot, ungoverned | One request; a project with private networking the same week |
| Get an approval | There was no way | Tier 0 same day; Tier 1 in two working days |
| Use claims data | Copy and paste | The redacted claims data product (sensitive parts removed), already labelled |

> **Boundary check:** the paved road wins only while it is really faster and offers the models people want. It also cannot see AI inside outside SaaS tools or on personal devices. DLP, procurement (buying rules) and device policy cover those.

**Edge cases and exceptions:**

- **The model a team needs is not approved.** Publish a way to ask to "add a model", with a target time. Without it, the first team that needs a new model goes around you, and the next nine do the same.

> 🔗 **Deep dive:** The platform itself is built step by step in other pages. This includes the gateway, the reference design and the paved road for agents. See [Agentic SDLC · Ch 9 · The paved road](#agentic-enterprise/h-the-paved-road), [The reference architecture](#agentic-enterprise/h-the-reference-architecture) and [Azure AI Playbook · API Management as your AI gateway](#azure-production/h-api-management-as-your-ai-gateway). To choose the right type of project before you build, see [AI project types · The use-case canvas](#azure-project-types/h-the-use-case-canvas).

### The cost of AI: unit economics, not surprise invoices

**In plain English:** measure AI cost as cost for each useful thing done, such as each claim summarised. Then you can compare it with what that thing is worth, and notice when it changes.

Seema's question from earlier needs a proper answer. AI cost behaves differently from normal cloud cost:

- It grows with **usage and prompt size**, not with servers. A longer prompt costs more on every call.
- **Reasoning models and agents** can use many times more tokens than a simple call, and the number changes from request to request.
- Costs hide in **embedding**, **search indexes**, **evaluation runs** and **logging**, not only in the model.

**The everyday example:** normal cloud is like renting a car: a monthly fee whether you drive or not. Tokens are a taxi meter. Every trip costs money, longer trips cost more, and a detour (a longer prompt, an agent loop) keeps the meter running.

So you treat each AI use case like a product with **unit economics**: cost for each claim summarised, each support ticket drafted and each fraud case scored. The intake form asks for an estimate. The gateway measures the real number.

Anita, the FinOps lead from [Chapter 6](#ea-finops), adds an "AI" view to the showback report, per use case and per team.

| Use case | Volume per month (illustrative) | Estimated cost per unit (illustrative) | Value per unit (illustrative) | Verdict |
|---|---|---|---|---|
| Claims summariser | 12,000 claim files | £0.04 | 9 minutes of handler time | Strong yes |
| Support copilot | 30,000 tickets | £0.02 | 2 minutes per ticket | Yes |
| Fraud signals agent | 2 million transactions | £0.003 | Depends on fraud caught | Needs evidence |
| Marketing copywriter | 50 campaigns | £1.50 | Unclear | Cheap; measure the extra sales |

Seema puts a finger on the third row. "Less than a penny. Can we forget that one?"

"It happens two million times a month," says Anita.

Seema takes the finger away and reaches for a calculator. Work through the first and third rows with them, using the table's own illustrative figures.

**Claims summariser:**

- Cost: 12,000 × £0.04 = £480 a month.
- Value: 12,000 × 9 minutes = 108,000 minutes, or 1,800 handler hours.
- That is under 30p for each handler hour saved. So it is a strong yes.

**Fraud signals agent:**

- Cost: 2,000,000 × £0.003 = £6,000 a month. This is the same £6K as in its register entry in Template 5.
- The value column says "depends". So the decision waits for evidence on fraud caught.

> **Boundary check:** unit economics work only if the unit is right and the value is real. Nine minutes saved is worth something only if handlers use the time. Shared costs, such as the gateway, search indexes and evaluation runs, need a splitting rule too. If not, every use case looks cheaper than it is.

> 🔗 **Deep dive:** For token maths, the break-even between provisioned and pay-as-you-go, and chargeback per team, see [Azure AI Playbook · Tokens and cost engineering](#azure-tokens-cost). Look especially at [Part 4: The universal cost formula](#azure-tokens-cost/h-part-4-the-universal-cost-formula) and [Chargeback per tenant or team](#azure-tokens-cost/h-chargeback-per-tenant-or-team).

> **Mini-challenge:** The fraud agent's cost jumped from £6K to £21K (illustrative) in one month, with the same number of transactions. Name three likely causes and the one data source that would tell you which.

<details><summary>Answer</summary>

Likely causes:

- a switch to a reasoning model or a bigger model;
- a prompt change that added much more context to each call, such as full transaction history instead of a summary;
- an agent loop that now calls tools several times for each transaction.

Retries after throttling (the service slowing you down) can also double the calls.

The data source is the **AI gateway's measurement of each call**. It counts tokens in and out per request, by model and by use case, before and after the date of the change. That is why the gateway is on the paved road. Without it, you only see one big number on the bill.

</details>

### Putting it together: NexaCorp's operating model

**In plain English:** the operating model says who decides what, how often they meet, and what the platform does automatically. So most decisions never need a meeting.

Who does what, week by week? This is the operating model you agree with Vikram, Nisha and Sanjay. It is small on purpose. It's the AI half of the council from [Chapter 8](#ea-data/h-putting-it-together-who-decides-about-data).

```mermaid
flowchart TB
  subgraph council["Council, AI half, monthly"]
    C2["Sanjay, chair for AI risk"]
    C3["DPO, legal, EA, Platform"]
  end
  subgraph fed["In the teams"]
    O2["AI use-case owners"]
    O1["Data owners<br/>and stewards"]
  end
  subgraph plat["Platform, enforced in code"]
    P2["Azure Policy on AI resources"]
    P3["AI gateway and register"]
  end
  council -->|"sets rules and tiers"| plat
  council -->|"handles Tier 3<br/>and exceptions"| fed
  fed -->|"submit intake"| plat
  plat -->|"metrics and<br/>exceptions"| council
```

The council does not review every use case. It sets the rules, handles Tier 3 cases and exceptions, and looks at the numbers:

- how many use cases per tier;
- how long intake takes;
- how many exceptions;
- how many incidents.

Everything else happens in the teams, and the platform enforces the rules.

**The everyday example:** a football league. The league writes the rules and hears appeals and serious disciplinary cases. Referees apply the rules in every match.

Clubs choose their own teams. The league never chooses anyone's players. The difference: footballers cannot play around the referee, but teams can go around a slow council.

So the council's speed is a design requirement, not just politeness.

This is an example month, month 9, with illustrative numbers. 23 intake forms arrive:

| Tier | Number | Who decides |
|---|---|---|
| Tier 0 | Nine | Approved by the platform |
| Tier 1 | Ten | Stewards, in a median (middle) time of a day and a half |
| Tier 2 | Three | Owner, DPO, security and EA sign-off |
| Tier 3 | One | The council |

"23 ideas, and you talked about one?" asks Rajesh.

"Yes," says Sanjay. "That's the good news."

The council's half hour for AI covers that one case, two exceptions and the dashboard.

> **Boundary check:** a monthly council is far too slow for an incident. The kill switch belongs to the use-case owner and Platform on-call, not to the council.

## Boundaries, trade-offs and anti-patterns

Every rule costs product teams time. For example, 23 forms of 15 minutes are almost six hours. So ask of each practice if it's worth that.

**Think of it like this:** a kitchen knife needs a little care. A chainsaw needs training, a guard and a checklist.

> [!IMPORTANT]
> Make a list of every AI in use first. You can't sort, test or stop what you can't see.

### When to use it

Not every company needs every part of this chapter on day one. Use these triggers:

| Practice | Start it when… | NexaCorp in month 7 |
|---|---|---|
| AI intake and tiers | Any AI use on personal or confidential data, or any AI that affects customers | Urgent |
| Model and agent register | More than about 3 AI systems in production, or any Tier 2 or 3 system | Urgent |
| Evaluation with a pass mark | An AI answer changes what somebody does | Urgent for claims and fraud |
| AI platform as a paved road | Two or more teams pay for models on their own | Yes: 6 subscriptions |
| ISO/IEC 42001 certification | Customers or regulators ask for it, or AI is a main part of your product | Year 2 decision |

### When NOT to use it

"My engineers want to play with an idea on Friday afternoon, with made-up tickets," says Amit. "Which form do I fill in?"

"None," says Nisha. "That's what the sandbox is for."

Here is where governance goes too far:

| Situation | Heavy governance looks like | Why it hurts | Lighter alternative |
|---|---|---|---|
| Internal Tier 0 tools | A risk assessment for a code assistant or a search over public documents | Teams learn that governance is only for show | Approve automatically on the paved road |
| Experiments in notebooks on made-up or public data | Intake forms and DPIAs | Stops experiments | A sandbox with no Confidential data, set by policy |
| Every new model version | A full new review | Teams stay on old models for ever | Run the tests again; review only if pass marks fail |
| A 15-person startup | An AI council | Nobody is left to build the product | One list of AI uses, one person who may say no |

> **Ivory tower alert:** Maybe your AI council meets every week and reviews every use case. Then you have rebuilt the nine-week architecture queue from [Chapter 1](#ea-what-is) with a new name. The council should see **only** Tier 3 cases and exceptions. If it is reviewing Tier 1 ideas, something is wrong. The tiers are wrong or the platform is missing a control.

A team's experience tells you if you got this right. This is the claims team's journey before and after the paved road:

```mermaid
journey
  title Claims team getting an AI summariser approved
  section Before, month 6
    Find a public chatbot: 5: Claims handler
    Paste claim files in: 4: Claims handler
    Get told to stop by security: 1: Claims team
    Ask how to do it properly: 2: Claims team
    Wait with no answer: 1: Claims team
  section After, month 8
    Fill in intake form: 4: Claims team
    Get Tier 2 and a checklist: 3: Claims team
    Use the claims data product: 4: Claims team
    Run the evaluation template: 3: Claims team
    Go live on the platform: 5: Claims team
```

> **Mini-challenge:** The 15-engineer team that came when NexaCorp bought AuthPilot wants an AI search over its own support tickets. Which parts of this chapter apply?

<details><summary>Answer</summary>

The intake and the paved road apply fully, because tickets hold customer data. It is probably Tier 1, with a check for parts of card numbers. It gets one line in the register and a small test. The heavy parts don't apply: no council, no risk assessment, no certification.

</details>

### Hard boundaries and failure modes

Every practice here can go wrong when pushed too far:

| Practice | Failure when taken too far | Warning sign | Correction |
|---|---|---|---|
| AI intake | The form grows to 12 pages | Shadow AI comes back | Keep it at 15 minutes; ask only what changes the tier |
| Risk tiers | Every use case goes into Tier 2 "to be safe" | Middle approval time grows above a week | Adjust using real examples; check the mix of tiers every month |
| Register | A spreadsheet nobody updates | Entries older than six months | Create entries from the platform; block deployments without one |
| Evaluation | Very detailed tests for Tier 0 tools | Teams avoid the platform | Match the evidence to the tier |
| Human oversight | People approve thousands of items an hour | Almost nobody changes the AI's answer | Take samples, size the workload, measure changes by people |
| Paved road | It offers one old model and a long queue | Teams pay for models with a card again | Add models on request, with a target time |

### How to choose

> **The rule:** Govern AI in proportion to **who could be hurt and how badly**, and enforce it in the platform, not in meetings. If a use case can't harm a person, leak Confidential data or spend serious money, it should go through in a day. If it can, it gets an owner, evidence and a human who has the time and authority to say no.

## Templates and artefacts

Copy these, change the names and use them on Monday. Each one is filled in with real NexaCorp content, so you can see what "good" looks like. Templates 1 and 2, the data product canvas and the data contract, are in [Chapter 8](#ea-data/h-templates-and-artefacts). The full library is on the [template library page](#ea-templates).

### Template 3 · AI use-case intake form, with risk tier

Keep it to one screen. Every question should change the tier or a control. If it does not, delete it.

```markdown
# AI use-case intake: Claims summariser

## About the idea (5 minutes)
- Use case name: Claims summariser
- Owner (a person): Claims operations lead
- Business capability: Claims handling
- Problem: Handlers spend about 18 minutes reading a complex claim file
- Expected value: Cut reading time to about 9 minutes per complex claim
- Users: About 60 claims handlers. Customers do not see the output.
- Project type: Summarisation (single document)

## Data (5 minutes)
- Data products used: claims.claim-events (full view), claim documents store
- Highest classification: Highly confidential (health data in injury notes)
- Personal data? Yes. Special category? Yes (health).
- Does data leave the approved AI platform? No
- Any card data or credentials? No

## Decisions and autonomy (3 minutes)
- Does it make or recommend decisions about people? Recommends nothing; summarises
- Can it act (send, pay, change records)? No
- Is a human in the loop? Yes: the handler reads the summary and the cited source
- Could it affect access to a service, a job, credit or a price? Indirectly: summaries inform claim decisions
- On the EU AI Act high-risk list, as far as you know (credit, recruitment, life or health insurance pricing)? No

## Red-line check (1 minute)
- Any prohibited practice (manipulation, social scoring, emotion recognition at work, etc.)? No

## Cost (1 minute)
- Volume: about 12,000 claim files a month
- Estimated cost per file: £0.04 (illustrative)

## Tier result (filled in by the form)
- Tier: 2 (Elevated): special-category data; informs decisions about people; human in the loop
- Required: AI risk assessment, DPIA, evaluation evidence, oversight design, register entry
- Approvers: Head of Claims (data owner), DPO, security, EA
- Target decision: 15 working days
```

### Template 4 · AI risk assessment

Use this one only for Tier 2 and Tier 3. Its sections follow the NIST AI RMF functions, so Sanjay's auditors know the shape. Its privacy section is also the DPIA draft.

```markdown
# AI risk assessment: Claims summariser (Tier 2)

## 1. Map: context
- Intended purpose: Summarise claim files for handlers. Not for deciding claims.
- Out of scope: Customer-facing use; automated claim decisions; fraud scoring
- Affected people: Claimants (about 6,200 a month), claims handlers
- EU AI Act view (legal to confirm): Not on the high-risk list as designed.
  Becomes a candidate if used to decide or price claims for natural persons
  in life or health insurance.
- NexaCorp role: Deployer of a general-purpose model via Microsoft Foundry

## 2. Measure: risks and evidence
| Risk | Likelihood | Impact | Evidence and measure |
|---|---|---|---|
| Summary omits an injury or a material fact | Medium | High | Test set of 200 anonymised files; material-fact recall at least 97% |
| Summary invents a fact | Low | High | Groundedness check; zero ungrounded statements in test set |
| Health data leaks outside the platform | Low | High | Private endpoints, no public network, DLP, Azure Policy deny |
| Prompt injection via a document in the file | Medium | Medium | Prompt Shields on documents; summariser has no tools |
| Automation bias: handlers stop reading | Medium | High | Override and edit rate tracked; monthly sample review |
| Cost overrun | Low | Low | Gateway quota; per-claim cost alert at £0.08 (illustrative) |

## 3. Manage: controls
- Only the approved model deployment in the Claims Foundry project
- Each sentence in the summary links to the source paragraph
- Handler must open the source for injury sections before closing a claim
- Kill switch: feature flag claims-summariser-enabled, owner can disable in minutes
- Re-run evaluation suite on any model, prompt or retrieval change

## 4. Privacy (DPIA draft)
- Lawful basis: Contract (Art. 6(1)(b)); special category condition to be confirmed by DPO
- Purpose compatibility: Same purpose as collection (handling the claim)
- Minimisation: Only the claim file being handled; no cross-claim retrieval
- Retention: Summaries stored with the claim, same retention; prompts not logged with content
- Processor: Model hosted in Microsoft Foundry under NexaCorp's Microsoft agreement; EU or UK region
- Data subject rights: Summaries included in subject access responses; register lists this use

## 5. Govern: ownership and review
- Use-case owner: Claims operations lead
- Data owner sign-off: Head of Claims
- DPO sign-off: Pending
- Security sign-off: Sanjay, CISO
- Next review: 6 months, or on any incident or model change
```

### Template 5 · Model and agent register entry

```markdown
# Register entry: AGT-007 Fraud signals agent

| Field | Value |
|---|---|
| ID | AGT-007 |
| Type | Agent (reads data, calls tools, recommends actions) |
| Use case | Flag suspicious payment patterns for the fraud team |
| Risk tier | 2 (Elevated) |
| Owner | Payments fraud lead |
| Accountable executive | Sandeep, VP Engineering, Commerce |
| Model | Approved chat model deployment in Foundry project payments-fraud, version pinned |
| Data products read | payments.transactions v3, customer.customer-360 (Confidential view) |
| Tools | read_transaction_history, open_fraud_case (draft only) |
| Can it act? | Drafts a fraud case only. Cannot block payments, refund or contact customers. |
| Identity | Managed identity; read-only on data products; write on fraud-case drafts only |
| Human oversight | On the loop: fraud analysts review every drafted case before it opens |
| Evaluation evidence | Month 8 run: precision 0.71, recall 0.83 on 1,500 labelled cases; threshold precision at least 0.65 |
| Online signals | Analyst acceptance rate, false-positive complaints, cost per 1,000 transactions |
| Monthly cost (illustrative) | £6K; quota £10K at the AI gateway |
| Kill switch | Feature flag fraud-agent-enabled; gateway route can be disabled by Platform on-call |
| Logs | Tool calls and decisions to Log Analytics, 1-year retention, no prompt content |
| Last reviewed | Month 8 |
| Next review | Month 11, or on model change or incident |
| Status | Production |
```

> **Try this Monday:** Open a spreadsheet with the fields from Template 5 as columns. Ask every engineering manager to add one row for each AI system they run. Do not judge anything in week 1; just count. The first honest count is the most useful governance document you will ever make.

## The Microsoft and Azure ecosystem

You do not need every Microsoft product to do this. But NexaCorp uses Azure and Microsoft 365, so the tools match the ideas well. Product names here change often, so check the current docs for exact names and features.

"If we buy all ten rows, are we finished?" asks Vikram.

"Then we own ten tools," says Sanjay. "And still nobody can tell me who may switch the thing off."

| Concept | Microsoft tooling | What it gives you | Hedge |
|---|---|---|---|
| AI platform | **Microsoft Foundry** | List of models and deployments, projects, agents, tracing, evaluations | Formerly Azure AI Foundry |
| AI safety | **Azure AI Content Safety**, Prompt Shields, groundedness detection | Filters harmful content, finds prompt injection, checks answers against sources | |
| Evaluations | Foundry evaluations | Quality and safety checkers, run in CI or when you ask | |
| Guardrails as code | **Azure Policy** | Block public network access on AI resources, require key-based sign-in to be off, limit regions and SKUs, require diagnostic settings | Built-in policy names differ; some customers write their own for approved models |
| AI security posture | **Defender for Cloud** | AI security posture management in Defender CSPM and threat protection for AI services | Plans and names change; check docs |
| AI data security view | Purview data security posture management for AI | Shows which AI apps people use and what sensitive data goes to them | The name and scope have changed; check docs |
| Identity for apps and agents | **Microsoft Entra** | Managed identities, Conditional Access; identities for agents are still new | Check the status of Entra agent identity features |
| AI gateway | **Azure API Management** | Token limits, measuring use per team, switching between deployments when one fails | |
| Cost | **Cost Management**, FinOps toolkit | Budgets, tags, showback for AI resources | Token-level detail comes from the gateway |
| Compliance mapping | Purview Compliance Manager | Assessment templates for regulations | Check which AI regulations have templates |

This is how the parts fit together for the claims summariser, after the fix:

```mermaid
flowchart LR
  subgraph gov["Governance plane"]
    PV["Microsoft Purview"]
    POL["Azure Policy"]
    DEF["Defender for Cloud"]
  end
  subgraph lz["Claims application landing zone"]
    APIM["API Management"]
    FDY["Microsoft Foundry"]
    CS["Content Safety"]
    KV["Key Vault"]
  end
  subgraph dataz["Data platform"]
    OL["OneLake"]
  end
  ENT["Microsoft Entra ID"] --> APIM
  APIM --> CS
  CS --> FDY
  OL --> FDY
  PV -->|"labels"| OL
  POL -->|"deny public access"| FDY
  DEF -->|"posture and alerts"| FDY
  FDY --> MON["Azure Monitor"]
```

Some practical notes from NexaCorp's rollout:

- **Use Azure Policy to make the paved road the only road.** Ritu assigns an initiative at the landing zone management group. It blocks AI resources with public network access or key-based sign-in. That alone stopped three new "sandbox" deployments in the first week.
- **Make the register come automatically.** The same platform template creates the Foundry project, the gateway route and the register entry. So the register cannot go out of date.
- **Turn on Defender for Cloud's AI posture features** in the subscriptions that run AI. Then Sanjay sees wrong settings and suspicious prompts in the same place as his other alerts.

> **Boundary check:** tools block, measure and record. They do not decide. A gateway can tell you that a use case costs three times as much as last month. Only its owner can say if it's still worth it. And a safety filter can't know that the claims summariser must never decide a claim.

> 🔗 **Deep dive:** For Azure Policy ideas for AI resources and the APIM policy for measuring use, see [Agentic SDLC · Ch 9 · Azure Policy ideas](#agentic-enterprise/h-8-azure-policy-ideas). For the Bicep shape for private Foundry, see [Bicep: private Foundry, the gateway and the wiring](#agentic-enterprise/h-1-bicep-private-foundry-the-gateway-and-the-wiring-shape-only).
>
> For built-in Foundry guardrails, see [Azure AI Playbook · Built-in guardrails in Microsoft Foundry](#azure-production/h-built-in-guardrails-in-microsoft-foundry). For governance as code in general, see [Chapter 7](#ea-governance).

This is the AI part of the 90-day plan you give Rajesh:

```mermaid
gantt
  title AI governance, first 90 days
  dateFormat YYYY-MM-DD
  axisFormat Week %W
  section Stop the bleeding
    Pause public chatbot use for Confidential data :a1, 2026-01-05, 7d
    Pause premium finance scoring and CV screener :a2, 2026-01-05, 7d
    AI inventory of every pilot :a3, 2026-01-05, 14d
  section AI front door
    Intake form and tiers live :c1, 2026-01-19, 14d
    AI paved road v1 on Foundry :c2, 2026-01-19, 42d
    Register generated by the platform :c3, 2026-02-09, 28d
  section Prove it
    Claims summariser Tier 2 evidence :d1, 2026-02-02, 35d
    Legal classification of Tier 3 candidates :d2, 2026-01-19, 49d
```

The dates are there only so the chart can draw. Read them as weeks 1–13 from the end of month 7. The data part of the plan is in [Chapter 8](#ea-data/h-the-microsoft-and-azure-ecosystem).

## War stories

Two stories from other companies. Each time, the idea was good, and one question came too late.

> **War story: the model that learned the wrong lesson.** An insurer trained a model on old investigations to predict claim fraud. It scored claims from some postcodes as high risk. In the past, investigators had looked there more often, so they found more fraud there. Nobody had checked the training data for that bias, and nobody owned the question.
>
> **Lesson:** an AI risk assessment must ask where the training labels came from. Evaluation must include fairness checks across the groups that matter. At NexaCorp, this story is why the fraud agent drafts cases for analysts instead of blocking payments.

> **War story: the ban that worked for a week.** A company blocked every public AI tool on its network and sent a strict email. In the first week, the reports showed no AI use at all, and everybody was pleased. Then somebody noticed that more and more people were working with their own phone beside the keyboard. The work still went through AI, but now outside of every log and every filter.
>
> **Lesson:** a block without an approved alternative doesn't remove the use. It removes your view of it. Open the paved road first, then close the side doors.

## Interview corner

Before you read an answer, say your own first sentence aloud. The first sentence shows if you want to help people or to stop them.

**Q: Teams are running AI pilots on customer data without approval. What do you do in your first two weeks?**

Don't ban everything, because people will then hide it.

1. **Count:** make a list of every AI use, with no blame.
2. **Sort:** pause only what is dangerous today. That means Confidential data in unapproved tools, and anything that may be high-risk under the EU AI Act.
3. **Open a front door:** a 15-minute intake with tiers, and a two-day answer for low-risk cases.
4. **Start the paved road**, so the safe way is the fast way.

The longer version is in [Tier 3 · Q44](#ea-interview-tier3/h-q44-rajesh-the-ceo-comes-back-from-a-conference-and-says-i-want-ai-everywhere-in-this-company-by-next-quarter-how-do-you-respond) and [Q58](#ea-interview-tier3/h-q58-nexacorp-sells-to-eu-customers-and-uses-ai-in-claims-fraud-and-premium-finance-as-cto-design-the-ai-governance-programme-in-light-of-the-eu-ai-act).

**Q: How do you explain the EU AI Act to a CEO?**

In one paragraph and three groups:

- banned uses (we checked and do not do them);
- high-risk uses (we have two possible ones, paused until legal review, and we are building the evidence now);
- everything else (light duties to tell people; carry on).

Give the dates. The Digital Omnibus (Regulation (EU) 2026/1744) moved stand-alone high-risk duties to 2 December 2027 and built-into-product ones to 2 August 2028. So check EUR-Lex for later amendments. Make clear that the plan does not depend on the date.

**Q: What's in a model or agent register, and why does it matter?**

It holds: owner, purpose, tier, model and version, data products used, tools and permissions, oversight design, evaluation evidence, cost, kill switch and review date.

It matters for three reasons. It is the only way to answer "which AI touched my data?". It lets you find everything affected when a model version is retired. And it gives auditors evidence instead of stories.

**Q: Your AI council is being called a bottleneck. What do you change?**

Look at the mix of tiers and the queue. If the council sees Tier 1 cases, the tiers or the platform controls are wrong. Move decisions down to data owners and the platform.

Automate what a machine can check. Keep the council for Tier 3 and exceptions. The full Monday-morning redesign is in [Tier 3 · Q45](#ea-interview-tier3/h-q45-divya-the-vp-product-tells-the-exec-team-that-architecture-has-become-the-bottleneck-she-has-data-releases-needing-architecture-sign-off-take-11-days-longer-how-do-you-respond).

## Check your understanding

1. Premium-finance scoring has an underwriter who reviews every result. Why is it still Tier 3?

<details><summary>Answer</summary>

Because judging the credit of natural persons is on the EU AI Act's high-risk list, whether or not a person reviews it. That is exactly why the intake flowchart asks the high-risk question before the autonomy question. Legal confirms the classification.

</details>

2. Reviewers approve 400 AI suggestions an hour. What does that tell you?

<details><summary>Answer</summary>

That is nine seconds for each item. They are almost certainly approving without looking. Size the workload to an honest review time. Take samples of accepted items. Compare how many are accepted with the system's measured precision.

</details>

3. Your evaluation shows zero invented facts in 200 test files. Can you say the summariser never invents facts?

<details><summary>Answer</summary>

No. By the rule of three, the true rate is probably below about 1.5%, not zero. If that is too high, add test files.

</details>

4. A team wants to give the support copilot a new power: it may close tickets on its own. Nothing in the model changes. Does it need a new review?

<details><summary>Answer</summary>

Yes. The tier belongs to the use, not to the model. The copilot now acts without a person, so it goes through the front door again, and its register entry gets a new line for what it may do.

</details>

5. The register says that an agent may only draft fraud cases. A customer asks what it did with her payment. Is the register enough?

<details><summary>Answer</summary>

No. The register says what a system is **allowed** to do. The logs say what it **did**. You need both for an honest answer.

</details>

## Key takeaways

- **The data work comes first.** Without owners, labels and lineage, every AI review becomes a search ([Chapter 8](#ea-data)).
- **AI intake is a front door, not a wall.** One short form, four tiers, and a two-day answer for low-risk cases.
- **The tier belongs to the use, not to the model.** Check it again when an AI gets new data or new powers.
- **Register every model and agent,** with evaluation evidence, oversight design and a kill switch.
- **Human oversight needs time and authority.** Someone who clicks "approve" 400 times an hour isn't a check.
- **Prove it.** Set the pass mark before you look, and run the test after every change.
- **Use ISO/IEC 42001 and the NIST AI RMF as references.** The EU AI Act has new high-risk dates under Regulation (EU) 2026/1744. They are now 2 December 2027 (Annex III) and 2 August 2028 (Annex I). Check EUR-Lex for later amendments.
- **Privacy is part of the path:** lawful basis, purpose compatibility, Article 22 and DPIAs are built into the risk assessment, not added later.
- **The paved road is the strongest control.** Make the governed way faster than the ungoverned way, and measure AI cost for each unit of value.

## Next steps

- [Chapter 10 · Writing and presenting for executives](#ea-exec-communication)
- [Chapter 8 · Data governance: owners, products and contracts](#ea-data)

## Sources

- Regulation (EU) 2024/1689, the EU Artificial Intelligence Act. Regulation (EU) 2026/1744 (the Digital Omnibus), in force since 27 July 2026, which moves the high-risk dates; check EUR-Lex for later amendments.
- ISO/IEC 42001:2023, *Information technology: Artificial intelligence: Management system*.
- NIST, *AI Risk Management Framework (AI RMF 1.0)*, January 2023, and the Generative AI Profile (NIST AI 600-1), 2024.
- Regulation (EU) 2016/679 (GDPR), Articles 5, 6, 9, 22, 28 and 35; the UK GDPR and Data Protection Act 2018.
- UK Information Commissioner's Office, guidance on AI and data protection and on DPIAs.
- Microsoft Learn: Microsoft Foundry (evaluations, Content Safety). Also Azure Policy, Defender for Cloud, Microsoft Purview (data security posture management for AI), Cloud Adoption Framework (AI scenario) and the Well-Architected Framework AI workload guidance.
- Team Topologies, Matthew Skelton and Manuel Pais (IT Revolution, 2019): platform teams and the X-as-a-Service interaction mode.
- Thoughtworks Technology Radar: entries on AI governance (check the current edition).
