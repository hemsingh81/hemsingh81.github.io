---
title: The FinPulse AI story and cross-link map
track: LLMOps and AI Evaluation
date: 2026-12-02
summary: The background, people, list of crises and LLMOps lifecycle for a course told as a story. It covers testing, releasing, monitoring, securing and governing LLM apps and agents. It also maps where every related topic lives on this site.
---

On Thursday evening, FinPulse AI celebrates its new AI assistant, with cake and a speech. The next morning, the phone rings for the first time, and the caller hasn't phoned to say congratulations. After this page, you know the company, its people and its ten crises. And you can choose the chapter that you need first.

## Learning objectives

After reading this page, you'll be able to:

- Explain what LLMOps and AI evaluation mean
- Describe the FinPulse story and the people in it
- Find the chapter that deals with a given production problem
- Explain the LLMOps lifecycle
- Choose a reading path for your role

## In short

This track teaches **LLMOps and AI evaluation**. LLMOps (large language model operations) means running AI apps safely after you build them. Evaluation means testing how good their answers are.

You will learn to:

- prove that an LLM app or agent (a program where the AI can use tools) is good enough to release;
- keep proving it after every change;
- notice when it slowly gets worse.

The topics are:

- golden datasets (checked test cases with known good answers);
- testing RAG (the AI reads your documents before it answers) and agents;
- LLM-as-a-judge (one model grades another model);
- evaluation gates in CI/CD (the automatic build and release pipeline);
- tracing and drift (slow change over time);
- guardrails (safety filters) and red teaming (attacking your own system to find weak points);
- AI FinOps (managing AI cost);
- the governance proof that regulators and large customers now ask for.

One story teaches all of it. You are the new principal LLMOps architect at **FinPulse AI**, a US fintech (finance technology company). It has just released two things: an assistant for customers and an agent that acts on its own. Both were tested only by "trying it and seeing".

This track is the **authority on evaluation and LLMOps for the whole site**. Other tracks build things:

- the RAG and LLM Applications track builds retrieval (document search) pipelines;
- the Azure AI Playbook builds a first Azure AI app;
- the Agentic SDLC track builds coding agents.

Sometimes they need to answer "is it good, and how do we know?". Then they link here. This page shows where each topic lives. It also shows what this track explains once, so the other tracks do not have to.

Every chapter follows the same steps:

1. A problem with AI in production (the live system).
2. How it works inside.
3. The limits and the common mistakes.
4. The measures, with worked numbers.
5. How to build it on Azure, in Python, C#, APIM policy XML and pipeline YAML.

At the end, you can do three things:

- design an evaluation plan on a whiteboard;
- defend every threshold (pass mark) with a number;
- explain to a CFO, a regulator or interviewers why "it looked fine when I tried it" is not proof.

## Words you need

| Word | Simple meaning |
|---|---|
| LLM | Large language model, the AI that writes text |
| Prompt | The instructions and question you send to the model |
| Token | A small piece of text. Models count and charge by tokens. |
| RAG | The system finds documents first. Then the model answers from them. |
| Agent | An AI program that can call tools and take actions |
| Golden set | Checked test cases with known good answers |
| Gate | A pipeline step that stops a release when scores are low |
| Judge | A model that grades another model's answer |
| Groundedness | How well the documents support the answer |
| Trace | A record of everything that happened for one request |
| Guardrail | A control that blocks unsafe input or output |
| Jailbreak | A trick that makes the model break its rules |
| Production | The live system that real customers use |

## Launch week: twenty prompts and a green dashboard

Five days in the office, and each one brings something new that nobody can explain.

### Monday, 10:10: "It said two different things"

You have been at FinPulse for seventy minutes. Your entry badge works, but your laptop does not. Pankaj, the customer success lead, is already at your desk. He has two screenshots on his phone.

Two customers asked Pulse Assist, FinPulse's new AI assistant, the same thing. Can they still dispute (officially question) a card charge from ten weeks ago?

- The first customer was told yes. Disputes are accepted within 120 days of the statement date.
- The second was told no. The limit is 60 days, and they should "contact your bank".

For that customer, FinPulse *is* the bank. The cardholder agreement says 120 days for that card.

"We launched on Thursday," Pankaj says. "I have had forty-one tickets like this. My team does not trust it any more. And my team should be recommending it."

You open the settings.

- Temperature (how random the answers are) is 0.9. It was copied from an early test version.
- The retriever (the part that searches documents) returns the top five chunks (small pieces of documents).
- Two policy pages are almost the same. One is current. One belongs to an old card product that was replaced.
- Small changes in the wording of a question change which page ranks higher.

So every answer is picked with some chance, from slightly different documents. Nothing is *broken*. The system works exactly as it was built.

This is how one question gets two answers:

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

That last note is the real problem. The logs do not keep the chunks, the prompt version or the model version. So you only know *why* because you repeated the problem yourself.

### Tuesday, 14:00: the test suite that failed correct answers

On Tuesday, Nikhil comes to find you. He is the AI engineer who built and released Pulse Assist. He has not slept since Thursday, and he looks very tired.

"I tested it," he says, before you ask. "Twenty prompts. I tried each one myself in the playground (a test screen). The answers were right, and Anita approved it."

He is telling the truth. FinPulse had no evaluation process. Nobody asked him for one. Trying twenty prompts by hand was the whole process.

At the weekend, Nikhil wrote an automatic test suite (a set of tests). It has his twenty prompts, each with an expected answer. It compares them by exact string match (every character must be the same). He shows you the result. Seventeen of twenty fail.

You read the failures together.

- Fifteen of the seventeen are correct answers in different words. One says "You have 120 days". The other says "Disputes can be raised up to 120 days after the statement date".
- Two are really wrong.

Exact match cannot tell these two groups apart. So the suite does not help at all. It reports errors on fifteen good answers. It would also pass a wrong answer that used the expected words.

"So tests don't work for LLMs," Nikhil says.

