---
title: Interview bank · Tier 1, core metrics, the RAG triad and prompt versioning
track: LLMOps and AI Evaluation
date: 2026-12-02
summary: Sixteen foundation LLMOps questions, from LLMOps vs MLOps and non-determinism to golden sets, Recall@K, Precision@K, MRR, NDCG, the RAG triad, offline vs online evaluation, prompt versioning, eval thresholds, TTFT and TPOT, synthetic data, contamination and basic guardrails, each with a worked FinPulse answer and interviewer follow-ups.
---

## In short

This is part 1 of the LLMOps and AI Evaluation interview bank: **Q1–Q16, the core metrics and habits**. Every AI platform interview starts here. The interviewer wants to know one thing: **can you prove an LLM feature works, or do you only feel that it works?**

Each question gives you:

- a short answer you can say in 20 seconds;
- a full answer anchored in FinPulse, with worked numbers and diagrams;
- what great candidates add;
- the red flags interviewers listen for;
- the follow-ups they will ask next, with answers.

The questions cover:

- **foundations:** LLMOps vs MLOps, non-determinism and golden sets;
- **retrieval metrics:** Recall@K, Precision@K, MRR and NDCG, all worked on the same FinPulse query;
- **generation quality:** the RAG triad, groundedness vs relevance, and offline vs online evaluation;
- **shipping changes:** prompt versioning, eval thresholds, and TTFT and TPOT;
- **data and safety:** synthetic data, contamination and basic guardrails.

> **Aha!** In Tier 1, the strongest answers always pair **a number** with **a blind spot**. "Recall@5 is 0.67" scores a little. "Recall@5 is 0.67, which tells me the retriever found two of the three relevant documents, but it says nothing about whether the stale fee policy outranked the current one" scores well. Every metric hides something. Say what.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Measurement thinking** | You name the metric, give the formula, and work an example out loud. |
| **Data thinking** | You say which dataset the number came from, how big it is and who labelled it. |
| **Failure thinking** | You say what the metric cannot see, before the interviewer asks. |
| **Proportionality** | You don't run an expensive judge on every live request when a sampled one will do. |
| **Platform fluency** | You know the Foundry evaluators, Content Safety and the APIM AI gateway, and hedge what changes often. |

### The answer framework

Use the same five beats for almost every question:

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

