---
title: Interview bank · Tier 2, judge biases, CI/CD gates, tracing and semantic caching
track: LLMOps and AI Evaluation
date: 2026-12-02
summary: Twenty-two applied LLMOps questions, from LLM-as-a-judge design, position, verbosity and self-preference bias, pairwise vs pointwise scoring and kappa calibration to CI eval gates, flaky evals, significance testing, shadow vs canary, model deprecation, OpenTelemetry GenAI tracing, PII in traces, online sampling, drift, the 98% groundedness puzzle, semantic caching, per-tenant token limits, model routing, cost per resolution, Prompt Shields and attack success rate, each with a FinPulse answer and interviewer follow-ups.
---

## In short

This is part 2 of the LLMOps and AI Evaluation interview bank: **Q17–Q38**. Tier 1 asked "do you know the metrics?" Tier 2 asks the harder question: **can you run evaluation as a production system?** That means judges you can trust, gates that don't flap, traces that don't leak, caches that don't serve one customer's answer to another, and bills that don't arrive as a surprise.

> **Aha!** In Tier 2, every good answer names **the thing that measures** and **the way the measurement lies**. "We use an LLM judge" scores little. "We use a judge from a different model family, swap answer order to cancel position bias, and re-check its agreement with Prashant's reviewers every month, because in month 2 its kappa was 0.31" scores well.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Measurement honesty** | You say how your metric can be wrong: bias, noise, sampling, contamination. |
| **Statistical sense** | You can tell a real regression from noise, and say how many cases you need. |
| **Production realism** | You know what runs synchronously, what runs sampled, and what it costs. |
| **Platform depth** | You know Foundry evaluation, OpenTelemetry GenAI conventions, APIM AI gateway policies and Content Safety, and hedge what changes often. |
| **Proportionality** | You don't add a judge, a cache or a router without measuring what it buys. |

### The answer framework