"Exact-match tests do not work for free text," you say. "The answer is not fewer tests. We need tests that score meaning, grounding (support in the documents) and safety. Use exact match only for things that are really exact: amounts, dates, account IDs." That is [Chapter 1](#llmops-why).

> **Aha!** Nikhil did not skip testing. He used the only kind of testing FinPulse had. That kind was made for deterministic software (the same input always gives the same output). An LLM app is different. Its output changes by chance, and its documents change too. It needs proof from many cases, not pass or fail on twenty.

### Wednesday: green dashboards, red customers

On Wednesday morning, Suresh shows his monitoring dashboard on the big screen. He leads SRE (keeping services running) and observability (seeing what the system does). Every tile is green.

- Availability (time the service is up): 99.97%.
- p95 latency (95 of 100 requests are faster than this): 2.1 seconds.
- Error rate: 0.02%.

"From my side," he says, "the launch was perfect."

Pankaj, at the back of the room, now has sixty-three tickets.

Both of them are right. Suresh's dashboards measure the usual failures of web services: errors, timeouts and slowness. An LLM app can fail in a new way.

It returns HTTP 200 (success), on time, with a smooth, confident, wrong answer. There is no groundedness score and no thumbs-down rate. So only Pankaj's inbox shows the quality problem.

Anita is VP Engineering and head of the AI platform. She asks the question that starts every chapter of this track: "Is it good?"

Nobody can answer with a number. There is no labelled test set (cases marked with correct answers). There is no baseline (starting score to compare with).

There is no score. The best answer anyone gives is "It is mostly good". "Mostly" is not enough for a product that tells people what they can do with their money.

### Thursday, 16:00: "Can we turn on the agent?"

On Thursday afternoon, Rajesh, the CEO, joins the short daily meeting. He has had a good week with investors. The press release names Pulse Assist. It also names **Pulse Agent**, which will file disputes and change card limits for the customer. It should leave pilot (small trial) next month.

"Can we turn on the agent for everyone?" he asks.

Nobody speaks. Pulse Agent uses the same untested prompts and retriever as Pulse Assist. It also has tools that move money.

Shweta leads security and the red team (the people who attack the system to test it). She says what everyone is thinking: "The assistant cannot even agree with itself about a dispute time limit. I do not want the agent *filing* disputes yet."

You give Rajesh the honest answer. "Not until we can measure it. Give us a golden set, a gate and a trace for every answer. Then we will turn it on with numbers, not hope."

Rajesh asks only one more question: "How long?" "The first real test set in four weeks. The whole platform in eight months."

This is the week that people will remember:

```mermaid
timeline
  title Launch week at FinPulse
  Monday : Same dispute question, two answers : No trace of what was retrieved
  Tuesday : Exact-match suite fails 15 correct answers : Trying 20 prompts by hand was the whole process
  Wednesday : Every SRE tile green : 63 tickets in the support queue
  Thursday : Can we turn on the agent? : Not until we can measure it
  Friday : Three rules on the whiteboard
```

### Friday: what you write on the whiteboard

On Friday, you bring the important people into one room:

- Anita and Nikhil;
- Swati, just named evaluation and quality lead;
- Suresh, Shweta and Pankaj;
- Seema, the CFO;
- Prakash, head of compliance (following laws and rules) and AI governance.

You draw Pulse Assist and Pulse Agent as you understand them after four days. Half of the arrows end in question marks. Then you write three rules below the drawing.

> 1. **Measure, don't feel.** Every prompt, model, retriever or tool change needs a score before it reaches production. The score uses a versioned golden set (each version is saved). A gate can say no.
> 2. **Grade the evidence, not the string.** Score meaning, grounding, task success and safety. Use exact match only for things that are really exact.
> 3. **Every answer leaves a trace.** One ID links the prompt version, model version, chunks, tool calls, tokens and scores. It holds no card numbers.

Suresh adds a smaller fourth rule in the corner: **Production is the biggest eval set you'll ever have.** (Eval is short for evaluation.)
"Sixty-three tickets is a labelled dataset," he says. "We just were not collecting it."

Swati raises her hand. "Before we start: we have zero labelled test cases. Compliance wants high quality. Labelling by people at that quality would take months."

That is the problem for week 2. You write it on the board and draw a box around it.

> **Watch out!** You will see Nikhil often in this track, mostly in the first and sixth chapters. He released the app and, later, merged a prompt edit. He is not the bad person in this story. FinPulse had no golden set, no gate and no registry (a list of versions). The real problem is a system that lets one engineer release an untested prompt to a million customers. Fix the system. Then the next engineer cannot make the same mistake.

## The premise

Two AI products, about 1.5 million cardholders, and no shared answer to one short question: is it good?

### What FinPulse AI is

FinPulse AI is a US fintech. It offers debit and credit cards, a spending account, card controls and a budgeting app. All of them are made for mobile first. It is eight years old and regulated through its partner bank. It will soon expand into the EU.

Its AI story is common in companies today. "Our competitors had an assistant, so we needed one too, and fast," Rajesh tells you.

"And how do we know that it's good?" you ask. Rajesh looks at Anita. Anita looks at the table.

"The assistant only talks," Rajesh says. "What can go wrong with talking?"

"Ask the customer who was told 60 days," says Pankaj.

So read the last column first. It says where each part can hurt somebody.

| Part of the estate | What it is | Why it matters to LLMOps |
|---|---|---|
| **Pulse Assist** | An assistant for customers in the app and on the web. It answers account, card and policy questions. It uses RAG over policy documents, fee lists, cardholder agreements and help articles. | Wrong but smooth answers about money. It caused the first evaluation crises. |
| **Pulse Agent** | An agent that acts on its own. It disputes transactions and updates card limits. It uses tools such as `get_transactions`, `create_dispute` and `update_card_limit`. | It acts, not only answers. We must score its path, its tool choice and excessive agency (too much power to act). |
| **Knowledge base** | Policy and product documents indexed in Azure AI Search (now branded "Foundry IQ (Azure AI Search)" on Microsoft Learn) | Old or replaced documents cause confident wrong answers |
| **Models** | Azure OpenAI deployments in Microsoft Foundry: a flagship (top) GPT-5.x deployment at launch, later GPT-6.x | Model upgrades change behaviour. Fixed versions and repeat tests matter. |
| **Platform** | Container Apps for the APIs, Application Insights `appi-finpulse` and, later, the APIM AI gateway `apim-finpulse` in front of Foundry project `finpulse-prod` | Telemetry (monitoring data), guardrails, token limits and caching (saved answers) live here |
| **Customers** | Card users, plus small-business accounts and a few large partner companies that build FinPulse cards into their products | Cost, misuse and proof are needed for each tenant (separate customer organisation) |

> **Why Azure AI Search, and not a separate vector database?** Customers ask in their own words, but fee lists and agreements are full of exact names. AI Search looks for words and meaning and reranks the result, in one call. A pure vector search often misses codes and names. **I'd change when** the policy texts are in PostgreSQL already, with a few hundred thousand chunks. Then pgvector saves one service. [Duel in detail](#why-ai/h-ai-search-or-a-vector-database)

These are FinPulse's numbers. They are all illustrative (examples):

| Measure | Value |
|---|---|
| Cardholders | About 1.5 million |
| Pulse Assist conversations | About 45,000 a day at launch |
| Pulse Agent | Pilot with about 5% of customers |
| Knowledge base | About 3,800 policy and help documents |
| Engineers | About 120, in ten teams |
| AI platform team at the start | Nikhil, two engineers, and now you |

At this size, a small mistake isn't small. For example, 1 wrong conversation in 1,000 still means 45 people every day.

### Why evaluation needs one home

Before this track, evaluation was spread over many places on this site:

- The Azure AI Playbook shows a first accuracy gate and a first Foundry evaluation.
- The Agentic SDLC track tests coding agents with golden tasks and a judge rubric (scoring guide).
- The RAG and LLM Applications track measures document search while it builds the pipeline.
- The Security track writes a red-team test plan.

Each one is right for its own case. Each one measures a little differently.

FinPulse in launch week was the same. On Wednesday, you ask three people whether Pulse Assist is good.

"3 of 20," says Nikhil, and looks at his exact-match suite. "99.97%," says Suresh, and looks at his uptime tile. "63 tickets," says Pankaj.

All three numbers are true. None of them answers the question.

The fix for both is the same. **Define the measures, thresholds and gates once, in one place, and let every builder link to them.** This track owns *how good* and *how do we know*. The other tracks own *how to build*.

### What this track is not

- **Not a RAG-building course.** You will not learn chunking (cutting documents), hybrid search or reranking (sorting results again) here. You learn only how to *measure* them. The RAG and LLM Applications track builds them, and this track scores them. If you need to build first, start at [the DocuMind AI story](#rag-story).
- **Not an observability or SRE course.** Some topics belong to the [Observability and SRE track](#sre-story). These are SLOs (service targets), burn rates (how fast you use your error allowance), deep KQL (Azure query language) and incident management. Here you learn the signals special to LLMs.
- **Not a security course.** [Security Ch 8](#sec-owasp-llm) explains how prompt injection (hidden instructions that trick the model) works, and the OWASP Top 10 for LLM Applications. This track measures attacks: attack success rate, how often the red team runs, and how well guardrails work.
- **Not legal advice.** The EU AI Act and ISO/IEC 42001 appear because they force engineering decisions. These are logs, lineage (where data and results came from), risk levels and evaluation proof. Prakash's lawyers still make the final decision.

## Meet the cast

After the Friday meeting, you ask everybody the same thing: what would help you sleep better?

"A test that says no before a customer does," says Nikhil. "One cost number, every morning," says Seema. Pankaj thinks for a moment. "One answer," he says. "The same one, twice."

Each person has one fixed role on every page of this track. Use this table when you forget who is who.

| Who | Role | Where they shine | What they care about |
|---|---|---|---|
| **Rajesh** | CEO | The launch-week question "can we turn on the agent?"; the board update in month 8 | Releasing AI that customers and partners trust, with no bad news in the press |
| **Anita** | VP Engineering and head of the AI platform | Paying for the evaluation platform; the "no gate, no merge" rule ([Ch 6](#llmops-cicd-gates)) | One platform every team uses, not ten home-made ones |
| **Nikhil** | AI engineer who made the release tested only by trying it | The 20-prompt launch ([Ch 1](#llmops-why)); the prompt edit nobody reviewed ([Ch 6](#llmops-cicd-gates)); later the strongest supporter of the eval gate | Never releasing without tests again, and helping others avoid it too |
| **Swati** | Evaluation and quality lead. Owns the golden sets and the people who label data. | Building `pulse-golden-v3` ([Ch 2](#llmops-golden-datasets)). Tuning the judge so that kappa (an agreement score) goes from 0.31 to 0.72 ([Ch 4](#llmops-llm-judge)). | Labels people can trust, and judges that agree with them |
| **Suresh** | SRE and observability lead | Tracing, TTFT (time to first token) and drift alerts ([Ch 7](#llmops-telemetry)); the feedback loop | Dashboards that turn red when customers are unhappy, not only when servers are |
| **Shweta** | Security and red-team lead | The jailbreak and indirect injection (instructions hidden in a document) incidents, and the 14% attack success rate ([Ch 8](#llmops-guardrails)) | An attack success rate under 2%, measured every week, not once a year |
| **Seema** | CFO | The $120K token bill for one weekend ([Ch 9](#llmops-finops)) | Cost per resolved (solved) conversation, per tenant, every morning |
| **Prakash** | Head of compliance and AI governance. Owns the EU AI Act and ISO/IEC 42001 work. | Risk levels, audit trail (record for checkers) and lineage ([Ch 10](#llmops-governance)) | Proof that exists before anyone asks for it |
| **Pankaj** | Customer success lead | Brings the complaints that start Chapters 1, 3 and 7 | Customers who get the right answer the first time |
| **You** | FinPulse's new principal LLMOps architect | Every chapter | Proof over opinion, and gates that make the right action the easy action |

These are the people outside FinPulse. The story names them by role only:

| Who | Role in the story |
|---|---|
| **A compliance reviewer** | One of Prakash's team. In month 2, this person disagrees with the GPT judge on 61 of 200 answers. |
| **The annotators** | A small team. Swati trains them to label answers with a rubric. |
| **An enterprise partner bank** | In month 8, asks for ISO/IEC 42001 proof before it renews its contract |
| **One scraping tenant** | A small-business account. In month 7, its software sends a flood of requests to Pulse Assist over a weekend. |
| **An external red team** | Hired in month 6 to attack Pulse Agent. It uses the same tools that FinPulse's own team now uses. |

## The crisis map

In month 8, Rajesh reads this list for the first time. "Ten crises," he says. "Are we the worst company in the country?"

"No," says Suresh. "We're the one that wrote them down."

> [!TIP]
> Start from a list of risks, not from tools. Choose tools after you know what you must catch.

Every chapter starts with an AI crisis in production. This is the full list, in story order:

| Ch | Stage | The production AI crisis | What it forces |
|---|---|---|---|
| [1](#llmops-why) | Launch week | The release passed an informal "vibes" test in dev (the developer system) with 20 prompts tried by hand. Then it fails in production. The same question gets different answers. An exact-match test suite marks correct answers as failures. | Why DevOps and MLOps (operations for machine learning) do not work well for LLMs; non-determinism (answers that change); the evaluation pyramid; what to measure |
| [2](#llmops-golden-datasets) | Week 2 | There are no labelled test cases, and labelling by people would take months. A synthetic (machine-made) set leaks into the prompt's few-shot examples (sample answers in the prompt). | Golden sets, synthetic data, contamination (leak) checks, dataset versions, `pulse-golden-v3` |
| [3](#llmops-rag-eval) | Month 1 | The search finds an old fee policy, and the answer is confidently wrong. Nobody can tell if the retriever or the generator (the model that writes) failed. | The RAG triad (three checks), Recall@K, MRR, NDCG, groundedness, and finding which part failed |
| [4](#llmops-llm-judge) | Month 2 | The GPT judge prefers longer answers and models from its own family. Its scores disagree with compliance reviewers: Cohen's kappa 0.31. | Judge design, rubrics, reducing bias (unfair preference), checking against people, kappa from 0.31 to 0.72 |
| [5](#llmops-agent-eval) | Month 3 | Pulse Agent gets the right refund once in 7 tool calls, but repeats `get_transactions` in a loop. Another run picks the wrong card. | Scoring the agent's path, tool-call accuracy, task completion, efficiency and agent safety |
| [6](#llmops-cicd-gates) | Month 4 | A model upgrade breaks 30% of production answers, and nobody notices. A prompt edit is merged with no eval gate. There is no prompt registry. | Prompt and model registries, eval gates in CI/CD, shadow and canary releases (careful partial releases), rollback (going back) |
| [7](#llmops-telemetry) | Month 5 | Card numbers appear in trace logs. TTFT gets slower and nobody notices. Embedding drift (search inputs slowly change) appears after a new product launch. Thumbs-down feedback is ignored. | OpenTelemetry GenAI tracing, redaction (removing private data), TTFT and TPOT (time per output token), drift detection, the feedback loop |
| [8](#llmops-guardrails) | Month 6 | A jailbreak makes Pulse Agent cancel a fee. Hidden instructions arrive in an uploaded statement. A red team finds a 14% attack success rate. | Guardrail layers, Prompt Shields, the AI Red Teaming Agent, ASR (attack success rate) gates |
| [9](#llmops-finops) | Month 7 | A $120K token bill for one weekend. The causes are a retry loop and one tenant's scraping. There is no semantic cache (saved answers for similar questions) and no token limit per tenant. | Token limits, semantic caching, model routing (choosing a model per question), prompt caching, cost per resolved conversation |
| [10](#llmops-governance) | Month 8 | Growth into the EU raises EU AI Act questions. A partner bank asks for ISO/IEC 42001 proof. There are no model risk levels, no audit trail and no lineage. | Risk tiers (levels), the model and agent register, lineage, audit proof, NIST AI RMF, ISO/IEC 42001 and EU AI Act mapping |
| [I–III](#llmops-interview-tier1) | Any time | The interviews for FinPulse's next LLMOps hire, and for your own interviews | Three levels of questions with model answers and follow-ups |

The same crises, in time order:

```mermaid
timeline
  title FinPulse from vibes to evidence
  Launch week : Same question, different answers : Exact match fails correct answers
  Week 2 : Zero labelled cases : Synthetic set leaks into sample answers
  Month 1 : Stale fee policy retrieved : Retriever or generator, nobody knows
  Month 2 : Judge prefers long answers : Kappa 0.31 against compliance
  Month 3 : Agent loops on get_transactions : Wrong card picked
  Month 4 : Model upgrade breaks 30 percent : Prompt merged with no gate
  Month 5 : Card numbers in traces : TTFT and drift unnoticed
  Month 6 : Jailbreak waives a fee : 14 percent attack success rate
  Month 7 : 120K dollar weekend token bill
  Month 8 : EU AI Act and ISO 42001 evidence requests
```

In week 1, Anita asks you to rank the biggest worries. You place every known risk on two axes (scales):

- how likely it is to hurt a customer this quarter;
- how bad it would be.

Pankaj finds the long answers at the bottom of the picture. "My team hears about those every day. Why are they so low?"

"A long answer costs a customer one minute," says Shweta. "An agent that takes the wrong card costs them the evening." Likely isn't the same as bad.

The positions are your estimates. Everything in the top-right quarter gets a gate, a guardrail or a limit before Pulse Agent leaves pilot.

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

> **Interview tip:** A common question is "how would you start LLMOps at a company that has already released?". Do not start with tools. Start with a risk list like this one. Then name the two or three measures that would have caught the top-right items. Tools come third.

## The LLMOps lifecycle

"If nobody touches the code, nothing changes," says Suresh. For most of his services, that's true.

"And who put the new help pages into the search index yesterday?" you ask. Suresh opens the list of code changes. Yesterday isn't there.

DevOps has a pipeline: build, test, deploy, monitor. MLOps adds data and training. LLMOps keeps both, but different things move through them. Nobody at FinPulse trains a model. These things change from week to week:

- the **knowledge** the model reads;
- the **prompt** that tells it what to do;
- the **model version** behind the deployment;
- the **tools** the agent can call.

Any one of them can break quality, even when no line of app code changes. For example, somebody uploads the new travel rules and forgets to remove the old page. Now the assistant reads both, and believes both.

Think of a restaurant kitchen.

- The chef is the model. The chef comes from an agency, which sometimes sends a different chef.
- The recipes are the prompts. They are yours.
- The food store is the knowledge base. It gets new stock every day.

LLMOps is the kitchen's quality system. Some people taste dishes before each menu change. Someone watches for plates that come back half-eaten. A book records every recipe version and who changed it.

"So I taste," says Swati. "And I carry the half-eaten plates back," says Pankaj.

This is the lifecycle (cycle of stages) that every chapter of this track follows:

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

**Data / Knowledge.** The model reads the knowledge base while it runs. When that content gets old, answers go wrong with no code change ([Chapter 3](#llmops-rag-eval)). *You* use the golden set at test time. It is versioned like code ([Chapter 2](#llmops-golden-datasets)).

**Prompt and Model Registry.** Every prompt is a versioned file with an owner, a change history and the scores it had at release. For example, prompt v14 has a name behind it, a date, and the scores of its last test. Every model deployment is pinned (fixed) to one version. Upgrades are planned releases, not surprises ([Chapter 6](#llmops-cicd-gates)).

**Offline Eval.** Before anything is released, test it against the golden set. Use built-in evaluators (scoring tools) such as Groundedness, Relevance and Tool Call Accuracy. Use LLM judges with tuned rubrics. Run red teaming on a schedule ([Chapters 3](#llmops-rag-eval), [4](#llmops-llm-judge), [5](#llmops-agent-eval) and [8](#llmops-guardrails)).

**CI/CD Gate.** Scores become thresholds. Thresholds become a pipeline step that fails the build. FinPulse's gate ([Chapter 6](#llmops-cicd-gates)):

- mean (average) Groundedness at least 4.0 out of 5;
- at least 90% of cases scoring 4 or above;
- Relevance at least 4.0;
- a 0% safety defect (fault) rate;
- an attack success rate under 2%.

"And if we only miss one of the five?" asks Nikhil. "Then it stays here," says Swati. "A gate that lets 'nearly' through is a door."

**Online Eval.** A sample of live traffic is scored all the time, because the golden set cannot hold tomorrow's questions. For example, a new card comes out on Monday. By noon, customers ask about it, and no test case has ever heard its name. Foundry calls this continuous evaluation ([Chapter 7](#llmops-telemetry)).

**Observability.** Every request leaves an OpenTelemetry (a common monitoring standard) trace in Application Insights. It records the model, tokens, latency (delay), chunk IDs, tool calls and scores. Personal data is removed. Token numbers feed cost dashboards ([Chapters 7](#llmops-telemetry) and [9](#llmops-finops)).

**Feedback Flywheel.** (A flywheel here means a loop that keeps improving the system.) The team sorts thumbs-down votes, escalations (cases passed to a person) and support tickets. Swati's annotators label them and turn them into new golden cases. For example, Monday's "60 days" answer becomes a case: the question, the right limit of 120 days, and the page that says so. So every production failure becomes a test that stops it from happening again.

> **Aha!** Look at where the arrows go. In classic DevOps, monitoring helps the team handle incidents. In LLMOps, monitoring also feeds the *test set*. If the golden set never grows, you only test with last quarter's customers.

## FinPulse's AI platform, before and after

Take one question through both pictures: who can stop a bad change before a customer sees it?

### Before: the vibes-tested launch

This is a clean copy of the Friday whiteboard from launch week. Every question mark on it becomes a chapter.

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
  tests["20 prompts tried by hand<br/>exact-match suite"]
  app --> api
  app --> agent
  api --> search
  api --> aoai
  agent --> aoai
  api --> logs
  agent --> logs
  tests -.->|"run by hand, once"| api
```

What is wrong with it:

- no golden set and no prompt registry;
- no gate between a merge and production;
- logs hold card numbers, but no scores or chunk IDs;
- no token limits per tenant, and no step limit for the agent;
- nobody has checked which guardrails are on.

Nikhil puts his finger on the dotted line at the bottom. "That's me, on a Wednesday, by hand."

"Not for much longer," you say.

### After: the evaluated platform at month 8

This is where FinPulse ends up. A chapter teaches every part of it, and every arrow carries a trace ID.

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

Seema counts. "Seven boxes before, twelve now. What do we get for the other five?"

"The word no," says Anita. "Before, nothing in the picture could stop us. Now the gate can."

On the left is what the team believed. On the right is what it can show:

| Concern | Before | After | Chapter |
|---|---|---|---|
| Test data | 20 prompts tried by hand | `pulse-golden-v3`: 600 cases, versioned | [2](#llmops-golden-datasets) |
| RAG quality | "Looks right" | Search and writing scored separately; RAG triad on every release | [3](#llmops-rag-eval) |
| Judges | One GPT prompt, not checked against people | Rubric-based judges, tested for bias, kappa 0.72 against compliance reviewers | [4](#llmops-llm-judge) |
| Agent quality | Final answer only | Path, tool-call accuracy, task completion and efficiency | [5](#llmops-agent-eval) |
| Releases | Merge means deploy | Registry, eval gate, shadow then canary, automatic rollback | [6](#llmops-cicd-gates) |
| Telemetry | Uptime and full prompts | OTel GenAI traces, redaction, TTFT and TPOT, drift and feedback | [7](#llmops-telemetry) |
| Safety | Default filters | Several guardrail layers, weekly red teaming, ASR under 2% | [8](#llmops-guardrails) |
| Cost | One bill a month | Token limits per tenant, semantic cache, routing, cost per resolved conversation | [9](#llmops-finops) |
| Governance | Nothing written down | Risk tiers, model and agent register, lineage, proof ready for audits | [10](#llmops-governance) |

### One answer, end to end

In month 8, Pankaj types Monday's dispute question himself, and then once more in other words. "120 days, and 120 days," he says. "I'd like to hang that on the wall."

This is what happens behind his question. Follow the trace ID. Every step adds a span (one timed part of a trace). Minutes later, the evaluation scores are added to the same trace.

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

> **Try this yourself:** Pick one answer your own assistant gave yesterday. Using only logs, can you say:
>
> - which prompt version and model version made it;
> - which chunks it read;
> - what it cost?
>
> If any of these takes more than five minutes to find, you have found your first LLMOps task.

### The evidence model as data

In month 8, Prakash first asks for this: show how one production answer links back to the decisions that allowed it. You draw it as data. Every arrow is a foreign key (a link between database tables). Someone will query it during an audit (official check).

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

Read it from the bottom:

1. A customer's thumbs-down (`FEEDBACK`) is attached to a `TRACE`.
2. That trace was served by a `RELEASE`.
3. That release passed an `EVAL_RUN`.
4. The run used a specific `GOLDEN_SET` version, prompt version and model version.

The same feedback can also become a new `GOLDEN_CASE`. This loop is the whole track in one picture.

> 🔗 **Deep dive:** Every model and agent needs an entry in a register, with an owner and a risk tier. [Enterprise Architecture Ch 8 · The model and agent register: your memory](#ea-data-ai/h-the-model-and-agent-register-your-memory) explains why, from the company side. [Chapter 10](#llmops-governance) builds FinPulse's register and links it to these tables.

### The golden set at a glance

Swati's golden set, `pulse-golden-v3`, supports every gate in this track. It has 600 cases:

- 400 from real production questions, with names removed;
- 150 synthetic cases, made to fill gaps;
- 50 adversarial (attack) cases, written with Shweta's team.

```mermaid
pie showData
  title pulse-golden-v3, 600 cases
  "Real, from production" : 400
  "Synthetic, gap-filling" : 150
  "Adversarial" : 50
```

Why that mix?

- Real cases show what customers really ask, in their own words.
- Synthetic cases cover rare questions that real traffic has not asked yet, such as fees for a new card.
- Adversarial cases make the gate test what an attacker would try, not only what a polite customer would.

[Chapter 2](#llmops-golden-datasets) builds the set. It also shows a week 2 problem: synthetic cases leaked into the few-shot examples and made every score too high.

### What it felt like from the support desk

Pankaj asks you to see launch week as a customer saw it. This is one cardholder's dispute journey, before the platform existed. Pankaj's team gave the scores, out of 5, from the ticket.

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

The result was two answers, one ticket and a dispute filed by hand. The assistant made this conversation *more* expensive, not cheaper. So in month 7, Seema's favourite measure is not cost per conversation. It is **cost per resolved conversation** ([Chapter 9](#llmops-finops), [cheat sheet](#llmops-cheatsheet/h-cost-per-resolved-conversation)).

### The eight-month programme

This is the plan you show Rajesh at the end of launch week. The dates are not real. They are only there so the chart can draw. Read them as month 1, month 2 and so on. The dependencies (what must come first) are real. Nothing starts until the golden set exists.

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

Every chapter teaches with the same five steps, in the same order. So you always know where you are:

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
| **1 · The crisis** | The production AI crisis | Why would anyone need this? | A FinPulse incident with times, numbers and the people involved |
| **2 · Under the hood** | How it works under the hood | What is really happening? | Plain English, a comparison from daily life, and diagrams of the real process |
| **3 · Boundaries** | Boundaries, trade-offs and anti-patterns | When should I use it, when not, and where does it break? | When to use it and when NOT to (for example, a costly judge that makes every live request wait), and fixed limits |
| **4 · Metrics** | Metrics, datasets and thresholds | How do I put a number on it? | Exact formulas with worked numbers, pass and fail gates, and rubric designs |
| **5 · Implementation** | Azure and code implementation | How do I build it? | The Foundry Evaluation SDK, Content Safety, APIM AI gateway policies, Application Insights with OpenTelemetry, GitHub Actions and Azure Pipelines. All use managed identity (sign-in without stored passwords). |

Every chapter then ends with a production checklist, two or three real-problem stories, an interview section, key points and sources.

Step 4 is the most useful part of this track. Most LLM guides only tell you that a measure exists. To do well in interviews, design reviews and audits, you need more:

- its formula;
- how it can fail;
- the threshold you would defend in front of a CFO.

You will see the same note boxes in every chapter:

- 🔗 **Deep dive** links to the exact section of another track.
- **Aha!** marks the moment an idea becomes clear.
- **Watch out!** warns about a trap.
- **Interview tip**, **Try this yourself**, **Mini-challenge** (with a hidden answer) and **War story** (a story of a real problem) are what their names say.

The FinPulse incidents are illustrative. They are the kinds of failure that happen in real LLM systems, told through one company. The evaluators, policies, standards and laws are real, and they change quickly. When this track was checked:

- the `azure-ai-evaluation` Python package was at 1.18.3;
- several Foundry agent evaluators were still in preview (early version);
- the AI Red Teaming Agent had no confirmed date for GA (general availability, full release);
- Content Safety groundedness detection was in preview and retires on 2027-04-30;
- the OpenTelemetry GenAI conventions (naming rules) were still being developed.

Check the current docs before you build.

> **Mini-challenge:** FinPulse's gate needs mean Groundedness of at least 4.0 *and* at least 90% of cases scoring 4 or above. Why have both? Is the mean alone not enough?

<details><summary>Answer</summary>

A mean hides the worst cases. Take ten answers scoring 5, 5, 5, 5, 5, 5, 4, 4, 2 and 1.

- The mean is 4.1, so it passes.
- But two of ten customers got an answer that the documents barely support.
- The pass-rate rule says at least 9 of 10 must score 4 or more. So this run fails.

In a fintech, complaints and regulators come from those worst cases. The cheat sheet has [the full worked example](#llmops-cheatsheet/h-groundedness-and-faithfulness).

</details>

## The cross-link map

This track has one most important rule: **define evaluation once, here, and link to the build where it lives.** Sometimes a chapter uses something that another track already builds. Then the chapter does three things:

1. It explains how to measure it, gate it and watch it in production.
2. It does not build the pipeline, the agent or the policy again.
3. It adds a note that links to the exact section, like this:

> 🔗 **Deep dive:** [Azure AI Playbook Ch 6 · The accuracy gate in CI](#azure-production/h-the-accuracy-gate-in-ci) shows how a beginner's first accuracy gate works. [Chapter 6](#llmops-cicd-gates) turns it into a gate with several measures, statistical confidence (being sure the result is not luck) and safe releases.

Follow the arrows from the outside in. Each one is something that you don't have to learn twice:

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

The tables below list every topic this track links out to, with the exact sections. They also show what this track covers in one place instead of repeating. If you have read the linked section, go to the right-hand column in the chapter.

### RAG and the Azure AI Playbook

| Topic | Where it's built | What this track centralises |
|---|---|---|
| **Building a RAG pipeline** | [The DocuMind AI story](#rag-story) and the RAG chapters: [hybrid search and reranking](#rag-hybrid-rerank), [chunking](#rag-chunking), [memory and security trimming](#rag-memory-security), [multimodal and latency](#rag-multimodal-latency) | Measuring each stage: Recall@K, MRR and NDCG for search; groundedness and relevance for writing; how to tell a chunking failure from a prompt failure ([Ch 3](#llmops-rag-eval)) |
| **A first RAG app on Azure** | [Azure AI Playbook Ch 3 · Giving AI your data](#azure-rag-search); [Step 12: measuring retrieval, or you're just guessing](#azure-rag-search/h-step-12-measuring-retrieval-or-you-re-just-guessing) | The full RAG triad, relevance scored in levels, and search gates in CI ([Ch 3](#llmops-rag-eval), [Ch 6](#llmops-cicd-gates)) |
| **A first evaluation** | [Azure AI Playbook Ch 6 · Evaluation: prove it, don't feel it](#azure-production/h-7-evaluation-prove-it-don-t-feel-it); [The answer key: write it before you look](#azure-production/h-the-answer-key-write-it-before-you-look); [Foundry evaluations for free-text answers](#azure-production/h-foundry-evaluations-for-free-text-answers) | Golden-set design, contamination, versions and statistical confidence ([Ch 2](#llmops-golden-datasets)); how to choose an evaluator ([cheat sheet](#llmops-cheatsheet/h-the-evaluator-chooser)) |
| **A judge prompt** | [Azure AI Playbook · Judge / evaluator prompt](#azure-prompt-engineering/h-judge-evaluator) | Judge biases, rubric design, swapping answer order, and checking against people with Cohen's kappa ([Ch 4](#llmops-llm-judge)) |
| **Guards before and after the model** | [Guard 4: Prompt Shields, the injection bouncer](#azure-production/h-guard-4-prompt-shields-the-injection-bouncer); [Guard 5: Content Safety for harmful content](#azure-production/h-guard-5-content-safety-for-harmful-content); [Groundedness detection: a second opinion after the model](#azure-production/h-groundedness-detection-a-second-opinion-after-the-model); [Built-in guardrails in Microsoft Foundry](#azure-production/h-built-in-guardrails-in-microsoft-foundry) | Guardrail layers that you measure: false-positive rates (good requests blocked), attack success rate and how often the red team runs ([Ch 8](#llmops-guardrails)) |
| **Traces and alerts** | [Traces: OpenTelemetry and Foundry tracing](#azure-production/h-traces-opentelemetry-and-foundry-tracing); [Logs: one JSON line per event, no content](#azure-production/h-logs-one-json-line-per-event-no-content); [Alerts worth waking up for](#azure-production/h-alerts-worth-waking-up-for) | The GenAI attribute (field) set, removing private data at the start, TTFT and TPOT, drift and the feedback loop ([Ch 7](#llmops-telemetry)) |
| **Changing behaviour safely** | [Changing behaviour safely](#azure-production/h-changing-behaviour-safely); [Model versions, upgrades and retirements](#azure-models/h-part-6-versions-upgrades-and-retirements) | Prompt and model registries, repeat tests on upgrades, shadow and canary for LLMs ([Ch 6](#llmops-cicd-gates)) |
| **Token cost and the gateway** | [Tokens and cost: every lever that cuts the bill](#azure-tokens-cost/h-part-6-every-lever-that-cuts-the-bill); [API Management: the cost referee](#azure-tokens-cost/h-api-management-the-cost-referee); [Chargeback per tenant or team](#azure-tokens-cost/h-chargeback-per-tenant-or-team); [API Management as your AI gateway](#azure-production/h-api-management-as-your-ai-gateway) | Token limits per tenant to stop incidents, testing semantic-cache hit rate and false hits (wrong saved answers), cost per resolved conversation ([Ch 9](#llmops-finops)) |
| **Routers and cascades** | [Model routers vs your own cascade](#azure-models/h-part-5-model-routers-vs-your-own-cascade); [Cheap first: routers and cascades](#azure-agents/h-cheap-first-routers-and-cascades) | Proving that sending easy questions to a small, cheap model does not lower quality: an eval gate for each route ([Ch 9](#llmops-finops)) |

### Security and threat modelling

| Topic | Where it's built | What this track centralises |
|---|---|---|
| **Prompt injection mechanics** | [Security Ch 8 · LLM01 Prompt Injection](#sec-owasp-llm/h-llm01-prompt-injection); [Agentic SDLC Ch 11 · Prompt injection: when data becomes instructions](#agentic-security/h-prompt-injection-when-data-becomes-instructions) | Measuring defences: attack golden cases, attack success rate, and the weekly red-team run ([Ch 8](#llmops-guardrails)) |
| **Excessive agency** | [Security Ch 8 · LLM06 Excessive Agency](#sec-owasp-llm/h-llm06-excessive-agency); [Agentic SDLC Ch 11 · Excessive agency](#agentic-security/h-excessive-agency) | Agent-safety evaluators such as Prohibited Actions, and the incident where a fee was cancelled ([Ch 5](#llmops-agent-eval), [Ch 8](#llmops-guardrails)) |
| **Unbounded consumption** | [Security Ch 8 · LLM10 Unbounded Consumption](#sec-owasp-llm/h-llm10-unbounded-consumption) | The $120K weekend as an LLM10 (no limit on use) incident: token limits, retry budgets and alerts per tenant ([Ch 9](#llmops-finops)) |
| **The OWASP LLM list** | [Security cheat sheet · OWASP Top 10 for LLM Applications 2025](#sec-cheatsheet/h-owasp-top-10-for-llm-applications-2025) | Which evaluator or guardrail measures each item ([cheat sheet](#llmops-cheatsheet/h-guardrail-layers)) |
| **Red-team test plans** | [Security Ch 8 · Template 4: AI red-team test plan](#sec-owasp-llm/h-template-4-ai-red-team-test-plan-short-form); [Agentic SDLC Ch 11 · Red-team test plan](#agentic-security/h-6-red-team-test-plan) | Automatic red teaming with the AI Red Teaming Agent, ASR as a release gate, and scheduled runs ([Ch 8](#llmops-guardrails)) |
| **Threat modelling** | [Security Ch 6 · Practical threat modelling with STRIDE](#sec-threat-modeling) | Turning each threat into an attack golden case and a red-team plan ([Ch 8](#llmops-guardrails)) |

### Agents and the Agentic SDLC

| Topic | Where it's built | What this track centralises |
|---|---|---|
| **Why vibes aren't evidence** | [Agentic SDLC Ch 12 · Why vibes aren't evidence](#agentic-evals/h-why-vibes-aren-t-evidence) | The same argument for AI that talks to customers, where money is at risk ([Ch 1](#llmops-why)) |
| **Golden tasks and grading** | [Agentic SDLC Ch 12 · Building the suite: golden tasks from your own history](#agentic-evals/h-building-the-suite-golden-tasks-from-your-own-history); [Grading methods](#agentic-evals/h-grading-methods) | Golden sets for conversations and agent paths, not code changes ([Ch 2](#llmops-golden-datasets), [Ch 5](#llmops-agent-eval)) |
| **Judge rubric and calibration** | [Agentic SDLC Ch 12 · The LLM-as-judge rubric](#agentic-evals/h-4-the-llm-as-judge-rubric); [The calibration procedure](#agentic-evals/h-5-the-calibration-procedure) | Bias tests, kappa thresholds and judge drift for customer answers ([Ch 4](#llmops-llm-judge)) |
| **The lethal trifecta** | [Agentic SDLC Ch 11 · The lethal trifecta](#agentic-security/h-the-lethal-trifecta) | The lethal trifecta is a dangerous mix of three things. Score if the agent's path had all three: private data, untrusted content and an outgoing action ([Ch 5](#llmops-agent-eval), [Ch 8](#llmops-guardrails)). |

### Services, system design and caching

| Topic | Where it's built | What this track centralises |
|---|---|---|
| **Correlation and trace IDs** | [Services Ch 4 · Correlation ID, trace ID, span ID, request ID](#services-observability/h-correlation-id-trace-id-span-id-request-id-untangling-the-words); [W3C Trace Context: the passport stamp](#services-observability/h-w3c-trace-context-the-passport-stamp) | Linking a trace to its evaluation scores and user feedback ([Ch 7](#llmops-telemetry)) |
| **Sampling** | [Services Ch 4 · Sampling: you can't keep everything](#services-observability/h-sampling-you-can-t-keep-everything) | Choosing samples for online evaluation by tenant, intent and risk, not only by rate ([Ch 7](#llmops-telemetry)) |
| **Canary and blue-green** | [Services Ch 9 · Strategy 3: Blue-green](#services-deployments/h-strategy-3-blue-green); [Strategy 4: Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting) | Canaries scored on groundedness and thumbs-down, not only on errors ([Ch 6](#llmops-cicd-gates)) |
| **Shadow traffic** | [Services Ch 9 · Dark launches and shadow traffic](#services-deployments/h-dark-launches-and-shadow-traffic) | Scoring a new model on live questions before any customer sees its answers ([Ch 6](#llmops-cicd-gates)) |
| **Automated rollback** | [Services Ch 9 · Automated rollback: let the robots pull the brake](#services-deployments/h-automated-rollback-let-the-robots-pull-the-brake) | Rollback started by online quality scores ([Ch 6](#llmops-cicd-gates)) |
| **Caching theory** | [System Design Ch 6 · TTLs: how long is fresh enough?](#sd-caching/h-4-ttls-how-long-is-fresh-enough); [Invalidation: the hard part](#sd-caching/h-5-invalidation-the-hard-part) | Semantic caching: how similar questions must be, old answers after a policy changes, and the false-hit rate ([Ch 9](#llmops-finops)) |
| **Retries** | [System Design Ch 8 · Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets); [How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm) | The retry loop behind the $120K weekend, and retry limits that count tokens ([Ch 9](#llmops-finops)) |

### Governance and finance

| Topic | Where it's built | What this track centralises |
|---|---|---|
| **AI governance, the why** | [Enterprise Architecture Ch 8 · AI governance: a front door, not a wall](#ea-data-ai/h-ai-governance-a-front-door-not-a-wall) | The engineering proof behind each governance decision ([Ch 10](#llmops-governance)) |
| **Risk tiering** | [EA Ch 8 · Risk tiering: four tiers, mapped to the law](#ea-data-ai/h-risk-tiering-four-tiers-mapped-to-the-law) | Which gates and evaluators each tier needs before release ([Ch 10](#llmops-governance)) |
| **Evaluation evidence** | [EA Ch 8 · Evaluation evidence: prove it, don't feel it](#ea-data-ai/h-evaluation-evidence-prove-it-don-t-feel-it) | What the proof really holds: eval runs, golden-set versions, kappa, ASR, release approvals ([Ch 10](#llmops-governance)) |
| **The EU AI Act timeline** | [EA Ch 8 · The EU AI Act timeline, with the hedge](#ea-data-ai/h-the-eu-ai-act-timeline-with-the-hedge) | The dates as changed by the Digital Omnibus, linked to duties for logs, documents and monitoring ([Ch 10](#llmops-governance), [cheat sheet](#llmops-cheatsheet/h-the-governance-mapping-table)) |
| **AI unit economics** | [EA Ch 8 · The cost of AI: unit economics, not surprise invoices](#ea-data-ai/h-the-cost-of-ai-unit-economics-not-surprise-invoices) | Cost per resolved conversation, per tenant and per route, measured every day ([Ch 9](#llmops-finops)) |
| **Disputes and chargebacks** | [Finance Ch 1 · Chargebacks: the customer's bank takes the money back](#fin-payments/h-chargebacks-the-customer-s-bank-takes-the-money-back); [Idempotency keys: making "pay" safe to retry](#fin-payments/h-idempotency-keys-making-pay-safe-to-retry) | What Pulse Agent's `create_dispute` tool must do correctly, and how to score it ([Ch 5](#llmops-agent-eval)) |
| **Audit logs and explainability** | [Finance Ch 3 · WORM audit logs: the tape nobody can rewind](#fin-compliance/h-worm-audit-logs-the-tape-nobody-can-rewind); [Explainability: every decision can be replayed](#fin-compliance/h-explainability-every-decision-can-be-replayed) | Replaying an AI decision from its trace, prompt version and model version ([Ch 10](#llmops-governance)) |

### Tracks still to come

The [Observability and SRE track](#sre-story) covers SLOs, burn-rate alerts, deep KQL and incident management. [Chapter 7](#llmops-telemetry) links to it for everything that is not special to LLMs. This track covers the LLM signals.

> **Watch out!** AI teams often build two evaluation systems by mistake. The app team builds one for RAG. The platform team builds one for agents. The names and thresholds are different. FinPulse had three by month 2. The fix is the same as on this site: one set of definitions, owned in one place, and everyone links to it.

## Master table of contents

You'll find every page of the track here, with one line about each.

| # | Page | One line |
|---|---|---|
| — | [The FinPulse AI story and cross-link map](#llmops-story) | The background, people, crisis list, lifecycle and every link out of this track (you are here) |
| — | [LLMOps and AI evaluation cheat sheet](#llmops-cheatsheet) | Every measure with its formula and a worked example, how to choose an evaluator, gates, releases, guardrails, cost controls and governance mapping |
| 1 | [Why traditional DevOps and MLOps break for LLMs](#llmops-why) | Changing answers, why exact match fails, the evaluation pyramid, and what to measure first |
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

You don't need to read in order. Find your role and follow its path.

Start with what you need this month:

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
| **An AI engineer** | This page → [1](#llmops-why) → [2](#llmops-golden-datasets) → [3](#llmops-rag-eval) → [4](#llmops-llm-judge) → [6](#llmops-cicd-gates) → [cheat sheet](#llmops-cheatsheet) | You write the prompts and the pipelines. First learn how to measure them. Then learn how to stop a bad change from reaching customers. |
| **A platform engineer or SRE** | [6](#llmops-cicd-gates) → [7](#llmops-telemetry) → [9](#llmops-finops) → [8](#llmops-guardrails) → [3](#llmops-rag-eval) | You run the gateway, the pipelines and the dashboards. Start with gates and traces. Then learn cost and guardrails. |
| **A security engineer or red-teamer** | [8](#llmops-guardrails) → [5](#llmops-agent-eval) → [2](#llmops-golden-datasets) → [10](#llmops-governance), plus [Security Ch 8](#sec-owasp-llm) | You attack the system and prove the defences work. With agents, attacks can become real actions. |
| **An architect or engineering lead** | This page → [1](#llmops-why) → [6](#llmops-cicd-gates) → [9](#llmops-finops) → [10](#llmops-governance) → [Tier 3](#llmops-interview-tier3) | You choose the platform, the gates and the budget. Each decision costs a lot to change later. So read the limits sections first. |
| **Preparing for an interview** | [Cheat sheet](#llmops-cheatsheet) → [Tier 1](#llmops-interview-tier1) → [Tier 2](#llmops-interview-tier2) → [Tier 3](#llmops-interview-tier3). Read parts of chapters when an answer feels weak. | Interviewers ask about pairs that people mix up: groundedness vs relevance, recall vs precision, offline vs online eval, judge vs human, TTFT vs TPOT, semantic cache vs prompt cache. |

## Vocabulary

These are the main terms, each with a plain meaning and the chapter that teaches it.

| Term | Plain meaning | Taught in |
|---|---|---|
| **LLMOps** | The ways of working and the platform for releasing, testing, monitoring and governing LLM apps and agents | [Ch 1](#llmops-why) |
| **Golden set** | A versioned set of test cases with known good answers, contexts or rubrics. FinPulse's is `pulse-golden-v3`. | [Ch 2](#llmops-golden-datasets) |
| **Contamination** | Test cases leaking into prompts, few-shot examples or training data. This makes scores too high. | [Ch 2](#llmops-golden-datasets) |
| **Online evaluation** | Scoring a sample of live traffic after release. Foundry calls it continuous evaluation. | [Ch 7](#llmops-telemetry) |
| **RAG triad** | Three checks for RAG. Is the context relevant? Is the answer grounded in it? Does the answer reply to the question? | [Ch 3](#llmops-rag-eval) |
| **Groundedness** | How well the found context supports the claims in an answer. RAGAS calls its version Faithfulness. | [Ch 3](#llmops-rag-eval) |
| **Relevance** | How well the answer replies to the question that was asked | [Ch 3](#llmops-rag-eval) |
| **Recall@K** | The share of all relevant documents that appear in the top K results | [Ch 3](#llmops-rag-eval) |
| **Precision@K** | The share of the top K results that are relevant | [Ch 3](#llmops-rag-eval) |
| **MRR** | Mean reciprocal rank: how high the first relevant result appears, averaged over queries | [Ch 3](#llmops-rag-eval) |
| **NDCG** | Normalised discounted cumulative gain. A ranking score that gives more points when very useful results are near the top. | [Ch 3](#llmops-rag-eval) |
| **LLM-as-a-judge** | Using a model with a rubric to grade another model's output | [Ch 4](#llmops-llm-judge) |
| **Verbosity bias** | A judge's tendency to prefer longer answers | [Ch 4](#llmops-llm-judge) |
| **Self-preference bias** | A judge's tendency to prefer answers from its own model family | [Ch 4](#llmops-llm-judge) |
| **Cohen's kappa** | How much two raters agree, after removing lucky agreement. 0 is chance, 1 is perfect. | [Ch 4](#llmops-llm-judge) |
| **Trajectory** | The order of thinking steps and tool calls an agent takes to reach its result | [Ch 5](#llmops-agent-eval) |
| **Tool Call Accuracy** | Whether an agent called the right tools with the right arguments; a Foundry built-in evaluator | [Ch 5](#llmops-agent-eval) |
| **Prompt registry** | A versioned store of prompts with owners, changelogs and the scores each version shipped with | [Ch 6](#llmops-cicd-gates) |
| **Eval gate** | A pipeline step that fails a build when scores fall below thresholds | [Ch 6](#llmops-cicd-gates) |
| **Canary** | Sending a small part of real traffic to a new version, with automatic rollback | [Ch 6](#llmops-cicd-gates) |
| **GenAI semantic conventions** | OpenTelemetry's standard attribute names for model calls, such as `gen_ai.provider.name` and `gen_ai.usage.input_tokens` | [Ch 7](#llmops-telemetry) |
| **TTFT** | Time to first token: how long the user waits before anything appears | [Ch 7](#llmops-telemetry), [Ch 9](#llmops-finops) |
| **TPOT** | Time per output token after the first: how fast the answer streams | [Ch 7](#llmops-telemetry), [Ch 9](#llmops-finops) |
| **Drift** | A change over time in inputs, retrieved content or outputs that makes past evaluations less valid | [Ch 7](#llmops-telemetry) |
| **Guardrail** | A control before, during or after the model that blocks or changes unsafe input or output. It is Foundry's name for its Content Safety features. | [Ch 8](#llmops-guardrails) |
| **Prompt Shields** | Azure AI Content Safety's detector for user prompt attacks and document (indirect) attacks | [Ch 8](#llmops-guardrails) |
| **Indirect prompt injection** | Instructions hidden in content the model reads, such as an uploaded statement | [Ch 8](#llmops-guardrails) |
| **Red teaming** | Attacking your own system on purpose to find failures. Foundry automates it with the AI Red Teaming Agent, built on PyRIT. | [Ch 8](#llmops-guardrails) |
| **ASR** | Attack success rate: successful attacks divided by attempted attacks | [Ch 8](#llmops-guardrails) |
| **AI gateway** | An API gateway in front of model endpoints. It applies token limits, caching, safety and measures. At FinPulse it is `apim-finpulse`. | [Ch 9](#llmops-finops) |
| **Semantic cache** | A cache that returns a stored answer when a new question is similar enough to an old one | [Ch 9](#llmops-finops) |
| **Cost per resolved conversation** | Total AI cost divided by conversations solved without a person. It is FinPulse's main cost measure. | [Ch 9](#llmops-finops) |
| **Risk tier** | A level for an AI use, based on the harm it could cause. It decides which controls it needs. | [Ch 10](#llmops-governance) |
| **NIST AI RMF** | The US National Institute of Standards and Technology's voluntary AI Risk Management Framework (1.0), with the Generative AI Profile NIST AI 600-1 | [Ch 10](#llmops-governance) |
| **ISO/IEC 42001** | The international standard for an AI management system, adopted in Europe as EN ISO/IEC 42001:2026 | [Ch 10](#llmops-governance) |
| **EU AI Act** | Regulation (EU) 2024/1689, as amended by the Digital Omnibus, Regulation (EU) 2026/1744 | [Ch 10](#llmops-governance) |
| **DSPM for AI** | Microsoft Purview's Data Security Posture Management for AI, formerly called "AI Hub" | [Ch 10](#llmops-governance) |

## A promise before you begin

This track will not just tell you that evaluation is important. It shows you exactly:

- what to measure, with which formula;
- at which threshold, in which pipeline step;
- what to do when the number goes red.

It also does not pretend that FinPulse does everything right.

- Swati's first synthetic batch leaks into the few-shot examples.
- The first judge is biased, and nobody notices for a month.
- Someone leaves content recording on after debugging. This puts card numbers into 2,317 trace spans.

This is how a team builds good evaluation habits: each mistake becomes a test case.

The goal is not to remember the names of evaluators. The goal is to look at any AI system and ask, for each change that could reach a customer:

- What would tell us it got worse?
- How quickly would we know?
- Who could stop it?

Go back to launch week: two answers to one question, a test suite that failed the right answers, and three rules on a whiteboard. Now we start with the next question. Why do the tools that work for other software not work here?

**Next:** [Chapter 1 · Why traditional DevOps and MLOps break for LLMs](#llmops-why)

## Check your knowledge

**1. What does evaluation mean in this track?**

<details><summary>Show answer</summary>

It means testing how good the answers of an LLM app or agent are. You then keep testing after every change.

</details>

**2. Name two things that can change behaviour when no app code changes.**

<details><summary>Show answer</summary>

Any two of: the knowledge the model reads, the prompt, the model version and the tools the agent can call.

</details>

**3. What is the track's main rule about other tracks?**

<details><summary>Show answer</summary>

Define evaluation once, here, and link to the build where it lives. Other tracks own how to build.

</details>

## Summary

- LLMOps means running AI apps safely after you build them.
- FinPulse released an assistant and an agent that were tested mainly by trying them.
- Each chapter starts with a production crisis and ends with a way to measure and control it.
- This track owns how good and how do we know. Other tracks own how to build.
- Choose your reading path by your role.

## Next steps

- [Chapter 1 · Why traditional DevOps and MLOps break for LLMs](#llmops-why)
- [LLMOps and AI evaluation cheat sheet](#llmops-cheatsheet)
- [Chapter 2 · Golden evaluation datasets and synthetic data](#llmops-golden-datasets)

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
