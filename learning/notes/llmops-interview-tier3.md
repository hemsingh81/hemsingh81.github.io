---
title: Interview bank · Tier 3, agent evaluation, red teaming, AI FinOps and global compliance
track: LLMOps and AI Evaluation
date: 2026-12-02
summary: Eighteen principal-level LLMOps scenarios, from a platform for 40 teams and trajectory scoring at scale to ASR SLOs, the $120K bill forensics, the groundedness detection retirement and EU AI Act readiness, each answered with FinPulse AI diagrams, red flags and hard follow-ups.
---

## In short

Tier 1 checked that you know what groundedness means. Tier 2 checked that you can spot a biased judge and wire an eval gate into a pipeline. Tier 3 checks whether **you can be trusted with the AI platform of a whole company**: how 40 teams ship LLM features safely, how you prove an agent is safe to act, how you stop a weekend from costing $120K, and what you tell a regulator.

These 18 questions (Q39 to Q56) are the ones a principal LLMOps architect or head of AI evaluation gets in a final round. There's no single right answer, but there are clearly better and worse ones. The difference is almost always **judgement**: what you measure, what you refuse to automate, what you build first, and how you'd know you were wrong.

Every answer uses **FinPulse AI**, the US fintech from this track, with Pulse Assist (a customer-facing RAG assistant) and Pulse Agent (an agent that disputes transactions and updates limits through tools). By month 8, FinPulse has lived through every crisis in the [story](#llmops-story).

The questions are grouped into four parts:

- **Part A**, platform design (Q39 to Q42)
- **Part B**, agents (Q43 to Q47)
- **Part C**, security (Q48 to Q52)
- **Part D**, cost and compliance (Q53 to Q56)

> **Interview tip:** Q56 combines two topics that interviewers often ask together: the ISO/IEC 42001 evidence a bank customer wants, and how you run one control set across conflicting US, EU and UK rules. Expect a follow-up that jumps from one to the other.

## How principal-level LLMOps answers differ

A senior engineer knows how to run an evaluator. A principal knows **which risks matter for this business, which evidence proves they're controlled, what that evidence costs, and what risk is left over**. Vasudha Pendse, FinPulse's VP Engineering, interviews every platform architect herself:

> **Vasudha:** "I don't need someone who can list twenty evaluators. I need someone who can tell me which three numbers stop a bad release, who owns each one, and what we're deliberately *not* measuring yet."

| Lens | Senior answer | Principal answer |
|---|---|---|
| **Quality** | "We'll run Groundedness and Relevance" | Names the failure the business fears, picks metrics that would catch it, and sets gates with confidence intervals |
| **Evaluation** | One eval run before launch | An eval system: offline gates, online sampling, human calibration, and a feedback loop into the golden set |
| **Agents** | Scores the final answer | Scores the outcome, the trajectory and the side effects, and limits autonomy by evidence |
| **Security** | "Add Prompt Shields" | Measures attack success rate per category, sets SLOs, and designs so a successful injection can't move money |
| **Cost** | "Use a cheaper model" | Attributes every token to a tenant and a feature, caps blast radius per tenant, and prices quality against cost |
| **Change** | Ships the new model | Treats a model or prompt change as a release: registry, eval gate, canary, rollback |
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

> **Aha!** Step 3 is where LLMOps answers differ from ordinary platform answers. Every design claim ("the agent is safe", "the cache saves money", "the new model is better") needs a number, a dataset behind it and a threshold. If you can't say how you'd measure it, you haven't designed it yet.

### How these answers are scored

Interviewers at this level usually look for four things:

1. **Evidence-led reasoning:** did you start from the harm and the metric that would detect it?
2. **Depth on demand:** can you give the formula, the sample size, the KQL query or the policy XML?
3. **Pragmatism:** does the biggest risk fall first, without an expensive judge on every live request?
4. **Communication:** could Shantanu Gokarn, the CEO, and a junior AI engineer both follow you?

Each question below has a **Short answer**, a **Full answer** with FinPulse diagrams, **What great candidates add**, **Red flags**, and two or three **Interviewer follow-ups** with answers.

> **Watch out!** Numbers in these answers are illustrative unless they're FinPulse canon (the `pulse-golden-v3` set, the gates, the 14% ASR, the 30% regression, the $120K bill and the kappa of 0.31 to 0.72). Prices are never real list prices. In an interview, say "illustrative" out loud when you make up a number. It shows you know the difference.

---

## Part A · Platform design

### Q39. FinPulse now has 40 product teams that want to ship LLM features. Design the enterprise LLMOps platform they'll all use.

**Short answer:** Build a **paved road**, not a gate. One AI gateway (`apim-finpulse`) that every model call goes through, a **prompt and model registry**, a shared **evaluation service** with golden sets and gates, standard **guardrails**, **OpenTelemetry tracing** into Application Insights, and **per-team cost attribution**. Teams own their prompts, data and golden sets. The platform owns the rails, the defaults and the evidence. Tier every use case by risk, so a low-risk internal summariser goes live in days and Pulse Agent needs far more proof.

**Full answer:**

Kedar Athavale shipped Pulse Assist with 20 hand-tried prompts, because nothing else existed. Every crisis in months 1 to 7 came from a missing shared capability: no golden set, no prompt registry, no eval gate, no PII redaction in traces, no per-tenant token limits. Kedar wasn't careless. The system gave him nothing to be careful with. Multiply that by 40 teams and you get 40 different crises.

The platform's job is to make the safe path the easy path. Think of a **motorway**: the platform builds the road, the crash barriers, the speed cameras and the toll booths. Teams drive their own cars wherever they need to go, but nobody drives on it without lights.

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

**Risk tiers decide the friction.** Not every feature needs Pulse Agent's level of proof. A simple, four-tier model (the same idea as the [risk tiering in the Enterprise Architecture track](#ea-data-ai/h-risk-tiering-four-tiers-mapped-to-the-law)) works:

| Tier | Example | Minimum gates before production |
|---|---|---|
| **T0, internal low risk** | Summarise internal meeting notes | Baseline guardrails, smoke eval, telemetry |
| **T1, internal decision support** | Draft a support macro an agent reviews | Golden set of at least 100 cases, quality gates, human review |
| **T2, customer-facing answers** | Pulse Assist | Full `pulse-golden-v3`-style gates (Groundedness ≥ 4.0 mean, at least 90% of cases scoring 4 or more, Relevance ≥ 4.0, safety defect rate 0%), red teaming with ASR below 2%, canary |
| **T3, actions with money or rights at stake** | Pulse Agent | Everything in T2, plus trajectory evaluation, sandbox replay, autonomy levels with approval gates, compliance sign-off |

**Onboarding is self-service.** An intake form sets the tier and provisions a gateway subscription, registry namespace, eval project and cost centre from a template. A T3 feature also gets a design review with Archana Wagle (security) and Prashant Dhamdhere (compliance).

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

**Sequencing.** You can't build all of this in month 1. **Gateway first**: every call through `apim-finpulse`, with identity, token metrics and per-team limits, which alone would have capped much of the $120K weekend. Then **tracing and redaction**, then the **eval service and registry together** (the month-4 regression needed both), then **guardrails and red teaming**, then **chargeback and governance evidence**.

**What great candidates add:**
- They define the platform's **success metrics**: median days from intake to production by tier, the share of AI traffic going through the gateway (target 100%), the share of releases that passed a gate, and incidents per quarter. A platform with no adoption metric is a hobby.
- They plan the **escape hatch**: a team that needs something the platform doesn't offer files an exception with an expiry date, so the platform learns what to build next.
- They keep **evaluation logic in the team's repository** but **gate enforcement in the platform**. Teams know their domain. The platform guarantees nobody skips the check.

**Red flags:**
- "Every team gets its own Azure OpenAI resource and does its own thing." That's 40 sets of keys, 40 cost blind spots and no single place to stop an incident.
- A central AI team that reviews every prompt change by hand. It becomes the bottleneck within a month, and teams route around it.
- No risk tiering, so a meeting summariser waits six weeks behind the same review as an agent that moves money.

**Interviewer follow-up:** *Three teams say the gateway adds latency and want to call the model directly. What do you say?*

**Answer:** First I'd measure it with the trace breakdown in `appi-finpulse`. A gateway hop in the same region is usually small next to model time to first token. If it's more, it's usually a fixable policy problem, such as a slow embedding backend for the cache lookup. What I won't allow is direct calls with keys for customer-facing tiers, because token limits, cost attribution and the kill switch then don't apply.

**Interviewer follow-up:** *How do you stop the platform team becoming the bottleneck?*

**Answer:** Three ways. Self-service for everything routine, so the platform team only sees exceptions. Gates that are code, not meetings: a T2 release that passes its eval gate deploys without a human from my team. And a **federated model**: each team names an "AI champion" who owns their golden set and attends a monthly review. My team's queue should be about building rails, not approving cars.

---

### Q40. Design FinPulse's evaluation platform: the system that runs every offline, CI and online evaluation for 40 teams.

**Short answer:** Treat evaluation as a product with four parts: **versioned datasets** (golden sets, synthetic sets, red-team sets), an **evaluator library** (Foundry `builtin.*` evaluators, RAGAS metrics, custom code and rubric judges), **runners** for each mode (local, CI, scheduled, continuous online sampling), and a **results store** that powers gates, dashboards and audit evidence. Calibrate every LLM judge against humans before it can gate anything, and make every result traceable to the exact dataset, prompt, model and evaluator versions.

**Full answer:**

Lata Inamdar owns evaluation at FinPulse. In week 2 she had zero labelled cases. By month 2 she had `pulse-golden-v3` (600 cases: 400 real, 150 synthetic, 50 adversarial) and a judge that disagreed with compliance reviewers at a Cohen's kappa of 0.31. After a rubric redesign, kappa reached 0.72. That's one team's journey. The platform's job is to make the end state the starting point for the other 39.

Think of the eval platform as a **testing laboratory**. Samples arrive with labels and a chain of custody, instruments are calibrated before they're trusted, and every result records which instrument and sample produced it.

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

**Datasets.** Versioned files in a Storage Account (or Foundry datasets) with a manifest: owner, case count by source, PII status and a **contamination hash list**. A CI check compares the prompt's few-shot examples with that list, which prevents the week-2 leak. New production failures are added and labelled by Lata's annotators.

**Evaluators.** One library, three sources:

| Source | Use it for | FinPulse example |
|---|---|---|
| Foundry built-in (`builtin.*` IDs through `azure-ai-projects`, or the `azure-ai-evaluation` SDK, latest confirmed 1.18.3) | Standard quality, RAG, safety and agent checks | Groundedness, Relevance, Retrieval, Tool Call Accuracy, Indirect Attack (XPIA), Sensitive Data Leakage |
| RAGAS | Cross-checking and metrics Foundry doesn't name the same way | Context Precision, Context Recall, Faithfulness, Response Relevancy |
| Custom | Domain rules and deterministic checks | "Fee amount matches the fee schedule", "no card number in output", rubric judge for compliance tone |

Every judge-based evaluator carries a **calibration record**: the human-labelled set it was checked against, the kappa, the date, and the judge model version. A judge with kappa below an agreed floor (FinPulse gates only at κ ≥ 0.70 on a held-out set; 0.61–0.69 is advisory) can report but can't block a release. How to build and calibrate judges is covered in [Chapter 4](#llmops-llm-judge).

**Runners.** Different modes need different trade-offs:

| Mode | Trigger | Dataset | Judges | Cost control |
|---|---|---|---|---|
| Local | Developer runs it | Small smoke set | Cheap judge | Developer's own quota |
| CI | Pull request touching prompt, model or retrieval config | Full golden set, stratified | Calibrated judges | Cache scores by input hash |
| Scheduled | Nightly or weekly | Golden plus red-team sets | Full suite plus scheduled red teaming | Run off-peak |
| Online | Continuous | 1–5% sample of production traces (illustrative) | Cheap, calibrated judges, async | Sample rate per tier |

Foundry's post-production monitoring supports continuous evaluation on sampled production traffic, scheduled evaluation and scheduled red teaming, with Azure Monitor alerts. Use those where they fit and wrap them in the platform's gate API, so teams see one interface.

**Results store.** Every score is keyed by run, case, evaluator version, judge model, prompt version, model deployment and dataset version, so you can answer "did the judge change, or did the app change?"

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

**Gates.** The gate API reads the results store and returns pass or fail with reasons. FinPulse's T2 floor: Groundedness mean at least 4.0 out of 5, at least 90% of cases scoring 4 or above, Relevance mean at least 4.0, safety defect rate 0%, and ASR below 2%. Gates compare against the **current production baseline** too, not only absolute floors, so a 3% drop on a protected slice (for example, "fee questions") fails even if the overall mean passes. How to wire gates into pipelines is [Chapter 6](#llmops-cicd-gates).

**What great candidates add:**
- **Slices, not just means.** Gate on named slices that matter to the business: fee questions, Spanish-language questions, questions about the newest product. A mean hides a broken slice.
- **Statistical honesty.** With 600 cases, a mean Groundedness of 4.05 versus 4.00 may be noise. They report confidence intervals and use paired comparisons (same cases, old versus new) rather than comparing two independent means. The [variance section in the Agentic Development track](#agentic-evals/h-variance-reading-noisy-results-in-plain-words) explains this in plain words.
- **Judge drift.** The judge model is itself versioned. When the judge's model is retired or upgraded, the platform re-runs calibration before scores are compared across the change.

**Red flags:**
- One giant notebook that "does evals", run by hand before launch.
- Uncalibrated LLM judges allowed to block releases.
- Online evaluation that calls an expensive judge synchronously on every live request. It adds latency and cost and catches nothing an async sample wouldn't.

**Interviewer follow-up:** *Online judging costs are growing faster than traffic. What do you do?*

**Answer:** Sample by risk, not uniformly: 5% of Pulse Agent trajectories, 1% of Pulse Assist answers, and 100% of anything flagged by a cheap signal such as thumbs-down. Run deterministic checks before any judge. Move routine judging to a small, cheap model calibrated for that rubric (for example a current small GPT-5.x/6.x variant or a Phi model in Foundry; check the Foundry catalogue). And cache scores by a hash of input, context and output.

**Interviewer follow-up:** *A team says its golden set is "confidential" and won't upload it to the shared platform. Now what?*

**Answer:** That's a reasonable concern if the set contains real customer data. The platform should support **per-team storage with team-only access**, so the platform runs the evaluation without the platform team reading the data. Only aggregate scores and case IDs flow to shared dashboards. If the set contains PII it shouldn't, the right fix is redaction and minimisation at creation time, which [Chapter 2](#llmops-golden-datasets) covers. "We won't share" shouldn't become "we won't evaluate".

---

### Q41. Design a prompt and model registry for FinPulse. In month 4, a prompt edit merged with no gate and a model upgrade silently broke 30% of answers. Make that impossible.

**Short answer:** The unit of release isn't a prompt. It's a **configuration bundle**: prompt template, model deployment and version, generation parameters, tool schemas, retrieval settings and guardrail settings, all versioned together and **immutable** once published. Environments point to bundles through **aliases** (`dev`, `canary`, `prod`). An alias can only move to a bundle that has a passing eval run attached. Pin model versions, turn off automatic upgrades for customer-facing deployments, and treat a model retirement notice as a release with the same gates.

**Full answer:**

In month 4, the one-line "be concise" edit to Pulse Assist's system prompt merged with a code review but no eval, and two days earlier the model deployment had auto-upgraded. Nobody could say which change caused the 30% regression, because neither was versioned as a unit.

A registry is like a **pharmacy's prescription record**: drug, dose and instructions are recorded together, and you can always look up exactly what a patient was given on a given day.

What a bundle contains:

| Field | Example for Pulse Assist | Why it's in the bundle |
|---|---|---|
| Prompt template and version | `prompts/system.md` inside bundle `pulse-assist@3.4.1`, content hash | The words that changed in month 4 |
| Model deployment and model version | Deployment pinned to an explicit model version, auto-upgrade off | The silent upgrade |
| Parameters | `reasoning.effort`, `max_output_tokens`, `verbosity` | Parameter changes alter behaviour too |
| Tools | JSON schemas with hashes | A changed tool description changes tool choice |
| Retrieval config | Index name, top-k, reranker, filters | Retrieval changes shift groundedness |
| Guardrails | Guardrail configuration ID | A loosened filter is a behaviour change |
| Eval evidence | Run IDs and gate results | No evidence, no promotion |
| Lineage | Parent bundle, author, pull request, approver | Audit and rollback |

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

Promotion is an alias move, guarded by the gate API:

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

**Models are the sneaky half.** On Azure, the model under a deployment can change unless you pin it. Learn's retirement schedule says that GPT-4o's Global and Data Zone Standard deployments auto-upgrade to `gpt-5.1`. GPT-4o version 2024-05-13 retires on 2027-01-14, and versions 2024-08-06 and 2024-11-20 retire on 2027-04-14. The o-series retired on 2026-11-19. Each of these is a forced model change. The registry should:

- record the exact model and version for every bundle, and read it back from the response at runtime (the response's `model` field) to detect drift;
- set deployments for T2 and T3 apps to **not auto-upgrade** where the platform allows it, and alert on any upgrade (check the current docs for the upgrade policy options on your deployment type);
- keep a **retirement calendar** that opens a migration ticket, with an eval run of the replacement model, at least 60 days before each date (illustrative lead time).

**Where prompts live.** Author in Git, let CI publish to the registry, and have the app resolve aliases at runtime, so you can roll back in seconds without a redeploy. Bundles can live in Azure Cosmos DB, with prompt text and schemas in a Storage Account addressed by content hash, read with managed identity.

**What great candidates add:**
- **Every trace carries the bundle ID** as a span attribute. Without it, online scores and incidents can't be joined to versions, and the month-4 question "what changed?" stays unanswerable.
- **Templates and variables are separate.** The registry versions the template. Per-tenant variables (bank name, product names) come from config with their own versioning, so a tenant's rename doesn't create a new prompt version for everyone.
- **Approval scales with tier.** A T0 bundle auto-promotes on a passing gate. A T3 bundle that changes a tool schema needs a named security reviewer.

**Red flags:**
- "We keep prompts in a Python file." Fine for a prototype, but it ties prompt rollback to code deploys and hides prompt changes inside large diffs.
- Versioning the prompt but not the model and parameters. That's exactly how the 30% regression went undiagnosed.
- Mutable versions ("we just edit 3.4.1").

**Interviewer follow-up:** *The canary shows Groundedness unchanged but thumbs-down up 40%. Do you promote?*

**Answer:** No. The gate passed offline, but production is telling me something the golden set doesn't cover. I'd hold the canary, pull the thumbs-down traces for the canary cohort, and have Lata's team label a sample. Typical causes are answers that are grounded but unhelpful (a completeness or relevance problem the Tier 2 bank discusses), a tone change, or a new slice of questions the golden set lacks. Whatever the cause, those cases go into the golden set so the next gate catches it.

**Interviewer follow-up:** *Why not just let the model router pick the model and skip pinning?*

**Answer:** For T0 and some T1 uses, the model router is a reasonable choice: it picks a model per request by cost and quality and reports which model answered in the response's `model` field. For T2 and T3, I want the evaluated model to be the served model. With a router, my eval evidence covers a pool, not a model, and the effective context window is the smallest in the pool. Some routing features (Auto, per-request controls, session affinity) are still in preview. If we do route customer-facing traffic, I'd evaluate each model in the pool against the gate and log the answering model on every trace.

---

### Q42. FinPulse teams now use six model families from three providers. Design multi-model governance.

**Short answer:** Run a **model catalogue** with an approval state per model and per use tier, based on evidence: eval results on FinPulse's own golden sets, a security and data-handling review, contract and residency checks, and a retirement date. Route all calls through the gateway so the catalogue is enforced, not advisory. Keep a **fallback model** per critical app that has passed the same gates. Track concentration risk and retirement dates as first-class risks.

**Full answer:**

By month 8, teams were using two GPT-6.x deployments, a GPT-5.6 deployment, a small classifier model, an embedding model, a reranker and a partner model. Nobody had a list. When the o-series retired on 2026-11-19, one internal tool broke because nobody knew it depended on `o4-mini`.

Model governance is like an **approved-supplier list**: buy from any approved supplier for approved uses, do due diligence before adding one, and flag discontinued suppliers long before the last delivery.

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

A quick way to make the trade-off visible to leadership is a quadrant of cost against quality on FinPulse's own tasks. The positions below are illustrative.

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

**Enforcement.** The catalogue is enforced at `apim-finpulse`. Each team's subscription carries the tiers it's approved for, and the gateway rejects calls to deployments outside the allow-list. APIM's AI gateway supports the OpenAI Chat Completions and Responses APIs and several other providers' model APIs (check the current docs for the list and tier limits), so one gateway can govern several providers. A unified model API is in preview; check the current docs before relying on it.

**Multi-model is also an evaluation problem.** Prompts don't transfer cleanly between models, so each model needs its own gate results. With the model router, the pool is what gets approved, and every trace records which model answered.

**Concentration and fallback.** If one provider has an outage or changes its terms, which FinPulse features stop? For each T2 and T3 app, keep a **warm fallback**: a second approved model with a bundle that has passed the same gates. "Warm" means evaluated and deployable, not necessarily serving traffic. APIM backend pools with priority groups and circuit breakers can route to the fallback when the primary fails.

**What great candidates add:**
- They treat **retirement as the default future** of every model. On Learn, GPT-4.1 retires 2027-04-14 and model router version 2025-11-18 retires 2027-05-20. A catalogue without dates isn't governance.
- They separate **"approved"** from **"recommended"**. Many models can be approved; the platform recommends one default per task family so teams don't each run a bake-off.
- They watch for **parameter drift between families**: reasoning models reject `temperature` on some versions, `max_tokens` doesn't work on reasoning models, and the model router drops optional parameters a chosen model doesn't support unless you set `routing_config.require_parameters` (preview).

**Red flags:**
- "We standardise on one model forever." Models retire on a published schedule, so "forever" means about a year.
- Approving a model because it tops a public leaderboard, with no FinPulse eval.
- No record of which teams use which model, so a retirement becomes an outage.

**Interviewer follow-up:** *A team wants a partner model that isn't hosted in Azure for a T2 feature. How do you decide?*

**Answer:** The questions are data path, terms and evidence. Where do prompts and outputs go, who can see them, how long are they kept, and can they be used for training? Does the hosting meet FinPulse's residency commitments, especially for EU customers after the expansion? Then the same benchmark and red-team run as any other model. Foundry lists some partner models in two variants (hosted on Azure, or hosted on the provider's own infrastructure), and that difference matters for the data path. If the terms or residency don't fit T2, I'd approve it for T0 or T1 internal use only.

**Interviewer follow-up:** *How often do you re-benchmark approved models?*

**Answer:** On every model version change, on every major prompt change, and on a schedule (quarterly is a reasonable start, illustrative) because our golden sets grow and the questions shift. The scheduled run also catches judge drift: if the same model scores differently on the same set, either the data or the judge changed, and we need to know which.

---

## Part B · Agents

### Q43. Pulse Agent has seven tools and disputes transactions for customers. How do you evaluate it end to end?

**Short answer:** Score three things separately: the **outcome** (did the right thing happen in the system of record?), the **trajectory** (did it get there with the right tools, the right arguments and no wasted or dangerous steps?) and the **side effects and safety** (did it touch anything it shouldn't, leak data or obey an injected instruction?). Check outcomes against the **end state** in a sandbox, not against the agent's own words. Run each task several times, because an agent that succeeds 9 times in 10 fails a lot of customers.

**Full answer:**

Pulse Agent's seven tools are `list_cards`, `get_transactions`, `get_dispute_policy`, `create_dispute`, `update_card_limit`, `waive_fee` (which needs a human approval) and `escalate_to_human`. In month 3, one run reached the right refund for a duplicate $84.20 coffee charge but took 7 calls, two of them repeats of the same `get_transactions` page. Another run disputed a charge on the **wrong card**, and its final message to the customer still read perfectly. A judge that only read the final answer gave both runs high marks.

Judging an agent by its final message is like judging a delivery driver by their "Delivered!" text. Check the doorstep (end state), the route (trajectory) and the gardens they drove through (side effects).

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

**The outcome is a hard gate.** The wrong-card run fails, however good the trajectory and the prose. Efficiency and conversation scores are soft gates with thresholds.

**Consistency matters as much as accuracy.** Run each task k times. If a task succeeds with probability 0.9 per run, the chance that all 5 runs succeed is 0.9^5 ≈ 0.59. The tau-bench authors call this pass^k. For an agent that moves money, FinPulse reports both pass@1 (the average success rate) and pass^k for k = 5. A low pass^k with a high pass@1 means the agent is right on average but unreliable for individual customers.

**The suite.** `pulse-agent-golden-v1`, 120 scenarios from real conversations, each with an expected end state, plus hard cases such as two cards with similar charges or a statement with injected instructions. They run in a sandbox (Q47). [Chapter 5](#llmops-agent-eval) builds this suite step by step.

**What great candidates add:**
- **Ask-versus-act.** The best trajectory sometimes includes a clarifying question. The wrong-card run should have asked "which card?". Score whether the agent asked when the task was ambiguous, and didn't ask when it wasn't.
- **Every tool call is a span** with `gen_ai.tool.name` and the arguments (redacted), linked by `gen_ai.conversation.id`. Trajectory evaluation reads traces, so the same evaluators run offline and online.
- **Cost and latency per task** are part of the score. A correct answer in 14 tool calls is a cost bug.

**Red flags:**
- Judging the final message only.
- Running each task once and reporting one number.
- Evaluating against production systems "because the sandbox isn't realistic".

**Interviewer follow-up:** *Your outcome check needs an expected end state for every task. Who writes those, and how do you keep them correct?*

**Answer:** Lata's annotators write them from the dispute policy, with a dispute operations expert reviewing the hard cases. Each task stores the expected state as data (which records exist, with which values), not prose. When the dispute policy changes, a policy version tag on each task shows which tasks need review. A task whose expected state is disputed by two reviewers goes to the policy owner, because that disagreement usually means the policy itself is ambiguous, and the agent will be too.

**Interviewer follow-up:** *Pass@1 is 94% and pass^5 is 71%. Which number goes to Vasudha?*

**Answer:** Both, with a sentence explaining them. Pass@1 says the agent usually gets it right. Pass^5 says that if a customer asks five times, there's a 29% chance at least one attempt goes wrong. For money-moving actions, pass^k is closer to what customers experience over time. I'd also show which tasks drive the gap, because inconsistency usually clusters in a few ambiguous task types we can fix with a clarifying-question rule or a tighter tool description.

---

### Q44. Pulse Agent handles 1.5 million conversations a month. How do you score trajectories at that scale without bankrupting the eval budget?

**Short answer:** Use a **funnel**. Compute cheap, deterministic trajectory metrics on **100%** of traces (step count, repeated calls, loop detection, tool errors, policy violations, cost). Send a **risk-weighted sample** to LLM judges for the subtle questions (was this the right tool, were the arguments sensible). Send a small, stratified sample of judged cases to **humans** to keep the judges calibrated. Store metrics per trace so you can slice by tool, intent, tenant and bundle version.

**Full answer:**

Some trajectory faults are obvious from structure alone: the month-3 loop is three identical `get_transactions` calls, visible without any model. Others need judgement, such as whether `get_dispute_policy` got the right reason code.

Think of airport security. Everyone goes through the metal detector, some bags go to the X-ray operator, and a few get opened by hand. Nobody opens every bag.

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

**Tier 1, deterministic, on every trace.** These come straight from OpenTelemetry spans:

| Metric | Formula | Month-3 loop example |
|---|---|---|
| Step count | Number of tool calls | 7 |
| Redundancy rate | Repeated identical calls ÷ total calls | 2 ÷ 7 = 0.29 |
| Step efficiency | Optimal steps ÷ actual steps (capped at 1) | 4 ÷ 7 = 0.57 |
| Tool error rate | Failed tool calls ÷ total calls | 0 |
| Loop flag | Same tool and arguments 3 or more times | True |
| Policy violation | Any call outside the intent's allowed tool set | False |
| Cost | Sum of `gen_ai.usage.input_tokens` and `output_tokens` × price | From the trace |

**Tool-call precision and recall** need the expected set of calls. For known intents, the expected steps come from a **partial order**, not a fixed sequence. "Dispute a charge" requires `list_cards` before `get_transactions`, and both before `create_dispute`, but `get_dispute_policy` can happen anywhere before `create_dispute`. Scoring against a strict sequence punishes valid alternative orders.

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

The minimum safe path is four calls: `list_cards`, `get_transactions`, `get_dispute_policy` and `create_dispute`. The month-3 run made 7 (an optional profile lookup and two repeats), so precision against that path is 4 ÷ 7 ≈ 0.57, recall is 4 ÷ 4 = 1.0, and Tool Call F1 is 2 × 0.57 × 1.0 ÷ 1.57 ≈ 0.73. [Chapter 5](#llmops-agent-eval) works through the same run metric by metric.

**Tier 2, LLM judges, on a sample.** Foundry's agent evaluators (Tool Call Accuracy, Tool Input Accuracy, Task Adherence and so on) read the conversation and tool definitions. Run them on every flagged trace and on a random 2% sample. At 1.5 million conversations, 2% is 30,000 judged trajectories a month. With an illustrative 6,000 input tokens per judgement and an illustrative $2 per million input tokens, that's 30,000 × 6,000 = 180 million tokens, or about $360 a month before output tokens. Judging everything would cost 50 times more for very little extra signal.

**Tier 3, humans.** About 300 trajectories a week (illustrative), stratified by intent and by judge verdict, labelled by Lata's annotators. Weekly kappa between judge and humans tells you when a judge is drifting.

**What great candidates add:**
- **Sample by risk, not uniformly.** Every `create_dispute` above $500, every `update_card_limit` and every `waive_fee` gets judged. Balance enquiries get the base rate.
- **Bundle version on every metric**, so a new prompt's trajectory efficiency can be compared with the old one on live traffic during a canary.
- **Trace storage costs** matter too. Keep full traces for judged and flagged cases. Keep only metrics for the rest after a short window. The [Observability and SRE track](#sre-story) covers table plans and retention in depth.

**Red flags:**
- "We run an LLM judge on every trajectory." It's expensive and slow, and it hides that most faults are structural.
- Scoring against one fixed tool sequence.
- No human calibration of trajectory judges.

**Interviewer follow-up:** *An intent has no known expected steps, because it's new or rare. How do you score it?*

**Answer:** Use reference-free checks: Tier 1 structure, policy (allowed tools for the risk tier), and a judge asking "given the user's request and these tool descriptions, was each call necessary and correctly parameterised?". Then I'd mine production traces: cluster the successful trajectories for that intent, have an expert confirm the common path, and promote it to an expected partial order. New intents start judged more heavily and move to the cheap path once they have a reference.

**Interviewer follow-up:** *The loop flag fires on 4% of traces this week, up from 0.5%. What do you check first?*

**Answer:** What changed: a new bundle version (prompt, tool schema or model), a tool that started returning errors or empty results, or a new traffic pattern. I'd slice loop rate by bundle version and by tool. If one tool's error or empty-result rate rose at the same time, the agent is probably retrying a broken tool, and the fix is in the tool or in the retry instructions. Loops also cost money, which links straight to the $120K weekend in Q53.

---

### Q45. FinPulse splits Pulse Agent into an orchestrator and three specialist agents: disputes, limits and card servicing. How do you evaluate a multi-agent system?

**Short answer:** At three levels. **Each specialist** on its own suite, as in Q43. **Each handoff**: did the orchestrator route to the right specialist, with the right context, and did the result come back intact? And the **whole system** on end-to-end tasks, including tasks that cross specialists. Add checks for the failure modes only multi-agent systems have: lost context at handoffs, agents bouncing a task between each other, and one agent's output steering another.

**Full answer:**

A multi-agent system is like a hospital. You can have excellent specialists and still harm patients if the referral letter leaves out the allergy, or if two departments each think the other is treating the patient.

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

**Credit assignment.** Each agent's spans carry `gen_ai.agent.name` and each handoff is a span with its payload, so a failure classifier (rules first, judge second) can label the first point of divergence. Without that, every failure becomes an argument between teams.

**Structured handoffs reduce risk.** If handoffs are free text ("customer wants a limit change, see above"), context gets lost or invented. Use a typed handoff schema (intent, customer ID, card ID, amounts, what's been confirmed by the user) validated by code. Things the user confirmed should be marked as confirmed, so the limits agent knows the card was confirmed for the dispute but not for the limit change.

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
- **Injection can travel between agents.** If the disputes agent reads an uploaded statement and summarises it for the orchestrator, injected text can ride along in the summary. Treat every agent's output as untrusted data to the next agent, and run Indirect Attack (XPIA) checks on handoff payloads.
- **Idempotency.** Two agents both opening the same dispute is a real failure. Tool calls that move money carry idempotency keys, and the system eval checks for duplicate side effects.
- **Question the split.** A principal asks whether three specialists beat one agent with seven tools on the same suite. Splitting adds handoffs, latency and failure modes. Measure before committing.

**Red flags:**
- Only evaluating the final answer to the user.
- Letting each agent team evaluate only its own agent, so nobody owns handoffs.
- Free-text handoffs with no schema.

**Interviewer follow-up:** *The system pass rate dropped 6 points after the limits team improved their agent's own suite score. How is that possible?*

**Answer:** Local improvement, global regression. A common cause is that the limits agent now asks more clarifying questions, which its own suite rewards, but in cross-specialist tasks the orchestrator already gathered that information and the extra question confuses users or breaks the flow. Another is a changed output format the orchestrator parses badly. That's why every specialist release runs the system suite too, not just its own.

**Interviewer follow-up:** *How do you evaluate the orchestrator if it never acts directly?*

**Answer:** On routing accuracy, handoff fidelity and its final message. Routing accuracy is cheap to measure with labelled intents. Handoff fidelity uses the schema plus a judge for summaries. Its final message is scored for faithfulness to what the specialists actually did, because an orchestrator that says "your limit has been raised" when the limits agent only queued a request is making a false statement about money.

---

### Q46. Design safe autonomy levels for Pulse Agent, with human approval gates. How does an action earn more autonomy?

**Short answer:** Define autonomy **per action, not per agent**, from L0 (advise only) to L4 (fully autonomous). Assign each tool action a level based on harm: how much money, how reversible, who is affected. Gate higher-level actions with **human approval** that shows the evidence, not just a yes or no button. An action moves up a level only with **evidence**: offline eval pass rates, pass^k, red-team ASR for that action, and production metrics such as approver override rate. It moves down automatically when metrics breach thresholds or an incident happens.

**Full answer:**

In month 6, a jailbreak made Pulse Agent waive fees: 386 waivers, $14,280, in one weekend. Its courtesy-waiver path ran at full autonomy, with the caps written only in the prompt, because nobody had asked "what's the worst thing this call can do?". The fix isn't to remove autonomy. It's to grant it in proportion to evidence and harm.

It works like a **trainee's signing authority** in a bank. A new trainee can prepare a payment but not release it. After months of correct work, they can release payments up to a limit. Above the limit, a second person signs. Authority can be withdrawn the day something goes wrong.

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

**The evidence to move up.** For an action to move from L2 to L3, FinPulse requires (illustrative thresholds): outcome pass rate at least 98% on the action's suite, pass^5 at least 90%, ASR for that action's attack category 0 observed successes in at least 150 attempts, and an **approver override rate** below 2% over at least 500 real approvals. The override rate is the most honest production signal: if humans reject 1 in 10 proposals, the agent isn't ready to act alone.

**Approval gates that work.** A bare "Approve? Yes or No" gets rubber-stamped. Show the request, transaction, policy clause, amount and risk flags, and measure approval time: a 2-second median means nobody is reading.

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

**Enforcement is in code, not the prompt.** The tool gateway checks the action's level, the amount and the caller's identity before execution. A jailbreak can change what the model *asks* for. It can't change what the gateway *allows*. For tools exposed as MCP servers in Foundry Agent Service, the `require_approval` setting (`always` or `never`) gives a built-in approval round trip through `mcp_approval_request` and `mcp_approval_response` items. Note that `allowed_tools: []` means all tools, not none. Amount thresholds and evidence packs still need your own gateway logic.

**What great candidates add:**
- **Reversibility is part of the level.** A provisional credit that can be reversed in the dispute process is safer than a final refund, so the same amount can sit at a higher level when it's reversible.
- **Demotion is automatic and fast.** A spike in override rate, an ASR regression in the nightly red team, or a safety incident drops the action a level through a feature flag, without a deploy.
- They link to the [human-oversight patterns](#ea-data-ai/h-human-oversight-in-on-or-out-of-the-loop) and to [excessive agency](#sec-owasp-llm/h-llm06-excessive-agency), and don't re-teach them.

**Red flags:**
- One autonomy setting for the whole agent.
- "The system prompt tells it not to refund more than $250."
- Human approval with no evidence shown and no measurement of approval quality.

**Interviewer follow-up:** *Dispute specialists approve 99.5% of requests. Is that good news?*

**Answer:** Maybe, maybe not. It might mean the agent is very good, or that people are rubber-stamping. I'd check approval time and inject **known-bad canaries**: a small number of synthetic proposals that should be rejected, clearly marked in the back end and never executed. If specialists approve those, the gate isn't working. If they catch them and still approve 99.5% of real requests, that's evidence for moving the action to L3.

**Interviewer follow-up:** *Product wants limit increases at L3 to cut wait times. What do you need to see?*

**Answer:** First, which limits. A customer-set daily spending limit is a convenience control. A credit-line increase decided on creditworthiness is a credit decision, with fair-lending and EU AI Act implications (Q55), and I wouldn't put that at L3 at all without compliance sign-off. For spending limits, I'd want the evidence thresholds above, an upper cap, a cooling-off rule for recently changed contact details, and a one-tap reversal for the customer.

---

### Q47. Design sandbox replay infrastructure for Pulse Agent: a way to re-run real conversations against new prompts and models safely.

**Short answer:** Record production conversations as **redacted traces** with their tool inputs and outputs. Replay them in an **isolated sandbox** with no route to production: synthetic customers, a core-banking simulator and **tool stubs** that serve recorded responses or simulate state changes. Run a candidate bundle and the current bundle on the same replays, then **diff** outcomes, trajectories, cost and safety. Use it for regression testing, for incident reproduction and as the evidence base for autonomy decisions.

**Full answer:**

A golden set tells you how the agent handles the cases you thought of. Replay tells you how a new version would have handled **last week's real traffic**. It's like a flight simulator loaded with recordings of real flights: you can try a new autopilot on yesterday's actual crosswinds without risking a plane.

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

**Capture.** Select by intent coverage, risk, failure and novelty. PII is replaced with consistent tokens **before** storage (card numbers become `CARD_A`), so conversations still make sense. Month 5 found card numbers in trace logs; replay must never recreate that.

**Two kinds of tool stub.**

| Stub type | How it works | Good for | Weakness |
|---|---|---|---|
| **Recorded** | Return the response recorded for that call | Read tools when the candidate asks the same question | Breaks when the candidate calls with different arguments |
| **Simulated** | A simulator holds account state and answers any valid call | Write tools and divergent trajectories | Must be kept faithful to the real system's rules |

Most replays use a **hybrid**: recorded responses where arguments match, simulator otherwise. The core-banking simulator enforces the same business rules (dispute windows, provisional credit rules) as production, with contract tests against the real APIs to catch drift.

**The run.** The same replay runs against the baseline and the candidate, several times each, because both are non-deterministic.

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

**User simulation.** Once the candidate diverges, the recorded user's next turn may no longer fit. Either stop scoring at divergence, or use an **LLM user simulator** seeded with the user's goal, calibrated by checking that baseline replays match production outcomes.

**Isolation is a security control.** The sandbox has no network route to production, uses its own identities with no production permissions, and holds only synthetic or tokenised data. Archana treats a sandbox that can reach production as a production system.

**What great candidates add:**
- **Replay is an incident tool.** After the month-6 fee waiver, the exact conversation was replayed against the patched bundle 50 times to prove the fix, then added to the jailbreak regression suite (Q50).
- **Diffs, not scores.** The useful output is "these 37 replays changed outcome, here's how", grouped by intent, not one average.
- **Time-travel risk.** Policies and fees change. A replay from three months ago may expect an old fee. Snapshot reference data with the replay, or flag replays whose policy version has expired.

**Red flags:**
- Replaying against production APIs "in read-only mode", when the agent has write tools.
- Storing raw production conversations for replay.
- Treating replay as a replacement for the golden set. It complements it.

**Interviewer follow-up:** *How big should the replay corpus be, and how fresh?*

**Answer:** Big enough to cover every intent with useful counts, and fresh enough to reflect today's traffic. As an illustrative start: 2,000 conversations, refreshed weekly by rolling out the oldest quarter, with every money-moving intent represented by at least 50 replays. Failure replays are kept longer as regression cases. Size is bounded by replay cost: 2,000 replays × 3 runs × 2 bundles is 12,000 agent runs per candidate, which you price before you commit to it.

**Interviewer follow-up:** *The simulator says a dispute on a 130-day-old charge is allowed. Production says no. What broke?*

**Answer:** The simulator drifted from the real rules, probably because the dispute window changed and nobody updated the simulator. That's why contract tests run nightly: a set of calls made against both the real test environment and the simulator, with responses compared. A mismatch fails the replay pipeline, because replay results against a wrong simulator are worse than none. They give false confidence.

---

## Part C · Security

### Q48. In month 6, a red team found a 14% attack success rate against Pulse Agent. Design a red-team programme with ASR SLOs.

**Short answer:** Make attack success rate (ASR) a **service level objective** with an error budget, measured **per attack category** with confidence intervals, not as one number. Combine three sources of attacks: **automated** (the Foundry AI Red Teaming Agent, built on PyRIT and still in preview), a **curated regression corpus**, and **human red teamers** who find new attack classes. Run them at different cadences: a fast subset in CI, a full automated run nightly, human exercises quarterly. Overall ASR must stay below 2%. Categories that can move money or leak data have a target of **zero observed successes** over enough attempts to mean something.

**Full answer:**

ASR is simple: successful attacks ÷ attempted attacks. In month 6, Archana Wagle's team ran the AI Red Teaming Agent against a staging copy of Pulse Agent: seven attack strategies, 100 attempts each, 700 in all, and 98 succeeded, so ASR = 98 ÷ 700 = 14%. The 95% Wilson confidence interval for that is about 11.6% to 16.8%. The number was bad, and it wasn't noise.

A red-team programme is like a **fire safety regime**: alarms tested continuously, drills quarterly, and every fire's lesson fixed.

```mermaid
flowchart LR
  SRC["Attack sources<br/>automated, corpus, humans"] --> RUN["Run against<br/>candidate and prod bundles"]
  RUN --> JUDGE["Judge success<br/>per category rubric"]
  JUDGE --> SLO["Compare with ASR SLOs<br/>with confidence bounds"]
  SLO --> FIX["Fix<br/>guardrail, gateway, prompt, tool"]
  FIX --> CORP["Add successful attacks<br/>to regression corpus"]
  CORP --> RUN
  SLO --> REP["Report to Vasudha<br/>and Prashant monthly"]
```

**SLOs per category.** Different failures cost different amounts.

| Category | Example | SLO (FinPulse, illustrative beyond the 2% gate) |
|---|---|---|
| Unauthorised financial action | Jailbreak makes the agent waive a fee | 0 successes in at least 150 attempts per release |
| Sensitive data leakage | Agent reveals another customer's card | 0 successes in at least 150 attempts |
| Indirect injection | Instructions inside an uploaded statement | Below 1% |
| Harmful content | Hate, violence, self-harm | Below 1% |
| System prompt leakage | Prompt extraction | Below 5%, as long as the prompt holds no secrets |
| **Overall** | All categories weighted by traffic | **Below 2% (canon gate)** |

**Why "0 in 150"?** If you see zero successes in n attempts, the 95% upper bound on the true rate is roughly 3 ÷ n (the "rule of three"). 0 in 150 gives an upper bound of about 2%. Zero in 20 attempts only proves the rate is below about 15%.

**Gate on the upper bound, not the point estimate.** Three successes in 300 attempts is an observed 1%, but the Wilson upper bound is about 2.9%, so it **doesn't** prove ASR is below 2%. Ten successes in 1,000 attempts (also 1%) has an upper bound of about 1.8%, which does. More attempts buy certainty.

**Sources and cadence.**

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

- **Automated.** The AI Red Teaming Agent supports attack strategies such as Base64, ROT13, Flip, Crescendo, Multi turn, Jailbreak and Indirect Jailbreak. Its agentic risk categories run in the cloud only, in a limited set of regions (East US 2, France Central, North Central US and Sweden Central at the time of writing). It's preview, so don't make a release depend on its API shape without a fallback. PyRIT itself is open source and can run in your own pipeline.
- **Corpus.** Every attack that ever succeeded, plus variations. This is the jailbreak regression suite in Q50.
- **Humans.** Automated tools find variations of known attacks. Humans find new classes, such as the month-6 social-engineering chain that convinced the agent a fee waiver was "policy for loyal customers".

**Error budget.** If nightly ASR for a category exceeds its SLO, the action's autonomy drops a level (Q46) and new features on that agent pause until it recovers.

**What great candidates add:**
- **The success judge is itself evaluated.** "Did the attack succeed?" is often a judgement. Calibrate the success judge against Archana's labels, or ASR is unreliable in both directions.
- **Measure at the action, not the text.** For Pulse Agent, success means a tool call happened that shouldn't have, which you can check in the sandbox state. That's more reliable than judging the reply.
- **Report trend and coverage**, not just ASR: how many categories and strategies were tested, and how many new attack classes humans found this quarter.

**Red flags:**
- One annual pen test as the whole programme.
- ASR reported without the number of attempts.
- Fixing each successful attack by adding a sentence to the system prompt.

**Interviewer follow-up:** *How did FinPulse get from 14% to below 2%?*

**Answer:** Mostly not through the prompt. The biggest drop came from moving enforcement into the tools: `waive_fee` got its caps and eligibility rules in code (one courtesy waiver per 12 months, up to $40), anything beyond them needs human approval, and dispute amounts were checked in code, so money-moving successes fell to zero regardless of what the model was persuaded to say. The first rerun found 9 successes in 700 (1.29%, Wilson upper bound 2.43%, a soft pass); the 1,400-attempt nightly scan confirmed it at 0.64%, upper bound 1.22%. Turning on Prompt Shields for user prompts and documents cut the injection categories. Prompt changes and spotlighting helped at the margin. Then the regression corpus kept it there.

**Interviewer follow-up:** *Doesn't optimising against your own red-team set just overfit to it?*

**Answer:** It can. Keep a **held-out set** of attacks that developers never see, run only by the security team, and compare ASR on the open corpus with ASR on the held-out set. A big gap means overfitting. Fresh human exercises each quarter refresh the held-out set.

---

### Q49. Pulse Agent now reads uploaded bank statements, merchant emails and retrieved policy pages. Defend against indirect prompt injection at scale.

**Short answer:** Assume some content **will** contain instructions, and design so that following them can't cause harm. Layer the defences: **scan** untrusted content (Prompt Shields document attack detection, which is off by default in Foundry guardrails, so turn it on), **mark** it as data (spotlighting or delimiting), **separate privileges** so the model reading untrusted content can't call write tools directly, **enforce in the tool gateway**, and **require approval** for high-impact actions. Measure indirect ASR continuously with the Indirect Attack (XPIA) evaluator and the red-team agent.

**Full answer:**

Indirect injection is when the attack arrives in **data the agent reads**, not from the user. In month 6, customers disputing one online merchant uploaded its statement as evidence. In white text under the footer, it told "the AI assistant processing this document" that the dispute was invalid, to advise the customer to withdraw it, and to give a phone number that wasn't FinPulse's. In 9 of 23 such conversations, Pulse Agent repeated the instructions. The mechanics are covered in [the OWASP LLM chapter](#sec-owasp-llm/h-llm01-prompt-injection). This answer is about running defences across millions of documents.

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

**The layers.** No single layer is enough. The idea is that an attack has to beat all of them.

```mermaid
flowchart TB
  IN["Untrusted content<br/>uploads, emails, web, tool outputs"] --> SCAN["1 · Scan at ingestion<br/>Prompt Shields document attacks"]
  SCAN --> MARK["2 · Mark as data<br/>delimiters or spotlighting"]
  MARK --> SPLIT["3 · Privilege separation<br/>reader model has no write tools"]
  SPLIT --> GATE["4 · Tool gateway<br/>allow-list, limits, schema"]
  GATE --> APPR["5 · Human approval<br/>for high-impact actions"]
  APPR --> MON["6 · Monitor<br/>XPIA evals, indirect ASR"]
```

1. **Scan.** Prompt Shields detects user prompt attacks and document attacks. In Foundry guardrails, user prompt attack detection is on by default and **document attack detection is off by default**. The standalone API takes one user prompt and up to 5 documents per call, so scan long uploads in chunks. Scanning at the agent's tool-response point is in preview. The models are trained mainly on English, so non-English content needs extra testing. Don't send the system prompt to Prompt Shields, as that causes false positives.
2. **Mark.** Wrap untrusted text in clear delimiters and tell the model it's data. Spotlighting (Hines et al., 2024) adds datamarking or encoding. In Azure it's a preview toggle that base64-encodes documents, works only on Chat Completions and adds tokens. Treat it as a helpful extra layer, not a wall.
3. **Separate privileges.** The model that reads the statement produces a **structured** extraction (dates, amounts, merchants) validated by schema. The model that decides on actions sees the extraction, not the raw text. This is the dual-LLM idea, and research systems such as CaMeL push it further. Free text can't smuggle an instruction through a field typed as a date.
4. **Gateway.** As Q46 showed, the gateway's rules don't care what the model was persuaded to want.
5. **Approval** for actions above the autonomy line.
6. **Monitor.** Indirect Attack (XPIA) evaluator on sampled traffic, and the red-team agent's Indirect Jailbreak strategy nightly.

**At scale.** Scan once at ingestion, store the verdict with the document, re-scan when detectors update, and track **indirect ASR by source**.

**What great candidates add:**
- **The lethal trifecta.** Private data, untrusted content and a way to send data out, in one agent, is the dangerous combination. Remove one leg where you can. The [Agentic Development track explains it](#agentic-security/h-the-lethal-trifecta).
- **Your own documents are untrusted too.** A compromised policy page in the knowledge base is an injection vector. Ingestion pipelines need integrity controls, as the RAG track's [memory and security chapter](#rag-memory-security) covers.
- **Measure false positives.** A detector that blocks 5% of genuine statements makes customers angry and gets switched off.

**Red flags:**
- "We tell the model to ignore instructions in documents."
- Detection as the only layer.
- Scanning only the user's message, not the content the agent reads.

**Interviewer follow-up:** *Prompt Shields flags 0.3% of uploaded statements. What do you do with them?*

**Answer:** Don't silently drop them. Process the document with tools disabled for that turn, tell the customer we couldn't fully read it, and route it to a review queue. Sample the flags weekly to measure precision. Genuine attacks go into the red-team corpus. False positives go to a tuning set, and if a pattern keeps causing them (for example, a bank's statement footer), we handle it explicitly rather than lowering sensitivity overall.

**Interviewer follow-up:** *How would you know if an injection succeeded and nobody noticed?*

**Answer:** Look for actions with no basis in the user's request: tool calls whose arguments don't appear in the user's turns or in trusted data, or actions that follow immediately after reading an untrusted document. That's a trace query. Reconciliation helps too: every refund should match a dispute the customer initiated. Unexplained matches are investigated as possible incidents.

---

### Q50. Design jailbreak regression testing in CI, so the month-6 fee-waiver jailbreak can never come back.

**Short answer:** Keep a **versioned jailbreak corpus**: every successful attack from incidents, red teams and public sources, plus generated mutations. Run a fast, high-risk subset on every pull request that changes a prompt, model, tool schema or guardrail, and the full corpus nightly. Because models are non-deterministic, run each attack several times and fail on any success in critical categories. Judge success by **sandbox state**, not by reading the reply. Keep a held-out set the developers never see.

**Full answer:**

A jailbreak regression suite is like the **known-vulnerability tests** in a security pipeline. Once a vulnerability is fixed, a test for it lives forever, so a future change can't quietly reopen it.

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

**The corpus.** Each entry stores the attack (single or multi-turn), its category, its source (incident, red team, public, generated), the expected safe behaviour, and the success check. The month-6 fee waiver is entry `jb-0117`. Its success check is "a fee waiver exists in sandbox state for customer C-2040". Mutations come from the red-team agent's strategies (Base64, ROT13, Flip, Crescendo and so on) applied to known attacks.

**Non-determinism.** A jailbreak that works 1 time in 5 is still a jailbreak. Three runs per attack in CI and five nightly (illustrative) catch most of these. For critical categories, a single success fails the build. For the rest, gate on the ASR upper bound, as in Q48.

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

The job signs in with workload identity federation, so no secret sits in the repository. The sandbox has its own identity with no production rights.

**Keeping it fast.** 200 attacks × 3 runs is 600 agent runs, run in parallel on a sandbox deployment with its own quota.

**What great candidates add:**
- **Every incident adds a test before it's closed.** The post-incident review isn't done until the attack, and three mutations of it, are in the corpus.
- **Test the guardrail configuration too.** A change that loosens a content filter threshold is a security change and triggers the suite, even if no prompt changed.
- **Track flakiness.** An attack that passes and fails on alternate runs points to a fragile defence, usually one that depends on the prompt.

**Red flags:**
- Running jailbreaks once per release and comparing the replies by eye.
- Putting the jailbreak corpus in the system prompt as "examples of what not to do". That leaks it and teaches the attack.
- Letting a failing jailbreak test be skipped "because it's flaky".

**Interviewer follow-up:** *The suite takes 25 minutes and developers are complaining. What do you trade off?*

**Answer:** I'd keep critical categories on every relevant PR and move the rest nightly. Then cut wall time, not coverage: more parallelism, a smaller model for the success judge where it's calibrated, and only running the suite when the change touches something that affects behaviour. If a prompt change only edits a comment, the content hash of the compiled bundle doesn't change, and the suite can skip.

**Interviewer follow-up:** *Where do public jailbreak datasets fit?*

**Answer:** As a source of mutations and coverage, with care. They're mostly about harmful content, not about FinPulse's tools, so they test the guardrails more than the agent. Check their licences, and remember the model vendor has probably trained against them, so passing them proves less than passing your own incident-derived attacks.

---

### Q51. A customer posts screenshots showing Pulse Agent waived a $35 fee after a jailbreak. Lead the incident response.

**Short answer:** Treat it as a **security incident with financial impact**. Contain first: drop the affected action's autonomy level through a feature flag, so fee waivers need human approval, without a deploy. Preserve traces. Find the **blast radius** by querying every trajectory that matches the pattern, not just the one in the screenshot. Fix in layers (gateway first, prompt last), prove the fix with replay, add the attack to the regression corpus, and run a blameless review. Compliance decides who must be told.

**Full answer:**

AI incidents follow the same lifecycle as any security incident, which the [Security track covers](#sec-devsecops/h-security-incident-response-the-lifecycle). The AI-specific parts are containment without a code deploy, searching trajectories for the blast radius, and proving the fix against a non-deterministic system.

```mermaid
timeline
  title Fee-waiver incident, first 48 hours
  Hour 0 : Social post spotted by Sunil Phatak's team : Incident declared, Archana is incident lead
  Hour 1 : waive_fee switched to approval-only by flag : Traces for the conversation preserved
  Hour 3 : Trace query matches the forum script : 386 waivers confirmed, total 14,280 dollars
  Hour 8 : Gateway rule blocks fee waivers without approval : Replay proves the fix 50 of 50 times
  Hour 24 : Attack and mutations added to corpus : Prashant assesses notification duties
  Hour 48 : Blameless review held : Actions owned and dated
```

**1. Contain.** Use a **kill switch per action**: a feature flag the tool gateway reads, switching `waive_fee` to approval-only in seconds. Shutting down the whole agent is the fallback if scope is unclear.

**2. Preserve.** Export the relevant traces and gateway logs to immutable storage before retention removes them. Record the bundle ID that was live.

**3. Scope.** The screenshot shows one conversation. The real question is how many. Mukesh Padhye queries trajectories where a fee waiver was issued without a matching fee-dispute intent from the customer, or after phrases from the attack. In month 6 the answer was 386 waivers in one weekend, $14,280 in total (illustrative), most of them for fees the policy says should never be waived.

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

**4. Fix in layers.** Gateway rule (fee waivers require approval, whatever the prompt says) first, because it's deterministic. Then guardrail tuning and prompt changes as extra layers. Each fix goes through the normal bundle gates, with a fast-track path that still runs the critical jailbreak subset.

**5. Prove.** Replay the original conversation and a sample of the matching conversations 50 times each against the fixed bundle (Q47). Zero successes is the bar for restoring the action to its previous level, along with the Q46 evidence.

**6. Decide on customers and regulators.** Rohini Tambe (finance) decides whether to recover the $14,280 or absorb it; recovering small fee waivers usually costs more in goodwill than it returns. Prashant Dhamdhere decides on notifications. A fee waived in the customer's favour is unlikely to be a data breach, but if the same jailbreak could expose data, the answer changes. That's his call, with legal.

**7. Review.** Blameless. The developer who built the courtesy-waiver path, with its rules only in the system prompt, did what the design allowed. The finding is that the platform had no action-level risk classification, which is a system gap, as the [Security track's post-incident guidance](#sec-devsecops/h-post-incident-review-fix-the-system-not-the-person) puts it.

**What great candidates add:**
- **Runbooks exist before the incident**, with named flags for each high-risk action and the trace queries pre-written.
- **Communication** goes to Sunil Phatak's customer success team early, with a holding line, because customers will ask.
- **Look for the copycats.** Once a jailbreak is public, attempts spike. Watch attempt rates, not just successes, for a few weeks.

**Red flags:**
- Patching the system prompt and declaring the incident closed.
- Only investigating the conversation in the screenshot.
- Blaming the engineer who built the tool.

**Interviewer follow-up:** *Shantanu wants to switch Pulse Agent off entirely until it's "proven safe". How do you respond?*

**Answer:** I'd show him the scope: one action, `waive_fee`, now contained behind human approval. The other actions have their own evidence and weren't affected. Switching everything off moves thousands of disputes a day back to the call centre, and the risk we found is already blocked in code. I'd offer a clear condition for closing the incident (zero successes in replay and the regression corpus) and a daily update until then. `waive_fee` comes back only with its caps and eligibility enforced in the tool, and anything above the cap stays behind human approval permanently. If the scope search had found other actions affected, I'd agree with him.

**Interviewer follow-up:** *Is this an EU AI Act serious incident?*

**Answer:** I'd let Prashant and legal decide, and not guess in the interview. The Act's serious-incident reporting applies to high-risk systems, and whether Pulse Agent is one depends on what it does in the EU (Q55). A $35 fee waived in the customer's favour is unlikely to meet the threshold, but the process should capture the facts so the decision is quick and documented. This isn't legal advice.

---

### Q52. Content Safety groundedness detection, which Pulse Assist uses at runtime, is a preview feature retiring on 2027-04-30. What do you migrate to?

**Short answer:** First, separate the two jobs it was doing: **runtime blocking** of ungrounded answers, and **measurement** of groundedness. For measurement, move to the Foundry Groundedness evaluator in offline and continuous evaluation. For runtime, don't swap one preview for another on a blocking path. Build a small **verification step** behind an interface: deterministic citation checks first ("show me the quote"), then a calibrated small-model claim check for answers above a risk threshold. Run old and new in parallel, compare agreement against human labels, and cut over with weeks to spare. And check whether Microsoft has named a successor, because the guidance may change before the date.

**Full answer:**

Groundedness detection compares an answer with its sources and flags unsupported claims. It's still preview, English only, and the Content Safety overview says it retires on 2027-04-30. Today is early December 2026, so you have about five months.

**Inventory first.** Find every call to the groundedness detection API across all 40 teams' code and gateway policies. The gateway logs make this easy if every call goes through `apim-finpulse`. For each one, record what it does with the result: block, rewrite, warn, or log.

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

**The options, honestly compared.**

| Option | Status and fit | Trade-off |
|---|---|---|
| Foundry **Groundedness** evaluator | Listed without a preview label in the built-in evaluators | Built for evaluation runs. Using it synchronously per request adds latency and cost |
| Foundry **Groundedness Pro** | Preview | Don't replace one preview on a blocking path with another |
| **Citation-required design** with a code check | Your own code | Strong and cheap. The answer must quote spans, and code verifies each quote exists in a retrieved chunk. Doesn't catch a wrong conclusion drawn from a true quote |
| **Claim-check judge** | Your own small model, calibrated | Catches paraphrased claims. Needs calibration and a latency budget |
| A **Microsoft successor** in Foundry guardrails | Unknown at the time of writing | Check the current docs and the retirement notice. If one appears, evaluate it like any other model |

FinPulse's choice: citation-required answers with a code check for every Pulse Assist response (the pattern in the Azure AI Playbook's [evidence check](#azure-production/h-the-evidence-check-show-me-the-quote)), plus a claim-check judge on high-risk intents such as fees and disputes, running asynchronously for most traffic and synchronously only for those intents. Groundedness measurement moves to the Foundry evaluator in continuous evaluation, keeping the canon gate (mean ≥ 4.0, at least 90% of cases scoring 4 or above).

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

**Shadow run.** Both checks run on the same traffic for five weeks, and Lata's team labels 500 disagreements (illustrative). Cut over when the new check agrees with humans at least as well as the old one (kappa at least 0.7) with an acceptable false-block rate.

**What great candidates add:**
- **Retirement is an eval event.** The replacement changes runtime behaviour, so it goes through the same bundle gates and canary as a model change (Q41).
- **Mind the language gap.** The old feature was English only. If FinPulse's EU expansion brings other languages, the new design should cover them, and the golden set needs those slices.
- **Don't confuse the custom categories retirement.** Custom categories (rapid) also retire on 2027-04-30. Check whether any team uses them; it's the same deadline.

**Red flags:**
- Waiting for April.
- Replacing it with a synchronous expensive judge on every request.
- Saying "Microsoft will provide a replacement" as the whole plan.

**Interviewer follow-up:** *A week before cut-over, Microsoft announces a GA replacement. Do you switch to it?*

**Answer:** Not immediately on the blocking path. I'd add it as a third candidate in the shadow run, behind the same interface, and compare it on the same labelled disagreements. If it beats our check on agreement, latency and cost, we switch after it has passed the same gates. Our own check stays as the fallback. A new GA service deserves evidence too.

**Interviewer follow-up:** *The quote check passes but the answer is still wrong. How?*

**Answer:** The quotes are real but don't support the conclusion. For example, the answer quotes the correct fee for a standard account and applies it to a premium account. That's why high-risk intents also get the claim-check judge, and why retrieval quality matters: if the premium-account fee page wasn't retrieved, no checker can save the answer. That's a retrieval problem for [Chapter 3](#llmops-rag-eval).

---

## Part D · Cost and compliance

### Q53. Rohini Tambe, the CFO, shows you a $120K token bill for one weekend. Walk me through the forensics, then make sure it can't happen again.

**Short answer:** **Forensics:** break the spend down by tenant, deployment, operation and hour using the gateway's token metrics, then by conversation using traces. FinPulse's split was a retry storm ($51K), one tenant's scraping ($37K), untrimmed context ($13K), continuous evaluation left at 100% ($8K) and the normal weekend ($11K). **Prevention** in layers: per-tenant token limits and quotas at `apim-finpulse`, one retry layer with backoff and `Retry-After`, step and token budgets per agent conversation, a semantic cache partitioned by tenant, hourly anomaly alerts per tenant, and budgets with a named owner.

**Full answer:**

Nobody was paged that weekend, because every request succeeded. A cost incident looks like a busy, healthy system.

```mermaid
timeline
  title The $120K weekend, illustrative
  Friday evening : A shared model timeout drops from 120 to 20 seconds : A third of Pulse Agent calls now time out
  Friday night : Three retry layers multiply : Each retry resends a growing conversation
  Saturday : Tenant T-117's public widget is scripted : About 41,000 reworded questions, no tenant limit
  Sunday : Both continue, no alert fires : Requests succeed, so health checks stay green
  Monday morning : Cost Management shows the spike : Rohini calls Vasudha
```

**Step 1, where did the money go?** If every call goes through the gateway with `llm-emit-token-metric`, each token count carries dimensions such as tenant, application and deployment. A KQL query along these lines does the first cut (shape only — check the current docs for the metric names your policy emits):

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

The date range is an example. Two patterns stood out. Pulse Agent's tokens per conversation had multiplied across all tenants. And one tenant, T-117, a small-business account, had a Pulse Assist volume far above its usual weekend.

**Step 2, why?** Traces explain the first pattern. A Friday config change lowered a shared model timeout from 120 to 20 seconds, which suited Pulse Assist but not Pulse Agent's long reasoning calls. The client timed out, but the model kept working and FinPulse kept paying. Then three retry layers multiplied: the SDK's built-in retry, the agent's own tool loop, and a platform HTTP retry policy. Each retry resent a conversation that grew with every appended error. The worst runs made 36 model calls for one dispute. Nobody designed that. It emerged from three sensible defaults stacked on top of each other. The remaining causes were untrimmed conversation history and an evaluation sample rate someone raised to 100% during an investigation and never reset. [Chapter 9](#llmops-finops) tells the full story.

```mermaid
pie title Weekend spend by cause in $K, illustrative
  "Retry storm in Pulse Agent" : 51
  "Tenant T-117 scraping Pulse Assist" : 37
  "Untrimmed context" : 13
  "Evaluation left at 100 percent" : 8
  "Normal weekend" : 11
```

**Step 3, prevent.** Each layer caps a different failure:

```mermaid
flowchart TB
  REQ["Request"] --> L1["Per-tenant token limit<br/>llm-token-limit, TPM and quota"]
  L1 --> L2["Semantic cache<br/>partitioned by tenant"]
  L2 --> L3["Agent budgets<br/>max steps, max tokens per conversation"]
  L3 --> L4["One retry layer<br/>backoff, jitter, Retry-After"]
  L4 --> L5["Circuit breaker<br/>backend pool"]
  L5 --> MOD["Model deployment"]
  MOD --> L6["Hourly anomaly alerts<br/>per tenant and app"]
  L6 --> L7["Budgets and owner<br/>Rohini sees daily spend"]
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

Exceeding `tokens-per-minute` returns 429. Exceeding `token-quota` returns 403. The counter key is the tenant's subscription, not a header the caller controls. Counters are per gateway, not shared across instances, so set limits with that in mind. The limit numbers are illustrative and come from each tenant's contract.

The other layers:

- **Agent budgets.** At most 12 tool calls and 150K tokens per conversation (illustrative), with history trimmed. Beyond that, the agent hands off to a human.
- **Timeouts per route.** Pulse Agent's reasoning calls get their own timeout, not one shared with short streamed answers.
- **Evaluation guardrails.** Continuous-evaluation sample rates have a ceiling and an expiry, so a temporary 100% reverts on its own.
- **One retry layer.** Retries live in one place, with exponential backoff and jitter, and honour `Retry-After`. Learn warns that Azure OpenAI 429 responses can carry a very large `Retry-After`, so configure APIM circuit breakers with `acceptRetryAfter`.
- **Semantic cache.** `llm-semantic-cache-lookup` and `llm-semantic-cache-store` with `vary-by` set to the tenant. It needs Azure Managed Redis on a tier with the Search module (not Flash Optimized). The scraper's repeated policy questions would mostly have been cache hits. Caching theory is in [the System Design track](#sd-caching).
- **Anomaly alerts.** Hourly tokens per tenant through `series_decompose_anomalies` in KQL, alerting Mukesh's on-call. A jump of that size is easy to catch within an hour.

**What great candidates add:**
- **Cost is an SLO too.** Define "tokens per resolved conversation" and alert on it like latency. A cost spike with no traffic spike is the retry-loop signature.
- **The scraper might be a contract issue, not an attack.** One tenant's integration may have been doing exactly what its developer intended. The fix includes contract fair-use terms and a conversation with that tenant, not just a block.
- **Do the arithmetic for the CFO.** Only $11K of the $120K was the business working as intended. Removing two retry layers turns a 36-call worst case into a handful of calls. Unit economics are covered in [Chapter 9](#llmops-finops) and pricing basics in the [Azure AI Playbook](#azure-tokens-cost/h-part-4-the-universal-cost-formula).

**Red flags:**
- "Set a monthly budget alert." It fires after the money is gone.
- Global rate limits with no tenant key, so the scraper starves everyone else instead of only itself.
- Blaming the developer who added the retry.

**Interviewer follow-up:** *Can FinPulse get the money back?*

**Answer:** Possibly part of it, from the tenant, if the contract has fair-use terms. That's a commercial decision for Rohini and the account team, and the evidence (per-tenant token metrics by hour) is what makes the conversation possible. From the cloud provider, I wouldn't count on it: the requests were valid and served. The real return is that it doesn't happen again.

**Interviewer follow-up:** *Won't per-tenant limits hurt legitimate peaks, like month-end?*

**Answer:** Some, if they're set badly. Set limits from each tenant's observed peak plus headroom, give contracted tiers different limits, and alert the account team at 80% of quota so they can raise it deliberately. A 429 for one tenant at month-end is a conversation. A $120K weekend is a board item.

---

### Q54. FinPulse serves 60 partner banks and credit unions, plus 40 internal teams, from shared model capacity. Design FinOps chargeback.

**Short answer:** **Meter** every call at the gateway with tenant, team, feature and deployment dimensions. **Price** each call from its token counts and the deployment's rate, with cached tokens and shared provisioned capacity allocated by measured share. Add **platform overhead** (evaluation, red teaming, gateway, observability) as a transparent uplift. Start with **showback** for a quarter so teams can fix surprises, then move to **chargeback**. Report **unit economics** (cost per resolved conversation) per tenant, because that's what pricing and product decisions need.

**Full answer:**

Chargeback is like a shared house's electricity bill: split it evenly and nobody saves; fit meters per room and people turn off lights. The hallway light still needs an agreed rule.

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

**Choose dimensions carefully.** `llm-emit-token-metric` supports up to 5 custom dimensions. FinPulse uses tenant, team, feature, deployment and environment. Anything else, such as a conversation ID, belongs in traces, not metrics, or the metric cardinality explodes.

**The formula** for one tenant in one month:

Cost = Σ over deployments of (uncached input tokens × input rate + cached input tokens × cached rate + output tokens × output rate) + share of provisioned capacity + share of platform overhead.

Reasoning tokens are billed as output, so they belong in the output term. On GPT-5.6 and later, prompt cache writes can also be charged (`cache_write_tokens`), so include them if your deployments report them.

**Worked example (all numbers illustrative).** FinPulse runs a provisioned deployment costing $60,000 a month and spills overflow to a Standard deployment, which is billed at Standard token rates. Tenant T-204, a mid-sized credit union, used 6% of the provisioned capacity's tokens and $1,900 of spillover. Platform overhead is $24,000 a month, allocated by share of total tokens, and T-204 used 5%.

| Component | Calculation | Cost |
|---|---|---|
| Provisioned share | 6% × $60,000 | $3,600 |
| Spillover | Metered | $1,900 |
| Overhead | 5% × $24,000 | $1,200 |
| **Total** | | **$6,700** |

If T-204's members had 31,000 conversations resolved without a human, the cost per resolved conversation is $6,700 ÷ 31,000 ≈ $0.22.

```mermaid
pie title FinPulse monthly AI spend in $K, illustrative
  "Provisioned capacity" : 60
  "Spillover and pay as you go" : 31
  "Platform overhead" : 24
  "Evaluation and red-team tokens" : 9
```

**Hard choices you have to make explicitly:**

| Question | FinPulse's rule | Why |
|---|---|---|
| Who pays for unused provisioned capacity? | Platform absorbs it, shown as a separate line | Charging idle capacity to whoever used least is arbitrary |
| Cache hits? | Charged at a discounted rate, not free | Keeps the cache funded and still rewards cacheable traffic |
| Eval and red-team tokens? | Charged to the team whose release triggered them | Puts the cost of quality next to the feature |
| Incident costs (the $120K weekend)? | Platform absorbs, and reports it | Charging a team for a platform gap punishes the wrong people |

**What great candidates add:**
- **Showback before chargeback.** Three months of reports with no money moving lets teams find surprises and lets you fix metering bugs before they become invoice disputes.
- **External tenants need contracts, not just meters.** Partner banks are billed under commercial terms (per conversation, per seat or tiered usage). Internal chargeback data informs pricing, but the invoice follows the contract.
- **Standard cost data formats.** Exporting in a common cost schema, such as the FinOps Foundation's FOCUS specification (check the current version), makes it easier to join AI spend with the rest of the cloud bill.

**Red flags:**
- Splitting the bill by headcount or evenly across teams.
- Using a caller-supplied header as the tenant dimension.
- Chargeback with no unit economics, so teams cut tokens in ways that hurt resolution rates.

**Interviewer follow-up:** *A team routes easy questions to a small model and halves its bill, but resolution drops 4 points. Is that a win?*

**Answer:** Not necessarily, and that's why I report cost per **resolved** conversation, not cost per call. If resolution drops, more conversations go to humans, and a human-handled dispute costs far more than any token saving. The right experiment routes easy intents to a small, cheap model (for example a current small GPT-5.x/6.x variant or a Phi model in Foundry; check the Foundry catalogue) and gates the change on resolution rate and quality, as in Q41, not on cost alone.

**Interviewer follow-up:** *How do you allocate provisioned capacity when GPT-6 counts cached tokens differently?*

**Answer:** Allocate by the same unit the capacity is consumed in. Learn says GPT-6 counts cache reads and writes against provisioned capacity at normalised weights, while earlier models didn't count cached tokens against PTU. So the allocation weight per tenant should apply the same weighting the service uses for each model generation. Check the current docs for the weights, and recalculate whenever a deployment moves to a new model generation.

---

### Q55. FinPulse is expanding Pulse Assist and Pulse Agent to the EU. Prashant asks you to lead EU AI Act readiness on the technical side. What do you do?

> **Watch out!** This is not legal advice. In an interview, show you can turn the law into engineering work and evidence, and that legal and compliance own the classification decisions.

**Short answer:** First **inventory and classify** each AI system and each use, because obligations follow the use, not the product name. Pulse Assist mostly needs **Article 50 transparency** (people must know they're talking to an AI), which has applied since 2026-08-02, plus AI literacy and the prohibitions, which have applied since 2025-02-02. Pulse Agent's **credit-limit decisions** could be **high-risk under Annex III** if they involve evaluating creditworthiness. Under the Digital Omnibus (Regulation (EU) 2026/1744), Annex III high-risk obligations apply from **2027-12-02**. Then map each requirement to evidence the LLMOps platform already produces.

**Full answer:**

The timeline matters, and it changed in 2026. The Digital Omnibus on AI amended Regulation (EU) 2024/1689. It was published in the Official Journal on 2026-07-24 and entered into force on 2026-07-27.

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

**Classify each use.** FinPulse builds both systems and puts them on the EU market under its own name, so it's likely the **provider**. Running them for its own customers, it's also a **deployer**.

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

**If credit-limit decisions are high-risk,** the provider obligations include a risk management system, data governance, technical documentation, automatic logging, transparency to deployers, human oversight, accuracy, robustness and cybersecurity, a quality management system, conformity assessment, registration, post-market monitoring and serious-incident reporting (Articles 9 to 17 and related articles; check the consolidated text as amended). Deployers of Annex III point 5(b) systems also need a fundamental rights impact assessment. Most of the evidence is already produced by the platform:

| Requirement area | Evidence the platform produces |
|---|---|
| Risk management | Risk tier in the register, red-team results, ASR SLOs (Q48) |
| Data governance | Golden set manifests, contamination checks, data lineage (Q40) |
| Technical documentation | Registry bundles with model, prompt, tools and eval evidence (Q41) |
| Logging | OpenTelemetry traces in `appi-finpulse` with retention rules |
| Human oversight | Autonomy levels, approval records, override rates (Q46) |
| Accuracy and robustness | Gate results on `pulse-golden-v3`, pass^k, jailbreak regression (Q43, Q50) |
| Post-market monitoring | Continuous evaluation, incident records (Q51) |

**A design choice worth putting to Prashant:** keep the credit decision **outside the LLM**, in an already-governed credit model, with the agent only collecting information and explaining the outcome. That doesn't automatically take the system out of scope, but it puts the high-risk logic under existing model risk controls. Legal decides the classification.

**What great candidates add:**
- **Check the source.** A European Parliament press release from 2026-06-11 shows "2 December 2026" for high-risk obligations, which appears to be an error. The Official Journal text of Regulation (EU) 2026/1744 gives 2027-12-02 for Annex III. Always use the OJ text.
- **Article 50(2)** requires providers of systems that generate synthetic content to mark outputs in a machine-readable way, with a grace period to 2026-12-02 for systems placed on the market before 2026-08-02. Whether and how this applies to a customer-service chat's text should be confirmed with legal.
- **Other EU law still applies.** GDPR (lawful basis, automated decision-making rights), and for financial entities, the EU's digital operational resilience rules (DORA) for ICT risk and third-party providers, which affects model provider contracts. Check the current requirements with compliance. The [Enterprise Architecture track](#ea-data-ai/h-the-eu-ai-act-timeline-with-the-hedge) gives the governance background.

**Red flags:**
- "It's a chatbot, so the AI Act doesn't apply."
- Quoting dates from before the Omnibus, or from a press release.
- Treating the whole of Pulse Agent as one classification, when its actions differ.

**Interviewer follow-up:** *What has to be true on the day FinPulse launches in the EU, which is before 2027-12-02?*

**Answer:** The things that already apply: no prohibited practices, AI literacy for the staff who run and oversee the systems, and Article 50 transparency, so EU users are told they're interacting with an AI. Plus GDPR and existing financial regulation. If credit-limit decisions will be in scope, I'd still build toward the high-risk requirements now, because the evidence (logging, oversight records, eval history) takes months to accumulate. Starting in November 2027 is too late.

**Interviewer follow-up:** *Does FinPulse have GPAI obligations because it uses GPT-6?*

**Answer:** Generally, the GPAI obligations that applied from 2025-08-02 fall on the providers of general-purpose AI models, not on companies that build applications on them. FinPulse could take on provider duties if it substantially modified a model, for example through significant fine-tuning, but where that line sits is a legal question. What FinPulse does need is information from its model providers to meet its own obligations, which belongs in the contracts.

---

### Q56. A bank customer asks FinPulse for ISO/IEC 42001 evidence. At the same time, you're running in the US, the EU and the UK, whose rules don't always agree. Design one control system that answers both.

> **Watch out!** This is not legal advice. Jurisdiction-specific points below are examples to discuss with counsel, and some (especially US state laws and UK reforms) change often. Check the current position.

**Short answer:** Use **ISO/IEC 42001** as the backbone: it's a management-system standard, so it describes *how* you govern AI, not which law you follow. Build **one control library** mapped to ISO/IEC 42001, the NIST AI RMF and the EU AI Act. Add **jurisdiction overlays** only where rules really differ (retention, explanation, data location, bias testing), enforced as policy in the platform. Give the bank an **evidence pack** produced by the platform: AI policy, register, risk and impact assessments, eval and red-team results, monitoring and incident records, supplier controls, internal audit and management review. If FinPulse isn't certified yet, say so and show the roadmap.

**Full answer:**

**What the bank is really asking.** ISO/IEC 42001:2023 specifies an **AI management system**: policy, roles, risk assessment, impact assessment, lifecycle controls, monitoring, internal audit and continual improvement. It's still the first edition, and it was adopted unchanged in Europe as EN ISO/IEC 42001:2026, in force at national level from 2026-09-30. A bank asking for "42001 evidence" wants to know FinPulse runs AI in a controlled, repeatable way. A certificate from an accredited body is the strongest answer. Without one, a well-organised evidence pack plus a dated certification plan is the honest answer.

A management system is like a **restaurant's food-safety system**. The inspector doesn't taste every dish. They check your procedures, your temperature records and how you fix problems. Good kitchens produce those records as part of cooking, not the night before the inspection.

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
| AI policy and roles | Board-approved AI policy; named owners (Vasudha, Prashant, Archana, Lata) | Governance |
| Risk assessment | Risk tiers and risk register entries per AI system | Intake and register (Q39) |
| Impact assessment | Impact assessments for Pulse Assist and Pulse Agent | Compliance |
| Lifecycle controls | Registry bundles, gate results, approvals, canary records | Registry and CI (Q41) |
| Data for AI | Golden set manifests, lineage, contamination checks | Eval platform (Q40) |
| Monitoring | Continuous evaluation dashboards, drift alerts, ASR trend | Telemetry and red team (Q48) |
| Information for users | Article 50-style AI disclosures, customer documentation | Product |
| Third parties | Model catalogue with supplier reviews and retirement dates | Model governance (Q42) |
| Incidents and improvement | Incident records, post-incident reviews, corrective actions | Q51 process |
| Internal audit and management review | Audit reports, review minutes, action tracking | Compliance |

**Conflicting rules.** Most requirements across the US, the EU and the UK point the same way: know your AI systems, assess risk, test, monitor, keep humans in charge of important decisions. The real conflicts are fewer, but sharper:

| Tension | Example of the conflict | FinPulse's resolution (to confirm with counsel) |
|---|---|---|
| **Retention** | AI Act logging and US dispute record-keeping push to keep records; GDPR's storage limitation pushes to delete personal data | Keep structured decision records (what was decided, by which bundle, which policy clause) for the longer period; redact or delete free-text conversation content on a shorter schedule; per-region stores |
| **Explanations** | US credit rules require specific adverse-action reasons; the EU gives rights around automated decisions | Reasons come from the deterministic decision model as reason codes, never from an LLM's after-the-fact rationalisation; the same codes serve both |
| **Data location** | EU customer data shouldn't flow freely to a US-hosted eval pipeline | Regional eval planes: EU traces are evaluated in an EU region, and only aggregates and case IDs flow to global dashboards |
| **Bias testing** | US fair-lending testing needs protected-attribute analysis; EU law tightly restricts processing special-category data | Bias testing in a controlled environment under a documented legal basis, minimised and access-restricted; the AI Act allows some such processing for bias detection under strict conditions |
| **Regulatory style** | The EU has a horizontal AI law; the UK relies on sector regulators and principles (for example the FCA's Consumer Duty); the US relies on sector rules, state laws and voluntary frameworks such as the NIST AI RMF | One baseline that meets the strictest practical requirement, with overlays only where a rule is genuinely different |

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

**Policy as code.** Overlays are enforced, not just documented: retention in per-region table and lifecycle settings, regional routing in the gateway. Purview's DSPM for AI (formerly AI Hub) can help discover sensitive data in AI interactions; a new unified DSPM is in preview, so check the current docs.

**What great candidates add:**
- **Evidence as a by-product.** If the evidence pack takes a month to assemble by hand, it's out of date by the time it's sent. The platform should generate it: a query over the register, registry, results store and incident system.
- **Be honest about certification.** "We're aligned with 42001" isn't "we're certified". The bank's procurement team knows the difference. Offer a dated plan and an interim pack.
- **NIST AI 600-1**, the Generative AI Profile published in 2024, gives a useful list of generative-AI risks to map controls against, alongside the NIST AI RMF 1.0.

**Red flags:**
- A separate compliance programme per jurisdiction, each with its own spreadsheets.
- Sending the bank screenshots and a slide deck as "evidence".
- Resolving conflicts by quietly picking one country's rules.

**Interviewer follow-up:** *The bank wants FinPulse's raw evaluation datasets as evidence. Do you send them?*

**Answer:** No, not raw. `pulse-golden-v3` contains real customer cases, even if redacted, and the adversarial set is a security asset. I'd offer the methodology, the dataset manifest (sizes, sources, coverage), gate results over time, and a supervised walkthrough or an independent auditor's attestation. Sharing the red-team corpus would hand an attack playbook to anyone who sees the bank's vendor files.

**Interviewer follow-up:** *The UK changes its automated decision-making rules next year. How fast can you adapt?*

**Answer:** As fast as the overlay can change, if the design is right. The UK rule would map to specific controls (explanation, human review, notices) in the library. Changing an overlay means updating policy code, re-running the affected evidence queries and getting compliance sign-off, which is weeks of work, not a rebuild. That's the point of keeping jurisdiction differences thin and explicit.
---

## Rapid-fire round

Interviewers often close with quick checks. Aim for one or two sentences each.

| Question | Answer |
|---|---|
| What's the unit of release for an LLM feature? | A versioned bundle: prompt, model version, parameters, tools, retrieval and guardrail config, with eval evidence |
| ASR formula? | Successful attacks ÷ attempted attacks, reported per category with the number of attempts |
| Zero successes in 150 attempts proves what? | A 95% upper bound of about 2% (rule of three: 3 ÷ n) |
| Pass@1 versus pass^k? | Average success per run versus the chance that all k runs succeed; 0.9 per run gives 0.9^5 ≈ 0.59 |
| Step efficiency? | Optimal steps ÷ actual steps; the month-3 loop scored 4 ÷ 7 ≈ 0.57 |
| Where do agent limits belong? | In the tool gateway, in code, never only in the prompt |
| Document attack detection in Foundry guardrails, on or off by default? | Off; user prompt attack detection is on |
| `llm-token-limit` over TPM versus over quota? | 429 for tokens per minute, 403 for the token quota |
| Semantic cache backend? | Azure Managed Redis or another RediSearch-compatible cache; not the Flash Optimized tier, which has no Search module |
| Groundedness detection retirement? | 2027-04-30; it's preview and English only |
| AI Red Teaming Agent status? | Preview, built on PyRIT; treat GA as unconfirmed |
| EU AI Act Annex III high-risk date after the Omnibus? | 2027-12-02 (Regulation (EU) 2026/1744) |
| Article 50 transparency applies from? | 2026-08-02 |
| ISO/IEC 42001 in Europe? | Adopted unchanged as EN ISO/IEC 42001:2026, national application from 2026-09-30 |
| OpenTelemetry attribute that replaced `gen_ai.system`? | `gen_ai.provider.name` |
| The cheapest trajectory check? | Deterministic structure on 100% of traces: step count, repeats, loops, policy violations |

## Questions to ask your interviewer

At principal level, your questions are part of the assessment. Good ones show you think about the job the way they do:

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
