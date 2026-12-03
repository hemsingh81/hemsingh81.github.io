---
title: The FinPulse AI story and cross-link map
track: LLMOps and AI Evaluation
date: 2026-12-02
summary: The premise, cast, crisis map and LLMOps lifecycle behind a story-driven masterclass on evaluating, shipping, monitoring, securing and governing LLM applications and agents, plus a map of where every related topic lives on this site.
---

## In short

This track teaches **LLMOps and AI evaluation**: how to prove that an LLM application or agent is good enough to ship, keep proving it after every change, and catch it when it quietly gets worse. It covers golden datasets, RAG and agent evaluation, LLM-as-a-judge, evaluation gates in CI/CD, tracing and drift, guardrails and red teaming, AI FinOps, and the governance evidence regulators and enterprise customers now ask for. It's taught through one story. You're the new principal LLMOps architect at **FinPulse AI**, a US fintech that has just shipped a customer-facing assistant and an autonomous agent, both tested on vibes.

This track is the **authority on evaluation and LLMOps for the whole site**. Other tracks build things: the RAG and LLM Applications track builds retrieval pipelines, the Azure AI Playbook builds a first Azure AI app, the Agentic SDLC track builds coding agents. When any of them needs to answer "is it good, and how do we know?", they link here. This page maps exactly where each of those topics lives, and what this track explains once so the others don't have to.

Every chapter follows the same loop: a production AI crisis, the mechanism under the hood, the boundaries and anti-patterns, the metrics with worked numbers, and the Azure implementation in Python, C#, APIM policy XML and pipeline YAML. You'll finish able to design an evaluation strategy on a whiteboard, defend every threshold with a number, and explain to a CFO, a regulator or an interview panel why "it looked fine when I tried it" isn't evidence.

## Launch week: twenty prompts and a green dashboard

### Monday, 10:10: "It said two different things"

You've been at FinPulse for seventy minutes. Your badge works, your laptop doesn't, and Sunil Phatak, the customer success lead, is already standing at your desk with two screenshots on his phone.

"Same question," he says. "Two customers, eleven minutes apart."

Both customers asked Pulse Assist, FinPulse's new AI assistant, whether they could still dispute a card charge from ten weeks ago. The first was told yes, disputes are accepted within 120 days of the statement date. The second was told no, the window is 60 days, and was advised to "contact your bank". FinPulse *is* the bank, as far as that customer is concerned. The cardholder agreement says 120 days for that card.

"We launched on Thursday," Sunil says. "I've had forty-one tickets like this. My team has stopped trusting it, and my team is supposed to be the ones recommending it."

You open the configuration. Temperature 0.9, inherited from a prototype. The retriever returns the top five chunks, and two near-identical policy pages, one current and one from a superseded card product, swap places in the ranking depending on tiny differences in how the question is phrased. Every answer is a fresh sample from a probability distribution over a slightly different context. Nothing is *broken*. It's working exactly as built.

Here's how one question becomes two answers:

```mermaid
sequenceDiagram
  autonumber
  participant C1 as Customer A
  participant C2 as Customer B
  participant PA as Pulse Assist API
  participant S as Search index
  participant M as Chat model
  C1->>PA: Can I dispute a charge from ten weeks ago
  PA->>S: Hybrid query, top 5 chunks
  S-->>PA: Current card policy ranked 1, old product policy ranked 4
  PA->>M: Prompt with 5 chunks, temperature 0.9
  M-->>C1: Yes, within 120 days of the statement
  C2->>PA: Is it too late to dispute a charge from about 10 weeks back
  PA->>S: Hybrid query, top 5 chunks
  S-->>PA: Old product policy ranked 1, current policy ranked 3
  PA->>M: Prompt with 5 chunks, temperature 0.9
  M-->>C2: No, the window is 60 days
  Note over PA,M: Nobody recorded which chunks were sent or which prompt version answered
```

That last note is the real problem. The logs don't hold the retrieved chunks, the prompt version or the model version, so you only know *why* because you reproduced it by hand.

### Tuesday, 14:00: the test suite that failed correct answers

Kedar Athavale, the AI engineer who built and shipped Pulse Assist, comes to find you on Tuesday. He looks like someone who hasn't slept since Thursday, because he hasn't.

"I tested it," he says, before you've asked. "Twenty prompts. I tried every one of them myself in the playground, the answers were right, and Vasudha signed it off." He's telling the truth. There was no evaluation process at FinPulse. Nobody asked him for one. Twenty hand-tried prompts was the process.

Over the weekend Kedar wrote an automated test suite: his twenty prompts, each with an expected answer, compared by exact string match. He shows you the result. Seventeen of twenty fail.

You read the failures together. Fifteen of the seventeen are correct answers phrased differently: "You have 120 days" versus "Disputes can be raised up to 120 days after the statement date". Two are genuinely wrong. Exact match can't tell those groups apart, so the suite is useless in both directions: it cries wolf on fifteen good answers, and it would happily pass a wrong answer that happened to share the expected wording.

"So tests don't work for LLMs," Kedar says.

"Exact-match tests don't work for free text," you say. "The fix isn't fewer tests. It's tests that grade meaning, grounding and safety, and exact match only for the things that really are exact: amounts, dates, account IDs." That's [Chapter 1](#llmops-why).

> **Aha!** Kedar didn't skip testing. He used the only kind of testing FinPulse had, the kind built for deterministic software. An LLM application is a probabilistic system sitting on top of a changing knowledge base. It needs statistical evidence over many cases, not a pass or fail on twenty.

### Wednesday: green dashboards, red customers

On Wednesday morning Mukesh Padhye, the SRE and observability lead, puts his monitoring dashboard on the big screen. Every tile is green. Availability 99.97%. p95 latency 2.1 seconds. Error rate 0.02%. "From where I sit," he says, "we've had a perfect launch."

Sunil, at the back of the room, has sixty-three tickets now.

Both of them are right. Mukesh's dashboards measure what web services fail at: errors, timeouts, slowness. An LLM application fails in a new way. It returns HTTP 200, on time, with a fluent, confident, wrong answer. There's no groundedness score and no thumbs-down rate, so the quality signal exists only in Sunil's inbox.

Vasudha Pendse, VP Engineering and head of the AI platform, asks the question that opens every chapter of this track: "Is it good?"

Nobody can answer with a number. There's no labelled test set, no baseline, no score. "It's mostly good" is the best anyone offers, and "mostly" is doing a lot of work for a product that tells people what they can do with their money.

### Thursday, 16:00: "Can we turn on the agent?"

On Thursday afternoon Shantanu Gokarn, the CEO, joins the stand-up. He's had a good week with investors. Pulse Assist is in the press release, and **Pulse Agent**, the autonomous agent that will file disputes and change card limits on the customer's behalf, is supposed to leave pilot next month.

"Can we turn on the agent for everyone?" he asks.

The room goes quiet. Pulse Agent shares Pulse Assist's untested prompts and retriever, plus tools that move money. Archana Wagle, the security and red-team lead, says what everyone's thinking: "If the assistant can't agree with itself about a dispute window, I don't want the agent *filing* disputes yet."

You give Shantanu the honest version. "Not until we can measure it. Give us a golden set, a gate and a trace for every answer. Then we'll turn it on with numbers instead of hope."

Shantanu asks only one follow-up: "How long?" "The first gate in four weeks. The whole platform in eight months." 

Here's the week as it will be remembered:

```mermaid
timeline
  title Launch week at FinPulse
  Monday : Same dispute question, two answers : No trace of what was retrieved
  Tuesday : Exact-match suite fails 15 correct answers : 20 hand-tried prompts were the whole process
  Wednesday : Every SRE tile green : 63 tickets in the support queue
  Thursday : The CEO asks to switch on Pulse Agent : The answer is not until we can measure
  Friday : Three rules on the whiteboard
```

### Friday: what you write on the whiteboard

On Friday you get everyone who matters into one room: Vasudha, Kedar, Lata Inamdar who's just been named evaluation and quality lead, Mukesh, Archana, Sunil, Rohini Tambe the CFO, and Prashant Dhamdhere, head of compliance and AI governance.

You draw Pulse Assist and Pulse Agent as you understand them after four days. Half the arrows end in question marks. Then you write three lines underneath.

