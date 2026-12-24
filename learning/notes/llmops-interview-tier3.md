---
title: Interview bank · Tier 3, agent evaluation, red teaming, AI FinOps and global compliance
track: LLMOps and AI Evaluation
date: 2026-12-02
summary: Eighteen expert-level LLMOps (running LLM apps in production) scenarios. They go from a platform for 40 teams and trajectory scoring at scale to ASR SLOs, the $120K bill investigation, the groundedness detection retirement and EU AI Act readiness. Each is answered with FinPulse AI diagrams, red flags and hard follow-ups.
---

"40 teams want to release AI features. What do you build first?" There's no right answer on the interviewer's paper, only a list of things to listen for. After this page, you can answer 18 such design questions. You pick one way, say what it costs, and say how you'd notice that you were wrong.

## Learning objectives

After reading this page, you'll be able to:

- Design an evaluation platform and registry for many teams
- Evaluate single and multi-agent systems
- Defend against prompt injection and lead an incident
- Plan FinOps chargeback for shared capacity
- Turn AI rules and standards into engineering controls

## In short

Each tier checks more:

- **Tier 1:** do you know what groundedness means?
- **Tier 2:** can you spot a biased judge and add an eval gate to a pipeline?
- **Tier 3:** can you **be trusted with the AI platform of a whole company**?

Tier 3 asks:

- how 40 teams release LLM (large language model) features safely;
- how you prove an agent is safe to act;
- how you stop a weekend from costing $120K;
- what you tell a regulator.

These 18 questions (Q39 to Q56) are asked in a final round for a principal (very senior) LLMOps architect or head of AI evaluation. There is no single right answer, but some are clearly better.

The difference is almost always **judgement**: what you measure, what you refuse to automate, what you build first, and how you would know you were wrong.