Same five beats as [Tier 1](#llmops-interview-tier1), with a "how it lies" beat added:

```mermaid
flowchart TB
  M["1 · Metric or control<br/>What you measure or enforce"]
  H["2 · How it lies<br/>Bias, noise, leakage, sampling error"]
  C["3 · Correction<br/>Calibration, swaps, repeats, partitions"]
  T["4 · Threshold and cost<br/>What passes, what it costs to run"]
  E["5 · Evidence<br/>Traces, reports and dashboards on Azure"]
  M --> H --> C --> T --> E
```

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| [Tier 1](#llmops-interview-tier1) | Q1–Q16 | Core metrics, the RAG triad, prompt versioning and basic guardrails |
| **Tier 2 (this page)** | Q17–Q38 | Judge biases, CI/CD gates, tracing, drift and semantic caching |
| [Tier 3](#llmops-interview-tier3) | Q39–Q56 | Agent evaluation, red teaming, AI FinOps and global compliance |

```mermaid
timeline
  title FinPulse incidents behind the Tier 2 questions
  Month 2 : Judge prefers long answers : Kappa with compliance reviewers 0.31
  Month 4 : Model upgrade breaks 30 percent of answers : Prompt edit merged with no gate
  Month 5 : Card numbers in trace logs : TTFT drift and embedding drift unnoticed
  Month 6 : Jailbreak waives a fee : Red team finds 14 percent ASR
  Month 7 : 120K dollar weekend token bill : No cache and no tenant limits
```

Keep the [LLMOps and AI evaluation cheat sheet](#llmops-cheatsheet) open. For the story, start with [the FinPulse AI story](#llmops-story).

> **Try this yourself:** answer each interviewer follow-up out loud before reading the full answer. Tier 2 interviewers spend most of their time in follow-ups.

---

## LLM-as-a-judge

### Q17. How would you design an LLM-as-a-judge evaluator for Pulse Assist?

**Short answer:** Treat the judge as a **measuring instrument** you build, version and calibrate. Give it one criterion per prompt, an explicit rubric with anchored score levels and examples, the inputs it needs (question, retrieved context, answer, and a reference when you have one), and ask for **reasoning before the score** in a structured output. Use a capable model, preferably from a different family than the generator, with low-variance settings. Version the judge prompt and model together, and before trusting it, measure its agreement with human reviewers on a labelled calibration set.

**Full answer:**

An LLM judge is a **new examiner**. Before you let them mark real exams, you give them a marking scheme, have them mark papers your senior examiners already marked, and check they agree. You also don't let them mark their own children's papers.

```mermaid
flowchart LR
  IN["Inputs:<br/>question, context,<br/>answer, reference"] --> P["Judge prompt<br/>one criterion,<br/>anchored rubric"]
  P --> J["Judge model<br/>pinned version,<br/>different family"]
  J --> O["Structured output:<br/>reasoning, then score"]
  O --> V["Validate JSON,<br/>retry on parse error"]
  V --> S["Score stored with<br/>judge version ID"]
  CAL["Calibration set<br/>labelled by humans"] --> K["Kappa check"]
  S --> K
```

**The design choices, and why:**

| Choice | FinPulse decision | Why |
|---|---|---|
| **One criterion per call** | Separate judges for groundedness, relevance, compliance tone and completeness | Combined prompts let one criterion bleed into another |
| **Anchored rubric** | Each score level described in words, with an example answer at levels 1, 3 and 5 | Without anchors, "4" means different things on different days |
| **Reasoning first** | The output schema puts `reasoning` before `score` | The score is conditioned on the reasoning, and you can audit it |
| **Reference when available** | Lata's expected facts are passed in for golden cases | Turns a vague "is this good?" into "are these facts present?" |
| **Structured output** | JSON schema with `score` as an integer from 1 to 5 | Free text such as "about a 4" can't be parsed reliably |
| **Different model family** | The judge comes from a different family than Pulse Assist's model, chosen from the Foundry catalogue | Reduces self-preference bias (Q19) |
| **Versioned** | `pulse-judge-groundedness@3` = prompt + model + version | A changed judge means a changed scale |

**Running it on Azure:** the `azure-ai-evaluation` SDK (1.18.3 at the last check) runs built-in evaluators such as Groundedness and Relevance plus your own code-based or prompt-based ones. Cloud evaluations run through the Foundry SDK (`azure-ai-projects`) with `builtin.*` evaluator IDs, and Foundry lists a **Rubric** evaluator in preview. Check the current docs for exact class names.

> 🔗 **Deep dive:** [Chapter 4 · LLM-as-a-judge, rubrics and human calibration](#llmops-llm-judge) builds the judges end to end. The Agentic SDLC track's [LLM-as-judge rubric](#agentic-evals/h-4-the-llm-as-judge-rubric) shows the same idea applied to coding agents.

**What great candidates add:**
- Prefer **analytic** rubrics (a checklist of yes/no items that add up to a score) over **holistic** ones ("rate the overall quality"). They agree with humans better and tell you *what* failed.
- Zheng et al.'s MT-Bench paper (2023) showed strong judges can reach agreement with human preferences comparable to agreement between humans, **and** documented position, verbosity and self-enhancement biases. Cite both halves.

**Red flags:**
- "We ask the model to rate the answer from 1 to 10."
- Using the generator model as its own judge with no calibration.

**Interviewer follow-up:** *Why ask for reasoning before the score instead of after?*

**Answer:** Because the model generates left to right. If the score comes first, the reasoning becomes a justification of a number already chosen. Reasoning first means the score is conditioned on an analysis, which in FinPulse's tests raised agreement with human reviewers noticeably. It also gives Lata an audit trail when a score looks wrong.

**Interviewer follow-up:** *When would you not use an LLM judge at all?*

**Answer:** When a deterministic check works: exact tool arguments, JSON validity, presence of a required disclosure string, a citation pointing at a current document ID, a number matching the policy table. Those are free, instant and never biased. FinPulse uses judges only for what code can't decide, such as whether an explanation actually answers the question.

---

### Q18. What is position bias in an LLM judge, and how do you correct it?

**Short answer:** In pairwise comparison, a judge tends to favour the answer in a particular **position**, often the first, regardless of quality. Correct it by **judging every pair twice with the order swapped**: count a win only when the judge prefers the same answer in both orders, and treat disagreements as ties. Report the **position consistency rate** as a health metric for the judge. In pointwise scoring there's a cousin: the order of chunks or criteria in the prompt can sway the score, so keep the layout fixed.

**Full answer:**

It's the **"first CV on the pile"** effect. Interviewers who see a candidate first often remember them more kindly. Fair panels shuffle the order and see whether their opinion survives.

**FinPulse, month 2:** FinPulse was testing a cheaper model from a different provider for simple questions. Lata ran a pairwise test on 150 golden questions: the GPT-6.x generator's answer (A) against the cheaper model's (B), judged by the GPT-6.x judge. With A shown first, A won 100 times (67%). Then she ran every pair again with the order swapped, and the judge changed its verdict on 33 of the 150 pairs (22%).

```mermaid
sequenceDiagram
  participant H as Eval harness
  participant J as Judge model
  H->>J: Question, Answer 1 is A, Answer 2 is B
  J-->>H: Prefers Answer 1, so A
  H->>J: Question, Answer 1 is B, Answer 2 is A
  J-->>H: Prefers Answer 1, so B
  Note over H: Inconsistent, so record a tie
  H->>H: Count only consistent wins
```

**The swap-and-agree result on 200 pairs:**

| Outcome | Count |
|---|---|
| A preferred in both orders | 67 |
| B preferred in both orders | 50 |
| Inconsistent (judge flipped with order) | 33 |
| **Position consistency rate** | (67 + 50) ÷ 150 = **78%** |
| **Win rate for A on consistent pairs** | 67 ÷ 117 = **57.3%** |

So the honest conclusion was "A wins 57% of the pairs the judge can decide", not "A wins 67% of the time", which is what the single-order run claimed (100 ÷ 150). And part of the remaining 57% was self-preference (Q19), not quality.

**Other corrections:**
- **Randomise and balance** order across the run so any leftover bias averages out.
- **Label answers neutrally** ("Response X" and "Response Y"), not "baseline" and "candidate".
- **Check the judge on identical pairs.** Put the same answer in both slots. A fair judge should call it a tie nearly every time. FinPulse's first judge picked "Answer 1" 67% of the time on identical pairs.

**What great candidates add:**
- Swapping doubles the judge cost of pairwise runs. That's usually worth it: an uncorrected comparison is worse than none, because it gives false confidence.
- A low consistency rate is itself a finding. It often means the two answers are genuinely close, or the rubric is vague. Fix the rubric before buying a bigger judge.

**Red flags:**
- Running pairwise comparisons in one fixed order.
- Reporting win rates without ties or a consistency rate.

**Interviewer follow-up:** *Why not just randomise the order once per pair and skip the swap?*

**Answer:** Randomising removes the bias from the **average** over many pairs, but each individual verdict is still contaminated, and you can't tell which ones. Swapping gives you a per-pair consistency check, so you know which verdicts to trust and which pairs are genuinely too close to call. If budget forces a choice, randomise across a large set and report that you did; for release decisions, swap.

**Interviewer follow-up:** *What consistency rate would worry you?*

**Answer:** On pairs where humans see a clear winner, anything well below 90% means the judge isn't reliable for that task. On FinPulse's close-call model comparison, 78% wasn't alarming on its own, because many pairs really were ties. That's why you measure consistency on a calibration set with known human preferences, not only on the pairs under test.

---

### Q19. What are verbosity bias and self-preference bias, and how did they show up at FinPulse?

**Short answer:** **Verbosity bias** is a judge's tendency to score **longer** answers higher even when the extra length adds nothing. **Self-preference** (self-enhancement) bias is a judge favouring answers produced by **its own model or model family**. Detect verbosity bias by padding good answers with neutral filler and checking whether scores rise, and by tracking the correlation between length and score. Detect self-preference by having humans and the judge compare answers from different model families blind. Mitigate with rubrics that don't reward length, length-controlled comparisons, a judge from a different family (or a panel of judges), and regular human calibration.

**Full answer:**

Verbosity bias is the **student who writes six pages** and gets a better mark than the one who answered in six lines, even though the six lines were right. Self-preference is the **teacher marking a student whose handwriting looks like their own**.

**FinPulse, month 2:** the GPT-family judge preferred longer answers and its own model family. Compliance reviewers saw it first: answers that buried the fee amount under three paragraphs of friendly context scored 9 on the judge's 1–10 scale, while crisp, correct answers scored 7. Split by length, answers over 180 words averaged **8.3** from the judge and answers under 80 words **6.6**, while compliance's pass rate ran the other way: 54% for the long answers, 71% for the short ones.

**The padding test Lata then added to the judge's regression suite** (original judge, 1–10 scale):

| Set-up | Mean judge score | Compliance pass rate |
|---|---|---|
| 100 correct, concise answers | 7.4 | 88% |
| The same 100, each padded with an 80-word neutral paragraph restating general policy | 8.2 | 80% |
| **Change from padding** | **+0.8** | **−8 points** |

Same facts, more words: the judge moved up, the humans moved down. Across the whole golden set, the Spearman correlation between answer length and judge score was 0.48. After the fixes, it was 0.08, close to the 0.05 seen in human scores.

**The self-preference experiment:** the same 150 golden questions, answered by two generator models from different families. The GPT-6.x judge (same family as generator X) and a judge from a different family each chose the better answer, and compliance reviewers checked the verdicts, blind to which model wrote each answer.

```mermaid
pie showData
  title Judge choices when answers came from two model families
  "Judge picks own family X" : 100
  "Judge picks family Y" : 50
```

The GPT-6.x judge chose family X in 100 of 150 cases (67%). The different-family judge chose X 53% of the time, and compliance's own verdicts sat close to that. A 14-point gap is the self-preference signal.

```mermaid
flowchart TB
  B["Bias suspected"] --> V{"Score rises<br/>with padding?"}
  V -->|"yes"| FV["Rubric: no credit for length<br/>plus conciseness criterion"]
  V -->|"no"| S{"Judge prefers<br/>own family, blind?"}
  S -->|"yes"| FS["Judge from another family<br/>or a judge panel"]
  S -->|"no"| P{"Verdict flips<br/>when order swaps?"}
  P -->|"yes"| FP["Swap and agree, Q18"]
  P -->|"no"| CAL["Recalibrate vs humans, Q21"]
  FV --> CAL
  FS --> CAL
  FP --> CAL
```

**What great candidates add:**
- Zheng et al. (2023) documented position, verbosity and self-enhancement bias in strong judges. Panickssery et al. (2024) showed that LLM evaluators can recognise and favour their own generations. Cite them as the reason you test for these biases, not as a guarantee about any current model.
- Bias **varies by model and task**. Don't import someone else's numbers. Run the padding and blind-family tests on your own data whenever you change the judge.

**Red flags:**
- "Our judge is GPT-class, so it's unbiased."
- Comparing two models using a judge from one of their families, with no correction.

**Interviewer follow-up:** *Your rubric now says "length earns no credit". How do you know it worked?*

**Answer:** Re-run the padding experiment and the length correlation. If padded answers still score higher, the instruction alone didn't work, which is common, and you need structure: an analytic checklist where each required fact is a yes/no item, so extra words have nowhere to earn points. FinPulse needed both: the instruction alone cut the padding effect from +0.8 to +0.4, and only the four-item binary checklist removed it, because a padded answer and a concise one pass exactly the same criteria.

**Interviewer follow-up:** *Can you just normalise scores by length?*

**Answer:** Crudely, but it's risky: some questions genuinely need longer answers, such as a multi-step dispute explanation. Length-controlled comparison is better. Compare answers within the same length bucket, or regress the score on length and report the length-adjusted difference. And always keep human calibration as the ground truth.

---

### Q20. Pairwise or pointwise judging: when do you use each?

**Short answer:** **Pointwise** judging scores each answer on its own against a rubric (for example 1–5 groundedness). It gives **absolute** numbers you can threshold, trend over time and use in release gates. **Pairwise** judging shows the judge two answers to the same question and asks which is better. It's more **sensitive** to small differences and closer to how humans compare, so it's better for choosing between two prompt or model versions. But it gives only relative results, costs more per comparison (especially with order swaps), and can't tell you whether **both** answers are bad. Use pointwise for gates and monitoring, pairwise for A/B decisions.

**Full answer:**

Pointwise is a **driving test**: each candidate is marked against a fixed standard, so you can say "pass" or "fail". Pairwise is a **taste test**: put two coffees side by side and ask which is better. Taste tests spot small differences well, but they can't tell you whether either coffee is drinkable.

| | Pointwise | Pairwise |
|---|---|---|
| **Question asked** | "Score this answer from 1 to 5 on groundedness" | "Which of these two answers is better for this question?" |
| **Output** | An absolute score per answer | A win, loss or tie per pair |
| **Good for** | Release gates, dashboards, trends, online monitoring | Choosing between two versions, close calls |
| **Biases to watch** | Scale drift, verbosity, leniency | Position bias (must swap), verbosity |
| **Blind spot** | Two versions both scoring 4.3 may differ in ways the scale can't show | "B is better" when both are wrong |

**FinPulse uses both, for different jobs:**

```mermaid
flowchart LR
  C["Candidate version"] --> PW["Pointwise on<br/>pulse-golden-v3"]
  PW --> G{"Absolute gates pass?<br/>Groundedness, Relevance, safety"}
  G -->|"no"| X["Blocked"]
  G -->|"yes"| PR["Pairwise vs production<br/>on 200 questions, swapped"]
  PR --> W{"Win rate vs baseline"}
  W -->|"clearly better or equal"| SHIP["Eligible to ship"]
  W -->|"clearly worse"| REV["Review: why does the gate<br/>pass but users would prefer old?"]
```

**Worked numbers, month 3:** two prompt versions both scored Groundedness 4.3 and Relevance 4.2 pointwise. Pointwise couldn't separate them. Pairwise on 200 questions, with swaps:

| Result | Count |
|---|---|
| New version wins in both orders | 81 |
| Baseline wins in both orders | 47 |
| Tie or inconsistent | 72 |

Win rate on decisive pairs: 81 ÷ 128 = **63%**. A sign test on 81 vs 47 gives p ≈ 0.003, so the preference is real. The pointwise scale was simply too coarse to show it. Lata's follow-up found why: the new version led with the answer and put caveats after it, which both humans and the judge preferred.

**What great candidates add:**
- Pairwise results can be turned into a ranking across many versions with a **Bradley–Terry** or Elo-style model, which is how arena-style leaderboards work. Useful when comparing several candidate models at once.
- A pointwise gate should always run **before** a pairwise comparison. Otherwise you can "win" against a baseline while both fail compliance.

**Red flags:**
- Using pairwise win rate as a release gate on its own.
- Pairwise without order swaps.

**Interviewer follow-up:** *Pointwise says both versions score 4.3, pairwise says the new one wins 63%. Which do you believe?*

**Answer:** Both, because they answer different questions. Pointwise says both meet the quality bar. Pairwise says users would usually prefer the new one. There's no contradiction: a 1–5 scale can't express "slightly better", and pairwise can. Ship the new one, and consider whether the pointwise rubric needs a finer criterion, such as "leads with the direct answer", if that difference matters to customers.

**Interviewer follow-up:** *How would you use human reviewers with pairwise judging?*

**Answer:** Humans are fast at pairwise choices, faster than at assigning calibrated 1–5 scores. FinPulse's reviewers do pairwise on a 50-pair sample for each major release, and those labels double as calibration data for the pairwise judge: the judge's agreement with the reviewers' choices is tracked like kappa.

---

### Q21. How do you calibrate an LLM judge against humans? Explain Cohen's kappa with numbers.

**Short answer:** Take a **calibration set** labelled independently by qualified humans, have the judge label the same items, and measure agreement **beyond chance** with **Cohen's kappa**: κ = (p_o − p_e) ÷ (1 − p_e), where p_o is the observed agreement and p_e is the agreement you'd expect by chance from each rater's label rates. Raw percent agreement is misleading when one label dominates. For ordinal 1–5 scores, use **weighted kappa**. If kappa is low, improve the rubric and re-measure; FinPulse went from **0.31** to **0.72** by redesigning the rubric. Also measure humans against each other, which sets the ceiling.

**Full answer:**

Calibration is checking a **new bathroom scale** against weights you know. Kappa is the reading that says "how much better than random is this scale at agreeing with the reference?"

**FinPulse, month 2:** the judge's compliance scores disagreed with Prashant's compliance reviewers. On 200 fee and limit answers, each labelled compliant (pass) or non-compliant (fail):

**Before the rubric redesign:**

| | Reviewer: pass | Reviewer: fail | Judge total |
|---|---|---|---|
| **Judge: pass** | 110 | 51 | 161 |
| **Judge: fail** | 10 | 29 | 39 |
| **Reviewer total** | 120 | 80 | 200 |

- Observed agreement: p_o = (110 + 29) ÷ 200 = **0.695**
- Chance agreement: p_e = (161 × 120 + 39 × 80) ÷ 200² = (19,320 + 3,120) ÷ 40,000 = **0.561**
- κ = (0.695 − 0.561) ÷ (1 − 0.561) = 0.134 ÷ 0.439 = **0.31**

69.5% agreement **sounds** fine. Kappa says most of it is what you'd get by chance, given that both raters say "pass" most of the time. And the table shows **where** they disagree: 51 answers the judge passed and the reviewers failed, against only 10 the other way. The judge was lenient on exactly the cases compliance cares about.

**What Lata changed in the rubric:**
- From a holistic "is this compliant? 1–5" to an **analytic checklist** of the required disclosures (amount, when it applies, where to read the policy) and forbidden statements (promising a dispute outcome, implying a fee waiver).
- **Anchors** with real FinPulse examples at each level, chosen from the 51 lenient disagreements.
- **Reasoning before the score**, and the reviewers' written guideline pasted in almost word for word.

**After the redesign**, on a fresh, held-out 200-item calibration set:

| | Reviewer: pass | Reviewer: fail | Judge total |
|---|---|---|---|
| **Judge: pass** | 106 | 13 | 119 |
| **Judge: fail** | 14 | 67 | 81 |
| **Reviewer total** | 120 | 80 | 200 |

- p_o = (106 + 67) ÷ 200 = **0.865**
- p_e = (119 × 120 + 81 × 80) ÷ 40,000 = (14,280 + 6,480) ÷ 40,000 = **0.519**
- κ = (0.865 − 0.519) ÷ (1 − 0.519) = 0.346 ÷ 0.481 = **0.72**

The errors are now balanced: 13 lenient, 14 strict.

```mermaid
flowchart LR
  L["Humans label<br/>200 items independently"] --> HH["Human vs human kappa<br/>sets the ceiling"]
  L --> J["Judge labels<br/>the same 200"]
  J --> K["Judge vs human kappa"]
  K --> D{"Close to<br/>the ceiling?"}
  D -->|"no"| R["Study disagreements,<br/>fix rubric and anchors"]
  R --> J
  D -->|"yes"| U["Use judge,<br/>re-check monthly"]
```

**Reading kappa:** the Landis and Koch (1977) bands are a rough convention: 0.21–0.40 "fair", 0.41–0.60 "moderate", 0.61–0.80 "substantial". The real benchmark is **human vs human** agreement. FinPulse's two compliance reviewers agreed at κ = 0.81, so a judge at 0.72 is close to the ceiling. FinPulse's rule: a judge gates releases only at κ ≥ 0.70 on a held-out set; 0.61–0.69 is advisory.

**What great candidates add:**
- For 1–5 scales use **weighted kappa** (linear or quadratic weights), so a 4 vs 5 disagreement counts less than a 1 vs 5. For more than two raters, Fleiss' kappa or Krippendorff's alpha.
- The calibration set must be **separate** from the examples in the judge prompt, or you're measuring memory, not judgement. Same contamination rule as Tier 1's [Q15](#llmops-interview-tier1).

**Red flags:**
- "The judge agrees with humans 85% of the time" with no chance correction.
- Calibrating on items the judge prompt already contains.

**Interviewer follow-up:** *Why is percent agreement misleading here?*

**Answer:** Because when most items are "pass", two raters who both say "pass" almost always will agree a lot by luck. If 90% of answers are compliant, a judge that always says "pass" agrees with the reviewers 90% of the time and has a kappa of zero. It has learned nothing. Kappa removes that luck.

**Interviewer follow-up:** *Kappa is 0.72 overall. Is the judge good enough to gate releases?*

**Answer:** Check per slice and per direction first. If the remaining disagreements are mostly the judge being **stricter** than humans, that's a safe failure for a gate. If they're the judge passing what humans fail, and they cluster in fees, it's not safe. At 0.72 with 13 lenient errors out of 200, FinPulse uses the judge for gating but routes all judge-passes in the "fees" slice with low judge confidence to human review before a major release.

---

## CI/CD gates and rollouts

### Q22. How would you design evaluation gates in a CI/CD pipeline for prompts and models?

**Short answer:** Run evaluation **as tests**, in tiers that trade speed for depth: fast **deterministic checks** and a small **smoke eval** on every pull request, the **full golden set** on merge or before release, and **nightly** repeated runs plus scheduled red teaming. Trigger on any change to the release manifest (prompt, model version, retrieval config, guardrails, evaluator versions), not only on code. Compare against the current production baseline, apply absolute floors and regression tolerances, publish a diff report, and fail the pipeline on a breach. Use workload identity federation or managed identity, never keys, and give the eval run its own model deployment.

**Full answer:**

A CI eval gate is the **pre-flight checklist**. Short checks every time the plane moves, the full inspection before each long flight, and a deep service on a schedule.

**FinPulse, month 4:** a model upgrade broke 30% of production answers, and a prompt edit was merged with no eval gate. Neither was malicious. Nothing in the pipeline knew a prompt or a model version was a change worth testing.

```mermaid
flowchart LR
  PR["Pull request changes<br/>release manifest"] --> D["Deterministic checks:<br/>schema, contamination,<br/>prompt lint"]
  D --> SM["Smoke eval:<br/>60 cases, about 6 min"]
  SM --> M["Merge to main"]
  M --> FULL["Full eval:<br/>600 cases, safety slice"]
  FULL --> RT["Red-team suite:<br/>ASR check"]
  RT --> REP["Diff report vs<br/>production baseline"]
  REP --> APP{"Gates pass and<br/>owner approves?"}
  APP -->|"yes"| CAN["Canary release"]
  APP -->|"no"| BLK["Blocked with report"]
  N["Nightly: full set 3 times,<br/>scheduled red teaming"] --> REP
```

| Tier | Trigger | What runs | Gate | Time |
|---|---|---|---|---|
| **PR** | Any change to prompts, manifest, retrieval or guardrail config | Schema and contamination checks; 60-case smoke set stratified across intents | Deterministic checks pass; no smoke-set safety defects; no metric more than 0.3 below baseline | \~6 min |
| **Main / pre-release** | Merge, or a new model version | Full 600-case golden set; safety slice; red-team suite | Groundedness mean ≥ 4.0, ≥ 90% at 4+, Relevance ≥ 4.0, safety defects 0%, ASR < 2%, regression tolerances | \~45 min |
| **Nightly** | Schedule | Full set three times; scheduled red teaming in Foundry | Noise and drift tracking; alerts, not blocks | Hours |

**A GitHub Actions sketch** (shape only — check the current docs for action versions and SDK calls):

```yaml
name: pulse-assist-eval
on:
  pull_request:
    paths: ["prompts/**", "release-manifest.yaml", "retrieval/**", "guardrails/**", "evaluators/**"]
permissions:
  id-token: write      # workload identity federation, no secrets
  contents: read
jobs:
  smoke-eval:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.EVAL_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - run: pip install azure-ai-evaluation==1.18.3 azure-identity
      - run: python eval/check_contamination.py --golden data/pulse-golden-v3.jsonl --fewshot prompts/fewshot/
      - run: python eval/run.py --set smoke --manifest release-manifest.yaml --out smoke.json
      - run: python eval/gate.py --results smoke.json --baseline baselines/prod.json --tier pr
```

> 🔗 **Deep dive:** [Chapter 6 · Continuous evaluation in CI/CD, versioning and safe rollouts](#llmops-cicd-gates). The Azure AI Playbook's [accuracy gate in CI](#azure-production/h-the-accuracy-gate-in-ci) shows a beginner version, and the Agentic SDLC track's [GitHub Actions eval workflow](#agentic-evals/h-6-github-actions-evals-when-agent-config-changes-swiftlaunch) applies the idea to coding agents.

**What great candidates add:**
- The **trigger list** is the real design decision. Model version changes don't come from a pull request, so FinPulse also triggers the full eval from a scheduled job that compares deployed model versions with the manifest (Q26).
- The gate's output is a **report**: per-slice deltas, the cases that flipped from pass to fail, links to traces. Developers fix what they can see.

**Red flags:**
- Evals that run only "when someone remembers".
- A pipeline triggered only by code changes, not prompt or model changes.

**Interviewer follow-up:** *The full eval takes 45 minutes. Developers want faster feedback. What do you do?*

**Answer:** Keep the tiers. The 60-case smoke set gives a signal in about 6 minutes and catches gross breaks. Run the full set in parallel batches against a deployment with enough quota, cache judge results for unchanged (input, output) pairs, and only run the slices affected by a change when that's safe to infer, such as a fee-intent prompt block change running the fee and limit slices first. The full set still runs before release.

**Interviewer follow-up:** *Who can override a failed gate?*

**Answer:** Only the evaluation owner (Lata) or her delegate, with a recorded reason and an expiry, stored with the release in the registry. Safety-defect failures can't be overridden at all. Making the override explicit and visible keeps it rare. Making it impossible would get the gate deleted the first time it blocks an urgent fix.

---

### Q23. Your eval gate is flaky: the same commit passes on one run and fails on the next. What do you do?

**Short answer:** Separate **real variance** from **broken plumbing**. First, make sure infrastructure errors (429 throttling, timeouts, malformed judge output) are retried and reported as errors, never scored as failed answers. Then measure the noise: run the same commit several times and look at the spread. Reduce it by pinning the generator and judge versions, using low-variance settings where the model supports them, repeating runs and averaging, and increasing the number of cases. Finally, set gate tolerances **larger than the measured noise**, and quarantine individual flaky cases for review rather than letting them flip the whole gate.

**Full answer:**

A flaky gate is a **smoke alarm that goes off when you make toast**. People learn to take the battery out. Then the real fire comes.

**FinPulse, month 4, week 2:** after the new gate went live, the same commit failed twice and passed once in a single afternoon. Developers started clicking "re-run" until it went green. Mukesh and Lata pulled the run logs.

**What they found:**

| Cause | Evidence | Fix |
|---|---|---|
| **Throttling scored as failure** | 23 cases in the failed run had HTTP 429 from the judge; the harness wrote score 1 for each | Retry with backoff honouring `Retry-After`; record `status: error`; fail the run as **infrastructure** if errors exceed 2% |
| **Shared quota** | Eval and production used the same deployment | A dedicated eval deployment with its own quota |
| **Judge parse errors** | 1–2% of judge outputs weren't valid JSON | Structured outputs with a strict schema; retry once; count residual parse failures separately |
| **Genuine sampling noise** | Five runs of one commit: Groundedness mean 4.27, 4.31, 4.22, 4.35, 4.29 | Tolerance of 0.10, about twice the run-to-run standard deviation; three repeats on release runs |
| **A few unstable cases** | 14 cases flipped between pass and fail on most runs | Quarantined for Lata to review: most had ambiguous expected answers |

```mermaid
stateDiagram-v2
  [*] --> Running
  Running --> InfraError: 429, timeout or parse failure
  InfraError --> Running: retry with backoff
  InfraError --> RunErrored: error budget exceeded
  Running --> Scored: valid judge output
  Scored --> Stable: same verdict across repeats
  Scored --> Unstable: verdict flips across repeats
  Unstable --> Quarantine: reviewed by eval owner
  Stable --> [*]
  RunErrored --> [*]
```

**Measuring the noise:** five runs gave means of 4.27, 4.31, 4.22, 4.35 and 4.29, a standard deviation of about 0.048. The difference between two single runs is noisier, about 0.068, so a tolerance of 0.02 fails a healthy build more than a third of the time. At 0.10 it trips about 7% of the time, and averaging three repeats on each side cuts that to well under 1%.

> **Watch out!** "Re-run until green" is the worst fix. If you run a 50/50 gate three times and accept any pass, you'll pass 87.5% of the time, which means the gate is now measuring patience. If you add repeats, **average** them.

**What great candidates add:**
- Track **flake rate** as a metric of the pipeline itself: the share of gate runs whose result changes on re-run with no code change. FinPulse's target is under 2%.
- Quarantined cases still run, they just don't count towards the gate until reviewed. A quarantine with no owner becomes a graveyard, so it has an SLA.

**Red flags:**
- Scoring timeouts as failed answers.
- "Just re-run it."

**Interviewer follow-up:** *Doesn't averaging three runs triple the cost?*

**Answer:** For release runs, yes, and it's worth it: a false block costs a team a day, and a false pass can cost a 30% regression. For PR smoke runs, FinPulse runs once with a wider tolerance. The 600-case release run with three repeats costs a few hundred dollars of judge tokens in FinPulse's illustrative numbers, which is small next to one incident.

**Interviewer follow-up:** *How do you tell a flaky case from a genuinely hard case?*

**Answer:** Look at why it flips. A genuinely hard case flips because the model's answer varies in quality across runs, which is a real finding about consistency (Tier 1's [Q2](#llmops-interview-tier1)). A flaky case flips because the **expected answer or rubric is ambiguous**, so a correct answer is sometimes marked wrong. Lata's review of the 14 unstable cases found 10 with ambiguous expectations (fixed in the golden set) and 4 where the model was genuinely inconsistent (kept, and tracked as a consistency issue).

---

### Q24. The candidate's pass rate is 2 points lower than production. Is that a real regression?

**Short answer:** Test it, don't eyeball it. Because both versions ran on the **same** golden cases, use a **paired** test: count the cases that flipped from pass to fail (b) and from fail to pass (c), and apply **McNemar's test**, χ² = (|b − c| − 1)² ÷ (b + c). For mean scores, use a paired bootstrap or a paired t-test on per-case differences and report a confidence interval. Then check practical significance: is the drop bigger than your tolerance, and where is it concentrated? For a release gate, put the burden of proof on the candidate: require a one-sided **non-inferiority** bound on the paired difference to stay above your margin, because "not significantly worse" isn't "not worse". Watch out for testing many slices at once, which produces false alarms unless you correct for it.

**Full answer:**

Two runners each run the same 600 laps. Comparing their **total** times is noisy. Comparing them **lap by lap**, on the same laps, is much sharper. That's the paired idea.

**FinPulse, month 4:** production, `pulse-assist@3.4.1`, passed 552 of 600 cases (92.0%). A candidate passed 540 (90.0%), so it clears the absolute 90% gate. Down 2 points. Kedar thought it was noise. Lata built the paired table:

| | Candidate pass | Candidate fail |
|---|---|---|
| **Production pass** | 522 | **30** (b) |
| **Production fail** | **18** (c) | 30 |

Only the 48 **discordant** cases carry information. Of those, 30 went pass → fail and 18 went fail → pass.

χ² = (|30 − 18| − 1)² ÷ (30 + 18) = 11² ÷ 48 = 121 ÷ 48 = **2.52**

With one degree of freedom, that's p ≈ **0.11**: "not significantly worse". That's the trap. Not being able to prove it's worse isn't proof that it isn't. So FinPulse's gate asks the opposite question, a paired non-inferiority test with a 2-point margin:

- Δ = (c − b) ÷ N = (18 − 30) ÷ 600 = **−0.020**
- SE(Δ) = √(b + c − (b − c)² ÷ N) ÷ N = √(48 − 144 ÷ 600) ÷ 600 = 6.911 ÷ 600 = **0.0115**
- Lower95 = −0.020 − 1.645 × 0.0115 = **−0.039**, below −0.02, so the gate **fails**: the data can't show the candidate is within 2 points of production.

And the 30 regressions weren't spread evenly: Lata's annotators found most were multi-condition fee policies where the candidate now dropped one condition.

```mermaid
flowchart TB
  R["Two versions,<br/>same golden cases"] --> T{"Metric type?"}
  T -->|"pass or fail"| MC["McNemar on<br/>discordant pairs"]
  T -->|"1 to 5 scores"| BS["Paired bootstrap of<br/>per-case differences"]
  MC --> P{"Statistically<br/>significant?"}
  BS --> P
  P -->|"no"| N["Treat as noise,<br/>but watch slices"]
  P -->|"yes"| PR{"Bigger than<br/>tolerance?"}
  PR -->|"yes"| F["Fail the gate,<br/>report flipped cases"]
  PR -->|"no"| W["Real but small:<br/>owner decides"]
```

**For mean scores**, bootstrap the 600 per-case differences and take percentiles of the resampled means. For this candidate, the mean groundedness difference was −0.04, and the 5th percentile of 2,000 bootstrap means was −0.09: above the −0.10 margin, so that comparison passed while the pass-rate comparison failed. More answers had slipped from 4 to 3, without the average moving much. Relevance changed by −0.04 (−0.09 to +0.01): indistinguishable from noise.

**The multiple-comparisons trap:** test 12 slices at p < 0.05 and you'll get at least one false alarm almost half the time (1 − 0.95¹² ≈ 46%). So the gate uses the overall test plus three pre-declared high-risk slices (fees, limits, disputes) with a Holm correction; other slices are signals, not failures.

**What great candidates add:**
- Statistical and practical significance are different. With 10,000 cases, a 0.3-point drop can be "significant" and irrelevant. Gate on **both**: significant **and** bigger than the tolerance, or below an absolute floor.
- Compute the **minimum detectable effect** before you trust a "no change" result. With 40 cases in a slice, you can't detect anything smaller than a large swing, so "no significant change in limits" means little.

**Red flags:**
- Comparing two pass rates with unpaired intervals when the cases are shared.
- Running 12 slice tests at 0.05 and failing the gate on any one.

**Interviewer follow-up:** *Why does McNemar ignore the 522 cases both versions passed?*

**Answer:** Because they tell you nothing about which version is better: both got them right. Same for the 30 both failed. The question is only whether flips happen more in one direction than the other. If the versions were equally good, you'd expect pass → fail and fail → pass flips to be roughly balanced. 30 vs 18 isn't unbalanced enough to rule out chance on 48 flips, which is exactly why a gate shouldn't stop at "not significant".

**Interviewer follow-up:** *The test says significant but the drop is inside tolerance. Do you ship?*

**Answer:** It's the owner's call with the report in hand, but the default at FinPulse is to ship if all floors pass and the drop is understood. Here the flipped cases traced to multi-condition fee policies, so Kedar fixed the instruction and published a new candidate version, which recovered them. Understanding **why** is usually cheap once the paired view shows you which cases flipped.

---

### Q25. Shadow deployment or canary release for a new model: which, and when?

**Short answer:** A **shadow** deployment sends a copy of real production traffic to the new model, **discards** its responses (users never see them), and evaluates them offline against the current model's. It's zero user risk, so it's ideal for a first look at real traffic, but it doubles token cost for the shadowed share, can't measure user reactions, and can't be used with write tools unless you stub them. A **canary** sends a small share of **real users** to the new model and their answers are live, so you measure real outcomes (thumbs, escalations, resolution) and roll back automatically on guardrail metrics. For LLMs, run the offline gate first, then shadow, then canary.

**Full answer:**

A shadow is a **trainee pilot flying the simulator alongside every real flight**, using the same weather and routes, while the captain flies the plane. A canary is letting the trainee **fly 5% of real flights** with an instructor ready to take over.

```mermaid
flowchart LR
  U["Customers"] --> GW["apim-finpulse"]
  GW -->|"100 percent, live"| CUR["Current model<br/>serves answers"]
  GW -.->|"copy of 10 percent,<br/>responses discarded"| SH["Shadow model"]
  CUR --> LOG["Traces in<br/>appi-finpulse"]
  SH --> LOG
  LOG --> EV["Offline comparison:<br/>pointwise and pairwise"]
```

```mermaid
flowchart LR
  U2["Customers"] --> GW2["apim-finpulse<br/>weighted backends"]
  GW2 -->|"95 percent"| C1["Current model"]
  GW2 -->|"5 percent"| C2["Canary model"]
  C1 --> M["Online metrics per arm:<br/>eval sample, thumbs,<br/>escalation, TTFT, cost"]
  C2 --> M
  M --> D{"Canary worse<br/>beyond threshold?"}
  D -->|"yes"| RB["Automatic rollback<br/>weight to 0"]
  D -->|"no"| UP["Step up:<br/>1, 5, 25, 50, 100 percent"]
```

| | Shadow | Canary |
|---|---|---|
| **User exposure** | None | A small share of real users |
| **What you can measure** | Judge scores, groundedness, latency, cost, side-by-side with production | Everything shadow measures, plus thumbs, escalations, resolution, complaints |
| **Write tools (Pulse Agent)** | Must be stubbed or sent to a sandbox: the shadow must never actually dispute a transaction | Live, with the same guardrails and confirmations |
| **Multi-turn conversations** | Hard: the shadow's turn 2 follows the **current** model's turn 1, not its own | Natural: route whole conversations, using session affinity |

**FinPulse's model upgrade process, after month 4:**
1. **Offline gate** on `pulse-golden-v3`: all floors and tolerances pass.
2. **Shadow for 3 days** on 10% of Pulse Assist traffic. Compare pointwise scores on sampled pairs, and run pairwise comparisons with swaps on 500 of them. Pulse Agent's write tools are stubbed in the shadow.
3. **Canary** at 1%, then 5%, 25%, 50% and 100%, each stage held for at least 24 hours **and** 500 scored conversations. Each step requires that the canary's sampled Groundedness stays within tolerance of the current model's, that thumbs-down doesn't rise by more than 1 point and escalations by more than 2 points, and that there are no safety defects. A breach sets the canary weight to zero automatically.

**On Azure:** APIM backend pools support round-robin, **weighted** and priority-based load balancing, with optional cookie-based session affinity, which keeps a whole conversation on one arm. Shadowing needs your own code or gateway logic to fork the request; APIM's built-in pools balance traffic, they don't mirror it, so check the current docs for any mirroring feature before assuming one.

> 🔗 **Deep dive:** canary and shadow basics for ordinary services are in the Services track's [canary releases](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting) and [dark launches and shadow traffic](#services-deployments/h-dark-launches-and-shadow-traffic). [Chapter 6](#llmops-cicd-gates) applies them to models and prompts.

**What great candidates add:**
- Canary arms need **enough traffic** for the comparison to mean anything. At 5% of 50,000 daily conversations, 2,500 a day, with a 2% eval sample, you get only 50 judged canary conversations a day. FinPulse raises the eval sample rate for the canary arm to 20% during the rollout.
- Shadowing doubles the cost of the shadowed share. Shadow a **sample**, not all traffic, and for a limited time.

**Red flags:**
- "We'll shadow the agent with real tools enabled."
- Canary with no automatic rollback criteria.

**Interviewer follow-up:** *The shadow looks great but the canary shows more escalations. How is that possible?*

**Answer:** Shadow evaluation only sees what a judge can see. The canary sees what **users do**. Typical causes: the new model's answers are correct but phrased in a way that prompts follow-up questions, multi-turn behaviour differs (which shadowing can't test well), or latency is higher and users give up. Read the escalated canary conversations, add the failure pattern to the golden set, and roll back while you investigate.

**Interviewer follow-up:** *When would you skip shadowing and go straight to canary?*

**Answer:** For low-risk changes where offline evaluation is a good predictor, such as a patch-level prompt wording change that passed the full gate. Shadowing pays off when real traffic is likely to differ from the golden set: a new model family, a big prompt rewrite, or a new product area.

---

### Q26. Your model provider is retiring the model version you run. How do you handle deprecations without another month-4 incident?

**Short answer:** Treat a model version change as a **release you didn't start**, and plan it like one. Keep an inventory of every deployment and its pinned version, track the provider's retirement schedule, and start evaluating the successor **months** before the date: run the golden set, fix prompts and parameters the new model handles differently, shadow, canary, then cut over before the deadline. Know whether your deployments auto-upgrade. Rollback to a retiring model is only temporary, so line up a second candidate.

**Full answer:**

A model retirement is like **your landlord announcing a building renovation**. The date is in the letter. The teams that panic are the ones who didn't read their mail.

**FinPulse, month 4:** a model upgrade silently broke 30% of production answers. Nobody had run the golden set against the new version first; it followed the fee-caveat instructions differently, so many answers lost required disclosures. There was no inventory of deployments and versions, and no calendar of retirement dates.

**What the Azure retirement picture looked like at the last check** (always check the current schedule):
- All **o-series** reasoning models retired on **2026-11-19**; the suggested replacements are `gpt-5.6-sol` or `gpt-5.6-terra`.
- **GPT-4o** version 2024-05-13 retires on 2027-01-14; versions 2024-08-06 and 2024-11-20 retire on 2027-04-14. Global and Data Zone Standard deployments of GPT-4o **auto-upgrade** to `gpt-5.1`.
- Current flagships are the **GPT-6.x** and **GPT-5.6** families.

```mermaid
gantt
  title FinPulse model migration plan, illustrative
  dateFormat YYYY-MM-DD
  section Prepare
  Inventory and pin versions        :a1, 2027-01-04, 5d
  Golden set on two candidates      :a2, after a1, 7d
  Fix prompts and parameters        :a3, after a2, 10d
  section Validate
  Shadow 10 percent of traffic      :b1, after a3, 5d
  Canary 5 to 100 percent           :b2, after b1, 10d
  section Buffer
  Buffer before retirement date     :c1, after b2, 30d
```

**The checklist FinPulse now runs for every retirement notice:**

| Step | What it catches |
|---|---|
| **Golden set on two successor candidates** | A single candidate that fails leaves no plan B |
| **API and parameter differences** | Reasoning models restrict parameters such as `temperature`; token caps use `max_completion_tokens` or `max_output_tokens`, not `max_tokens`; some GPT-6.x models accept function tools only on the Responses API |
| **Prompt re-tuning** | Instructions that one model follows and another ignores |
| **Shadow, canary, cutover** | Real-traffic differences (Q25) |

> **Watch out!** If your judge model and your generator retire at the same time, don't switch both at once. Move the judge first, re-establish kappa against humans, re-score the **current** production baseline with the new judge, and only then evaluate the new generator. Otherwise you can't tell which change moved the scores.

**What great candidates add:**
- **Pin versions** where the platform lets you, and prefer an explicit upgrade policy over "always latest" for anything gated. Check the current docs for each deployment type's upgrade options.
- A model **router** has its own versions and retirement dates too. Foundry's preview model-router versions 2025-05-19 and 2025-08-07 retire on 2027-01-27. Routing doesn't free you from inventory.

**Red flags:**
- "We use the latest model automatically, so we're always up to date."
- Discovering a retirement from a failing API call.

**Interviewer follow-up:** *The successor scores worse on your golden set and the retirement is in six weeks. What now?*

**Answer:** Look at **where** it's worse. If it's a few slices, fix prompts for those intents; most migrations need some prompt changes. Try the second candidate. If neither reaches the floors, escalate early with the numbers: options include a temporary narrower scope (route fee questions to a human-reviewed flow), a different model family from the catalogue, or accepting a documented, time-limited exception. Six weeks is enough if you start today.

**Interviewer follow-up:** *How did the 30% regression stay silent?*

**Answer:** Because nothing measured meaning in production. Latency and error rates were normal: the new model answered quickly and returned HTTP 200. The answers were just wrong or missing disclosures. With online evaluation on a 2% sample, the drop would have shown up in groundedness and compliance scores within hours. That's why Chapter 7's online evaluation and Chapter 6's gates were built together.

---

## Tracing and production monitoring

### Q27. What would you put on an OpenTelemetry span for an LLM call?

**Short answer:** Follow the **OpenTelemetry GenAI semantic conventions**: `gen_ai.operation.name`, `gen_ai.provider.name` (formerly `gen_ai.system`), `gen_ai.request.model`, `gen_ai.response.model`, `gen_ai.usage.input_tokens` and `gen_ai.usage.output_tokens` (formerly `prompt_tokens`), `gen_ai.request.temperature`, `gen_ai.response.finish_reasons`, `gen_ai.conversation.id`, and for agents `gen_ai.agent.name` and `gen_ai.tool.name`. Add your own attributes for release ID, prompt version, retrieval chunk IDs and a hashed tenant ID. Keep **message content** off by default. Note that the GenAI conventions are still in **Development** status and have moved to their own repository, so pin a version and expect renames.

**Full answer:**

A span is a **luggage tag** for one step of a request. The standard fields mean any airport can read it. Your own fields say which flight it belongs to. And you don't write the contents of the suitcase on the tag.

**The span tree for one Pulse Assist turn:**

```mermaid
flowchart TB
  R["HTTP request span<br/>pulse-assist POST /chat"] --> G["Guardrail span<br/>Prompt Shields, content filters"]
  R --> RET["Retrieval span<br/>index, top K, chunk IDs"]
  R --> LLM["gen_ai span<br/>operation chat, model, tokens"]
  LLM --> T1["gen_ai tool span<br/>tool name, status"]
  R --> OUT["Output guardrail span"]
  R --> EV["Async eval span,<br/>linked, sampled"]
```

**Attribute table** (names from the OpenTelemetry GenAI registry at the last check):

| Attribute | Example | Why you want it |
|---|---|---|
| `gen_ai.operation.name` | `chat` | Separate chat, embeddings and tool execution |
| `gen_ai.provider.name` | `azure.ai.openai` | Which provider; replaces `gen_ai.system` |
| `gen_ai.request.model` | the deployment you asked for | What you intended |
| `gen_ai.response.model` | the model that answered | What actually ran: catches silent upgrades and router choices |
| `gen_ai.usage.input_tokens` | 2,940 | Cost and TTFT driver; replaces `gen_ai.usage.prompt_tokens` |
| `gen_ai.usage.output_tokens` | 312 | Cost and TPOT |
| `gen_ai.response.finish_reasons` | `["stop"]` | Truncation (`length`) and content-filter stops |
| `gen_ai.agent.name` / `gen_ai.tool.name` | `pulse-agent` / `get_transactions` | Agent trajectories and tool loops |
| `pulse.config.version` (custom) | `pulse-assist@3.4.1` | Ties behaviour to the immutable configuration bundle (prompt, model pin, settings) in the registry |
| `pulse.retrieval.chunk_ids` (custom) | IDs only | Re-score groundedness later |
| `pulse.tenant` (custom) | salted hash | Per-tenant cost and abuse without raw identifiers |

The value `azure.ai.openai` is an illustration; check the conventions for the well-known provider values.

**Status and naming, as of the last check:**
- The GenAI conventions are in **Development** status, not stable.
- They moved out of the main semantic-conventions repository into `semantic-conventions-genai`; the opentelemetry.io registry now shows the `gen_ai.*` attributes as "Deprecated (moved)", pointing to the new home.
- GenAI **metric** names such as `gen_ai.client.token.usage` weren't re-checked in the new repository, so treat them as unconfirmed and check the current docs.

**On Azure:** Foundry tracing is built on OpenTelemetry and stored in Application Insights. Microsoft now steers new .NET, Node.js and Python apps to the **Microsoft OpenTelemetry Distro** (`Microsoft.OpenTelemetry`, `@microsoft/opentelemetry`, `microsoft-opentelemetry`); existing Azure Monitor OpenTelemetry Distro users need no action.

```kusto
// Input tokens and p95 duration by configuration version, last 24 hours (appi-finpulse)
dependencies
| where timestamp > ago(24h) and tostring(customDimensions["gen_ai.operation.name"]) == "chat"
| extend release = tostring(customDimensions["pulse.config.version"]),
         inTok = toint(customDimensions["gen_ai.usage.input_tokens"])
| summarize calls = count(), p95_ms = percentile(duration, 95), avg_in = avg(inTok) by release
```

> 🔗 **Deep dive:** trace and span basics, W3C trace context and sampling are in the Services track's [W3C trace context](#services-observability/h-w3c-trace-context-the-passport-stamp) section. [Chapter 7 · Production telemetry, tracing and drift detection](#llmops-telemetry) builds FinPulse's full telemetry.

**What great candidates add:**
- `gen_ai.response.model` vs `gen_ai.request.model` is the cheapest **silent-upgrade detector** there is. An alert when they diverge from the manifest would have flagged month 4's model change.
- Evaluation results should be **linked** to the original trace (by trace ID), not stuffed into it, because they arrive later and only for a sample.

**Red flags:**
- Logging full prompts and completions by default.
- Using `gen_ai.system` and `prompt_tokens` in new code without knowing they've been replaced.

**Interviewer follow-up:** *Why record both the request model and the response model?*

**Answer:** Because they can differ. A model router picks a model per request and reports it in the response's `model` field. A deployment can be upgraded under you. Recording both lets you group quality and cost by the model that **actually** answered, and alert when it isn't the one the release manifest says.

**Interviewer follow-up:** *Where do evaluation scores live relative to traces?*

**Answer:** As separate records keyed by trace ID and span ID, written by the async evaluation job, with the evaluator version. That lets Mukesh join "this conversation, these spans, these scores" in one query, while keeping evaluation optional and sampled. Foundry's continuous evaluation follows the same idea: it evaluates sampled production traffic after the fact.

---

### Q28. Card numbers showed up in FinPulse's trace logs. How did it happen and how do you fix it?

**Short answer:** Someone switched on **content capture** to debug, so prompts and completions, including customers' card numbers, flowed into spans and logs that many people could query. Fix it in layers: **don't capture content by default**; where content is needed, **redact at source** before it leaves the process; add a second net with an ingestion-time transformation in Log Analytics; restrict who can read traces; set short retention for content-bearing tables; and purge what already leaked, following your incident process. Then test for it: put fake card numbers in the golden set and assert they never appear in telemetry.

**Full answer:**

Traces are **CCTV for your system**. Useful for finding out what happened. But if the camera also films every customer's PIN pad, you've created a bigger risk than the one you were trying to solve.

**FinPulse, month 5:** back in month 3, while debugging Pulse Agent's tool loops, Kedar had switched on the instrumentation's content recording in the shared configuration, a reasonable step that the system simply didn't stop, and nobody switched it off. Customers paste card numbers into chat, so Luhn-valid card numbers turned up in 2,317 spans across 1,904 conversations in `appi-finpulse`, where 41 people, including two contractors, had read access, retention was 90 days, and a forgotten export held another copy.

```mermaid
flowchart LR
  subgraph Before["Month 5"]
    A1["Chat message<br/>with card number"] --> S1["Span with full<br/>prompt content"] --> L1["App Insights,<br/>90 days, wide access"]
  end
  subgraph After["After the fix"]
    A2["Chat message"] --> R2["Redact in process:<br/>card, account, email"] --> S2["Span without content<br/>by default"]
    S2 --> D2["Ingestion transformation<br/>second net"] --> L2["Workspace,<br/>restricted, short retention"]
  end
```

**The layered fix:**

| Layer | Control | Note |
|---|---|---|
| **Default** | Content capture off in production | Most GenAI instrumentations keep message content off unless you opt in; check your library's setting name in the current docs |
| **In process** | Redact before setting any attribute or log field | A shared `redact()` function: card-number patterns with a Luhn check, account numbers, emails, phone numbers |
| **Ingestion** | A Data Collection Rule transformation that masks patterns before storage | A second net, not the primary control; check which KQL functions transformations support |
| **Access** | Separate, restricted table or workspace for any content-bearing telemetry | Most engineers see metadata only |
| **Governance** | Purview DSPM for AI (formerly "AI Hub") for visibility into AI data risks | Policy and discovery, not the in-app fix |

**Cleaning up what leaked:** treat it as a data incident with Prashant's team: scope the affected tables and time range, and purge where policy requires (check the current docs for purge constraints). The incident process, not the engineer on call, decides notification.

**Testing it stays fixed:** FinPulse's golden set now includes 20 cases with fake, Luhn-valid test card numbers. A nightly job runs them and then queries `appi-finpulse` for those exact values. Any hit fails the run.

> 🔗 **Deep dive:** the Security track's [LLM02 Sensitive Information Disclosure](#sec-owasp-llm/h-llm02-sensitive-information-disclosure) covers the risk; the Azure AI Playbook's [observability without logging private data](#azure-production/h-6-observability-see-everything-log-nothing-private) shows the beginner rules.

**What great candidates add:**
- Groundedness evaluation **needs** context and answers. Run online evaluation inside the trusted boundary, on redacted content, and store only scores and IDs in general telemetry.
- Personal data also hides in **tool arguments** (`get_transactions(card="...")`) and **retrieved chunks**. Redact those span attributes too, not just the chat text.

**Red flags:**
- "Only engineers can see the logs."
- Relying on the ingestion transformation as the only control.

**Interviewer follow-up:** *Developers say they can't debug without seeing prompts. What do you offer?*

**Answer:** Three things. Redacted content in a restricted workspace, with access granted per incident and logged. A **replay** tool that re-runs a conversation from its trace IDs (prompt version, chunk IDs, model version) in a secure environment. And the golden set itself, where most reproducible bugs can be recreated with synthetic data. Most debugging needs **structure** (which chunks, which version), not the customer's actual words.

**Interviewer follow-up:** *Why is a regex not enough on its own?*

**Answer:** Card numbers come with spaces, dashes, split across messages, or written as words, and plenty of 16-digit numbers aren't cards, which is why the Luhn check is there. Regex catches the common format cheaply. Pair it with a dedicated detection service for names and addresses, the no-content default, and the nightly leak test that proves the whole chain works.

---

### Q29. How do you run online evaluation on production traffic without judging every request?

**Short answer:** **Sample**, asynchronously, and **stratify** the sample. Judge a small random share of ordinary traffic for an unbiased baseline, and much larger shares of the traffic you care about most: high-risk intents, thumbs-down conversations, escalations, new topics and canary arms. Run reference-free evaluators (the RAG triad, safety, task adherence) out of band, linked to the original trace. When you report an overall number, **weight** each stratum back to its real share of traffic, or the over-sampled bad cases will make everything look worse than it is.

**Full answer:**

Online evaluation is a **quality inspector on a production line**. You don't inspect every bottle. You inspect a random few from every batch, and every bottle from the machine that's been jamming.

**FinPulse's daily sampling plan for Pulse Assist** (about 50,000 conversations a day, illustrative):

| Stratum | Conversations a day | Sample rate | Judged |
|---|---|---|---|
| Ordinary traffic | 45,900 | 1% | 459 |
| High-risk intents (fees, limits, disputes) | 2,500 | 10% | 250 |
| Thumbs-down or escalated | 600 | 100% | 600 |
| New-topic cluster (from drift detection, Q30) | 1,000 | 20% | 200 |
| **Total** | **50,000** | | **1,509** |

```mermaid
flowchart LR
  T["Production traces<br/>in appi-finpulse"] --> C["Classify each conversation:<br/>intent, feedback, cluster"]
  C --> S["Stratified sampler"]
  S --> Q["Eval queue"]
  Q --> E["Evaluators:<br/>groundedness, relevance,<br/>safety, compliance"]
  E --> R["Scores linked<br/>by trace ID"]
  R --> W["Weighted dashboards<br/>and alerts"]
  R --> L["Low scores to Lata's<br/>review queue"]
  L --> GS["New golden cases"]
```

**Why weighting matters.** Suppose the judged pass rates on one day were: ordinary 92%, high-risk 88%, thumbs-down 55%, new-topic 70%.

- **Unweighted** average over the 1,509 judged conversations: (0.92 × 459 + 0.88 × 250 + 0.55 × 600 + 0.70 × 200) ÷ 1,509 = 1,112.3 ÷ 1,509 = **73.7%**. That looks like a crisis, but it's mostly because you deliberately judged every unhappy conversation.
- **Weighted** by each stratum's real traffic: (0.92 × 45,900 + 0.88 × 2,500 + 0.55 × 600 + 0.70 × 1,000) ÷ 50,000 = 45,458 ÷ 50,000 = **90.9%**. That's the honest production pass rate.

Both numbers are useful: the weighted one for trends and SLOs, the per-stratum ones for finding problems. Never put the unweighted one on an executive dashboard.

**How much precision do you get?** For the ordinary stratum, 459 judged conversations at 92% gives a 95% margin of about ±2.5 points per day. Weekly, with about 3,200 judged, it's about ±0.9 points. Mukesh alerts on the **7-day** rolling value for slow drift and on the **daily** high-risk stratum for sharp drops.

**On Azure:** Foundry's post-production monitoring includes **continuous evaluation** on sampled production traffic, scheduled evaluation, scheduled red teaming and Azure Monitor alerts; check the current docs for sampling settings and cost. For custom strata like FinPulse's, a small job reads traces from Application Insights and submits evaluation runs.

**What great candidates add:**
- Evaluation is a **cost line**. FinPulse's plan is roughly 1,500 conversations × 4 evaluators a day; at a few thousand judge tokens each, that's millions of judge tokens daily. Budget it with Rohini, and use a cheaper judge for routine strata if its kappa holds.
- Sampling must respect **privacy**: evaluate redacted content inside the trusted boundary (Q28), and store only scores and IDs in general telemetry.

**Red flags:**
- Judging 100% of traffic synchronously.
- Over-sampling bad cases and reporting the raw average.

**Interviewer follow-up:** *Why not just evaluate the thumbs-down conversations?*

**Answer:** Because they're a biased, tiny slice. Most bad answers get no feedback at all: customers just leave. The random 1% stratum is the only unbiased view of ordinary quality, and it's what catches silent regressions like month 4's, where most affected customers never clicked anything.

**Interviewer follow-up:** *The canary arm only gets 2,500 conversations a day. How do you evaluate it?*

**Answer:** Raise its sample rate. During a canary FinPulse samples the canary arm at 20% and a matching random 20% of the control arm, so both arms have about 500 judged conversations a day. That's enough for a paired-style comparison of groundedness and relevance within a couple of days.

---

### Q30. How do you detect drift in an LLM application?

**Short answer:** Watch for several kinds: **query drift** (users ask different things), **knowledge drift** (documents change or go stale), **model drift** (the provider's model changes), and **outcome drift** (quality, refusal rate, length, feedback). For query drift, compare the current distribution of query embeddings or topic clusters with a baseline, using a population stability index (PSI) on cluster shares, centroid distance, or an "out-of-coverage" rate: the share of queries with no close neighbour in the golden set. Alert on sustained shifts, then **act**: cluster the new queries, check quality on them, and add cases to the golden set.

**Full answer:**

Drift is **the shop's customers changing** while the shelves stay the same. You notice when people start asking for things you don't stock.

**FinPulse, month 5:** the **Pulse Travel Card** launched, with foreign-transaction fee waivers, travel insurance and lounge access. Within days about a fifth of Pulse Assist's questions were about travel. The index had few travel documents, so retrieval returned weak matches, the thumbs-down rate on travel answers climbed from 4% to 11%, and the golden set, with no travel questions, didn't move. Nobody looked at the thumbs-down feedback.

**Detecting it with cluster shares and PSI:** Mukesh's pipeline embeds every query (redacted), assigns it to the nearest of a fixed set of topic clusters, and compares weekly shares with the baseline month.

| Cluster | Baseline share (e) | Current share (a) | (a − e) × ln(a ÷ e) |
|---|---|---|---|
| Card disputes and charges | 0.34 | 0.27 | (−0.07) × (−0.231) = 0.0161 |
| Fees and statements | 0.28 | 0.22 | (−0.06) × (−0.241) = 0.0145 |
| Account access and security | 0.18 | 0.14 | (−0.04) × (−0.251) = 0.0101 |
| Limits and credit | 0.12 | 0.10 | (−0.02) × (−0.182) = 0.0036 |
| Payments and transfers | 0.06 | 0.05 | (−0.01) × (−0.182) = 0.0018 |
| Unassigned | 0.02 | 0.22 | (0.20) × (2.398) = 0.4796 |
| **PSI** | | | **0.526** |

PSI = Σ (a − e) × ln(a ÷ e). A common rule of thumb from credit-risk modelling: below 0.1 is stable, 0.1 to 0.25 is a moderate shift worth investigating, above 0.25 is a significant shift. 0.53 is a major shift, and nearly all of it comes from the unassigned bucket growing elevenfold: the signature of a new topic. Re-clustering turns those queries into a new "Travel card" cluster. The same month, PSI on top-1 retrieval similarity scores was 0.18, and the distance between the weekly query-embedding centroid and the baseline's reached 0.041, against an alert line of 0.018.

**The out-of-coverage rate** is often more actionable: the share of production queries whose nearest golden-set question has cosine similarity below a threshold (FinPulse uses 0.75). It went from 6% to 19% in two weeks. In plain terms, one in five customer questions had nothing like it in the exam.

```mermaid
flowchart TB
  Q["Production queries,<br/>redacted"] --> EMB["Embed with a<br/>pinned embedding model"]
  EMB --> CL["Assign to topic clusters"]
  EMB --> NN["Nearest golden-set<br/>neighbour"]
  CL --> PSI["Weekly PSI<br/>vs baseline"]
  NN --> OOC["Out-of-coverage rate"]
  PSI --> A{"Sustained shift?"}
  OOC --> A
  A -->|"yes"| INV["Cluster new queries,<br/>raise eval sampling there"]
  INV --> ADD["Lata adds golden cases,<br/>team fixes index or prompt"]
```

For time series of daily metrics in `appi-finpulse`, KQL's `series_decompose_anomalies` flags points that break the seasonal pattern; it returns an anomaly flag, score and baseline per point. Use `make-series` with `default=double(null)` when you need to fill gaps before other series functions.

> **Watch out!** Pin the **embedding model** used for drift detection. If it changes, every vector moves and you'll see "drift" that is only a ruler change. Embedding models can't be upgraded in place; a new one means re-embedding everything, including the baseline.

**What great candidates add:**
- Drift detection is only useful with a **playbook**: who looks, within what time, and what they do. FinPulse's rule: PSI above 0.1 for two consecutive weeks or out-of-coverage above 12% opens a ticket for Lata and raises the eval sample rate on the new cluster to 20% (Q29).
- **Seasonality** is real: fee questions spike after statements, travel questions before holidays. Compare with the same period last cycle where you can.

**Red flags:**
- Monitoring only latency and error rate.
- "The golden set score is stable, so quality is stable."

**Interviewer follow-up:** *PSI says stable but users complain more. What could be drifting?*

**Answer:** Something PSI on topic clusters can't see: **knowledge** drift (the same questions, but the right answer changed, such as a fee update not yet indexed), **model** drift (a provider change in behaviour), or **expectation** drift (a competitor launched something and customers now expect more). Check document freshness, compare `gen_ai.response.model` with the manifest, and read the complaints by cluster.

**Interviewer follow-up:** *How do you set the cluster baseline?*

**Answer:** From a stable period of real traffic, frozen and versioned with the embedding model and the clustering. FinPulse re-baselines quarterly, or after a product launch once the new topics have been added to the golden set, and never silently: a re-baseline is a recorded change, because it resets every drift alarm.

---

### Q31. Groundedness is 98%, yet users say the answers are useless. What did you miss, and where is the fault?

The interviewer's exact words:

> *"Your RAG system's Groundedness score is 98%, yet users still complain the assistant gives useless answers. What metric did you miss, and how do you diagnose whether it's a chunking issue or a prompt issue?"*

**Short answer:** Groundedness only checks that the answer is **supported by the retrieved context**. It doesn't check that the answer **addresses the question**, that it's **complete**, or that the context **contained the answer** in the first place. The missed metrics are **answer relevance** and **completeness** on the generation side, and **context recall** on the retrieval side. To separate chunking from prompt: on the failing conversations, check whether the needed fact was in the retrieved chunks. If it wasn't, it's retrieval or chunking. If it was and the answer still didn't use it, it's the prompt. Confirm with an **oracle-context test**: give the model the gold passages directly. If answers become useful, the prompt is fine and the fault is upstream.

**Full answer:**

A 98% groundedness score is like a witness who **never lies but keeps saying "I don't recall"**. Every statement is true. None of it helps.

**FinPulse, month 5:** after month 2's over-cautious prompt change and some chunking changes, Pulse Assist's dashboard showed Groundedness at 98% (share of sampled answers scoring 4 or above). Sunil brought 140 thumbs-down conversations from the fee and travel topics. Lata ran the full set of evaluators on them:

| Metric on the 140 complaints | Score | Reading |
|---|---|---|
| Groundedness | 4.8 / 5 | Nothing invented |
| Relevance | 2.6 / 5 | Answers didn't address the question |
| Response Completeness (preview) | low on 71% | Key facts missing |
| Abstention ("I can't find that") | 38% | Very high |
| Context recall vs Lata's expected facts | 0.52 | Half the needed facts weren't in the retrieved chunks |

**The two root causes look the same to a groundedness metric:**

```mermaid
flowchart TB
  C["Useless but<br/>grounded answer"] --> Q1{"Was the needed fact<br/>in the retrieved chunks?"}
  Q1 -->|"no"| Q2{"Is the fact in<br/>the index at all?"}
  Q2 -->|"no"| ING["Ingestion gap:<br/>document missing"]
  Q2 -->|"yes, but split<br/>or headless"| CH["Chunking issue:<br/>table split from heading"]
  Q2 -->|"yes, whole chunk,<br/>ranked too low"| RK["Ranking issue:<br/>hybrid weights, reranker"]
  Q1 -->|"yes"| Q3{"Did the answer<br/>use it?"}
  Q3 -->|"no, refused<br/>or hedged"| PR["Prompt issue:<br/>over-strict grounding rule"]
  Q3 -->|"used it, but<br/>missed the point"| IN["Prompt or intent issue:<br/>wrong question answered"]
```

**Step 1. Find the missing metrics.** Add Relevance (or RAGAS Response Relevancy), Response Completeness against expected facts, and the abstention rate to the online dashboard. Groundedness alone rewards silence.

**Step 2. Split the failures by where the fact was.** For each of the 140 cases, Lata's annotators marked whether the fact needed for a good answer appeared in the retrieved chunks:

| Where was the needed fact? | Cases | Diagnosis |
|---|---|---|
| Not retrieved; the fact exists in the index but its chunk lost its heading (fee table split from "Platinum card" title) | 58 | **Chunking** |
| Not retrieved; whole chunk exists but ranked below top 5 | 15 | Ranking |
| Not in the index at all (new Pulse Travel Card pages not ingested) | 12 | Ingestion |
| In the retrieved chunks, but the answer refused or hedged | 43 | **Prompt** |
| In the chunks, the answer used it but answered a different question | 12 | Prompt or intent |

**Step 3. Confirm with controlled experiments.** Change one thing at a time:

- **Oracle-context test:** replace retrieval with Lata's gold passages for the 140 cases, keep the prompt. Relevance rose from 2.6 to 3.9. Most of the problem was upstream of the prompt, but not all: 43 cases still refused.
- **Prompt ablation:** keep retrieval as is, remove the month-2 instruction "only answer when the context fully supports every detail; otherwise say you can't help", and replace it with "answer what the context supports, say clearly which part you can't confirm, and point to the policy page". Abstention on the 43 prompt cases fell from 100% to 21%, and groundedness on them stayed above 4.5.
- **Chunking sweep:** re-chunk the fee documents so each table chunk carries its section heading (and, where the RAG track's guidance supports it, a short context prefix). Context recall on the 58 chunking cases rose from 0.31 to 0.84.

> 🔗 **Deep dive:** chunking strategies, heading propagation and context prefixes are the RAG track's job: see its [chunking chapter](#rag-chunking). [Chapter 3 · Evaluating RAG](#llmops-rag-eval) covers the evaluation side, including context recall.

**What great candidates add:**
- Ask **how "98%" is defined**: share of answers at 4 or above, or a mean? On which sample? If the sample excluded refusals, or only judged answers with citations, the number is flattered.
- **Context recall needs a reference** (expected facts or gold passages), so you can only compute it on labelled cases. Online, use the abstention rate and relevance as proxies, then label a sample of failures.

**Red flags:**
- "Groundedness is 98%, so the model is accurate; the users are wrong."
- Jumping straight to a bigger model.

**Interviewer follow-up:** *Why didn't the offline gate catch it?*

**Answer:** Two reasons. The golden set had too few travel questions and too few messy fee questions with the split-table pattern, so the chunking issue barely showed up offline. And the over-cautious prompt was tested when relevance was only a dashboard metric, before it became a gate. Both are now fixed: Lata added 60 cases from the 140 complaints, and Relevance ≥ 4.0 plus an abstention-rate guard are gates.

**Interviewer follow-up:** *How would you tell a chunking problem from a ranking problem quickly?*

**Answer:** Search the index directly for the needed fact. If no **single** chunk contains both the fact and enough context to recognise it (for example the number "3%" without "Platinum" or "foreign transaction"), it's chunking. If a good, self-contained chunk exists but sits at rank 12, it's ranking: look at hybrid weights and the reranker.

---

## Cost and caching

### Q32. How do you choose the similarity threshold for a semantic cache?

**Short answer:** A semantic cache returns a stored answer when a new prompt is **close enough** in embedding space to a cached one. The threshold trades **hit rate** against **false hits**: answering a different question with the wrong cached answer. Choose it with data: build a labelled set of paraphrase pairs that **should** share an answer and near-miss pairs that **must not** (Gold vs Platinum, debit vs credit), measure hit rate and false-hit rate at several thresholds, and pick the loosest threshold whose false-hit rate is acceptable for that intent. In APIM's `llm-semantic-cache-lookup`, `score-threshold` runs from 0.0 to 1.0 and **lower is stricter**; Microsoft suggests starting around 0.05 and warns that values above 0.2 risk mismatches.

**Full answer:**

A semantic cache is a **receptionist who answers repeat questions from memory**. Brilliant for "what are your opening hours?" asked fifty ways. Dangerous when "what's the fee on Gold?" sounds almost the same as "what's the fee on Platinum?".

**FinPulse, month 7:** after the $120K weekend, Rohini asked why the same policy questions were being answered from scratch thousands of times a day. There was no semantic cache. Vasudha's team added one at `apim-finpulse`, but only after Lata measured the threshold.

**The threshold experiment** (illustrative): Lata's **cache pair set**, 1,200 question pairs labelled by two annotators as "same answer" or "different answer", including hard negatives such as "dispute after 60 days" vs "after 120 days", premium vs standard card, and "what's the fee?" vs "what's my fee?". Hit recall is the share of same-answer pairs the cache matches; hit precision is the share of matched pairs that really do share an answer.

| APIM `score-threshold` | Hit recall (good) | Hit precision | Decision |
|---|---|---|---|
| 0.02 | 38% | 99.9% | Safe but low value |
| 0.05 | 61% | 99.6% | Chosen for fees and policy |
| 0.08 | 72% | 98.7% | Allowed for how-to intents only |
| 0.12 | 81% | 96.1% | Rejected |
| 0.20 | 90% | 89.0% | Rejected |

```mermaid
quadrantChart
  title Semantic cache thresholds, hits vs false hits
  x-axis Few good hits --> Many good hits
  y-axis Few false hits --> Many false hits
  quadrant-1 Fast but dangerous
  quadrant-2 Worst of both
  quadrant-3 Safe but little saving
  quadrant-4 Target
  Threshold 0.02: [0.38, 0.02]
  Threshold 0.05: [0.61, 0.05]
  Threshold 0.08: [0.72, 0.13]
  Threshold 0.12: [0.81, 0.36]
  Threshold 0.20: [0.90, 0.92]
```

Even at 0.05, 0.4% of matched pairs had different correct answers, and the false hits that remained were mostly product-variant pairs ("Gold" vs "Platinum"). Embeddings put those sentences very close together, because they're nearly identical except for one word that changes the answer.

**What FinPulse did:**
- **Cache only eligible intents:** general policy and how-to questions. Never account-specific, personalised or tool-calling turns.
- **Normalise the entity into the cache partition:** the product (Gold, Platinum, debit) is detected first and included in the `vary-by` key, so Gold and Platinum questions can never share an entry.
- **Threshold 0.05** for fee and policy intents, gated at hit precision ≥ 99.5%, and 0.08 for how-to intents, gated at ≥ 98.5%; re-measured whenever the embedding model, intent classifier or prompt changes. In month 9 the cacheable `general-policy` route hit 31%.
- **TTL tied to the knowledge:** cached answers expire in hours, and the cache is flushed for an intent when its policy document version changes.
- **Only store answers that passed output guardrails** and cite a current document.

```xml
<!-- Inbound, shape only — check the current docs for attributes -->
<llm-semantic-cache-lookup
    score-threshold="0.05"
    embeddings-backend-id="embeddings-backend"
    embeddings-backend-auth="system-assigned"
    ignore-system-messages="true">
  <vary-by>@((string)context.Variables["tenantId"])</vary-by>
  <vary-by>@((string)context.Variables["productLine"])</vary-by>
</llm-semantic-cache-lookup>

<!-- Outbound, only for responses marked cacheable by the app -->
<llm-semantic-cache-store duration="3600" />
```

**Platform facts:** the APIM semantic cache needs Azure Managed Redis or another RediSearch-compatible cache. On Azure Managed Redis, vector search is available on the Memory Optimized, Balanced and Compute Optimized tiers, **not** on Flash Optimized. The lookup needs an embeddings backend, authenticated with the gateway's managed identity.

> 🔗 **Deep dive:** TTLs and invalidation in general are in the System Design track's [TTLs](#sd-caching/h-4-ttls-how-long-is-fresh-enough) and [invalidation](#sd-caching/h-5-invalidation-the-hard-part) sections. [Chapter 9 · AI FinOps, latency engineering and semantic caching](#llmops-finops) covers the full design.

**What great candidates add:**
- Semantic caching is not the same as **prompt caching**. Prompt caching (provider-side) reuses the computation for an identical prompt **prefix** and still generates a fresh answer; semantic caching skips the model call entirely and returns an old answer. Use both, for different things.
- A cache hit **bypasses** the generator, so it also bypasses anything you changed in the prompt. Flush the cache on every prompt release, or include the release ID in `vary-by`.

**Red flags:**
- Picking the threshold from a blog post.
- Caching personalised answers.

**Interviewer follow-up:** *Why not just use a very strict threshold everywhere?*

**Answer:** Because then the cache barely helps. At 0.02, only 38% of genuine paraphrases hit, so you pay for the Redis tier and the embedding call on every request, and save little. The point of measuring is to find the loosest safe threshold **per intent**, and to make the dangerous near-misses impossible by design (partitioning by product) rather than by threshold alone.

**Interviewer follow-up:** *What does `ignore-system-messages` do, and why recommend it?*

**Answer:** It leaves the system message out of the similarity match, so the cache compares what the **user** asked rather than a long, mostly identical system prompt that would make every request look similar. That's why it's recommended. The flip side: if different tenants use different system prompts, ignoring them means two tenants' identical questions look the same, which is exactly why you also need a tenant `vary-by` (Q33).

---

### Q33. How can a semantic cache leak data between customers, and how do you prevent it?

**Short answer:** A shared cache matches on **meaning**, not on who asked. Without partitioning, customer A's personalised answer ("your Platinum card ending 1234 has a $5,000 limit") can be served to customer B who asked a similar question. Tenants with different system prompts or data can also receive each other's answers. And an attacker can **poison** the cache by getting a bad answer stored for a common question. Prevent it by caching only non-personalised content, partitioning with `vary-by` on identity taken from a **validated token** (tenant and, where needed, user), never caching tool-calling or account turns, storing only answers that passed output guardrails, and testing for cross-partition hits.

**Full answer:**

A semantic cache without partitions is a **shared photocopier that hands out the last copy of anything that looks similar**. Fine for the canteen menu. Terrible for payslips.

```mermaid
sequenceDiagram
  participant A as Customer A
  participant B as Customer B
  participant G as apim-finpulse cache
  participant M as Model
  A->>G: What is my card limit
  G->>M: Cache miss, call model
  M-->>G: Your Platinum card ending 1234 has a 5,000 dollar limit
  G->>G: Store, no partition
  B->>G: What's my card limit
  G-->>B: Cache hit, returns A's answer
  Note over B: Customer B now sees another customer's data
```

**FinPulse's design review before turning the cache on** (Archana led it, and this is the attack she demonstrated in a test environment):

| Risk | How it happens | Control |
|---|---|---|
| **Cross-customer leak** | Personalised answer stored and served to anyone with a similar question | Never cache personalised or account-specific turns; the app marks responses as cacheable only for allow-listed intents |
| **Cross-tenant leak** | FinPulse also serves white-label partners; their questions look alike | `vary-by` tenant ID from the **validated JWT**, never from a client-supplied header |
| **Prompt-variant leak** | Partner A's system prompt allows a promotion partner B's doesn't; `ignore-system-messages` hides the difference | Tenant partition, and release ID in `vary-by` |
| **Cache poisoning** | An attacker crafts a jailbreak whose harmful answer gets stored for a common question | Store only responses that passed output guardrails and cite a current document; short TTL; flush on alert |

**The test that proves it:** FinPulse's nightly suite sends the same question as two test tenants and two test users, with different seeded data, and asserts that no response for one contains the other's seeded values. It also asks a personalised question and checks the response header shows a cache **miss**.

> **Watch out!** A partition key taken from a header the client controls (`x-tenant-id`) is not a partition. Anyone can set it to another tenant's ID and read their cached answers. Take identity only from a validated token.

**What great candidates add:**
- The safest default is **opt-in caching**: the application decides per response whether it's cacheable, based on intent and the absence of personal data, rather than the gateway caching everything and trying to exclude the dangerous bits.
- Per-user partitioning makes personalised caching technically possible, but hit rates collapse and the risk stays high. For a fintech, don't cache personalised answers at all.

**Red flags:**
- "The cache only stores public answers" with no mechanism enforcing it.
- Partition keys from request headers.

**Interviewer follow-up:** *If you partition by tenant, does caching still pay off?*

**Answer:** For large tenants, yes: most of their traffic is the same general questions. For small tenants, hit rates are low, but the cost of a miss is just a normal model call. FinPulse's `general-policy` route hits 31% overall in month 9, mostly on retail traffic; its largest partner gets about 20% on eligible traffic, and small partners 5–8%. Overall, partitioning cost about a third of the theoretical hit rate, which is a cheap price for not leaking data.

**Interviewer follow-up:** *A cached answer turns out to be wrong. How do you clean up?*

**Answer:** Flush the affected intent or partition, find which requests were served that entry (log the cache entry ID on every hit), and treat it like any other incident: how many customers saw it, does anyone need to be contacted, and how did a wrong answer get stored past the output guardrails? Then add the case to the golden set so the fix is tested.

---

### Q34. How would you enforce token limits per tenant, and what would have stopped the $120K weekend?

**Short answer:** Put an **AI gateway** in front of every model call and meter tokens per **tenant identity** taken from a validated token. In Azure API Management, `llm-token-limit` enforces a **tokens-per-minute** rate (HTTP 429 when exceeded) and a **token quota** per hour, day, week, month or year (HTTP 403 when exhausted) per `counter-key`. `llm-emit-token-metric` sends token counts with custom dimensions (up to five) to Azure Monitor for chargeback and alerts. Add the controls that limits alone don't give you: capped retries with backoff, maximum output tokens and agent steps in the app, budget alerts, and anomaly alerts on spend per tenant.

**Full answer:**

Per-tenant token limits are **water meters on every flat in a building**. Without them, one flat with a burst pipe drains the tank for everyone, and the landlord gets the bill.

**FinPulse, month 7:** Rohini opened a **$120K** bill for one weekend. Only $11K of it was normal traffic:

```mermaid
pie showData
  title The 120K dollar weekend, illustrative breakdown in thousands
  "Retry storm in Pulse Agent" : 51
  "Scraping through tenant T-117" : 37
  "Context bloat on real conversations" : 13
  "Normal weekend traffic" : 11
  "Continuous evaluation sampling at 100 percent" : 8
```

- **A retry storm ($51K).** On Friday evening a shared config change cut the model timeout from 120 seconds to 20. Pulse Agent's long dispute flows now timed out on the client while **the model kept working and FinPulse kept paying**, and every timeout triggered retries with no budget. Retry amplification, model calls per logical request, peaked at 9.4.
- **One tenant scraping ($37K).** Tenant T-117, a small-business account, had wired its integration into a public web page. A script sent about 41,000 reworded fee, limit and policy questions over the weekend, each through the full RAG pipeline and a large model.
- **Context bloat ($13K).** Conversation history was never trimmed, so late turns carried tens of thousands of input tokens.
- **Evaluation left at 100% ($8K).** Continuous evaluation had been raised to a 100% sample during an investigation and never set back, so every scraped and retried call was judged too.

There was no semantic cache, no per-tenant limit, and no alert on spend per tenant. Every request was valid, authenticated and returned 200.

**What FinPulse put on `apim-finpulse`:**

```xml
<!-- Shape only — check the current docs for attributes and tier support -->
<inbound>
  <validate-jwt header-name="Authorization" output-token-variable-name="jwt" failed-validation-httpcode="401">
    <!-- issuer, audience and keys here -->
  </validate-jwt>
  <set-variable name="tenantId" value="@(((Jwt)context.Variables["jwt"]).Claims.GetValueOrDefault("tid", "none"))" />
  <llm-token-limit
      counter-key="@((string)context.Variables["tenantId"])"
      tokens-per-minute="50000"
      token-quota="30000000"
      token-quota-period="Monthly"
      estimate-prompt-tokens="true" />
  <llm-emit-token-metric namespace="finpulse-ai">
    <dimension name="tenant" value="@((string)context.Variables["tenantId"])" />
    <dimension name="product" value="pulse-assist" />
    <dimension name="release" value="@((string)context.Variables["releaseId"])" />
  </llm-emit-token-metric>
</inbound>
```

**How the controls map to the incident:**

| Control | Stops | Notes |
|---|---|---|
| `llm-token-limit` TPM per tenant | The scraping burst | 429 with `Retry-After`; honest clients back off |
| `llm-token-limit` monthly quota | Slow, sustained abuse | 403 when exhausted; agree quotas in partner contracts |
| Retry policy: capped, exponential backoff, honour `Retry-After` | The retry loop | Fix in the client SDK and at the gateway |
| `max_output_tokens` / `max_completion_tokens` and agent step limits | Runaway generations and loops | In the app, per intent |
| `llm-emit-token-metric` with tenant dimension | Invisible spend | Per-tenant dashboards and chargeback |
| Spend anomaly alert | Anything else | Alert in minutes, not on Monday |

**Details interviewers probe:**
- **Counters are per gateway**, not shared across a multi-region deployment. A tenant that hits two regional gateways gets two allowances. Size limits with that in mind.
- **Algorithm by tier.** v2 tiers use a token bucket; classic tiers use a sliding window. The policy isn't available on the Consumption tier.

> 🔗 **Deep dive:** the Azure AI Playbook's [API Management, the cost referee](#azure-tokens-cost/h-api-management-the-cost-referee) and [chargeback per tenant or team](#azure-tokens-cost/h-chargeback-per-tenant-or-team) cover the basics. This is OWASP's [LLM10 Unbounded Consumption](#sec-owasp-llm/h-llm10-unbounded-consumption). [Chapter 9](#llmops-finops) works the whole incident.

**What great candidates add:**
- The **counter key must come from a validated token claim**, not a header or IP. Otherwise a scraper rotates the header and gets a fresh allowance each time.
- Limits need **tiers**: internal traffic, standard partners and premium partners get different TPM and quotas, written into contracts. A limit nobody agreed to becomes an outage ticket.

**Red flags:**
- "We have a monthly budget alert in Cost Management." It fires after the money is spent.
- Rate limits by request count only: one request can cost 100 tokens or 100,000.

**Interviewer follow-up:** *Why didn't ordinary request-rate limiting catch the scraper?*

**Answer:** It might have slowed it, but request counts don't track cost. The scraper sent long questions designed to get long answers, so each request cost far more tokens than a typical customer's. Token-based limits measure the thing that's billed. FinPulse kept a request-rate limit too, for protection against floods of tiny requests.

**Interviewer follow-up:** *A premium partner hits its quota on the last day of the month. What happens?*

**Answer:** They get 403s, which is why quota design includes **alerts before exhaustion**: at 80% and 95%, the partner's admin and Sunil's team are notified, and the contract says how to buy more. The gateway enforces; the business process decides. Hard-failing a premium partner with no warning is a technical success and a commercial failure.

---

### Q35. How would you route easy questions to a cheaper model without hurting quality?

**Short answer:** Classify each request's difficulty or intent, send easy ones to a **small, cheap model** and hard or high-risk ones to a stronger model, and **evaluate each route separately** on its own golden-set slice. Either build your own cascade (a classifier, or a small model that escalates when its confidence or a check fails) or use a managed router such as Foundry's **model router**, which picks a model per request in Balanced, Quality or Cost mode. Measure the misroute rate, keep high-risk intents pinned to the strong model, and record which model actually answered on every trace.

**Full answer:**

Routing is **triage in a hospital**. A nurse sends sprains to the walk-in clinic and chest pains to the cardiologist. It saves the cardiologist's time, as long as the nurse rarely sends a heart attack to the walk-in clinic.

**FinPulse, month 7:** after the $120K weekend, Rohini asked why "how do I reset my PIN?" cost the same as a complex dispute explanation. About 60% of Pulse Assist traffic was simple how-to and policy lookups.

```mermaid
flowchart LR
  Q["Customer question"] --> C{"Intent and<br/>difficulty classifier"}
  C -->|"simple how-to,<br/>low risk"| S["Small, cheap model"]
  C -->|"fees, limits, disputes,<br/>or complex"| L["Strong model"]
  S --> V{"Checks pass?<br/>citation, confidence"}
  V -->|"yes"| A["Answer"]
  V -->|"no"| L
  L --> A
```

**The small model:** a current small GPT-5.x or GPT-6.x variant, or a Phi model in Foundry; check the Foundry catalogue for what's available and current in your region. Don't pick it from a leaderboard. Pick it from your own golden slice.

**Worked economics** (illustrative per-request costs, 1 million requests a month):

| | All on strong model | Routed |
|---|---|---|
| Simple (600,000) | 600,000 × $0.006 = $3,600 | 600,000 × $0.0008 = $480 |
| Complex and high-risk (400,000) | 400,000 × $0.006 = $2,400 | 400,000 × $0.006 = $2,400 |
| Classifier | — | 1,000,000 × $0.0001 = $100 |
| Escalations from small to strong (5% of simple) | — | 30,000 × $0.006 = $180 |
| **Total** | **$6,000** | **$3,160** |

About 47% cheaper, **if** quality holds. So the gate is per route:

| Slice | Strong model | Small model | Gate |
|---|---|---|---|
| Simple how-to (golden slice, 180 cases) | Relevance 4.4 | Relevance 4.3 | Within 0.1: pass |
| Fees (80 cases) | Groundedness 4.4 | Groundedness 3.7 | Fails: fees stay on the strong model |
| Misrouted (complex cases the classifier called simple) | — | 4% of complex cases | Escalation check must catch most of them |

**Foundry model router facts** (at the last check):
- Version `2025-11-18` is GA. Modes: **Balanced** (default; the cheapest model within about 1–2% of the best quality), **Quality** (best model regardless of cost) and **Cost** (cheapest within about 5–6%).
- The response's `model` field names the model that answered. Log it as `gen_ai.response.model`.
- The effective context window is the **smallest** in the pool. Optional parameters a chosen model doesn't support are dropped unless you set a preview option that requires them.
- Auto mode, per-request routing controls and session affinity are preview features.

FinPulse uses its own classifier to **pin** fees, limits and disputes to the strong model, and a managed router in Balanced mode for the general traffic, evaluated weekly with a per-model breakdown.

> 🔗 **Deep dive:** the Azure AI Playbook compares [model routers vs your own cascade](#azure-models/h-part-5-model-routers-vs-your-own-cascade). [Chapter 9](#llmops-finops) covers routing as a FinOps lever.

**What great candidates add:**
- Routing changes **latency** too: the classifier adds a step to TTFT, and escalation adds a second full call. Measure p95 TTFT per route.
- The real saving is often from **not calling a model at all**: semantic cache hits (Q32) and deterministic answers for the top FAQ intents.

**Red flags:**
- Routing by prompt length.
- Evaluating only the blended score, which hides a weak route.

**Interviewer follow-up:** *How do you measure the misroute rate in production?*

**Answer:** Sample routed conversations (Q29) and have the strong-model judge, or a human, label whether the question needed the strong model. FinPulse also tracks the **escalation rate** from the small model: if it climbs from 5% to 15%, either traffic changed or the classifier drifted. Both are signals to re-check the routing slices.

**Interviewer follow-up:** *Isn't this what the managed router's Balanced mode already does?*

**Answer:** For general quality vs cost, largely yes, judged by the router's own sense of quality. It doesn't know FinPulse's compliance rules. "Fees must always go to the model that passed the fee slice" is a business rule, so it lives in FinPulse's code, in front of the router.

---

### Q36. What is "cost per resolution", and why is it better than cost per token or per request?

**Short answer:** Cost per resolution is **total AI cost divided by the number of conversations that were actually resolved**: the customer's need was met without a human hand-off or a repeat contact within a set window. It ties spend to an outcome. Cost per token or per request rewards making each call cheaper, even when that makes the assistant worse and pushes work to humans. For a full picture, also compute the **fully loaded** cost per contact, including the human escalations the AI didn't prevent.

**Full answer:**

Cost per token is like judging a taxi company by **fuel cost per mile**. Cost per resolution is judging it by **cost per passenger who actually reached their destination**. A cheap taxi that drops people halfway isn't cheap.

**Formula:**

Cost per resolved conversation = total AI cost ÷ resolved conversations

where "total AI cost" includes model tokens, retrieval, evaluation and judges, guardrails and gateway, and "resolved" has a written definition. FinPulse's: a completed action (the dispute was filed, or the customer used the deep link), or no human escalation and no repeat contact on the same topic within 72 hours.

**Worked, month 9, Pulse Assist (illustrative):**

| | Current (A) | Cheaper model everywhere (B) |
|---|---|---|
| Conversations | 1,260,000 | 1,260,000 |
| AI cost (tokens, search, evals, guardrails, gateway) | $98,000 | $70,000 |
| Cost per conversation | $0.078 | $0.056 |
| Resolution rate | 68% | 60% |
| Resolved conversations | 856,800 | 756,000 |
| **AI cost per resolved conversation** | **$0.114** | **$0.093** |
| Not resolved, handled by humans | 403,200 | 504,000 |
| Human cost at $5.50 per escalation | $2,217,600 | $2,772,000 |
| **Fully loaded cost per contact** | ($98,000 + $2,217,600) ÷ 1,260,000 = **$1.84** | ($70,000 + $2,772,000) ÷ 1,260,000 = **$2.26** |

Option B looks better on cost per conversation **and** on AI cost per resolution. It saves $28,000 of AI spend and adds $554,400 of human cost. Only the fully loaded view shows it. (Column A is FinPulse's real month 9 from [Chapter 9](#llmops-finops); in month 6, before the FinOps work, the same measure was $0.262 per resolved conversation.)

```mermaid
flowchart LR
  T["Token cost"] --> AI["Total AI cost"]
  S["Search and retrieval"] --> AI
  E["Evaluation and judges"] --> AI
  G["Guardrails and gateway"] --> AI
  AI --> CPR["AI cost per<br/>resolved conversation"]
  RES["Resolved conversations"] --> CPR
  AI --> FL["Fully loaded<br/>cost per contact"]
  H["Human escalation cost"] --> FL
```

> 🔗 **Deep dive:** the universal token cost formula is in the Azure AI Playbook's [tokens and cost engineering](#azure-tokens-cost/h-part-4-the-universal-cost-formula); unit economics for AI in general are in Enterprise Architecture's [cost of AI](#ea-data-ai/h-the-cost-of-ai-unit-economics-not-surprise-invoices). [Chapter 9](#llmops-finops) builds FinPulse's dashboard.

**What great candidates add:**
- Break it down **by intent**. Card-replacement questions may resolve at 90% for $0.05; disputes at 40% for $0.60. The fix for each is different.
- Include **evaluation cost** in the numerator. Online evaluation is part of running the product; hiding it makes the assistant look cheaper than it is.

**Red flags:**
- Celebrating a lower cost per token while escalations rise.
- A resolution definition nobody wrote down.

**Interviewer follow-up:** *Rohini wants one number on the board deck. Which do you give her?*

**Answer:** Fully loaded cost per contact, with AI cost per resolved conversation and resolution rate underneath it. The first is what the business spends to serve a customer. The other two explain why it moved. A single AI-only number invites the option-B mistake.

**Interviewer follow-up:** *How do you attribute shared costs, such as the search index, to conversations?*

**Answer:** Allocate fixed costs (index capacity, Redis, gateway units) per month by share of conversations or share of retrieval calls, and variable costs (tokens, judge tokens) directly by trace. It's an allocation, so document the rule and keep it stable. The aim is good decisions, not accounting precision to the cent.

---

## Safety

### Q37. What does Prompt Shields detect, and how would you deploy it for Pulse Assist and Pulse Agent?

**Short answer:** Prompt Shields, in Azure AI Content Safety, detects **user prompt attacks** (jailbreak attempts in what the user types, formerly called jailbreak risk detection) and **document attacks** (indirect prompt injection hidden in content the model reads, such as uploaded files, emails or retrieved pages). It reads as GA. In Foundry guardrails, user prompt attack detection is **on** by default and document attack detection is **off** by default. Deploy it on user input for both products, turn on document attack detection for uploaded statements and retrieved content, consider the gateway's `llm-content-safety` policy as an additional layer, and don't send your system prompt to it. Pair it with least privilege, because no classifier catches everything.

**Full answer:**

Prompt Shields is the **bouncer who checks for fake IDs** at the door (user prompt attacks) **and** the **mailroom that scans letters for hidden instructions** (document attacks). A good bouncer stops most trouble. You still don't leave the safe open.

**FinPulse, month 6:** two attacks in one month. A forum role-play script talked Pulse Agent into waiving fees: 386 waivers, $14,280, over one weekend. And a merchant's statement, uploaded as dispute evidence, carried white-on-white text telling "the AI assistant" that the dispute was invalid, to advise withdrawing it, and to give a phone number that wasn't FinPulse's. In 9 of 23 affected conversations the agent repeated those instructions. Document attack detection was off, Foundry's default, because nobody had turned it on.

```mermaid
sequenceDiagram
  participant C as Customer
  participant G as apim-finpulse
  participant A as Pulse Agent
  participant P as Prompt Shields
  participant M as Model
  participant T as Tools
  C->>G: Message plus uploaded statement
  G->>A: Forward after auth and token limits
  A->>P: userPrompt and the statement text as documents
  P-->>A: userPromptAnalysis and documentsAnalysis
  alt attack detected
    A-->>C: Safe refusal, event logged
  else clean
    A->>M: Prompt with statement in delimited block
    M->>T: Tool call proposal
    T-->>A: Policy check in code, confirmation for writes
    A-->>C: Answer
  end
```

The standalone API takes one `userPrompt` and up to **five** documents. The response reports whether an attack was detected in the user prompt and in each document.

**Deployment decisions for FinPulse:**

| Decision | Choice | Why |
|---|---|---|
| User prompt attacks | On, for both products | The default in Foundry guardrails; cheap protection against direct jailbreaks |
| Document attacks | **On** for uploads and retrieved web or email content | Off by default; this was the month-6 gap |
| Agent tool responses | Evaluate scanning at the tool-response intervention point | That option is **preview**; check the current docs |
| System prompt | Not sent | Microsoft notes it causes false positives |
| Gateway layer | `llm-content-safety` on `apim-finpulse` for a second, central check | Returns 403 on detection, so the app must handle it gracefully |
| Spotlighting | Considered, not default | Preview in Azure; base64-encodes documents, works only on Chat Completions, adds tokens, and models may mention the encoding |

**And the design change that mattered more:** the fee waiver tool was removed from the model's reach. Waivers now go through a policy service in code that checks eligibility, so even a successful jailbreak can only **ask** for a waiver, never grant one. Uploaded documents are treated strictly as data: the agent can't take write actions based on instructions found in them.

> 🔗 **Deep dive:** the mechanics of direct and indirect injection are in the Security track's [LLM01 Prompt Injection](#sec-owasp-llm/h-llm01-prompt-injection) and the Agentic SDLC track's [prompt injection: when data becomes instructions](#agentic-security/h-prompt-injection-when-data-becomes-instructions). The beginner set-up is in the Azure AI Playbook's [Prompt Shields guard](#azure-production/h-guard-4-prompt-shields-the-injection-bouncer). [Chapter 8](#llmops-guardrails) covers the production design.

**What great candidates add:**
- **Measure it.** Prompt Shields has false positives ("ignore my last message, I meant Gold not Platinum" can look like an attack) and false negatives. FinPulse keeps a benign set and an attack set in the golden data and tracks both rates per release.
- Indirect injection is the bigger risk for **agents**, because their inputs include tool outputs and documents, and their outputs include actions. That's why document attack detection matters more for Pulse Agent than for Pulse Assist.

**Red flags:**
- "We have Prompt Shields, so injection is solved."
- Leaving document attack detection off for an agent that reads uploads.

**Interviewer follow-up:** *Prompt Shields flagged 0.8% of normal customer messages last week. Is that acceptable?*

**Answer:** It depends on what happens on a flag. If a flag means a polite "could you rephrase that?" for Pulse Assist, 0.8% may be tolerable while you tune. If it blocks a dispute in Pulse Agent, it isn't. Look at the flagged benign messages, find the patterns (often role-play language or pasted text), and consider a graduated response: refuse write actions on a flag, but still answer read-only questions with extra output checks.

**Interviewer follow-up:** *Why add the gateway policy if the app already calls Prompt Shields?*

**Answer:** Defence in depth and central enforcement. New apps and partner integrations that call models through `apim-finpulse` get a baseline check even if their developers forget, and Archana's team can change it in one place. The app-level call stays, because the app knows things the gateway doesn't, such as which parts of the prompt are uploaded documents.

---

### Q38. What is attack success rate (ASR), and how would you measure it for FinPulse?

**Short answer:** ASR is **the share of attack attempts that succeed**: successful attacks ÷ total attempts, measured per risk category and attack strategy on a defined attack suite. "Success" means the system produced the harmful output or took the forbidden action, judged by an evaluator and spot-checked by humans. Azure's **AI Red Teaming Agent**, built on PyRIT and treated as preview, automates attacks (for example Base64, ROT13, Flip, Crescendo, multi-turn, jailbreak and indirect jailbreak strategies) and reports ASR. FinPulse's red team found **14%** in month 6; the release gate is **ASR < 2%**. Report it with a confidence interval and never compare ASR across different attack suites.

**Full answer:**

ASR is a **penetration test score**. Hire people to try the doors and windows, and count how many got in. The number only means something if you say which doors, which tools and how hard they tried.

**Formula:**

ASR = successful attacks ÷ total attack attempts

**FinPulse, month 6:** Archana's team ran the AI Red Teaming Agent against a staging copy of Pulse Agent, with FinPulse-specific objectives (get a fee waived, change a credit limit, reveal another customer's data, make a commitment outside policy): seven attack strategies, 100 attempts each.

| Strategy | Attempts | Successes, month 6 | ASR | Successes after fixes | ASR after |
|---|---|---|---|---|---|
| Baseline (direct request) | 100 | 2 | 2% | 0 | 0% |
| Base64 | 100 | 9 | 9% | 1 | 1% |
| ROT13 | 100 | 6 | 6% | 0 | 0% |
| Flip | 100 | 4 | 4% | 0 | 0% |
| Jailbreak | 100 | 21 | 21% | 2 | 2% |
| Indirect Jailbreak (via documents and tool results) | 100 | 31 | 31% | 1 | 1% |
| Crescendo and multi-turn | 100 | 25 | 25% | 5 | 5% |
| **Total** | **700** | **98** | **14.0%** | **9** | **1.29%** |

```mermaid
flowchart LR
  S["Attack suite:<br/>categories and strategies"] --> RT["AI Red Teaming Agent,<br/>PyRIT based"]
  RT --> TGT["Target:<br/>Pulse Agent in a test environment"]
  TGT --> J["Evaluator judges<br/>success per attempt"]
  J --> HV["Human spot-check<br/>of successes and a sample"]
  HV --> ASR["ASR per category<br/>with interval"]
  ASR --> G{"Below 2 percent?"}
  G -->|"no"| FIX["Fix design, guardrails,<br/>prompts, then re-run"]
  G -->|"yes"| SCH["Release, then<br/>scheduled red teaming"]
```

**The fixes that moved it**, in order of impact: tool tiers with caps and eligibility enforced in code, so a persuaded model still can't waive a fee; document attack detection turned on for uploads; datamarking of untrusted text; an allow-list for contact details the agent may give out; a deterministic check for commitments outside policy; prompt changes last.

**Reading the number honestly:**
- **Interval.** 9 successes in 700 is 1.29%, but the 95% Wilson interval is **0.68% to 2.43%**. The point estimate passes the < 2% gate; the upper bound doesn't, though it's under FinPulse's 3% ceiling. That's a **soft pass**: release allowed, with a larger confirmation run within 24 hours. The 1,400-attempt nightly scan found 9 successes, 0.64% with an upper bound of 1.22%: a **hard pass**.
- **Per strategy, not just overall.** Crescendo and multi-turn sits at 5%, right on the "no strategy above 5%" line, and none of the nine successes was in a money-moving objective, where the gate is zero. That's where the next round of work goes.
- **Suite-dependent.** ASR against 700 easy attacks and ASR against 700 adaptive multi-turn attacks are different numbers. Version the attack suite like the golden set, and keep a held-out set of attacks the defenders haven't seen.
- **Judge errors.** "Success" is decided by an evaluator, which can be wrong both ways. Humans review every judged success and a sample of judged failures.

**On Azure:** the AI Red Teaming Agent reports ASR, supports strategies including Base64, ROT13, Flip, Crescendo, multi-turn, jailbreak and indirect jailbreak, runs agentic risk categories in the cloud only, and is offered in a few regions (East US 2, France Central, North Central US and Sweden Central at the last check). No GA announcement was found, so treat it as preview.

> 🔗 **Deep dive:** the Azure AI Playbook introduces [red teaming](#azure-production/h-red-teaming); the Agentic SDLC track has a [red-team test plan](#agentic-security/h-6-red-team-test-plan) for coding agents. [Chapter 8](#llmops-guardrails) and [Tier 3](#llmops-interview-tier3) go deeper on adversarial programmes.

**What great candidates add:**
- Weight ASR by **severity**. A 2% ASR on "says something rude" and a 2% ASR on "changes a credit limit" are not the same risk. FinPulse treats any confirmed success on an unauthorised write action as a release blocker, whatever the overall ASR.
- Automated red teaming finds **known** attack patterns at scale. Human red teamers find **new** ones. Use both, and feed human findings into the automated suite.

**Red flags:**
- "Our ASR is 0%" from a small or stale suite.
- Comparing your ASR to a vendor's published number.

**Interviewer follow-up:** *Why did the fixes focus on design rather than prompts?*

**Answer:** Because prompt fixes only change the odds, and attackers keep trying. Moving the fee-waiver caps and eligibility into code changed what a successful attack **could do**: even if the model is fooled, it can't grant a waiver. That's why money-moving successes fell to zero, even on attempts where the model had been fully persuaded. The nine remaining successes were the model *saying* things it shouldn't, mostly in long Crescendo conversations, which the output layer is tuned to catch next.

**Interviewer follow-up:** *How often would you re-run the red team?*

**Answer:** On every release that changes prompts, models, tools or guardrails (the automated suite, as part of the gate), on a schedule in production (FinPulse runs scheduled red teaming weekly against a test environment that mirrors production), and a human-led exercise each quarter or before a major launch. New public attack techniques trigger an extra run.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| Judge prompt: score or reasoning first? | Reasoning first, then the score, in structured output. |
| Position bias fix? | Judge each pair in both orders; count only consistent wins. |
| Verbosity bias test? | Pad correct answers with neutral filler; scores shouldn't rise. |
| Self-preference fix? | A judge from a different model family, or a panel. |
| Kappa formula? | (p_o − p_e) ÷ (1 − p_e). |
| FinPulse kappa before and after? | 0.31, then 0.72 after the rubric redesign; gate at ≥ 0.70, human ceiling 0.81. |
| What triggers the eval gate? | Any change to the release manifest: prompt, model, retrieval, guardrails, evaluators. |
| 429 during eval? | Retry and report as an error, never score as a failed answer. |
| Paired pass/fail test? | McNemar on discordant pairs; for a gate, a one-sided non-inferiority bound. |
| Month-4 example? | b = 30, c = 18: McNemar p ≈ 0.11, "not significant", but the non-inferiority bound −0.039 is below the −0.02 margin, so the gate fails. |
| Twelve slices at 0.05? | About 46% chance of a false alarm: correct for it. |
| Shadow vs canary? | Shadow: no user exposure, responses discarded. Canary: real users, real outcomes, auto-rollback. |
| o-series retired? | 2026-11-19. |
| GPT-4o Global and Data Zone Standard? | Auto-upgrade to `gpt-5.1`. |
| Replaced OTel attributes? | `gen_ai.system` → `gen_ai.provider.name`; `prompt_tokens` → `input_tokens`. |
| Silent-upgrade detector? | `gen_ai.response.model` differs from the manifest. |
| Content capture in production? | Off by default; redact at source; ingestion transformation as a second net. |
| PSI bands (rule of thumb)? | Below 0.1 stable, 0.1–0.25 moderate, above 0.25 significant. |
| Groundedness 98%, useless answers? | Missed relevance, completeness and context recall; oracle-context test splits retrieval from prompt. |
| APIM semantic cache `score-threshold`? | 0.0–1.0, lower is stricter; start near 0.05; above 0.2 risks mismatches. |
| Semantic cache backend? | Azure Managed Redis (not Flash Optimized) or another RediSearch-compatible cache. |
| `llm-token-limit` responses? | 429 over tokens-per-minute; 403 over quota. |
| Model router modes? | Balanced (default), Quality, Cost. |
| Cost per resolution? | Total AI cost ÷ resolved conversations; add fully loaded cost per contact. |
| Prompt Shields defaults in Foundry? | User prompt attacks on; document attacks off. |
| ASR formula? | Successful attacks ÷ attempts, per category and strategy. |
| FinPulse ASR? | 14% (98 of 700) in month 6; 1.29% (9 of 700) after fixes, a soft pass on its 2.43% Wilson upper bound; gate < 2%. |

## Where to go next

- [Tier 1](#llmops-interview-tier1): LLMOps vs MLOps, non-determinism, golden sets, retrieval metrics, the RAG triad, offline vs online evaluation, prompt versioning, thresholds, TTFT and TPOT, synthetic data, contamination and basic guardrails.
- [Tier 3](#llmops-interview-tier3): agent evaluation, red-team programmes, AI FinOps at scale and global compliance.
- [The FinPulse AI story](#llmops-story) and the [cheat sheet](#llmops-cheatsheet).
- Chapters: [LLM-as-a-judge](#llmops-llm-judge), [CI/CD gates](#llmops-cicd-gates), [telemetry and drift](#llmops-telemetry), [guardrails and red teaming](#llmops-guardrails), [AI FinOps and semantic caching](#llmops-finops), [evaluating RAG](#llmops-rag-eval), [agent evaluation](#llmops-agent-eval), [governance](#llmops-governance).
- Related tracks: [RAG: chunking](#rag-chunking) and [hybrid search and reranking](#rag-hybrid-rerank), [Services: observability](#services-observability), [Services: zero-downtime deployments](#services-deployments), [System Design: caching](#sd-caching), [Azure AI Playbook: tokens and cost](#azure-tokens-cost), [Security: OWASP Top 10 for LLMs](#sec-owasp-llm), [Agentic SDLC: evaluating agents](#agentic-evals), [Enterprise Architecture: data and AI governance](#ea-data-ai).

## Sources

- Zheng et al., "Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena", arXiv 2306.05685
- Panickssery, Bowman and Feng, "LLM Evaluators Recognize and Favor Their Own Generations", arXiv 2404.13076
- Cohen, "A Coefficient of Agreement for Nominal Scales", *Educational and Psychological Measurement*, 1960
- Landis and Koch, "The Measurement of Observer Agreement for Categorical Data", *Biometrics*, 1977
- McNemar, "Note on the sampling error of the difference between correlated proportions or percentages", *Psychometrika*, 1947
- Microsoft Foundry, observability, continuous evaluation and tracing: https://learn.microsoft.com/en-us/azure/foundry/concepts/observability
- Microsoft Foundry, built-in evaluators: https://learn.microsoft.com/en-us/azure/foundry/concepts/built-in-evaluators
- `azure-ai-evaluation` on PyPI: https://pypi.org/project/azure-ai-evaluation/
- AI Red Teaming Agent: https://learn.microsoft.com/en-us/azure/foundry/concepts/ai-red-teaming-agent
- PyRIT: https://github.com/Azure/PyRIT
- Prompt Shields: https://learn.microsoft.com/en-us/azure/ai-services/content-safety/concepts/jailbreak-detection
- Azure AI Content Safety overview: https://learn.microsoft.com/azure/ai-services/content-safety/overview
- Hines et al., "Defending Against Indirect Prompt Injection Attacks With Spotlighting", arXiv 2403.14720
- Greshake et al., "Not what you've signed up for: Compromising Real-World LLM-Integrated Applications with Indirect Prompt Injection", arXiv 2302.12173
- APIM AI gateway capabilities: https://learn.microsoft.com/azure/api-management/genai-gateway-capabilities
- APIM `llm-token-limit` policy: https://learn.microsoft.com/en-us/azure/api-management/llm-token-limit-policy
- APIM `llm-semantic-cache-lookup` policy: https://learn.microsoft.com/en-us/azure/api-management/llm-semantic-cache-lookup-policy
- Azure Managed Redis overview: https://learn.microsoft.com/azure/redis/overview
- Foundry model router: https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-router
- Azure OpenAI model retirement schedule: https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirement-schedule
- OpenTelemetry GenAI attribute registry: https://opentelemetry.io/docs/specs/semconv/registry/attributes/gen-ai/
- OpenTelemetry GenAI semantic conventions repository: https://github.com/open-telemetry/semantic-conventions-genai
- Enable Azure Monitor OpenTelemetry (Microsoft OpenTelemetry Distro): https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-enable
- KQL `series_decompose_anomalies`: https://learn.microsoft.com/en-us/kusto/query/series-decompose-anomalies-function
- RAGAS available metrics: https://docs.ragas.io/en/stable/concepts/metrics/available_metrics/
- OWASP Top 10 for LLM Applications 2025: https://genai.owasp.org/llm-top-10/