> 1. **Measure, don't feel.** No prompt, model, retriever or tool change reaches production without a score against a versioned golden set, and a gate that can say no.
> 2. **Grade the evidence, not the string.** Score meaning, grounding, task success and safety. Use exact match only for things that really are exact.
> 3. **Every answer leaves a trace.** Prompt version, model version, retrieved chunks, tool calls, tokens and scores, linked by one ID, with no card numbers in it.

Mukesh adds a fourth in the corner, smaller: **Production is the biggest eval set you'll ever have.** "Sixty-three tickets is a labelled dataset," he says. "We just weren't collecting it."

Lata raises her hand. "Before we start: we have zero labelled test cases. Human labelling at the quality compliance wants would take months."

That's week 2's problem. You write it on the board and draw a box around it.

> **Watch out!** Kedar appears throughout this track, most visibly in the first and sixth chapters, because he shipped the release and, later, merged the prompt edit. He doesn't appear as the villain. FinPulse had no golden set, no gate and no registry. A system that lets one engineer ship an untested prompt to a million customers is the problem. Fix the system, and the next engineer can't make the same mistake.

## The premise

### What FinPulse AI is

FinPulse AI is a US fintech. It offers debit and credit cards, a spending account, card controls and a budgeting app, all mobile-first. It's eight years old, regulated through its partner bank, and about to expand into the EU. Its AI story is the one most enterprises are living through right now: two LLM products shipped quickly because competitors had shipped theirs, with the operational discipline still to come.

| Part of the estate | What it is | Why it matters to LLMOps |
|---|---|---|
| **Pulse Assist** | A customer-facing assistant in the app and on the web. It answers account, card and policy questions using RAG over policy documents, fee schedules, cardholder agreements and help articles | Wrong but fluent answers about money; the source of the first evaluation crises |
| **Pulse Agent** | An autonomous agent that disputes transactions and updates card limits through tools such as `get_transactions`, `create_dispute` and `update_card_limit` | It acts, not just answers; trajectories, tool choice and excessive agency all need scoring |
| **Knowledge base** | Policy and product documents indexed in Azure AI Search (now branded "Foundry IQ (Azure AI Search)" on Microsoft Learn) | Stale or superseded documents cause confident wrong answers |
| **Models** | Azure OpenAI deployments in Microsoft Foundry: a flagship GPT-5.x deployment at launch, later GPT-6.x | Model upgrades change behaviour; version pinning and regression gates matter |
| **Platform** | Container Apps for the APIs, Application Insights `appi-finpulse`, and, later, the APIM AI gateway `apim-finpulse` in front of Foundry project `finpulse-prod` | Where telemetry, guardrails, token limits and caching live |
| **Customers** | Retail cardholders, plus small-business accounts and a few enterprise partners that embed FinPulse cards | Multi-tenant cost, abuse and evidence demands |

FinPulse's numbers, all illustrative:

| Measure | Value |
|---|---|
| Cardholders | About 1.5 million |
| Pulse Assist conversations | About 45,000 a day at launch |
| Pulse Agent | Pilot with about 5% of customers |
| Knowledge base | About 3,800 policy and help documents |
| Engineers | About 120, in ten teams |
| AI platform team at the start | Kedar, two engineers, and now you |

### Why evaluation needs one home

Before this track, evaluation on this site lived in many places. The Azure AI Playbook shows a first accuracy gate and a first Foundry evaluation. The Agentic SDLC track evaluates coding agents with golden tasks and a judge rubric. The RAG and LLM Applications track measures retrieval as it builds the pipeline. The Security track writes a red-team test plan. Each one is right for its context, and each one measures slightly differently.

FinPulse in launch week was the same: Kedar's exact-match suite, Mukesh's uptime tiles and Sunil's ticket count each measured something, and none agreed on what "good" means. The fix for both is the same. **Define the metrics, thresholds and gates once, centrally, and let every builder link to them.** This track owns the *how good* and the *how do we know*; the other tracks own the *how to build*.

### What this track is not