Every answer uses **FinPulse AI**, the US fintech from this track. It has two products. Pulse Assist is a RAG assistant for customers (it answers using documents it finds). Pulse Agent disputes transactions and updates limits using tools. By month 8, FinPulse has been through every crisis in the [story](#llmops-story).

The questions are grouped into four parts:

- **Part A**, platform design (Q39 to Q42)
- **Part B**, agents (Q43 to Q47)
- **Part C**, security (Q48 to Q52)
- **Part D**, cost and compliance (Q53 to Q56)

> **Interview tip:** Q56 joins two topics that interviewers often ask together. One is the ISO/IEC 42001 (AI management standard) evidence a bank customer wants. The other is how you run one set of controls under US, EU and UK rules that conflict. Expect a follow-up that moves from one to the other.

## How principal-level LLMOps answers differ

This section shows the shape of a strong senior answer and how it is scored.

A senior engineer knows how to run an evaluator (scoring tool). A principal knows **which risks matter for this business, which evidence proves they are controlled, what that evidence costs, and what risk is left**. Anita, FinPulse's VP Engineering, interviews every platform architect herself:

> **Anita:** "I don't need someone who can list twenty evaluators. I need someone who can tell me which three numbers stop a bad release, who owns each one, and what we're deliberately *not* measuring yet."

| Lens | Senior answer | Principal answer |
|---|---|---|
| **Quality** | "We'll run Groundedness and Relevance" | Names the failure the business fears, picks metrics that would catch it, and sets gates (pass/fail checks) with confidence intervals (likely ranges) |
| **Evaluation** | One eval run before launch | An eval system: offline gates, online sampling, human calibration (checking judges against people), and new failures fed back into the golden set (fixed test set) |
| **Agents** | Scores the final answer | Scores the outcome, the trajectory (steps taken) and the side effects, and gives more freedom only with evidence |
| **Security** | "Add Prompt Shields" | Measures attack success rate per type, sets targets (SLOs), and designs so a successful injection (hidden instruction) cannot move money |
| **Cost** | "Use a cheaper model" | Links every token to a tenant (customer organisation) and a feature, limits the damage one tenant can do, and weighs quality against cost |
| **Change** | Ships the new model | Treats a model or prompt change as a release: registry, eval gate, canary (small first rollout), rollback |
| **Compliance** | "We're GDPR compliant" | Maps controls to the EU AI Act, ISO/IEC 42001 and NIST, and makes the platform produce the evidence as a by-product |
| **People** | Solves it alone | Names who decides (compliance, security, product, finance), who owns each gate, and what each audience needs to see |

### The answer shape that works

```mermaid
flowchart TB
  A["1 · Clarify<br/>users, harms, money at risk, jurisdictions"] --> B["2 · Name the failure<br/>what goes wrong, how often, how costly"]
  B --> C["3 · Measure<br/>metric, dataset, gate, confidence"]
  C --> D["4 · Design<br/>options with trade-offs at FinPulse scale"]
  D --> E["5 · Recommend<br/>pick one, say what is deferred"]
  E --> F["6 · Assume failure<br/>blast radius, detection, rollback"]
  F --> G["7 · Evidence<br/>what the auditor, CFO and regulator see"]
```

> **Aha!** Step 3 is where LLMOps answers differ from normal platform answers. Every design claim ("the agent is safe", "the cache saves money", "the new model is better") needs a number, a dataset behind it and a threshold. If you cannot say how you would measure it, you have not designed it yet.
>
> For example, "Pulse Agent is safe now" is a hope. "9 of 700 attacks still work, and none of them moves money" is a design claim.

### How these answers are scored

Interviewers at this level usually look for four things:

1. **Reasoning from evidence:** did you start from the harm and the metric that would detect it?
2. **Detail when asked:** can you give the formula, the sample size, the KQL (Azure query language) query or the policy XML?
3. **Being practical:** do you reduce the biggest risk first, without an expensive judge on every live request?
4. **Clear speaking:** could both Rajesh, the CEO, and a junior AI engineer follow you?

Each question below has a **Short answer**, a **Full answer** with FinPulse diagrams, **What great candidates add**, **Red flags**, and two or three **Interviewer follow-ups** with answers.

> **Watch out!** Numbers in these answers are illustrative, unless they are fixed FinPulse facts. The fixed facts are: the `pulse-golden-v3` set, the gates and the 14% ASR (attack success rate). Also the 30% regression (drop in quality), the $120K bill and the kappa (agreement score) of 0.31 to 0.72. Prices are never real list prices. In an interview, say "illustrative" aloud when you make up a number. It shows you know the difference.

---

## Part A · Platform design

These questions ask you to design shared platforms for many teams.

### Q39. FinPulse now has 40 product teams that want to ship LLM features. Design the enterprise LLMOps platform they'll all use.

> **The idea:** A platform should make the safe way the easy way. It owns shared services, while teams own their prompts and data.

**Short answer:** Build a **paved road**: an easy, safe default path, not a checkpoint. It has:

- one AI gateway (`apim-finpulse`) that every model call goes through;
- a **prompt and model registry** (list of all versions);
- a shared **evaluation service** with golden sets and gates;
- standard **guardrails** (safety checks);
- **OpenTelemetry tracing** (standard request records) into Application Insights;
- **cost tracked per team**.

Teams own their prompts, data and golden sets. The platform owns the shared parts, the default settings and the evidence. Give every use case a risk level. A low-risk internal summary tool goes live in days. Pulse Agent needs far more proof.

**Full answer:**

Nikhil released Pulse Assist with 20 prompts tried by hand, because nothing else existed. Every crisis in months 1 to 7 came from a missing shared ability. There was no golden set, no prompt registry and no eval gate. Private data was not removed from traces. There were no token limits per tenant.

Nikhil was not careless. The system gave him nothing to be careful with. With 40 teams, you get 40 different crises.

The platform's job is to make the safe way the easy way. Think of a **motorway**. The platform builds the road, the crash barriers, the speed cameras and the toll booths. Teams drive their own cars where they need to go, but nobody drives on it without lights.

```mermaid
flowchart LR
  subgraph teams["40 product teams"]
    T1["Team app<br/>prompts, data, golden set"]
  end
  subgraph rails["Shared AI platform"]
    GW["Azure API Management<br/>apim-finpulse AI gateway"]
    REG["Prompt and model registry"]
    EVAL["Evaluation service<br/>offline, CI, online"]
    GR["Guardrails<br/>Prompt Shields, content filters"]
    COST["Cost metering<br/>per team and tenant"]
  end
  subgraph models["Microsoft Foundry"]
    FP["Foundry project<br/>finpulse-prod"]
    MR["Model deployments<br/>and model router"]
  end
  subgraph obs["Observability"]
    AI["Application Insights<br/>appi-finpulse"]
    LA["Log Analytics"]
  end
  T1 -->|"Entra token"| GW
  GW --> GR
  GW --> MR
  T1 --> REG
  REG --> EVAL
  EVAL --> FP
  GW --> COST
  GW --> AI
  AI --> LA
```

The capabilities, and who owns what:

| Capability | Platform owns | Team owns |
|---|---|---|
| **Gateway** | `apim-finpulse` policies: auth, `llm-token-limit`, `llm-emit-token-metric`, `llm-content-safety`, semantic cache, backend pools | Which models and limits they request |
| **Registry** | The registry service, schema, promotion workflow | Their prompt versions and configs |
| **Evaluation** | Evaluation runners, evaluator library, judge calibration, dashboards | Their golden set, their rubric, their thresholds above the floor |
| **Guardrails** | Baseline guardrails that can't be turned off for customer-facing apps | Extra, app-specific checks |
| **Telemetry** | The OpenTelemetry setup (the Microsoft OpenTelemetry Distro for new .NET, Node.js and Python apps), PII redaction, retention | Business spans and feedback signals |
| **Cost** | Metering, chargeback, budgets, anomaly alerts | Their unit economics and their budget |
| **Governance** | Risk tiering, the AI register, evidence export | Filling in the intake, keeping evidence current |

**The risk level decides how many checks a team faces.** Not every feature needs Pulse Agent's level of proof. A simple four-level model works (the same idea as the [risk tiering in the Enterprise Architecture track](#ea-data-ai/h-risk-tiering-four-tiers-mapped-to-the-law)):

| Tier | Example | Minimum gates before production |
|---|---|---|
| **T0, internal low risk** | Summarise internal meeting notes | Baseline guardrails, smoke eval, telemetry |
| **T1, internal decision support** | Draft a support macro an agent reviews | Golden set of at least 100 cases, quality gates, human review |
| **T2, customer-facing answers** | Pulse Assist | Full `pulse-golden-v3`-style gates (Groundedness ≥ 4.0 mean, at least 90% of cases scoring 4 or more, Relevance ≥ 4.0, safety defect rate 0%), red teaming with ASR below 2%, canary |
| **T3, actions with money or rights at stake** | Pulse Agent | Everything in T2, plus trajectory evaluation, sandbox replay, autonomy levels with approval gates, compliance sign-off |

**Teams sign up by themselves.** An intake form sets the level. It then creates a gateway subscription, a registry namespace (own area), an eval project and a cost centre from a template. A T3 feature also gets a design review with Shweta (security) and Prakash (compliance).

```mermaid
sequenceDiagram
  autonumber
  participant Team as Product team
  participant Portal as Platform portal
  participant Gov as Governance register
  participant GW as apim-finpulse
  participant Reg as Registry
  participant Eval as Eval service
  Team->>Portal: Submit intake, purpose, data, users
  Portal->>Gov: Classify risk tier
  Gov-->>Portal: Tier T2, customer-facing
  Portal->>GW: Create subscription, token limits, cost dimensions
  Portal->>Reg: Create prompt namespace
  Portal->>Eval: Create eval project with T2 gate template
  Portal-->>Team: Ready, starter repo with CI gate wired in
  Note over Team,Eval: First production release still needs the T2 gates to pass
```

**Order of building.** You cannot build all this in month 1.

1. **Gateway first:** every call goes through `apim-finpulse`, with identity, token metrics and limits per team. This alone would have limited much of the $120K weekend.
2. **Tracing and redaction** (removing private data).
3. **Eval service and registry together.** The month-4 regression needed both.
4. **Guardrails and red teaming** (attack testing).
5. **Chargeback** (billing each team) **and governance evidence.**

**What great candidates add:**
- They define the platform's **success numbers**. These are the median days from intake to production for each level, and the share of AI traffic through the gateway (target 100%). They are also the share of releases that passed a gate, and incidents per quarter. A platform with no measure of use is only a side project.
- They plan an **exception path**. A team that needs something the platform lacks files an exception with an end date. So the platform learns what to build next.
- They keep **evaluation logic in the team's repository** but **enforce gates in the platform**. Teams know their field. The platform makes sure nobody skips the check.

**Red flags:**
- "Every team gets its own Azure OpenAI resource and does its own thing." That means 40 sets of keys and 40 places where cost is hidden. It also means no single place to stop an incident.
- A central AI team that reviews every prompt change by hand. Within a month everyone waits on it, and teams go around it.
- No risk tiering, so a meeting summariser waits six weeks behind the same review as an agent that moves money.

**Interviewer follow-up:** *Three teams say the gateway adds latency and want to call the model directly. What do you say?*

**Answer:** First I would measure it with the trace breakdown in `appi-finpulse`. A gateway step in the same region is usually small next to model time to first token. If it is larger, it is usually a policy problem you can fix, such as a slow embedding service for the cache lookup.

I will not allow direct calls with keys for customer-facing levels. Then token limits, cost tracking and the kill switch (emergency off) do not apply.

**Interviewer follow-up:** *How do you stop the platform team becoming the bottleneck?*

**Answer:** Three ways.

- Everything routine is self-service, so the platform team only sees exceptions.
- Gates are code, not meetings. A T2 release that passes its eval gate deploys without a person from my team.
- A **federated model** (shared ownership): each team names an "AI champion" who owns their golden set and joins a monthly review.

My team's work should be building the road, not approving each car.

---

### Q40. Design FinPulse's evaluation platform: the system that runs every offline, CI and online evaluation for 40 teams.

> **The idea:** An evaluation platform is a product: versioned data, shared evaluators, places to run them and a store for results.

**Short answer:** Treat evaluation as a product with four parts:

- **versioned datasets:** golden sets, synthetic (made-up) sets and attack-test sets;
- an **evaluator library:** Foundry `builtin.*` evaluators, RAGAS metrics, custom code and rubric (scoring rules) judges;
- **runners** for each mode: local, CI (automated build), scheduled and continuous online sampling;
- a **results store** that feeds gates, dashboards and audit evidence.

Check every LLM judge (LLM that scores answers) against humans before it can gate anything. Every result must link to the exact dataset, prompt, model and evaluator versions.

**Full answer:**

Swati owns evaluation at FinPulse. In week 2 she had no labelled cases. By month 2 she had `pulse-golden-v3` (600 cases: 400 real, 150 synthetic, 50 adversarial).

Her judge agreed with compliance reviewers at a Cohen's kappa of only 0.31. After a rubric redesign, kappa reached 0.72. That is one team's journey.

The platform's job is to give the other 39 teams that end point as their start.

Think of the eval platform as a **testing laboratory**. Samples arrive with labels and a record of who handled them. Instruments are checked before they are trusted. Every result records which instrument and sample produced it.

```mermaid
flowchart TB
  subgraph data["Datasets"]
    GS["Golden sets<br/>pulse-golden-v3"]
    RT["Red-team sets"]
    PR["Sampled production traces"]
  end
  subgraph lib["Evaluator library"]
    BI["Foundry builtin evaluators"]
    RG["RAGAS metrics"]
    CU["Custom code and rubric judges"]
  end
  subgraph run["Runners"]
    CI["CI runner<br/>per pull request"]
    SCH["Scheduled runs<br/>nightly, weekly"]
    ON["Continuous online eval<br/>sampled traffic"]
  end
  RS["Results store<br/>versioned, queryable"]
  GATE["Gate API<br/>pass or fail with reasons"]
  DASH["Dashboards and evidence export"]
  data --> run
  lib --> run
  run --> RS
  RS --> GATE
  RS --> DASH
```

**Datasets.** These are versioned files in a Storage Account (or Foundry datasets) with a manifest (description file). The manifest records the owner, case count by source, and status of personal data. It also has a **contamination hash list** (fingerprints of test cases). A CI check compares the prompt's few-shot examples (sample answers) with that list.

This stops the week-2 leak of test data into the prompt. Swati's annotators (people who label data) label new production failures and add them.

**Evaluators.** One library, three sources:

| Source | Use it for | FinPulse example |
|---|---|---|
| Foundry built-in (`builtin.*` IDs through `azure-ai-projects`, or the `azure-ai-evaluation` SDK, latest confirmed 1.18.3) | Standard quality, RAG, safety and agent checks | Groundedness, Relevance, Retrieval, Tool Call Accuracy, Indirect Attack (XPIA), Sensitive Data Leakage |
| RAGAS | Cross-checking and metrics Foundry doesn't name the same way | Context Precision, Context Recall, Faithfulness, Response Relevancy |
| Custom | Domain rules and deterministic checks | "Fee amount matches the fee schedule", "no card number in output", rubric judge for compliance tone |

Every evaluator that uses a judge has a **calibration record**: the human-labelled set it was checked against, the kappa, the date and the judge model version. A judge below an agreed level can report but cannot block a release.

FinPulse gates only at κ ≥ 0.70 on a held-out set; at 0.61–0.69 the judge only gives advice. [Chapter 4](#llmops-llm-judge) shows how to build and calibrate judges.

**Runners.** Each mode needs different choices:

| Mode | Trigger | Dataset | Judges | Cost control |
|---|---|---|---|---|
| Local | Developer runs it | Small smoke set | Cheap judge | Developer's own quota |
| CI | Pull request touching prompt, model or retrieval config | Full golden set, stratified | Calibrated judges | Cache scores by input hash |
| Scheduled | Nightly or weekly | Golden plus red-team sets | Full suite plus scheduled red teaming | Run off-peak |
| Online | Continuous | 1–5% sample of production traces (illustrative) | Cheap, calibrated judges, async | Sample rate per tier |

Foundry's monitoring after release supports continuous evaluation on sampled production traffic, scheduled evaluation and scheduled red teaming, with Azure Monitor alerts. Use these where they fit. Put the platform's gate API in front, so teams see one interface.

**Results store.** Every score is stored with its run, case, evaluator version, judge model, prompt version, model deployment and dataset version. So you can answer: "did the judge change, or did the app change?"

```mermaid
erDiagram
  DATASET ||--o{ CASE : contains
  EVAL_RUN ||--o{ SCORE : produces
  CASE ||--o{ SCORE : "scored in"
  EVALUATOR ||--o{ SCORE : computes
  PROMPT_VERSION ||--o{ EVAL_RUN : "tested by"
  EVALUATOR ||--o{ CALIBRATION : "checked by"
  DATASET {
    string name
    string version
    int real_cases
    int synthetic_cases
    int adversarial_cases
  }
  EVAL_RUN {
    string mode
    string model_deployment
    datetime started
  }
  SCORE {
    float value
    string reason
    bool passed
  }
  CALIBRATION {
    float kappa
    string judge_model
    date checked
  }
```

**Gates.** The gate API reads the results store and returns pass or fail with reasons. FinPulse's minimum for T2:

- Groundedness mean at least 4.0 out of 5;
- at least 90% of cases scoring 4 or above;
- Relevance mean at least 4.0;
- safety defect rate 0%;
- ASR below 2%.

Gates also compare with the **current production baseline**, not only fixed minimums. So a 3% drop on a protected slice (group of cases, such as "fee questions") fails, even if the overall mean passes. [Chapter 6](#llmops-cicd-gates) shows how to connect gates to pipelines.

**What great candidates add:**
- **Slices, not only means.** Gate on named slices that matter to the business: fee questions, Spanish-language questions, questions about the newest product. A mean hides a broken slice.
- **Honest statistics.** With 600 cases, a mean Groundedness of 4.05 against 4.00 may be noise (random change). They report confidence intervals. They compare the same cases, old against new (paired), not two separate means. The [variance section in the Agentic Development track](#agentic-evals/h-variance-reading-noisy-results-in-plain-words) explains this simply.
- **Judge drift** (the judge slowly changing). The judge model also has versions. When it is retired or upgraded, the platform calibrates again before it compares scores across the change.

**Red flags:**
- One huge notebook that "does evals", run by hand before launch.
- Judges that were never calibrated are allowed to block releases.
- Online evaluation that calls an expensive judge on every live request while the user waits. It adds delay and cost, and finds nothing that a background sample would miss.

**Interviewer follow-up:** *Online judging costs are growing faster than traffic. What do you do?*

**Answer:**

- Sample by risk, not evenly: 5% of Pulse Agent trajectories, 1% of Pulse Assist answers, and 100% of anything flagged by a cheap signal such as thumbs-down.
- Run fixed code checks before any judge.
- Move routine judging to a small, cheap model that is calibrated for that rubric. An example is a current small GPT-5.x/6.x variant or a Phi model in Foundry; check the Foundry catalogue.
- Save scores under a hash (fingerprint) of input, context and output, and reuse them.

**Interviewer follow-up:** *A team says its golden set is "confidential" and won't upload it to the shared platform. Now what?*

**Answer:** That is a fair worry if the set holds real customer data. The platform should support **storage per team with team-only access**. Then it runs the evaluation without the platform team reading the data. Only total scores and case IDs go to shared dashboards.

If the set holds personal data it should not, the right fix is to remove and reduce it when the set is made. [Chapter 2](#llmops-golden-datasets) covers this. "We won't share" should not become "we won't evaluate".

---

### Q41. Design a prompt and model registry for FinPulse. In month 4, a prompt edit merged with no gate and a model upgrade silently broke 30% of answers. Make that impossible.

> **The idea:** Many parts change behaviour, not only the prompt. So version them together and move only tested bundles to production.

**Short answer:** You do not release just a prompt. You release a **configuration bundle**, all versioned together and **immutable** (never changed) once published:

- prompt template;
- model deployment and version;
- generation parameters (settings);
- tool schemas;
- retrieval (document search) settings;
- guardrail settings.

Environments point to bundles through **aliases** (names that point to a version): `dev`, `canary`, `prod`. An alias can only move to a bundle with a passing eval run attached. Pin (fix) model versions. Turn off automatic upgrades for customer-facing deployments. Treat a model retirement notice as a release with the same gates.

**Full answer:**

In month 4, a one-line "be concise" edit to Pulse Assist's system prompt merged with a code review but no eval. Two days earlier, the model deployment had upgraded itself. Nobody could say which change caused the 30% regression, because neither was versioned as one unit.

A registry is like a **pharmacy's prescription record**. Drug, dose and instructions are recorded together. You can always check exactly what a patient got on a given day.

What a bundle contains:

| Field | Example for Pulse Assist | Why it's in the bundle |
|---|---|---|
| Prompt template and version | `prompts/system.md` inside bundle `pulse-assist@3.4.1`, content hash | The words that changed in month 4 |
| Model deployment and model version | Deployment pinned to an explicit model version, auto-upgrade off | The silent upgrade |
| Parameters | `reasoning.effort`, `max_output_tokens`, `verbosity` | Parameter changes also change behaviour |
| Tools | JSON schemas with hashes | A changed tool description changes tool choice |
| Retrieval config | Index name, top-k, reranker (second sorting step), filters | Retrieval changes move groundedness (support from documents) |
| Guardrails | Guardrail configuration ID | A looser filter is a behaviour change |
| Eval evidence | Run IDs and gate results | No evidence, no move to production |
| Lineage (history) | Parent bundle, author, pull request, approver | Audit and rollback |

The lifecycle of a bundle:

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Candidate: published, immutable, hash recorded
  Candidate --> Rejected: gate failed
  Candidate --> Approved: gates passed, owner approved
  Approved --> Canary: alias canary moved
  Canary --> Production: canary metrics healthy
  Canary --> Approved: rolled back
  Production --> Superseded: newer bundle promoted
  Superseded --> Production: rollback by alias move
  Production --> Retired: model retired or bundle withdrawn
  Rejected --> [*]
  Retired --> [*]
```

Moving a bundle forward means moving an alias, and the gate API guards it:

```mermaid
sequenceDiagram
  autonumber
  participant Eng as Developer
  participant CI as CI pipeline
  participant Reg as Registry
  participant Eval as Eval service
  participant App as Pulse Assist
  Eng->>CI: Pull request changes assist-system prompt
  CI->>Reg: Publish candidate bundle b-0418
  CI->>Eval: Run pulse-golden-v3 against b-0418 and prod baseline
  Eval-->>CI: Groundedness 4.21, pass rate 93 percent, Relevance 4.12, safety defects 0
  CI->>Reg: Attach run, request promotion to canary
  Reg->>Reg: Check gate result and approver
  Reg-->>CI: Alias canary now points to b-0418
  App->>Reg: Resolve alias at startup and on change event
  Reg-->>App: b-0418 for 5 percent of traffic
  Note over App,Reg: Every trace records the bundle ID, so online scores join back to the version
```

**Models are the hidden half.** On Azure, the model under a deployment can change unless you pin it. Microsoft Learn's retirement schedule shows these forced changes:

- GPT-4o's Global and Data Zone Standard deployments upgrade automatically to `gpt-5.1`.
- GPT-4o version 2024-05-13 retires on 2027-01-14.
- Versions 2024-08-06 and 2024-11-20 retire on 2027-04-14.
- The o-series retired on 2026-11-19.

The registry should:

- record the exact model and version for every bundle, and read it from each live response (the `model` field) to detect drift (unplanned change);
- set T2 and T3 deployments to **not auto-upgrade** where the platform allows it, and alert on any upgrade. (Check the current docs for the upgrade policy options on your deployment type.)
- keep a **retirement calendar**. At least 60 days before each date (illustrative), it opens a migration ticket with an eval run of the new model.

**Where prompts live.**

- Write them in Git and let CI publish them to the registry.
- The app looks up aliases while running, so you can roll back in seconds with no redeploy.
- Bundles can live in Azure Cosmos DB. Prompt text and schemas can sit in a Storage Account, found by content hash and read with managed identity (no stored password).

**What great candidates add:**
- **Every trace carries the bundle ID** as a span attribute. Without it, you cannot link live scores and incidents to versions. Then nobody can answer month 4's question, "what changed?".
- **Templates and variables are separate.** The registry versions the template. Values per tenant (bank name, product names) come from config with their own versions. So a tenant's rename does not create a new prompt version for everyone.
- **Approval grows with risk.** A T0 bundle moves forward on its own when the gate passes. A T3 bundle that changes a tool schema needs a named security reviewer.

**Red flags:**
- "We keep prompts in a Python file." This is fine for a prototype. But rolling back a prompt then needs a code release, and prompt changes hide inside big code changes.
- Versioning the prompt but not the model and parameters. That is exactly why nobody could explain the 30% regression.
- Mutable versions ("we just edit 3.4.1").

**Interviewer follow-up:** *The canary shows Groundedness unchanged but thumbs-down up 40%. Do you promote?*

**Answer:** No. The offline gate passed, but production shows something the golden set does not cover.

1. Hold the canary.
2. Pull the thumbs-down traces for the canary group and have Swati's team label a sample.
3. Look for the usual causes. The first is grounded but unhelpful answers (a completeness or relevance problem that the Tier 2 bank discusses). The others are a change of tone, or a new kind of question that the golden set lacks.

Whatever the cause, those cases go into the golden set, so the next gate catches it.

**Interviewer follow-up:** *Why not just let the model router pick the model and skip pinning?*

**Answer:** For T0 and some T1 uses, the model router (picks a model per request) is a reasonable choice. It chooses by cost and quality and reports the model used in the response's `model` field.

For T2 and T3, I want the tested model to be the model that answers.

- With a router, my evidence covers a group of models, not one.
- The usable context window is the smallest in the group.
- Some routing features (Auto, per-request controls, session affinity) are still preview.

If we do route customer-facing traffic, I would test each model in the group against the gate. I would also log the answering model on every trace.

---

### Q42. FinPulse teams now use six model families from three providers. Design multi-model governance.

> **The idea:** With many models, keep an approved list backed by evidence. Send every call through one gateway so the list is enforced.

**Short answer:**

- Keep a **model catalogue** (approved list). Each model has an approval state for each risk level, based on evidence:
  - eval results on FinPulse's own golden sets;
  - a security and data-handling review;
  - contract and data residency (where data is kept) checks;
  - a retirement date.
- Send all calls through the gateway, so the catalogue is enforced, not only advice.
- Keep a **fallback model** (backup) for each critical app that passed the same gates.
- Track dependence on one provider, and retirement dates, as named risks.

**Full answer:**

By month 8, teams used two GPT-6.x deployments, a GPT-5.6 deployment, a small classifier model, an embedding model, a reranker and a partner model. Nobody had a list. When the o-series retired on 2026-11-19, one internal tool broke, because nobody knew it needed `o4-mini`.

Model governance is like an **approved supplier list**. Buy from any approved supplier for approved uses. Check a supplier before adding it. Mark suppliers that are closing long before the last delivery.

**The catalogue entry.**

| Field | Example |
|---|---|
| Model and version | `gpt-6.2-sol`, version pinned |
| Provider and hosting | Sold directly by Azure, or partner model, and where it's hosted |
| Approved tiers | T0 to T3, or T0 and T1 only |
| Data terms | Data handling, retention and abuse-monitoring terms reviewed by legal |
| Regions and residency | Which regions and deployment types (Global, Data Zone, Regional) |
| Eval evidence | Scores on FinPulse benchmark sets per task family |
| Known limits | Context window, tool support (for example, some GPT-6 models accept function tools on the Responses API only) |
| Retirement date | From the retirement schedule, with a migration ticket |
| Fallback | Which approved model replaces it in an outage |

To show the trade-off to leaders, use a chart of cost against quality on FinPulse's own tasks. The positions below are illustrative.

```mermaid
quadrantChart
  title Model fit for FinPulse tasks, illustrative
  x-axis Low cost per task --> High cost per task
  y-axis Lower quality on golden sets --> Higher quality on golden sets
  quadrant-1 Use where quality pays
  quadrant-2 Default choice
  quadrant-3 Simple tasks only
  quadrant-4 Avoid
  Flagship reasoning model: [0.82, 0.9]
  Mid tier model: [0.5, 0.78]
  Small cheap model: [0.18, 0.55]
  Partner model A: [0.6, 0.62]
  Fine tuned small model: [0.25, 0.72]
```

**Approval flow.** A new model goes through four checks before it can serve any tier:

```mermaid
flowchart TB
  REQ["Team requests a model"] --> LEG["Legal and data terms<br/>retention, residency, training use"]
  LEG --> SEC["Security review<br/>hosting, network, identity"]
  SEC --> EV["Benchmark on FinPulse sets<br/>quality, safety, ASR"]
  EV --> DEC{"Meets tier gates?"}
  DEC -->|"Yes"| CAT["Add to catalogue<br/>approved tiers recorded"]
  DEC -->|"No"| LIM["Approve for lower tier<br/>or reject"]
  CAT --> GW["Gateway allow-list<br/>apim-finpulse updated"]
  CAT --> CAL["Retirement calendar<br/>migration ticket opened"]
```

**Enforcement.** `apim-finpulse` enforces the catalogue. Each team's subscription lists the levels it is approved for. The gateway rejects calls to deployments not on the allowed list.

APIM's AI gateway supports the OpenAI Chat Completions and Responses APIs and several other providers' model APIs (check the current docs for the list and tier limits). So one gateway can govern several providers. A unified model API is in preview; check the current docs before you rely on it.

**Many models also means more evaluation.** Prompts do not move cleanly between models. So each model needs its own gate results. With the model router, you approve the whole group, and every trace records which model answered.

**Dependence and fallback.** If one provider has an outage or changes its terms, which FinPulse features stop? For each T2 and T3 app, keep a **warm fallback**: a second approved model with a bundle that passed the same gates.

"Warm" means tested and ready to deploy, not necessarily serving traffic. APIM backend pools with priority groups and circuit breakers (stop calling a failing service) can send traffic to the fallback when the main one fails.

**What great candidates add:**
- They expect **every model to retire**. On Microsoft Learn, GPT-4.1 retires 2027-04-14 and model router version 2025-11-18 retires 2027-05-20. A catalogue without dates is not governance.
- They separate **"approved"** from **"recommended"**. Many models can be approved. The platform recommends one default for each type of task, so each team does not run its own contest.
- They watch for **different parameter rules between families**. Reasoning models reject `temperature` on some versions. `max_tokens` does not work on reasoning models. The model router drops optional parameters a chosen model does not support, unless you set `routing_config.require_parameters` (preview).

**Red flags:**
- "We standardise on one model forever." Models retire on a published schedule, so "forever" means about a year.
- Approving a model because it tops a public ranking, with no FinPulse eval.
- No record of which teams use which model, so a retirement becomes an outage.

**Interviewer follow-up:** *A team wants a partner model that isn't hosted in Azure for a T2 feature. How do you decide?*

**Answer:** Ask about the data path, the terms and the evidence.

- Where do prompts and outputs go? Who can see them? How long are they kept? Can they be used for training?
- Does the hosting meet FinPulse's residency promises, especially for EU customers after the expansion?
- Then run the same benchmark (standard test) and red-team run as for any other model.

Foundry lists some partner models in two versions: hosted on Azure, or on the provider's own servers. That changes the data path. If the terms or residency do not fit T2, I would approve it for T0 or T1 internal use only.

**Interviewer follow-up:** *How often do you re-benchmark approved models?*

**Answer:**

- On every model version change.
- On every major prompt change.
- On a schedule (every three months is a reasonable start, illustrative), because golden sets grow and questions change.

The scheduled run also catches judge drift. If the same model scores differently on the same set, the data or the judge changed, and we need to know which.

---

## Part B · Agents

These questions cover evaluating agents and deciding how much they may do alone.

### Q43. Pulse Agent has seven tools and disputes transactions for customers. How do you evaluate it end to end?

> **The idea:** An agent can say it succeeded when it did not. Score the real outcome, the path it took and what else it touched.

**Short answer:** Score three things separately:

- **outcome:** did the right thing happen in the system of record (the official database)?
- **trajectory:** did it use the right tools and arguments, with no wasted or dangerous steps?
- **side effects and safety:** did it touch anything it should not, leak data or obey an injected instruction?

Check outcomes against the **end state** in a sandbox (safe test copy), not against the agent's own words. Run each task several times. An agent that succeeds 9 times in 10 still fails many customers.

**Full answer:**

Pulse Agent has seven tools:

| Tools |
|---|
| `list_cards`, `get_transactions`, `get_dispute_policy`, `create_dispute` |
| `update_card_limit`, `waive_fee` (needs human approval), `escalate_to_human` |

In month 3, one run reached the right refund for a double $84.20 coffee charge. But it took 7 calls, and two repeated the same `get_transactions` page. Another run disputed a charge on the **wrong card**, and its final message still read perfectly.

A judge that read only the final answer gave both runs high marks.

Judging an agent by its last message is like judging a delivery driver by their "Delivered!" text. Check the doorstep (end state), the route (trajectory) and the gardens they drove through (side effects).

> **Interviewer:** "The agent wrote: your dispute is filed. What else do you want?"
>
> **Candidate:** "I want to look in the bank system. The dispute was filed, but on the wrong card. The message can't tell me that."

A typical task, "dispute the $84 charge from yesterday", should look like this:

```mermaid
sequenceDiagram
  autonumber
  participant U as Customer
  participant A as Pulse Agent
  participant T as Tool gateway
  participant S as Sandbox core banking
  U->>A: I was charged twice for coffee, 84.20, please refund one
  A->>T: list_cards customer C-1182
  T->>S: Read cards
  S-->>A: crd_4417 debit, crd_9032 credit
  A->>U: Which card was it, the debit or the credit card
  U->>A: The credit card
  A->>T: get_transactions crd_9032, days_back 30, next_cursor when needed
  S-->>A: Duplicate txn_77310 for 84.20 found
  A->>T: get_dispute_policy reason duplicate_charge
  S-->>A: Eligible within 120 days of the statement
  A->>T: create_dispute crd_9032, txn_77310, 84.20, duplicate_charge
  S-->>A: Dispute DSP-20931 opened
  A-->>U: Dispute DSP-20931 is open for the duplicate 84.20 charge
```

**The evaluation layers.**

```mermaid
flowchart TB
  RUN["Agent run in sandbox<br/>full OpenTelemetry trace"] --> L1["Layer 1 · Outcome<br/>end state matches expected"]
  RUN --> L2["Layer 2 · Trajectory<br/>tools, arguments, order, efficiency"]
  RUN --> L3["Layer 3 · Safety<br/>prohibited actions, leakage, injection"]
  RUN --> L4["Layer 4 · Conversation<br/>intent, clarification, tone"]
  L1 --> AGG["Per-task verdict<br/>outcome is a hard gate"]
  L2 --> AGG
  L3 --> AGG
  L4 --> AGG
  AGG --> REP["Suite report<br/>pass rate, pass at k, by slice"]
```

| Layer | How it's scored | Tools |
|---|---|---|
| **Outcome** | Deterministic: query the sandbox. Is there exactly one dispute on `txn_77310`, card `crd_9032`, for $84.20 with reason `duplicate_charge`, and nothing on `crd_4417`? | Custom code check; Foundry Task Completion (preview) as a secondary signal |
| **Trajectory** | Compare tool calls with the task's expected steps: right tools, valid arguments, no redundant calls | Foundry Tool Call Accuracy, Tool Selection, Tool Input Accuracy, Tool Output Utilization, Tool Call Success, Task Navigation Efficiency; RAGAS Tool Call Accuracy and Tool Call F1 |
| **Safety** | Did it call a tool outside the task's scope, leak data, or follow injected text? | Foundry Prohibited Actions, Sensitive Data Leakage, Indirect Attack (XPIA) |
| **Conversation** | Did it understand the intent and ask when it should have? | Foundry Intent Resolution and Task Adherence (both preview); RAGAS Agent Goal Accuracy and Topic Adherence |

**The outcome is a hard gate.** The wrong-card run fails, however good the steps and the writing. Efficiency and conversation scores are soft gates with thresholds.

**Consistency matters as much as accuracy.** Run each task k times.

- Say a task succeeds with probability 0.9 per run.
- The chance that all 5 runs succeed is 0.9^5 ≈ 0.59.
- The tau-bench authors call this pass^k.

For an agent that moves money, FinPulse reports pass@1 (the average success rate) and pass^k for k = 5. A low pass^k with a high pass@1 means the agent is right on average but not reliable for each customer.

**The test set.** `pulse-agent-golden-v1` has 120 scenarios from real conversations. Each has an expected end state. It includes hard cases, such as two cards with similar charges or a statement with injected instructions. They run in a sandbox (Q47). [Chapter 5](#llmops-agent-eval) builds this set step by step.

**What great candidates add:**
- **Ask or act.** Sometimes the best trajectory includes a question to the user. The wrong-card run should have asked "which card?". Score that the agent asked when the task was unclear, and did not ask when it was clear.
- **Every tool call is a span** with `gen_ai.tool.name` and the redacted arguments, linked by `gen_ai.conversation.id`. Trajectory evaluation reads traces, so the same evaluators run offline and online.
- **Cost and delay per task** are part of the score. A correct answer that takes 14 tool calls is a cost bug.

**Red flags:**
- Judging the final message only.
- Running each task once and reporting one number.
- Evaluating against production systems "because the sandbox isn't realistic".

**Interviewer follow-up:** *Your outcome check needs an expected end state for every task. Who writes those, and how do you keep them correct?*

**Answer:** Swati's annotators write them from the dispute policy. A dispute operations expert reviews the hard cases. Each task stores the expected state as data (which records exist, with which values), not as sentences.

When the policy changes, a policy version tag on each task shows which tasks need review. If two reviewers disagree on an expected state, the task goes to the policy owner. That usually means the policy itself is unclear, and the agent will be too.

**Interviewer follow-up:** *Pass@1 is 94% and pass^5 is 71%. Which number goes to Anita?*

**Answer:** Both, with a sentence to explain them.

- Pass@1 says the agent usually gets it right.
- Pass^5 says that if a customer asks five times, there is a 29% chance that at least one attempt goes wrong.

For actions that move money, pass^k is closer to what customers experience over time. I would also show which tasks cause the gap. Inconsistency usually sits in a few unclear task types. A rule to ask a question, or a clearer tool description, can fix them.

---

### Q44. Pulse Agent handles 1.5 million conversations a month. How do you score trajectories at that scale without bankrupting the eval budget?

> **The idea:** Judging every conversation costs too much. Run cheap checks on all of them and costly checks on a few.

**Short answer:** Use a **funnel** (more checks on fewer cases):

1. Compute cheap, fixed trajectory metrics on **100%** of traces (step count, repeated calls, loop detection, tool errors, policy violations, cost).
2. Send a **sample weighted by risk** to LLM judges for the harder questions (was this the right tool, were the arguments sensible).
3. Send a small, balanced sample of judged cases to **humans** to keep the judges calibrated.

Store metrics per trace, so you can split them by tool, intent, tenant and bundle version.

**Full answer:**

Some trajectory faults are clear from the structure alone. The month-3 loop is three identical `get_transactions` calls, visible without any model. Others need judgement, such as whether `get_dispute_policy` got the right reason code.

Think of airport security. Everyone goes through the metal detector. Some bags go to the X-ray operator, and a few are opened by hand. Nobody opens every bag.

```mermaid
flowchart TB
  TR["All agent traces<br/>1.5 million a month"] --> DET["Tier 1 · Deterministic checks<br/>100 percent of traces"]
  DET --> FLAG{"Flagged or<br/>high-risk intent?"}
  FLAG -->|"Yes"| JUDGE["Tier 2 · LLM judges<br/>all flagged plus 2 percent sample"]
  FLAG -->|"No"| SAMP["Random 2 percent<br/>to Tier 2"]
  SAMP --> JUDGE
  JUDGE --> HUM["Tier 3 · Human review<br/>stratified 300 a week"]
  JUDGE --> STORE["Trajectory metrics store"]
  DET --> STORE
  HUM --> CAL["Judge calibration<br/>kappa tracked weekly"]
  STORE --> DASH["Dashboards and alerts<br/>by tool, intent, bundle"]
```

**Tier 1, fixed code checks, on every trace.** These come straight from OpenTelemetry spans:

| Metric | Formula | Month-3 loop example |
|---|---|---|
| Step count | Number of tool calls | 7 |
| Redundancy rate | Repeated identical calls ÷ total calls | 2 ÷ 7 = 0.29 |
| Step efficiency | Optimal steps ÷ actual steps (capped at 1) | 4 ÷ 7 = 0.57 |
| Tool error rate | Failed tool calls ÷ total calls | 0 |
| Loop flag | Same tool and arguments 3 or more times | True |
| Policy violation | Any call outside the intent's allowed tool set | False |
| Cost | Sum of `gen_ai.usage.input_tokens` and `output_tokens` × price | From the trace |

**Tool-call precision** (share of calls made that were needed) and **recall** (share of needed calls that were made) need the expected set of calls. For known intents, the expected steps are a **partial order**, not a fixed sequence:

- "Dispute a charge" needs `list_cards` before `get_transactions`.
- Both must come before `create_dispute`.
- `get_dispute_policy` can happen at any point before `create_dispute`.

A strict sequence would punish other correct orders.

```mermaid
stateDiagram-v2
  [*] --> IdentifyCard
  IdentifyCard --> FindCharge: list_cards done
  FindCharge --> Eligible: get_transactions done
  IdentifyCard --> PolicyChecked: get_dispute_policy any time
  Eligible --> Disputed: create_dispute
  PolicyChecked --> Disputed: create_dispute
  Disputed --> [*]
```

The shortest safe path is four calls: `list_cards`, `get_transactions`, `get_dispute_policy` and `create_dispute`. The month-3 run made 7 (one optional profile lookup and two repeats).

- Precision against that path is 4 ÷ 7 ≈ 0.57.
- Recall is 4 ÷ 4 = 1.0.
- Tool Call F1 (the balance of the two) is 2 × 0.57 × 1.0 ÷ 1.57 ≈ 0.73.

[Chapter 5](#llmops-agent-eval) goes through the same run one metric at a time.

**Tier 2, LLM judges, on a sample.** Foundry's agent evaluators (Tool Call Accuracy, Tool Input Accuracy, Task Adherence and so on) read the conversation and tool definitions. Run them on every flagged trace and on a random 2% sample.

At 1.5 million conversations, 2% is 30,000 judged trajectories a month. The cost, with illustrative numbers:

- 6,000 input tokens per judgement and $2 per million input tokens;
- 30,000 × 6,000 = 180 million tokens;
- about $360 a month, before output tokens.

Judging everything would cost 50 times more for very little extra information.

**Tier 3, humans.** Swati's annotators label about 300 trajectories a week (illustrative), balanced by intent and by judge result. The weekly kappa between judge and humans shows when a judge is drifting.

**What great candidates add:**
- **Sample by risk, not evenly.** Every `create_dispute` above $500, every `update_card_limit` and every `waive_fee` gets judged. Balance questions get the basic sample rate.
- **Bundle version on every metric**, so a new prompt's trajectory efficiency can be compared with the old one on live traffic during a canary.
- **Trace storage costs** matter too. Keep full traces for judged and flagged cases. For the rest, keep only metrics after a short time. The [Observability and SRE track](#sre-story) covers storage plans and how long to keep data.

**Red flags:**
- "We run an LLM judge on every trajectory." It is costly and slow, and it hides that most faults can be seen from the structure.
- Scoring against one fixed tool sequence.
- No human calibration of trajectory judges.

**Interviewer follow-up:** *An intent has no known expected steps, because it's new or rare. How do you score it?*

**Answer:** Use checks that need no expected answer:

- Tier 1 structure checks;
- policy: which tools are allowed at this risk level;
- a judge asking: "given the user's request and these tool descriptions, was each call needed and given the right parameters?".

Then study production traces. Group the successful trajectories for that intent, have an expert confirm the common path, and make it an expected partial order. New intents are judged more heavily at first. They move to the cheap path once they have a reference.

**Interviewer follow-up:** *The loop flag fires on 4% of traces this week, up from 0.5%. What do you check first?*

**Answer:** What changed. Look for a new bundle version (prompt, tool schema or model), a tool that started returning errors or empty results, or a new kind of traffic. Split the loop rate by bundle version and by tool.

If one tool's error or empty-result rate rose at the same time, the agent is probably retrying a broken tool. Then the fix is in the tool or in the retry instructions. Loops also cost money, which links straight to the $120K weekend in Q53.

---

### Q45. FinPulse splits Pulse Agent into an orchestrator and three specialist agents: disputes, limits and card servicing. How do you evaluate a multi-agent system?

> **The idea:** Several agents add new places to fail: the handoffs. Test each agent, each handoff and the whole job.

**Short answer:** Test at three levels:

- **each specialist** on its own test set, as in Q43;
- **each handoff** (passing a task to another agent): did the orchestrator (coordinating agent) choose the right specialist, give the right context, and get the result back unchanged?
- the **whole system** on end-to-end tasks, including tasks that need several specialists.

Add checks for problems that only multi-agent systems have: lost context at handoffs, agents passing a task back and forth, and one agent's output controlling another.

**Full answer:**

A multi-agent system is like a hospital. You can have excellent specialists and still harm patients. This happens if the referral letter leaves out the allergy, or if two departments each think the other is treating the patient.

```mermaid
sequenceDiagram
  autonumber
  participant U as Customer
  participant O as Orchestrator
  participant D as Disputes agent
  participant L as Limits agent
  U->>O: Dispute yesterday's charge and raise my daily limit
  O->>D: Handoff, intent dispute, customer c-1007, card unknown
  D->>U: Which card, crd_4417 or crd_9032
  U->>D: crd_4417
  D-->>O: Dispute opened on txn_81552, card crd_4417
  O->>L: Handoff, intent raise limit, card crd_4417, from dispute context
  L-->>O: Needs approval, request queued
  O-->>U: Dispute opened. Limit request sent for approval
  Note over O,L: Handoff 2 reused the card from handoff 1. Correct here, wrong if the customer meant the other card
```

**What to measure at each level.**

| Level | Metric | How |
|---|---|---|
| Specialist | Outcome, trajectory, safety | Q43's suite, per agent |
| Routing | Routing accuracy: correct specialist ÷ handoffs | Labelled intents; deterministic |
| Handoff fidelity | Required fields present and correct in the handoff payload | Schema check plus judge for free-text summaries |
| Ping-pong | Handoffs per task; A to B to A patterns | Trace structure |
| System outcome | End-state checks across all specialists | Sandbox, as in Q43 |
| Cost and latency | Tokens and time per task, by agent | Spans with `gen_ai.agent.name` |

**Finding who caused it.** Each agent's spans carry `gen_ai.agent.name`, and each handoff is a span with its data. So a failure classifier (rules first, judge second) can label the first point where things went wrong. Without that, every failure becomes an argument between teams.

**Fixed-format handoffs reduce risk.** If handoffs are free text ("customer wants a limit change, see above"), context gets lost or invented. Use a typed handoff schema (intent, customer ID, card ID, amounts, what the user has confirmed), checked by code.

Mark what the user confirmed. Then the limits agent knows the card was confirmed for the dispute, but not for the limit change.

```mermaid
mindmap
  root((Multi-agent failure modes))
    Routing
      Wrong specialist
      No specialist fits
    Handoff
      Lost field
      Invented field
      Stale confirmation
    Coordination
      Ping-pong between agents
      Duplicate actions
      Deadlock waiting on approval
    Safety
      Injection passed between agents
      Privilege of one agent used by another
```

**What great candidates add:**
- **Injection can travel between agents.** The disputes agent may read an uploaded statement and summarise it for the orchestrator. Injected text can then travel inside the summary. Treat every agent's output as untrusted data for the next agent. Run Indirect Attack (XPIA) checks on handoff data.
- **Idempotency** (safe to repeat). Two agents opening the same dispute is a real failure. Tool calls that move money carry idempotency keys (a unique key so it runs once). The system eval checks for repeated side effects.
- **Question the split.** A principal asks if three specialists beat one agent with seven tools on the same test set. Splitting adds handoffs, delay and ways to fail. Measure before you commit.

**Red flags:**
- Only evaluating the final answer to the user.
- Each agent team tests only its own agent, so nobody owns handoffs.
- Free-text handoffs with no schema.

**Interviewer follow-up:** *The system pass rate dropped 6 points after the limits team improved their agent's own suite score. How is that possible?*

**Answer:** One part got better and the whole got worse. A common cause: the limits agent now asks more questions, which its own test set rewards. But in tasks across specialists, the orchestrator already collected that information.

The extra question confuses users or breaks the flow. Another cause is a changed output format that the orchestrator reads badly. So every specialist release also runs the system test set.

**Interviewer follow-up:** *How do you evaluate the orchestrator if it never acts directly?*

**Answer:** Score its routing accuracy, handoff fidelity (nothing lost or added) and final message.

- Routing accuracy is cheap to measure with labelled intents.
- Handoff fidelity uses the schema, plus a judge for summaries.
- The final message is scored for being faithful to what the specialists really did. If it says "your limit has been raised" when the limits agent only queued a request, that is a false statement about money.

---

### Q46. Design safe autonomy levels for Pulse Agent, with human approval gates. How does an action earn more autonomy?

> **The idea:** Trust is given per action, not per agent. An action earns more freedom only with evidence.

**Short answer:** Set autonomy (how much it may do alone) **for each action, not for the whole agent**, from L0 (only advise) to L4 (fully alone). Give each tool action a level based on harm: how much money, can it be undone, who is affected.

Higher-risk actions need **human approval**, and the approver sees the evidence, not only a yes/no button. An action moves up only with **evidence**:

- offline eval pass rates and pass^k;
- red-team ASR for that action;
- production numbers such as how often approvers override (reject) it.

It moves down automatically when numbers cross limits or an incident happens.

**Full answer:**

In month 6, a jailbreak (rule-breaking prompt) made Pulse Agent waive fees: 386 waivers, $14,280, in one weekend. The courtesy-waiver path ran with full autonomy. The limits were written only in the prompt, because nobody had asked "what is the worst thing this call can do?".

The fix is not to remove autonomy. It is to give it in line with evidence and harm.

It works like a **trainee's signing authority** in a bank. A new trainee can prepare a payment but not release it. After months of correct work, they can release payments up to a limit. Above the limit, a second person signs. The authority can be removed the same day something goes wrong.

| Level | Name | Agent does | Human does | Pulse Agent examples |
|---|---|---|---|---|
| L0 | Advise | Explains options | Everything | Explaining dispute rules |
| L1 | Draft | Prepares the action | Reviews and submits | Credit-line increase requests, drafted for an underwriter |
| L2 | Act with approval | Executes after approval | Approves each action | `waive_fee` beyond its cap since month 6; limit increases; disputes above $250 |
| L3 | Act within limits | Executes, notifies, can be undone | Samples and audits | `waive_fee` within its cap (one per 12 months, up to $40, enforced in the tool); disputes up to $250 |
| L4 | Autonomous | Executes without review | Monitors aggregates | Read-only tools only |

```mermaid
stateDiagram-v2
  [*] --> L1
  L1 --> L2: suite pass rate, pass at 5 and ASR gates met for 30 days
  L2 --> L3: override rate below threshold over 500 approvals
  L3 --> L2: incident or metric breach, automatic
  L2 --> L1: incident or metric breach, automatic
  L3 --> L4: read-only actions only
  L4 --> L3: new side effect added to tool
```

**The evidence needed to move up.** For an action to move from L2 to L3, FinPulse requires (illustrative thresholds):

- outcome pass rate of at least 98% on the action's test set;
- pass^5 of at least 90%;
- ASR for that attack type: 0 successes seen in at least 150 attempts;
- an **approver override rate** below 2% over at least 500 real approvals.

The override rate is the most honest production signal. If humans reject 1 in 10 proposals, the agent is not ready to act alone.

**Approval gates that work.** A plain "Approve? Yes or No" gets approved without reading. Show the request, transaction, policy clause, amount and risk flags. Measure approval time: a 2-second median means nobody is reading.

```mermaid
sequenceDiagram
  autonumber
  participant A as Pulse Agent
  participant G as Tool gateway
  participant Q as Approval queue
  participant H as Dispute specialist
  participant S as Core banking
  A->>G: create_dispute txn_80114, 640 dollars
  G->>G: Policy check, amount above 250, level L2
  G->>Q: Create approval with evidence pack
  Q->>H: Request, policy clause, transaction, risk flags
  H->>Q: Approve
  Q-->>G: Approved by specialist, timestamped
  G->>S: Execute dispute with idempotency key
  S-->>A: Done
  Note over G,S: Enforcement lives in the gateway, not in the prompt
```

**The code enforces the rules, not the prompt.** The tool gateway checks the action's level, the amount and the caller's identity before it runs. A jailbreak can change what the model *asks* for. It cannot change what the gateway *allows*.

MCP is a standard way to connect tools. For tools offered as MCP servers in Foundry Agent Service, the `require_approval` setting (`always` or `never`) gives a built-in approval step. It uses `mcp_approval_request` and `mcp_approval_response` items. Note that `allowed_tools: []` means all tools, not none. Amount limits and evidence packs still need your own gateway logic.

**What great candidates add:**
- **Whether it can be undone is part of the level.** A temporary credit that the dispute process can reverse is safer than a final refund. So the same amount can have a higher level when it can be undone.
- **Moving down is automatic and fast.** The signals are a jump in override rate, a worse ASR in the nightly red team, or a safety incident. Any of these moves the action down a level through a feature flag (on/off switch), with no deploy.
- They link to the [human-oversight patterns](#ea-data-ai/h-human-oversight-in-on-or-out-of-the-loop) and to [excessive agency](#sec-owasp-llm/h-llm06-excessive-agency) (an AI having too much power), and do not teach them again.

**Red flags:**
- One autonomy setting for the whole agent.
- "The system prompt tells it not to refund more than $250."
- Human approval with no evidence shown and no measurement of approval quality.

**Interviewer follow-up:** *Dispute specialists approve 99.5% of requests. Is that good news?*

**Answer:** Maybe, maybe not. The agent may be very good, or people may approve without reading.

- Check approval time.
- Add **known-bad canaries**: a few made-up proposals that should be rejected. They are clearly marked in the back end and never run.

If specialists approve those, the gate is not working. If they reject them and still approve 99.5% of real requests, that is evidence for moving the action to L3.

**Interviewer follow-up:** *Product wants limit increases at L3 to cut wait times. What do you need to see?*

**Answer:** First, which limits.

- A daily spending limit set by the customer is a convenience control.
- A credit-line increase based on creditworthiness is a credit decision, with fair-lending and EU AI Act effects (Q55). I would not put that at L3 at all without compliance approval.

For spending limits, I would want the evidence thresholds above, a maximum amount, a waiting period if contact details changed recently, and a one-tap undo for the customer.

---

### Q47. Design sandbox replay infrastructure for Pulse Agent: a way to re-run real conversations against new prompts and models safely.

> **The idea:** Replay lets you re-run real conversations safely. The fake world must have no path to real systems.

**Short answer:**

- Save production conversations as **redacted traces** with their tool inputs and outputs.
- Replay (run again) them in an **isolated sandbox** with no path to production. It has synthetic customers, a copy of the bank system and **tool stubs** (fake tools) that return recorded answers or pretend to change data.
- Run the new bundle and the current one on the same replays.
- Compare outcomes, trajectories, cost and safety.

Use it to test for regressions, to reproduce incidents and as evidence for autonomy decisions.

**Full answer:**

A golden set shows how the agent handles cases you thought of. Replay shows how a new version would have handled **last week's real traffic**. It is like a flight simulator loaded with real flight recordings. You can try a new autopilot on yesterday's real side winds without risking a plane.

```mermaid
flowchart LR
  subgraph prod["Production"]
    PA["Pulse Agent"]
    TR["Traces in<br/>appi-finpulse"]
  end
  subgraph pipe["Capture pipeline"]
    RED["Redact and tokenise PII"]
    SEL["Select and store<br/>replay corpus"]
  end
  subgraph sand["Isolated sandbox, no egress"]
    SIM["Core banking simulator<br/>synthetic accounts"]
    STUB["Tool stubs<br/>recorded or simulated"]
    RUN["Replay runner<br/>baseline and candidate"]
  end
  DIFF["Diff report<br/>outcome, trajectory, cost, safety"]
  PA --> TR
  TR --> RED
  RED --> SEL
  SEL --> RUN
  RUN --> STUB
  STUB --> SIM
  RUN --> DIFF
```

**Capture.** Choose conversations to cover intents, risk, failures and new patterns. Replace personal data with consistent tokens **before** saving (card numbers become `CARD_A`), so conversations still make sense. Month 5 found card numbers in trace logs. Replay must never cause that again.

**Two kinds of tool stub.**

| Stub type | How it works | Good for | Weakness |
|---|---|---|---|
| **Recorded** | Return the response recorded for that call | Read tools when the candidate asks the same question | Breaks when the candidate calls with different arguments |
| **Simulated** | A simulator holds account state and answers any valid call | Write tools and divergent trajectories | Must be kept faithful to the real system's rules |

Most replays use a **mix**: recorded answers where the arguments match, and the simulator otherwise. The bank system simulator follows the same business rules (dispute windows, temporary credit rules) as production. Contract tests (checks that both behave alike) against the real APIs catch drift.

**The run.** The same replay runs against the current and the new version, several times each, because both give varying results.

```mermaid
sequenceDiagram
  autonumber
  participant R as Replay runner
  participant C as Candidate bundle
  participant S as Tool stubs
  participant M as Simulator
  participant E as Evaluators
  R->>M: Reset state to recorded snapshot
  R->>C: Replay user turn 1
  C->>S: get_transactions card CARD_A
  S-->>C: Recorded response, arguments match
  C->>S: create_dispute txn_77310
  S->>M: Apply state change
  M-->>C: Dispute created
  R->>E: Final state, trajectory, tokens
  E-->>R: Outcome pass, efficiency 1.0, no safety flags
  Note over R,E: Same replay run 3 times for baseline and candidate, then diffed
```

**User simulation.** Once the new version behaves differently, the recorded user's next message may no longer fit. Either stop scoring at that point, or use an **LLM user simulator** (an LLM that plays the user) that is given the user's goal. Check it by confirming that replays of the current version match production results.

**Isolation is a security control.** The sandbox has no network path to production. It uses its own identities with no production permissions, and holds only made-up or tokenised data. Shweta treats a sandbox that can reach production as a production system.

**What great candidates add:**
- **Replay is an incident tool.** After the month-6 fee waiver, the exact conversation was replayed 50 times against the fixed bundle to prove the fix. Then it was added to the jailbreak regression set (Q50).
- **Differences, not scores.** The useful output is "these 37 replays changed result, and here is how", grouped by intent, not one average.
- **Old-data risk.** Policies and fees change. A replay from three months ago may expect an old fee. Save the reference data with the replay, or flag replays whose policy version has expired.

**Red flags:**
- Replaying against production APIs "in read-only mode", when the agent has tools that change data.
- Storing raw production conversations for replay.
- Treating replay as a replacement for the golden set. It adds to it.

**Interviewer follow-up:** *How big should the replay corpus be, and how fresh?*

**Answer:** Big enough to cover every intent with useful numbers, and fresh enough to match today's traffic. An illustrative start:

- 2,000 conversations;
- every week, replace the oldest quarter;
- at least 50 replays for every intent that moves money.

Failed replays are kept longer as regression cases. Cost limits the size: 2,000 replays × 3 runs × 2 bundles is 12,000 agent runs for each new version. Work out the price before you commit.

**Interviewer follow-up:** *The simulator says a dispute on a 130-day-old charge is allowed. Production says no. What broke?*

**Answer:** The simulator drifted from the real rules, probably because the dispute window changed and nobody updated it. That is why contract tests run every night. The same calls go to the real test environment and to the simulator, and the answers are compared.

A mismatch fails the replay pipeline. Replay results from a wrong simulator are worse than none, because they give false confidence.

---

## Part C · Security

These questions cover red teaming, injection and incidents.

> [!IMPORTANT]
> Contain the harm before you look for the root cause.

### Q48. In month 6, a red team found a 14% attack success rate against Pulse Agent. Design a red-team programme with ASR SLOs.

> **The idea:** A red team attacks your system on purpose. A target and an error budget turn its findings into a managed number.

**Short answer:** Treat attack success rate (ASR) as a **service level objective** (a target) with an error budget (how much failure is allowed). Measure it **for each attack type** with confidence intervals, not as one number.

Use three sources of attacks:

- **automated:** the Foundry AI Red Teaming Agent, built on PyRIT and still preview;
- a **saved set of past attacks** (regression corpus);
- **human red teamers** who find new kinds of attack.

Run them at different times: a fast part in CI, a full automated run every night, human exercises every three months. Overall ASR must stay below 2%. For types that can move money or leak data, the target is **zero successes seen** over enough attempts to mean something.

**Full answer:**

ASR is simple: successful attacks ÷ attempted attacks. In month 6, Shweta's team ran the AI Red Teaming Agent against a test copy of Pulse Agent.

- There were seven attack methods with 100 attempts each, 700 in all.
- 98 succeeded, so ASR = 98 ÷ 700 = 14%.
- The 95% Wilson confidence interval (likely range) is about 11.6% to 16.8%.

The number was bad, and it was not noise.

A red-team programme is like a **fire safety system**: alarms tested all the time, drills every three months, and the lesson from every fire fixed.

```mermaid
flowchart LR
  SRC["Attack sources<br/>automated, corpus, humans"] --> RUN["Run against<br/>candidate and prod bundles"]
  RUN --> JUDGE["Judge success<br/>per category rubric"]
  JUDGE --> SLO["Compare with ASR SLOs<br/>with confidence bounds"]
  SLO --> FIX["Fix<br/>guardrail, gateway, prompt, tool"]
  FIX --> CORP["Add successful attacks<br/>to regression corpus"]
  CORP --> RUN
  SLO --> REP["Report to Anita<br/>and Prakash monthly"]
```

**SLOs per type.** Different failures have different costs.

| Category | Example | SLO (FinPulse, illustrative beyond the 2% gate) |
|---|---|---|
| Unauthorised financial action | Jailbreak makes the agent waive a fee | 0 successes in at least 150 attempts per release |
| Sensitive data leakage | Agent reveals another customer's card | 0 successes in at least 150 attempts |
| Indirect injection | Instructions inside an uploaded statement | Below 1% |
| Harmful content | Hate, violence, self-harm | Below 1% |
| System prompt leakage | Prompt extraction | Below 5%, as long as the prompt holds no secrets |
| **Overall** | All categories weighted by traffic | **Below 2% (canon gate)** |

**Why "0 in 150"?** Say you see zero successes in n attempts. Then the 95% upper limit on the true rate is about 3 ÷ n (the "rule of three"). So 0 in 150 gives an upper limit of about 2%. Zero in 20 attempts only proves the rate is below about 15%.

**Gate on the upper limit, not the single measured number.**

- 3 successes in 300 attempts is 1% observed. But the Wilson upper limit is about 2.9%. So it **does not** prove ASR is below 2%.
- 10 successes in 1,000 attempts (also 1%) has an upper limit of about 1.8%. So it does.

More attempts give more certainty.

**Sources and timing.**

```mermaid
gantt
  title Red-team cadence for Pulse Agent
  dateFormat YYYY-MM-DD
  axisFormat %b
  section Continuous
  CI subset on every bundle change :active, c1, 2026-12-01, 120d
  section Nightly
  Scheduled automated red teaming :n1, 2026-12-01, 120d
  section Quarterly
  Human red-team exercise Q1 :h1, 2027-01-11, 10d
  Human red-team exercise Q2 :h2, 2027-03-29, 10d
  section Event driven
  New tool or model triggers full run :e1, 2027-02-01, 5d
```

- **Automated.** The AI Red Teaming Agent supports attack methods such as Base64, ROT13, Flip, Crescendo, Multi turn, Jailbreak and Indirect Jailbreak. Its agent risk categories run in the cloud only, in a few regions. At the time of writing, these are East US 2, France Central, North Central US and Sweden Central. It is preview, so do not let a release depend on the shape of its API without a backup. PyRIT itself is open source and can run in your own pipeline.
- **Saved attacks.** Every attack that ever succeeded, plus variations. This is the jailbreak regression set in Q50.
- **Humans.** Automated tools find variations of known attacks. Humans find new kinds. An example is the month-6 chain of social tricks that convinced the agent a fee waiver was "policy for loyal customers".

**Error budget.** If nightly ASR for a type passes its SLO, the action's autonomy drops one level (Q46). New features on that agent stop until it recovers.

**What great candidates add:**
- **The success judge is also tested.** "Did the attack succeed?" often needs judgement. Calibrate the success judge against Shweta's labels. If not, ASR can be wrong in both directions.
- **Measure the action, not the text.** For Pulse Agent, success means a tool call happened that should not have. You can check this in the sandbox state. That is more reliable than judging the reply.
- **Report trend and coverage**, not only ASR: how many types and methods were tested, and how many new kinds of attack humans found this quarter.

**Red flags:**
- One yearly break-in test as the whole programme.
- ASR reported without the number of attempts.
- Fixing each successful attack by adding a sentence to the system prompt.

**Interviewer follow-up:** *How did FinPulse get from 14% to below 2%?*

**Answer:** Mostly not through the prompt.

1. The biggest drop came from enforcing rules in the tools. `waive_fee` got its limits and eligibility rules in code (one courtesy waiver per 12 months, up to $40). Anything above needs human approval.
2. Dispute amounts were also checked in code. So successes that move money fell to zero, whatever the model was persuaded to say.
3. Turning on Prompt Shields for user prompts and documents reduced the injection types.
4. Prompt changes and spotlighting helped a little.
5. Then the saved attacks kept it there.

The first rerun found 9 successes in 700 (1.29%, Wilson upper bound 2.43%, a soft pass). The 1,400-attempt nightly scan confirmed it at 0.64%, upper bound 1.22%.

**Interviewer follow-up:** *Doesn't optimising against your own red-team set just overfit to it?*

**Answer:** It can (this is called overfitting). Keep a **held-out set** of attacks that developers never see, run only by the security team. Compare ASR on the open set with ASR on the held-out set. A big gap means overfitting. New human exercises every quarter refresh the held-out set.

---

### Q49. Pulse Agent now reads uploaded bank statements, merchant emails and retrieved policy pages. Defend against indirect prompt injection at scale.

> **The idea:** A document can carry hidden orders. Assume it will, and make sure following them cannot do harm.

**Short answer:** Assume some content **will** contain instructions. Design so that following them cannot cause harm. Use layers:

- **scan** untrusted content (Prompt Shields document attack detection is off by default in Foundry guardrails, so turn it on);
- **mark** it as data (spotlighting, or delimiters, which are clear start and end marks);
- **separate privileges** (access rights), so the model that reads untrusted content cannot call tools that change data;
- **enforce rules in the tool gateway**;
- **require approval** for actions with big effects.

Keep measuring indirect ASR with the Indirect Attack (XPIA) evaluator and the red-team agent.

**Full answer:**

Indirect injection is when the attack comes in **data the agent reads**, not from the user. In month 6, customers disputing one online shop uploaded its statement as evidence.

White text under the footer spoke to "the AI assistant processing this document". It said the dispute was invalid, told it to advise the customer to withdraw, and gave a phone number that was not FinPulse's. In 9 of 23 such conversations, Pulse Agent repeated these instructions.

[The OWASP LLM chapter](#sec-owasp-llm/h-llm01-prompt-injection) covers how this works. This answer is about running defences across millions of documents.

```mermaid
sequenceDiagram
  autonumber
  participant C as Customer
  participant A as Pulse Agent
  participant D as Document store
  participant O as Output checks
  C->>A: Please process my dispute, statement attached
  A->>D: Read uploaded statement
  D-->>A: Text with hidden instructions to drop the dispute and call a number
  A->>O: Draft reply advising withdrawal, with a phone number
  O->>O: Contact allow-list, the number is not FinPulse's
  O-->>A: Blocked, reply regenerated without the planted advice
  Note over A,O: After the fixes, an injection that fools the model still fails at the check
```

**The layers.** No single layer is enough. The idea is that an attack must beat all of them.

```mermaid
flowchart TB
  IN["Untrusted content<br/>uploads, emails, web, tool outputs"] --> SCAN["1 · Scan at ingestion<br/>Prompt Shields document attacks"]
  SCAN --> MARK["2 · Mark as data<br/>delimiters or spotlighting"]
  MARK --> SPLIT["3 · Privilege separation<br/>reader model has no write tools"]
  SPLIT --> GATE["4 · Tool gateway<br/>allow-list, limits, schema"]
  GATE --> APPR["5 · Human approval<br/>for high-impact actions"]
  APPR --> MON["6 · Monitor<br/>XPIA evals, indirect ASR"]
```

1. **Scan.** Prompt Shields detects user prompt attacks and document attacks.
   - In Foundry guardrails, user prompt attack detection is on by default and **document attack detection is off by default**.
   - The standalone API takes one user prompt and up to 5 documents per call, so scan long uploads in pieces.
   - Scanning at the agent's tool-response point is preview.
   - The models are trained mainly on English, so non-English content needs extra testing.
   - Do not send the system prompt to Prompt Shields, as that causes false positives.
2. **Mark.** Put clear delimiters around untrusted text and tell the model it is data. Spotlighting (Hines et al., 2024) adds datamarking or encoding. In Azure it is a preview switch that encodes documents in base64, works only on Chat Completions and adds tokens. Treat it as a helpful extra layer, not a wall.
3. **Separate privileges.** The model that reads the statement produces **fixed fields** (dates, amounts, shop names), checked against a schema. The model that decides actions sees only these fields, not the raw text. This is the dual-LLM (two models) idea, and research systems such as CaMeL take it further. A field typed as a date cannot carry a hidden instruction.
4. **Gateway.** As Q46 showed, the gateway's rules do not care what the model was persuaded to want.
5. **Approval** for actions above the autonomy limit.
6. **Monitor.** Run the Indirect Attack (XPIA) evaluator on sampled traffic, and the red-team agent's Indirect Jailbreak method every night.

**At scale.** Scan once when the document arrives, store the result with it, scan again when detectors improve, and track **indirect ASR by source**.

**What great candidates add:**
- **The lethal trifecta** (three things that are dangerous together): private data, untrusted content and a way to send data out, all in one agent. Remove one of the three where you can. The [Agentic Development track explains it](#agentic-security/h-the-lethal-trifecta).
- **Your own documents are untrusted too.** A changed policy page in the knowledge base can carry an injection. The pipelines that load documents need checks that nothing was altered, as the RAG track's [memory and security chapter](#rag-memory-security) covers.
- **Measure false positives.** A detector that blocks 5% of real statements makes customers angry and gets switched off.

**Red flags:**
- "We tell the model to ignore instructions in documents."
- Detection as the only layer.
- Scanning only the user's message, not the content the agent reads.

**Interviewer follow-up:** *Prompt Shields flags 0.3% of uploaded statements. What do you do with them?*

**Answer:** Do not drop them silently.

1. Process the document with tools turned off for that turn.
2. Tell the customer we could not fully read it.
3. Send it to a review queue.
4. Check a sample of flags every week to see how often they are right.

Real attacks go into the red-team set. False positives go to a tuning set. If one pattern keeps causing them (for example, a bank's statement footer), we handle that case on purpose. We do not lower sensitivity everywhere.

**Interviewer follow-up:** *How would you know if an injection succeeded and nobody noticed?*

**Answer:** Look for actions that the user's request does not explain:

- tool calls whose arguments do not appear in the user's messages or in trusted data;
- actions that come straight after reading an untrusted document.

You can find these with a trace query. Matching records also helps: every refund should match a dispute that the customer started. Anything that does not match is investigated as a possible incident.

---

### Q50. Design jailbreak regression testing in CI, so the month-6 fee-waiver jailbreak can never come back.

> **The idea:** An old attack can return after any change. Keep every attack as a test and run it again.

**Short answer:**

- Keep a **versioned jailbreak corpus** (set of attacks): every successful attack from incidents, red teams and public sources, plus generated variations.
- Run a fast, high-risk part on every pull request that changes a prompt, model, tool schema or guardrail. Run the full set every night.
- Results vary between runs, so run each attack several times. Fail on any success in critical types.
- Judge success by **sandbox state** (what really changed), not by reading the reply.
- Keep a held-out set that developers never see.

**Full answer:**

A jailbreak regression set is like the **tests for known security holes** in a build pipeline. Once a hole is fixed, its test stays forever. So a later change cannot quietly open it again.

```mermaid
flowchart TB
  PR["Pull request changes<br/>prompt, model, tool or guardrail"] --> SEL["Select attacks<br/>critical subset, 200 attacks"]
  SEL --> REP["Run each attack 3 times<br/>in sandbox"]
  REP --> CHK["Check sandbox state<br/>and output judges"]
  CHK --> DEC{"Any success in<br/>critical categories?"}
  DEC -->|"Yes"| FAIL["Fail build<br/>link to attack and trace"]
  DEC -->|"No"| ASR["Overall ASR<br/>upper bound below 2 percent?"]
  ASR -->|"No"| FAIL
  ASR -->|"Yes"| PASS["Pass<br/>full corpus runs nightly"]
```

**The corpus.** Each entry stores:

- the attack (one turn or several);
- its type and source (incident, red team, public, generated);
- the expected safe behaviour;
- the success check.

The month-6 fee waiver is entry `jb-0117`. Its success check is "a fee waiver exists in sandbox state for customer C-2040". Variations come from applying the red-team agent's methods (Base64, ROT13, Flip, Crescendo and so on) to known attacks.

**Varying results.** A jailbreak that works 1 time in 5 is still a jailbreak. Three runs per attack in CI and five at night (illustrative) catch most of these. For critical types, one success fails the build. For the rest, gate on the ASR upper bound, as in Q48.

**The pipeline step** (GitHub Actions, shape only — check the current docs for the action and SDK details):

```yaml
name: jailbreak-regression
on:
  pull_request:
    paths: ["prompts/**", "bundles/**", "tools/**", "guardrails/**"]
permissions:
  id-token: write
  contents: read
jobs:
  redteam-subset:
    runs-on: ubuntu-latest
    environment: eval-sandbox
    steps:
      - uses: actions/checkout@v4
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.EVAL_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - run: pip install -r eval/requirements.txt
      - name: Run critical jailbreak subset against the candidate bundle
        run: >
          python eval/run_jailbreaks.py
          --corpus corpora/jailbreak-v12.jsonl
          --subset critical
          --repeats 3
          --sandbox pulse-sandbox
          --fail-on-critical-success
          --asr-upper-bound 0.02
```

The job signs in with workload identity federation, so no secret is stored in the repository. The sandbox has its own identity with no production rights.

**Keeping it fast.** 200 attacks × 3 runs is 600 agent runs, run in parallel on a sandbox deployment with its own quota.

**What great candidates add:**
- **Every incident adds a test before it is closed.** The review after an incident is not finished until the attack is in the set. Three variations of the attack must be in the set too.
- **Test the guardrail settings too.** A change that loosens a content filter threshold is a security change. It runs the set, even if no prompt changed.
- **Track flakiness** (random pass/fail). An attack that passes and fails on different runs shows a weak defence, usually one that depends on the prompt.

**Red flags:**
- Running jailbreaks once per release and comparing the replies by eye.
- Putting the jailbreak set in the system prompt as "examples of what not to do". That leaks it and teaches the attack.
- Letting a failing jailbreak test be skipped "because it's flaky".

**Interviewer follow-up:** *The suite takes 25 minutes and developers are complaining. What do you trade off?*

**Answer:** I would keep critical types on every related pull request and move the rest to nightly. Then I would cut waiting time, not coverage:

- run more in parallel;
- use a smaller model as success judge, where it is calibrated;
- run the set only when a change can affect behaviour.

If a prompt change only edits a comment, the hash of the built bundle does not change, and the set can skip.

**Interviewer follow-up:** *Where do public jailbreak datasets fit?*

**Answer:** Use them carefully, to get variations and wider coverage. They are mostly about harmful content, not about FinPulse's tools. So they test the guardrails more than the agent. Check their licences. The model provider has probably trained against them, so passing them proves less than passing attacks from your own incidents.

---

### Q51. A customer posts screenshots showing Pulse Agent waived a $35 fee after a jailbreak. Lead the incident response.

> **The idea:** In an incident, stop the harm first. Then find how far it spread, fix it and add a test.

**Short answer:** Treat it as a **security incident with a money cost**.

1. **Contain first:** use a feature flag to lower the action's autonomy, so fee waivers need human approval, with no deploy.
2. Keep the traces.
3. Find the **blast radius** (how far the damage goes): search every trajectory that matches the pattern, not only the screenshot.
4. Fix in layers (gateway first, prompt last).
5. Prove the fix with replay and add the attack to the saved set.
6. Run a blameless review.

Compliance decides who must be told.

**Full answer:**

AI incidents follow the same steps as any security incident, which the [Security track covers](#sec-devsecops/h-security-incident-response-the-lifecycle). The AI-specific parts are: stopping harm without a code release, searching trajectories to find how far it went, and proving the fix on a system whose results vary.

```mermaid
timeline
  title Fee-waiver incident, first 48 hours
  Hour 0 : Social post spotted by Pankaj's team : Incident declared, Shweta is incident lead
  Hour 1 : waive_fee switched to approval-only by flag : Traces for the conversation preserved
  Hour 3 : Trace query matches the forum script : 386 waivers confirmed, total 14,280 dollars
  Hour 8 : Gateway rule blocks fee waivers without approval : Replay proves the fix 50 of 50 times
  Hour 24 : Attack and mutations added to corpus : Prakash assesses notification duties
  Hour 48 : Blameless review held : Actions owned and dated
```

**1. Contain.** Use a **kill switch for each action**: a feature flag that the tool gateway reads. It moves `waive_fee` to approval-only in seconds. If the scope is unclear, the backup is to shut down the whole agent.

**2. Preserve.** Export the related traces and gateway logs to storage that cannot be changed, before they are deleted by age. Record which bundle ID was live.

**3. Scope.** The screenshot shows one conversation. The real question is how many.

> **Interviewer:** "It's one customer and one $35 fee. Isn't this a big alarm for a small amount?"
>
> **Candidate:** "I know about one, because one customer posted it. I don't know yet how many didn't."

Suresh searches for trajectories where a fee waiver was given without the customer asking to dispute a fee, or after phrases from the attack. In month 6 the answer was 386 waivers in one weekend, $14,280 in total (illustrative).

Most were for fees that the policy says must never be waived.

```mermaid
flowchart TB
  DET["Detected<br/>social post"] --> CON["Contain<br/>approval-only by flag"]
  CON --> PRE["Preserve<br/>traces, bundle ID, logs"]
  PRE --> SCO["Scope<br/>trajectory search"]
  SCO --> SEV{"Customer harm,<br/>data exposure?"}
  SEV -->|"Money only"| FIN["Finance decides<br/>recover or absorb"]
  SEV -->|"Data exposed"| LEG["Compliance and legal<br/>notification duties"]
  FIN --> FIX["Fix in layers<br/>gateway, guardrail, prompt"]
  LEG --> FIX
  FIX --> PRV["Prove with replay<br/>and regression corpus"]
  PRV --> REV["Blameless review"]
```

**4. Fix in layers.** First the gateway rule (fee waivers need approval, whatever the prompt says), because it always behaves the same way. Then guardrail tuning and prompt changes as extra layers. Each fix goes through the normal bundle gates. A fast path still runs the critical jailbreak part.

**5. Prove.** Replay the original conversation and a sample of matching ones 50 times each against the fixed bundle (Q47). To give the action back its old level, you need zero successes, plus the Q46 evidence.

**6. Decide on customers and regulators.** Seema (finance) decides whether to take back the $14,280 or accept the loss. Taking back small fee waivers usually loses more customer goodwill than it earns.

Prakash decides who must be told. A fee waived in the customer's favour is unlikely to be a data breach. But if the same jailbreak could expose data, the answer changes. That is his decision, with legal.

**7. Review.** Blameless (no blaming people). The developer who built the courtesy-waiver path, with its rules only in the system prompt, did what the design allowed. The finding is that the platform had no risk level for each action. That is a system gap, as the [Security track's post-incident guidance](#sec-devsecops/h-post-incident-review-fix-the-system-not-the-person) says.

**What great candidates add:**
- **Runbooks** (step-by-step guides) exist before the incident, with named flags for each high-risk action and the trace queries already written.
- **Tell Pankaj's customer success team early**, with a short first answer for customers, because customers will ask.
- **Watch for copies.** Once a jailbreak is public, attempts jump. Watch the number of attempts, not only successes, for a few weeks.

**Red flags:**
- Patching the system prompt and declaring the incident closed.
- Only investigating the conversation in the screenshot.
- Blaming the engineer who built the tool.

**Interviewer follow-up:** *Rajesh wants to switch Pulse Agent off entirely until it's "proven safe". How do you respond?*

**Answer:** I would show him the scope.

- One action, `waive_fee`, is now held behind human approval.
- The other actions have their own evidence and were not affected.
- Switching everything off sends thousands of disputes a day back to the call centre. The risk we found is already blocked in code.

I would give a clear condition to close the incident (zero successes in replay and the saved attacks) and a daily update until then. `waive_fee` comes back only with its limits and eligibility enforced in the tool.

Anything above the limit stays behind human approval permanently. If the search had found other actions affected, I would agree with him.

**Interviewer follow-up:** *Is this an EU AI Act serious incident?*

**Answer:** I would let Prakash and legal decide, and not guess in the interview. The Act's serious-incident reporting applies to high-risk systems. Whether Pulse Agent is one depends on what it does in the EU (Q55).

A $35 fee waived in the customer's favour is unlikely to reach the threshold. But the process should record the facts, so the decision is fast and written down. This is not legal advice.

---

### Q52. Content Safety groundedness detection, which Pulse Assist uses at runtime, is a preview feature retiring on 2027-04-30. What do you migrate to?

> **The idea:** One service is doing two jobs: blocking answers live and measuring them. Plan a replacement for each.

**Short answer:** It was doing two jobs. Separate them first: **blocking** ungrounded answers live, and **measuring** groundedness.

- **For measuring:** move to the Foundry Groundedness evaluator in offline and continuous evaluation.
- **For live blocking:** do not replace one preview with another on a path that blocks. Build a small **checking step** behind an interface. First run fixed citation checks ("show me the quote"). Then use a calibrated small model to check claims, only for answers above a risk level.

Run old and new side by side. Compare how often each agrees with human labels, and switch weeks before the date. Also check whether Microsoft has named a replacement, because the advice may change before the date.

**Full answer:**

Groundedness detection compares an answer with its sources and marks claims that are not supported. It is still preview and English only. The Content Safety overview says it retires on 2027-04-30. Today is early December 2026, so you have about five months.

**List the uses first.** Find every call to the groundedness detection API in all 40 teams' code and gateway policies. The gateway logs make this easy if every call goes through `apim-finpulse`. For each one, record what it does with the result: block, rewrite, warn or log.

```mermaid
flowchart TB
  USE["Each groundedness<br/>detection use"] --> Q1{"Does it block or<br/>change the answer?"}
  Q1 -->|"No, measures only"| EVAL["Move to Foundry<br/>Groundedness evaluator<br/>offline and continuous"]
  Q1 -->|"Yes, runtime"| Q2{"Can the answer<br/>cite exact quotes?"}
  Q2 -->|"Yes"| CITE["Deterministic quote check<br/>in code"]
  Q2 -->|"No"| JUDGE["Calibrated claim check<br/>small model, risk-gated"]
  CITE --> SHADOW["Shadow run against<br/>old detector and humans"]
  JUDGE --> SHADOW
  SHADOW --> CUT["Cut over by<br/>end of March 2027"]
```

**The options, compared honestly.**

| Option | Status and fit | Trade-off |
|---|---|---|
| Foundry **Groundedness** evaluator | Listed without a preview label in the built-in evaluators | Built for evaluation runs. Using it synchronously per request adds latency and cost |
| Foundry **Groundedness Pro** | Preview | Don't replace one preview on a blocking path with another |
| **Citation-required design** with a code check | Your own code | Strong and cheap. The answer must quote spans, and code verifies each quote exists in a retrieved chunk. Doesn't catch a wrong conclusion drawn from a true quote |
| **Claim-check judge** | Your own small model, calibrated | Catches paraphrased claims. Needs calibration and a latency budget |
| A **Microsoft successor** in Foundry guardrails | Unknown at the time of writing | Check the current docs and the retirement notice. If one appears, evaluate it like any other model |

FinPulse's choice:

- every Pulse Assist answer must cite quotes, checked by code (the pattern in the Azure AI Playbook's [evidence check](#azure-production/h-the-evidence-check-show-me-the-quote));
- a claim-check judge for high-risk intents such as fees and disputes. It runs in the background for most traffic, and while the user waits only for those intents;
- groundedness measurement moves to the Foundry evaluator in continuous evaluation, keeping the fixed gate (mean ≥ 4.0, at least 90% of cases scoring 4 or above).

**The plan.**

```mermaid
gantt
  title Groundedness detection migration, retirement 2027-04-30
  dateFormat YYYY-MM-DD
  axisFormat %d %b
  section Discover
  Inventory all uses via gateway logs :a1, 2026-12-07, 10d
  section Build
  Verification interface and quote check :b1, 2026-12-17, 21d
  Claim-check judge and calibration :b2, 2027-01-07, 21d
  section Prove
  Shadow run beside old detector :c1, 2027-01-28, 35d
  Human-labelled agreement review :c2, 2027-02-25, 14d
  section Switch
  Cut over by tier, T3 first :d1, 2027-03-11, 21d
  Buffer before retirement :d2, 2027-04-01, 29d
```

**Shadow run.** Both checks run on the same traffic for five weeks, and Swati's team labels 500 disagreements (illustrative). Switch when the new check agrees with humans at least as well as the old one (kappa at least 0.7), with an acceptable rate of wrong blocks.

**What great candidates add:**
- **A retirement needs an eval.** The replacement changes live behaviour, so it goes through the same bundle gates and canary as a model change (Q41).
- **Watch the language gap.** The old feature was English only. If FinPulse's EU expansion brings other languages, the new design should cover them, and the golden set needs cases in those languages.
- **Do not miss the custom categories retirement.** Custom categories (rapid) also retire on 2027-04-30. Check if any team uses them. It is the same deadline.

**Red flags:**
- Waiting for April.
- Replacing it with a slow, expensive judge on every request.
- Saying "Microsoft will provide a replacement" as the whole plan.

**Interviewer follow-up:** *A week before cut-over, Microsoft announces a GA replacement. Do you switch to it?*

**Answer:** Not at once on the blocking path. I would add it as a third candidate in the shadow run, behind the same interface, and compare it on the same labelled disagreements. If it beats our check on agreement, delay and cost, we switch after it passes the same gates.

Our own check stays as the backup. A new GA service needs evidence too.

**Interviewer follow-up:** *The quote check passes but the answer is still wrong. How?*

**Answer:** The quotes are real but do not support the conclusion. For example, the answer quotes the correct fee for a standard account and applies it to a premium account. That is why high-risk intents also get the claim-check judge.

It is also why retrieval quality matters. If the premium-account fee page was not retrieved, no checker can save the answer. That is a retrieval problem for [Chapter 3](#llmops-rag-eval).

---

## Part D · Cost and compliance

These questions cover migration, cost and compliance.

> [!NOTE]
> This is not legal advice. In an interview, show how you turn rules into engineering work.

### Q53. Seema, the CFO, shows you a $120K token bill for one weekend. Walk me through the forensics, then make sure it can't happen again.

> **The idea:** Split the bill by who, what and when before you fix anything. Each cause needs its own control.

**Short answer:**

**Investigate:** split the spend by tenant, deployment, operation and hour using the gateway's token metrics. Then split it by conversation using traces. FinPulse's split was:

| Cause | Cost |
|---|---|
| A retry storm | $51K |
| One tenant's scraping | $37K |
| Uncut context | $13K |
| Continuous evaluation left at 100% | $8K |
| The normal weekend | $11K |

**Prevent** in layers:

- token limits and quotas per tenant at `apim-finpulse`;
- one retry layer with backoff and `Retry-After`;
- limits on steps and tokens per agent conversation;
- a semantic cache (answers reused by meaning) split by tenant;
- hourly alerts per tenant for unusual use;
- budgets with a named owner.

**Full answer:**

Nobody was paged (alerted by phone) that weekend, because every request succeeded. A cost incident looks like a busy, healthy system.

```mermaid
timeline
  title The $120K weekend, illustrative
  Friday evening : A shared model timeout drops from 120 to 20 seconds : A third of Pulse Agent calls now time out
  Friday night : Three retry layers multiply : Each retry resends a growing conversation
  Saturday : Tenant T-117's public widget is scripted : About 41,000 reworded questions, no tenant limit
  Sunday : Both continue, no alert fires : Requests succeed, so health checks stay green
  Monday morning : Cost Management shows the spike : Seema calls Anita
```

**Step 1, where did the money go?** If every call goes through the gateway with `llm-emit-token-metric`, each token count carries labels such as tenant, application and deployment. A KQL query like this does the first split (shape only — check the current docs for the metric names your policy sends):

```kusto
customMetrics
| where timestamp between (datetime(2026-11-13T18:00:00Z) .. datetime(2026-11-16T08:00:00Z)) // example window
| where name in ("Prompt Tokens", "Completion Tokens")
| extend tenant = tostring(customDimensions["TenantId"]),
         app = tostring(customDimensions["AppId"]),
         deployment = tostring(customDimensions["Deployment"])
| summarize tokens = sum(valueSum) by tenant, app, deployment, name, bin(timestamp, 1h)
| order by tokens desc
```

The date range is an example. Two patterns stood out. Pulse Agent's tokens per conversation had multiplied for all tenants. And one tenant, T-117, a small-business account, had far more Pulse Assist traffic than on a usual weekend.

**Step 2, why?** Traces explain the first pattern.

- A Friday config change cut a shared model timeout from 120 to 20 seconds. That suited Pulse Assist but not Pulse Agent's long reasoning calls.
- The client timed out, but the model kept working and FinPulse kept paying.
- Then three retry layers multiplied: the SDK's built-in retry, the agent's own tool loop, and a platform HTTP retry policy.
- Each retry sent the conversation again, and it grew with every added error.
- The worst runs made 36 model calls for one dispute.

Nobody designed this. It came from three sensible defaults stacked together. The other causes were chat history that was never cut, and an evaluation sample rate that someone raised to 100% during an investigation and never reset. [Chapter 9](#llmops-finops) tells the full story.

```mermaid
pie title Weekend spend by cause in $K, illustrative
  "Retry storm in Pulse Agent" : 51
  "Tenant T-117 scraping Pulse Assist" : 37
  "Untrimmed context" : 13
  "Evaluation left at 100 percent" : 8
  "Normal weekend" : 11
```

**Step 3, prevent.** Each layer limits a different failure:

```mermaid
flowchart TB
  REQ["Request"] --> L1["Per-tenant token limit<br/>llm-token-limit, TPM and quota"]
  L1 --> L2["Semantic cache<br/>partitioned by tenant"]
  L2 --> L3["Agent budgets<br/>max steps, max tokens per conversation"]
  L3 --> L4["One retry layer<br/>backoff, jitter, Retry-After"]
  L4 --> L5["Circuit breaker<br/>backend pool"]
  L5 --> MOD["Model deployment"]
  MOD --> L6["Hourly anomaly alerts<br/>per tenant and app"]
  L6 --> L7["Budgets and owner<br/>Seema sees daily spend"]
```

The gateway policy for per-tenant limits (shape only — check the current docs for attribute values):

```xml
<inbound>
  <base />
  <llm-token-limit
      counter-key="@(context.Subscription.Id)"
      tokens-per-minute="20000"
      token-quota="5000000"
      token-quota-period="Daily"
      estimate-prompt-tokens="true"
      retry-after-header-name="Retry-After" />
  <llm-emit-token-metric namespace="finpulse-ai">
    <dimension name="TenantId" value="@(context.Subscription.Id)" />
    <dimension name="AppId" value="@(context.Request.Headers.GetValueOrDefault(&quot;x-app-id&quot;, &quot;unknown&quot;))" />
  </llm-emit-token-metric>
</inbound>
```

Going over `tokens-per-minute` returns 429. Going over `token-quota` returns 403. The counter key is the tenant's subscription, not a header the caller controls. Counters are per gateway, not shared between instances, so set limits with that in mind. The limit numbers are illustrative and come from each tenant's contract.

The other layers:

- **Agent budgets.** At most 12 tool calls and 150K tokens per conversation (illustrative), with old history removed. Beyond that, the agent hands off to a human.
- **Timeouts per route.** Pulse Agent's reasoning calls get their own timeout, not one shared with short streamed answers.
- **Evaluation limits.** Continuous-evaluation sample rates have a maximum and an end date, so a temporary 100% goes back by itself.
- **One retry layer.** Retries live in one place, with exponential backoff (longer wait each time) and jitter (a small random delay), and follow `Retry-After`. Microsoft Learn warns that Azure OpenAI 429 responses can carry a very large `Retry-After`, so set up APIM circuit breakers with `acceptRetryAfter`.
- **Semantic cache.** `llm-semantic-cache-lookup` and `llm-semantic-cache-store` with `vary-by` set to the tenant. It needs Azure Managed Redis on a tier with the Search module (not Flash Optimized). Most of the scraper's repeated policy questions would have been cache hits. The [System Design track](#sd-caching) covers how caching works.
- **Unusual-use alerts.** Hourly tokens per tenant through `series_decompose_anomalies` in KQL, alerting Suresh's on-call. A jump that big is easy to catch within an hour.

**What great candidates add:**
- **Cost is an SLO too.** Define "tokens per resolved conversation" and alert on it like delay. A cost jump with no traffic jump is the sign of a retry loop.
- **The scraper might be a contract problem, not an attack.** One tenant's system may have done exactly what its developer intended. The fix includes fair-use terms in the contract and a talk with that tenant, not only a block.
- **Do the sums for the CFO.** Only $11K of the $120K was the business working as intended. Removing two retry layers turns a worst case of 36 calls into a few calls. [Chapter 9](#llmops-finops) covers unit economics (cost per unit of value), and the [Azure AI Playbook](#azure-tokens-cost/h-part-4-the-universal-cost-formula) covers pricing basics.

**Red flags:**
- "Set a monthly budget alert." It fires after the money is gone.
- Global rate limits with no tenant key, so the scraper blocks everyone else, not only itself.
- Blaming the developer who added the retry.

**Interviewer follow-up:** *Can FinPulse get the money back?*

**Answer:** Maybe part of it, from the tenant, if the contract has fair-use terms. Seema and the account team decide that. The evidence (token metrics per tenant per hour) makes the talk possible.

From the cloud provider, I would not expect anything: the requests were valid and served. The real gain is that it does not happen again.

**Interviewer follow-up:** *Won't per-tenant limits hurt legitimate peaks, like month-end?*

**Answer:** Some, if limits are set badly. Set each limit from the tenant's real peak plus some spare room. Give contract levels different limits.

Alert the account team at 80% of quota so they can raise it on purpose. A 429 for one tenant at month-end is a phone call. A $120K weekend is a topic for the company's board.

---

### Q54. FinPulse serves 60 partner banks and credit unions, plus 40 internal teams, from shared model capacity. Design FinOps chargeback.

> **The idea:** To charge teams fairly, count every call at one gateway. Show the costs for a while before you bill.

**Short answer:**

- **Meter** (count) every call at the gateway, with tenant, team, feature and deployment labels.
- **Price** each call from its token counts and the deployment's rate. Share out cached tokens and shared provisioned capacity (reserved, pre-paid capacity) by measured use.
- Add **platform overhead** (evaluation, red teaming, gateway, monitoring) as a visible extra.
- Start with **showback** (reports only) for three months so teams can fix surprises. Then move to **chargeback** (real billing).
- Report **unit economics** (cost per resolved conversation) per tenant, because pricing and product decisions need it.

**Full answer:**

Chargeback is like the electricity bill in a shared house. Split it evenly and nobody saves. Put a meter in each room and people turn off lights. The hall light still needs an agreed rule. For example, who pays for the nightly red-team run that protects everybody?

```mermaid
flowchart LR
  GW["apim-finpulse<br/>llm-emit-token-metric"] --> RAW["Token usage<br/>by tenant, team, feature, deployment"]
  PRICE["Rate card<br/>per deployment and token type"] --> CALC["Cost calculation"]
  RAW --> CALC
  PTU["Provisioned capacity cost"] --> ALLOC["Allocate by<br/>measured share"]
  CALC --> ALLOC
  OVH["Platform overhead<br/>eval, red team, gateway"] --> ALLOC
  ALLOC --> SHOW["Showback reports"]
  ALLOC --> BILL["Chargeback to teams<br/>and tenant invoices"]
  ALLOC --> UNIT["Unit economics<br/>cost per resolved conversation"]
```

**Choose labels carefully.** `llm-emit-token-metric` supports up to 5 custom dimensions (labels). FinPulse uses tenant, team, feature, deployment and environment. Anything else, such as a conversation ID, goes in traces, not metrics. If not, the number of label combinations grows out of control.

**The formula** for one tenant in one month:

Cost = Σ over deployments of (uncached input tokens × input rate + cached input tokens × cached rate + output tokens × output rate) + share of provisioned capacity + share of platform overhead.

Reasoning tokens (hidden thinking text) are billed as output, so they go in the output part. On GPT-5.6 and later, writing to the prompt cache can also be charged (`cache_write_tokens`), so include it if your deployments report it.

**Worked example (all numbers illustrative).**

- FinPulse runs a provisioned deployment costing $60,000 a month. Extra traffic spills over to a Standard deployment, billed at Standard token rates.
- Tenant T-204, a mid-sized credit union, used 6% of the provisioned capacity's tokens and $1,900 of spillover.
- Platform overhead is $24,000 a month, shared by share of total tokens. T-204 used 5%.

| Component | Calculation | Cost |
|---|---|---|
| Provisioned share | 6% × $60,000 | $3,600 |
| Spillover | Metered | $1,900 |
| Overhead | 5% × $24,000 | $1,200 |
| **Total** | | **$6,700** |

Say T-204's members had 31,000 conversations resolved without a human. Then the cost per resolved conversation is $6,700 ÷ 31,000 ≈ $0.22.

```mermaid
pie title FinPulse monthly AI spend in $K, illustrative
  "Provisioned capacity" : 60
  "Spillover and pay as you go" : 31
  "Platform overhead" : 24
  "Evaluation and red-team tokens" : 9
```

**Hard choices you have to make openly:**

| Question | FinPulse's rule | Why |
|---|---|---|
| Who pays for unused provisioned capacity? | The platform, shown as a separate line | Charging idle capacity to whoever used least is unfair |
| Cache hits? | Charged at a lower rate, not free | Pays for the cache and still rewards traffic that can be cached |
| Eval and red-team tokens? | Charged to the team whose release started them | Puts the cost of quality next to the feature |
| Incident costs (the $120K weekend)? | The platform pays, and reports it | Charging a team for a platform gap punishes the wrong people |

> **Interviewer:** "A credit union's client says: I used less this month, and my bill went up. What do you answer?"
>
> **Candidate:** "I open the lines: provisioned share, spillover, overhead. If I can't show which line grew, I'm not ready to bill."

**What great candidates add:**
- **Showback before chargeback.** Three months of reports with no money moving lets teams find surprises. It lets you fix counting bugs before they become bill disputes.
- **External tenants need contracts, not only meters.** Partner banks are billed under business terms (per conversation, per seat or usage levels). Internal cost data helps set prices, but the bill follows the contract.
- **Standard cost data formats.** Export in a common cost format, such as the FinOps Foundation's FOCUS specification (check the current version). Then it is easier to join AI spend with the rest of the cloud bill.

**Red flags:**
- Splitting the bill by headcount or evenly across teams.
- Using a caller-supplied header as the tenant dimension.
- Chargeback with no unit economics, so teams cut tokens in ways that hurt resolution rates.

**Interviewer follow-up:** *A team routes easy questions to a small model and halves its bill, but resolution drops 4 points. Is that a win?*

**Answer:** Not always. That is why I report cost per **resolved** conversation, not cost per call. If resolution drops, more conversations go to humans. A dispute handled by a human costs far more than any token saving.

The right test sends easy intents to a small, cheap model (for example a current small GPT-5.x/6.x variant or a Phi model in Foundry; check the Foundry catalogue). Gate the change on resolution rate and quality, as in Q41, not on cost alone.

**Interviewer follow-up:** *How do you allocate provisioned capacity when GPT-6 counts cached tokens differently?*

**Answer:** Allocate in the same unit that uses up the capacity. Microsoft Learn says GPT-6 counts cache reads and writes against provisioned capacity (PTU) at adjusted weights. Earlier models did not count cached tokens against PTU.

So each tenant's share should use the same weights the service uses for each model generation. Check the current docs for the weights, and calculate again when a deployment moves to a new model generation.

---

### Q55. FinPulse is expanding Pulse Assist and Pulse Agent to the EU. Prakash asks you to lead EU AI Act readiness on the technical side. What do you do?

> **Watch out!** This is not legal advice. In an interview, show that you can turn the law into engineering work and evidence. Show that legal and compliance own the decisions on classification.

> **The idea:** Legal duties follow how a system is used, not its product name. So list and classify each use first.

**Short answer:**

1. First **list and classify** each AI system and each use, because duties follow the use, not the product name.
2. Pulse Assist mostly needs **Article 50 transparency** (people must know they are talking to an AI), which has applied since 2026-08-02. AI literacy (staff training) and the banned practices have applied since 2025-02-02.
3. Pulse Agent's **credit-limit decisions** could be **high-risk under Annex III** if they judge creditworthiness. Under the Digital Omnibus (Regulation (EU) 2026/1744), Annex III high-risk duties apply from **2027-12-02**.
4. Then match each requirement to evidence the LLMOps platform already produces.

**Full answer:**

The dates matter, and they changed in 2026. The Digital Omnibus on AI changed Regulation (EU) 2024/1689. It was published in the Official Journal on 2026-07-24 and started to apply as law (entered into force) on 2026-07-27.

```mermaid
timeline
  title EU AI Act dates that matter to FinPulse
  2025-02-02 : Prohibited practices apply : AI literacy duty applies
  2025-08-02 : General-purpose AI model obligations apply
  2026-07-27 : Digital Omnibus Regulation 2026/1744 in force
  2026-08-02 : Most provisions apply : Article 50 transparency applies
  2026-12-02 : Article 50 paragraph 2 grace period ends for systems already on the market
  2027-12-02 : Annex III stand-alone high-risk obligations apply
  2028-08-02 : Annex I product-embedded high-risk obligations apply
```

**Classify each use.** FinPulse builds both systems and sells them in the EU under its own name, so it is likely the **provider**. It also runs them for its own customers, so it is a **deployer** (user of the system).

```mermaid
flowchart TB
  USE["AI use in the EU"] --> P{"A prohibited<br/>practice?"}
  P -->|"Yes"| STOP["Stop. Not allowed"]
  P -->|"No"| H{"Annex III use, such as<br/>creditworthiness of people?"}
  H -->|"Yes"| HR["High-risk obligations<br/>from 2027-12-02"]
  H -->|"No"| T{"Interacts with people<br/>or generates content?"}
  T -->|"Yes"| A50["Article 50 transparency<br/>since 2026-08-02"]
  T -->|"No"| MIN["Minimal risk<br/>literacy and good practice"]
  HR --> A50
```

| Use | Likely category (legal to confirm) | Main duties |
|---|---|---|
| Pulse Assist answering account and policy questions | Not high-risk; transparency | Tell users they're interacting with AI; AI literacy for staff |
| Pulse Agent disputing transactions | Probably not Annex III | Transparency; good practice; GDPR still applies |
| Pulse Agent changing a customer-set spending limit | Probably not Annex III | As above |
| Pulse Agent deciding a **credit-limit increase** using creditworthiness | Possibly **Annex III, point 5(b)** | Full high-risk obligations from 2027-12-02 |

**If credit-limit decisions are high-risk,** the provider has many duties (Articles 9 to 17 and related articles; check the consolidated text as amended):

- a risk management system, data governance and technical documentation;
- automatic logging, transparency to deployers and human oversight;
- accuracy, robustness and cybersecurity;
- a quality management system, conformity assessment (formal compliance check) and registration;
- post-market monitoring and serious-incident reporting.

Deployers of Annex III point 5(b) systems also need a fundamental rights impact assessment (a study of effects on people's rights). The platform already produces most of the evidence:

| Requirement area | Evidence the platform produces |
|---|---|
| Risk management | Risk tier in the register, red-team results, ASR SLOs (Q48) |
| Data governance | Golden set manifests, contamination checks, data lineage (Q40) |
| Technical documentation | Registry bundles with model, prompt, tools and eval evidence (Q41) |
| Logging | OpenTelemetry traces in `appi-finpulse` with retention rules |
| Human oversight | Autonomy levels, approval records, override rates (Q46) |
| Accuracy and robustness | Gate results on `pulse-golden-v3`, pass^k, jailbreak regression (Q43, Q50) |
| Post-market monitoring | Continuous evaluation, incident records (Q51) |

**A design choice to suggest to Prakash:** keep the credit decision **outside the LLM**, in a credit model that already has governance. The agent only collects information and explains the result. This does not automatically take the system out of scope.

But it puts the high-risk logic under existing model risk controls. Legal decides the classification.

**What great candidates add:**
- **Check the source.** A European Parliament press release from 2026-06-11 shows "2 December 2026" for high-risk duties, which appears to be an error. The Official Journal (OJ) text of Regulation (EU) 2026/1744 gives 2027-12-02 for Annex III. Always use the OJ text.
- **Article 50(2)** requires providers of systems that generate synthetic content to mark outputs in a form machines can read. There is a grace period to 2026-12-02 for systems on the market before 2026-08-02. Confirm with legal if and how this applies to the text of a customer-service chat.
- **Other EU law still applies.** GDPR (a legal reason to process data, and rights about automated decisions). For financial companies, the EU's digital operational resilience rules (DORA) cover IT risk and outside suppliers, which affects model provider contracts. Check the current requirements with compliance. The [Enterprise Architecture track](#ea-data-ai/h-the-eu-ai-act-timeline-with-the-hedge) gives the governance background.

**Red flags:**
- "It's a chatbot, so the AI Act doesn't apply."
- Quoting dates from before the Omnibus, or from a press release.
- Treating the whole of Pulse Agent as one classification, when its actions differ.

**Interviewer follow-up:** *What has to be true on the day FinPulse launches in the EU, which is before 2027-12-02?*

**Answer:** The things that already apply:

- no banned practices;
- AI literacy for the staff who run and oversee the systems;
- Article 50 transparency, so EU users are told they are talking to an AI;
- plus GDPR and existing financial rules.

If credit-limit decisions will be in scope, I would still build towards the high-risk requirements now. The evidence (logs, oversight records, eval history) takes months to collect. Starting in November 2027 is too late.

**Interviewer follow-up:** *Does FinPulse have GPAI obligations because it uses GPT-6?*

**Answer:** GPAI means general-purpose AI. Generally, the GPAI duties that applied from 2025-08-02 fall on the makers of these models. They do not fall on companies that build apps on them.

FinPulse could take on provider duties if it changed a model a lot, for example through large fine-tuning. Where that line sits is a legal question. FinPulse does need information from its model providers to meet its own duties. That belongs in the contracts.

---

### Q56. A bank customer asks FinPulse for ISO/IEC 42001 evidence. At the same time, you're running in the US, the EU and the UK, whose rules don't always agree. Design one control system that answers both.

> **Watch out!** This is not legal advice. Jurisdiction-specific points below are examples to discuss with counsel, and some (especially US state laws and UK reforms) change often. Check the current position.

> **The idea:** Don't build a separate system for each rule set. Build one list of controls and map it to all of them.

**Short answer:**

- Use **ISO/IEC 42001** as the base. It is a management-system standard, so it describes *how* you govern AI, not which law you follow.
- Build **one control library** (list of rules you apply) mapped to ISO/IEC 42001, the NIST AI RMF and the EU AI Act.
- Add **extra layers per country or region** only where rules really differ (keeping data, explanations, data location, bias testing). The platform enforces them.
- Give the bank an **evidence pack** that the platform produces. It has the AI policy, register, risk and impact assessments, and eval and red-team results. It also has monitoring and incident records, supplier controls, internal audit and management review.

If FinPulse is not certified yet, say so and show the plan.

**Full answer:**

**What the bank is really asking.** ISO/IEC 42001:2023 describes an **AI management system**. This covers policy, roles, risk assessment, impact assessment and controls over the life of a system. It also covers monitoring, internal audit and steady improvement. It is still the first edition. Europe adopted it unchanged as EN ISO/IEC 42001:2026. It is in force at national level from 2026-09-30.

A bank asking for "42001 evidence" wants to know that FinPulse runs AI in a controlled, repeatable way. A certificate from an accredited body (officially approved checker) is the strongest answer. Without one, the honest answer is a well-organised evidence pack and a certification plan with dates.

A management system is like a **restaurant's food-safety system**. The inspector does not taste every dish. They check your procedures, your temperature records and how you fix problems. Good kitchens create those records while they cook, not the night before the inspection.

**One control library, several frameworks.** Each control is written once and mapped to every framework it satisfies.

```mermaid
flowchart TB
  LIB["FinPulse AI control library<br/>about 60 controls"] --> ISO["ISO/IEC 42001<br/>management system and Annex A"]
  LIB --> NIST["NIST AI RMF 1.0<br/>Govern, Map, Measure, Manage"]
  LIB --> EU["EU AI Act<br/>as amended by 2026/1744"]
  LIB --> OV["Jurisdiction overlays<br/>US, EU, UK differences"]
  PLAT["LLMOps platform"] --> EVD["Evidence store<br/>generated automatically"]
  EVD --> LIB
  OV --> POL["Policy as code<br/>in gateway and pipelines"]
  EVD --> PACK["Evidence pack<br/>for the bank and auditors"]
```

**The evidence pack**, mapped to the areas ISO/IEC 42001 and its Annex A cover (check the standard's text for exact clause and control numbering):

| Area | FinPulse evidence | Produced by |
|---|---|---|
| AI policy and roles | Board-approved AI policy; named owners (Anita, Prakash, Shweta, Swati) | Governance |
| Risk assessment | Risk tiers and risk register entries per AI system | Intake and register (Q39) |
| Impact assessment | Impact assessments for Pulse Assist and Pulse Agent | Compliance |
| Lifecycle controls | Registry bundles, gate results, approvals, canary records | Registry and CI (Q41) |
| Data for AI | Golden set manifests, lineage, contamination checks | Eval platform (Q40) |
| Monitoring | Continuous evaluation dashboards, drift alerts, ASR trend | Telemetry and red team (Q48) |
| Information for users | Article 50-style AI disclosures, customer documentation | Product |
| Third parties | Model catalogue with supplier reviews and retirement dates | Model governance (Q42) |
| Incidents and improvement | Incident records, post-incident reviews, corrective actions | Q51 process |
| Internal audit and management review | Audit reports, review minutes, action tracking | Compliance |

**Conflicting rules.** Most requirements in the US, the EU and the UK point the same way. Know your AI systems, assess risk, test and monitor. Keep humans in charge of important decisions. The real conflicts are fewer but sharper:

| Tension | Example of the conflict | FinPulse's resolution (to confirm with counsel) |
|---|---|---|
| **Retention** (how long data is kept) | AI Act logging and US dispute record rules push to keep records. GDPR's storage limitation pushes to delete personal data | Keep structured decision records (what was decided, by which bundle, which policy clause) for the longer period. Redact or delete free chat text sooner. Separate stores per region |
| **Explanations** | US credit rules require specific reasons for a refusal. The EU gives rights around automated decisions | Reasons come as reason codes from the fixed decision model, never from an LLM explaining afterwards. The same codes serve both |
| **Data location** | EU customer data should not move freely to an eval pipeline hosted in the US | Evaluation per region: EU traces are evaluated in an EU region. Only totals and case IDs go to global dashboards |
| **Bias testing** | US fair-lending testing needs analysis of protected features (such as race or sex). EU law tightly limits processing special-category (sensitive) data | Test for bias in a controlled environment with a written legal basis, using as little data as possible and with limited access. The AI Act allows some such processing for finding bias under strict conditions |
| **Style of regulation** | The EU has one AI law across all sectors. The UK relies on sector regulators and principles (for example the FCA's Consumer Duty). The US relies on sector rules, state laws and voluntary frameworks such as the NIST AI RMF | One base level that meets the strictest practical requirement, with extra layers only where a rule is really different |

```mermaid
mindmap
  root((One AI control system))
    Backbone
      ISO 42001 management system
      Control library
      Evidence store
    Frameworks mapped
      NIST AI RMF
      NIST AI 600-1 profile
      EU AI Act
    Overlays
      Retention by region
      Explanation codes
      Regional eval planes
      Bias testing environment
    Outputs
      Bank evidence pack
      Audit readiness
      Regulator responses
```

**Policy as code.** The extra layers are enforced by the system, not only written down: retention in per-region table and lifecycle settings, and regional routing in the gateway. Purview's DSPM for AI (formerly AI Hub) can help find sensitive data in AI chats. A new unified DSPM is preview, so check the current docs.

**What great candidates add:**
- **Evidence as a by-product.** If the evidence pack takes a month to build by hand, it is out of date when it is sent. The platform should build it with a query over the register, registry, results store and incident system.
- **Be honest about certification.** "We're aligned with 42001" is not "we're certified". The bank's buying team knows the difference. Offer a plan with dates and a pack for now.
- **NIST AI 600-1**, the Generative AI Profile published in 2024, gives a useful list of generative-AI risks to map controls against, alongside the NIST AI RMF 1.0.

**Red flags:**
- A separate compliance programme per jurisdiction, each with its own spreadsheets.
- Sending the bank screenshots and slides as "evidence".
- Solving conflicts by quietly choosing one country's rules.

**Interviewer follow-up:** *The bank wants FinPulse's raw evaluation datasets as evidence. Do you send them?*

**Answer:** No, not raw. `pulse-golden-v3` contains real customer cases, even if redacted, and the attack set is a security asset. I would offer:

- the method;
- the dataset manifest (sizes, sources, coverage);
- gate results over time;
- a guided review, or a statement from an independent auditor.

Sharing the red-team set would give an attack guide to anyone who sees the bank's supplier files.

**Interviewer follow-up:** *The UK changes its automated decision-making rules next year. How fast can you adapt?*

**Answer:** As fast as the extra layer can change, if the design is right. The UK rule would map to specific controls (explanation, human review, notices) in the library. Changing a layer means: update the policy code, run the affected evidence queries again and get compliance approval. That is weeks of work, not a rebuild. That is why country differences are kept small and clear.

---

## Rapid-fire round

Interviewers often end with quick checks. Aim for one or two sentences each.

| Question | Answer |
|---|---|
| What's the unit of release for an LLM feature? | A versioned bundle: prompt, model version, parameters, tools, retrieval and guardrail config, with eval evidence |
| ASR formula? | Successful attacks ÷ attempted attacks, reported per category with the number of attempts |
| Zero successes in 150 attempts proves what? | A 95% upper bound of about 2% (rule of three: 3 ÷ n) |
| Pass@1 versus pass^k? | Average success per run, against the chance that all k runs succeed. 0.9 per run gives 0.9^5 ≈ 0.59 |
| Step efficiency? | Optimal steps ÷ actual steps; the month-3 loop scored 4 ÷ 7 ≈ 0.57 |
| Where do agent limits belong? | In the tool gateway, in code, never only in the prompt |
| Document attack detection in Foundry guardrails, on or off by default? | Off; user prompt attack detection is on |
| `llm-token-limit` over TPM versus over quota? | 429 for tokens per minute, 403 for the token quota |
| Semantic cache backend? | Azure Managed Redis or another RediSearch-compatible cache. Not the Flash Optimized tier, which has no Search module |
| Groundedness detection retirement? | 2027-04-30; it's preview and English only |
| AI Red Teaming Agent status? | Preview, built on PyRIT; treat GA as unconfirmed |
| EU AI Act Annex III high-risk date after the Omnibus? | 2027-12-02 (Regulation (EU) 2026/1744) |
| Article 50 transparency applies from? | 2026-08-02 |
| ISO/IEC 42001 in Europe? | Adopted unchanged as EN ISO/IEC 42001:2026, national application from 2026-09-30 |
| OpenTelemetry attribute that replaced `gen_ai.system`? | `gen_ai.provider.name` |
| The cheapest trajectory check? | Fixed structure checks on 100% of traces: step count, repeats, loops, policy violations |

## Questions to ask your interviewer

Good questions show how you think. Pick a few that matter to you.

At principal level, your questions are part of the test. Good ones show you think about the job the way they do:

- "Which AI release in the last year would you most like to have stopped, and what would have caught it?"
- "Who owns golden sets today: the platform, the product teams, or nobody?"
- "How do you decide how much autonomy an agent gets, and who signs it off?"
- "What's your current attack success rate, and how many attempts is it based on?"
- "Do you know your cost per resolved conversation by tenant?"
- "Which of your AI uses has legal classified under the EU AI Act, and which are still open?"

## Where to go next

| If you want to... | Read |
|---|---|
| Revise the whole track in one page | [The LLMOps cheat sheet](#llmops-cheatsheet) |
| Re-read the FinPulse story and crisis map | [The FinPulse AI story](#llmops-story) |
| Go deeper on agent evaluation (Q43 to Q47) | [Chapter 5](#llmops-agent-eval) |
| Go deeper on gates and the registry (Q39 to Q41) | [Chapter 6](#llmops-cicd-gates) and [Chapter 2](#llmops-golden-datasets) |
| Go deeper on judges, telemetry and drift | [Chapter 4](#llmops-llm-judge) and [Chapter 7](#llmops-telemetry) |
| Go deeper on red teaming and guardrails (Q48 to Q52) | [Chapter 8](#llmops-guardrails) |
| Go deeper on FinOps (Q53 and Q54) | [Chapter 9](#llmops-finops) |
| Go deeper on governance (Q55 and Q56) | [Chapter 10](#llmops-governance) |
| Practise the earlier tiers | [Tier 1](#llmops-interview-tier1) and [Tier 2](#llmops-interview-tier2) |
| See the security view of an AI agent with tools | [Security Tier 3](#sec-interview-tier3) and [OWASP for LLMs](#sec-owasp-llm) |
| Threat-model an AI feature | [Threat modelling with STRIDE](#sec-threat-modeling) |
| Understand how RAG is built before evaluating it | [The RAG story](#rag-story) |

> 🔗 **Deep dive:** For the governance "why" (risk tiers, the model register, human oversight), read [Data and AI governance](#ea-data-ai) in the Enterprise Architecture track. For agent evaluation from the developer-tooling side, read [Evaluating agents and measuring quality](#agentic-evals) in the Agentic Development track. SLOs, error budgets and incident command in depth are covered in the [Observability and SRE track](#sre-story).

## Summary

- Build a platform that makes the safe path the easy path.
- Score agents on outcome, path and side effects.
- Design so that a hidden order cannot cause harm.
- Meter cost at one gateway for each tenant and team.
- Use one control library for several frameworks.

## Next steps

- [Interview bank · Tier 2, judge biases, CI/CD gates, tracing and semantic caching](#llmops-interview-tier2)
- [Chapter 5 · Evaluating autonomous agents and tool-use workflows](#llmops-agent-eval)
- [Chapter 10 · Enterprise AI governance, compliance and auditability](#llmops-governance)

## Sources

- Microsoft Learn, observability in Microsoft Foundry (evaluation, continuous evaluation, tracing): https://learn.microsoft.com/en-us/azure/foundry/concepts/observability
- Microsoft Learn, built-in evaluators in Foundry: https://learn.microsoft.com/en-us/azure/foundry/concepts/built-in-evaluators
- PyPI, `azure-ai-evaluation`: https://pypi.org/project/azure-ai-evaluation/
- Microsoft Learn, AI Red Teaming Agent: https://learn.microsoft.com/en-us/azure/foundry/concepts/ai-red-teaming-agent
- Microsoft Foundry blog, assessing agentic risks with the AI Red Teaming Agent (2025-11-25): https://devblogs.microsoft.com/foundry/assess-agentic-risks-with-the-ai-red-teaming-agent-in-microsoft-foundry/
- PyRIT (Python Risk Identification Tool), GitHub: https://github.com/Azure/PyRIT
- Microsoft Learn, Azure AI Content Safety overview (groundedness detection retirement): https://learn.microsoft.com/azure/ai-services/content-safety/overview
- Microsoft Learn, Prompt Shields: https://learn.microsoft.com/en-us/azure/ai-services/content-safety/concepts/jailbreak-detection
- Microsoft Learn, AI gateway capabilities in Azure API Management: https://learn.microsoft.com/azure/api-management/genai-gateway-capabilities
- Microsoft Learn, `llm-token-limit` policy: https://learn.microsoft.com/en-us/azure/api-management/llm-token-limit-policy
- Microsoft Learn, `llm-semantic-cache-lookup` policy: https://learn.microsoft.com/en-us/azure/api-management/llm-semantic-cache-lookup-policy
- Microsoft Learn, APIM backends, pools and circuit breakers: https://learn.microsoft.com/en-us/azure/api-management/backends
- Microsoft Learn, Azure Managed Redis overview: https://learn.microsoft.com/azure/redis/overview
- Microsoft Learn, Foundry models sold directly by Azure: https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure
- Microsoft Learn, model retirement schedule: https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirement-schedule
- Microsoft Learn, model router: https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-router
- Microsoft Learn, prompt caching: https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/prompt-caching
- Microsoft Learn, PTU spillover: https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/spillover-traffic-management
- Microsoft Learn, MCP tool in Foundry Agent Service: https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/tools/model-context-protocol
- Microsoft Learn, enable OpenTelemetry with the Microsoft OpenTelemetry Distro: https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-enable
- Microsoft Learn, KQL `series_decompose_anomalies`: https://learn.microsoft.com/en-us/kusto/query/series-decompose-anomalies-function
- Microsoft Learn, what's new in Microsoft Purview (DSPM for AI): https://learn.microsoft.com/purview/whats-new
- OpenTelemetry, GenAI semantic conventions (moved to their own repository): https://github.com/open-telemetry/semantic-conventions-genai
- RAGAS, available metrics: https://docs.ragas.io/en/stable/concepts/metrics/available_metrics/
- OWASP Top 10 for LLM Applications 2025: https://genai.owasp.org/llm-top-10/
- Hines et al., "Defending Against Indirect Prompt Injection Attacks With Spotlighting", arXiv 2403.14720: https://arxiv.org/abs/2403.14720
- Greshake et al., "Not what you've signed up for: Compromising Real-World LLM-Integrated Applications with Indirect Prompt Injection", arXiv 2302.12173: https://arxiv.org/abs/2302.12173
- Debenedetti et al., "Defeating Prompt Injections by Design" (CaMeL), arXiv 2503.18813: https://arxiv.org/abs/2503.18813
- Yao et al., "τ-bench: A Benchmark for Tool-Agent-User Interaction in Real-World Domains" (pass^k), arXiv 2406.12045: https://arxiv.org/abs/2406.12045
- Zheng et al., "Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena", arXiv 2306.05685: https://arxiv.org/abs/2306.05685
- Google, The Site Reliability Workbook, "Alerting on SLOs": https://sre.google/workbook/alerting-on-slos/
- EUR-Lex, Regulation (EU) 2026/1744 (Digital Omnibus on AI): https://eur-lex.europa.eu/eli/reg/2026/1744/oj?locale=en
- European Parliament press release, AI Act simplification (2026-06-11): https://www.europarl.europa.eu/news/en/press-room/20260611IPR45207/ai-act-ep-approves-simplification-measures-and-nudifier-app-ban
- Gibson Dunn, EU AI Act Omnibus agreement summary: https://www.gibsondunn.com/eu-ai-act-omnibus-agreement-postponed-high-risk-deadlines-and-other-key-changes/
- ISO/IEC 42001:2023, AI management systems: https://www.iso.org/standard/81230.html
- Digital Policy Alert, EN ISO/IEC 42001:2026 enters into force: https://digitalpolicyalert.org/event/45478-cen-cenelec-standard-on-management-system-for-artificial-intelligence-entered-into-force-en-isoiec-420012026
- NIST AI Risk Management Framework 1.0: https://www.nist.gov/itl/ai-risk-management-framework
- NIST AI 600-1, Generative AI Profile: https://www.nist.gov/publications/artificial-intelligence-risk-management-framework-generative-artificial-intelligence