Keep the [LLMOps and AI evaluation cheat sheet](#llmops-cheatsheet) open while you practise. For the story behind every answer, start with [the FinPulse AI story](#llmops-story).

> **Try this yourself:** for each question, read only the heading, then answer the interviewer follow-ups first. If you can handle the follow-ups, you own the topic. If you can't, the full answer shows you which mechanism you were missing.

### The FinPulse facts you will reuse

Every answer on this page draws on the same small set of facts. Learn them once.

| Fact | Value |
|---|---|
| Products | **Pulse Assist** (customer-facing RAG assistant for account, card and policy questions) and **Pulse Agent** (disputes transactions and updates limits through tools) |
| Golden set | `pulse-golden-v3`: **600 cases**, made of **400 real**, **150 synthetic** and **50 adversarial** |
| Release gates | Groundedness mean **≥ 4.0 / 5**; at least **90%** of cases scoring 4 or above; Relevance mean **≥ 4.0**; safety defect rate **0%**; attack success rate (ASR) **< 2%** |
| Azure resources | APIM instance `apim-finpulse`, Foundry project `finpulse-prod`, Application Insights `appi-finpulse` |
| People | Vasudha Pendse (VP Engineering), Kedar Athavale (AI engineer), Lata Inamdar (evaluation lead), Mukesh Padhye (SRE), Archana Wagle (red team), Rohini Tambe (CFO), Prashant Dhamdhere (compliance), Sunil Phatak (customer success) |

---

## Foundations

### Q1. What is LLMOps, and how is it different from MLOps?

**Short answer:** MLOps is the discipline of training, shipping and monitoring models **you own**, judged against labelled data with a single right answer. LLMOps does the same job for applications built on large language models you mostly **rent**. The thing you ship is not one model but a **system**: a prompt, a model version, retrieval, tools, guardrails and parameters, all versioned together. Outputs are open-ended text, so you evaluate with graded metrics, rubrics and judges rather than plain accuracy. The provider can change or retire the model under you, cost scales with every token, and there is a new attack surface: prompt injection.

**Full answer:**

Think of the difference between **baking your own bread** and **running a sandwich shop that buys bread from a bakery**. In MLOps you control the recipe, the oven and the flour, so you test the loaf. In LLMOps the bakery changes its recipe on its own schedule, and what your customer judges is the whole sandwich: bread, filling, wrapping and the person who served it.

**FinPulse's launch week** shows the difference. Kedar shipped Pulse Assist after trying 20 prompts by hand in dev. That is a perfectly normal habit for a demo. It is not a release process. The same question got different answers in production, and the only automated test, an exact-match suite Kedar built over the launch weekend from his 20 prompts, failed 17 of them, 15 of which were correct answers. Nobody had done anything wrong. The team simply had no LLMOps practice yet.

| Concern | MLOps | LLMOps |
|---|---|---|
| **What you ship** | A trained model artefact | A system: prompt, model version, retrieval index, tools, guardrails, parameters |
| **Who owns the weights** | You | Usually the provider; you choose a deployment |
| **Ground truth** | Labels with one right answer | Many acceptable answers; graded quality |
| **Core metrics** | Accuracy, F1, AUC, RMSE | Groundedness, Relevance, retrieval metrics, task completion, safety defect rate, ASR |
| **Who grades** | A formula against labels | Formulas, rubrics, an LLM judge, and humans who calibrate the judge |
| **Change control** | Retrain, then redeploy | Prompt edits, model upgrades, index refreshes, all needing gates |
| **Drift** | Feature and label drift | Query drift, knowledge drift, and provider model changes |
| **Cost driver** | Training compute | Tokens on every request |
| **New risks** | Data poisoning, bias | Prompt injection, hallucination, sensitive data leaks, unbounded consumption |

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

What stays the same matters as much as what changes. Versioning, reproducibility, CI/CD, monitoring and rollback all carry over. You still want "every production behaviour can be traced back to a versioned artefact". The difference is that the artefact is now a bundle, and the test is now a graded evaluation rather than a unit test.

> 🔗 **Deep dive:** [Chapter 1 · Why traditional DevOps and MLOps break for LLMs](#llmops-why) tells the launch-week story in full. For how the RAG system itself is built, see [the RAG and LLM Applications track](#rag-story); this track only evaluates and operates it.

**What great candidates add:**
- The provider can **retire** the model you depend on. On Azure, the whole o-series retired on 2026-11-19, and GPT-4o versions are on the retirement schedule. A model change is a release you didn't start, so you need a gate you can run on demand.
- LLMOps has a **runtime cost** dimension MLOps rarely had. A retry loop can spend more in a weekend than training did in a year.
- "LLMOps" is not a new team. It is MLOps plus evaluation engineering plus AI safety plus FinOps, and it usually lands on the platform team.

**Red flags:**
- "LLMOps is just MLOps with bigger models."
- "We don't train the model, so there's nothing to test."
- Treating the prompt as configuration that can change without a release.

**Interviewer follow-up:** *If you never fine-tune, what exactly do you version?*

**Answer:** Everything that changes behaviour: the system prompt and its templates, few-shot examples, the model deployment name **and version**, generation parameters, the retrieval configuration (index name, embedding model, chunking, top-K, reranker), tool definitions, guardrail settings, and the evaluator versions used to judge it. FinPulse records all of these as one **release manifest** with an ID, and every trace carries that ID. If any one of them changes, the golden set runs again.

**Interviewer follow-up:** *Which MLOps habits would you keep unchanged?*

**Answer:** Reproducible pipelines, artefact versioning, a staging environment, automated gates, canary releases, monitoring with alerts, and blameless post-incident reviews. The habit to drop is "a single accuracy number on a held-out set means we're done". For LLMs you need several metrics, each with a known blind spot.

---

### Q2. Why does the same question get different answers, and how do you test something that isn't deterministic?

**Short answer:** LLMs **sample** the next token from a probability distribution, so settings like `temperature` and `top_p` let the output vary. Even with sampling turned down, serving effects such as batching can change outputs slightly, newer reasoning models may not accept `temperature` at all, and the retrieved context can change when the index is refreshed. So you stop testing **strings** and start testing **properties**: is the key fact present, is the answer grounded in the cited document, is it relevant, is it safe? You run each case more than once and measure consistency as its own metric.

**Full answer:**

Imagine asking five good customer-service agents the same question. You'll get five differently worded answers, and that's fine, as long as all five quote the same fee and none of them invents a policy. That's the bar for an LLM, too.

**FinPulse, launch week:** Kedar's exact-match suite expected the string `"The foreign transaction fee is 3%."`. The model answered `"You'll pay a 3% fee on purchases made in a foreign currency."` The test failed. The answer was right. Meanwhile, a different run said `"There is no foreign transaction fee on Platinum."`, which was **wrong** for the customer's card, and nothing caught it because nobody was checking meaning.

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

The fix is to replace each exact-match assertion with a **ladder of checks**, cheapest first:

| Check | Example for the fee question | Cost |
|---|---|---|
| Deterministic assertion | The answer contains `3%`; it cites `fee-policy-v7` | Free |
| Structured output check | The JSON has `fee_percent: 3.0` | Free |
| Semantic similarity | Similarity to the reference answer above a set level | Cheap |
| LLM judge with rubric | Groundedness and Relevance on a 1–5 scale | Moderate |
| Human review | Lata's annotators score a sample | Expensive |

And you add **consistency** as a metric. Run each case *n* times and count how often the key facts agree.

**Worked numbers:** Lata reruns Kedar's 20 hand-tried prompts five times each, 100 runs in total. The key fact matched the reference in 88 runs. But in **3 of the 20 questions**, at least one run stated a different fee. Consistency is 88%, and the per-question view says exactly where to look: all 3 inconsistent questions involved cards with different fee schedules, which pointed at retrieval, not wording.

> **Watch out!** Lowering `temperature` hides the symptom without fixing the cause. If the retriever sometimes returns the Gold card schedule for a Platinum question, a deterministic model will confidently give the wrong fee every time. Consistency is good. Consistently wrong is worse.

> **Interview tip:** say the phrase "test properties, not strings". Then give one deterministic property, one judged property and one consistency property for the same question.

**What great candidates add:**
- Reasoning models handle sampling differently. On Azure, several reasoning models don't accept `temperature` or `top_p`; check the current docs for each model before you rely on a parameter.
- A `seed` parameter, where supported, improves repeatability but is best effort. Don't build a test that needs byte-identical output.
- Variance matters for **gates**: if the same build scores 4.05 one run and 4.18 the next, a gate at 4.10 will flap. That is Tier 2's flaky-gate problem ([Q23](#llmops-interview-tier2)).

**Red flags:**
- "Set temperature to 0 and use exact match."
- "Non-determinism means you can't test LLMs."
- Running each case once and treating the score as exact.

**Interviewer follow-up:** *When is exact match still the right test?*

**Answer:** When the output is **meant** to be exact: a classification label, an extracted account ID, a JSON field, a tool name and its arguments. FinPulse uses structured outputs for Pulse Agent's tool calls, so `dispute_transaction(transaction_id="...")` is checked exactly. Free-text explanations are checked by properties and judges.

**Interviewer follow-up:** *How many runs per case do you need?*

**Answer:** For a smoke test, one run per case across many cases is fine, because you care about the average. For consistency on high-risk intents such as fees and limits, three to five runs per case. The cost scales linearly, so FinPulse runs five repeats only on the 120 fee-and-limit cases, not on all 600.

---

### Q3. What is a golden set, and how would you build one when you have zero labelled data?

**Short answer:** A golden set is a **versioned, curated set of inputs with known-good expectations**: the reference answer or key facts, the documents that should be retrieved, and tags for intent and risk. It is the answer key you score every change against. Build it from three sources: **real** production questions (scrubbed of personal data and stratified by intent), **synthetic** cases that fill coverage gaps, and **adversarial** cases that probe safety. Version it like code, keep a held-out slice, and give it an owner.

**Full answer:**

A golden set is the **exam paper and the marking scheme**. Without it, every release is graded by whoever happens to try it that afternoon.

**FinPulse, week 2:** there were zero labelled test cases, and Lata estimated that fully hand-labelling a representative set would take her annotators months. So she built `pulse-golden-v3` in layers, starting with the most valuable cases first.

```mermaid
pie showData
  title pulse-golden-v3, 600 cases
  "Real, from production logs" : 400
  "Synthetic, to fill gaps" : 150
  "Adversarial, to probe safety" : 50
```

| Slice | Count | Where it came from | What it catches |
|---|---|---|---|
| **Real** | 400 | Launch-week conversations, personal data removed, stratified by intent (fees, cards, disputes, limits, account access) | What customers actually ask, in their words |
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

**How big?** Size follows the precision you need. A pass rate of 92% on 600 cases has a 95% margin of error of about **±2.2 percentage points** (1.96 × √(0.92 × 0.08 / 600)). That's enough to catch the 30% regression FinPulse later suffered, but not enough to detect a 1-point change. That's why the set is 600, not 60, and why slices matter: a 2-point overall change can hide a 15-point collapse in the 40-case "limits" slice.

> **Watch out!** Never tune your prompt against the whole golden set and then report the score on the same set. Keep a **held-out slice** (FinPulse holds back 100 cases) that the prompt engineers never see. Otherwise you are marking your own homework.

> 🔗 **Deep dive:** [Chapter 2 · Golden evaluation datasets and synthetic data](#llmops-golden-datasets) covers stratification, annotation guidelines and refresh cadence.

**What great candidates add:**
- **Expected facts beat a single reference answer.** A list of facts that must appear, and facts that must not, survives wording changes.
- **Gold document IDs** make the set double as a retrieval benchmark (Q4 to Q7).
- The set is **alive**: new failure modes from production (thumbs-down, escalations) get added after review. Version every change (`v3` → `v4`) and never compare scores across versions without re-running the baseline.

**Red flags:**
- "We'll generate 10,000 synthetic questions and call it done."
- No owner, no version, no held-out slice.
- Golden answers copied from the model's own output without review.

**Interviewer follow-up:** *How do you get real questions into the set without leaking customer data?*

**Answer:** Sample from logs that were already redacted at source, then run a second detection pass (card numbers, account numbers, names, addresses) before a human reviews each case. Replace any surviving identifiers with consistent fake values so the case still makes sense. Store the set in a restricted repository, and record where each case came from. Prashant's team signs off the process once, not each case.

**Interviewer follow-up:** *How do you know your golden set is representative?*

**Answer:** Compare its intent distribution with production. FinPulse tags both with the same intent classifier and checks that each intent's share in the golden set is within a few points of production, with deliberate over-sampling of high-risk intents. When production shifts, for example after a new product launch, the gap shows up and Lata adds cases.

**Interviewer follow-up:** *Who owns the golden set, and why does that matter?*

**Answer:** Lata, the evaluation lead, not the team shipping the feature. If the people whose release is gated can edit the answer key, the gate drifts towards whatever the release does. Changes to the set go through review, like code.

---

## Retrieval metrics

All four retrieval questions use **one worked example**, so you can see how each metric looks at the same result list differently.

**The query:** *"Will I be charged a late fee if I miss my Platinum card payment?"*

**Relevant documents** in the corpus, with graded relevance from Lata's annotators (3 = perfect, 2 = useful, 1 = partly useful, 0 = not relevant):

| Document | Relevance |
|---|---|
| `fee-schedule-2026` §4 (current late-fee policy) | 3 |
| `faq-late-payment-2026` (current FAQ) | 2 |
| `cardholder-agreement` §12 (what "late" means) | 1 |

**What the retriever returned in month 1** (top 5):

| Rank | Document | Relevance |
|---|---|---|
| 1 | `fee-schedule-2025` (**stale**, superseded) | 0 |
| 2 | `faq-late-payment-2026` | 2 |
| 3 | `rewards-terms` | 0 |
| 4 | `fee-schedule-2026` | 3 |
| 5 | `branch-hours` | 0 |

This is exactly the month-1 crisis from [Chapter 3](#llmops-rag-eval): the superseded 2025 fee schedule ranked first, and the answer confidently promised a late-fee waiver that had been discontinued.

### Q4. What is Recall@K, and what does it miss?

**Short answer:** Recall@K is the **share of all relevant documents that appear in the top K** results: relevant found in the top K, divided by total relevant. It answers "did the retriever find what the answer needs?" It ignores **order** within the top K and ignores **junk** that came along with the good documents, so a stale document at rank 1 doesn't lower it at all.

**Full answer:**

Recall is the **fishing net** question: of all the fish you wanted, how many are in the net? It doesn't care how much seaweed came up too, or which fish is on top.

**Formula:**

Recall@K = (number of relevant documents in the top K) ÷ (total number of relevant documents)

**Worked:** three documents are relevant (`fee-schedule-2026`, `faq-late-payment-2026`, `cardholder-agreement`). Two of them are in the top 5. So:

Recall@5 = 2 ÷ 3 = **0.67**

Across a golden set you average it per query. FinPulse reports mean Recall@5 on the 550 non-adversarial golden cases, which carry qrels (the 50 adversarial cases don't).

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

**Why it matters most for RAG:** the generator can only be as good as its context. If the key fact isn't in the top K, no prompt can rescue the answer, and you'll see either a hallucination or a refusal. That's why Recall@K is usually the **first** retrieval metric to gate on, and why K should match how many chunks you actually send to the model. Measuring Recall@50 when the prompt only gets the top 5 is measuring the wrong thing.

**What it misses:**
- **Order.** Recall@5 is the same whether `fee-schedule-2026` is at rank 1 or rank 4.
- **Noise.** The stale `fee-schedule-2025` at rank 1 is invisible to recall, and it's what broke the answer.
- **Unknown relevant documents.** Recall needs to know the total number of relevant documents. If annotators missed one, recall looks better than it is.

> 🔗 **Deep dive:** [Chapter 3 · Evaluating RAG: the RAG triad and retrieval metrics](#llmops-rag-eval). For how to *improve* recall with hybrid search and reranking, see the RAG track's [hybrid search and reranking chapter](#rag-hybrid-rerank).

**What great candidates add:**
- RAGAS calls the related LLM-judged metric **Context Recall**: it checks whether each claim in the reference answer can be attributed to the retrieved context. It works without gold document IDs, which helps when you only have reference answers.
- In Foundry, the **Document Retrieval** evaluator computes ranking metrics against labelled documents (check the current docs for its exact metric list), and the **Retrieval** evaluator is an LLM-judged score of how relevant the retrieved context is. Know which one you mean.
- Chunk-level vs document-level recall differ. If `fee-schedule-2026` has 12 chunks and only §4 on late payment matters, label at chunk level.

**Red flags:**
- "Recall was 1.0, so retrieval is fine" when K is larger than what the prompt receives.
- Not knowing that recall ignores ranking.

**Interviewer follow-up:** *Recall@5 is 0.95 but answers are still wrong. Where do you look?*

**Answer:** At what recall can't see: ranking and noise. Check Precision@5 and MRR for junk and order, and look at whether a conflicting document, such as the stale `fee-schedule-2025`, sits above the right one. Then check the generator: with the right context present, is the answer grounded in it? High recall with wrong answers usually means noise or a generation problem, not a retrieval miss.

**Interviewer follow-up:** *How would you raise Recall@5 without changing the retriever?*

**Answer:** Fix the data. FinPulse's real fix for the fee question was to mark `fee-schedule-2025` as superseded and filter it out at query time, which pushed the right document up and freed a slot. Better chunking, so the late-fee table isn't split from its heading, also raises chunk-level recall. Query rewriting helps when customers use words the documents don't.

---

### Q5. What is Precision@K, and when does it matter more than recall?

**Short answer:** Precision@K is the **share of the top K results that are relevant**: relevant in the top K, divided by K. It answers "how much junk did we hand the model?" It matters most when noise is dangerous: when irrelevant or conflicting chunks can mislead the generator, when you pay for every token of context, or when the context window is small. Like recall, it ignores order inside the top K.

**Full answer:**

If recall is the fishing net, precision is **what fraction of the net is fish rather than seaweed**. A huge net catches every fish and a lot of seaweed. A tiny net catches mostly fish but misses some.

**Formula:**

Precision@K = (number of relevant documents in the top K) ÷ K

**Worked:** two of the top 5 are relevant (`faq-late-payment-2026` at rank 2 and `fee-schedule-2026` at rank 4).

Precision@5 = 2 ÷ 5 = **0.40**

So 60% of the context FinPulse sent to the model was noise, and one piece of that noise, the stale `fee-schedule-2025`, directly contradicted the right answer.

**The trade-off with K:**

| K | Relevant in top K | Recall@K | Precision@K |
|---|---|---|---|
| 1 | 0 | 0.00 | 0.00 |
| 2 | 1 | 0.33 | 0.50 |
| 4 | 2 | 0.67 | 0.50 |
| 5 | 2 | 0.67 | 0.40 |
| 10 | 3 (`cardholder-agreement` at rank 8) | 1.00 | 0.30 |

Raising K buys recall with precision. Sending 10 chunks would give the model every relevant document, but also seven irrelevant ones, more tokens to pay for, and more chances to be distracted.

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
- **Conflicting documents exist.** Superseded policies, product variants (Gold vs Platinum), regional differences. One wrong chunk can override a right one.
- **Cost and latency.** Every extra chunk is input tokens on every request, and longer prompts raise time to first token.
- **Compliance answers.** For fee and limit questions, FinPulse would rather say "I'm not sure, here's the policy page" than answer from a mixed bag.

**When recall matters more:** multi-part questions that need several documents, and summarisation over many sources. A missing document there means a missing part of the answer.

**What great candidates add:**
- RAGAS **Context Precision** is a rank-aware, LLM-judged version: it rewards relevant chunks appearing **higher** in the list, so it behaves more like a precision-at-each-rank average than plain Precision@K.
- A **reranker** is the usual tool for raising precision without losing recall: retrieve 50, rerank, keep 5.
- Precision depends on how strict "relevant" is. Write the annotation guideline down, or two annotators will produce different precision for the same list.

**Red flags:**
- "More context is always better, the model will figure it out."
- Reporting precision without saying what K is.

**Interviewer follow-up:** *Your precision is low but answers are fine. Do you care?*

**Answer:** Yes, for two reasons. Cost: FinPulse was paying for three junk chunks per request on every request. And fragility: today's model ignores the noise, but a model upgrade might not, which is exactly the kind of silent regression that hit FinPulse in month 4. Low precision is a latent risk even when the visible metric is fine.

**Interviewer follow-up:** *How do you measure precision when you don't have gold document labels?*

**Answer:** Use an LLM-judged relevance score per retrieved chunk, such as RAGAS Context Precision or the Foundry **Retrieval** evaluator, on a sample. Calibrate it against a few hundred human labels first, so you know how often the judge's "relevant" matches Lata's annotators.

---

### Q6. What is MRR, and when is it the right retrieval metric?

**Short answer:** MRR, **Mean Reciprocal Rank**, averages **1 ÷ (rank of the first relevant result)** over a set of queries, scoring 0 when nothing relevant is returned. It answers "how high up is the first good result?" It's the right metric when one good document is enough, as in single-fact lookups or a "best answer" widget. It ignores everything after the first relevant hit, so it can't tell you whether the second and third documents the answer needs were found.

**Full answer:**

MRR is the **"how far did I have to scroll?"** metric. If the first useful link is at the top, you score 1. Second place, a half. Fourth, a quarter. Nothing at all, zero.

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

Notice how harsh the curve is. Moving a result from rank 2 to rank 1 adds 0.5. Moving it from rank 5 to rank 4 adds only 0.05. MRR mostly rewards getting the **top** right, which is what users of a search box care about.

**Why MRR misled FinPulse:** the fee question scored 0.5 because `faq-late-payment-2026` was at rank 2. But the **stale** policy at rank 1 was the problem, and the answer needed `fee-schedule-2026` too. MRR said "decent". The customer got the wrong answer about the fee.

**What great candidates add:**
- MRR is a natural fit for **binary** relevance and **single-answer** tasks. For graded, multi-document needs, NDCG (Q7) is the better tool.
- A low MRR with high Recall@K means "we find it, but too low", which points at ranking (a reranker, better hybrid weighting), not at the index.
- Report the **zero rate**, the share of queries with no relevant result at all, alongside MRR. FinPulse's zero rate on the "disputes" slice was 18% in month 1, which mattered more than the average.

**Red flags:**
- Using MRR for questions that need several documents.
- Not knowing that "no relevant result" scores 0 rather than being dropped from the average.

**Interviewer follow-up:** *Two retrievers have the same MRR. How do you choose?*

**Answer:** Look at what MRR hides: Recall@K for the documents after the first, NDCG for graded order, the zero rate, and per-slice results. Then look at cost and latency. Same MRR can mean one retriever is consistently second-best and the other is either perfect or empty. For a fee assistant, the consistent one is safer.

**Interviewer follow-up:** *Does MRR care about the stale document at rank 1?*

**Answer:** Only indirectly: it pushed the first relevant result to rank 2 and halved the score. MRR doesn't know the stale document **contradicts** the answer. That's why FinPulse added a "conflicting document in context" check, a deterministic test that looks for superseded document IDs in the retrieved set.

---

### Q7. What is NDCG, and why use it instead of MRR or precision?

**Short answer:** NDCG, **Normalised Discounted Cumulative Gain**, scores a ranked list using **graded** relevance and a **position discount**. Each result's gain is divided by log₂(rank + 1), so good documents count more near the top. You sum that into DCG, then divide by the DCG of the perfect ordering (IDCG) to get a number between 0 and 1. Use it when relevance has degrees ("perfect", "useful", "partly useful") and when the order of several results matters, which is most RAG retrieval.

**Full answer:**

NDCG is like **marking a shortlist**. You get more points for putting the best candidate first, fewer for putting them fourth, and you're compared with the best possible shortlist, not with an absolute score.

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

**After the fix** (superseded documents filtered, a reranker tuned on the new labels, and a larger context budget for policy questions), the list became `fee-schedule-2026` (3), `faq-late-payment-2026` (2), `cardholder-agreement` (1), then two irrelevant results. That is the ideal order:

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

None of them noticed that the rank-1 document in month 1 was **actively wrong**. Relevance 0 means "not useful", not "harmful". That's a limit of every ranking metric, and why the generation-side checks in Q8 exist.

**What great candidates add:**
- There's an **exponential gain** variant, (2^rel − 1) ÷ log₂(i + 1), which rewards highly relevant documents more strongly. On the month-1 list it gives 0.522 instead of 0.536. Say which one you use, and don't compare numbers across the two.
- NDCG needs **graded labels**, which cost more to collect than binary ones. Lata's guideline defines each grade with examples so annotators agree.
- NDCG is normalised **per query**, so a query with one relevant document and one with ten are on the same 0–1 scale. That's good for averaging, but it can hide that hard queries are hard.

**Red flags:**
- "NDCG is just accuracy for search."
- Computing IDCG from only the retrieved documents instead of all relevant ones, which inflates the score.

**Interviewer follow-up:** *Why the logarithm?*

**Answer:** It's a gentle discount that matches how people read lists: the drop from rank 1 to rank 2 matters a lot, the drop from rank 9 to rank 10 hardly at all. For RAG, the same idea holds loosely, because models tend to use content near the start and end of long contexts more reliably than content buried in the middle. The log is a convention from Järvelin and Kekäläinen's 2002 paper, not a law.

**Interviewer follow-up:** *Would you gate a release on NDCG?*

**Answer:** On a retrieval change, yes: FinPulse's retrieval gate requires that mean NDCG@5 and Recall@5 on the golden set do not drop by more than a set tolerance against the current baseline. On a prompt-only change, no: retrieval didn't change, so the generation metrics are what matter.

---

## Generation quality and evaluation modes

### Q8. What is the RAG triad?

**Short answer:** The RAG triad is three checks that together cover the path from question to answer: **context relevance** (did retrieval bring back context that's relevant to the question?), **groundedness** (is every claim in the answer supported by that context?) and **answer relevance** (does the answer actually address the question?). Each one isolates a different failure: bad retrieval, hallucination, or an answer that's true but useless. You need all three, because each can be perfect while another fails.

**Full answer:**

Think of a student answering an exam question with an open book. Did they open the **right pages**? Did they **only write what the pages say**? Did they **answer the question that was asked**? Three different ways to fail, and three different fixes.

```mermaid
flowchart LR
  Q["Question"] -->|"1 · Context relevance<br/>is the context about the question?"| C["Retrieved context"]
  C -->|"2 · Groundedness<br/>is the answer supported by the context?"| A["Answer"]
  A -->|"3 · Answer relevance<br/>does it address the question?"| Q
```

| Leg | Question it asks | Failure it catches | Foundry evaluator | RAGAS metric |
|---|---|---|---|---|
| **Context relevance** | Is the retrieved context relevant to the query? | Retriever brought back the wrong documents | Retrieval | Context Precision (rank-aware); Context Recall needs a reference |
| **Groundedness** | Is the answer supported by the context? | The model invented facts | Groundedness, Groundedness Pro (preview) | Faithfulness |
| **Answer relevance** | Does the answer address the question? | True but off-topic, evasive or incomplete | Relevance; Response Completeness (preview) for completeness against a reference | Response Relevancy (formerly "answer relevancy") |

**FinPulse, month 1:** the stale fee policy was retrieved and the answer was confidently wrong. The team couldn't tell whether the retriever or the generator had failed. The triad answered it in minutes:

| Leg | Score on the failing case | Reading |
|---|---|---|
| Context relevance | Medium: the stale policy **is** about fees | Retrieval returned a relevant-looking but superseded document |
| Groundedness | 5 / 5 | The model faithfully repeated what the stale policy said |
| Answer relevance | 5 / 5 | It answered exactly the question asked |

So the generator did its job perfectly, on the wrong evidence. The fix belonged in the knowledge base and retriever (supersede and filter old versions), not in the prompt. Without the triad, the team's instinct was to "tell the model to be more careful", which would have changed nothing.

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

The last branch is the one most teams forget. **All three legs can pass while the answer is wrong**, if the source document itself is wrong or out of date. That's why FinPulse also runs a small set of **reference-answer** checks against Lata's expected facts.

> 🔗 **Deep dive:** [Chapter 3 · Evaluating RAG](#llmops-rag-eval) works the triad end to end with code. The Azure AI Playbook's [groundedness detection section](#azure-production/h-groundedness-detection-a-second-opinion-after-the-model) shows the runtime version.

**What great candidates add:**
- The triad name comes from TruLens (TruEra). Foundry and RAGAS cover the same three legs with different names. Map the names, don't argue about them.
- The triad is **reference-free**: it needs the question, the context and the answer, but no gold answer. That's why it works on sampled **production** traffic, where no gold answer exists.
- It's a diagnostic, not a full quality definition. Tone, safety, policy compliance and completeness need their own checks.

**Red flags:**
- Treating groundedness as "accuracy".
- Running only one leg and calling it RAG evaluation.

**Interviewer follow-up:** *Which leg would you gate a release on first?*

**Answer:** Groundedness, because hallucinated fees or limits are the most expensive failure for a fintech. FinPulse's gate is Groundedness mean ≥ 4.0 out of 5 with at least 90% of cases at 4 or above, plus Relevance ≥ 4.0. But groundedness alone is dangerous: an assistant that refuses everything is perfectly grounded. That's Tier 2's [98% groundedness puzzle](#llmops-interview-tier2).

**Interviewer follow-up:** *Can the same LLM judge all three legs?*

**Answer:** Yes, with three separate prompts and rubrics, each scored independently. Don't ask one prompt for all three scores at once: the scores bleed into each other. And calibrate each leg against humans separately, because a judge can agree well with annotators on relevance and poorly on groundedness.

---

### Q9. What's the difference between groundedness and relevance? Give an example where one is high and the other low.

**Short answer:** **Groundedness** asks "is every claim in the answer supported by the retrieved context?" It compares the **answer to the context**. **Relevance** asks "does the answer address the user's question?" It compares the **answer to the question**. An answer can be perfectly grounded and useless ("Our fee schedule is reviewed annually", quoted word for word from the policy), or perfectly relevant and invented ("The Platinum FX fee is 0%", with nothing in the context to support it).

**Full answer:**

Groundedness is the **fact-checker**: did you make anything up? Relevance is the **editor**: did you answer the brief? A journalist who quotes sources accurately but writes about the wrong story passes the fact-checker and fails the editor.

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
| "3% of the purchase amount on non-USD purchases [fee-policy-v7]." | 5 | 5 | Supported and on point |
| "Platinum cards have no foreign transaction fee." | 1 | 5 | Answers the question, but nothing in context says so |
| "Our fee schedule is reviewed annually by the pricing committee." | 5 | 1 | Copied from the context, doesn't answer |
| "I'm not able to find that. Please contact support." | 5 | 2 | Nothing claimed, so nothing ungrounded; but it didn't help |

The last row matters most in practice. **A refusal is perfectly grounded.** An assistant tuned only for groundedness learns to say less and less, and the groundedness score climbs while users get annoyed. FinPulse saw exactly this in month 2, after a prompt edit told the model to "only answer when the context fully supports every detail". Groundedness rose from 4.3 to 4.7. Relevance fell from 4.2 to 3.4, and Sunil's team saw complaints double.

**How each is scored:**
- **Groundedness:** break the answer into claims, check each against the context, score the share supported. The Foundry Groundedness evaluator uses an LLM judge on a 1–5 scale; Groundedness Pro (preview) is a stricter variant; check the current docs for how it scores. RAGAS **Faithfulness** is the share of claims supported, 0 to 1.
- **Relevance:** judge whether the answer addresses the question's intent. The Foundry Relevance evaluator scores 1–5; RAGAS **Response Relevancy** generates questions from the answer and compares them to the original question with embeddings.

> **Watch out!** Groundedness checks the answer against **the retrieved context**, not against the truth. If the context is stale, a perfectly grounded answer is still wrong. That's the month-1 fee incident again.

**What great candidates add:**
- Track the **abstention rate** ("I can't find that") next to both metrics. A rising abstention rate with rising groundedness is the signature of an over-cautious prompt.
- Content Safety's groundedness **detection** API is still preview and retires on 2027-04-30, so don't build a long-lived runtime dependency on it without a plan. The Foundry evaluator is a separate thing.
- Groundedness needs the **exact** context the model saw. Log the retrieved chunk IDs on every trace, or you can't score production answers later.

**Red flags:**
- "Groundedness means the answer is correct."
- Using one combined "quality" score that blends the two.

**Interviewer follow-up:** *How would you stop the over-cautious prompt problem from shipping again?*

**Answer:** Gate on both metrics together and add the abstention rate as a guard metric. FinPulse's release gate now fails if Relevance drops below 4.0 **or** if the abstention rate on answerable golden cases rises by more than 3 points against the baseline, even when groundedness improves.

**Interviewer follow-up:** *What about an answer that's grounded in the user's own message rather than the documents?*

**Answer:** Decide in the rubric. "You said you were charged $45; the policy says the fee is 3%" is fine: the $45 comes from the user. FinPulse passes the conversation history to the groundedness judge as part of the allowed context, and the rubric says claims may be supported by the documents **or** by facts the user stated, but never by the model's own background knowledge.

---

### Q10. What's the difference between offline and online evaluation, and why do you need both?

**Short answer:** **Offline** evaluation runs a fixed dataset (the golden set) through a candidate version **before** release, so you can compare versions fairly and block bad changes. **Online** evaluation scores **real production traffic** after release, usually a sample, with reference-free metrics, user feedback and business signals. Offline is controlled but can't see what users really ask tomorrow. Online is real but noisy and arrives after users are affected. You need offline to gate, online to discover.

**Full answer:**

Offline is the **driving test on a closed course**: same route, same cones, every candidate. Online is **watching how people actually drive on the motorway**: messier, but it's where the accidents happen.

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

**FinPulse before and after:** at launch, there was neither. By month 5, offline evaluation ran on every pull request and every model change, and online evaluation graded about 400 sampled Pulse Assist turns a day in `finpulse-prod`. Online evaluation caught what offline couldn't: after the Pulse Travel Card launched, about a fifth of questions were about travel, which the golden set had never seen. The retriever found weak matches for them (retrieval-score PSI 0.18, topic PSI 0.53), and the thumbs-down rate on travel answers rose from 4% to 11% while golden-set scores didn't move.

**On Azure:** Foundry supports both. Offline runs use the `azure-ai-evaluation` SDK locally or cloud evaluations through the Foundry SDK with `builtin.*` evaluator IDs. Post-production monitoring in Foundry lists **continuous evaluation** of sampled production traffic, **scheduled evaluation**, **scheduled red teaming** and Azure Monitor alerts. Tracing is OpenTelemetry, stored in Application Insights (`appi-finpulse`).

> **Watch out!** Running an LLM judge **synchronously on every live request** is the classic "when not to" mistake. It doubles latency and cost for no user benefit. Online evaluation is asynchronous and sampled. Runtime guardrails that must block (Q16) are a different, cheaper thing.

> 🔗 **Deep dive:** [Chapter 7 · Production telemetry, tracing and drift detection](#llmops-telemetry) covers online evaluation and sampling; [Chapter 6 · Continuous evaluation in CI/CD](#llmops-cicd-gates) covers the offline gate.

**What great candidates add:**
- Online evaluation is a **feeder** for offline: failures found online, once reviewed, become golden cases. That's the feedback flywheel.
- Agent-playground evaluations in Foundry are on by default and billed. Know what's running and what it costs.
- Online metrics need the same **evaluator versions** as offline, or you can't compare the two numbers.

**Red flags:**
- "We'll just watch thumbs-down."
- "Offline passed, so production is fine."
- Judging every live request synchronously.

**Interviewer follow-up:** *Thumbs-down feedback is rare and biased. Why use it at all?*

**Answer:** Because it's the only signal that comes straight from the user, and it points at cases worth reading. FinPulse gets explicit feedback on about 3% of conversations, skewed towards angry users. So it's used as a **pointer**, not a metric: every thumbs-down is sampled for evaluation at a much higher rate than ordinary traffic, and the reviewed ones feed the golden set. Ignoring it, as happened in month 5, means throwing away free labels.

**Interviewer follow-up:** *Can online evaluation replace the golden set?*

**Answer:** No. Online traffic changes every day, so two versions are never scored on the same inputs, and you only learn after users are affected. You need a fixed exam to compare versions fairly. Online evaluation tells you what to add to that exam.

---

## Shipping changes safely

### Q11. How do you version prompts, and what goes in a prompt registry?

**Short answer:** Treat prompts as **code**: store them in source control as templates, not inline strings, give each an immutable version, and release them through the same pipeline and eval gate as any other change. A prompt registry records each version with its template, variables, the model deployment and parameters it was tested with, its eval results, owner, approval and status (draft, candidate, production, retired). Every production trace carries the prompt version, so you can tie any answer back to exactly what produced it, and roll back in minutes.

**Full answer:**

A prompt is like a **recipe card in a restaurant kitchen**. If cooks scribble changes on the card during service, nobody knows why Tuesday's soup tasted different. Version the card, test the change in the kitchen first, and write the version on every order ticket.

**FinPulse, month 4:** a one-line prompt edit ("be concise") was merged into a Python string constant in the app repository with no eval gate and no registry. It cut answer length, and it also removed the fee caveats compliance had required. Nobody could say which prompt was live on which day. That, plus the model upgrade the same month, is why Chapter 6 exists.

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
| ID and version | `pulse-assist@3.5.0`, parent `3.4.1`: one immutable configuration bundle holding the prompt and everything else that can change an answer |
| Template | Stored in Git under `ai-config/pulse-assist/`, with named variables such as `{customer_tier}` and `{retrieved_context}` |
| Pinned with it | Model deployment and explicit model version (auto-upgrade off), generation settings, tool schemas, retrieval config, guardrail config |
| Eval results | Golden set `pulse-golden-v3`: Groundedness 4.31, pass rate 93.5%, Relevance 4.42, safety defects 0 |
| Owner and approver | Kedar (author), Lata (eval sign-off), Vasudha and Prashant (release approval) |
| Status | `prod` alias, after shadow and a 9-day canary; `3.4.1` kept as the rollback target |
| Change note | "Move chat model from GPT-5.6 to GPT-6.2 on the Responses API" |

**Versioning rules FinPulse adopted:**
- **Semantic versions with meaning.** Major: changes the output contract (format, tools, refusals). Minor: changes behaviour (new instruction, new few-shot example). Patch: wording only, expected to be neutral.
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
- Prompts reference **few-shot examples**, which are data. Version them too, and check them for overlap with the golden set (Q15).
- Keep prompts out of the application binary so you can roll back a prompt without redeploying code, but **not** out of the release process. "Hot-editable in production" is how month 4 happened.
- Several products can store prompts for you. The tool matters less than the rules: immutable versions, linked eval results, approvals and trace IDs.

**Red flags:**
- Prompts as inline string literals scattered through the code.
- "It's just a wording change, it doesn't need testing."
- No record of which prompt version produced a given answer.

**Interviewer follow-up:** *How do you roll back a bad prompt in production?*

**Answer:** Point the `prod` alias back at the previous version, which already passed the gate. Because versions are immutable and the previous one is still in the registry, rollback is an alias flip: FinPulse's hosts pick it up within 60 seconds, with no redeploy. FinPulse also re-runs the golden set on the rollback target in the background, to make sure nothing else (such as the model version) has moved since it was last tested.

**Interviewer follow-up:** *Two teams want to edit the same system prompt. How do you avoid conflicts?*

**Answer:** Split it into composable, separately versioned blocks: a shared safety and compliance block owned by Prashant's team, a product block owned by the Pulse Assist team, and per-intent instructions. The release manifest pins each block's version. A change to the shared block re-runs the golden sets of every product that uses it.

---

### Q12. How do you set evaluation thresholds for a release gate?

**Short answer:** Start from **risk and baseline**, not from a round number. Measure the current production version on the golden set, look at the business cost of each failure type, and set: **absolute floors** for safety (zero tolerance for safety defects), **absolute minimums** for core quality (for example Groundedness mean ≥ 4.0 out of 5 and at least 90% of cases at 4 or above), and **regression tolerances** against the baseline so small, real drops are caught. Use per-slice thresholds for high-risk intents, and check that the gap between pass and fail is bigger than your measurement noise.

**Full answer:**

A threshold is a **safety rail height**. Set it too low and people fall. Set it too high and nobody can use the stairs. You decide the height from how far the fall is and how tall the people are, not from a nice round number.

**FinPulse's gates for Pulse Assist:**

| Gate | Threshold | Type | Why this number |
|---|---|---|---|
| Groundedness (mean) | ≥ 4.0 / 5 | Absolute minimum | Baseline after month-1 fixes was 4.3; 4.0 leaves room for noise but blocks real drops |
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

Same mean. But version B has **60 answers scoring 1**, which are confident fabrications. The pass-rate gate (at exactly 90%) barely lets it through, and the per-slice gate catches it: 41 of those 60 sit in the "fees" slice, where FinPulse requires a pass rate of at least 95%.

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

**Check the threshold against noise.** If the baseline scores 4.31, 4.27 and 4.35 on three runs of the same version, its run-to-run noise is about ±0.04. A regression tolerance of 0.02 would fail good builds at random. FinPulse uses 0.10 on the mean and 2 points on the pass rate, both comfortably above the noise. Tier 2 covers how to test whether a drop is statistically real ([Q24](#llmops-interview-tier2)).

> **Interview tip:** never say "we'll use 0.8" without saying where it came from. Say "baseline, noise, cost of failure, then a number".

**What great candidates add:**
- Thresholds belong to the **evaluator version**. If you change the judge prompt or model, the scale shifts and every threshold must be re-derived against the baseline.
- Some failures deserve **hard blocks** regardless of averages: a single answer that quotes another customer's data, or a single tool call that changes a limit without confirmation.
- Gates should produce a **report**, not just red or green: which slices moved, which cases flipped, with links to traces. That's what makes a failed gate fixable.

**Red flags:**
- One global threshold for everything.
- Thresholds set by the team being gated, after seeing the results.
- No allowance for noise, so the gate fails randomly and people learn to override it.

**Interviewer follow-up:** *The gate failed by 0.01 on Relevance, and the release fixes a production bug. What do you do?*

**Answer:** Don't quietly override it. Look at the report: if the drop is inside the measured noise, re-run; if it's real, see which slice moved. If the bug fix is urgent and the drop is small and understood, the owner (Lata) can grant a **documented exception** with an expiry, recorded in the registry. The exception process is part of the gate design. Gates without one get bypassed.

**Interviewer follow-up:** *Why is the safety threshold zero when nothing else is?*

**Answer:** Because the cost is asymmetric. A slightly less relevant answer costs a bit of customer patience. A single answer that tells a customer how to get a fee waived through a loophole, or that shows another customer's data, costs money, trust and possibly a regulator's attention. The golden set's safety slice is designed so that a correct system should get every case right. If it doesn't, the release doesn't ship.

---

### Q13. What are TTFT and TPOT, and why track them separately from total latency?

**Short answer:** **TTFT**, time to first token, is the time from sending the request to receiving the first output token. It's dominated by queueing, retrieval and **prefill** (the model reading the whole prompt), so it grows with prompt length. **TPOT**, time per output token, is the average gap between output tokens after the first; it's the **decode** speed. Total latency ≈ TTFT + TPOT × (output tokens − 1). Track them separately because they fail for different reasons and have different fixes, and because with streaming, TTFT is what the user actually feels.

**Full answer:**

Ordering in a restaurant: **TTFT** is how long until the first plate arrives; **TPOT** is the gap between courses after that. A slow kitchen start and a slow waiter are different problems. If you only time the whole meal, you can't tell which one to fix.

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

**FinPulse, month 5:** TTFT degraded and nobody noticed, because the dashboard showed **average total latency**, which barely moved. Mukesh then split the metrics by percentile:

| Metric | Month 3 | Month 5 | Reading |
|---|---|---|---|
| Mean end-to-end latency | about 9.2 s | about 9.1 s | Looks fine, even slightly better |
| p50 TTFT | 0.9 s | 3.4 s | Users stare at a blank bubble |
| p95 TTFT | 1.6 s | 6.8 s | The tail is worse still |
| p50 TPOT | 22 ms | 22 ms | Decode unchanged |
| Mean output tokens | 380 | 260 | Why the total hid it |

Changes had landed that cancelled out. A month-4 prompt change asked for shorter answers, cutting output from about 380 tokens to 260. Meanwhile retrieval had been widened from 5 to 12 chunks, tripling the prompt the model must read before its first word, and at peak the deployment hit its tokens-per-minute limit, so requests were retried with back-off before generation even started. With the medians: 0.9 + 0.022 × 379 ≈ 9.24 s before, 3.4 + 0.022 × 259 ≈ 9.10 s after. TPOT was unchanged, which pointed straight at prefill and queueing, not the model.

| Symptom | Likely cause | Fix |
|---|---|---|
| High TTFT, normal TPOT | Long prompts, cache misses, queueing, slow retrieval, reasoning before first output | Trim context, keep stable prefixes first, cache, check gateway and retrieval spans |
| Normal TTFT, high TPOT | Busy or throttled deployment, a larger model, long outputs | Capacity, a smaller model for easy intents, output limits |
| Both high | Overloaded deployment or region | Capacity, load balancing, spillover |

> **Watch out!** Reasoning models generate reasoning tokens before the first visible token, so TTFT includes thinking time. Compare TTFT only within the same model and reasoning setting.

**What great candidates add:**
- Always use **percentiles** (p50, p95, p99), never averages alone. LLM latency has long tails.
- Measure TTFT **at the client** as well as at the model, so gateway and network time are visible. On Azure, put both in OpenTelemetry spans and query them in Application Insights.
- **Streaming** doesn't change total latency, but it makes TTFT the experience. A 1-second TTFT with a 6-second stream feels faster than a 4-second wait for a full answer.

**Red flags:**
- Tracking only mean end-to-end latency.
- "Latency is the model's problem."
- Not knowing that prompt length drives TTFT.

**Interviewer follow-up:** *What SLO would you set for TTFT?*

**Answer:** From user research and the baseline, not a guess: FinPulse set p95 TTFT under 1.5 s for Pulse Assist on the web, measured at the gateway, with an alert when the burn rate is high. Exact SLO design and burn-rate alerting are covered in the [Observability and SRE track](#sre-story).

**Interviewer follow-up:** *How would TTFT and TPOT change if you routed easy questions to a smaller model?*

**Answer:** Usually both drop, because smaller models prefill and decode faster. But measure it: routing adds a classification step before the call, which adds to TTFT. Tier 2's [model routing question](#llmops-interview-tier2) covers how to keep quality on the routed path.

---

## Data quality and safety basics

### Q14. When do you use synthetic data for evaluation, and what can go wrong?

**Short answer:** Use synthetic data to **fill gaps** real traffic can't: new products with no history, rare but high-risk intents, edge cases, multi-turn flows and adversarial probes. Generate it from your own documents and personas, have humans review it, tag it as synthetic, and cap its share of the golden set. The risks are that it's **too clean**, sounds like the model that wrote it, misses how real customers phrase things, carries wrong "expected answers", and can leak into prompts or training data.

**Full answer:**

Synthetic data is **flight-simulator time**. Pilots train on engine fires in the simulator because waiting for a real one is a bad plan. But nobody gets a licence on simulator hours alone.

**FinPulse, week 2:** with zero labelled data, Lata used a model to generate questions from each policy document: "write five questions a customer might ask that this section answers, in different styles". The first batch of 1,000 looked great and was mostly useless: perfectly spelled, one question per message, written in the policy's voice, and 61% about fees because the fee schedule is the longest document. Real customers write "why did i get charged extra in mexico on my plat card??".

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
| **Use a different model family to generate than the one you're testing** | Reduces "the model is grading its own homework" effects |
| **Human-review every case and its expected answer** | Generated expected answers are often subtly wrong |
| **Tag, cap and report separately** | 150 of 600 (25%); synthetic and real scores are reported side by side |
| **Keep synthetic out of prompts and training data** | Otherwise you get contamination (Q15) |

**A useful check:** if your system scores much **higher** on synthetic cases than real ones, the synthetic set is too easy or contaminated. In week 2, a candidate prompt scored a 96% groundedness pass rate on the first 1,000 synthetic cases and 78% on 120 real seed cases. Part of that gap was contamination (Q15); most of the rest was questions that sounded like the documents, not like customers.

**On Azure:** the `azure-ai-evaluation` SDK has included simulators for generating test conversations, including adversarial ones; check the current docs for the class names and what they support today. Archana's adversarial cases for the red-team slice use the AI Red Teaming Agent, which is built on PyRIT and is still treated as preview.

**What great candidates add:**
- Synthetic data is strongest for **coverage**, weakest for **realism**. Use real data to tell you **how** people ask, and synthetic data to cover **what** they haven't asked yet.
- **Multi-turn** synthetic conversations ("I want to dispute a charge" → "which one?" → "the $89 one from Tuesday") test things single questions can't.
- Record the generator model, its version and the generation prompt. When the generator changes, the synthetic slice may change character.

**Red flags:**
- "We generated 10,000 cases, so coverage is solved."
- Accepting generated expected answers without review.
- Using the same model to generate, answer and judge.

**Interviewer follow-up:** *How do you know your synthetic questions look like real ones?*

**Answer:** Compare them. Embed real and synthetic questions and check they overlap in the same clusters, compare length and typo rates, and run a quick blind test: can an annotator tell which is which? If they can, 90% of the time, the synthetic set needs messier phrasing.

**Interviewer follow-up:** *A new product launches tomorrow with zero traffic. What does your eval set look like?*

**Answer:** Mostly synthetic, generated from the product documents and reviewed, plus a handful of cases written by Sunil's support team from beta-tester questions, plus adversarial probes. It's explicitly temporary: after two weeks of traffic, real cases replace most of the synthetic ones.

---

### Q15. What is evaluation contamination, and how do you detect and prevent it?

**Short answer:** Contamination is when **test cases, or near-copies of them, leak into what the system learns or sees**: few-shot examples in the prompt, the retrieval corpus, fine-tuning data, or the base model's pretraining data for public benchmarks. Scores go up because the system has seen the answers, not because it got better. Detect it with exact and near-duplicate checks (n-gram overlap, embedding similarity) between the golden set and every input source, and by comparing scores on clean vs suspect cases. Prevent it with separate ownership, a held-out slice and automated overlap checks in CI.

**Full answer:**

Contamination is **the exam paper leaking to the class**. The marks go up. The students didn't learn anything.

**FinPulse, week 2:** while fixing the dispute-window bug, Kedar added 12 worked question-and-answer pairs to the system prompt as few-shot examples. He took them from the newly generated synthetic file, which was the only labelled data around. Nobody noticed that the same file was also the evaluation set.

**How Lata found it:** the candidate prompt's groundedness pass rate on the 1,000 synthetic cases jumped from 74% to 96%, while on 120 real seed cases it moved only from 74% to 78%. She read the perfect scores, then had every synthetic question embedded and compared with the 12 few-shot questions, flagging pairs with cosine similarity above 0.92.

| What she found | Cases |
|---|---|
| Verbatim copies of a few-shot example | 12 |
| Near-duplicates of a few-shot example (cosine above 0.92) | 128 |
| Clean, but written in the documents' language | 702 |
| Clean and in customer language | 158 |
| **Total** | **1,000** |

A 22-point jump on the synthetic set against 4 points on real questions, inside the noise for 120 cases, is the alarm. 140 of the 1,000 cases were the exam paper printed inside the textbook.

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
| **Retrieval corpus** | A FAQ page that contains the exact golden question and answer | Fine if the FAQ is genuinely part of the product; but mark those cases, because they test lookup, not reasoning |
| **Fine-tuning data** | Golden cases used as training examples | Hash-based exclusion list applied to every training export |
| **Base model pretraining** | Public benchmarks seen during training | Don't trust public benchmark scores for your use case; use private, recent cases |
| **Judge prompt** | Golden reference answers pasted into the judge's examples | Calibrate the judge on a separate set |

> **Watch out!** Contamination makes every later comparison unfair too. If version A was scored on a contaminated set and version B on a clean one, B looks like a regression even when it's better. When you clean the set, **re-score the baseline**.

> 🔗 **Deep dive:** [Chapter 2 · Golden evaluation datasets and synthetic data](#llmops-golden-datasets) has the full week-2 story and the CI overlap check.

**What great candidates add:**
- **Canary strings**: a unique marker in each golden file (for example a random GUID in a comment) makes it easy to detect if the set ever ends up in a training export or a prompt.
- A **held-out slice** that only Lata's team can read gives an uncontaminated number even if the main set leaks.
- Not all overlap is wrong. If customers ask the exact FAQ question, testing it is fine. Contamination is about the test **sharing its answers with the system**, not about realistic overlap with real content.

**Red flags:**
- "We use the golden set as few-shot examples because they're our best examples."
- Trusting a public leaderboard score as evidence for your domain.
- Never checking overlap because "we'd have noticed".

**Interviewer follow-up:** *Why was the synthetic slice where it showed up first?*

**Answer:** Because the few-shot examples were taken from the synthetic set, so its cases had near-twins in the prompt. Real cases were phrased by customers and rarely matched. A slice suddenly beating the others is one of the best contamination alarms you have.

**Interviewer follow-up:** *How do you fix a contaminated set without losing the work?*

**Answer:** Separate the roles, then rebuild what you score against. FinPulse split its data into a dev split (`pulse-dev-v3`, 300 cases) that prompt authors may borrow few-shot examples from, the gate set `pulse-golden-v3`, and a sealed split (`pulse-sealed-v1`, 100 cases) that only Lata runs, monthly. The contaminated synthetic cases didn't go into the gate set; its 150 synthetic cases were regenerated, deduplicated and reviewed. Then the baseline was re-run on `v3` so every later comparison is fair.

---

### Q16. What basic guardrails would you put around a customer-facing LLM assistant?

**Short answer:** Layers, because no single control is enough: **input** guardrails (Prompt Shields for direct and indirect prompt attacks, harmful-content filters, size limits and personal-data handling), **output** guardrails (content filters, groundedness and citation checks, sensitive-data leakage checks), **action** guardrails for agents (tool allow-lists, human confirmation for write actions, business rules enforced in code, not in the prompt), and **gateway** controls (authentication, token limits per tenant). Decide per guardrail whether it fails open or closed, and log every block.

**Full answer:**

Guardrails are like **airport security**: a check at the entrance, a check at the gate, locked doors to the cockpit, and staff who can stop the plane. Any one of them can be fooled. Together they make the attacker's job hard.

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
| **Gateway** | Authentication, per-tenant token limits, gateway content safety | `apim-finpulse` validates the token, applies `llm-token-limit` keyed on the tenant, and can apply `llm-content-safety`, which returns 403 on detection |
| **Input** | Prompt Shields (user prompt attacks and document attacks), harm filters, size limits | Uploaded statements are scanned as **documents** for indirect injection |
| **Input** | Personal-data handling | Card numbers are masked before logging |
| **Action** | Tool allow-list, least privilege, confirmations | Pulse Agent can call `dispute_transaction`; changing a limit needs explicit customer confirmation |
| **Action** | Business rules in code | A fee waiver is decided by a policy service, never by the model's judgement |
| **Output** | Harm filters, citation and grounding checks, leakage checks | Answers about fees must cite a current policy document, or they're replaced with a safe fallback |

**Facts worth knowing for Azure:**
- In Foundry, Content Safety features are configured as **guardrails**.
- **Prompt Shields** detects user prompt attacks (formerly called jailbreak risk detection) and document attacks (indirect injection). It reads as GA. In Foundry guardrails, user prompt attack detection is on by default and **document attack detection is off by default**, so you must turn it on for content such as uploaded statements.
- Don't send your **system prompt** to Prompt Shields: it causes false positives. And the models are trained mainly on English, so test other languages separately.
- Content Safety **groundedness detection** is still preview and retires on 2027-04-30.

**FinPulse's month 6, in one sentence:** a jailbreak persuaded Pulse Agent to waive a fee, and an indirect injection arrived inside an uploaded statement. Both were possible because the fee waiver was a tool the model could call on its own judgement, and document attack detection was off. The fixes were a guardrail **and** a design change: waivers moved behind a policy check in code.

> **Aha!** The strongest guardrail is often not a filter at all. It's removing the model's **ability** to do the dangerous thing. A filter catches 95% of attacks. A tool that doesn't exist catches 100%.

> 🔗 **Deep dive:** prompt injection mechanics are in the Security track's [LLM01 Prompt Injection](#sec-owasp-llm/h-llm01-prompt-injection) and [LLM06 Excessive Agency](#sec-owasp-llm/h-llm06-excessive-agency). The Azure AI Playbook's [Prompt Shields guard](#azure-production/h-guard-4-prompt-shields-the-injection-bouncer) shows the beginner set-up. [Chapter 8 · Runtime guardrails, red teaming and adversarial defence](#llmops-guardrails) covers the production design.

**What great candidates add:**
- **Fail closed or open, deliberately.** If Content Safety times out, does Pulse Assist answer anyway? For a general FAQ, maybe fail open with logging. For Pulse Agent's write tools, fail closed.
- **Measure guardrails too.** Every guardrail has false positives (blocking good customers) and false negatives. Put both in the golden set: the 50 adversarial cases test misses, and benign cases that look suspicious ("how do I block my card?") test over-blocking.
- Guardrails add **latency**. Run independent checks in parallel and keep heavy output checks for high-risk intents.

**Red flags:**
- "The system prompt tells the model not to do bad things."
- Only an input filter, nothing on output or actions.
- Letting the model decide fee waivers or limit changes on its own.

**Interviewer follow-up:** *Why isn't the system prompt a guardrail?*

**Answer:** Because it's in the same channel as the attack. The model reads the system prompt and the user's text as tokens in one context, and a clever user message can outweigh the instructions. A system prompt sets behaviour for honest users; guardrails have to work against dishonest ones, so they must sit **outside** the model: in Content Safety, at the gateway and in code.

**Interviewer follow-up:** *How do you know your guardrails work?*

**Answer:** Test them like features. FinPulse's golden set has 50 adversarial cases, and the gate requires a safety defect rate of 0% and an attack success rate below 2% on red-team runs. Archana's team also runs scheduled red teaming in Foundry, and every production block is logged with its category so Mukesh can watch block rates for sudden changes.

**Interviewer follow-up:** *Isn't all this too slow for a chat assistant?*

**Answer:** Not if it's designed for latency. Input checks run in parallel with retrieval, output checks run on the streamed answer in chunks or only for high-risk intents, and the cheapest checks (size limits, allow-lists, rules in code) cost microseconds. FinPulse's guardrails added about 150 ms at p50 in its own measurements, which was acceptable inside the 1.5 s TTFT target.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| LLMOps vs MLOps in one line? | You ship a versioned system (prompt, model version, retrieval, tools, guardrails), not just a model, and you grade open-ended output. |
| Test non-deterministic output how? | Test properties, not strings; repeat runs; measure consistency. |
| `pulse-golden-v3` make-up? | 600 cases: 400 real, 150 synthetic, 50 adversarial. |
| Margin of error at 92% on 600 cases? | About ±2.2 points (95%). |
| Recall@K? | Relevant in top K ÷ total relevant. |
| Precision@K? | Relevant in top K ÷ K. |
| MRR? | Mean of 1 ÷ rank of the first relevant result; 0 if none. |
| NDCG? | DCG of your ranking ÷ DCG of the ideal ranking, with log₂(rank + 1) discount and graded relevance. |
| Month-1 fee query: R@5, P@5, RR, NDCG@5? | 0.67, 0.40, 0.50, 0.536. |
| RAG triad legs? | Context relevance, groundedness, answer relevance. |
| Groundedness compares? | The answer to the retrieved context. |
| Relevance compares? | The answer to the question. |
| A refusal is…? | Perfectly grounded and usually irrelevant. |
| RAGAS name for groundedness? | Faithfulness. |
| RAGAS name for answer relevancy now? | Response Relevancy. |
| Offline eval is for…? | Gating releases on a fixed set. |
| Online eval is for…? | Discovering real-world failures on sampled traffic. |
| Judge every live request? | No: sample, and run asynchronously. |
| Prompt versions should be…? | Immutable, in a registry, bound to a release manifest, on every trace. |
| FinPulse quality gates? | Groundedness mean ≥ 4.0 / 5, ≥ 90% of cases at 4+, Relevance ≥ 4.0, safety defects 0%, ASR < 2%. |
| Why mean **and** pass rate? | The mean hides a tail of bad answers. |
| TTFT driven by? | Queueing, retrieval and prefill (prompt length, cache misses). |
| TPOT formula? | (Total latency − TTFT) ÷ (output tokens − 1). |
| Prompt cache needs? | Identical first 1,024 tokens; keep dynamic content at the end. |
| Synthetic share in FinPulse's set? | 150 of 600 (25%), tagged and reported separately. |
| Contamination alarm? | One slice suddenly scoring far above the others. |
| Prompt Shields document attacks in Foundry? | Off by default: turn them on for uploads. |
| Send the system prompt to Prompt Shields? | No: it causes false positives. |
| Groundedness detection retires? | 2027-04-30 (preview). |
| Best guardrail for fee waivers? | Business rules in code, not the model's judgement. |

## Where to go next

- [Tier 2](#llmops-interview-tier2): LLM-as-a-judge design and biases, kappa calibration, CI eval gates and flakiness, significance testing, shadow vs canary, OpenTelemetry GenAI tracing, drift, semantic caching, token limits and routing.
- [Tier 3](#llmops-interview-tier3): agent evaluation, red teaming, AI FinOps and global compliance.
- [The FinPulse AI story and cross-link map](#llmops-story) and the [LLMOps and AI evaluation cheat sheet](#llmops-cheatsheet).
- Chapters: [why DevOps and MLOps break](#llmops-why), [golden datasets](#llmops-golden-datasets), [evaluating RAG](#llmops-rag-eval), [LLM-as-a-judge](#llmops-llm-judge), [agent evaluation](#llmops-agent-eval), [CI/CD gates](#llmops-cicd-gates), [telemetry and drift](#llmops-telemetry), [guardrails and red teaming](#llmops-guardrails), [AI FinOps](#llmops-finops), [governance](#llmops-governance).
- Related tracks: [the RAG and LLM Applications track](#rag-story) (how to build what this track evaluates), [Azure AI Playbook: evaluation basics](#azure-production/h-7-evaluation-prove-it-don-t-feel-it), [Azure AI Playbook: tokens and cost](#azure-tokens-cost), [Security: OWASP Top 10 for LLMs](#sec-owasp-llm), [Agentic SDLC: evaluating agents](#agentic-evals), [Enterprise Architecture: evaluation evidence](#ea-data-ai/h-evaluation-evidence-prove-it-don-t-feel-it).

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