- **Not a RAG-building course.** You won't learn chunking, hybrid search or reranking here, only how to *measure* them. The RAG and LLM Applications track builds; this track judges. Start at [the DocuMind AI story](#rag-story) if you need to build first.
- **Not an observability or SRE course.** SLOs, burn rates, KQL depth and incident command belong to the upcoming Observability and SRE track. Here you'll learn the LLM-specific signals.
- **Not a security course.** Prompt injection mechanics and the OWASP Top 10 for LLM Applications live in [Security Ch 8](#sec-owasp-llm). This track measures attacks: attack success rate, red-team cadence and guardrail effectiveness.
- **Not legal advice.** The EU AI Act and ISO/IEC 42001 appear because they force engineering decisions: logs, lineage, risk tiers and evaluation evidence. Prashant's lawyers still have the final word.

## Meet the cast

Each person has one fixed role on every page of this track.

| Who | Role | Where they shine | What they care about |
|---|---|---|---|
| **Shantanu Gokarn** | CEO | The launch-week question "can we turn on the agent?"; the board update in month 8 | Shipping AI that customers and partners trust, without a headline |
| **Vasudha Pendse** | VP Engineering and head of the AI platform | Funding the evaluation platform; the "no gate, no merge" rule ([Ch 6](#llmops-cicd-gates)) | One platform every team uses, instead of ten home-made ones |
| **Kedar Athavale** | AI engineer who shipped the "vibes-tested" release | The 20-prompt launch ([Ch 1](#llmops-why)); the unreviewed prompt edit ([Ch 6](#llmops-cicd-gates)); later the strongest advocate of the eval gate | Never shipping blind again, and making sure nobody else has to |
| **Lata Inamdar** | Evaluation and quality lead; owns the golden sets and the human annotators | Building `pulse-golden-v3` ([Ch 2](#llmops-golden-datasets)); the judge calibration that takes kappa from 0.31 to 0.72 ([Ch 4](#llmops-llm-judge)) | Labels people can trust, and judges that agree with them |
| **Mukesh Padhye** | SRE and observability lead | Tracing, TTFT and drift alerts ([Ch 7](#llmops-telemetry)); the feedback flywheel | Dashboards that turn red when customers are unhappy, not only when servers are |
| **Archana Wagle** | Security and red-team lead | The jailbreak and indirect injection incidents, and the 14% attack success rate ([Ch 8](#llmops-guardrails)) | An attack success rate under 2%, measured every week, not once a year |
| **Rohini Tambe** | CFO | The $120K weekend token bill ([Ch 9](#llmops-finops)) | Cost per resolved conversation, per tenant, every morning |
| **Prashant Dhamdhere** | Head of compliance and AI governance; owns the EU AI Act and ISO/IEC 42001 work | Risk tiers, audit trail and lineage ([Ch 10](#llmops-governance)) | Evidence that exists before anyone asks for it |
| **Sunil Phatak** | Customer success lead | Brings the complaints that start Chapters 1, 3 and 7 | Customers who get the right answer the first time |
| **You** | FinPulse's new principal LLMOps architect | Every chapter | Evidence over opinion, and gates that make the right thing the easy thing |

And the people outside FinPulse, all described by role:

| Who | Role in the story |
|---|---|
| **A compliance reviewer** | One of Prashant's team, who disagrees with the GPT judge on 61 of 200 answers in month 2 |
| **The annotators** | A small team Lata trains to label answers against a rubric |
| **An enterprise partner bank** | Asks for ISO/IEC 42001 evidence before renewing its contract in month 8 |
| **One scraping tenant** | A small-business account whose integration hammers Pulse Assist over a weekend in month 7 |
| **An external red team** | Engaged in month 6 to attack Pulse Agent with the same tools FinPulse's own team now uses |

## The crisis map

Every chapter opens with a production AI crisis. Here's the whole map, in story order:

| Ch | Stage | The production AI crisis | What it forces |
|---|---|---|---|
| [1](#llmops-why) | Launch week | The release passed "vibes" testing in dev with 20 hand-tried prompts, then fails in production. The same question gets different answers. An exact-match test suite flags correct answers as failures. | Why DevOps and MLOps break for LLMs; non-determinism; the evaluation pyramid; what to measure |
| [2](#llmops-golden-datasets) | Week 2 | Zero labelled test cases, and human annotation would take months. A synthetic set leaks into the prompt's few-shot examples. | Golden sets, synthetic generation, contamination checks, dataset versioning, `pulse-golden-v3` |
| [3](#llmops-rag-eval) | Month 1 | A stale fee policy is retrieved and the answer is confidently wrong. Nobody can tell whether the retriever or the generator failed. | The RAG triad, Recall@K, MRR, NDCG, groundedness, and retrieval-vs-generation diagnosis |
| [4](#llmops-llm-judge) | Month 2 | The GPT judge prefers longer answers and its own model family. Judge scores disagree with compliance reviewers: Cohen's kappa 0.31. | Judge design, rubrics, bias mitigation, human calibration, kappa from 0.31 to 0.72 |
| [5](#llmops-agent-eval) | Month 3 | Pulse Agent reaches the right refund once in 7 tool calls but loops on `get_transactions`. Another run picks the wrong card. | Trajectory evaluation, tool-call accuracy, task completion, efficiency and agent safety |
| [6](#llmops-cicd-gates) | Month 4 | A model upgrade silently breaks 30% of production answers. A prompt edit is merged with no eval gate. There's no prompt registry. | Prompt and model registries, eval gates in CI/CD, shadow and canary rollouts, rollback |
| [7](#llmops-telemetry) | Month 5 | Card numbers appear in trace logs. TTFT degrades unnoticed. Embedding drift appears after a new product launch, and thumbs-down feedback is ignored. | OpenTelemetry GenAI tracing, redaction, TTFT and TPOT, drift detection, the feedback flywheel |
| [8](#llmops-guardrails) | Month 6 | A jailbreak makes Pulse Agent waive a fee. An indirect prompt injection arrives in an uploaded statement. A red team finds a 14% attack success rate. | Guardrail layers, Prompt Shields, the AI Red Teaming Agent, ASR gates |
| [9](#llmops-finops) | Month 7 | A $120K weekend token bill: a retry loop plus one tenant's scraping. No semantic cache and no per-tenant token limits. | Token limits, semantic caching, model routing, prompt caching, cost per resolved conversation |
| [10](#llmops-governance) | Month 8 | EU expansion triggers EU AI Act questions. A partner bank asks for ISO/IEC 42001 evidence. No model risk tiers, no audit trail, no lineage. | Risk tiers, the model and agent register, lineage, audit evidence, NIST AI RMF, ISO/IEC 42001 and EU AI Act mapping |
| [I–III](#llmops-interview-tier1) | Any time | The interview loop for FinPulse's next LLMOps hire, and for yours | Three tiers of questions with model answers and follow-ups |

The same crises, laid out in time:

```mermaid
timeline
  title FinPulse from vibes to evidence
  Launch week : Same question, different answers : Exact match fails correct answers
  Week 2 : Zero labelled cases : Synthetic set leaks into few-shot examples
  Month 1 : Stale fee policy retrieved : Retriever or generator, nobody knows
  Month 2 : Judge prefers long answers : Kappa 0.31 against compliance
  Month 3 : Agent loops on get_transactions : Wrong card picked
  Month 4 : Model upgrade breaks 30 percent : Prompt merged with no gate
  Month 5 : Card numbers in traces : TTFT and drift unnoticed
  Month 6 : Jailbreak waives a fee : 14 percent attack success rate
  Month 7 : 120K dollar weekend token bill
  Month 8 : EU AI Act and ISO 42001 evidence requests
```

In week 1 Vasudha asks you to rank what scares you most. You plot every known risk on two axes: how likely it is to hurt a customer this quarter, and how bad it would be. The positions are your estimates. Everything in the top-right quadrant gets a gate, a guardrail or a limit before Pulse Agent leaves pilot.

```mermaid
quadrantChart
  title FinPulse AI risk register in week 1, illustrative
  x-axis Unlikely this quarter --> Likely this quarter
  y-axis Low impact --> High impact
  quadrant-1 Gate before the agent ships
  quadrant-2 Plan and monitor
  quadrant-3 Accept with evidence
  quadrant-4 Quick wins
  Inconsistent policy answers: [0.9, 0.7]
  Stale documents retrieved: [0.75, 0.75]
  Agent takes a wrong action: [0.55, 0.92]
  Jailbreak or injection: [0.6, 0.88]
  Unpinned model upgrade: [0.5, 0.8]
  Card numbers in logs: [0.65, 0.82]
  Runaway token spend: [0.45, 0.6]
  No audit trail: [0.35, 0.68]
  Verbose but correct answers: [0.8, 0.2]
  Slow first token: [0.7, 0.35]
```

> **Interview tip:** When asked "how would you start LLMOps at a company that has already shipped?", don't start with tools. Start with a risk register like this one, then name the two or three measurements that would have caught the top-right items. Tools come third.

## The LLMOps lifecycle

DevOps has a pipeline: build, test, deploy, monitor. MLOps adds data and training. LLMOps keeps both and changes what flows through them. At FinPulse nobody trains a model. What changes, week to week, is the **knowledge** the model reads, the **prompt** that instructs it, the **model version** behind the deployment, and the **tools** the agent can call. Any one of those can break quality without a single line of application code changing.

Think of a restaurant kitchen. The chef (the model) comes from an agency that sometimes sends a different chef. The recipes (prompts) are yours, and the pantry (knowledge base) is restocked daily. LLMOps is the kitchen's quality system: a tasting panel before each menu change, someone watching plates come back half-eaten, and a book of every recipe version and who changed it.

Here's the lifecycle every chapter of this track hangs off:

```mermaid
flowchart LR
  d["Data / Knowledge<br/>policy docs, golden sets"]
  r["Prompt and Model Registry<br/>versioned, pinned"]
  o["Offline Eval<br/>golden set, judges, red team"]
  g["CI/CD Gate<br/>thresholds that can say no"]
  n["Online Eval<br/>sampled production traffic"]
  b["Observability<br/>traces, tokens, TTFT, drift"]
  f["Feedback Flywheel<br/>thumbs-down, tickets, labels"]
  d --> r --> o --> g --> n --> b --> f
  f -->|"new golden cases"| d
  f -.->|"prompt fixes"| r
  b -.->|"alerts and rollback"| g
```

### Each stage in one paragraph

**Data / Knowledge.** The knowledge base is what the model reads at runtime; when it goes stale, answers go wrong with no code change ([Chapter 3](#llmops-rag-eval)). The golden set is what *you* read at test time, versioned like code ([Chapter 2](#llmops-golden-datasets)).

**Prompt and Model Registry.** Every prompt is a versioned artefact with an owner, a changelog and the evaluation scores it shipped with. Every model deployment is pinned to a version, and upgrades are deliberate releases, not surprises ([Chapter 6](#llmops-cicd-gates)).

**Offline Eval.** Before anything ships, run it against the golden set: built-in evaluators such as Groundedness, Relevance and Tool Call Accuracy, LLM judges with calibrated rubrics, and scheduled red teaming ([Chapters 3](#llmops-rag-eval), [4](#llmops-llm-judge), [5](#llmops-agent-eval) and [8](#llmops-guardrails)).

**CI/CD Gate.** Scores become thresholds, and thresholds become a pipeline step that fails the build. FinPulse's gate: mean Groundedness at least 4.0 out of 5, at least 90% of cases scoring 4 or above, Relevance at least 4.0, a 0% safety defect rate and an attack success rate under 2% ([Chapter 6](#llmops-cicd-gates)).

**Online Eval.** Sampled production traffic is scored continuously, because the golden set can't contain tomorrow's questions. Foundry calls this continuous evaluation ([Chapter 7](#llmops-telemetry)).

**Observability.** Every request leaves an OpenTelemetry trace in Application Insights: model, tokens, latency, retrieved chunk IDs, tool calls and scores, with personal data redacted. Token metrics feed cost dashboards ([Chapters 7](#llmops-telemetry) and [9](#llmops-finops)).

**Feedback Flywheel.** Thumbs-down, escalations and support tickets are triaged, labelled by Lata's annotators and turned into new golden cases. The loop closes: every production failure becomes a test that stops it happening again.

> **Aha!** Notice where the arrows go. In classic DevOps, monitoring feeds incident response. In LLMOps, monitoring also feeds the *test set*. A system whose golden set never grows is a system that's only tested against last quarter's customers.

## FinPulse's AI platform, before and after

### Before: the vibes-tested launch

This is the whiteboard from Friday of launch week, cleaned up. Every question mark on it becomes a chapter.

```mermaid
flowchart LR
  subgraph users["Customers"]
    app["Mobile and web app"]
  end
  api["Pulse Assist API<br/>prompt as a string in code"]
  agent["Pulse Agent<br/>7 tools, no step limit"]
  search["Search index<br/>current and superseded policies mixed"]
  aoai["Model deployment<br/>API key, auto-upgrade on"]
  logs["Log Analytics<br/>full prompts, card numbers included"]
  tests["20 hand-tried prompts<br/>exact-match suite"]
  app --> api
  app --> agent
  api --> search
  api --> aoai
  agent --> aoai
  api --> logs
  agent --> logs
  tests -.->|"run by hand, once"| api
```

What's wrong with it: no golden set, no prompt registry, no gate between a merge and production, logs that hold card numbers but no scores or chunk IDs, no per-tenant token limits or agent step limits, and nobody has checked which guardrails are on.

### After: the evaluated platform at month 8

Here's where FinPulse ends up. Every component on it is taught in a chapter, and every arrow carries a trace ID.

```mermaid
flowchart LR
  app["Mobile and web app"]
  fd["Azure Front Door"]
  apim["apim-finpulse<br/>token limits, semantic cache,<br/>content safety, token metrics"]
  redis["Azure Managed Redis<br/>semantic cache"]
  svc["Azure Container Apps"]
  reg["Prompt and model registry<br/>Git plus release manifest"]
  fdy["finpulse-prod<br/>Foundry project: models,<br/>evaluations, red teaming"]
  cs["Content Safety<br/>Prompt Shields"]
  srch["Foundry IQ search index<br/>current policies only"]
  appi["appi-finpulse<br/>OTel traces, redacted"]
  kv["Key Vault"]
  gate["CI/CD eval gate<br/>pulse-golden-v3"]
  app --> fd --> apim --> svc
  apim --> redis
  apim --> fdy
  apim --> cs
  svc --> srch
  svc --> reg
  svc --> appi
  svc --> kv
  gate -->|"blocks or promotes"| reg
```

| Concern | Before | After | Chapter |
|---|---|---|---|
| Test data | 20 hand-tried prompts | `pulse-golden-v3`: 600 cases, versioned | [2](#llmops-golden-datasets) |
| RAG quality | "Looks right" | Retrieval and generation scored separately; RAG triad on every release | [3](#llmops-rag-eval) |
| Judges | One GPT prompt, uncalibrated | Rubric-based judges, bias-tested, kappa 0.72 against compliance reviewers | [4](#llmops-llm-judge) |
| Agent quality | Final answer only | Trajectory, tool-call accuracy, task completion and efficiency | [5](#llmops-agent-eval) |
| Releases | Merge equals deploy | Registry, eval gate, shadow then canary, automatic rollback | [6](#llmops-cicd-gates) |
| Telemetry | Uptime and full prompts | OTel GenAI traces, redaction, TTFT and TPOT, drift and feedback | [7](#llmops-telemetry) |
| Safety | Default filters | Layered guardrails, weekly red teaming, ASR under 2% | [8](#llmops-guardrails) |
| Cost | One invoice a month | Per-tenant token limits, semantic cache, routing, cost per resolved conversation | [9](#llmops-finops) |
| Governance | Nothing written down | Risk tiers, model and agent register, lineage, audit-ready evidence | [10](#llmops-governance) |

### One answer, end to end

Here's the dispute-window question from Monday, asked again in month 8. Follow the trace ID: every hop adds a span, and the evaluation scores land on the same trace minutes later.

```mermaid
sequenceDiagram
  autonumber
  participant C as Customer
  participant G as apim-finpulse
  participant A as Pulse Assist
  participant S as Search index
  participant M as Model in finpulse-prod
  participant T as appi-finpulse
  participant E as Continuous evaluation
  C->>G: Can I dispute a charge from ten weeks ago
  G->>G: Token limit check per tenant, Prompt Shields, cache lookup misses
  G->>A: Forward with trace ID
  A->>S: Query with product filter, current documents only
  S-->>A: Top 5 chunks with IDs and effective dates
  A->>M: Prompt v14 with pinned model version
  M-->>A: Answer citing chunk 2, 120 days
  A->>T: Span with model, tokens, chunk IDs, prompt version, no card numbers
  A-->>C: Yes, up to 120 days after the statement date, with a link
  E->>T: Sampled later, Groundedness 5, Relevance 5 written to the same trace
```

> **Try this yourself:** Pick one answer your own assistant gave yesterday. Can you say, from logs alone, which prompt version and model version produced it, which chunks it read, and what it cost? If any of those takes more than five minutes to find, you've found your first LLMOps backlog item.

### The evidence model as data

Prashant's first request, in month 8, is to see how a single production answer links back to the decisions that allowed it. You draw it as data. Every arrow is a foreign key someone will query during an audit.

```mermaid
erDiagram
  GOLDEN_SET ||--o{ GOLDEN_CASE : contains
  GOLDEN_CASE ||--o{ EVAL_RESULT : "scored in"
  EVAL_RUN ||--o{ EVAL_RESULT : produces
  PROMPT_VERSION ||--o{ EVAL_RUN : "evaluated by"
  MODEL_VERSION ||--o{ EVAL_RUN : "evaluated by"
  EVAL_RUN ||--o| RELEASE : "gates"
  RELEASE ||--o{ TRACE : serves
  TRACE ||--o{ ONLINE_SCORE : "sampled into"
  TRACE ||--o| FEEDBACK : receives
  FEEDBACK ||--o| GOLDEN_CASE : "becomes"
  GOLDEN_SET {
    string name
    string version
    int case_count
  }
  RELEASE {
    string release_id
    string prompt_version
    string model_version
    string approved_by
  }
  TRACE {
    string trace_id
    string tenant_id
    int input_tokens
    int output_tokens
  }
```

Read it from the bottom: a customer's thumbs-down (`FEEDBACK`) is attached to a `TRACE`, which was served by a `RELEASE`, which was gated by an `EVAL_RUN` over a specific `GOLDEN_SET` version, prompt version and model version. And the same feedback can become a new `GOLDEN_CASE`. That loop is the whole track in one picture.

> 🔗 **Deep dive:** Why every model and agent needs an entry in a register, with an owner and a risk tier, is explained from the enterprise side in [Enterprise Architecture Ch 8 · The model and agent register: your memory](#ea-data-ai/h-the-model-and-agent-register-your-memory). [Chapter 10](#llmops-governance) builds FinPulse's register and links it to these tables.

### The golden set at a glance

Lata's golden set, `pulse-golden-v3`, is the backbone of every gate in this track. It has 600 cases: 400 drawn from real (anonymised) production questions, 150 synthetic cases generated to fill gaps, and 50 adversarial cases written with Archana's team.

```mermaid
pie showData
  title pulse-golden-v3, 600 cases
  "Real, from production" : 400
  "Synthetic, gap-filling" : 150
  "Adversarial" : 50
```

Why that mix? Real cases tell you what customers actually ask, in their actual words. Synthetic cases cover the long tail real traffic hasn't hit yet, such as a new card product's fees. Adversarial cases make sure the gate tests what an attacker would try, not only what a polite customer would. [Chapter 2](#llmops-golden-datasets) builds the set, and shows how a synthetic batch leaked into the few-shot examples in week 2 and inflated every score.

### What it felt like from the support desk

Sunil asks you to see launch week through a customer's eyes. Here's one cardholder's dispute journey, before the platform existed. Scores are out of 5, as Sunil's team rated them from the ticket.

```mermaid
journey
  title A dispute question in launch week
  section Asking
    Opens Pulse Assist: 4: Customer
    Asks about a ten-week-old charge: 3: Customer
  section Answer
    Told the window is 60 days: 1: Customer
    Asks again in different words: 2: Customer
    Told 120 days this time: 1: Customer
  section Escalation
    Opens a support ticket: 2: Customer, Support agent
    Agent checks the cardholder agreement: 3: Support agent
    Dispute filed by hand: 4: Support agent
```

Two answers, one ticket and a manual dispute: that's a conversation the assistant made *more* expensive, not less. It's why Rohini's favourite metric in month 7 isn't cost per conversation but **cost per resolved conversation** ([Chapter 9](#llmops-finops), [cheat sheet](#llmops-cheatsheet/h-cost-per-resolved-conversation)).

### The eight-month programme

Here's the plan you show Shantanu at the end of launch week. The calendar dates are placeholders so the chart renders; read them as month 1, month 2 and so on. The dependencies are real: nothing starts until the golden set exists.

```mermaid
gantt
  title FinPulse LLMOps programme, illustrative
  dateFormat YYYY-MM-DD
  axisFormat %b
  section Foundations
    Golden set pulse-golden-v3          :g1, 2026-01-05, 30d
    Exact match replaced by evaluators  :g2, 2026-01-05, 14d
  section Evaluation
    RAG triad and retrieval metrics     :e1, after g1, 30d
    Judge calibration with compliance   :e2, after e1, 30d
    Agent trajectory scoring            :e3, after e2, 30d
  section Delivery
    Prompt registry and CI eval gate    :d1, after e3, 30d
    Tracing, redaction and drift        :d2, after d1, 30d
  section Safety, cost, governance
    Guardrails and weekly red teaming   :s1, after d2, 30d
    APIM token limits and semantic cache :s2, after s1, 30d
    Risk tiers, register and evidence   :s3, after s2, 30d
```

## The 5-step loop

Every chapter is taught with the same five steps, in the same order:

```mermaid
flowchart LR
  s1["1 · The production AI crisis<br/>what went wrong, with numbers"]
  s2["2 · How it works under the hood<br/>analogies and diagrams"]
  s3["3 · Boundaries and anti-patterns<br/>when, when not, hard limits"]
  s4["4 · Metrics, datasets, thresholds<br/>formulas with worked numbers"]
  s5["5 · Azure and code<br/>Python, .NET, APIM, pipelines"]
  s1 --> s2 --> s3 --> s4 --> s5
  s5 -.->|"the next production failure"| s1
```

| Step | Section in each chapter | The question it answers | What you get |
|---|---|---|---|
| **1 · The crisis** | The production AI crisis | Why would anyone need this? | A FinPulse incident with timestamps, numbers and the people involved |
| **2 · Under the hood** | How it works under the hood | What's actually happening? | Plain English, an analogy, and diagrams of the real mechanism |
| **3 · Boundaries** | Boundaries, trade-offs and anti-patterns | When should I use it, when not, and where does it break? | When to use it, when NOT to (for example, an expensive synchronous judge on every live request), and hard limitations |
| **4 · Metrics** | Metrics, datasets and thresholds | How do I put a number on it? | Exact formulas with worked numbers, pass and fail gates, and rubric designs |
| **5 · Implementation** | Azure and code implementation | How do I build it? | The Foundry Evaluation SDK, Content Safety, APIM AI gateway policies, Application Insights with OpenTelemetry, GitHub Actions and Azure Pipelines, all with managed identity |

Every chapter then closes with a production checklist, two or three war stories, an interview corner, key takeaways and sources.

Step 4 is where this track earns its keep. Most LLM guides tell you a metric exists. Interviews, design reviews and audits are won on knowing its formula, its failure mode, and the threshold you'd defend in front of a CFO.

You'll meet the same callouts throughout: 🔗 **Deep dive** links to the exact section of another track; **Aha!** marks the moment an idea clicks; **Watch out!** flags a trap; **Interview tip**, **Try this yourself**, **Mini-challenge** (with a folded answer) and **War story** do what they say.

The FinPulse incidents are illustrative. They're the kinds of failure that happen in real LLM systems, told through one company. The evaluators, policies, standards and regulations are real, and they move quickly: the `azure-ai-evaluation` Python package was at 1.18.3 when this track was checked, several Foundry agent evaluators are still in preview, the AI Red Teaming Agent has no confirmed GA date, Content Safety groundedness detection is preview and retires on 2027-04-30, and the OpenTelemetry GenAI conventions are still in development. Check the current docs before you build.

> **Mini-challenge:** FinPulse's gate requires mean Groundedness of at least 4.0 *and* at least 90% of cases scoring 4 or above. Why have both? Wouldn't the mean alone do?

<details><summary>Answer</summary>

A mean hides the tail. Ten answers scoring 5, 5, 5, 5, 5, 5, 4, 4, 2 and 1 have a mean of 4.1, which passes, but two of ten customers got an answer that's barely supported by the documents. The pass-rate rule says at least 9 of 10 must score 4 or more, so this run fails. In a fintech the tail is where the complaints, and the regulators, live. The cheat sheet has [the full worked example](#llmops-cheatsheet/h-groundedness-and-faithfulness).

</details>

## The cross-link map

This track has one rule above all others: **define evaluation once, here, and link to the build where it lives.** When a chapter touches something another track already builds, it does three things:

1. It explains how to measure it, gate it and watch it in production.
2. It doesn't rebuild the pipeline, the agent or the policy from scratch.
3. It adds a callout linking to the exact section, like this:

> 🔗 **Deep dive:** How a beginner's first accuracy gate works in CI is in [Azure AI Playbook Ch 6 · The accuracy gate in CI](#azure-production/h-the-accuracy-gate-in-ci). [Chapter 6](#llmops-cicd-gates) turns it into a multi-metric gate with statistical confidence and safe rollouts.

Here's which tracks feed which parts of this one:

```mermaid
flowchart LR
  subgraph here["LLMOps and AI Evaluation track"]
    c15["Chapters 1 to 5<br/>datasets, RAG, judges, agents"]
    c67["Chapters 6 and 7<br/>gates, rollouts, telemetry"]
    c810["Chapters 8 to 10<br/>guardrails, cost, governance"]
  end
  rag["RAG and LLM Applications<br/>how the pipeline is built"]
  az["Azure AI Playbook<br/>first evals, guards, gateway"]
  ag["Agentic SDLC<br/>coding-agent evals and security"]
  sec["Security and Identity<br/>OWASP LLM, threat models"]
  sv["Services and System Design<br/>tracing, rollouts, caching"]
  ea["Enterprise Architecture<br/>AI governance, risk tiers"]
  rag -.->|"what to measure"| c15
  az -.->|"first steps"| c15
  ag -.->|"judge and golden tasks"| c15
  sv -.->|"tracing and canaries"| c67
  sec -.->|"attack mechanics"| c810
  ea -.->|"the why of governance"| c810
  az -.->|"cost and gateway basics"| c810
```

The tables below list every topic this track links out to, the exact sections, and what this track centralises instead of repeating. If you've read the linked section, skip to the right-hand column in the chapter.

### RAG and the Azure AI Playbook

| Topic | Where it's built | What this track centralises |
|---|---|---|
| **Building a RAG pipeline** | [The DocuMind AI story](#rag-story) and the RAG chapters: [hybrid search and reranking](#rag-hybrid-rerank), [chunking](#rag-chunking), [memory and security trimming](#rag-memory-security), [multimodal and latency](#rag-multimodal-latency) | Measuring each stage: Recall@K, MRR and NDCG for retrieval; groundedness and relevance for generation; how to tell a chunking failure from a prompt failure ([Ch 3](#llmops-rag-eval)) |
| **A first RAG app on Azure** | [Azure AI Playbook Ch 3 · Giving AI your data](#azure-rag-search); [Step 12: measuring retrieval, or you're just guessing](#azure-rag-search/h-step-12-measuring-retrieval-or-you-re-just-guessing) | The full RAG triad, graded relevance, and retrieval gates in CI ([Ch 3](#llmops-rag-eval), [Ch 6](#llmops-cicd-gates)) |
| **A first evaluation** | [Azure AI Playbook Ch 6 · Evaluation: prove it, don't feel it](#azure-production/h-7-evaluation-prove-it-don-t-feel-it); [The answer key: write it before you look](#azure-production/h-the-answer-key-write-it-before-you-look); [Foundry evaluations for free-text answers](#azure-production/h-foundry-evaluations-for-free-text-answers) | Golden-set design, contamination, versioning and statistical confidence ([Ch 2](#llmops-golden-datasets)); the evaluator chooser ([cheat sheet](#llmops-cheatsheet/h-the-evaluator-chooser)) |
| **A judge prompt** | [Azure AI Playbook · Judge / evaluator prompt](#azure-prompt-engineering/h-judge-evaluator) | Judge biases, rubric design, position swapping and calibration against humans with Cohen's kappa ([Ch 4](#llmops-llm-judge)) |
| **Guards before and after the model** | [Guard 4: Prompt Shields, the injection bouncer](#azure-production/h-guard-4-prompt-shields-the-injection-bouncer); [Guard 5: Content Safety for harmful content](#azure-production/h-guard-5-content-safety-for-harmful-content); [Groundedness detection: a second opinion after the model](#azure-production/h-groundedness-detection-a-second-opinion-after-the-model); [Built-in guardrails in Microsoft Foundry](#azure-production/h-built-in-guardrails-in-microsoft-foundry) | Guardrail layers as a measured system: false-positive rates, attack success rate and red-team cadence ([Ch 8](#llmops-guardrails)) |
| **Traces and alerts** | [Traces: OpenTelemetry and Foundry tracing](#azure-production/h-traces-opentelemetry-and-foundry-tracing); [Logs: one JSON line per event, no content](#azure-production/h-logs-one-json-line-per-event-no-content); [Alerts worth waking up for](#azure-production/h-alerts-worth-waking-up-for) | The GenAI attribute set, redaction at the source, TTFT and TPOT, drift and the feedback flywheel ([Ch 7](#llmops-telemetry)) |
| **Changing behaviour safely** | [Changing behaviour safely](#azure-production/h-changing-behaviour-safely); [Model versions, upgrades and retirements](#azure-models/h-part-6-versions-upgrades-and-retirements) | Prompt and model registries, regression gates on upgrades, shadow and canary for LLMs ([Ch 6](#llmops-cicd-gates)) |
| **Token cost and the gateway** | [Tokens and cost: every lever that cuts the bill](#azure-tokens-cost/h-part-6-every-lever-that-cuts-the-bill); [API Management: the cost referee](#azure-tokens-cost/h-api-management-the-cost-referee); [Chargeback per tenant or team](#azure-tokens-cost/h-chargeback-per-tenant-or-team); [API Management as your AI gateway](#azure-production/h-api-management-as-your-ai-gateway) | Per-tenant token limits as an incident control, semantic-cache hit-rate and false-hit testing, cost per resolved conversation ([Ch 9](#llmops-finops)) |
| **Routers and cascades** | [Model routers vs your own cascade](#azure-models/h-part-5-model-routers-vs-your-own-cascade); [Cheap first: routers and cascades](#azure-agents/h-cheap-first-routers-and-cascades) | Proving that routing easy queries to a small, cheap model doesn't lower quality: a per-route eval gate ([Ch 9](#llmops-finops)) |

### Security and threat modelling

| Topic | Where it's built | What this track centralises |
|---|---|---|
| **Prompt injection mechanics** | [Security Ch 8 · LLM01 Prompt Injection](#sec-owasp-llm/h-llm01-prompt-injection); [Agentic SDLC Ch 11 · Prompt injection: when data becomes instructions](#agentic-security/h-prompt-injection-when-data-becomes-instructions) | Measuring defences: adversarial golden cases, attack success rate, and the weekly red-team run ([Ch 8](#llmops-guardrails)) |
| **Excessive agency** | [Security Ch 8 · LLM06 Excessive Agency](#sec-owasp-llm/h-llm06-excessive-agency); [Agentic SDLC Ch 11 · Excessive agency](#agentic-security/h-excessive-agency) | Agent-safety evaluators such as Prohibited Actions, and the fee-waiver incident ([Ch 5](#llmops-agent-eval), [Ch 8](#llmops-guardrails)) |
| **Unbounded consumption** | [Security Ch 8 · LLM10 Unbounded Consumption](#sec-owasp-llm/h-llm10-unbounded-consumption) | The $120K weekend as an LLM10 incident: token limits, retry budgets and per-tenant alerts ([Ch 9](#llmops-finops)) |
| **The OWASP LLM list** | [Security cheat sheet · OWASP Top 10 for LLM Applications 2025](#sec-cheatsheet/h-owasp-top-10-for-llm-applications-2025) | Which evaluator or guardrail measures each item ([cheat sheet](#llmops-cheatsheet/h-guardrail-layers)) |
| **Red-team test plans** | [Security Ch 8 · Template 4: AI red-team test plan](#sec-owasp-llm/h-template-4-ai-red-team-test-plan-short-form); [Agentic SDLC Ch 11 · Red-team test plan](#agentic-security/h-6-red-team-test-plan) | Automated red teaming with the AI Red Teaming Agent, ASR as a release gate, and scheduled runs ([Ch 8](#llmops-guardrails)) |
| **Threat modelling** | [Security Ch 6 · Practical threat modelling with STRIDE](#sec-threat-modeling) | Turning each threat into an adversarial golden case and a red-team strategy ([Ch 8](#llmops-guardrails)) |

### Agents and the Agentic SDLC

| Topic | Where it's built | What this track centralises |
|---|---|---|
| **Why vibes aren't evidence** | [Agentic SDLC Ch 12 · Why vibes aren't evidence](#agentic-evals/h-why-vibes-aren-t-evidence) | The same argument for customer-facing AI, with fintech stakes ([Ch 1](#llmops-why)) |
| **Golden tasks and grading** | [Agentic SDLC Ch 12 · Building the suite: golden tasks from your own history](#agentic-evals/h-building-the-suite-golden-tasks-from-your-own-history); [Grading methods](#agentic-evals/h-grading-methods) | Golden sets for conversations and agent trajectories, not code changes ([Ch 2](#llmops-golden-datasets), [Ch 5](#llmops-agent-eval)) |
| **Judge rubric and calibration** | [Agentic SDLC Ch 12 · The LLM-as-judge rubric](#agentic-evals/h-4-the-llm-as-judge-rubric); [The calibration procedure](#agentic-evals/h-5-the-calibration-procedure) | Bias tests, kappa thresholds and judge drift for customer answers ([Ch 4](#llmops-llm-judge)) |
| **The lethal trifecta** | [Agentic SDLC Ch 11 · The lethal trifecta](#agentic-security/h-the-lethal-trifecta) | Scoring whether an agent's trajectory crossed private data, untrusted content and an outbound action ([Ch 5](#llmops-agent-eval), [Ch 8](#llmops-guardrails)) |

### Services, system design and caching

| Topic | Where it's built | What this track centralises |
|---|---|---|
| **Correlation and trace IDs** | [Services Ch 4 · Correlation ID, trace ID, span ID, request ID](#services-observability/h-correlation-id-trace-id-span-id-request-id-untangling-the-words); [W3C Trace Context: the passport stamp](#services-observability/h-w3c-trace-context-the-passport-stamp) | Joining a trace to its evaluation scores and user feedback ([Ch 7](#llmops-telemetry)) |
| **Sampling** | [Services Ch 4 · Sampling: you can't keep everything](#services-observability/h-sampling-you-can-t-keep-everything) | Sampling for online evaluation: stratified by tenant, intent and risk, not just by rate ([Ch 7](#llmops-telemetry)) |
| **Canary and blue-green** | [Services Ch 9 · Strategy 3: Blue-green](#services-deployments/h-strategy-3-blue-green); [Strategy 4: Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting) | Canaries judged on groundedness and thumbs-down, not only on errors ([Ch 6](#llmops-cicd-gates)) |
| **Shadow traffic** | [Services Ch 9 · Dark launches and shadow traffic](#services-deployments/h-dark-launches-and-shadow-traffic) | Shadow-scoring a new model on live questions before any customer sees it ([Ch 6](#llmops-cicd-gates)) |
| **Automated rollback** | [Services Ch 9 · Automated rollback: let the robots pull the brake](#services-deployments/h-automated-rollback-let-the-robots-pull-the-brake) | Rollback triggered by online quality scores ([Ch 6](#llmops-cicd-gates)) |
| **Caching theory** | [System Design Ch 6 · TTLs: how long is fresh enough?](#sd-caching/h-4-ttls-how-long-is-fresh-enough); [Invalidation: the hard part](#sd-caching/h-5-invalidation-the-hard-part) | Semantic caching: similarity thresholds, staleness when a policy changes, and the false-hit rate ([Ch 9](#llmops-finops)) |
| **Retries** | [System Design Ch 8 · Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets); [How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm) | The retry loop behind the $120K weekend, and token-aware retry budgets ([Ch 9](#llmops-finops)) |

### Governance and finance

| Topic | Where it's built | What this track centralises |
|---|---|---|
| **AI governance, the why** | [Enterprise Architecture Ch 8 · AI governance: a front door, not a wall](#ea-data-ai/h-ai-governance-a-front-door-not-a-wall) | The engineering evidence behind each governance decision ([Ch 10](#llmops-governance)) |
| **Risk tiering** | [EA Ch 8 · Risk tiering: four tiers, mapped to the law](#ea-data-ai/h-risk-tiering-four-tiers-mapped-to-the-law) | Which gates and evaluators each tier requires before release ([Ch 10](#llmops-governance)) |
| **Evaluation evidence** | [EA Ch 8 · Evaluation evidence: prove it, don't feel it](#ea-data-ai/h-evaluation-evidence-prove-it-don-t-feel-it) | What the evidence actually contains: eval runs, golden-set versions, kappa, ASR, release approvals ([Ch 10](#llmops-governance)) |
| **The EU AI Act timeline** | [EA Ch 8 · The EU AI Act timeline, with the hedge](#ea-data-ai/h-the-eu-ai-act-timeline-with-the-hedge) | The dates as amended by the Digital Omnibus, mapped to logs, documentation and monitoring duties ([Ch 10](#llmops-governance), [cheat sheet](#llmops-cheatsheet/h-the-governance-mapping-table)) |
| **AI unit economics** | [EA Ch 8 · The cost of AI: unit economics, not surprise invoices](#ea-data-ai/h-the-cost-of-ai-unit-economics-not-surprise-invoices) | Cost per resolved conversation, per tenant and per route, measured every day ([Ch 9](#llmops-finops)) |
| **Disputes and chargebacks** | [Finance Ch 1 · Chargebacks: the customer's bank takes the money back](#fin-payments/h-chargebacks-the-customer-s-bank-takes-the-money-back); [Idempotency keys: making "pay" safe to retry](#fin-payments/h-idempotency-keys-making-pay-safe-to-retry) | What Pulse Agent's `create_dispute` tool must get right, and how to score it ([Ch 5](#llmops-agent-eval)) |
| **Audit logs and explainability** | [Finance Ch 3 · WORM audit logs: the tape nobody can rewind](#fin-compliance/h-worm-audit-logs-the-tape-nobody-can-rewind); [Explainability: every decision can be replayed](#fin-compliance/h-explainability-every-decision-can-be-replayed) | Replaying an AI decision from its trace, prompt version and model version ([Ch 10](#llmops-governance)) |

### Tracks still to come

The Observability and SRE track is coming later. When it lands, SLOs, burn-rate alerts, KQL depth and incident command will live there, and [Chapter 7](#llmops-telemetry) will link to it for everything that isn't specific to LLMs. Until then, this track covers the LLM signals and points you to the Services track for tracing basics.

> **Watch out!** The most common duplication on any AI team is two evaluation stacks: one the app team built for RAG, one the platform team built for agents, with different metric names and thresholds. FinPulse had three by month 2. The fix is the same as on this site: one set of definitions, owned centrally, and everyone links to it.

## Master table of contents

| # | Page | One line |
|---|---|---|
| — | [The FinPulse AI story and cross-link map](#llmops-story) | The premise, cast, crisis map, lifecycle and every link out of this track (you are here) |
| — | [LLMOps and AI evaluation cheat sheet](#llmops-cheatsheet) | Every metric with its formula and a worked example, the evaluator chooser, gates, rollouts, guardrails, FinOps levers and governance mapping |
| 1 | [Why traditional DevOps and MLOps break for LLMs](#llmops-why) | Non-determinism, exact match's failure, the evaluation pyramid, and what to measure first |
| 2 | [Golden evaluation datasets and synthetic data](#llmops-golden-datasets) | Building `pulse-golden-v3`: real, synthetic and adversarial cases, contamination and versioning |
| 3 | [Evaluating RAG: the RAG triad and retrieval metrics](#llmops-rag-eval) | Recall@K, MRR, NDCG, groundedness and relevance, and telling retriever failures from generator failures |
| 4 | [LLM-as-a-judge, rubrics and human calibration](#llmops-llm-judge) | Verbosity, position and self-preference bias; rubric design; kappa from 0.31 to 0.72 |
| 5 | [Evaluating autonomous agents and tool-use workflows](#llmops-agent-eval) | Trajectories, tool-call accuracy, task completion, efficiency and agent safety |
| 6 | [Continuous evaluation in CI/CD, versioning and safe rollouts](#llmops-cicd-gates) | Prompt and model registries, eval gates, shadow, canary and rollback |
| 7 | [Production telemetry, tracing and drift detection](#llmops-telemetry) | OpenTelemetry GenAI traces, redaction, TTFT and TPOT, drift and the feedback flywheel |
| 8 | [Runtime guardrails, red teaming and adversarial defence](#llmops-guardrails) | Guardrail layers, Prompt Shields, the AI Red Teaming Agent and attack success rate |
| 9 | [AI FinOps, latency engineering and semantic caching](#llmops-finops) | Token limits, semantic and prompt caching, routing, and cost per resolved conversation |
| 10 | [Enterprise AI governance, compliance and auditability](#llmops-governance) | Risk tiers, registers, lineage and evidence for NIST AI RMF, ISO/IEC 42001 and the EU AI Act |
| I | [Interview bank · Tier 1](#llmops-interview-tier1) | Core metrics, the RAG triad and prompt versioning (Q1–Q16) |
| II | [Interview bank · Tier 2](#llmops-interview-tier2) | Judge biases, CI/CD gates, tracing and semantic caching (Q17–Q38) |
| III | [Interview bank · Tier 3](#llmops-interview-tier3) | Agent evaluation, red teaming, AI FinOps and global compliance (Q39–Q56) |

The whole track on one page:

```mermaid
mindmap
  root((LLMOps and AI Evaluation))
    Foundations
      Why DevOps breaks
      Golden datasets
      Synthetic data and contamination
    Evaluation in depth
      RAG triad
      Retrieval metrics
      LLM as a judge
      Agent trajectories
    Delivery and observability
      Prompt and model registry
      Eval gates in CI and CD
      Shadow and canary
      OTel GenAI tracing
      Drift and feedback
    Safety cost governance
      Guardrail layers
      Red teaming and ASR
      Token limits and caching
      Risk tiers and evidence
```

## Choose your reading path

Start from what you need this month:

```mermaid
flowchart TB
  q{"What do you need first?"}
  p1["AI engineer<br/>1, 2, 3, 6,<br/>then cheat sheet"]
  p2["Platform or SRE<br/>6, 7, 9,<br/>then 8 and 3"]
  p3["Security or red team<br/>8, 5, 2,<br/>then 10"]
  p4["Architect or lead<br/>story, 1, 6, 9, 10,<br/>then the rest"]
  p5["Interview soon<br/>cheat sheet, then<br/>the three banks"]
  q -->|"I build the app"| p1
  q -->|"I run the platform"| p2
  q -->|"I attack and defend it"| p3
  q -->|"I own the strategy"| p4
  q -->|"I have an interview"| p5
```

| You are | Read in this order | Why |
|---|---|---|
| **An AI engineer** | This page → [1](#llmops-why) → [2](#llmops-golden-datasets) → [3](#llmops-rag-eval) → [4](#llmops-llm-judge) → [6](#llmops-cicd-gates) → [cheat sheet](#llmops-cheatsheet) | You write the prompts and the pipelines. Start with how to measure them, then how to stop a bad change reaching customers. |
| **A platform engineer or SRE** | [6](#llmops-cicd-gates) → [7](#llmops-telemetry) → [9](#llmops-finops) → [8](#llmops-guardrails) → [3](#llmops-rag-eval) | You run the gateway, the pipelines and the dashboards. Start with gates and traces, then cost and guardrails. |
| **A security engineer or red-teamer** | [8](#llmops-guardrails) → [5](#llmops-agent-eval) → [2](#llmops-golden-datasets) → [10](#llmops-governance), plus [Security Ch 8](#sec-owasp-llm) | You attack the system and prove the defences hold. Agents are where attacks become actions. |
| **An architect or engineering lead** | This page → [1](#llmops-why) → [6](#llmops-cicd-gates) → [9](#llmops-finops) → [10](#llmops-governance) → [Tier 3](#llmops-interview-tier3) | You choose the platform, the gates and the budget. Each decision is expensive to reverse, so read the boundaries sections first. |
| **Preparing for an interview** | [Cheat sheet](#llmops-cheatsheet) → [Tier 1](#llmops-interview-tier1) → [Tier 2](#llmops-interview-tier2) → [Tier 3](#llmops-interview-tier3), dipping into chapters when an answer feels thin | Interviewers probe the pairs people confuse: groundedness vs relevance, recall vs precision, offline vs online eval, judge vs human, TTFT vs TPOT, semantic cache vs prompt cache. |

## Vocabulary

| Term | Plain meaning | Taught in |
|---|---|---|
| **LLMOps** | The practices and platform for shipping, evaluating, monitoring and governing LLM applications and agents | [Ch 1](#llmops-why) |
| **Golden set** | A versioned set of test cases with known-good answers, contexts or rubrics; FinPulse's is `pulse-golden-v3` | [Ch 2](#llmops-golden-datasets) |
| **Contamination** | Test cases leaking into prompts, few-shot examples or training data, which inflates scores | [Ch 2](#llmops-golden-datasets) |
| **Online evaluation** | Scoring sampled production traffic after release; Foundry calls it continuous evaluation | [Ch 7](#llmops-telemetry) |
| **RAG triad** | Three checks for RAG: is the context relevant, is the answer grounded in it, and does the answer address the question | [Ch 3](#llmops-rag-eval) |
| **Groundedness** | How well an answer's claims are supported by the retrieved context; RAGAS calls its version Faithfulness | [Ch 3](#llmops-rag-eval) |
| **Relevance** | How well the answer addresses the question that was asked | [Ch 3](#llmops-rag-eval) |
| **Recall@K** | The share of all relevant documents that appear in the top K results | [Ch 3](#llmops-rag-eval) |
| **Precision@K** | The share of the top K results that are relevant | [Ch 3](#llmops-rag-eval) |
| **MRR** | Mean reciprocal rank: how high the first relevant result appears, averaged over queries | [Ch 3](#llmops-rag-eval) |
| **NDCG** | Normalised discounted cumulative gain: a ranking score that rewards highly relevant results near the top | [Ch 3](#llmops-rag-eval) |
| **LLM-as-a-judge** | Using a model with a rubric to grade another model's output | [Ch 4](#llmops-llm-judge) |
| **Verbosity bias** | A judge's tendency to prefer longer answers | [Ch 4](#llmops-llm-judge) |
| **Self-preference bias** | A judge's tendency to prefer answers from its own model family | [Ch 4](#llmops-llm-judge) |
| **Cohen's kappa** | Agreement between two raters corrected for chance; 0 is chance, 1 is perfect | [Ch 4](#llmops-llm-judge) |
| **Trajectory** | The sequence of reasoning steps and tool calls an agent takes to reach its result | [Ch 5](#llmops-agent-eval) |
| **Tool Call Accuracy** | Whether an agent called the right tools with the right arguments; a Foundry built-in evaluator | [Ch 5](#llmops-agent-eval) |
| **Prompt registry** | A versioned store of prompts with owners, changelogs and the scores each version shipped with | [Ch 6](#llmops-cicd-gates) |
| **Eval gate** | A pipeline step that fails a build when evaluation scores fall below thresholds | [Ch 6](#llmops-cicd-gates) |
| **Canary** | Sending a small share of real traffic to a candidate, with automatic rollback | [Ch 6](#llmops-cicd-gates) |
| **GenAI semantic conventions** | OpenTelemetry's standard attribute names for model calls, such as `gen_ai.provider.name` and `gen_ai.usage.input_tokens` | [Ch 7](#llmops-telemetry) |
| **TTFT** | Time to first token: how long the user waits before anything appears | [Ch 7](#llmops-telemetry), [Ch 9](#llmops-finops) |
| **TPOT** | Time per output token after the first: how fast the answer streams | [Ch 7](#llmops-telemetry), [Ch 9](#llmops-finops) |
| **Drift** | A change over time in inputs, retrieved content or outputs that makes past evaluations less valid | [Ch 7](#llmops-telemetry) |
| **Guardrail** | A control before, during or after the model that blocks or modifies unsafe input or output; Foundry's name for its Content Safety feature set | [Ch 8](#llmops-guardrails) |
| **Prompt Shields** | Azure AI Content Safety's detector for user prompt attacks and document (indirect) attacks | [Ch 8](#llmops-guardrails) |
| **Indirect prompt injection** | Instructions hidden in content the model reads, such as an uploaded statement | [Ch 8](#llmops-guardrails) |
| **Red teaming** | Attacking your own system on purpose to find failures; automated in Foundry by the AI Red Teaming Agent, built on PyRIT | [Ch 8](#llmops-guardrails) |
| **ASR** | Attack success rate: successful attacks divided by attempted attacks | [Ch 8](#llmops-guardrails) |
| **AI gateway** | An API gateway in front of model endpoints that enforces token limits, caching, safety and metrics; at FinPulse, `apim-finpulse` | [Ch 9](#llmops-finops) |
| **Semantic cache** | A cache that returns a stored answer when a new question is similar enough to an old one | [Ch 9](#llmops-finops) |
| **Cost per resolved conversation** | Total AI cost divided by conversations resolved without a human; FinPulse's north-star cost metric | [Ch 9](#llmops-finops) |
| **Risk tier** | A classification of an AI use case by potential harm, which decides the controls it needs | [Ch 10](#llmops-governance) |
| **NIST AI RMF** | The US National Institute of Standards and Technology's voluntary AI Risk Management Framework (1.0), with the Generative AI Profile NIST AI 600-1 | [Ch 10](#llmops-governance) |
| **ISO/IEC 42001** | The international standard for an AI management system, adopted in Europe as EN ISO/IEC 42001:2026 | [Ch 10](#llmops-governance) |
| **EU AI Act** | Regulation (EU) 2024/1689, as amended by the Digital Omnibus, Regulation (EU) 2026/1744 | [Ch 10](#llmops-governance) |
| **DSPM for AI** | Microsoft Purview's Data Security Posture Management for AI, formerly called "AI Hub" | [Ch 10](#llmops-governance) |

## A promise before you begin

This track won't tell you that evaluation is important and leave it there. It'll show you exactly what to measure, with which formula, at which threshold, in which pipeline step, and what to do when the number goes red.

It also won't pretend FinPulse gets everything right. Lata's first synthetic batch contaminates the few-shot examples. The first judge is biased and nobody notices for a month. A content-recording switch left on after a debugging session puts card numbers into 2,317 trace spans. That's what building an evaluation culture looks like: each mistake becomes a test case.

The goal isn't to memorise evaluator names. It's to look at any AI system and ask, for each change that could reach a customer: what would tell us it got worse, how quickly would we know, and who could stop it?

Back to launch week. Two answers to one question, a test suite that failed the right answers, and three lines on a whiteboard. Let's start with why the tools that work for every other kind of software stopped working here.

**Next:** [Chapter 1 · Why traditional DevOps and MLOps break for LLMs](#llmops-why)

## Sources

- Microsoft Learn, "Observability in generative AI" (Foundry evaluation, continuous evaluation, scheduled red teaming and tracing), learn.microsoft.com/azure/foundry/concepts/observability.
- Microsoft Learn, "Built-in evaluators" (Foundry), learn.microsoft.com/azure/foundry/concepts/built-in-evaluators.
- Microsoft Learn, "AI Red Teaming Agent", learn.microsoft.com/azure/foundry/concepts/ai-red-teaming-agent.
- PyPI, `azure-ai-evaluation` (version 1.18.3 at the time of checking), pypi.org/project/azure-ai-evaluation.
- Microsoft Learn, "What is Azure AI Content Safety?", learn.microsoft.com/azure/ai-services/content-safety/overview.
- Microsoft Learn, "AI gateway capabilities in Azure API Management", learn.microsoft.com/azure/api-management/genai-gateway-capabilities.
- Microsoft Learn, "Enable Azure Monitor OpenTelemetry" (Microsoft OpenTelemetry Distro), learn.microsoft.com/azure/azure-monitor/app/opentelemetry-enable.
- OpenTelemetry, GenAI semantic conventions (now maintained in github.com/open-telemetry/semantic-conventions-genai) and the attribute registry at opentelemetry.io/docs/specs/semconv/registry/attributes/gen-ai.
- RAGAS documentation, "Available metrics", docs.ragas.io/en/stable/concepts/metrics/available_metrics.
- Lianmin Zheng and others, "Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena", arXiv 2306.05685.
- NIST, AI Risk Management Framework 1.0, and NIST AI 600-1, Generative AI Profile, nist.gov/itl/ai-risk-management-framework.
- ISO/IEC 42001:2023, "Artificial intelligence — Management system", iso.org; adopted as EN ISO/IEC 42001:2026.
- EUR-Lex, Regulation (EU) 2024/1689 (the AI Act) and Regulation (EU) 2026/1744 (the Digital Omnibus on AI), eur-lex.europa.eu.
- OWASP Top 10 for LLM Applications 2025, genai.owasp.org/llm-top-10.
