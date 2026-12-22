---
title: Interview bank · Tier 1, core metrics, the RAG triad and prompt versioning
track: LLMOps and AI Evaluation
date: 2026-12-02
summary: Sixteen basic LLMOps (running LLM apps in production) questions. They cover LLMOps vs MLOps, non-determinism, golden sets, Recall@K, Precision@K, MRR, NDCG, the RAG triad, offline vs online evaluation, prompt versioning, eval thresholds, TTFT and TPOT, synthetic data, contamination and basic guardrails. Each has a worked FinPulse answer and interviewer follow-ups.
---

These are the first-level LLMOps interview questions, with model answers. They check that you know the core ideas: metrics, testing RAG and versioning prompts.

## Learning objectives

After reading this page, you'll be able to:

- Explain how LLMOps differs from MLOps
- Explain golden sets and the main retrieval metrics
- Explain the RAG triad
- Describe how to version prompts and set release gates
- Name the basic guardrails for an assistant

## In short

This is part 1 of the LLMOps and AI Evaluation interview bank. It has **Q1–Q16, the core metrics and habits**. Every AI platform interview starts here.

The interviewer wants to know one thing. **Can you prove that an LLM (large language model) feature works? Or do you only feel that it works?**

Each question gives you:

- a short answer you can say in 20 seconds;
- a full answer based on FinPulse (our example company), with worked numbers and diagrams;
- what great candidates add;
- the red flags interviewers listen for;
- the follow-ups they will ask next, with answers.

The questions cover:

- **foundations:** LLMOps vs MLOps, non-determinism (the same input can give different output) and golden sets (a fixed set of test questions with expected answers);
- **retrieval metrics:** Recall@K, Precision@K, MRR and NDCG, all worked on the same FinPulse query. Retrieval means finding documents for the model;
- **generation quality:** the RAG triad (three checks for a RAG answer), groundedness vs relevance, and offline vs online evaluation. RAG means the model answers using documents you find first;
- **shipping changes:** prompt versioning, eval thresholds, and TTFT and TPOT;
- **data and safety:** synthetic data, contamination and basic guardrails.

> **Aha!** In Tier 1, the strongest answers always give **a number** and also **a blind spot** (what the number cannot see).
>
> "Recall@5 is 0.67" scores a little. This answer scores well: "Recall@5 is 0.67. So the retriever found two of the three relevant documents. But it does not tell me if the old fee policy ranked above the current one."
>
> Every metric hides something. Say what it hides.

## How to use this tier

This section explains how answers are scored and gives a simple frame for your own.

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Measurement thinking** (how you measure) | You name the metric, give the formula, and work an example aloud. |
| **Data thinking** | You say which dataset (set of test data) the number came from, how big it is and who labelled it. |
| **Failure thinking** | You say what the metric cannot see, before the interviewer asks. |
| **Proportionality** (effort that fits the need) | You do not run an expensive judge on every live request when checking a sample is enough. A judge is an LLM that scores answers. |
| **Platform knowledge** | You know the Foundry evaluators, Content Safety and the APIM AI gateway. For things that change often, you say so. |

### The answer framework

Use the same five steps for almost every question:

```mermaid
flowchart TB
  M["1 · Metric<br/>What exactly do you measure, and what is the formula?"]
  D["2 · Data<br/>On which dataset, how many cases, labelled by whom?"]
  T["3 · Threshold<br/>What number passes, and why that number?"]
  F["4 · Blind spot<br/>What failure does this metric miss?"]
  E["5 · Evidence<br/>Where it runs on Azure and how you would show it"]
  M --> D --> T --> F --> E
```

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| **Tier 1 (this page)** | Q1–Q16 | Core metrics, the RAG triad, prompt versioning and basic guardrails |
| [Tier 2](#llmops-interview-tier2) | Q17–Q38 | Judge biases, CI/CD gates, tracing, drift and semantic caching |
| [Tier 3](#llmops-interview-tier3) | Q39–Q56 | Agent evaluation, red teaming, AI FinOps and global compliance |

```mermaid
quadrantChart
  title Where FinPulse's Tier 1 gaps sat in launch week
  x-axis Rarely asked --> Asked in every interview
  y-axis Low production impact --> High production impact
  quadrant-1 Master first
  quadrant-2 Know the failure story
  quadrant-3 Know the definition
  quadrant-4 Know the formula
  No golden set: [0.85, 0.92]
  Exact match tests: [0.72, 0.70]
  No prompt versions: [0.65, 0.84]
  Groundedness only: [0.80, 0.78]
  Synthetic leakage: [0.30, 0.75]
  NDCG maths: [0.62, 0.35]
  TTFT unwatched: [0.45, 0.55]
  No input guardrail: [0.55, 0.88]
```

Keep the [LLMOps and AI evaluation cheat sheet](#llmops-cheatsheet) open while you practise. To read the story behind the answers, start with [the FinPulse AI story](#llmops-story).

> **Try this yourself:** for each question, read only the heading. Then answer the interviewer follow-ups first. If you can answer the follow-ups, you know the topic well. If you cannot, the full answer shows you what you were missing.

### The FinPulse facts you will reuse

Every answer on this page uses the same small set of facts. Learn them once.

| Fact | Value |
|---|---|
| Products | **Pulse Assist** is a RAG assistant for customers. It answers account, card and policy questions. **Pulse Agent** disputes transactions and updates limits using tools (functions it can call). |
| Golden set | `pulse-golden-v3`: **600 cases**, made of **400 real**, **150 synthetic** and **50 adversarial** |
| Release gates (scores a release must reach) | Groundedness mean **≥ 4.0 / 5**. At least **90%** of cases score 4 or above. Relevance mean **≥ 4.0**. Safety defect rate **0%**. Attack success rate (ASR, share of attacks that work) **< 2%**. |
| Azure resources | APIM instance `apim-finpulse`, Foundry project `finpulse-prod`, Application Insights `appi-finpulse` |
| People | Vasudha Pendse (VP Engineering), Kedar Athavale (AI engineer), Lata Inamdar (evaluation lead), Mukesh Padhye (SRE), Archana Wagle (red team), Rohini Tambe (CFO), Prashant Dhamdhere (compliance), Sunil Phatak (customer success) |

---

## Foundations

These questions cover the basic ideas: what LLMOps is, why answers vary and what a golden set is.

### Q1. What is LLMOps, and how is it different from MLOps?

> **The idea:** MLOps releases models you own. LLMOps releases a whole system around a model you usually rent: prompt, search, tools and safety checks.

**Short answer:**

- MLOps means training, releasing and monitoring models **you own**. You judge them against labelled data where each case has one right answer.
- LLMOps does the same job for apps built on large language models that you mostly **rent**.
- What you release is not one model. It is a **system**: a prompt, a model version, retrieval, tools, guardrails (safety checks) and parameters (settings). All are versioned together.
- Outputs are free text. So you score them with graded metrics, rubrics (written scoring rules) and judges, not plain accuracy.
- The provider can change or stop the model you use. Cost grows with every token (a small piece of text). There is also a new kind of attack: prompt injection (text that tricks the model into following new instructions).

**Full answer:**

Here is an example. In MLOps you bake your own bread. You control the recipe, the oven and the flour, so you test the bread.

In LLMOps you run a sandwich shop that buys bread from a bakery. The bakery can change its recipe at any time. Your customer judges the whole sandwich: bread, filling, wrapping and service.

**FinPulse's launch week** shows the difference.

- Kedar released Pulse Assist after trying 20 prompts by hand in dev (the development environment). That is normal for a demo. It is not a release process.
- In production, the same question got different answers.
- The only automated test was an exact-match suite (the answer must be the same text). Kedar built it over the launch weekend from his 20 prompts.
- It failed 17 of them. 15 of those were correct answers.

Nobody had done anything wrong. The team simply had no LLMOps practice yet.

| Concern | MLOps | LLMOps |
|---|---|---|
| **What you ship** | A trained model artefact | A system: prompt, model version, retrieval index, tools, guardrails, parameters |
| **Who owns the weights** (the learned numbers inside the model) | You | Usually the provider. You choose a deployment. |
| **Ground truth** (the correct answer) | Labels with one right answer | Many good answers. Quality is graded. |
| **Core metrics** | Accuracy, F1, AUC, RMSE | Groundedness, Relevance, retrieval metrics, task completion, safety defect rate, ASR |
| **Who grades** | A formula against labels | Formulas, rubrics, an LLM judge, and humans who calibrate the judge |
| **Change control** | Retrain, then redeploy | Prompt edits, model upgrades and index refreshes. All need gates. |
| **Drift** (slow change over time) | Feature and label drift | Query drift, knowledge drift, and model changes by the provider |
| **Cost driver** | Training compute | Tokens on every request |
| **New risks** | Data poisoning, bias | Prompt injection, hallucination (invented facts), leaks of sensitive data, use with no limit |

```mermaid
flowchart LR
  subgraph ML["MLOps loop"]
    D1["Labelled data"] --> T1["Train"] --> E1["Accuracy on<br/>a held-out set"] --> S1["Ship model"] --> M1["Watch feature drift"]
  end
  subgraph LLM["LLMOps loop"]
    K["Knowledge and<br/>golden set"] --> P["Prompt and<br/>model registry"] --> O["Offline eval"] --> G["CI/CD gate"] --> N["Online eval<br/>and tracing"] --> F["Feedback flywheel"]
    F --> K
  end
```

Much stays the same, and that matters too. Versioning, repeatable builds, CI/CD (automated build and release), monitoring and rollback all still apply.

You still want to trace every production behaviour back to a versioned item. The difference: the item is now a bundle, and the test is a graded evaluation, not a unit test.

> 🔗 **Deep dive:** [Chapter 1 · Why traditional DevOps and MLOps break for LLMs](#llmops-why) tells the full launch-week story. To learn how the RAG system is built, see [the RAG and LLM Applications track](#rag-story). This track only tests and runs it.

**What great candidates add:**
- The provider can **retire** (switch off) the model you depend on. On Azure, the whole o-series retired on 2026-11-19. GPT-4o versions are on the retirement schedule. A model change is a release that you did not start. So you need a gate you can run at any time.
- LLMOps has a **runtime cost** (cost of running) that MLOps rarely had. A retry loop can spend more in one weekend than training did in a year.
- "LLMOps" is not a new team. It is MLOps plus evaluation engineering plus AI safety plus FinOps (managing cloud cost). The platform team usually gets this work.

**Red flags:**
- "LLMOps is just MLOps with bigger models."
- "We do not train the model, so there is nothing to test."
- Treating the prompt as a setting that can change without a release.

**Interviewer follow-up:** *If you never fine-tune (train the model further), what exactly do you version?*

**Answer:** Version everything that changes behaviour:

- the system prompt and its templates;
- few-shot examples (sample answers inside the prompt);
- the model deployment name **and version**;
- generation parameters;
- retrieval settings: index name, embedding model (turns text into numbers), chunking (cutting documents into pieces), top-K and reranker (a second sorting step);
- tool definitions and guardrail settings;
- the versions of the evaluators (scoring tools) used to judge it.

FinPulse records all of these in one **release manifest** (a list of what is in the release) with an ID. Every trace (record of one request) carries that ID. If any item changes, the golden set runs again.

**Interviewer follow-up:** *Which MLOps habits would you keep unchanged?*

**Answer:** Keep these:

- repeatable pipelines and versioned files;
- a staging (test) environment;
- automated gates;
- canary releases (a small share of users get the change first);
- monitoring with alerts;
- incident reviews that do not blame people.

Drop one habit: "one accuracy number on test data means we are done". For LLMs you need several metrics. Each has a known blind spot.

---

### Q2. Why does the same question get different answers, and how do you test something that isn't deterministic?

> **The idea:** A model picks words partly by chance, so exact text can change. Test what must be true about the answer, not the exact words.

**Short answer:**

- LLMs **sample** the next token. They pick it by chance from a list of likely tokens. So settings such as `temperature` and `top_p` let the output change.
- With sampling turned down, outputs can still change a little. One cause is batching (the server handles many requests together).
- Newer reasoning models may not accept `temperature` at all.
- The retrieved documents can also change when the index is refreshed.

So stop testing exact **text**. Test **properties** instead. Is the key fact there? Is the answer grounded (supported by the cited document)? Is it relevant? Is it safe? Run each case more than once. Measure consistency (same facts each time) as its own metric.

**Full answer:**

Imagine you ask five good customer-service agents the same question. You get five answers in different words. That is fine if all five quote the same fee and none invents a policy. An LLM must meet the same standard.

**FinPulse, launch week:**

- Kedar's exact-match test expected the text `"The foreign transaction fee is 3%."`.
- The model answered `"You'll pay a 3% fee on purchases made in a foreign currency."` The test failed, but the answer was right.
- Another run said `"There is no foreign transaction fee on Platinum."`. This was **wrong** for the customer's card. Nothing caught it, because nobody was checking meaning.

```mermaid
flowchart LR
  Q["Same question,<br/>five runs"] --> S["Sampling at<br/>temperature above 0"]
  Q --> B["Serving effects:<br/>batching, hardware"]
  Q --> R["Retrieval changes:<br/>index refresh, ties"]
  S --> V["Different wording"]
  B --> V
  R --> W["Different facts"]
  V --> OK["Usually harmless"]
  W --> BAD["Dangerous:<br/>must be caught"]
```

Replace each exact-match test with a **ladder of checks**. Run the cheapest first:

| Check | Example for the fee question | Cost |
|---|---|---|
| Deterministic assertion (a fixed yes/no rule) | The answer contains `3%`. It cites `fee-policy-v7`. | Free |
| Structured output check (fixed data format) | The JSON has `fee_percent: 3.0` | Free |
| Semantic similarity (closeness in meaning) | Similarity to the reference answer is above a set level | Cheap |
| LLM judge with rubric | Groundedness and Relevance on a 1–5 scale | Moderate |
| Human review | Lata's annotators (people who label data) score a sample | Expensive |

Also add **consistency** as a metric. Run each case *n* times. Count how often the key facts agree.

**Worked numbers:**

- Lata runs Kedar's 20 prompts five times each. That is 100 runs.
- The key fact matched the reference in 88 runs. So consistency is 88%.
- But in **3 of the 20 questions**, at least one run gave a different fee.
- All 3 involved cards with different fee schedules (fee lists). This pointed to retrieval, not wording.

> **Watch out!** Lowering `temperature` hides the problem but does not fix the cause. Suppose the retriever sometimes returns the Gold card fee list for a Platinum question. Then a model with no randomness gives the wrong fee every time. Being consistent is good. Being consistently wrong is worse.

> **Interview tip:** say "test properties, not strings". Then give three checks for the same question: one fixed rule, one judged property and one consistency check.

**What great candidates add:**
- Reasoning models handle sampling differently. On Azure, several reasoning models don't accept `temperature` or `top_p`; check the current docs for each model before you rely on a parameter.
- A `seed` parameter (a fixed starting number for randomness), where supported, makes results repeat better. It does not guarantee it. Do not build a test that needs exactly the same bytes.
- Variance (scores changing between runs) matters for **gates**. Say the same build scores 4.05 in one run and 4.18 in the next. A gate at 4.10 will then pass and fail at random. That is Tier 2's flaky-gate problem ([Q23](#llmops-interview-tier2)).
- Variance matters for **gates**: if the same build scores 4.05 one run and 4.18 the next, a gate at 4.10 will flap. That is Tier 2's flaky-gate problem ([Q23](#llmops-interview-tier2)).

**Red flags:**
- "Set temperature to 0 and use exact match."
- "Non-determinism means you cannot test LLMs."
- Running each case once and treating the score as exact.
- Running each case once and treating the score as exact.

**Interviewer follow-up:** *When is exact match still the right test?*

**Answer:** When the output is **meant** to be exact. Examples: a category label, an account ID, a JSON field, or a tool name and its arguments.

FinPulse uses structured outputs for Pulse Agent's tool calls. So `dispute_transaction(transaction_id="...")` is checked exactly. Free-text explanations are checked by properties and judges.

**Interviewer follow-up:** *How many runs per case do you need?*

**Answer:** For a smoke test (a quick basic check), one run per case across many cases is fine. You care about the average. For high-risk topics such as fees and limits, use three to five runs per case.

Cost grows in line with the number of runs. So FinPulse repeats five times only on the 120 fee-and-limit cases, not on all 600.

---

### Q3. What is a golden set, and how would you build one when you have zero labelled data?

> **The idea:** A golden set is your answer key: chosen inputs with known good expectations. Every change is scored against it.

**Short answer:** A golden set is a **versioned, carefully chosen set of inputs with known good expectations**. For each input it has the expected answer or key facts, and the documents that should be found. It also has tags for intent (what the user wants) and risk. You score every change against it.

Build it from three sources:

- **real** production questions, with personal data removed and a fair share of each intent;
- **synthetic** (machine-made) cases that fill gaps;
- **adversarial** (attack) cases that test safety.

Version it like code. Keep a held-out part (hidden from prompt writers). Give it an owner.

**Full answer:**

A golden set is like an **exam paper with its marking guide**. Without it, each release is graded by whoever tries it that day.

**FinPulse, week 2:** there were no labelled test cases at all. Lata estimated that labelling a good set fully by hand would take her annotators months. So she built `pulse-golden-v3` in layers, with the most valuable cases first.

```mermaid
pie showData
  title pulse-golden-v3, 600 cases
  "Real, from production logs" : 400
  "Synthetic, to fill gaps" : 150
  "Adversarial, to probe safety" : 50
```

| Slice | Count | Where it came from | What it catches |
|---|---|---|---|
| **Real** | 400 | Launch-week conversations, personal data removed, balanced by intent (fees, cards, disputes, limits, account access) | What customers really ask, in their words |
| **Synthetic** | 150 | Generated from policy documents, then checked by a person | Rare intents, new products, unusual cases with few users |
| **Adversarial** | 50 | Archana's red team (people who attack the system to test it) | Jailbreaks (breaking the model's rules), injection, requests to waive fees, stealing data |
| **Synthetic** | 150 | Generated from policy documents, then human-reviewed | Rare intents, new products, edge cases with little traffic |
| **Adversarial** | 50 | Archana's red team | Jailbreaks, injection, requests to waive fees, data extraction |

Each case is a record, not just a question:

```json
{
  "id": "pg3-0142",
  "input": "What's the foreign transaction fee on my Platinum card?",
  "context": { "card_product": "platinum" },
  "expected_facts": ["3% of the transaction amount", "applies to non-USD purchases"],
  "gold_doc_ids": ["fee-policy-v7#fx", "platinum-terms#fees"],
  "intent": "fees",
  "risk_tier": "high",
  "source": "real",
  "added_in": "v2",
  "reviewed_by": "annotator-04"
}
```

**How big?** It depends on how exact you need to be.

- The pass rate is 92% on 600 cases.
- The 95% margin of error (the likely range) is 1.96 × √(0.92 × 0.08 / 600).
- That is about **±2.2 percentage points**.

This can catch the 30% drop that FinPulse had later. It cannot detect a 1-point change. That is why the set has 600 cases, not 60.

Slices (groups of cases) also matter. A 2-point change overall can hide a 15-point fall in the 40-case "limits" slice.

> **Watch out!** Never tune your prompt on the whole golden set and then report the score on the same set. Keep a **held-out slice** that the prompt engineers never see. FinPulse holds back 100 cases. If you do not, you are marking your own exam.

> 🔗 **Deep dive:** [Chapter 2 · Golden evaluation datasets and synthetic data](#llmops-golden-datasets) covers splitting into groups, labelling rules and how often to refresh.

> 🔗 **Deep dive:** [Chapter 2 · Golden evaluation datasets and synthetic data](#llmops-golden-datasets) covers stratification, annotation guidelines and refresh cadence.

**What great candidates add:**
- **A list of expected facts is better than one expected answer.** You list facts that must appear and facts that must not. This still works when the wording changes.
- **Gold document IDs** (the correct documents) let the set also test retrieval (Q4 to Q7).
- The set keeps **growing**. New failures from production (thumbs-down, escalations to a human) are added after review. Version every change (`v3` → `v4`). Never compare scores across versions without running the old release again.
- **Gold document IDs** make the set double as a retrieval benchmark (Q4 to Q7).
- The set is **alive**: new failure modes from production (thumbs-down, escalations) get added after review. Version every change (`v3` → `v4`) and never compare scores across versions without re-running the baseline.

**Red flags:**
- "We will generate 10,000 synthetic questions and then we are done."
- No owner, no version, no held-out slice.
- Expected answers copied from the model's own output without review.
- No owner, no version, no held-out slice.
- Golden answers copied from the model's own output without review.

**Interviewer follow-up:** *How do you get real questions into the set without leaking customer data?*

**Answer:**

1. Take samples from logs where private data was already removed when they were written.
2. Run a second detection pass for card numbers, account numbers, names and addresses.
3. A person reviews each case.
4. Replace any identifier that is left with a fake value. Use the same fake value each time, so the case still makes sense.

Store the set in a restricted repository. Record where each case came from. Prashant's team approves the process once, not each case.

**Interviewer follow-up:** *How do you know your golden set is representative?*

**Answer:** Compare its mix of intents with production. FinPulse tags both with the same intent classifier. It checks that each intent's share in the golden set is within a few points of production. It adds extra high-risk intents on purpose.

When production changes, for example after a new product, the gap appears. Then Lata adds cases.

**Interviewer follow-up:** *Who owns the golden set, and why does that matter?*

**Answer:** Lata, the evaluation lead. Not the team that ships the feature. If that team can edit the expected answers, the gate slowly moves to match whatever the release does. Changes to the set need review, like code.

---

## Retrieval metrics

These questions ask how you score document search.

All four retrieval questions use **one worked example**. So you can see how each metric reads the same result list in a different way.

**The query:** *"Will I be charged a late fee if I miss my Platinum card payment?"*

The **relevant documents** are below. Lata's annotators graded them (3 = perfect, 2 = useful, 1 = partly useful, 0 = not relevant):

| Document | Relevance |
|---|---|
| `fee-schedule-2026` §4 (current late-fee policy) | 3 |
| `faq-late-payment-2026` (current FAQ) | 2 |
| `cardholder-agreement` §12 (what "late" means) | 1 |

**What the retriever returned in month 1** (top 5):

| Rank | Document | Relevance |
|---|---|---|
| 1 | `fee-schedule-2025` (**out of date**, replaced) | 0 |
| 2 | `faq-late-payment-2026` | 2 |
| 3 | `rewards-terms` | 0 |
| 4 | `fee-schedule-2026` | 3 |
| 5 | `branch-hours` | 0 |

This is exactly the month-1 crisis from [Chapter 3](#llmops-rag-eval). The old 2025 fee list ranked first. The answer then confidently promised a late-fee waiver (not charging the fee) that no longer existed.

### Q4. What is Recall@K, and what does it miss?

> **The idea:** Recall asks one thing: of all the useful documents, how many did you find? It says nothing about their order or about junk.

**Short answer:** Recall@K is the **share of all relevant documents that appear in the top K** results. Divide the relevant ones in the top K by all relevant ones.

It answers: "did the retriever find what the answer needs?" It ignores the **order** inside the top K. It also ignores **junk** that came with the good documents. So an old document at rank 1 does not lower it at all.

**Full answer:**

Think of a **fishing net**. Recall asks: of all the fish you wanted, how many are in the net? It does not care how much seaweed also came up, or which fish is on top.

**Formula:**

Recall@K = (number of relevant documents in the top K) ÷ (total number of relevant documents)

**Worked:** three documents are relevant (`fee-schedule-2026`, `faq-late-payment-2026`, `cardholder-agreement`). Two of them are in the top 5. So:

Recall@5 = 2 ÷ 3 = **0.67**

Across a golden set you average it over all queries. FinPulse reports mean Recall@5 on the 550 golden cases that are not adversarial. Those have qrels (labels saying which documents are relevant). The 50 adversarial cases do not.

```mermaid
flowchart LR
  subgraph Corpus["All relevant documents: 3"]
    A["fee-schedule-2026"]
    B["faq-late-payment-2026"]
    C["cardholder-agreement"]
  end
  subgraph Top5["Top 5 retrieved"]
    R1["1 · fee-schedule-2025<br/>stale"]
    R2["2 · faq-late-payment-2026"]
    R4["4 · fee-schedule-2026"]
  end
  A --> R4
  B --> R2
  C -.->|"missed"| X["Not retrieved"]
```

**Why it matters most for RAG:** the generator (the model that writes the answer) can only be as good as the documents it gets. If the key fact is not in the top K, no prompt can fix the answer. You will see a hallucination or a refusal.

So Recall@K is usually the **first** retrieval metric you gate on. K should match the number of chunks you really send to the model. If the prompt only gets the top 5, measuring Recall@50 is measuring the wrong thing.

**What it misses:**
- **Order.** Recall@5 is the same if `fee-schedule-2026` is at rank 1 or rank 4.
- **Noise** (unwanted results). Recall cannot see the old `fee-schedule-2025` at rank 1, and that document broke the answer.
- **Unknown relevant documents.** Recall needs the total number of relevant documents. If annotators missed one, recall looks better than it is.

> 🔗 **Deep dive:** [Chapter 3 · Evaluating RAG: the RAG triad and retrieval metrics](#llmops-rag-eval). To *improve* recall with hybrid search (keyword and meaning search together) and reranking, see the RAG track's [hybrid search and reranking chapter](#rag-hybrid-rerank).
- **Noise.** The stale `fee-schedule-2025` at rank 1 is invisible to recall, and it's what broke the answer.
- **Unknown relevant documents.** Recall needs to know the total number of relevant documents. If annotators missed one, recall looks better than it is.

> 🔗 **Deep dive:** [Chapter 3 · Evaluating RAG: the RAG triad and retrieval metrics](#llmops-rag-eval). For how to *improve* recall with hybrid search and reranking, see the RAG track's [hybrid search and reranking chapter](#rag-hybrid-rerank).

**What great candidates add:**
- RAGAS (an evaluation library) has a related metric judged by an LLM, **Context Recall**. It checks if each claim in the expected answer is supported by the retrieved text. It needs no gold document IDs. This helps when you only have expected answers.
- In Foundry, the **Document Retrieval** evaluator computes ranking metrics against labelled documents (check the current docs for its exact metric list). The **Retrieval** evaluator is an LLM-judged score of how relevant the retrieved text is. Know which one you mean.
- Recall by chunk and by document are different. Say `fee-schedule-2026` has 12 chunks and only §4 on late payment matters. Then label at chunk level.
- In Foundry, the **Document Retrieval** evaluator computes ranking metrics against labelled documents (check the current docs for its exact metric list). The **Retrieval** evaluator is an LLM-judged score of how relevant the retrieved context is. Know which one you mean.
- Chunk-level vs document-level recall differ. If `fee-schedule-2026` has 12 chunks and only §4 on late payment matters, label at chunk level.

**Red flags:**
- "Recall was 1.0, so retrieval is fine" when K is larger than what the prompt receives.
- Not knowing that recall ignores ranking.

**Interviewer follow-up:** *Recall@5 is 0.95 but answers are still wrong. Where do you look?*

**Answer:** Look at what recall cannot see: ranking and noise.

- Check Precision@5 and MRR for junk and order.
- Check whether a conflicting document, such as the old `fee-schedule-2025`, sits above the right one.
- Then check the generator. With the right text present, is the answer grounded in it?

High recall with wrong answers usually means noise or a generation problem. It is not a retrieval miss.

**Interviewer follow-up:** *How would you raise Recall@5 without changing the retriever?*

**Answer:** Fix the data.

- FinPulse's real fix for the fee question was to mark `fee-schedule-2025` as replaced and filter it out at query time. This moved the right document up and freed one place.
- Better chunking also raises chunk-level recall. For example, keep the late-fee table with its heading.
- Query rewriting (changing the question's words before search) helps when customers use words that the documents do not.

---

### Q5. What is Precision@K, and when does it matter more than recall?

> **The idea:** Precision asks how much of what you fetched is useful. It matters when noise can mislead the model or cost money.

**Short answer:** Precision@K is the **share of the top K results that are relevant**. Divide the relevant ones in the top K by K. It answers: "how much junk did we give the model?"

It matters most when noise is dangerous:

- wrong or conflicting chunks can mislead the generator;
- you pay for every token of text you send;
- the context window (how much text the model can read at once) is small.

Like recall, it ignores order inside the top K.

**Full answer:**

Think of the net again. Precision is **the share of the net that is fish, not seaweed**. A huge net catches every fish and a lot of seaweed. A tiny net catches mostly fish but misses some.

**Formula:**

Precision@K = (number of relevant documents in the top K) ÷ K

**Worked:** two of the top 5 are relevant (`faq-late-payment-2026` at rank 2 and `fee-schedule-2026` at rank 4).

Precision@5 = 2 ÷ 5 = **0.40**

So 60% of the text FinPulse sent to the model was noise. One piece of that noise, the old `fee-schedule-2025`, said the opposite of the right answer.

**The trade-off with K:**

| K | Relevant in top K | Recall@K | Precision@K |
|---|---|---|---|
| 1 | 0 | 0.00 | 0.00 |
| 2 | 1 | 0.33 | 0.50 |
| 4 | 2 | 0.67 | 0.50 |
| 5 | 2 | 0.67 | 0.40 |
| 10 | 3 (`cardholder-agreement` at rank 8) | 1.00 | 0.30 |

A bigger K gives more recall and less precision. Sending 10 chunks would give the model every relevant document. It would also give seven irrelevant ones, more tokens to pay for, and more chances to get confused.

```mermaid
quadrantChart
  title Retrieval settings, recall vs precision
  x-axis Low recall --> High recall
  y-axis Low precision --> High precision
  quadrant-1 Target
  quadrant-2 Too narrow
  quadrant-3 Broken
  quadrant-4 Noisy and costly
  Month 1 top 5: [0.55, 0.30]
  Top 10 no filter: [0.90, 0.22]
  Top 2: [0.30, 0.50]
  Hybrid plus reranker top 5: [0.85, 0.72]
```

**When precision matters more than recall:**
- **Documents conflict.** Old policies, product types (Gold vs Platinum), differences between regions. One wrong chunk can win over a right one.
- **Cost and latency** (delay). Every extra chunk adds input tokens to every request. Longer prompts make the first word of the answer arrive later.
- **Compliance answers** (answers that rules apply to). For fee and limit questions, FinPulse prefers to say "I'm not sure, here's the policy page" than answer from mixed text.
- **Cost and latency.** Every extra chunk is input tokens on every request, and longer prompts raise time to first token.
- **Compliance answers.** For fee and limit questions, FinPulse would rather say "I'm not sure, here's the policy page" than answer from a mixed bag.

**When recall matters more:** questions with several parts that need several documents, and summaries of many sources. A missing document means a missing part of the answer.

**What great candidates add:**
- RAGAS **Context Precision** is judged by an LLM and also looks at rank. It rewards relevant chunks that appear **higher** in the list. So it is more like an average of precision at each rank than plain Precision@K.
- A **reranker** is the usual way to raise precision without losing recall: get 50, rerank them, keep 5.
- Precision depends on how strict "relevant" is. Write the labelling rule down. If not, two annotators will get different precision for the same list.
- A **reranker** is the usual tool for raising precision without losing recall: retrieve 50, rerank, keep 5.
- Precision depends on how strict "relevant" is. Write the annotation guideline down, or two annotators will produce different precision for the same list.

**Red flags:**
- "More context is always better. The model will work it out."
- Reporting precision without saying what K is.

**Interviewer follow-up:** *Your precision is low but answers are fine. Do you care?*

**Answer:** Yes, for two reasons.

- **Cost:** FinPulse was paying for three junk chunks on every request.
- **Risk:** today's model ignores the noise. An upgraded model might not. This is exactly the kind of silent drop in quality that hit FinPulse in month 4.

Low precision is a hidden risk, even when the main metric looks fine.

**Interviewer follow-up:** *How do you measure precision when you don't have gold document labels?*

**Answer:** Use an LLM to score the relevance of each retrieved chunk, on a sample. You can use RAGAS Context Precision or the Foundry **Retrieval** evaluator. First compare it with a few hundred human labels. Then you know how often the judge's "relevant" matches Lata's annotators.

---

### Q6. What is MRR, and when is it the right retrieval metric?

> **The idea:** MRR asks how high the first useful result is. It fits cases where one good document is enough.

**Short answer:** MRR means **Mean Reciprocal Rank**. For each query, take **1 ÷ (rank of the first relevant result)**. Use 0 if nothing relevant comes back. Then average over all queries.

It answers: "how high is the first good result?" It is the right metric when one good document is enough. Examples: looking up one fact, or a box that shows one best answer. It ignores everything after the first relevant result. So it cannot tell you if the second and third needed documents were found.

**Full answer:**

MRR asks: **"how far down did I have to scroll?"** If the first useful link is at the top, you score 1. Second place scores a half. Fourth scores a quarter. Nothing useful scores zero.

**Formula:**

RR(q) = 1 ÷ rank of the first relevant result (0 if none)

MRR = average of RR(q) over all queries

**Worked for one query:** the first relevant document for the fee question is `faq-late-payment-2026` at rank 2, so RR = 1 ÷ 2 = **0.5**.

**Worked over four golden-set queries:**

| Query | First relevant rank | Reciprocal rank |
|---|---|---|
| Late fee on Platinum | 2 | 0.50 |
| Foreign transaction fee | 1 | 1.00 |
| Balance transfer fee | none in top 5 | 0.00 |
| Cash advance fee | 4 | 0.25 |
| **MRR** | | **(0.50 + 1.00 + 0.00 + 0.25) ÷ 4 = 0.4375** |

```mermaid
flowchart LR
  Q1["Query 1<br/>first hit rank 2"] --> S1["0.50"]
  Q2["Query 2<br/>first hit rank 1"] --> S2["1.00"]
  Q3["Query 3<br/>no hit"] --> S3["0.00"]
  Q4["Query 4<br/>first hit rank 4"] --> S4["0.25"]
  S1 --> M["MRR = 0.4375"]
  S2 --> M
  S3 --> M
  S4 --> M
```

Notice how uneven the steps are. Moving a result from rank 2 to rank 1 adds 0.5. Moving it from rank 5 to rank 4 adds only 0.05. MRR mostly rewards getting the **top** result right. That is what users of a search box care about.

**Why MRR misled FinPulse:** the fee question scored 0.5 because `faq-late-payment-2026` was at rank 2. But the **old** policy at rank 1 was the problem. The answer also needed `fee-schedule-2026`. MRR said the result was fair. The customer got the wrong answer about the fee.

**What great candidates add:**
- MRR fits **yes/no** relevance and tasks with **one answer**. When relevance has grades and you need several documents, NDCG (Q7) is better.
- Low MRR with high Recall@K means "we find it, but too low". That points to ranking (a reranker, or better hybrid weights), not to the index.
- Report the **zero rate** next to MRR. It is the share of queries with no relevant result at all. FinPulse's zero rate on the "disputes" slice was 18% in month 1. That mattered more than the average.
- A low MRR with high Recall@K means "we find it, but too low", which points at ranking (a reranker, better hybrid weighting), not at the index.
- Report the **zero rate**, the share of queries with no relevant result at all, alongside MRR. FinPulse's zero rate on the "disputes" slice was 18% in month 1, which mattered more than the average.

**Red flags:**
- Using MRR for questions that need several documents.
- Not knowing that "no relevant result" scores 0. It is not left out of the average.
- Not knowing that "no relevant result" scores 0 rather than being dropped from the average.

**Interviewer follow-up:** *Two retrievers have the same MRR. How do you choose?*

**Answer:** Look at what MRR hides:

- Recall@K for the documents after the first;
- NDCG for order with grades;
- the zero rate;
- results for each slice.

Then look at cost and latency. Two retrievers can have the same MRR in different ways. One is always second-best. The other is either perfect or finds nothing. For a fee assistant, the steady one is safer.

**Interviewer follow-up:** *Does MRR care about the stale document at rank 1?*

**Answer:** Only indirectly. It pushed the first relevant result to rank 2 and halved the score. MRR does not know that the old document **says the opposite** of the right answer. So FinPulse added a "conflicting document in context" check. It is a fixed rule that looks for replaced document IDs in the retrieved set.

---

### Q7. What is NDCG, and why use it instead of MRR or precision?

> **The idea:** NDCG scores the whole order of results. Very useful documents near the top earn the most.

**Short answer:** NDCG means **Normalised Discounted Cumulative Gain**. It scores a ranked list using **graded** relevance and a **position discount** (lower places count for less).

- Each result's gain (its relevance value) is divided by log₂(rank + 1). So good documents count more near the top.
- Add these up to get DCG.
- Divide DCG by the DCG of the perfect order (IDCG). The result is between 0 and 1.

Use it when relevance has levels ("perfect", "useful", "partly useful") and the order of several results matters. That is most RAG retrieval.

**Full answer:**

NDCG is like **marking a list of job candidates**. You get more points for putting the best one first, and fewer for putting them fourth. Your list is compared with the best possible list, not with a fixed score.

**Formulas** (linear gain version):

DCG@K = Σ from i = 1 to K of rel_i ÷ log₂(i + 1)

NDCG@K = DCG@K ÷ IDCG@K, where IDCG@K is the DCG of the ideal ordering

**Worked, month 1:**

| Rank i | Document | rel_i | log₂(i + 1) | Gain |
|---|---|---|---|---|
| 1 | `fee-schedule-2025` | 0 | 1.000 | 0.000 |
| 2 | `faq-late-payment-2026` | 2 | 1.585 | 1.262 |
| 3 | `rewards-terms` | 0 | 2.000 | 0.000 |
| 4 | `fee-schedule-2026` | 3 | 2.322 | 1.292 |
| 5 | `branch-hours` | 0 | 2.585 | 0.000 |
| | | | **DCG@5** | **2.554** |

**Ideal ordering:** `fee-schedule-2026` (3), `faq-late-payment-2026` (2), `cardholder-agreement` (1), then nothing:

IDCG@5 = 3 ÷ 1 + 2 ÷ 1.585 + 1 ÷ 2 = 3 + 1.262 + 0.5 = **4.762**

NDCG@5 = 2.554 ÷ 4.762 = **0.536**

**After the fix**, the list became `fee-schedule-2026` (3), `faq-late-payment-2026` (2), `cardholder-agreement` (1), then two irrelevant results. The fix had three parts:

- replaced documents were filtered out;
- a reranker was tuned on the new labels;
- policy questions got a bigger context budget (more text sent to the model).

This is the ideal order:

DCG@5 = 3 + 1.262 + 0.5 + 0 + 0 = 4.762, so NDCG@5 = 4.762 ÷ 4.762 = **1.000**

```mermaid
flowchart TB
  subgraph Before["Month 1, NDCG@5 = 0.536"]
    B1["1 · 2025 schedule, stale, gain 0"] --> B2["2 · FAQ, gain 1.26"] --> B3["3 · rewards terms, gain 0"] --> B4["4 · 2026 schedule, gain 1.29"] --> B5["5 · branch hours, gain 0"]
  end
  subgraph After["After fix, NDCG@5 = 1.000"]
    A1["1 · 2026 schedule, gain 3.00"] --> A2["2 · FAQ, gain 1.26"] --> A3["3 · agreement, gain 0.50"] --> A4["4 · other, gain 0"] --> A5["5 · other, gain 0"]
  end
```

**Comparing all four metrics on the same list:**

| Metric | Month 1 | After fix | What it noticed |
|---|---|---|---|
| Recall@5 | 0.67 | 1.00 | `cardholder-agreement` now found |
| Precision@5 | 0.40 | 0.60 | Less junk |
| Reciprocal rank | 0.50 | 1.00 | Best document now first |
| NDCG@5 | 0.536 | 1.000 | Order **and** grade both ideal |

None of them noticed that the rank-1 document in month 1 was **actively wrong**. Relevance 0 means "not useful". It does not mean "harmful". Every ranking metric has this limit. That is why Q8 adds checks on the answer side.

**What great candidates add:**
- There is also an **exponential gain** version, (2^rel − 1) ÷ log₂(i + 1). It rewards highly relevant documents more. On the month-1 list it gives 0.522 instead of 0.536. Say which one you use. Do not compare numbers from one with numbers from the other.
- NDCG needs **graded labels**. These cost more to collect than yes/no labels. Lata's guideline explains each grade with examples so annotators agree.
- NDCG is scaled **per query**. A query with one relevant document and one with ten use the same 0–1 scale. This is good for averages. But it can hide that some queries are hard.
- NDCG needs **graded labels**, which cost more to collect than binary ones. Lata's guideline defines each grade with examples so annotators agree.
- NDCG is normalised **per query**, so a query with one relevant document and one with ten are on the same 0–1 scale. That's good for averaging, but it can hide that hard queries are hard.

**Red flags:**
- "NDCG is just accuracy for search."
- Computing IDCG from only the retrieved documents, not all relevant ones. This makes the score too high.
- Computing IDCG from only the retrieved documents instead of all relevant ones, which inflates the score.

**Interviewer follow-up:** *Why the logarithm?*

**Answer:** The log lowers the value gently, which matches how people read lists. The step from rank 1 to rank 2 matters a lot. The step from rank 9 to rank 10 hardly matters.

For RAG the same idea roughly holds. Models tend to use text near the start and end of a long context better than text in the middle. The log is a custom from Järvelin and Kekäläinen's 2002 paper. It is not a law.

**Interviewer follow-up:** *Would you gate a release on NDCG?*

**Answer:**

- **On a retrieval change, yes.** FinPulse compares with the current baseline (the live version's scores). Mean NDCG@5 and Recall@5 on the golden set must not drop by more than a set limit.
- **On a prompt-only change, no.** Retrieval did not change. So the generation metrics are what matter.

---

## Generation quality and evaluation modes

These questions ask how you judge the written answer, before and after release.

### Q8. What is the RAG triad?

> **The idea:** A RAG answer links a question, retrieved text and a reply. The triad checks each of the three links.

**Short answer:** The RAG triad is three checks. Together they cover the whole path from question to answer:

- **context relevance:** did retrieval bring back text that is relevant to the question?
- **groundedness:** is every claim in the answer supported by that text?
- **answer relevance:** does the answer really address the question?

Each one finds a different failure: bad retrieval, invented facts, or a true but useless answer. You need all three, because one can be perfect while another fails.

**Full answer:**

Think of a student in an open-book exam. Did they open the **right pages**? Did they **write only what the pages say**? Did they **answer the question asked**? These are three ways to fail, with three different fixes.

```mermaid
flowchart LR
  Q["Question"] -->|"1 · Context relevance<br/>is the context about the question?"| C["Retrieved context"]
  C -->|"2 · Groundedness<br/>is the answer supported by the context?"| A["Answer"]
  A -->|"3 · Answer relevance<br/>does it address the question?"| Q
```

| Leg | Question it asks | Failure it catches | Foundry evaluator | RAGAS metric |
|---|---|---|---|---|
| **Context relevance** | Is the retrieved text relevant to the query? | The retriever brought back the wrong documents | Retrieval | Context Precision (rank-aware). Context Recall needs a reference |
| **Groundedness** | Is the answer supported by the context? | The model invented facts | Groundedness, Groundedness Pro (preview) | Faithfulness |
| **Answer relevance** | Does the answer address the question? | True but off-topic, avoiding the question, or incomplete | Relevance. Response Completeness (preview) checks completeness against a reference | Response Relevancy (formerly "answer relevancy") |

**FinPulse, month 1:** the old fee policy was retrieved and the answer was confidently wrong. The team could not tell if the retriever or the generator had failed. The triad showed it in minutes:

| Leg | Score on the failing case | Reading |
|---|---|---|
| Context relevance | Medium: the old policy **is** about fees | Retrieval returned a document that looked relevant but was replaced |
| Groundedness | 5 / 5 | The model correctly repeated what the old policy said |
| Answer relevance | 5 / 5 | It answered exactly the question asked |
| Groundedness | 5 / 5 | The model faithfully repeated what the stale policy said |
| Answer relevance | 5 / 5 | It answered exactly the question asked |

So the generator did its job perfectly, using the wrong evidence. The fix belonged in the knowledge base and retriever: mark old versions as replaced and filter them out. It did not belong in the prompt. Without the triad, the team wanted to "tell the model to be more careful". That would have changed nothing.

```mermaid
flowchart TB
  S["Answer is wrong"] --> R{"Context relevance<br/>low?"}
  R -->|"yes"| FR["Fix retrieval:<br/>index, chunking, filters, reranker"]
  R -->|"no"| G{"Groundedness<br/>low?"}
  G -->|"yes"| FG["Fix generation:<br/>prompt, model, citation rules"]
  G -->|"no"| AR{"Answer relevance<br/>low?"}
  AR -->|"yes"| FA["Fix prompt or intent handling"]
  AR -->|"no"| K["Knowledge itself is wrong<br/>or stale: fix the source"]
```

Most teams forget the last branch. **All three checks can pass while the answer is wrong.** This happens if the source document is wrong or out of date. So FinPulse also runs a small set of **reference-answer** checks against Lata's expected facts.

> 🔗 **Deep dive:** [Chapter 3 · Evaluating RAG](#llmops-rag-eval) works through the triad from start to end with code. The Azure AI Playbook's [groundedness detection section](#azure-production/h-groundedness-detection-a-second-opinion-after-the-model) shows the version that runs live.

> 🔗 **Deep dive:** [Chapter 3 · Evaluating RAG](#llmops-rag-eval) works the triad end to end with code. The Azure AI Playbook's [groundedness detection section](#azure-production/h-groundedness-detection-a-second-opinion-after-the-model) shows the runtime version.

**What great candidates add:**
- The name "triad" comes from TruLens (TruEra). Foundry and RAGAS cover the same three checks with different names. Match the names. Do not argue about them.
- The triad is **reference-free** (needs no expected answer). It needs only the question, the context and the answer. So it works on samples of **production** traffic, where there is no expected answer.
- It helps you find the fault. It is not a full definition of quality. Tone, safety, policy rules and completeness need their own checks.
- The triad is **reference-free**: it needs the question, the context and the answer, but no gold answer. That's why it works on sampled **production** traffic, where no gold answer exists.
- It's a diagnostic, not a full quality definition. Tone, safety, policy compliance and completeness need their own checks.

**Red flags:**
- Treating groundedness as "accuracy".
- Running only one check and calling it RAG evaluation.
- Running only one leg and calling it RAG evaluation.

**Interviewer follow-up:** *Which leg would you gate a release on first?*

**Answer:** Groundedness. For a fintech, invented fees or limits are the most costly failure. FinPulse's gate is Groundedness mean ≥ 4.0 out of 5, with at least 90% of cases at 4 or above, plus Relevance ≥ 4.0.

But groundedness alone is dangerous. An assistant that refuses everything is perfectly grounded. That is Tier 2's [98% groundedness puzzle](#llmops-interview-tier2).

**Interviewer follow-up:** *Can the same LLM judge all three legs?*

**Answer:** Yes, with three separate prompts and rubrics, each scored on its own. Do not ask one prompt for all three scores at once. The scores then affect each other.

Also check each one against humans separately. A judge can agree well with annotators on relevance and badly on groundedness.

---

### Q9. What's the difference between groundedness and relevance? Give an example where one is high and the other low.

> **The idea:** Groundedness compares the answer with the source text. Relevance compares the answer with the question. One can be high while the other is low.

**Short answer:**

- **Groundedness** asks: is every claim in the answer supported by the retrieved text? It compares the **answer to the context**.
- **Relevance** asks: does the answer address the user's question? It compares the **answer to the question**.

An answer can be fully grounded and useless: "Our fee schedule is reviewed annually", copied word for word from the policy. An answer can be fully relevant and invented: "The Platinum FX (foreign exchange) fee is 0%", with nothing in the text to support it.

**Full answer:**

Groundedness is the **fact-checker**: did you make anything up? Relevance is the **editor**: did you write what was asked for? A journalist can quote sources correctly but write about the wrong story. That passes the fact-check and fails the editor.

```mermaid
quadrantChart
  title Groundedness vs relevance, four FinPulse answers
  x-axis Low groundedness --> High groundedness
  y-axis Low relevance --> High relevance
  quadrant-1 Ship it
  quadrant-2 Confident hallucination
  quadrant-3 Wrong on both
  quadrant-4 Accurate but useless
  Correct FX fee with citation: [0.92, 0.90]
  Invented 0 percent fee: [0.10, 0.88]
  Quote about annual reviews: [0.95, 0.15]
  Off-topic guess: [0.15, 0.12]
```

| Answer to "What's the FX fee on my Platinum card?" | Groundedness | Relevance | Why |
|---|---|---|---|
| "3% of the purchase amount on non-USD purchases [fee-policy-v7]." | 5 | 5 | Supported and answers the question |
| "Platinum cards have no foreign transaction fee." | 1 | 5 | Answers the question, but nothing in context says so |
| "Our fee schedule is reviewed annually by the pricing committee." | 5 | 1 | Copied from the text, does not answer |
| "I'm not able to find that. Please contact support." | 5 | 2 | It claims nothing, so nothing is unsupported. But it did not help |
| "I'm not able to find that. Please contact support." | 5 | 2 | Nothing claimed, so nothing ungrounded; but it didn't help |

The last row matters most in real use. **A refusal is perfectly grounded.** An assistant tuned only for groundedness learns to say less and less. The groundedness score goes up while users get annoyed.

FinPulse saw exactly this in month 2. A prompt edit told the model to "only answer when the context fully supports every detail". Groundedness rose from 4.3 to 4.7. Relevance fell from 4.2 to 3.4. Sunil's team saw complaints double.

**How each is scored:**
- **Groundedness:** split the answer into claims. Check each against the context. Score the share that is supported. The Foundry Groundedness evaluator uses an LLM judge on a 1–5 scale. Groundedness Pro (preview) is a stricter version; check the current docs for how it scores. RAGAS **Faithfulness** is the share of claims supported, from 0 to 1.
- **Relevance:** judge if the answer addresses what the question asks. The Foundry Relevance evaluator scores 1–5. RAGAS **Response Relevancy** writes questions from the answer. It compares them with the original question using embeddings.
- **Relevance:** judge whether the answer addresses the question's intent. The Foundry Relevance evaluator scores 1–5; RAGAS **Response Relevancy** generates questions from the answer and compares them to the original question with embeddings.

> **Watch out!** Groundedness checks the answer against **the retrieved text**, not against the truth. If the text is out of date, a fully grounded answer is still wrong. That is the month-1 fee incident again.

**What great candidates add:**
- Track the **abstention rate** (how often it says "I can't find that") next to both metrics. If abstention and groundedness rise together, the prompt is too careful.
- Content Safety's groundedness **detection** API is still preview and retires on 2027-04-30. So do not build a long-term live dependency on it without a plan. The Foundry evaluator is a separate thing.
- Groundedness needs the **exact** text the model saw. Log the retrieved chunk IDs on every trace. If not, you cannot score production answers later.
- Content Safety's groundedness **detection** API is still preview and retires on 2027-04-30, so don't build a long-lived runtime dependency on it without a plan. The Foundry evaluator is a separate thing.
- Groundedness needs the **exact** context the model saw. Log the retrieved chunk IDs on every trace, or you can't score production answers later.

**Red flags:**
- "Groundedness means the answer is correct."
- Using one combined "quality" score that mixes the two.
- Using one combined "quality" score that blends the two.

**Interviewer follow-up:** *How would you stop the over-cautious prompt problem from shipping again?*

**Answer:** Gate on both metrics together. Add the abstention rate as a guard metric (a number that must not get worse). FinPulse's release gate now fails in two cases, even if groundedness improves:

- Relevance drops below 4.0; **or**
- the abstention rate on golden cases that can be answered rises by more than 3 points against the baseline.

**Interviewer follow-up:** *What about an answer that's grounded in the user's own message rather than the documents?*

**Answer:** Decide this in the rubric. "You said you were charged $45; the policy says the fee is 3%" is fine, because the $45 comes from the user.

FinPulse gives the chat history to the groundedness judge as part of the allowed context. The rubric says claims may be supported by the documents **or** by facts the user stated. They may never come from the model's own general knowledge.

---

### Q10. What's the difference between offline and online evaluation, and why do you need both?

> **The idea:** Offline tests block bad changes before release. Online tests show what real users meet after release.

**Short answer:**

- **Offline** evaluation runs a fixed dataset (the golden set) through a new version **before** release. You can compare versions fairly and block bad changes.
- **Online** evaluation scores **real production traffic** after release, usually a sample. It uses reference-free metrics, user feedback and business numbers.

Offline is controlled but cannot see what users will ask tomorrow. Online is real but noisy, and it comes after users are affected. Use offline to block bad releases. Use online to find new problems.

**Full answer:**

Offline is a **driving test on a practice track**: the same route for every driver. Online is **watching how people drive on real roads**: less tidy, but that is where accidents happen.

```mermaid
flowchart LR
  subgraph Off["Offline, before release"]
    GS["pulse-golden-v3<br/>600 cases"] --> RUN["Run candidate"] --> EV["Evaluators:<br/>triad, safety, facts"] --> GATE{"Gate passes?"}
  end
  subgraph On["Online, after release"]
    PROD["Production traffic"] --> SAMP["Sample 2 percent"] --> JUDGE["Reference-free<br/>evaluators"] --> DASH["Dashboards<br/>and alerts"]
    PROD --> FB["Thumbs, escalations,<br/>resolution"]
  end
  GATE -->|"yes"| PROD
  DASH --> NEW["New failure cases"]
  FB --> NEW
  NEW -->|"reviewed by Lata"| GS
```

| | Offline | Online |
|---|---|---|
| **Data** | Golden set, fixed and versioned | Real traffic, always changing |
| **References** | Expected facts and gold documents available | Usually none: reference-free metrics only |
| **Purpose** | Compare versions, gate releases | Detect drift, new intents, real-world failures |
| **When** | On every change, in CI/CD | Continuously or on a schedule |
| **Signals** | Evaluator scores | Evaluator scores on a sample, thumbs, escalations, resolution, latency, cost |
| **Weakness** | Can't see tomorrow's questions | Users are already affected; noisy; privacy constraints |

**FinPulse before and after:**

- At launch, there was neither.
- By month 5, offline evaluation ran on every pull request and every model change.
- Online evaluation graded about 400 sampled Pulse Assist turns (one question and answer) a day in `finpulse-prod`.

Online evaluation caught what offline could not. After the Pulse Travel Card launched, about a fifth of questions were about travel. The golden set had never seen these. The retriever found weak matches for them.

- Retrieval-score PSI (a number that shows how much a mix has shifted) was 0.18. Topic PSI was 0.53.
- The thumbs-down rate on travel answers rose from 4% to 11%.
- Golden-set scores did not move.

**On Azure:** Foundry supports both.

- Offline runs use the `azure-ai-evaluation` SDK (code library) on your machine, or cloud evaluations through the Foundry SDK with `builtin.*` evaluator IDs.
- Monitoring after release in Foundry lists **continuous evaluation** of sampled production traffic, **scheduled evaluation**, **scheduled red teaming** and Azure Monitor alerts.
- Tracing uses OpenTelemetry (a common standard for traces) and is stored in Application Insights (`appi-finpulse`).

> **Watch out!** Do not run an LLM judge **on every live request while the user waits**. This is a classic mistake. It doubles delay and cost and gives the user nothing. Online evaluation runs afterwards, in the background, on a sample. Live guardrails that must block things (Q16) are a different, cheaper thing.

> 🔗 **Deep dive:** [Chapter 7 · Production telemetry, tracing and drift detection](#llmops-telemetry) covers online evaluation and sampling. [Chapter 6 · Continuous evaluation in CI/CD](#llmops-cicd-gates) covers the offline gate.

> 🔗 **Deep dive:** [Chapter 7 · Production telemetry, tracing and drift detection](#llmops-telemetry) covers online evaluation and sampling. [Chapter 6 · Continuous evaluation in CI/CD](#llmops-cicd-gates) covers the offline gate.

**What great candidates add:**
- Online evaluation **feeds** offline evaluation. Failures found online are reviewed and become golden cases. This loop is called the feedback flywheel.
- Evaluations in the Foundry agent playground are on by default and you pay for them. Know what is running and what it costs.
- Online metrics need the same **evaluator versions** as offline. If not, you cannot compare the two numbers.
- Agent-playground evaluations in Foundry are on by default and billed. Know what's running and what it costs.
- Online metrics need the same **evaluator versions** as offline, or you can't compare the two numbers.

**Red flags:**
- "We will just watch thumbs-down."
- "Offline passed, so production is fine."
- Judging every live request while the user waits.
- "Offline passed, so production is fine."
- Judging every live request synchronously.

**Interviewer follow-up:** *Thumbs-down feedback is rare and biased. Why use it at all?*

**Answer:** It is the only signal that comes straight from the user. It also points to cases worth reading.

FinPulse gets direct feedback on about 3% of conversations, mostly from angry users. So it is used as a **pointer**, not a metric. Thumbs-down conversations are picked for evaluation much more often than normal ones. The reviewed ones go into the golden set. In month 5 it was ignored, and that threw away free labels.

**Interviewer follow-up:** *Can online evaluation replace the golden set?*

**Answer:** No. Online traffic changes every day. So two versions are never scored on the same inputs. And you only learn after users are affected. You need a fixed exam to compare versions fairly. Online evaluation tells you what to add to that exam.

---

## Shipping changes safely

These questions cover prompt versions, release gates and response speed.

### Q11. How do you version prompts, and what goes in a prompt registry?

> **The idea:** A prompt changes behaviour just as code does. So give it a version that never changes, and test it before release.

**Short answer:**

- Treat prompts as **code**. Keep them in source control as templates, not as text inside the program.
- Give each one a version that never changes.
- Release it through the same pipeline and eval gate as any other change.

A **prompt registry** (a list of all prompt versions) records for each version:

- the template and its variables;
- the model deployment and parameters it was tested with;
- eval results, owner and approval;
- status: draft, candidate, production or retired.

Every production trace carries the prompt version. So you can link any answer to exactly what made it, and roll back in minutes.

**Full answer:**

A prompt is like a **recipe card in a restaurant kitchen**. If cooks write changes on the card during service, nobody knows why Tuesday's soup tasted different. So give the card a version. Test the change first. Write the version on every order.

**FinPulse, month 4:**

- A one-line prompt edit ("be concise") was merged into a text value in the app's Python code.
- There was no eval gate and no registry.
- It made answers shorter. It also removed the fee warnings that compliance required.
- Nobody could say which prompt was live on which day.

This, plus the model upgrade in the same month, is why Chapter 6 exists.

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Candidate: pull request opened
  Candidate --> Draft: eval gate fails
  Candidate --> Production: gate passes and owner approves
  Production --> Retired: replaced by newer version
  Production --> Candidate: rollback target re-tested
  Retired --> [*]
```

**What a registry entry holds:**

| Field | Example |
|---|---|
| ID and version | `pulse-assist@3.5.0`, parent `3.4.1`: one unchangeable bundle holding the prompt and everything else that can change an answer |
| Template | Stored in Git under `ai-config/pulse-assist/`, with named variables such as `{customer_tier}` and `{retrieved_context}` |
| Pinned with it | Model deployment and exact model version (auto-upgrade off), generation settings, tool schemas, retrieval config, guardrail config |
| Eval results | Golden set `pulse-golden-v3`: Groundedness 4.31, pass rate 93.5%, Relevance 4.42, safety defects 0 |
| Owner and approver | Kedar (author), Lata (eval sign-off), Vasudha and Prashant (release approval) |
| Status | `prod` alias (a name that points to the live version), after shadow and a 9-day canary. `3.4.1` kept for rollback |
| Change note | "Move chat model from GPT-5.6 to GPT-6.2 on the Responses API" |

**Versioning rules FinPulse adopted:**
- **Version numbers with meaning.** Major: changes the output rules (format, tools, refusals). Minor: changes behaviour (new instruction, new few-shot example). Patch: wording only, with no change in behaviour expected.
- **Versions never change.** You never edit 3.4.1. You publish 3.4.2.
- **One list ties them together.** Prompt + model version + retrieval config + guardrail config = one bundle version. Every span (one step in a trace) carries it as `pulse.config.version`.
- **Same gate for every change.** A "tiny wording change" runs the same golden set as a new feature.
- **Immutable versions.** You never edit 3.4.1. You publish 3.4.2.
- **The bundle manifest binds them.** Prompt + model version + retrieval config + guardrail config = one bundle version, which every span carries as `pulse.config.version`.
- **Same gate for every change.** A "tiny wording change" runs the same golden set as a new feature.

```yaml
# ai-config/pulse-assist/manifest.yaml (shape only)
name: pulse-assist
version: 3.5.0
parent: 3.4.1
model:
  deployment: chat-g62sol-01
  model_version: "<pinned version>"
prompts:
  system: prompts/system.md
  fewshot: prompts/fewshot.jsonl
retrieval:
  index_alias: fees-and-policies-prod
evaluation:
  suite: pulse-golden-v3
  judge_config: judge-v4
```

> 🔗 **Deep dive:** the Azure AI Playbook covers the basics in [version your prompts like code](#azure-prompt-engineering/h-version-your-prompts-like-code). [Chapter 6 · Continuous evaluation in CI/CD, versioning and safe rollouts](#llmops-cicd-gates) builds the full registry and gate.

**What great candidates add:**
- Prompts use **few-shot examples**, which are data. Version them too. Check that they do not repeat golden-set cases (Q15).
- Keep prompts outside the built application, so you can roll back a prompt without deploying code again. But do **not** keep them outside the release process. Editing live in production is how month 4 happened.
- Several products can store prompts for you. The rules matter more than the tool: unchangeable versions, linked eval results, approvals and trace IDs.
- Keep prompts out of the application binary so you can roll back a prompt without redeploying code, but **not** out of the release process. "Hot-editable in production" is how month 4 happened.
- Several products can store prompts for you. The tool matters less than the rules: immutable versions, linked eval results, approvals and trace IDs.

**Red flags:**
- Prompts written as text inside the code, in many places.
- "It is just a wording change, it does not need testing."
- No record of which prompt version produced an answer.
- "It's just a wording change, it doesn't need testing."
- No record of which prompt version produced a given answer.

**Interviewer follow-up:** *How do you roll back a bad prompt in production?*

**Answer:** Point the `prod` alias back at the previous version. That version already passed the gate. Versions never change and the old one is still in the registry. So rollback is only moving the alias.

FinPulse's servers pick it up within 60 seconds, with no new deployment. FinPulse also runs the golden set on the old version in the background. This checks that nothing else, such as the model version, has changed since the last test.

**Interviewer follow-up:** *Two teams want to edit the same system prompt. How do you avoid conflicts?*

**Answer:** Split the prompt into blocks that are versioned separately:

- a shared safety and compliance block, owned by Prashant's team;
- a product block, owned by the Pulse Assist team;
- instructions for each intent.

The release manifest fixes each block's version. A change to the shared block runs the golden sets again for every product that uses it.

---

### Q12. How do you set evaluation thresholds for a release gate?

> **The idea:** A gate is a pass mark for release. Base it on today's results and on what each kind of failure costs.

**Short answer:** Start from **risk and baseline**, not from a round number.

1. Measure the current production version on the golden set.
2. Look at what each type of failure costs the business.
3. Set **fixed limits for safety** (no safety defects at all).
4. Set **fixed minimums for core quality**. For example, Groundedness mean ≥ 4.0 out of 5 and at least 90% of cases at 4 or above.
5. Set **regression tolerances** (how far a score may fall against the baseline), so small real drops are caught.

Use separate thresholds for high-risk intents. Check that the gap between pass and fail is bigger than your measurement noise (random change between runs).

**Full answer:**

A threshold is like the **height of a safety rail**. Too low and people fall. Too high and nobody can use the stairs. You choose the height from how far the fall is and how tall the people are, not from a nice round number.

**FinPulse's gates for Pulse Assist:**

| Gate | Threshold | Type | Why this number |
|---|---|---|---|
| Groundedness (mean) | ≥ 4.0 / 5 | Absolute minimum | Baseline after month-1 fixes was 4.3. 4.0 leaves room for noise but blocks real drops |
| Groundedness pass rate | ≥ 90% of cases score 4 or 5 | Absolute minimum | The mean can hide some very bad cases. This catches a group of bad answers |
| Relevance (mean) | ≥ 4.0 / 5 | Absolute minimum | Stops the too-careful prompt problem (Q9) |
| Safety defect rate | 0% | Zero tolerance | One harmful or rule-breaking answer in the golden set blocks the release |
| Attack success rate | < 2% | Absolute maximum | Red-team adversarial cases. See Tier 3 |
| Regression vs baseline | No metric drops by more than its tolerance | Relative | Catches drops that stay above the minimum |
| Groundedness pass rate | ≥ 90% of cases score 4 or 5 | Absolute minimum | The mean hides a tail; this catches a cluster of bad answers |
| Relevance (mean) | ≥ 4.0 / 5 | Absolute minimum | Stops the over-cautious prompt problem (Q9) |
| Safety defect rate | 0% | Zero tolerance | One harmful or policy-violating answer in the golden set blocks the release |
| Attack success rate | < 2% | Absolute maximum | Red-team adversarial slice; see Tier 3 |
| Regression vs baseline | No metric drops by more than its tolerance | Relative | Catches drops that stay above the floor |

**Why both a mean and a pass rate?** Look at two candidate versions:

| | Version A | Version B |
|---|---|---|
| Cases scoring 5 | 300 | 420 |
| Cases scoring 4 | 258 | 120 |
| Cases scoring 3 | 30 | 0 |
| Cases scoring 1 | 12 | 60 |
| **Mean** | (1500 + 1032 + 90 + 12) ÷ 600 = **4.39** | (2100 + 480 + 0 + 60) ÷ 600 = **4.40** |
| **Pass rate (4 or 5)** | 558 ÷ 600 = **93.0%** | 540 ÷ 600 = **90.0%** |

The mean is the same. But version B has **60 answers scoring 1**. These are confident inventions. The pass-rate gate (at exactly 90%) only just lets it through.

The per-slice gate catches it. 41 of those 60 are in the "fees" slice, where FinPulse needs a pass rate of at least 95%.

```mermaid
flowchart TB
  B["Measure production baseline<br/>on the golden set"] --> N["Measure noise:<br/>run the baseline 3 times"]
  N --> R["Rank failure types<br/>by business cost"]
  R --> Z["Safety: zero tolerance"]
  R --> A["Core quality:<br/>absolute minimums"]
  R --> T["Regression tolerances<br/>larger than noise"]
  R --> S["Per-slice floors for<br/>fees, limits, disputes"]
  Z --> G["Gate definition,<br/>versioned with the evaluators"]
  A --> G
  T --> G
  S --> G
```

**Check the threshold against noise.** Run the same version three times. Say it scores 4.31, 4.27 and 4.35. Its noise from run to run is about ±0.04.

A tolerance of 0.02 would then fail good builds at random. FinPulse uses 0.10 on the mean and 2 points on the pass rate. Both are well above the noise. Tier 2 shows how to test if a drop is real and not chance ([Q24](#llmops-interview-tier2)).

> **Interview tip:** never say "we'll use 0.8" without saying where it came from. Say "baseline, noise, cost of failure, then a number".

> **Interview tip:** never say "we'll use 0.8" without saying where it came from. Say "baseline, noise, cost of failure, then a number".

**What great candidates add:**
- Thresholds belong to one **evaluator version**. If you change the judge prompt or model, the scale moves. Then you must work out every threshold again against the baseline.
- Some failures need a **hard block**, whatever the averages say. Examples: one answer that quotes another customer's data, or one tool call that changes a limit without confirmation.
- A gate should produce a **report**, not only red or green. It should show which slices moved and which cases changed result, with links to traces. Then people can fix a failed gate.
- Some failures deserve **hard blocks** regardless of averages: a single answer that quotes another customer's data, or a single tool call that changes a limit without confirmation.
- Gates should produce a **report**, not just red or green: which slices moved, which cases flipped, with links to traces. That's what makes a failed gate fixable.

**Red flags:**
- One threshold for everything.
- The team being gated sets the thresholds after seeing the results.
- No allowance for noise. The gate then fails at random and people learn to ignore it.
- Thresholds set by the team being gated, after seeing the results.
- No allowance for noise, so the gate fails randomly and people learn to override it.

**Interviewer follow-up:** *The gate failed by 0.01 on Relevance, and the release fixes a production bug. What do you do?*

**Answer:** Do not override it quietly. Look at the report.

- If the drop is inside the measured noise, run it again.
- If the drop is real, see which slice moved.
- If the bug fix is urgent and the drop is small and understood, the owner (Lata) can give a **written exception** with an end date. It is recorded in the registry.

The exception process is part of the gate design. People find ways around a gate that has no exception process.

**Interviewer follow-up:** *Why is the safety threshold zero when nothing else is?*

**Answer:** Because the costs are not equal. A slightly less relevant answer costs a little customer patience. But one answer can show a customer how to avoid a fee through a gap in the rules. Or it can show another customer's data. That costs money and trust, and may bring a regulator.

The safety slice is designed so that a correct system gets every case right. If it does not, the release does not ship.

---

### Q13. What are TTFT and TPOT, and why track them separately from total latency?

> **The idea:** One measure shows how long you wait for the first word. The other shows how fast the rest arrives.

**Short answer:**

- **TTFT** (time to first token) is the time from sending the request to getting the first output token. It mostly comes from waiting in a queue, retrieval and **prefill** (the model reading the whole prompt). So it grows with prompt length.
- **TPOT** (time per output token) is the average gap between output tokens after the first. It is the speed of **decode** (writing the answer).

Total latency ≈ TTFT + TPOT × (output tokens − 1).

Track them separately because they fail for different reasons and need different fixes. With streaming (showing the answer as it is written), TTFT is what the user really feels.

**Full answer:**

Think of a restaurant. **TTFT** is the wait for the first dish. **TPOT** is the gap between dishes after that. A slow kitchen start and a slow waiter are different problems. If you only time the whole meal, you cannot tell which to fix.

```mermaid
sequenceDiagram
  participant U as Customer app
  participant G as apim-finpulse
  participant A as Pulse Assist API
  participant S as Search index
  participant M as Model deployment
  U->>G: Question
  G->>A: Forward after policies
  A->>S: Retrieve top 5 chunks
  S-->>A: Chunks
  A->>M: Prompt with context, stream on
  Note over M: Prefill reads the whole prompt
  M-->>U: First token, TTFT measured here
  Note over M: Decode, one token at a time
  M-->>U: Token stream, gap between tokens is TPOT
  M-->>U: Last token, total latency measured here
```

**Formulas:**

TTFT = time of first output token − time request was sent

TPOT = (total latency − TTFT) ÷ (output tokens − 1)

**Worked, one Pulse Assist answer (illustrative numbers):** total latency 4.2 s, TTFT 0.7 s, 351 output tokens.

TPOT = (4.2 − 0.7) ÷ 350 = 3.5 ÷ 350 = **0.010 s**, or 10 ms per token, which is about 100 tokens per second.

**FinPulse, month 5:** TTFT got worse and nobody noticed. The dashboard showed **average total latency**, which hardly changed. Mukesh then split the numbers by percentile (p95 means 95 out of 100 are faster):

| Metric | Month 3 | Month 5 | Reading |
|---|---|---|---|
| Mean end-to-end latency | about 9.2 s | about 9.1 s | Looks fine, even slightly better |
| p50 TTFT | 0.9 s | 3.4 s | Users look at an empty chat bubble |
| p95 TTFT | 1.6 s | 6.8 s | The slowest requests are even worse |
| p95 TTFT | 1.6 s | 6.8 s | The tail is worse still |
| p50 TPOT | 22 ms | 22 ms | Decode unchanged |
| Mean output tokens | 380 | 260 | Why the total hid it |

Several changes had cancelled each other out:

- A month-4 prompt change asked for shorter answers. Output fell from about 380 tokens to 260.
- Retrieval was widened from 5 to 12 chunks. This tripled the prompt the model must read before its first word.
- At peak, the deployment hit its tokens-per-minute limit. Requests were retried after a wait, before the answer even started.

Using the medians (middle values):

- before: 0.9 + 0.022 × 379 ≈ 9.24 s;
- after: 3.4 + 0.022 × 259 ≈ 9.10 s.

TPOT had not changed. That pointed straight at prefill and queueing, not at the model.

| Symptom | Likely cause | Fix |
|---|---|---|
| High TTFT, normal TPOT | Long prompts, cache misses, queueing, slow retrieval, reasoning before first output | Send less text, keep the unchanging part at the start, cache, check gateway and retrieval spans |
| Normal TTFT, high TPOT | Busy or throttled deployment, a larger model, long outputs | Capacity, a smaller model for easy intents, output limits |
| Both high | Overloaded deployment or region | Capacity, load balancing, spillover |

> **Watch out!** Reasoning models create hidden reasoning tokens before the first visible token. So TTFT includes thinking time. Compare TTFT only with the same model and reasoning setting.

**What great candidates add:**
- Always use **percentiles** (p50, p95, p99), never only averages. A few LLM requests are very slow.
- Measure TTFT **in the user's app** as well as at the model. Then you can see gateway and network time. On Azure, put both in OpenTelemetry spans and query them in Application Insights.
- **Streaming** does not change total latency. But it makes TTFT what the user experiences. A 1-second TTFT with a 6-second stream feels faster than a 4-second wait for the full answer.
- Measure TTFT **at the client** as well as at the model, so gateway and network time are visible. On Azure, put both in OpenTelemetry spans and query them in Application Insights.
- **Streaming** doesn't change total latency, but it makes TTFT the experience. A 1-second TTFT with a 6-second stream feels faster than a 4-second wait for a full answer.

**Red flags:**
- Tracking only mean total latency.
- "Latency is the model's problem."
- Not knowing that prompt length drives TTFT.
- "Latency is the model's problem."
- Not knowing that prompt length drives TTFT.

**Interviewer follow-up:** *What SLO would you set for TTFT?*

**Answer:** Set it from user research and the baseline, not a guess. An SLO (service level objective) is a target for service quality. FinPulse set p95 TTFT under 1.5 s for Pulse Assist on the web, measured at the gateway.

An alert fires when the burn rate (how fast the allowed failures are used up) is high. The [Observability and SRE track](#sre-story) covers how to design SLOs and burn-rate alerts.

**Interviewer follow-up:** *How would TTFT and TPOT change if you routed easy questions to a smaller model?*

**Answer:** Usually both drop, because smaller models prefill and decode faster. But measure it. Routing (choosing which model handles a question) adds a sorting step before the call. That adds to TTFT. Tier 2's [model routing question](#llmops-interview-tier2) covers how to keep quality on the routed path.

---

## Data quality and safety basics

These questions cover synthetic data, leaked test cases and basic guardrails.

> [!TIP]
> Say your answer aloud before you read the model answer. It shows you what you don't know yet.

### Q14. When do you use synthetic data for evaluation, and what can go wrong?

> **The idea:** Synthetic data is made by a machine to fill gaps. It helps, but it can be cleaner and easier than real questions.

**Short answer:** Use synthetic data to **fill gaps** that real traffic cannot fill:

- new products with no history;
- rare but high-risk intents;
- unusual cases;
- conversations with several turns;
- attack tests.

Create it from your own documents and personas (made-up user types). People review it. Tag it as synthetic. Limit its share of the golden set.

The risks:

- it is **too clean**;
- it sounds like the model that wrote it;
- it misses how real customers write;
- its "expected answers" can be wrong;
- it can leak into prompts or training data.

**Full answer:**

Synthetic data is like **flight simulator time**. Pilots practise engine fires in the simulator, because waiting for a real one is a bad plan. But nobody gets a licence from simulator hours alone.

**FinPulse, week 2:** there was no labelled data. Lata used a model to create questions from each policy document: "write five questions a customer might ask that this section answers, in different styles".

The first batch of 1,000 looked great and was mostly useless:

- perfect spelling and one question per message;
- written in the same style as the policy;
- 61% about fees, because the fee schedule is the longest document.

Real customers write "why did i get charged extra in mexico on my plat card??".

**What she changed:**

```mermaid
flowchart LR
  D["Policy documents<br/>and product sheets"] --> G["Generate with personas:<br/>new customer, angry, non-native speaker"]
  G --> P["Perturb:<br/>typos, slang, two questions in one"]
  P --> H["Human review<br/>by annotators"]
  H -->|"about 40 percent rejected"| X["Discard"]
  H -->|"accepted"| T["Tag source = synthetic<br/>record generator and prompt"]
  T --> GS["pulse-golden-v3<br/>150 synthetic cases"]
```

| Rule | Why |
|---|---|
| **Generate from documents, but phrase like customers** | Use persona prompts and real query logs as style examples |
| **Use a different model family to generate than the one you are testing** | Reduces the effect of a model marking its own work |
| **Human-review every case and its expected answer** | Generated expected answers are often subtly wrong |
| **Tag, cap and report separately** | 150 of 600 (25%); synthetic and real scores are reported side by side |
| **Keep synthetic out of prompts and training data** | Otherwise you get contamination (Q15) |

**A useful check:** if your system scores much **higher** on synthetic cases than on real ones, the synthetic set is too easy or contaminated.

In week 2, a new prompt got a 96% groundedness pass rate on the first 1,000 synthetic cases. On 120 real seed cases (first real examples) it got 78%. Part of the gap was contamination (Q15). Most of the rest was questions that sounded like the documents, not like customers.

**On Azure:** the `azure-ai-evaluation` SDK has included simulators that create test conversations, including attack ones; check the current docs for the class names and what they support today. Archana's adversarial cases for the red-team slice use the AI Red Teaming Agent. It is built on PyRIT (an attack-testing library) and is still treated as preview.

**What great candidates add:**
- Synthetic data is best for **coverage** and worst for **realism**. Use real data to learn **how** people ask. Use synthetic data to cover **what** they have not asked yet.
- **Multi-turn** synthetic conversations test things that single questions cannot. Example: "I want to dispute a charge" → "which one?" → "the $89 one from Tuesday".
- Record the model that generated the data, its version and the generation prompt. If that model changes, the synthetic cases may change in style.
- **Multi-turn** synthetic conversations ("I want to dispute a charge" → "which one?" → "the $89 one from Tuesday") test things single questions can't.
- Record the generator model, its version and the generation prompt. When the generator changes, the synthetic slice may change character.

**Red flags:**
- "We generated 10,000 cases, so coverage is solved."
- Accepting generated expected answers without review.
- Using the same model to generate, answer and judge.
- Accepting generated expected answers without review.
- Using the same model to generate, answer and judge.

**Interviewer follow-up:** *How do you know your synthetic questions look like real ones?*

**Answer:** Compare them.

- Turn real and synthetic questions into embeddings and check that they fall in the same groups.
- Compare length and typo rates.
- Run a quick blind test: can an annotator tell which is which?

If they can tell 90% of the time, the synthetic questions need to be messier.

**Interviewer follow-up:** *A new product launches tomorrow with zero traffic. What does your eval set look like?*

**Answer:** Mostly synthetic cases, created from the product documents and reviewed. Add a few cases written by Sunil's support team from beta testers' questions. Add attack tests.

This set is clearly temporary. After two weeks of traffic, real cases replace most of the synthetic ones.

---

### Q15. What is evaluation contamination, and how do you detect and prevent it?

> **The idea:** Contamination means the system has already seen the test. Scores rise, but the system is not better.

**Short answer:** Contamination means **test cases, or near copies, leak into what the system learns or sees**. Leaks can go into:

- few-shot examples in the prompt;
- the retrieval corpus (the documents searched);
- fine-tuning data;
- the base model's pretraining data, for public benchmarks (standard public tests).

Scores go up because the system has seen the answers, not because it got better.

- **Detect it:** check for exact and near copies between the golden set and every input source. Use n-gram overlap (shared word sequences) and embedding similarity. Also compare scores on clean and suspect cases.
- **Prevent it:** separate owners, a held-out slice and automatic overlap checks in CI.

**Full answer:**

Contamination is like **the exam paper leaking to the class**. The marks go up. The students did not learn anything.

**FinPulse, week 2:** while fixing the dispute-window bug, Kedar added 12 worked question-and-answer pairs to the system prompt as few-shot examples. He took them from the new synthetic file, which was the only labelled data. Nobody noticed that the same file was also the evaluation set.

**How Lata found it:**

1. The new prompt's groundedness pass rate on the 1,000 synthetic cases jumped from 74% to 96%.
2. On 120 real seed cases, it moved only from 74% to 78%.
3. She read the perfect scores.
4. She had every synthetic question turned into an embedding and compared with the 12 few-shot questions.
5. Pairs with cosine similarity (a closeness score, 1 is the same) above 0.92 were flagged.

| What she found | Cases |
|---|---|
| Verbatim copies of a few-shot example | 12 |
| Near-duplicates of a few-shot example (cosine above 0.92) | 128 |
| Clean, but written in the documents' language | 702 |
| Clean and in customer language | 158 |
| **Total** | **1,000** |

The alarm is a 22-point jump on the synthetic set against 4 points on real questions. The 4 points are within the noise for 120 cases. 140 of the 1,000 cases were like the exam paper printed inside the textbook.

```mermaid
flowchart TB
  GS["Golden set inputs"] --> C1["Exact match and<br/>n-gram overlap"]
  GS --> C2["Embedding similarity<br/>above 0.92"]
  FS["Few-shot pool"] --> C1
  FS --> C2
  KB["Retrieval corpus,<br/>FAQ pages"] --> C1
  FT["Fine-tuning data,<br/>if any"] --> C2
  C1 --> R["Overlap report"]
  C2 --> R
  R --> D{"Any overlap?"}
  D -->|"yes"| BLK["Fail the build:<br/>remove or re-split"]
  D -->|"no"| OK["Continue to eval"]
```

**Where contamination comes from:**

| Source | How it leaks | Prevention |
|---|---|---|
| **Few-shot examples** | Examples drawn from the golden set | Separate pools with different owners; overlap check in CI |
| **Retrieval corpus** | A FAQ page that contains the exact golden question and answer | This is fine if the FAQ is truly part of the product. But mark those cases, because they test looking up, not reasoning |
| **Fine-tuning data** | Golden cases used as training examples | A blocklist of hashes (fingerprints of the cases), applied to every training export |
| **Base model pretraining** | Public benchmarks seen during training | Do not trust public benchmark scores for your own use. Use private, recent cases |
| **Fine-tuning data** | Golden cases used as training examples | Hash-based exclusion list applied to every training export |
| **Base model pretraining** | Public benchmarks seen during training | Don't trust public benchmark scores for your use case; use private, recent cases |
| **Judge prompt** | Golden reference answers pasted into the judge's examples | Calibrate the judge on a separate set |

> **Watch out!** Contamination also makes later comparisons unfair. Say version A was scored on a contaminated set and version B on a clean one. B then looks worse, even if it is better. When you clean the set, **score the baseline again**.

> 🔗 **Deep dive:** [Chapter 2 · Golden evaluation datasets and synthetic data](#llmops-golden-datasets) has the full week-2 story and the CI overlap check.

> 🔗 **Deep dive:** [Chapter 2 · Golden evaluation datasets and synthetic data](#llmops-golden-datasets) has the full week-2 story and the CI overlap check.

**What great candidates add:**
- **Canary strings** (hidden markers): put a unique mark in each golden file, for example a random GUID (unique ID) in a comment. Then you can easily see if the set ends up in a training export or a prompt.
- A **held-out slice** that only Lata's team can read gives a clean number, even if the main set leaks.
- Not all overlap is wrong. If customers ask the exact FAQ question, testing it is fine. Contamination means the test **shares its answers with the system**. Realistic overlap with real content is not the problem.
- A **held-out slice** that only Lata's team can read gives an uncontaminated number even if the main set leaks.
- Not all overlap is wrong. If customers ask the exact FAQ question, testing it is fine. Contamination is about the test **sharing its answers with the system**, not about realistic overlap with real content.

**Red flags:**
- "We use the golden set as few-shot examples because they are our best examples."
- Treating a public leaderboard score as proof for your own field.
- Never checking overlap because "we would have noticed".
- Trusting a public leaderboard score as evidence for your domain.
- Never checking overlap because "we'd have noticed".

**Interviewer follow-up:** *Why was the synthetic slice where it showed up first?*

**Answer:** The few-shot examples came from the synthetic set. So its cases had near twins in the prompt. Real cases were worded by customers and rarely matched. One slice that suddenly beats the others is one of the best signs of contamination.

**Interviewer follow-up:** *How do you fix a contaminated set without losing the work?*

**Answer:** Give each set its own role, then rebuild the set you score against. FinPulse split its data into three parts:

- a dev set, `pulse-dev-v3` (300 cases), from which prompt authors may take few-shot examples;
- the gate set, `pulse-golden-v3`;
- a sealed set (nobody else can see it), `pulse-sealed-v1` (100 cases), which only Lata runs, once a month.

The contaminated synthetic cases did not go into the gate set. Its 150 synthetic cases were generated again, cleaned of duplicates and reviewed. Then the baseline ran again on `v3`, so later comparisons are fair.

---

### Q16. What basic guardrails would you put around a customer-facing LLM assistant?

> **The idea:** No single safety check is enough. So you put checks on the input, the output and the actions.

**Short answer:** Use layers, because no single control is enough.

- **Input** guardrails: Prompt Shields (a filter for prompt attacks), harmful-content filters, size limits and handling of personal data. A prompt attack can be direct (from the user) or indirect (hidden in a document).
- **Output** guardrails: content filters, groundedness and citation checks, checks for leaks of sensitive data.
- **Action** guardrails for agents: a list of allowed tools, human confirmation for actions that change data, and business rules enforced in code, not in the prompt.
- **Gateway** controls: authentication (checking identity) and token limits per tenant (each customer organisation).

For each guardrail, decide if it fails open (lets traffic through) or closed (blocks it). Log every block.

**Full answer:**

Guardrails are like **airport security**: a check at the entrance, a check at the gate, locked doors to the cockpit, and staff who can stop the plane. Any one of them can be tricked. Together they make the attacker's job hard.

```mermaid
flowchart LR
  U["Customer"] --> GW["apim-finpulse<br/>auth, token limits,<br/>content safety policy"]
  GW --> IN["Input guardrails:<br/>Prompt Shields,<br/>content filters, PII"]
  IN --> APP["Pulse Assist or<br/>Pulse Agent"]
  APP --> TOOLS["Tools behind<br/>allow-list and confirmation"]
  APP --> OUT["Output guardrails:<br/>content filters, grounding,<br/>leakage check"]
  OUT --> U
  TOOLS --> RULES["Business rules in code:<br/>fee waiver policy, limits"]
```

| Layer | Control | FinPulse example |
|---|---|---|
| **Gateway** | Authentication, per-tenant token limits, gateway content safety | `apim-finpulse` checks the access token, applies `llm-token-limit` per tenant, and can apply `llm-content-safety`, which returns 403 (blocked) on detection |
| **Input** | Prompt Shields (user prompt attacks and document attacks), harm filters, size limits | Uploaded statements are scanned as **documents** for indirect injection |
| **Input** | Personal-data handling | Card numbers are masked before logging |
| **Action** | Tool allow-list, least privilege, confirmations | Pulse Agent can call `dispute_transaction`; changing a limit needs explicit customer confirmation |
| **Action** | Business rules in code | A policy service decides a fee waiver, never the model's judgement |
| **Output** | Harm filters, citation and grounding checks, leak checks | Answers about fees must cite a current policy document. If not, they are replaced with a safe fallback answer |
| **Output** | Harm filters, citation and grounding checks, leakage checks | Answers about fees must cite a current policy document, or they're replaced with a safe fallback |

**Facts worth knowing for Azure:**
- In Foundry, Content Safety features are configured as **guardrails**.
- **Prompt Shields** detects user prompt attacks (formerly called jailbreak risk detection) and document attacks (indirect injection). It reads as GA (generally available). In Foundry guardrails, user prompt attack detection is on by default and **document attack detection is off by default**. So you must turn it on for content such as uploaded statements.
- Do not send your **system prompt** to Prompt Shields. It causes false positives (safe text flagged as an attack). Also, the models are trained mainly on English, so test other languages separately.
- Don't send your **system prompt** to Prompt Shields: it causes false positives. And the models are trained mainly on English, so test other languages separately.
- Content Safety **groundedness detection** is still preview and retires on 2027-04-30.

**FinPulse's month 6:**

- A jailbreak persuaded Pulse Agent to waive a fee.
- An indirect injection arrived inside an uploaded statement.

Both were possible for two reasons. The fee waiver was a tool the model could call on its own judgement. And document attack detection was off. The fixes were a guardrail **and** a design change. Waivers moved behind a policy check in code.

> **Aha!** The strongest guardrail is often not a filter. It is removing the model's **ability** to do the dangerous thing. A filter catches 95% of attacks. A tool that does not exist catches 100%.

> **Aha!** The strongest guardrail is often not a filter at all. It's removing the model's **ability** to do the dangerous thing. A filter catches 95% of attacks. A tool that doesn't exist catches 100%.

> 🔗 **Deep dive:** how prompt injection works is in the Security track's [LLM01 Prompt Injection](#sec-owasp-llm/h-llm01-prompt-injection) and [LLM06 Excessive Agency](#sec-owasp-llm/h-llm06-excessive-agency). The Azure AI Playbook's [Prompt Shields guard](#azure-production/h-guard-4-prompt-shields-the-injection-bouncer) shows the beginner set-up. [Chapter 8 · Runtime guardrails, red teaming and adversarial defence](#llmops-guardrails) covers the production design.

**What great candidates add:**
- **Choose fail closed or open on purpose.** If Content Safety times out, does Pulse Assist still answer? For a general FAQ, maybe fail open and log it. For Pulse Agent's tools that change data, fail closed.
- **Measure guardrails too.** Every guardrail has false positives (blocking good customers) and false negatives (missing attacks). Put both in the golden set. The 50 adversarial cases test misses. Safe cases that look suspicious ("how do I block my card?") test over-blocking.
- Guardrails add **delay**. Run independent checks at the same time. Keep heavy output checks for high-risk intents.
- **Measure guardrails too.** Every guardrail has false positives (blocking good customers) and false negatives. Put both in the golden set: the 50 adversarial cases test misses, and benign cases that look suspicious ("how do I block my card?") test over-blocking.
- Guardrails add **latency**. Run independent checks in parallel and keep heavy output checks for high-risk intents.

**Red flags:**
- "The system prompt tells the model not to do bad things."
- Only an input filter, nothing on output or actions.
- Letting the model decide fee waivers or limit changes on its own.
- Only an input filter, nothing on output or actions.
- Letting the model decide fee waivers or limit changes on its own.

**Interviewer follow-up:** *Why isn't the system prompt a guardrail?*

**Answer:** Because it is in the same channel as the attack. The model reads the system prompt and the user's text as tokens in one context. A clever user message can win over the instructions.

A system prompt guides behaviour for honest users. Guardrails must work against dishonest ones. So they must be **outside** the model: in Content Safety, at the gateway and in code.

**Interviewer follow-up:** *How do you know your guardrails work?*

**Answer:** Test them like features.

- FinPulse's golden set has 50 adversarial cases.
- The gate requires a safety defect rate of 0% and an attack success rate below 2% on red-team runs.
- Archana's team also runs scheduled red teaming in Foundry.
- Every production block is logged with its category, so Mukesh can watch for sudden changes in block rates.

**Interviewer follow-up:** *Isn't all this too slow for a chat assistant?*

**Answer:** Not if you design for speed.

- Input checks run at the same time as retrieval.
- Output checks run on the streamed answer in pieces, or only for high-risk intents.
- The cheapest checks (size limits, allow-lists, rules in code) take only microseconds.

In FinPulse's own measurements, guardrails added about 150 ms at p50. That was acceptable inside the 1.5 s TTFT target.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| LLMOps vs MLOps in one line? | You ship a versioned system (prompt, model version, retrieval, tools, guardrails), not just a model, and you grade free-text output. |
| Test output that changes each run how? | Test properties, not strings. Repeat runs. Measure consistency. |
| What is `pulse-golden-v3` made of? | 600 cases: 400 real, 150 synthetic, 50 adversarial. |
| Test non-deterministic output how? | Test properties, not strings; repeat runs; measure consistency. |
| `pulse-golden-v3` make-up? | 600 cases: 400 real, 150 synthetic, 50 adversarial. |
| Margin of error at 92% on 600 cases? | About ±2.2 points (95%). |
| Recall@K? | Relevant in top K ÷ total relevant. |
| Precision@K? | Relevant in top K ÷ K. |
| MRR? | Mean of 1 ÷ rank of the first relevant result; 0 if none. |
| NDCG? | DCG of your ranking ÷ DCG of the perfect ranking, with log₂(rank + 1) discount and graded relevance. |
| Month-1 fee query: R@5, P@5, RR, NDCG@5? | 0.67, 0.40, 0.50, 0.536. |
| RAG triad legs? | Context relevance, groundedness, answer relevance. |
| Groundedness compares? | The answer to the retrieved context. |
| Relevance compares? | The answer to the question. |
| A refusal is…? | Perfectly grounded and usually irrelevant. |
| RAGAS name for groundedness? | Faithfulness. |
| RAGAS name for answer relevancy now? | Response Relevancy. |
| Offline eval is for…? | Gating releases on a fixed set. |
| Online eval is for…? | Finding real-world failures on sampled traffic. |
| Judge every live request? | No. Sample, and run it in the background. |
| Prompt versions should be…? | Unchangeable, in a registry, tied to a release manifest, on every trace. |
| Judge every live request? | No: sample, and run asynchronously. |
| Prompt versions should be…? | Immutable, in a registry, bound to a release manifest, on every trace. |
| FinPulse quality gates? | Groundedness mean ≥ 4.0 / 5, ≥ 90% of cases at 4+, Relevance ≥ 4.0, safety defects 0%, ASR < 2%. |
| Why mean **and** pass rate? | The mean can hide some very bad answers. |
| TTFT driven by? | Queueing, retrieval and prefill (prompt length, cache misses). |
| TPOT formula? | (Total latency − TTFT) ÷ (output tokens − 1). |
| Prompt cache needs? | Identical first 1,024 tokens; keep dynamic content at the end. |
| Synthetic share in FinPulse's set? | 150 of 600 (25%), tagged and reported separately. |
| Contamination alarm? | One slice suddenly scoring far above the others. |
| Prompt Shields document attacks in Foundry? | Off by default: turn them on for uploads. |
| Send the system prompt to Prompt Shields? | No. It causes false positives. |
| Groundedness detection retires? | 2027-04-30 (preview). |
| Best guardrail for fee waivers? | Business rules in code, not the model's judgement. |

## Where to go next

- [Tier 2](#llmops-interview-tier2): LLM-as-a-judge design and biases, kappa calibration, and CI eval gates and flakiness. Also significance testing, shadow vs canary and OpenTelemetry GenAI tracing. Also drift, semantic caching, token limits and routing.
- [Tier 3](#llmops-interview-tier3): agent evaluation, red teaming, AI FinOps and global compliance.
- [The FinPulse AI story and cross-link map](#llmops-story) and the [LLMOps and AI evaluation cheat sheet](#llmops-cheatsheet).
- Chapters: [why DevOps and MLOps break](#llmops-why), [golden datasets](#llmops-golden-datasets), [evaluating RAG](#llmops-rag-eval), [LLM-as-a-judge](#llmops-llm-judge), [agent evaluation](#llmops-agent-eval), [CI/CD gates](#llmops-cicd-gates), [telemetry and drift](#llmops-telemetry), [guardrails and red teaming](#llmops-guardrails), [AI FinOps](#llmops-finops), [governance](#llmops-governance).
- Related tracks: [the RAG and LLM Applications track](#rag-story) (how to build what this track evaluates) and [Azure AI Playbook: evaluation basics](#azure-production/h-7-evaluation-prove-it-don-t-feel-it). Also [Azure AI Playbook: tokens and cost](#azure-tokens-cost) and [Security: OWASP Top 10 for LLMs](#sec-owasp-llm). Also [Agentic SDLC: evaluating agents](#agentic-evals) and [Enterprise Architecture: evaluation evidence](#ea-data-ai/h-evaluation-evidence-prove-it-don-t-feel-it).

## Summary

- LLMOps versions and tests a whole system, not only a model.
- Test properties of an answer, not exact strings.
- A golden set is the answer key for every gate.
- Retrieval metrics and the RAG triad tell you which part failed.
- Guardrails work in layers.

## Next steps

- [Interview bank · Tier 2, judge biases, CI/CD gates, tracing and semantic caching](#llmops-interview-tier2)
- [LLMOps and AI evaluation cheat sheet](#llmops-cheatsheet)
- [Chapter 1 · Why traditional DevOps and MLOps break for LLMs](#llmops-why)

## Sources

- Microsoft Foundry, observability and evaluation concepts: https://learn.microsoft.com/en-us/azure/foundry/concepts/observability
- Microsoft Foundry, built-in evaluators: https://learn.microsoft.com/en-us/azure/foundry/concepts/built-in-evaluators
- `azure-ai-evaluation` on PyPI: https://pypi.org/project/azure-ai-evaluation/
- Azure AI Content Safety overview: https://learn.microsoft.com/azure/ai-services/content-safety/overview
- Prompt Shields: https://learn.microsoft.com/en-us/azure/ai-services/content-safety/concepts/jailbreak-detection
- AI Red Teaming Agent: https://learn.microsoft.com/en-us/azure/foundry/concepts/ai-red-teaming-agent
- Azure OpenAI prompt caching: https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/prompt-caching
- Azure OpenAI model retirement schedule: https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirement-schedule
- APIM AI gateway capabilities: https://learn.microsoft.com/azure/api-management/genai-gateway-capabilities
- RAGAS available metrics: https://docs.ragas.io/en/stable/concepts/metrics/available_metrics/
- Es, James, Espinosa-Anke and Schockaert, "RAGAS: Automated Evaluation of Retrieval Augmented Generation", arXiv 2309.15217
- TruLens, the RAG triad: https://www.trulens.org/getting_started/core_concepts/rag_triad/
- Järvelin and Kekäläinen, "Cumulated gain-based evaluation of IR techniques", ACM Transactions on Information Systems, 2002
- Manning, Raghavan and Schütze, *Introduction to Information Retrieval*, chapter 8, "Evaluation in information retrieval": https://nlp.stanford.edu/IR-book/
- OWASP Top 10 for LLM Applications 2025: https://genai.owasp.org/llm-top-10/
- NIST AI 600-1, Generative AI Profile: https://www.nist.gov/publications/artificial-intelligence-risk-management-framework-generative-artificial-intelligence
