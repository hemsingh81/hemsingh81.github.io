---
title: Chapter 10 · Enterprise AI governance, compliance and auditability
track: LLMOps and AI Evaluation
date: 2026-12-02
summary: How FinPulse turned a failed EU bank due-diligence review into an engineering programme, by mapping NIST AI RMF, NIST AI 600-1, ISO/IEC 42001 and the EU AI Act as amended by the Digital Omnibus onto model risk tiers, a PII redaction pipeline, per-answer lineage, immutable audit logs, model and system cards, DSPM for AI and an automated evidence pack.
---

A visitor puts a finger on the calendar, eight weeks back. "On this day, your assistant answered a customer. Who approved this?" You look at your colleagues. They look at you. After this chapter, you can answer such a question in minutes, because the system writes the proof itself.

## Learning objectives

After reading this page, you'll be able to:

- Explain what an auditor needs your system to show
- Compare NIST AI RMF, ISO/IEC 42001 and the EU AI Act
- Choose controls by model risk tier
- Record the lineage of each answer in a log that can't be changed
- Build an evidence pack for each release

## In short

Four questions, a few frameworks, and a surprise: most of the work is engineering.

Governance (rules and proof for how you run AI) sounds like paperwork. For an LLM platform it is mostly technical work. A regulator (government rule checker), an auditor (independent checker) or a bank's risk team may ask a question. What they really ask is if your system can **show what it did**:

- *Which* model, prompt and documents produced this answer, on this date, for this customer?
- *Who* approved that configuration, and what evidence did they look at?
- *What* stops personal data leaking into places it shouldn't be?
- *Can you prove* nobody changed the record afterwards?

If the answers are only in people's heads, you fail. If they are in telemetry (system data), registries (official lists) and a store that cannot be changed, made by the pipeline you already run, you pass. It also costs much less than a compliance team doing it by hand.

This chapter turns the frameworks into engineering:

1. **NIST AI RMF 1.0** (a US risk framework) gives you four actions: **Govern, Map, Measure, Manage**. **NIST AI 600-1**, the Generative AI Profile, lists the risks special to generative AI.
2. **ISO/IEC 42001:2023** defines an **AI management system (AIMS)**: the certifiable way an organisation runs its AI. Europe adopted it unchanged as **EN ISO/IEC 42001:2026**.
3. The **EU AI Act** (Regulation (EU) 2024/1689) was changed by the **Digital Omnibus** (Regulation (EU) 2026/1744). It sets legal duties by **role** (provider or deployer) and **risk class**, with dates you must plan for.
4. **Model risk tiers** (levels) decide which controls each AI system gets. A tool that summarises internal meetings does not need as much as an agent that changes credit limits.
5. Five engineering abilities create the proof. One is a pipeline that finds and removes **PII** (personal data). Another is **data lineage for each answer** (where it came from). Also **immutable audit logs** (records that cannot be changed) and **model and system cards**. Also **Microsoft Purview DSPM for AI** to find sensitive data in AI conversations.
6. An automatic **evidence pack** (bundle of proof) for each release joins it all, linked to each framework's clauses.

> **Watch out!** **This chapter isn't legal advice.** It explains how engineers build systems that create the proof that legal and compliance teams need. Only qualified lawyers can decide whether a system is "high-risk" under the EU AI Act, whether you are a provider or a deployer, and which duties apply. They must use the current official text. Dates and articles here are as of December 2026. Check EUR-Lex (the official EU law website) before you rely on them.

> 🔗 **Deep dive:** Enterprise Architecture's [Data and AI governance](#ea-data-ai) covers the *why* of data and AI governance. This means ownership, intake of new projects, risk levels as a way of working, the model register and human oversight patterns. This chapter does not repeat it. It covers the engineering below it. These are the pipelines, logs and documents that let an auditor check that way of working on an LLM platform.

## Words you need

| Word | Simple meaning |
|---|---|
| Governance | Rules, owners and proof for how AI is run |
| Compliance | Following laws and contract rules |
| Audit | An independent check of records and controls |
| Evidence | Records that prove something happened |
| AIMS | AI management system: the organised way of running AI |
| Control | A step or check that reduces a risk |
| Lineage | The record of which model, prompt and documents made an answer |
| Immutable | Cannot be changed or deleted for a set time |
| PII | Personal data, such as a name, email or card number |
| Redaction | Removing or hiding sensitive text |
| Risk tier | A level that says how risky a system is |
| Provider | Who builds an AI system and offers it under their name |
| Deployer | Who uses an AI system in their own business |
| System card | A document describing a whole AI system, its use and its risks |
| Data subject | The person that personal data is about |

## The production AI crisis

It begins with a small sound from a laptop. It ends with one sentence for the board.

### Month 8, Monday 09:15: the questionnaire

At 09:15 Prakash's laptop makes a sound. The email subject is "Annual partner due diligence: AI addendum (response required in 30 days)". Due diligence means a check a partner does before continuing to work with you.

He opens the file and scrolls, and keeps scrolling. Then he walks to your desk and turns the screen to you. "Question 87," he says. "They want to watch us do it. Live."

FinPulse is about to grow into the EU. **Rajesh**, the CEO, has worked on it for six months. The EU launch of the app, with Pulse Assist and Pulse Agent, is planned for month 12. That alone raises EU AI Act questions that nobody has answered.

FinPulse's enterprise partner bank is the regulated bank behind its cards. On Monday morning it sends a questionnaire to **Prakash**, FinPulse's head of compliance and AI governance, before renewing the contract. This year there is a new AI section, written with the EU growth in mind.

It has 140 questions under headings like the list of topics in this chapter. These are AI management system, EU AI Act class and role, list of models and risk assessment. Also data governance and lineage, logging and record-keeping, human oversight and personal data. Also openness with end users, incident management and change control.

Question 1 asks whether FinPulse is certified to **ISO/IEC 42001**. Question 2 asks for FinPulse's own class for each system under the EU AI Act.

Prakash sets aside the whole week, opens a spreadsheet and goes through it question by question with **Anita** and **you**. By Friday the picture is this:

```mermaid
pie title The bank's 140 questions, what FinPulse could evidence in week 1
  "Answered with evidence" : 29
  "Partly evidenced" : 47
  "No evidence at all" : 64
```

*Most "no evidence" answers were not about missing controls. They were about controls that nobody could prove existed.*

### The question that hurt most

Question 87 is a practical test, and the bank says clearly that it will run it before renewal:

> *"We name a conversation and a date. For that, show which model version, which prompt version and which source documents produced each answer. Also show which safety controls were active, and who approved that configuration for production."*

You try it on a real conversation from month 3. This is what you find:

- **Model version:** partly. The deployment name is in the trace. But the deployment was upgraded in place in month 4 (the 30% drop from [Chapter 6](#llmops-cicd-gates)), and nothing recorded which model version ran on which day.
- **Prompt version:** no. The prompt registry (list of prompt versions) only arrived in month 4.
- **Source documents:** no. Traces recorded chunk IDs (IDs of document pieces). But the search index had been rebuilt twice since, so the IDs point to nothing now.
- **Safety controls:** partly. Content Safety was on. But its settings were in the web portal, and their change history was not kept.
- **Who approved it:** no. The release was a merged pull request with one approval from a developer.
- **And the trace itself:** only 10% were kept (sampling), and for 30 days. The month-3 conversation is gone.

For a conversation from month 7 it is better, because traces, a prompt registry and evaluation gates now exist. But the lineage still breaks at the documents, and nobody can prove the logs were not edited.

### Five more findings

During the week, five other gaps appear. None is anyone's fault. Each is a decision that nobody was asked to make.

1. **No model risk tiers.** Pulse Assist answers questions. Pulse Agent files disputes and, in one flow, *raises card limits*. There is also an internal meeting summariser. All had the same light review. The bank asks how controls differ by risk. They do not.
2. **The limit-raising tool.** In month 6, there was a product experiment. It let Pulse Agent approve small credit limit increases for customers who asked. It used a scoring rule and the customer's transaction history. Prakash reads Annex III of the EU AI Act and is shocked. Judging whether real people can get credit is listed there. The experiment still runs for US customers.
3. **Personal data where it should not be.** The card numbers in traces from [Chapter 7](#llmops-telemetry) were fixed in month 5. But a scan of old evaluation exports and annotators' spreadsheets finds 212 real card numbers and 1,900 email addresses, copied from production before redaction existed.
4. **No AI notice.** The US app says "Pulse Assist" but never says it is an AI. In the EU, Article 50's duty to tell people they are talking to an AI system has applied since 2 August 2026.
5. **No safe audit record for agent actions.** Pulse Agent's refunds and limit changes are in the bank's main money records. But the *reasoning record* (what the agent saw, which tool it used, why) is in Application Insights, kept for 90 days, with nothing to stop changes.

### The Friday meeting

Rajesh asks the question you expected: "Do we need ISO 42001 certification before the renewal and the EU launch?"

You give the honest answer. No law requires it. The bank wants **proof of an AI management system**. Certification (an official certificate after an audit) is the cheapest way to give the same proof to the next ten banks.

Certification takes many months, because an auditor must see the system *working*, not only written down. What you can do in 90 days is build the system, create the proof, and give the bank a believable plan for certification.

Then **Seema** asks the finance question: "How much compliance headcount does this need?" Your answer surprises her: less than she thinks, *if* the engineering work creates the proof automatically. A compliance analyst who rebuilds lineage by hand from five systems needs days per question.

A lineage record written when the answer is made takes milliseconds, and the 140th question costs the same as the first.

Prakash puts the plan in one sentence for the board: *"We'll treat governance as a product feature of the AI platform. Every answer is traceable and every change is approved against evidence. Every record is tamper-evident and every system is tiered by risk."*

> **Aha!** Auditors rarely ask "do you have a policy?". They ask "show me". For an audit, a control you cannot prove is a control you do not have. That is why this chapter is about pipelines, not written policies.

## How it works under the hood

First the four records that you need. Then what each framework asks for, and then how the platform writes it all down by itself.

> [!IMPORTANT]
> This chapter is not legal advice. Ask qualified lawyers which duties apply to you, and check the current official text.

### Governance as a flight recorder

**In plain English:** governance for an AI platform means being able to show, afterwards, exactly what the system did. You can also show why, and who allowed it, without asking anyone to remember.

A plane carries a flight data recorder. On a normal day nobody reads it. It records automatically, the crew cannot change it, and after an incident, investigators can rebuild exactly what happened, second by second.

Airlines do not ask pilots to write down their settings after landing; the plane does it. Where the analogy breaks: a flight recorder keeps only the last few hours and is read after a crash.

FinPulse's records must last for years and be read on a normal Tuesday, by a bank that just wants to check.

LLM governance works the same way. You need four records, made automatically when things happen:

| Recording | What it captures | When it's written |
|---|---|---|
| **Configuration history** | Which model, prompt, guardrail and index versions were live, and who approved each change against which evidence | At every release |
| **Answer lineage** | For each answer: the configuration, the retrieved documents and versions, the guardrail verdicts | At answer time |
| **Action audit** | For each agent action: inputs, tool, outputs, human approvals and overrides | At action time |
| **Evidence** | Evaluation, red-team and monitoring results that justified each release and keep justifying it | At every gate and on schedule |

The frameworks below say *what* the records must show. The rest of this section shows how to build them.

#### One answer, four recordings

An illustrative month-11 answer to "can I dispute a charge from ten weeks ago?" leaves these records:

| Recording | What it holds for this one answer |
|---|---|
| Configuration history | Release `pulse-assist` 2026.11.2, approved by the eval lead and compliance against evidence pack hash `9c4e…` |
| Answer lineage | Response ID, the model version from the response, prompt v14, guardrail config hash, and 5 chunks resolved to the cardholder agreement's document version |
| Action audit | Nothing: Pulse Assist only answered. If Pulse Agent had filed the dispute, a `tool.dispute_filed` event would be here |
| Evidence | The gate run on `pulse-golden-v3` and the latest red-team ASR that justified that release |

> **Boundary check:** records prove what happened, not that it was right. A perfect lineage record for a wrong answer is still a wrong answer. It only makes the mistake quick to explain and fix. Governance sits on top of evaluation, never in place of it.

**Edge cases and exceptions:**

- **A record written later is a guess rebuilt afterwards.** If lineage is put together by a nightly job from traces, gaps from sampling and retention become holes. Write it while handling the request.
- **Two clocks disagree.** The answer's time and the release's start time come from different machines. Record the release ID on the answer. Do not work it out from times.

### NIST AI RMF and NIST AI 600-1, in engineering terms

**In plain English:** NIST's framework is a voluntary checklist of four jobs every AI risk programme must do. They are: set the rules, understand the situation, test, and act on what you find. The Generative AI Profile adds the risks special to models like the ones behind Pulse Assist.

**The everyday analogy:** a restaurant's food safety plan. Someone owns it and sets the rules (Govern). You list every dish and what could go wrong (Map). You check fridge temperatures and cooking times (Measure). You throw away, fix or recall food when a reading is wrong (Manage). Where the analogy breaks: food dangers are well known. Generative AI risks, such as confabulation (confident made-up answers), are still being named, which is why the Profile exists.

The **NIST AI Risk Management Framework 1.0** (January 2023, voluntary) groups AI risk work into four functions. Read them as engineering actions:

```mermaid
flowchart LR
  subgraph gov["GOVERN, the operating system"]
    G1["Risk tiers and owners"]
    G2["Release approval rules"]
    G3["Register of AI systems"]
  end
  subgraph mapf["MAP, know the context"]
    M1["Intake and system card"]
    M2["Threat model"]
    M3["Legal classification"]
  end
  subgraph meas["MEASURE, test and monitor"]
    S1["Golden sets and gates"]
    S2["Red teaming, ASR"]
    S3["Drift and online eval"]
  end
  subgraph mng["MANAGE, act on risk"]
    N1["Guardrails and kill switch"]
    N2["Incident runbooks"]
    N3["Rollback and retirement"]
  end
  gov --> mapf
  mapf --> meas
  meas --> mng
  mng -->|"lessons and new risks"| gov
```

*GOVERN surrounds the other three. Every earlier chapter in this track is really MEASURE or MANAGE work. This chapter adds the GOVERN and MAP proof around it.*

| NIST function | Engineering meaning at FinPulse | Built in |
|---|---|---|
| **Govern** | Risk tiers, named owners, approval rules per tier, the AI register, training records | This chapter |
| **Map** | Intended use and out-of-scope uses, users, impacts, legal classification, threat model | This chapter, and [threat modelling](#sec-threat-modeling) |
| **Measure** | Golden sets, evaluators, judge calibration, red teaming, drift detection | Chapters 2 to 5, 7 and 8 |
| **Manage** | Guardrails, CI/CD gates, rollback, incident response, cost controls | Chapters 6, 8 and 9 |

**NIST AI 600-1**, the Generative AI Profile (published 26 July 2024), applies the RMF to generative AI. It names risks that only generative models have, or that they make worse. These include confabulation, data privacy, information security and harmful bias (unfairness). Also human-AI configuration (how people and AI work together) and information integrity (trustworthy information). Also intellectual property, and value chain and component integration (risks from suppliers and parts).

Check the publication for the full list and suggested actions. FinPulse uses it as a checklist for each system card: every risk gets either a control and a metric, or a written reason why it does not apply.

| NIST AI 600-1 risk (selection) | FinPulse control | Metric |
|---|---|---|
| Confabulation | Grounded RAG, citations, Groundedness gate | Groundedness ≥ 4.0, ≥ 90% of cases at 4 or above |
| Data privacy | PII redaction pipeline, DSPM for AI | PII escapes in telemetry = 0 |
| Information security | Prompt Shields, tool allow-lists, red teaming | ASR < 2% |
| Harmful bias | Fairness slices in the golden set (language, region, product) | Max slice gap on Relevance ≤ 0.3 |
| Human-AI configuration | Approval steps for agent actions, handoff design | Override and approval rates sampled monthly |
| Value chain and component integration | Pinned model versions, provider documentation on file, retirement tracking | Zero deployments on deprecated models |

The RMF is voluntary. But US partner banks use its words, and so do many US regulators when they talk about model risk. US banks' model risk teams usually start from the model risk guidance of the Federal Reserve, the OCC and the FDIC.

This guidance changed in April 2026: SR 26-2 replaced the older SR 11-7. It says that generative AI and agentic AI are not in its scope. So don't tell a partner bank that "SR 11-7 covers our assistant". Ask which rule of its own the bank uses for generative AI.

#### One risk, all four verbs

This is confabulation about dispute deadlines, the launch-week failure, taken through the four actions:

| Verb | What FinPulse did |
|---|---|
| Govern | The eval lead owns the Groundedness gate; Tier 1 releases need her approval |
| Map | The system card lists "states a wrong dispute window" as a known high-harm failure for the disputes intent |
| Measure | 60 dispute cases in `pulse-golden-v3`, Groundedness gate, 2% online sampling |
| Manage | Release blocked when the gate fails; superseded policies removed from the index; rollback runbook |

> **Boundary check:** being "aligned to NIST" is not something you can be audited against, and there is no NIST certificate. It gives you shared words and a list of gaps. Partners still ask for proof, and proof comes from the controls, not from the mapping.

**Edge cases and exceptions:**

- **"Not applicable" needs a reason.** If you mark a 600-1 risk such as intellectual property as not applicable with no written reason, it looks like "not considered". One sentence for each exclusion is enough.
- **One control, several risks.** Prompt Shields helps information security and information integrity. Link it to both, but measure it once.

### ISO/IEC 42001: the AI management system, and the evidence it needs

**In plain English:** ISO/IEC 42001 is a standard you can be certified against. It covers how an organisation runs its AI: who decides, how risks are judged, how controls are chosen and checked, and how problems are fixed. It certifies the way AI is run, not any single model.

**ISO/IEC 42001:2023** is a management system standard, like ISO/IEC 27001 for information security. The word "system" is the key. It does not tell you how to evaluate a model. It requires you to **run AI on purpose**:

- decide your scope and policy;
- judge risks and impacts;
- choose controls, operate them and measure them;
- audit them and improve them.

It follows the usual Plan-Do-Check-Act cycle of ISO management standards (clauses 4 to 10). It also has an annex (extra section) of example controls. You choose from them in a **Statement of Applicability** (a list of which controls you use and why).

It is still the first edition, with no changes. Europe adopted it unchanged as **EN ISO/IEC 42001:2026**, in force at national level from 30 September 2026. The content is the same. The EN version matters because European customers and buying teams now quote the EN number.

The analogy: ISO 42001 does not check the car. It checks the **garage**. Does it have a process for servicing cars, trained mechanics and records of every service? Does it have a way to recall bad parts, and a manager who reviews it all regularly?

A certification auditor looks at a sample of records to see that the garage really works the way its manual says.

```mermaid
mindmap
  root((AIMS evidence at FinPulse))
    Plan
      AI policy and scope
      Roles and accountabilities
      Risk assessment method
      AI system impact assessments
      Statement of Applicability
      Measurable AI objectives
    Do
      Risk tiers applied per system
      Release gates with evidence
      Data quality and lineage records
      Supplier and model provider reviews
      Competence and training records
    Check
      Eval and red team results
      Monitoring dashboards
      Internal audit reports
      Management review minutes
    Act
      Incident and nonconformity log
      Corrective actions with owners
      Changes to policy and controls
```

*Almost everything in the Do and Check branches can be created by the platform. The Plan and Act branches need people, but they are faster when the data is already there.*

The key engineering idea: most AIMS proof is a **by-product** of the LLMOps practices in this track, *if* you keep it:

| AIMS requirement (paraphrased) | Evidence FinPulse keeps | Generated by |
|---|---|---|
| Risks and impacts assessed per AI system | System card with risk section, impact assessment, tier | Intake workflow, reviewed per release |
| Controls chosen and justified | Statement of Applicability mapped to platform controls | Governance repo, versioned |
| Operational control of the AI life cycle | Release records with eval results and approvals | CI/CD pipeline |
| Data for AI systems managed | Dataset cards, lineage, PII scan results | Data and eval pipelines |
| Performance monitored and measured | Online eval, drift and cost dashboards | Foundry monitoring, Application Insights |
| Internal audit and management review | Audit reports and review minutes, with metrics pulled from the above | Quarterly, people plus dashboards |
| Nonconformity and corrective action | Incident and post-incident records linked to fixes | Incident tooling and pull requests |

#### What an auditor actually samples

Here is an illustrative certification audit visit. The auditor picks three releases from the last quarter at random. For each, they ask for the risk assessment, the gate results, the approvals and any nonconformity (a rule not followed) raised.

Then they pick one incident and follow it to its fix and the pull request that closed it. Suppose two of the three releases have sealed evidence packs, and the third was an emergency fix with no record.

That is a **nonconformity**: the certificate is not failed, but there is a finding with a deadline to fix it.

> **Boundary check:** a 42001 certificate says FinPulse runs an AI management system that works as described within its **scope** (what is covered). It does not say Pulse Assist is accurate. It says nothing about systems outside the scope. Read a supplier's certificate scope before you feel reassured.

**Edge cases and exceptions:**

- **Scope tricks.** Certifying only the internal summariser is cheap and means almost nothing to a bank. Include the customer-facing systems, or expect the partner to ask why not.
- **Emergency changes.** Urgent fixes at 02:00 are where proof gets lost. Define an emergency path that produces an evidence pack afterwards within a fixed number of days, and check that the path is used rarely.
- **Existing 27001 processes.** Document control, internal audit and management review can be shared with an ISO/IEC 27001 programme. Do not build a second set.

> **Interview tip:** if asked "how would you prepare for ISO 42001?", do not describe six months of writing policies. Say you would define the scope, put the systems in risk tiers, link existing engineering controls to the standard's requirements and find the gaps. Then *run* the system for a few months so the auditor has records to check. Certification audits test real operation, not plans.

### The EU AI Act, as amended by the Digital Omnibus

**In plain English:** the EU AI Act is law. It gives duties to whoever builds or uses an AI system in the EU. How heavy the duties are depends on what the system is used for. The Digital Omnibus, a law that changes it, moved the high-risk deadlines later.

**The everyday analogy:** building rules. A garden shed needs almost nothing, a house needs inspections, and a hospital needs fire safety design, approvals and records kept for decades. The same bricks can build any of the three; the **use** decides the rules. Where the analogy breaks: a shed cannot quietly become a hospital overnight, but one new tool added to an agent can move a system into a stricter class.

#### The dates that matter

The AI Act (Regulation (EU) 2024/1689) starts to apply in stages. The Digital Omnibus on AI (Regulation (EU) 2026/1744) was published in the Official Journal on 24 July 2026 and started on 27 July 2026. It moved the high-risk dates later. As of December 2026:

```mermaid
timeline
  title EU AI Act dates and FinPulse's plan
  section Already applying
    2 Feb 2025 : Prohibited practices and AI literacy
    2 Aug 2025 : Obligations for general-purpose AI model providers
    2 Aug 2026 : Most provisions, including Article 50 transparency
    2 Dec 2026 : End of Article 50 marking grace for systems already on the market
  section FinPulse
    Month 8 : Questionnaire and gap analysis
    Month 12 : EU launch of Pulse Assist with transparency notice
  section Still ahead
    2 Dec 2027 : Annex III stand-alone high-risk obligations
    2 Aug 2028 : Annex I product-embedded high-risk obligations
```

*The Article 50(2) extra time until 2 December 2026 covers only systems put on the market before 2 August 2026. Pulse Assist's EU launch is later, so it gets no extra time: the AI notice and marking must be there from day one.*

The European Parliament's press release of 11 June 2026 showed "2 December 2026" for high-risk duties. This appears to be a mistake: the Official Journal text says 2 December 2027 for Annex III. Use the OJ text, and check EUR-Lex for later changes.

> **Boundary check:** dates are the part most likely to change again. The Omnibus has already moved them once. Treat every date on this page as "as of December 2026". Check the current official text on EUR-Lex again before any launch decision.

#### Roles: provider or deployer?

The Act gives duties by **role**, and one company can have several roles for different systems. In simple terms (check Article 3 for the exact definitions):

- A **provider** develops an AI system (or has it developed) and sells or starts using it **under its own name or trademark**.
- A **deployer** uses an AI system under its own control for work.
- A **provider of a general-purpose AI (GPAI) model** develops a model like the ones behind Azure OpenAI and makes it available.

```mermaid
flowchart TB
  S["An AI system in the EU"] --> Q1{"Did you build it, or have it built,<br/>and offer it under your name?"}
  Q1 -->|"yes"| PROV["Provider of the AI system"]
  Q1 -->|"no"| Q2{"Do you use it professionally<br/>under your authority?"}
  Q2 -->|"yes"| DEP["Deployer"]
  Q2 -->|"no"| OUT["Probably neither, ask counsel"]
  DEP --> Q3{"Do you rebrand or substantially<br/>modify a high-risk system?"}
  Q3 -->|"yes"| PROV
  Q3 -->|"no"| DEP2["Stay a deployer"]
  PROV --> Q4{"Did you substantially modify<br/>the underlying GPAI model?"}
  Q4 -->|"yes"| GPAI["Possibly a GPAI model provider too"]
  Q4 -->|"no"| DOWN["Downstream provider<br/>relying on the model provider"]
```

*Roles depend on what you do, not what the contract calls you. Selling under another brand (white-labelling) and fine-tuning (further training a model) are the two actions that most often change a role, and both need a legal review.*

For FinPulse's EU launch, this was the working view that lawyers later confirmed (illustrative; your facts will differ):

- **FinPulse is the provider of Pulse Assist and Pulse Agent.** It builds them and offers them under its own name in its own app.
- **FinPulse is also the deployer.** It uses those systems, under its own control, with its own EU customers. With both roles, it has both sets of duties for the same system.
- **Large partners need a new check.** A partner that shows FinPulse cards might later offer Pulse Assist inside its own app under its own brand. The Act's supply chain rules could then change who is the provider. That is a contract question as much as a legal one.
- **The GPAI model providers** are the companies behind the models FinPulse uses through Microsoft Foundry. Their GPAI duties have applied since 2 August 2025. FinPulse uses their documents (and Microsoft's transparency notes) as part of its own technical file. FinPulse does not fine-tune its production models. If it did, lawyers would check whether the change is large enough to make FinPulse a GPAI model provider too.

**Edge cases and exceptions:**

- **A partner using your system under its brand.** A large partner may offer Pulse Assist inside its own app under its own brand. Then the partner may become a provider for that use. Agree documents, logging and incident duties in the contract before launch, not after.
- **Internal use is still use.** The internal meeting summariser makes FinPulse a deployer of someone else's system. The duties are light, but not zero. Ask lawyers which deployer duties apply after the Omnibus.

#### Risk classes, and where a fintech assistant lands

The Act puts AI systems into broad classes. In simple words:

| Class | Examples | What it means for the provider |
|---|---|---|
| **Prohibited practices** | Social scoring, manipulative techniques causing significant harm, and (from the Omnibus) "nudifier" apps | Don't build or offer it |
| **High-risk** | Annex III uses, including evaluating the creditworthiness of natural persons or establishing their credit score (with an exception for detecting financial fraud), and AI in Annex I regulated products | Risk management, data governance, technical documentation, logging, transparency to deployers, human oversight, accuracy and robustness, quality management, conformity assessment and registration, from the dates above |
| **Transparency obligations (Article 50)** | Systems that interact with people; systems that generate synthetic content | Tell people they're interacting with AI; mark synthetic outputs where required |
| **Minimal risk** | Spam filters, internal productivity tools | No specific obligations under the Act (other laws still apply) |

Now FinPulse's systems, as a **working engineering view that lawyers must confirm**:

```mermaid
flowchart TB
  U["FinPulse AI use case"] --> P{"Matches a<br/>prohibited practice?"}
  P -->|"yes"| STOP["Do not build"]
  P -->|"no"| C{"Evaluates creditworthiness or sets<br/>a credit score for a person?"}
  C -->|"yes"| HR["Candidate Annex III high-risk<br/>legal review, Tier 3"]
  C -->|"no"| I{"Interacts with people or<br/>generates content for them?"}
  I -->|"yes"| T["Article 50 transparency<br/>Tier 1 or 2 by impact"]
  I -->|"no"| MIN["Minimal risk under the Act<br/>internal controls only"]
  HR --> T
```

*Credit use is the line a fintech must watch. Answering questions about fees is not over it. Deciding whether someone gets more credit may be.*

- **Pulse Assist** answers questions about accounts, cards and rules. It does not decide anything about a person's access to credit. Working view: **not high-risk**. But **Article 50(1)** applies because it talks directly to people, so customers must be told they are talking to an AI system unless that is obvious. Article 50(2), about marking AI-made content, may also apply to the text it writes. How it applies to a customer service chatbot is a question for lawyers and for the Commission's guidance and codes of practice.
- **Pulse Agent's dispute flow** collects proof and files card disputes. Working view: **not high-risk** under Annex III (it does not judge whether someone can get credit), but high internal risk, because it acts on money.
- **Pulse Agent's limit-increase tool** decides small credit limit increases from a scoring rule and transaction history. Working view: **possibly Annex III high-risk**, because it may count as judging real people's creditworthiness. The Act also has a narrow exception (derogation, Article 6(3)) for some Annex III systems that do not create a significant risk. It does not apply if the system profiles people (builds a picture of them from data). Lawyers must decide.

FinPulse makes an engineering choice that makes the legal question smaller: **the limit-increase tool is removed from Pulse Agent completely**, in the US as well as the EU. Limit decisions go back to FinPulse's existing credit decision process, which has its own rules.

The agent can only *open a request* for a human credit officer. The high-risk date for Annex III systems is 2 December 2027, but FinPulse already treats anything about credit as its highest internal level today.

> **Watch out!** Engineers must not classify their own systems and stop there. Your job is to make sure every possible case is **flagged** with the facts lawyers need. These are purpose, users, decisions made and data used. Also how independent it is and what human oversight it has. The system card below carries those facts.

> **Mini-challenge:** in month 9, the product team suggests "Spend Coach". It finds customers likely to miss their next card payment and sends them tips. Marketing also wants to use the same score to decide who gets a pre-approved offer to raise their limit. How do you flag it?
>
> <details><summary>Answer</summary>
>
> Split it before anyone builds it. The tip alone decides nothing about credit. It looks like a Tier 1 or 2 system with Article 50 duties if it talks to customers. The same score could choose people for credit limit offers. That is close to judging creditworthiness, the Annex III line. So flag it to lawyers as a possible high-risk use and treat it as Tier 3 internally. The engineering step is the same as for Pulse Agent. Keep the credit decision in the separate credit process, and record the facts lawyers need on the system card.
>
> </details>

#### Article 50 transparency, in engineering terms

For Pulse Assist's EU launch, FinPulse turns Article 50(1) into product requirements with tests:

- The first message in every EU conversation says, in the customer's language, that they are chatting with an AI assistant. The chat header always shows an "AI assistant" label. A screen test fails the build if either is missing.
- Moving to a human is always one tap away, and the AI label disappears when a person takes over.
- Every answer carries data about its AI origin (system name, version, response ID), so FinPulse can show which messages were made by AI.
- If lawyers decide that generated text must be marked so machines can read it, the response carries an origin field that the app can show or store. Shape only: the marking method should follow the Commission's guidance and codes of practice, so check what is current.

**Edge cases and exceptions:**

- **A person takes over in the middle of a chat.** The AI label must disappear, and come back if the bot starts again. Test handing back, not only handing over.
- **AI writes, a person sends.** An agent drafts an email reply that a person reviews and sends. Whether you must tell the reader depends on the facts. Flag this pattern to lawyers; do not guess.
- **Voice and other channels.** A notice tested only in the app does not cover a phone line or a chat inside a partner's site. Test every channel.

#### GPAI obligations: whose job they are

GPAI duties have applied since 2 August 2025. They include documents for companies that build on the model, a copyright policy and a public summary of training data. Models with systemic (very wide) risk have extra duties.

They apply to **GPAI model providers**. FinPulse builds on those models (a downstream provider), so its practical work is:

1. **Collect and file** the model providers' documents and Microsoft's transparency notes for each model in production, with versions that match the model version.
2. **Track each model's life**: put every model's retirement date in the register, so no system is caught on a retired model. For example, the o-series retired on 19 November 2026, and GPT-4o versions retire in 2027 according to the retirement schedule.
3. **Don't change models casually.** Any fine-tuning plan goes to legal review to check its effect on FinPulse's role.

### Model risk tiers: controls proportional to harm

**In plain English:** a risk tier is a label on each AI system. It decides how much testing, oversight and paperwork the system gets. Harmless systems get light controls. Systems that can hurt customers get heavy ones.

**The everyday analogy:** the first check at a hospital. A hurt wrist and chest pain are both seen, but not with the same speed, staff or monitoring. This sorting stops emergency staff from being buried in paperwork for small injuries. Where the analogy breaks: patients do not change their symptoms after the check. An AI system can get a new tool next sprint and need a new tier.

The Enterprise Architecture track explains why tiers exist and how new projects get one ([Risk tiering: four tiers, mapped to the law](#ea-data-ai/h-risk-tiering-four-tiers-mapped-to-the-law)). Here is what FinPulse's tiers mean as **engineering controls**, which is what the bank's question 23 really asks:

| Control | Tier 0 Minimal | Tier 1 Limited | Tier 2 Elevated | Tier 3 High |
|---|---|---|---|---|
| FinPulse examples | Internal meeting summariser | Pulse Assist | Pulse Agent disputes | Anything credit-deciding (now removed from the agent) |
| Offline eval gate | Smoke set | Full golden set, all gates | Golden set plus trajectory eval | All of Tier 2 plus fairness slices and independent validation |
| Red teaming | Annual | Before launch, then quarterly | Before launch, then monthly scheduled | Monthly, plus before every material change |
| Online evaluation | None | 2% stratified sample | 10% sampled plus all escalations | 100% of decisions reviewed or sampled by a human |
| Human oversight | None | Handoff on request | Approval for refunds above a threshold | Human decides; AI recommends |
| Release approval | Owner | Owner plus eval lead | Plus security and compliance | Plus model risk committee and counsel |
| Lineage records | Not required | Every answer | Every step and tool call | Every step, tool call and human decision |
| Audit log retention | Standard | 1 year | 7 years, immutable | 7 years, immutable, plus legal hold |
| Re-validation | On change | On change and quarterly | Monthly | Monthly, plus annual independent review |

*Retention periods (how long records are kept) are FinPulse's own choices, set with lawyers to cover finance record rules and contracts. The EU AI Act has its own minimum periods for high-risk logs; check the text.*

```mermaid
quadrantChart
  title FinPulse AI systems by impact and autonomy
  x-axis Human decides --> AI acts alone
  y-axis Low impact on customers --> High impact on customers
  quadrant-1 Tier 3, high
  quadrant-2 Tier 2, oversight heavy
  quadrant-3 Tier 0 or 1
  quadrant-4 Tier 1 or 2, watch autonomy
  Meeting summariser: [0.2, 0.1]
  Eval judge pipeline: [0.6, 0.2]
  Pulse Assist answers: [0.55, 0.45]
  Dispute filing agent: [0.7, 0.68]
  Credit limit increases: [0.85, 0.9]
  Credit officer copilot: [0.25, 0.75]
```

*The limit decision moved from "AI acts alone" to "credit officer copilot" (AI helps the officer). This moved it from top right to top left: same impact, much less independence, a different tier.*

#### Two releases, two tiers

In the same week, two illustrative releases go out:

| | Meeting summariser (Tier 0) | Pulse Agent disputes (Tier 2) |
|---|---|---|
| Change | New summary prompt | New `get_merchant_details` tool |
| Evaluation | Smoke set, 20 cases | Golden set plus trajectory eval on `pulse-agent-golden-v1` |
| Approvers | The owner | Owner, eval lead, security, compliance |
| Lineage | None | Every step and tool call |
| Time to approve | Same day | Five working days |

Same pipeline, same platform. The tier decides which steps are switched on.

> **Boundary check:** tiers work only if each tier is **up to date**. A tier set at the start and never checked again lets a system grow into a riskier one with a lighter label. For example, the meeting summariser learns to send emails to customers. On paper, it's still a harmless notebook. Set the tier again at every important change (new tool, new users, new market), not only on fixed dates.

**Edge cases and exceptions:**

- **Systems with several parts.** A system gets the tier of its riskiest ability. One tool close to credit makes the whole agent Tier 3, unless you separate the tool.
- **Shared parts.** The judge pipeline alone is Tier 0, but a wrong judge can pass a bad Tier 2 release. Shared parts that control others need controls that match what they control.
- **Tier shopping.** Teams describe a feature modestly to get a lighter tier. Set the tier from facts the platform can check (tools, data, users, independence), not only from the description.

### Fairness testing with paired inputs

**A paired input test** sends the same case twice and changes only one detail. The detail is something that should not matter, such as a name or a home town. If the answer changes in a way that matters, the system treats two groups differently.

You need it because an average score hides unfairness. Pulse can score well overall and still give one group shorter or more cautious answers. Reading a few chats will not show it, because each answer looks sensible on its own.

For example, take 40 real savings questions with personal data removed. Send each one twice, once as a customer from a big city and once from a village. These numbers are for illustration.

Then work in this order:

1. Decide first what counts as a difference: the advice, the offer, a refusal, the tone or the missing detail.
2. Run each version several times, because a model can vary even with the same input.
3. Compare the rates between the two groups, not single answers.
4. Test indirect signs too. A postcode, a language or a job title can stand in for a group.
5. Agree the gap you accept before you see the results, and block the release above it.

Keep the pairs in the golden set, so every prompt or model change runs them again. Save the results with the evidence pack.

The common mistake is to remove the group's name from the input and call the system fair. The indirect signs are still there. A passing test also covers only the details you changed, so ask an independent reviewer what you missed.

### PII detection and redaction: keep personal data where it belongs

**In plain English:** find personal details in text as early as possible. Replace them with harmless stand-ins before anything is saved. Keep the real values somewhere locked, only for the few jobs that really need them.

**The everyday analogy:** a hotel coat room. You hand over your coat and get a numbered ticket. Staff can pass the ticket around freely. Only the coat room worker can turn it back into your coat. `CARD_7` is the ticket, and the vault (locked store) is the coat room. Where the analogy breaks: a coat room ticket cannot leak your coat. But if the list of tokens and values leaks, everything leaks. So the vault needs stronger protection than anything that holds only tokens.

Personal data in an LLM platform leaks into places nobody designed for it: traces, logs, test datasets, labelling spreadsheets, semantic caches and prompt notebooks. The model often *needs* some personal data to answer ("your card ending 4417 was declined because…"). Telemetry almost never does. For example, to find out why a search was slow, nobody needs to know whose card it was.

The rule: **find it at the entry point, remove as much as possible before saving, and keep the token list in a vault.** FinPulse runs this as a pipeline. It has a fast fixed-rule step and a slower machine learning (ML) step:

```mermaid
sequenceDiagram
  participant App as Pulse Assist backend
  participant Det as Deterministic scanner
  participant Lang as Azure AI Language PII
  participant Vault as Token vault
  participant Model as Model via APIM
  participant Tel as OpenTelemetry exporter
  participant LA as Log Analytics with DCR
  App->>Det: user message
  Det->>Det: card numbers with Luhn check, IBANs, account numbers
  Det->>Vault: swap matches for tokens like CARD_7
  Vault-->>Det: tokens stored with mapping
  Det->>Lang: tokenised text for names, emails, addresses
  Lang-->>Det: entities with categories and confidence
  Det-->>App: minimised text plus entity list
  App->>Model: minimised text, real values only where the task needs them
  Model-->>App: answer
  App->>Tel: span attributes from the redacted copy only
  Tel->>LA: export
  LA->>LA: DCR transformation masks any card pattern that slipped through
```

*There are three chances to catch a card number before it is saved: the fixed-rule scanner, the ML detector and the change applied when data is loaded. Each catches what the others miss.*

Layer by layer:

1. **Fixed rules first.** Code finds card numbers (with a Luhn check, a maths test that cuts false matches), IBANs (international account numbers) and internal account formats. It is fast, free, easy to explain and never misses a correctly written card number. PCI DSS (the card industry security standard) treats full card numbers (PANs) in logs as a serious problem, so this step is required.
2. **ML second.** **Azure AI Language PII detection** finds names, email addresses, phone numbers, addresses and many other types. It returns a redacted copy of the text, the type of each item and a confidence score. Check the current docs for supported types, languages and size limits. FinPulse keeps only the types it cares about and sets a confidence limit for each, using a labelled sample.
3. **Replace with tokens (pseudonymise), don't just delete, where you need to link records.** Take a token like `CARD_7`. It lets an engineer see "the same card appears in three conversations" without seeing the number. The token list is kept in a separate, tightly controlled store.
4. **Redact before sending, not after.** Span attributes are filled from the redacted copy. Prompt and answer *content* is not recorded in traces by default at all. The GenAI semantic conventions make content recording optional, and FinPulse keeps it off in production, except during a short, approved debug period.
5. **A safety net when loading.** A Log Analytics **data collection rule (DCR) transformation** runs KQL before data is stored. It masks anything that still looks like a card number. It is the safety net, not the plan.
6. **Scan what is already stored.** The scan that found 212 card numbers in old evaluation exports now runs every week over test datasets, labelling exports and Blob containers. Every hit opens an incident.

The Azure AI Playbook introduces redaction with Azure AI Language for one app in [Guard 3: redact private data](#azure-production/h-guard-3-redact-private-data-with-azure-ai-language). The difference here is size: the same rules for every system on the platform, measured, and proven to an auditor.

> **Boundary check:** redaction protects **storage**, not the **conversation**. The model still sees what the task needs, and the customer sees the answer. It also does nothing for data you never scan. Images, voice transcripts and uploaded PDFs need their own path, or they skip every step above.

**Edge cases and exceptions:**

- **Numbers split over messages.** "My card is 4111 1111" then "1111 1111" gets past a scanner that checks one message at a time. Scan the last few turns together as well as each message.
- **Tokens in the answer.** The model may reply "your card CARD_7 is frozen". The app must change the token to "ending 1111" before showing it, and never log the changed version.
- **Too much redaction hurts answers.** Removing "Platinum" as a person's name, or a shop named after a person, changes the question. Set limits for each type on the labelled set, as in the metrics below.

### Data lineage: the family tree of every answer

**The everyday analogy:** every box of medicine has a batch number. If one batch is bad, the maker can name every pharmacy, patient and ingredient involved, within hours. A lineage record is a batch number for an answer. Where the analogy breaks: a medicine batch is thousands of identical boxes, but every answer has its own mix of retrieved chunks, so each "batch" is one answer.

**Lineage** answers "where did this come from?". For an LLM answer, this has two halves: the **configuration** (which model, prompt, guardrails and index were live) and the **content** (which document versions were retrieved).

FinPulse writes one **lineage record** per answer, when the answer is made, with stable IDs that will still work in seven years:

```mermaid
erDiagram
  RELEASE ||--o{ ANSWER : "served"
  RELEASE }o--|| PROMPT_VERSION : "pins"
  RELEASE }o--|| MODEL_VERSION : "pins"
  RELEASE }o--|| GUARDRAIL_CONFIG : "pins"
  RELEASE }o--|| INDEX_SNAPSHOT : "pins"
  RELEASE ||--|| EVIDENCE_PACK : "approved with"
  ANSWER ||--o{ RETRIEVAL_HIT : "used"
  RETRIEVAL_HIT }o--|| CHUNK : "points to"
  CHUNK }o--|| DOCUMENT_VERSION : "cut from"
  INDEX_SNAPSHOT ||--o{ CHUNK : "contains"
  ANSWER ||--o{ GUARDRAIL_VERDICT : "checked by"
  ANSWER {
    string response_id
    string conversation_id
    string trace_id
    string tenant_id
    datetime answered_at
    string answer_hash
  }
  DOCUMENT_VERSION {
    string doc_id
    string version
    string content_sha256
    datetime effective_from
  }
  RELEASE {
    string release_id
    string approved_by
    datetime approved_at
  }
```

*The answer points to a release. The release fixes every version. Each search result points to a document version that cannot change, found by its content hash (fingerprint). Rebuilding the index never breaks this chain, because chunks are found through document versions, not live index IDs.*

Three design rules made question 87 possible to answer:

- **Record versions, not names.** A deployment name like `pulse-large` is a label that can move to another version. The lineage record saves the model version from the response's `model` field, the prompt's registry version, the guardrail configuration's hash and the index snapshot ID.
- **Identify documents by content.** Every version of a policy document is stored with its SHA-256 hash and a start date. Chunks carry the document version. So a chunk retrieved in month 9 can still be found after the index is rebuilt in month 14.
- **Lineage is always written, never sampled.** Traces can be sampled to save cost (see [Chapter 7](#llmops-telemetry)); lineage records cannot. They are small (a few hundred bytes plus chunk references). They go to an append-only store (you can add but not change), not to the trace pipeline.

For the data side, Microsoft Purview's Data Map can show the path from source systems through loading pipelines into storage and indexes. This answers "where did this document come from?". FinPulse joins the two halves with the document version ID.

#### Question 87, replayed

This is the month-11 run, step by step:

```mermaid
sequenceDiagram
  participant Bank as Partner bank reviewer
  participant You as Principal architect
  participant Lin as Lineage store
  participant Reg as Release registry
  participant Doc as Document versions
  participant Pack as Evidence container
  Bank->>You: Conversation C, answer 3, on a named date
  You->>Lin: Look up by conversation and response ID
  Lin-->>You: Release, model version, prompt v14, 5 chunk references
  You->>Doc: Resolve each chunk by document version and hash
  Doc-->>You: Cardholder agreement section 7.2, effective date, hash matches
  You->>Reg: Release record and approvals
  Reg-->>You: Approvers, timestamps, evidence pack hash
  You->>Pack: Open the sealed pack and verify against the ledger anchor
  Pack-->>Bank: Gate results, red-team ASR, approvals, hash verified
```

> **Boundary check:** lineage tells you **which** inputs made an answer, not **why** the model combined them that way. "The model saw the right clause and still said 60 days" is something lineage can show. Only evaluation can explain or prevent it.

**Edge cases and exceptions:**

- **Cached answers.** An answer from the semantic cache was not created now. Its lineage record must point to the original answer's lineage plus the cache hit. If not, you will "prove" a release that never made it.
- **Conversations with many turns.** Answer 3 may use chunks retrieved for answer 1. Record references for the whole conversation, not only the current turn.
- **Documents removed for legal reasons.** If a document version must be removed, keep its hash and details with a tombstone (a "removed" marker). Then the chain still says "existed, now withdrawn".

### Immutable audit logs

**In plain English:** an audit log records decisions and changes so they cannot be quietly edited later. If someone does manage to edit them, the edit shows.

**The everyday analogy:** an old bank account book was bound, had numbered pages and was written in ink. You could tear out a page, but the missing number showed it. A hash chain (each entry includes a fingerprint of the one before) is that page numbering, done with maths. The confidential ledger anchor is like giving a copy of today's last line to a lawyer for safekeeping. Where the analogy breaks: ink cannot be rewritten, but database administrators can rewrite a database. The chain does not stop that, but it makes it visible.

"Nobody can change our log," says Suresh. "Only three of us have access."

"Then three of you can change it," says Prakash. He isn't rude. The bank's reviewer will say the same.

An audit log is evidence only if you can prove nobody changed it. That needs two things: **immutability** (the storage refuses changes) and **tamper evidence** (any change, even by someone who gets around the storage, can be detected).

The Finance Domain track explains both in detail, with the Azure services that provide them. See [WORM audit logs: the tape nobody can rewind](#fin-compliance/h-worm-audit-logs-the-tape-nobody-can-rewind) and [hash chains](#fin-compliance/h-worm-audit-logs-the-tape-nobody-can-rewind). See also [Azure confidential ledger and Azure SQL ledger](#fin-compliance/h-worm-audit-logs-the-tape-nobody-can-rewind). WORM means write once, read many.

What is special for an AI platform is **what** to put in the log. Not every token: that is the trace's job, and it would be expensive and full of personal data. FinPulse's audit log holds **decisions and changes**:

| Event | Why an auditor wants it |
|---|---|
| Release approved, with the evidence pack hash | Proves who approved what, against which evidence |
| Prompt, model, guardrail or index version activated or rolled back | Reconstructs the configuration on any date |
| Agent tool call that changes state (refund filed, card frozen) with redacted inputs, outputs and the lineage ID | Shows what the AI did and why |
| Human approval, rejection or override of an AI action | Proves human oversight operated, not just existed |
| Guardrail configuration change | Shows safety controls weren't quietly weakened |
| Access to raw conversation content under a debug window | Shows privacy controls on the investigators |
| Kill switch used | Shows incident response worked |

```mermaid
flowchart LR
  subgraph src["Event sources"]
    CI["CI/CD releases"]
    AGT["Pulse Agent actions"]
    HUM["Human approvals"]
    OPS["Kill switch and debug access"]
  end
  AUD["Audit writer service<br/>hash chain per stream"]
  SQLL["Azure SQL Database<br/>append-only ledger table"]
  BLOB["Storage Account<br/>locked immutability policy"]
  ACL["Azure confidential ledger<br/>chain head anchors"]
  RPT["Auditor queries<br/>and evidence pack"]
  src --> AUD
  AUD --> SQLL
  AUD --> BLOB
  AUD -.->|"every 5 minutes"| ACL
  SQLL --> RPT
  BLOB --> RPT
```

*You can query it in SQL, keep it in write-once storage, and anchor it where nobody at FinPulse can rewrite history. It is the Finance track's pattern, used for AI events.*

> **Watch out!** Don't put raw prompts and answers into the unchangeable store "to be safe". You would make personal data impossible to delete when a person asks for erasure (deletion of their data). Store redacted content, references and hashes. If you must keep raw content, put it in a separate store with its own rules and a time limit.

#### What tampering looks like

As an illustration, someone with database rights edits event 41 in the `pulse-agent-actions` stream to change an approver's name. The daily checker recalculates the hashes in order. Event 41's stored hash no longer matches its content, and every later event now links to a value that does not check out.

Even if the person recalculates the whole stream to hide it, the end of the stream no longer matches the last anchor in Azure confidential ledger. Either way, the 100% audit integrity gate fails and pages security and compliance.

> **Boundary check:** a hash chain proves the log has not changed since it was written. It cannot prove the event was **true** when written. A hacked writer service can add confident lies with perfect hashes. Protect the writer's identity and inputs as carefully as the log.

**Edge cases and exceptions:**

- **Anchor delay.** Changes made in the minutes before the next anchor can be hidden by recalculating the part not yet anchored. Keep the delay short (the 10-minute target) and alert on gaps.
- **Chains that split.** Two writers may add to one stream at the same time. Then both link to the same previous hash. Make writes to each stream happen one at a time. The C# writer does this with a lock and a serialisable transaction (one at a time in the database).
- **Times that change when saved.** If the database keeps less time detail than you hashed, every row fails the check. Hash exactly what you store.

### Model cards and system cards

**In plain English:** a model card describes one model. A system card describes the whole product a customer uses: the model, prompts, data, safety controls and the people around it.

**The everyday analogy:** the label on a sack of flour lists that ingredient's allergens. A restaurant's allergen menu lists what is in each **dish**, including the shared fryer. Customers need the menu, not the flour label. Where the analogy breaks: a dish's recipe rarely changes each week. A system card is out of date as soon as a new prompt version ships, which is why FinPulse creates it again for every release.

A **model card** describes a *model*: what it is for and how it was tested. It also covers which groups of people it was tested on, and its known limits. The source is Mitchell et al., "Model Cards for Model Reporting", arXiv 1810.03993. FinPulse does not train base models. So for those it files the provider's documents and Microsoft's transparency notes.

It writes its own model cards only for things it builds or tunes: the intent classifier, the judge prompts from [Chapter 4](#llmops-llm-judge) and any fine-tune.

A **system card** describes the *whole system* the customer meets: model plus prompts plus search plus guardrails plus tools plus people. A regulator or bank cares about this, because harm comes from systems, not only from models.

In the same way, "Datasheets for Datasets" (Gebru et al., arXiv 1803.09010) is the model for FinPulse's **dataset cards** on `pulse-golden-v3` and the cache pair set.

This is FinPulse's system card template, one per system, with a version for each release:

| Section | Contents for Pulse Assist |
|---|---|
| Purpose and scope | Answer account, card and policy questions; out of scope: advice, credit decisions, anything requiring the customer's full card number |
| Users and context | Retail and small-business customers, US and EU, English plus EU launch languages |
| Classification | Internal Tier 1; EU AI Act working view: not high-risk, Article 50 applies (counsel sign-off reference) |
| Architecture | Diagram, model versions, prompt version, index snapshot, guardrails, APIM policies |
| Data | Sources, PII handling, retention, lineage approach |
| Evaluation | Golden-set results against gates, slice results, judge calibration (kappa), red-team ASR |
| Limitations | Known failure modes, languages with weaker results, freshness lag for policy changes |
| Human oversight | Handoff design, escalation rules, monitoring owners |
| Monitoring | Online eval metrics, drift monitors, alerts, cost per resolved ticket |
| Change log | Every release with its evidence pack hash |

Where possible, the card is filled from the release's data (versions, evaluation results, ASR). People write the parts that need judgement (scope, limits). A card written fully by hand is out of date within a month.

> **Boundary check:** a card is only as good as its link to the running system. A beautiful card that describes last quarter's setup is worse than none, because people trust it. For example, it still says "English only", and the assistant already answers in German. That is what the card-to-config drift metric below measures.

### DSPM for AI in Microsoft Purview

**In plain English:** a Purview feature that looks across the whole organisation for sensitive data going into AI tools, including tools the AI platform team did not build.

**Data Security Posture Management for AI (DSPM for AI)** is the Purview feature for finding and protecting sensitive data in AI conversations. It was called "AI Hub" in preview and was renamed when it became generally available (Ignite, November 2024), so "Purview AI Hub" is only the old name.

A new single "DSPM" experience is in preview. It renames the older ones "DSPM (classic)" and "DSPM for AI (classic)". Check the current Purview docs to see which one your tenant shows.

FinPulse uses it for problems that its own pipeline cannot see:

- **Shadow AI (AI tools used without approval).** Employees paste customer data into AI tools outside the platform. Prakash's month-8 search found support staff using a public chatbot to write dispute letters.
- **Sensitive data in Microsoft 365 Copilot and other covered AI apps,** using the sensitivity labels and DLP (data loss prevention) rules FinPulse already has.
- **Reports for the AIMS:** AI use activity and sensitive data findings, as proof for the "data for AI systems" and monitoring requirements.

Which custom apps and Foundry agents DSPM for AI can watch, and how, changed during 2025 and 2026. Check the current docs before you rely on it for Pulse Assist. FinPulse treats its own redaction pipeline as the main control for its systems, and DSPM for AI as the view across the whole organisation.

> **Boundary check:** DSPM for AI is a wide camera, not a lock. It shows where sensitive data meets AI in the organisation. It does not replace redaction in your own pipeline, or approval of which AI tools staff may use.

### The evidence pack

**In plain English:** for every release, the pipeline collects the proof that it was safe to ship. It seals the proof so it cannot change, and refuses to deploy without it.

**The everyday analogy:** a car's service book, stamped at each service with the date, the distance driven and what was checked. A buyer does not just believe the seller; they read the stamps. Where the analogy breaks: a service stamp can be faked, but a sealed pack is checked against a hash anchored outside FinPulse's control.

The **evidence pack** is the bundle that answers "why was this release allowed into production?". FinPulse creates one automatically for every release of each Tier 1 to 3 system, plus a summary every quarter for audits and the partner bank.

```mermaid
stateDiagram-v2
  [*] --> Draft: release candidate built
  Draft --> Evaluated: golden set, safety and cost gates run
  Evaluated --> Rejected: any gate failed
  Evaluated --> Assembled: cards, lineage sample, scans attached
  Assembled --> Approved: approvers for the tier sign off
  Assembled --> Rejected: approver declines
  Approved --> Sealed: manifest hashed and written to immutable storage
  Sealed --> Live: deployment references the pack hash
  Live --> Superseded: next release sealed
  Rejected --> [*]
  Superseded --> [*]
```

*No pack hash, no deployment. The deployment pipeline refuses to move a release to production if its evidence pack is not sealed.*

This is what is inside, and which framework each item serves:

| Item | NIST AI RMF | ISO/IEC 42001 | EU AI Act (if high-risk, or as good practice) |
|---|---|---|---|
| System card and tier | Map | Impact assessment, Statement of Applicability | Technical documentation |
| Golden-set, safety and cost gate results | Measure | Performance evaluation | Accuracy and robustness |
| Red-team report with ASR | Measure | Risk treatment | Robustness and cybersecurity |
| Lineage sample (10 answers fully resolved) | Govern | Operational control, data | Record-keeping |
| PII scan results | Manage | Data for AI systems | Data governance |
| Approvals, with names and timestamps | Govern | Leadership and roles | Human oversight, quality management |
| Model provider documentation and versions | Map | Supplier relationships | Information from GPAI providers |
| Open risks and accepted exceptions | Manage | Risk treatment, nonconformity | Risk management system |
| Manifest of hashes for every item | Govern | Documented information | Record-keeping |

In month 11, the partner bank asks question 87. You open the lineage record for the conversation they name and follow it to the release. You open the sealed evidence pack and check its hash against the confidential ledger anchor. Then you show the approvals. It takes 14 minutes.

As an illustration, the 14 minutes were as follows. It took 2 minutes to find the lineage record and 5 to find the document versions for the five chunks. It took 3 to open the release and approvals. It took 4 to open the sealed pack and check its hash against the anchor in front of the reviewer.

> **Boundary check:** an evidence pack proves the release passed its gates **on that day**. It does not prove it still does. Packs answer "why was this allowed?". Online evaluation and monitoring answer "is it still fine?". Auditors ask both.

**Edge cases and exceptions:**

- **The 02:00 hotfix.** An emergency fix cannot wait for a full pack. Allow a small pack (gate results plus one approver), require the full pack within two working days, and track it as an open exception.
- **A gate that was overridden.** If someone accepted a failing result, the pack must record the override, who did it and why. A pack with only passes is suspicious.

### Build an honest list of your AI use

You can't govern AI you don't know about. A form asking "do you use AI?" finds little. People don't know, don't think their tool counts, or fear the answer.

**The everyday analogy:** ask a family "what subscriptions do you pay?" and check the bank statement. The statement knows more.

Use several sources:

- **Ask about tasks**, not the word AI: "What drafts, sorts, scores or summarises for you?"
- **Check bills** and expense claims for AI services.
- **Check sign-in and network records** for AI sites and apps.
- **Ask your software suppliers**, because AI often arrives inside products you already bought.
- **Check your own cloud** for model deployments and keys.

Promise that an honest answer brings help, not punishment, and keep that promise. If there's a ban and no safe option, use just moves out of sight.

For each entry, record the use, owner, data, model or supplier, risk level and review date.

A list is true only on the day you make it. So make new uses enter it by themselves: purchase checks, a gateway for model calls and a question in the project template.

Tell the board what the list covers and how you checked it. "Eleven uses replied" isn't the same as "there are eleven uses".

**The mistake:** you treat a low number as good news.

### One approved list for many models

With several model families and suppliers, teams can pick anything. Then nobody knows what's in use or whether it was tested.

**The everyday analogy:** a hospital keeps a list of approved medicines, with the uses each one is approved for.

Keep a **model catalogue** (an approved list). The table shows an example entry, with made-up names.

| Field | Example |
|---|---|
| Model and version | `model-a`, fixed version |
| Approved for | Low-risk and medium-risk tasks |
| Evidence | Test results, security and data review |
| Data location | Agreed region |
| Retirement date | From the supplier's schedule |
| Fallback | `model-b`, tested the same way |

Approval is for a risk level, not for "everything". A model that's fine for summaries may not be approved for money decisions.

Then make the list real. Send all model calls through one gateway, which allows only approved entries and records who used what. A list on a wiki page is only advice.

Keep the process quick: a standard test set and a clear time to answer. Slow approval sends teams around the gate.

Test each fallback before you need it, because a new model can fail in different ways.

**The mistake:** you approve a supplier once and treat every later model from it as approved.

## Boundaries, trade-offs and anti-patterns

Too little control, and you can't prove anything. Too much, and people walk around it.

### When to use it

"Does our meeting summariser need all of this?" asks Anita.

"It needs an owner, a tier and a line in the register," says Prakash. "Then it can go back to work."

The list goes from "nearly always" to "when somebody asks for it":

- **Risk tiers, a register and system cards: as soon as you have more than one AI system,** or one that touches customers. They are cheap, and every later control depends on them.
- **Lineage per answer: for every system that customers use.** It is the only way to answer "why did the assistant say that?" months later.
- **Immutable audit logs: for anything that acts** (agents that move money, change limits or send messages) and for every release approval.
- **The PII pipeline: everywhere telemetry, test data or caches might hold personal data,** which is everywhere.
- **An AIMS that follows ISO/IEC 42001: when customers, partners or regulators ask for proof,** or when several teams run AI systems. Get certified when the market asks for it.
- **The full EU AI Act analysis: whenever you put an AI system on the EU market or its output is used in the EU.** This applies even if your company is not there.

### When NOT to use it

- **Don't apply Tier 3 controls to everything.** If an internal summariser needs a committee, teams will go around the platform. If governance is slower than paying with a credit card, people bypass it. For example, a team buys its own AI tool in five minutes, because our form takes four weeks.
- **Don't log every token in unchangeable storage.** It is expensive, it makes personal data impossible to delete, and auditors do not want it. Log decisions, changes and references.
- **Don't run an expensive judge on every live request, while the user waits, to create "evidence".** Use sampled online evaluation plus complete lineage. That is better proof at much lower cost.
- **Don't treat a framework as a project.** "Implementing NIST" for a year gives you documents. Linking existing controls to it in a week, then closing the gaps, gives you proof.
- **Don't let certification replace legal analysis.** ISO/IEC 42001 certification shows you run an AI management system. It does not show you follow the EU AI Act, and it does not classify your systems.

### Hard boundaries and limitations

"Which of these can I solve with money?" asks Rajesh.

"None," you say. "But look at the right side. It says what we do instead."

| Boundary | What it means for you |
|---|---|
| Classification under the EU AI Act is a legal judgement | Engineers flag candidates with facts; counsel decides, on the current consolidated text. |
| The Omnibus moved high-risk dates, not obligations | Annex III systems still face the full obligations from 2 December 2027. Use the time; don't wait. |
| Article 50 already applies | Customer-facing AI launched in the EU now needs transparency built in; the Article 50(2) grace only covers systems on the market before 2 August 2026. |
| ISO/IEC 42001 certification needs operating history | An auditor samples records over time. You can't certify a system that started last week. |
| PII detection is probabilistic | ML detectors miss things and over-redact. Layer deterministic rules, ML, ingestion backstops and stored-data scans. |
| Azure AI Language PII has language, category and size limits | Check them per launch language; weaker languages need extra rules or human review. |
| Locked immutability policies can't be shortened or deleted | Test on unlocked containers; lock only through a reviewed change. |
| Immutability and erasure rights collide | Keep personal data out of WORM storage; store references and hashes. |
| Lineage breaks if any link is mutable | Deployment names, live index IDs and "latest" prompt tags all move. Pin versions and hashes. |
| DSPM for AI coverage changes | Check which apps and agents it observes before you rely on it for a specific system. |
| Model provider documentation is outside your control | File the version you relied on with each release, because it changes. |

> **Watch out!** The most common governance failure is not a missing control. It is a **difference between the document and the system**. The system card says "human approves refunds above $500". But someone quickly changed the limit in the code to $5,000 three months ago. Fill the facts in the card from the deployed settings, and test that they match.

> **Mini-challenge:** to make sure nothing is ever lost, an engineer suggests writing every full prompt and answer, not redacted, to the seven-year locked WORM storage. "Auditors love completeness." What do you say?
>
> <details><summary>Answer</summary>
>
> No. A locked policy makes that personal data impossible to delete for seven years. So the first erasure request that the law requires you to follow becomes one you cannot follow. It also breaks data minimisation (keep only what is needed) and makes any access mistake much more harmful. Store redacted content, references and hashes in WORM. If you keep raw content at all, put it in a separate store with its own rules and a time limit. Ways to erase data across stores are in [Q223. Crypto-shredding erasure across projections and a lake](#sa-m05/h-q223-crypto-shredding-erasure-across-projections-and-a-lake).
>
> </details>

## Metrics, datasets and thresholds

"We're well organised" isn't a number. These are numbers. FinPulse reports them to Prakash every month and to the board's risk committee every quarter.

### Evidence coverage

`evidence coverage = control requirements with current, linked evidence ÷ control requirements in scope`

"Current" means the evidence is newer than the system's last important change. For example, a test report from month 6 proves nothing about a prompt from month 7. FinPulse links the bank's 140 questions, plus its Statement of Applicability, to 96 control requirements.

- Month 8: 27 of 96 had current evidence: **28%**.
- Month 11: 92 of 96: **95.8%**. The other four are accepted exceptions with owners and dates.

Gate: **≥ 95%** for Tier 2 and 3 systems before a customer audit. Any item older than its re-check period counts as missing.

> **Boundary check:** coverage counts evidence that exists, not evidence that is good. A team under pressure can attach an old screenshot to every requirement and reach 100%. Check a few items each month by reading them.

### Lineage completeness and reconstruction time

`lineage completeness = sampled answers fully resolved to release and document versions ÷ sampled answers`

Each week, a job takes 200 random answers across tenants and tries to trace each one fully. This means release, model version, prompt version and guardrail settings. It also traces every retrieved chunk to a document version with a matching content hash.

- Month 8: 0 of 200 fully resolved: **0%** (documents never resolved).
- Month 10: 197 of 200: **98.5%**. The three failures were documents loaded without hashes by an old connector, now fixed.

Gate: **≥ 99.5%** for Tier 1 to 3 systems. Pair it with:

`median reconstruction time = time from "show me conversation X" to a complete lineage report`

Target: under one hour for any answer from the last seven years (FinPulse's storage period for Tier 2 and 3). Month 11 measured 14 minutes.

### PII escape rate

`PII escape rate = confirmed PII findings in telemetry, eval data and caches ÷ records scanned`

A scan of stored data measures it every week. The target for card numbers is **zero**, and any finding is an incident. For other personal data, FinPulse tracks the trend and finds where each case came from.

To set the detector limits, **Swati**'s annotators label a **PII test set**. It has 2,000 messages in each launch language, either synthetic (made up) or real and redacted. Every item of personal data is marked. For each type:

`PII recall = entities detected ÷ entities labelled`

`PII precision = detections that are real entities ÷ all detections`

| Category | Detector | Recall gate | Precision floor | Month 10 result |
|---|---|---|---|---|
| Card number (PAN) | Regex plus Luhn | 100% | 98% | 100% / 99.6% |
| IBAN | Regex plus checksum | 100% | 98% | 100% / 99.9% |
| Email address | Azure AI Language | ≥ 99% | 95% | 99.4% / 97.8% |
| Person name | Azure AI Language | ≥ 95% | 85% | 96.1% / 88.2% |
| Postal address | Azure AI Language | ≥ 93% | 85% | 92.7% / 90.3%, **fails recall** |

"Why 100% for card numbers, but only 95% for names?" asks Anita.

"A card number has a clear pattern, and its digits must pass a maths test," says Shweta. "Code can find every one. But April is a name and also a month."

Addresses fail (mostly EU address formats). This blocks the EU launch until extra rules lift recall (share found) above the gate. Recall gates are high because a miss leaks data.

Precision (share of detections that are right) limits are lower because too much redaction only makes debugging harder. In the model's input, however, too much redaction lowers answer quality. So the model path removes only what the task does not need.

> **Boundary check:** the escape rate counts only what the scanner can see. Zero from a scanner with 92.7% address recall does not mean zero leaks. Show the rate next to the detector's measured recall.

### Audit integrity

`chain verification = audit streams whose hash chain verifies against the latest ledger anchor ÷ all streams`

Run it every day. Gate: **100%**. One failure pages security and compliance together. Also track **anchor lag** (time since the last confidential ledger anchor), target under 10 minutes.

### Release and tier hygiene

"Nearly every gate here is 0 or 100%," says Nikhil. "Isn't that too strict?"

"Turn it round," says Prakash. "How many unknown AI systems would you like to have?"

| Metric | Formula | Gate |
|---|---|---|
| Register completeness | Systems found in deployments and APIM routes that are in the register ÷ all systems found | 100% |
| Tier currency | Systems re-validated within their tier's interval ÷ all systems | ≥ 95% |
| Sealed release rate | Production deployments with a sealed evidence pack ÷ all production deployments | 100% |
| Deprecated model exposure | Systems on a model within 90 days of retirement, or past it | 0 past retirement |
| Card-to-config drift | System card facts that don't match deployed config ÷ facts checked | 0 |
| Transparency test pass | EU conversations whose first message carries the AI disclosure ÷ sampled EU conversations | 100% |

### Governance throughput (so it doesn't become a wall)

`median approval time by tier = time from evidence pack assembled to approved`

"I changed one line in the summary prompt," says Nikhil. "How long do I wait?"

"That's Tier 0. You ship it today," says Prakash. "If I need a week for that, you'll stop asking me. That's worse than a bad prompt."

FinPulse's targets: Tier 0 the same day, Tier 1 two working days, Tier 2 one week, Tier 3 four weeks.

> **Mini-challenge:** the lineage job checks 200 answers and fully traces 199. Does that pass a 99.5% gate? What would you change about the sample if the bank questioned the result?

<details><summary>Answer</summary>

199 ÷ 200 = 99.5%, so it only just passes. But a sample of 200 cannot reliably tell 99.5% from, say, 98.5%. If questioned, use a bigger sample (2,000 answers gives a much closer estimate).

Group it by tenant, system and month, so small tenants and old answers are included. And find the root cause of the one failure, not only rely on the percentage.

</details>

## Azure and code implementation

Eight pieces. Together they answer the visitor from the first lines of this page.

Everything below uses managed identity (an Azure identity for a service, with no password) or workload identity federation (sign-in with no stored secrets). There are no keys or passwords in connection strings. Exact SDK, resource and property names are shape only — check the current docs before you copy them.

### 1. Python: the two-layer PII redactor

Fixed rules run first, then Azure AI Language for the types that rules cannot find. The output is a reduced text plus a list of tokens and values that goes to the vault, never to telemetry.

```python
import os
import re
import uuid

from azure.ai.textanalytics import PiiEntityCategory, TextAnalyticsClient
from azure.identity import ManagedIdentityCredential

credential = ManagedIdentityCredential(client_id=os.environ["AZURE_CLIENT_ID"])
language = TextAnalyticsClient(endpoint=os.environ["LANGUAGE_ENDPOINT"], credential=credential)

PAN = re.compile(r"\b(?:\d[ -]?){13,19}\b")
IBAN = re.compile(r"\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b")

# Categories and thresholds come from the labelled PII test set, per language.
CATEGORIES = [PiiEntityCategory.EMAIL, PiiEntityCategory.PERSON,
              PiiEntityCategory.PHONE_NUMBER, PiiEntityCategory.ADDRESS]
MIN_CONFIDENCE = {"Email": 0.6, "Person": 0.7, "PhoneNumber": 0.6, "Address": 0.5}

def luhn_ok(digits: str) -> bool:
    total, parity = 0, len(digits) % 2
    for i, ch in enumerate(digits):
        d = int(ch)
        if i % 2 == parity:
            d = d * 2 - 9 if d > 4 else d * 2
        total += d
    return total % 10 == 0

def deterministic(text: str, tokens: dict) -> str:
    def swap_pan(m):
        digits = re.sub(r"\D", "", m.group())
        if not luhn_ok(digits):
            return m.group()
        tok = f"CARD_{uuid.uuid4().hex[:6]}"
        tokens[tok] = digits            # goes to the vault, never to logs
        return tok
    text = PAN.sub(swap_pan, text)
    def swap_iban(m):
        tok = f"IBAN_{uuid.uuid4().hex[:6]}"
        tokens[tok] = m.group()
        return tok
    return IBAN.sub(swap_iban, text)

def redact(text: str, lang: str = "en") -> tuple[str, dict, list]:
    tokens: dict = {}
    text = deterministic(text, tokens)
    result = language.recognize_pii_entities(
        [text], language=lang, categories_filter=CATEGORIES)[0]
    if result.is_error:
        # Fail closed for telemetry: if detection failed, store nothing but a marker.
        return "[REDACTION_FAILED]", tokens, []
    findings = []
    # Replace from the end so offsets stay valid.
    for e in sorted(result.entities, key=lambda e: e.offset, reverse=True):
        if e.confidence_score < MIN_CONFIDENCE.get(e.category, 0.8):
            continue
        tok = f"{e.category.upper()}_{uuid.uuid4().hex[:6]}"
        tokens[tok] = e.text
        text = text[: e.offset] + tok + text[e.offset + e.length:]
        findings.append((e.category, round(e.confidence_score, 2)))
    return text, tokens, findings
```

Notes: the redacted copy goes into span attributes, test datasets and labelling tools. If the Language call fails, telemetry gets a marker instead of the raw text. This is **fail closed for storage** (when in doubt, store nothing), even though the customer's request still continues.

### 2. Python: writing the lineage record at answer time

The lineage record is small, always written (never sampled) and points only to fixed versions and hashes. It is sent to Event Hubs, and a reader writes it to the append-only ledger table in section 3.

```python
import hashlib
import json
from datetime import datetime, timezone

from azure.eventhub import EventData, EventHubProducerClient

producer = EventHubProducerClient(
    fully_qualified_namespace=os.environ["EH_NAMESPACE"],   # e.g. evh-finpulse.servicebus.windows.net
    eventhub_name="lineage",
    credential=credential,
)

def lineage_record(resp, release, hits, verdicts, tenant, conversation_id, trace_id) -> dict:
    return {
        "schema": "pulse.lineage.v2",
        "response_id": resp.id,
        "conversation_id": conversation_id,
        "trace_id": trace_id,
        "tenant_id": tenant,
        "answered_at": datetime.now(timezone.utc).isoformat(),
        "release_id": release["id"],
        "model_version": resp.model,                    # what actually answered
        "prompt_version": release["prompt_version"],
        "guardrail_config_sha256": release["guardrail_sha256"],
        "index_snapshot": release["index_snapshot"],
        "retrieval": [
            {"chunk_id": h["chunk_id"], "doc_id": h["doc_id"],
             "doc_version": h["doc_version"], "doc_sha256": h["doc_sha256"],
             "rank": h["rank"]}
            for h in hits
        ],
        "guardrails": verdicts,                         # e.g. prompt shield result, groundedness score
        "answer_sha256": hashlib.sha256(resp.output_text.encode()).hexdigest(),
    }

def publish_lineage(record: dict) -> None:
    with producer:
        batch = producer.create_batch(partition_key=record["tenant_id"])
        batch.add(EventData(json.dumps(record)))
        producer.send_batch(batch)
```

The record does not contain the answer text, only its hash. If there is a dispute, the hash proves which answer was shown. The redacted conversation, kept for its own period, gives the words.

> **Why Event Hubs, and not Service Bus, for lineage records?** Speed isn't the reason: 45,000 conversations a day are less than one a second. A lineage record is a fact, not a job. If the writer has a bug, you repair it and read the stored events again. Service Bus deletes a message after "complete". Its strong side is the result of each single message. **I'd change when** every record needs its own retry and dead-letter queue. [Duel in detail](#why-events/h-event-hubs-or-service-bus)

### 3. SQL: an append-only ledger table for lineage and audit events

Azure SQL Database ledger tables make changes to history detectable. Automatic digest storage can send fingerprints of the database to unchangeable Blob Storage or Azure confidential ledger. Shape only — check the current ledger docs.

```sql
CREATE TABLE audit.AiEvent
(
    EventId        BIGINT IDENTITY(1,1) NOT NULL,
    StreamId       NVARCHAR(64)   NOT NULL,   -- e.g. pulse-agent-actions, releases
    EventType      NVARCHAR(64)   NOT NULL,   -- release.approved, tool.refund_filed, human.override
    OccurredAt     DATETIME2(3)   NOT NULL,
    Actor          NVARCHAR(256)  NOT NULL,   -- user principal or managed identity
    SystemName     NVARCHAR(64)   NOT NULL,
    ReleaseId      NVARCHAR(64)   NULL,
    LineageId      NVARCHAR(64)   NULL,
    PayloadJson    NVARCHAR(MAX)  NOT NULL,   -- redacted payload only
    PrevHash       CHAR(64)       NOT NULL,
    EventHash      CHAR(64)       NOT NULL
)
WITH (LEDGER = ON (APPEND_ONLY = ON));
```

### 4. C#: the hash-chained audit writer

Every audit stream is a hash chain: each event's hash covers its content and the previous hash. A background job anchors the latest hash of each stream in Azure confidential ledger every five minutes. So even a database administrator cannot rewrite history without being noticed.

The Finance Domain track's [hash-chained audit event](#fin-compliance/h-3-a-hash-chained-audit-event) shows the same pattern for KYC (know your customer) events.

```csharp
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Azure.Identity;
using Microsoft.Data.SqlClient;

public sealed record AiAuditEvent(
    string StreamId, string EventType, DateTimeOffset OccurredAt, string Actor,
    string SystemName, string? ReleaseId, string? LineageId, object RedactedPayload);

public sealed class AuditWriter(string sqlConnectionString)
{
    // Connection string has no password: Authentication=Active Directory Managed Identity
    private readonly SemaphoreSlim _gate = new(1, 1);

    public async Task<string> AppendAsync(AiAuditEvent e, CancellationToken ct)
    {
        await _gate.WaitAsync(ct);   // one writer per stream partition keeps the chain linear
        try
        {
            await using var conn = new SqlConnection(sqlConnectionString);
            await conn.OpenAsync(ct);
            await using var tx = (SqlTransaction)await conn.BeginTransactionAsync(
                System.Data.IsolationLevel.Serializable, ct);

            var prev = await LatestHashAsync(conn, tx, e.StreamId, ct) ?? new string('0', 64);
            // Hash exactly what DATETIME2(3) stores: truncate to whole milliseconds first.
            var utc = e.OccurredAt.UtcDateTime;
            var occurredAt = new DateTime(utc.Ticks - utc.Ticks % TimeSpan.TicksPerMillisecond, DateTimeKind.Utc);
            string payload = JsonSerializer.Serialize(e.RedactedPayload);
            string canonical = string.Join("|", e.StreamId, e.EventType,
                occurredAt.ToString("O"), e.Actor, e.SystemName,
                e.ReleaseId ?? "", e.LineageId ?? "", payload, prev);
            string hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(canonical))).ToLowerInvariant();

            await using var cmd = new SqlCommand("""
                INSERT INTO audit.AiEvent (StreamId, EventType, OccurredAt, Actor, SystemName,
                    ReleaseId, LineageId, PayloadJson, PrevHash, EventHash)
                VALUES (@s, @t, @o, @a, @n, @r, @l, @p, @prev, @h)
                """, conn, tx);
            cmd.Parameters.AddWithValue("@s", e.StreamId);
            cmd.Parameters.AddWithValue("@t", e.EventType);
            cmd.Parameters.Add("@o", System.Data.SqlDbType.DateTime2).Value = occurredAt;   // not the legacy datetime type
            cmd.Parameters.AddWithValue("@a", e.Actor);
            cmd.Parameters.AddWithValue("@n", e.SystemName);
            cmd.Parameters.AddWithValue("@r", (object?)e.ReleaseId ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@l", (object?)e.LineageId ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@p", payload);
            cmd.Parameters.AddWithValue("@prev", prev);
            cmd.Parameters.AddWithValue("@h", hash);
            await cmd.ExecuteNonQueryAsync(ct);
            await tx.CommitAsync(ct);
            return hash;
        }
        finally { _gate.Release(); }
    }

    private static async Task<string?> LatestHashAsync(
        SqlConnection conn, SqlTransaction tx, string stream, CancellationToken ct)
    {
        await using var cmd = new SqlCommand(
            "SELECT TOP (1) EventHash FROM audit.AiEvent WITH (UPDLOCK, HOLDLOCK) " +
            "WHERE StreamId = @s ORDER BY EventId DESC", conn, tx);
        cmd.Parameters.AddWithValue("@s", stream);
        return (string?)await cmd.ExecuteScalarAsync(ct);
    }
}
```

The agent calls it for every tool call that changes something and for every human decision:

```csharp
await audit.AppendAsync(new AiAuditEvent(
    StreamId: "pulse-agent-actions",
    EventType: "tool.dispute_filed",
    OccurredAt: DateTimeOffset.UtcNow,
    Actor: "mi-pulse-agent-prod",
    SystemName: "pulse-agent",
    ReleaseId: release.Id,
    LineageId: lineage.ResponseId,
    RedactedPayload: new { disputeRef, amount, currency, cardToken = "CARD_7f3a21", approvedBy = approver }),
    ct);
```

### 5. Bicep: the evidence container with a time-based immutability policy

Shape only — check the current API version. Keep the policy **unlocked** in test environments. Locking is a separate, reviewed step, because a locked policy cannot be shortened or deleted.

```bicep
param location string = resourceGroup().location

resource st 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: 'stfinpulseevidence'
  location: location
  sku: { name: 'Standard_ZRS' }
  kind: 'StorageV2'
  properties: {
    allowSharedKeyAccess: false          // Entra only
    publicNetworkAccess: 'Disabled'      // reached through a private endpoint
    minimumTlsVersion: 'TLS1_2'
  }
}

resource blobSvc 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  parent: st
  name: 'default'
  properties: { isVersioningEnabled: true }
}

resource evidence 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blobSvc
  name: 'evidence-packs'
  properties: { publicAccess: 'None' }
}

resource worm 'Microsoft.Storage/storageAccounts/blobServices/containers/immutabilityPolicies@2023-05-01' = {
  parent: evidence
  name: 'default'
  properties: {
    immutabilityPeriodSinceCreationInDays: 2557   // about 7 years, FinPulse policy with counsel
    allowProtectedAppendWrites: true             // append blobs can grow, never change
  }
}
```

### 6. KQL: the ingestion-time backstop

A workspace transformation DCR runs KQL on incoming records before they are stored. FinPulse uses it to mask anything that looks like a card number in the tables its apps write to. DCR transformations support only part of KQL, so check that your functions are supported, and test with sample data first.

```kusto
source
| extend Message = replace_regex(tostring(Message), @"\b(?:\d[ -]?){13,19}\b", "[PAN-MASKED]")
| extend Properties = todynamic(replace_regex(tostring(Properties), @"\b(?:\d[ -]?){13,19}\b", "[PAN-MASKED]"))
```

This weekly search query checks that the safety net works (it should return nothing):

```kusto
union withsource=SourceTable AppTraces, AppDependencies, AppEvents
| where TimeGenerated > ago(7d)
| extend blob = strcat(tostring(Message), " ", tostring(Properties))
| where blob matches regex @"\b(?:\d[ -]?){13,19}\b"
| summarize hits = count(), sample_ids = make_set(OperationId, 5) by SourceTable
```

### 7. GitHub Actions: assemble and seal the evidence pack

On every release tag, the pipeline:

- collects the evidence;
- creates the system card from the release data;
- writes a manifest (list) of SHA-256 hashes;
- uploads everything to the unchangeable container;
- records the manifest hash in the audit chain.

The deploy job refuses to run without it.

```yaml
name: evidence-pack
on:
  push:
    tags: ["pulse-assist-v*", "pulse-agent-v*"]

permissions:
  id-token: write
  contents: read

jobs:
  assemble:
    runs-on: ubuntu-latest
    environment: governance
    outputs:
      manifest_sha: ${{ steps.seal.outputs.manifest_sha }}
    steps:
      - uses: actions/checkout@v4
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - uses: actions/setup-python@v5
        with: { python-version: "3.12" }
      - run: pip install -r governance/requirements.txt
      - name: Collect evidence for this release
        run: |
          python governance/collect.py --release "${GITHUB_REF_NAME}" --out pack/ \
            --eval-run latest-gate --redteam latest-scheduled --pii-scan latest \
            --lineage-sample 10 --provider-docs models.yaml
      - name: Render system card from release data
        run: python governance/render_card.py --release "${GITHUB_REF_NAME}" --out pack/system-card.md
      - name: Check card facts match deployed config
        run: python governance/card_drift.py --card pack/system-card.md --config deploy/config.json
      - name: Seal
        id: seal
        run: |
          (cd pack && find . -type f ! -name MANIFEST.sha256 -exec sha256sum {} \; | sort -k2 > MANIFEST.sha256)
          echo "manifest_sha=$(sha256sum pack/MANIFEST.sha256 | cut -d' ' -f1)" >> "$GITHUB_OUTPUT"
      - name: Upload to immutable storage
        run: |
          az storage blob upload-batch --auth-mode login \
            --account-name stfinpulseevidence --destination evidence-packs \
            --destination-path "${GITHUB_REF_NAME}" --source pack
      - name: Record the manifest hash in the audit chain
        run: |
          python governance/audit_append.py --stream releases --type release.evidence_sealed \
            --release "${GITHUB_REF_NAME}" --manifest-sha "${{ steps.seal.outputs.manifest_sha }}"
```

### 8. Azure Pipelines: tier-based approval before deployment

Pulse Agent is deployed by Azure Pipelines. Approvals and checks are set on the **environment** (in the portal or through the REST API), not in YAML. The Tier 2 environment needs the eval lead, security and compliance.

A Tier 3 environment would add the model risk committee. The YAML only names the environment and passes the sealed manifest hash.

```yaml
stages:
  - stage: deploy_prod
    jobs:
      - deployment: agent_prod
        environment: pulse-agent-prod-tier2      # approvals and checks live on this environment
        strategy:
          runOnce:
            deploy:
              steps:
                - task: AzureCLI@2
                  displayName: Verify the evidence pack is sealed
                  inputs:
                    azureSubscription: sc-finpulse-prod-wif
                    scriptType: bash
                    scriptLocation: inlineScript
                    inlineScript: |
                      python governance/verify_pack.py --release "$(Build.SourceBranchName)" \
                        --expect-manifest-sha "$(EVIDENCE_MANIFEST_SHA)" --ledger-anchor required
                - script: ./deploy/agent.sh --release "$(Build.SourceBranchName)"
                  displayName: Deploy with the pack hash recorded in the release metadata
```

> **Mini-challenge:** the lineage record saves `release["model_deployment"]` (the deployment name, `pulse-large`) instead of `resp.model`, because "the deployment is pinned in the release anyway". What can go wrong, and when would you find out?
>
> <details><summary>Answer</summary>
>
> A deployment name is only a label. If the deployment is upgraded in place (by an automatic upgrade setting or a quick portal change), every record still says `pulse-large` while a different model answers. You would find out months later, when a reviewer asks which model answered and the record cannot say. That is exactly question 87's month-8 failure. If you save the response's `model` value, the weekly sample can compare it with the release's fixed version and catch a silent upgrade within a day.
>
> </details>

### Production checklist

Imagine that the bank comes tomorrow. Then check three points first: the register, the lineage record for every answer, and the sealed evidence pack. The other twelve make those three trustworthy.

- [ ] Every AI system is in the register with an owner, a tier and a system card; discovery finds no unregistered systems.
- [ ] Each candidate high-risk use case has a counsel-signed classification on file, and credit-related decisions are Tier 3 or removed from AI autonomy.
- [ ] EU-facing systems disclose that they're AI from the first message, with a UI test enforcing it.
- [ ] Deterministic PAN and IBAN detection before any storage; Azure AI Language PII with thresholds from a labelled test set per language.
- [ ] Span attributes come only from redacted text; content capture is off in production.
- [ ] A DCR transformation masks card patterns at ingestion; a weekly hunt proves it.
- [ ] Weekly PII scans of eval datasets, annotation exports and storage; any card number is an incident.
- [ ] A lineage record for every answer, pinned to versions and content hashes; weekly resolution sampling.
- [ ] Audit streams hash-chained in an append-only ledger table, anchored to Azure confidential ledger, archived in locked WORM storage.
- [ ] No raw personal data in immutable storage.
- [ ] Evidence pack sealed for every Tier 1 to 3 release; deployment blocked without it.
- [ ] System card facts generated from deployed config and drift-tested.
- [ ] Model provider documentation filed per model version; retirement dates tracked.
- [ ] DSPM for AI enabled for organisation-wide AI activity, with its coverage of your own apps checked.
- [ ] Management review and internal audit scheduled, with metrics pulled from the platform.

## War stories

Four seconds, seven years, and a name that meant two things.

> **War story:** *The approval that was really a rubber stamp* (saying yes without checking). Pulse Agent needed a person to approve refunds above $500. The audit log made oversight measurable. In month 10 it showed approvers accepting 99.7% of the agent's suggestions, with a middle review time of four seconds. That is not oversight. FinPulse redesigned the approval screen to show the proof the agent used and the one thing it was least sure about. It limited each approver's queue, and added a few wrong suggestions on purpose each week. Acceptance fell to 96%, review time rose to 40 seconds, and two real errors were caught in the first month.

> **War story:** *The policy that couldn't be deleted.* An engineer was building the evidence container. They put a seven-year locked immutability policy on a test container with 3 TB of synthetic load test data. It could not be shortened or removed, and the storage account could not be deleted. The cost was small but permanent. The lesson was cheap compared with what could have happened. Locking is now a separate pipeline step that needs a compliance approver, and test environments cannot lock at all.

> **War story:** *The deployment name that lied.* Question 87 failed in month 8 partly because `pulse-large` had silently pointed to two different model versions. In month 12, almost the same thing happened when an automatic upgrade setting moved a deployment to a newer version. This time the lineage record saved the response's real `model` value. The weekly sample flagged answers whose model version did not match the release's fixed version, and the change was caught in a day. FinPulse now turns off automatic version upgrades on Tier 1 to 3 deployments and upgrades only through a release with an evidence pack.

## Interview corner

Here you practise explaining this chapter's ideas, as you would in an interview.

**Q1. A bank asks you to prove which model, prompt and documents produced a specific answer six months ago. What do you need to have built?**

There is one lineage record per answer. It is written when the answer is made and never sampled. It holds the response ID, release ID and the real model version from the response. It holds the prompt registry version, guardrail config hash and index snapshot. It links each retrieved chunk to a document version identified by its content.

The release links to a sealed evidence pack with approvals. Keep it in an append-only, tamper-evident store, for as long as your duties require. Deployment names and live index IDs alone fail this test, because they change.

**Q2. Is a fintech customer-service assistant "high-risk" under the EU AI Act?**

Usually not by itself, as a working engineering view that lawyers must confirm. Annex III lists judging the creditworthiness of real people or setting their credit score (with an exception for fraud detection). So the question is whether the system makes or strongly shapes credit decisions about people.

An assistant that answers fee and rule questions still has Article 50 openness duties, which have applied since 2 August 2026. An agent that raises credit limits may be a high-risk candidate, with duties from 2 December 2027 under the Omnibus.

I would flag it with all the facts, and design it to act less on its own. For example, have it open a request for a human credit officer.

<details><summary>Interviewer follow-up: you're a US company. Why does this apply to you at all?</summary>

The Act applies based on where systems are sold or used and where their output is used, not where the provider is based. Offering Pulse Assist to customers in the EU brings it under the Act. Lawyers confirm the details.

</details>

**Q3. How do you map NIST AI RMF, ISO/IEC 42001 and the EU AI Act without running three compliance programmes?**

One set of engineering controls, linked three ways. NIST gives the actions (Govern, Map, Measure, Manage), and AI 600-1 gives the generative AI risks. ISO/IEC 42001 gives the management system that proves the controls work (and can be certified).

The EU AI Act gives legal duties by role and risk class. One evidence pack per release, with each item labelled with the clauses it serves, feeds all three.

**Q4. How do you stop card numbers ending up in traces and evaluation data?**

Several layers:

- fixed-rule detection with Luhn checks before anything is saved;
- Azure AI Language PII for names, emails and addresses, with limits set from a labelled test set per language;
- tokens in place of values, with the list in a vault;
- span attributes only from redacted text, with content recording off;
- a DCR transformation as a safety net when data is loaded;
- weekly scans of stored data, where any card number is an incident.

Measure recall for each type, because a miss is a leak.

**Q5. What's the difference between a model card and a system card, and which does an auditor want?**

A model card describes a model: what it is for, how it was tested and its limits. A system card describes what the customer really meets: models, prompts, search, guardrails, tools, human oversight, monitoring and evaluation results against gates.

Auditors and regulators care about the system. Create its factual parts from the release, and test that they match the deployed settings.

## Check your understanding

**1. Name the four records of the governance flight recorder, and when each is written.**

<details><summary>Answer</summary>

Configuration history (at every release), answer lineage (at answer time), action audit (at action time) and evidence (at every gate and on a schedule).

</details>

**2. Pulse Agent gains a tool that sets a customer's credit limit from their transaction history. What happens to its tier and its EU AI Act flag?**

<details><summary>Answer</summary>

A system gets the tier of its riskiest ability, so it becomes Tier 3. The tool is flagged to lawyers as a possible Annex III high-risk use (creditworthiness of real people). FinPulse removed the tool and lets the agent open a request for a human credit officer instead.

</details>

**3. What happens if an index rebuild changes every chunk ID, and lineage stored only chunk IDs?**

<details><summary>Answer</summary>

Old answers no longer point to any document, which is why question 87 failed in month 8. Save each chunk's document version and content hash, so lineage still works after rebuilds.

</details>

**4. Does an ISO/IEC 42001 certificate show that FinPulse complies with the EU AI Act?**

<details><summary>Answer</summary>

No. It shows FinPulse runs an AI management system within its certified scope. The class and legal duties under the Act are separate, and lawyers decide them.

</details>

**5. Someone with database rights edits one audit event and recomputes the rest of the chain. How is it caught?**

<details><summary>Answer</summary>

The new end of the chain no longer matches the last anchor written to Azure confidential ledger, so the daily check fails. A short anchor delay limits how much recent, unanchored history could be rewritten.

</details>

**6. Approvers accept 99.7% of agent recommendations in four seconds each. Which would you choose: add a second approver, or redesign the review?**

<details><summary>Answer</summary>

Redesign the review: show the proof and the agent's least certain point, limit queues and add known-wrong suggestions. A second person who also says yes without checking changes nothing. See [Human oversight: in, on or out of the loop](#ea-data-ai/h-human-oversight-in-on-or-out-of-the-loop).

</details>

## Key takeaways

1. **Governance is a flight recorder:** configuration history, answer lineage, action audit and evidence, written automatically when things happen.
2. **One set of controls, three mappings.** Use NIST AI RMF and AI 600-1 for the risk words. Use ISO/IEC 42001 (EN ISO/IEC 42001:2026 in Europe) for the management system. Use the EU AI Act for legal duties.
3. **Know the dates and the roles.** Article 50 applies now. Annex III high-risk applies from 2 December 2027 and Annex I from 2 August 2028 under the Omnibus. GPAI duties belong to model providers. Classification is for lawyers.
4. **Set tiers by harm and independence,** and let the AI act less on its own where the law draws a line, such as credit decisions about people.
5. **Keep personal data out of telemetry, test data and unchangeable stores,** with several layers of detection and measured recall.
6. **Fix versions and hash content,** or lineage breaks the first time someone rebuilds an index.
7. **No sealed evidence pack, no deployment.** And remember: this chapter isn't legal advice.

## Next steps

- [Interview bank · Tier 1, core metrics, the RAG triad and prompt versioning](#llmops-interview-tier1)
- [Chapter 7 · Production telemetry, tracing and drift detection](#llmops-telemetry)
- [Chapter 8 · Runtime guardrails, red teaming and adversarial defence](#llmops-guardrails)

## Sources

- EUR-Lex: [Regulation (EU) 2024/1689, the Artificial Intelligence Act](https://eur-lex.europa.eu/eli/reg/2024/1689/oj)
- EUR-Lex: [Regulation (EU) 2026/1744, the Digital Omnibus on AI](https://eur-lex.europa.eu/eli/reg/2026/1744/oj?locale=en)
- European Parliament: [AI Act: Parliament approves simplification measures (press release, 11 June 2026)](https://www.europarl.europa.eu/news/en/press-room/20260611IPR45207/ai-act-ep-approves-simplification-measures-and-nudifier-app-ban)
- NIST: [AI Risk Management Framework (AI RMF 1.0)](https://www.nist.gov/itl/ai-risk-management-framework)
- NIST: [AI 600-1, Generative Artificial Intelligence Profile](https://www.nist.gov/publications/artificial-intelligence-risk-management-framework-generative-artificial-intelligence)
- ISO: [ISO/IEC 42001:2023, Artificial intelligence management system](https://www.iso.org/standard/81230.html)
- Digital Policy Alert: [EN ISO/IEC 42001:2026 entered into force](https://digitalpolicyalert.org/event/45478-cen-cenelec-standard-on-management-system-for-artificial-intelligence-entered-into-force-en-isoiec-420012026)
- Microsoft Learn: [What's new in Microsoft Purview (DSPM for AI naming)](https://learn.microsoft.com/purview/whats-new)
- Microsoft Learn: [Azure AI Language PII detection overview](https://learn.microsoft.com/azure/ai-services/language-service/personally-identifiable-information/overview)
- Microsoft Learn: [Data collection transformations in Azure Monitor](https://learn.microsoft.com/en-us/azure/azure-monitor/essentials/data-collection-transformations)
- Microsoft Learn: [Immutable storage for Azure Blob Storage](https://learn.microsoft.com/azure/storage/blobs/immutable-storage-overview)
- Microsoft Learn: [Ledger overview for Azure SQL Database](https://learn.microsoft.com/sql/relational-databases/security/ledger/ledger-overview) and [Azure confidential ledger](https://learn.microsoft.com/azure/confidential-ledger/overview)
- Microsoft Learn: [Observability in Foundry: evaluation, monitoring and tracing](https://learn.microsoft.com/en-us/azure/foundry/concepts/observability)
- Microsoft Learn: [Model retirement schedule](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirement-schedule)
- Microsoft Learn: [Azure AI Content Safety overview](https://learn.microsoft.com/azure/ai-services/content-safety/overview)
- OpenTelemetry: [GenAI semantic conventions repository](https://github.com/open-telemetry/semantic-conventions-genai)
- Margaret Mitchell et al.: "Model Cards for Model Reporting", arXiv [1810.03993](https://arxiv.org/abs/1810.03993)
- Timnit Gebru et al.: "Datasheets for Datasets", arXiv [1803.09010](https://arxiv.org/abs/1803.09010)
- Board of Governors of the Federal Reserve System: [SR 26-2, Revised Guidance on Model Risk Management](https://www.federalreserve.gov/supervisionreg/srletters/SR2602.htm) (April 2026, it replaced SR 11-7)
- PCI Security Standards Council: [PCI DSS document library](https://www.pcisecuritystandards.org/document_library/)
