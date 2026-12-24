---
title: Interview bank · Tier 2, judge biases, CI/CD gates, tracing and semantic caching
track: LLMOps and AI Evaluation
date: 2026-12-02
summary: Twenty-two practical LLMOps (running LLM apps in production) questions. They cover LLM-as-a-judge design, position, verbosity and self-preference bias, pairwise vs pointwise scoring, kappa calibration, CI eval gates, flaky evals, significance testing, shadow vs canary, model deprecation, OpenTelemetry GenAI tracing, PII in traces, online sampling, drift, the 98% groundedness puzzle, semantic caching, per-tenant token limits, model routing, cost per resolution, Prompt Shields and attack success rate. Each has a FinPulse answer and interviewer follow-ups.
---

"Our groundedness is 98%," the candidate says, and smiles. The interviewer doesn't smile. "And what do your users say?" After this page, you can answer 22 senior questions about judges, gates, traces, caches and attacks. For each number, you can also say how it can be wrong.

## Learning objectives

After reading this page, you'll be able to:

- Design and check an LLM judge
- Design evaluation gates and safe rollouts
- Trace LLM calls without leaking private data
- Control cost with caching, limits and routing
- Measure and defend against prompt attacks

## In short

This is part 2 of the LLMOps and AI Evaluation interview bank: **Q17–Q38**. Tier 1 asked "do you know the metrics?" Tier 2 asks a harder question: **can you run evaluation as a production system?** That means:

- judges (LLMs that score answers) that you can trust;
- gates (pass/fail checks before release) that do not change result at random;
- traces (records of each request) that do not leak private data;
- caches that never give one customer's answer to another;
- bills that do not surprise you.

> **Aha!** In Tier 2, every good answer names **the thing that measures** and **how that measurement can be wrong**.
>
> "We use an LLM judge" scores little. This scores well: "We use a judge from a different model family. We swap the answer order to cancel position bias. Every month we check that it still agrees with Prakash's reviewers, because in month 2 its kappa (agreement score) was 0.31."

## How to use this tier

This section explains how answers are scored and how the questions are grouped.

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Honest measurement** | You say how your metric can be wrong: bias, noise, sampling, contamination (test data leaking into the system). |
| **Statistical sense** | You can tell a real drop from random noise, and say how many cases you need. |
| **Production realism** | You know what runs while the user waits, what runs on a sample, and what it costs. |
| **Platform depth** | You know Foundry evaluation, OpenTelemetry GenAI conventions (naming rules), APIM AI gateway policies and Content Safety. For things that change often, you say so. |
| **Proportionality** (effort that fits the need) | You measure what a judge, a cache or a router gives you before you add it. |

### The answer framework

The same five steps as [Tier 1](#llmops-interview-tier1), with one step added, "how it lies" (how it can be wrong):

```mermaid
flowchart TB
  M["1 · Metric or control<br/>What you measure or enforce"]
  H["2 · How it lies<br/>Bias, noise, leakage, sampling error"]
  C["3 · Correction<br/>Calibration, swaps, repeats, partitions"]
  T["4 · Threshold and cost<br/>What passes, what it costs to run"]
  E["5 · Evidence<br/>Traces, reports and dashboards on Azure"]
  M --> H --> C --> T --> E
```

Candidates forget step 2 most often. For example, "our cache catches 90% of the repeated questions" sounds great. In FinPulse's test (Q32), that setting also gave a wrong match in about 1 of 9 hits. Say that before the interviewer does.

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

> **Try this yourself:** answer each interviewer follow-up aloud before you read the full answer. Tier 2 interviewers spend most of their time on follow-ups.

---

## LLM-as-a-judge

These questions test whether you can trust a model that grades.

### Q17. How would you design an LLM-as-a-judge evaluator for Pulse Assist?

> **The idea:** A judge is a measuring tool that you build. It needs one clear thing to judge, a written scale and a check against people.

**Short answer:** Treat the judge as a **measuring tool** that you build, version and calibrate (check against humans).

- Give it one criterion (one thing to judge) per prompt.
- Give it a clear rubric (written scoring rules), with a description and an example for score levels.
- Give it the inputs it needs: question, retrieved text, answer, and a reference (expected answer) if you have one.
- Ask for **reasoning before the score**, in a fixed output format.
- Use a strong model, ideally from a different model family than the one that writes answers. Use settings that give stable results.
- Version the judge prompt and model together.
- Before you trust it, measure how well it agrees with human reviewers on a labelled calibration set.

**Full answer:**

An LLM judge is like a **new examiner**. Before they mark real exams, you give them a marking guide. They mark papers that your senior examiners already marked, and you check they agree. You also do not let them mark their own children's papers.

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
| **Anchored rubric** | Each score level is described in words, with an example answer at levels 1, 3 and 5 | Without these examples, "4" means different things on different days |
| **Reasoning first** | The output schema puts `reasoning` before `score` | The score depends on the reasoning, and you can check it |
| **Reference when available** | Swati's expected facts are passed in for golden cases | Turns an unclear "is this good?" into "are these facts there?" |
| **Structured output** | JSON schema with `score` as an integer from 1 to 5 | Free text such as "about a 4" can't be parsed reliably |
| **Different model family** | The judge comes from a different family than Pulse Assist's model, chosen from the Foundry catalogue | Reduces self-preference bias (favouring its own style) (Q19) |
| **Versioned** | `pulse-judge-groundedness@3` = prompt + model + version | A changed judge means a changed scale |

**Running it on Azure:** the `azure-ai-evaluation` SDK (code library; 1.18.3 at the last check) runs built-in evaluators such as Groundedness and Relevance. It also runs your own evaluators, written as code or as prompts. Cloud evaluations run through the Foundry SDK (`azure-ai-projects`) with `builtin.*` evaluator IDs.

Foundry lists a **Rubric** evaluator in preview. Check the current docs for exact class names.

> 🔗 **Deep dive:** [Chapter 4 · LLM-as-a-judge, rubrics and human calibration](#llmops-llm-judge) builds the judges from start to end. The Agentic SDLC track's [LLM-as-judge rubric](#agentic-evals/h-4-the-llm-as-judge-rubric) uses the same idea for coding agents.

**What great candidates add:**
- Prefer **analytic** rubrics (a list of yes/no items that add up to a score) to **holistic** ones ("rate the overall quality"). They agree with humans better and tell you *what* failed.
- Zheng et al.'s MT-Bench paper (2023) showed that strong judges can agree with human preferences about as well as humans agree with each other. It **also** showed position, verbosity (length) and self-enhancement (own-work) biases. Quote both findings.

**Red flags:**
- "We ask the model to rate the answer from 1 to 10."
- Using the answering model as its own judge with no calibration.

**Interviewer follow-up:** *Why ask for reasoning before the score instead of after?*

**Answer:** Because the model writes from left to right. If the score comes first, the reasoning only defends a number already chosen. If reasoning comes first, the score follows from the analysis. In FinPulse's tests, this raised agreement with human reviewers noticeably. It also gives Swati a record to check when a score looks wrong.

**Interviewer follow-up:** *When would you not use an LLM judge at all?*

**Answer:** When a fixed code check works. Examples:

- exact tool arguments, or valid JSON;
- a required disclosure (legal warning) is present;
- a citation points to a current document ID;
- a number matches the policy table.

These checks are free, instant and never biased. FinPulse uses judges only for what code cannot decide, such as whether an explanation really answers the question.

---

### Q18. What is position bias in an LLM judge, and how do you correct it?

> **The idea:** A judge may prefer an answer because of where it sits, not how good it is. Swapping the order exposes this.

**Short answer:** In pairwise comparison (the judge picks the better of two answers), a judge often prefers the answer in one **position**, often the first, whatever the quality.

- Fix it by **judging every pair twice with the order swapped**.
- Count a win only when the judge picks the same answer both times. Otherwise record a tie.
- Report the **position consistency rate** (how often both orders agree) as a health number for the judge.

Pointwise scoring (scoring one answer alone) has a similar problem. The order of chunks or criteria in the prompt can change the score. So keep the layout fixed.

**Full answer:**

This is the **"first CV on the pile"** effect. Interviewers often remember the first candidate more kindly. Fair panels mix the order and check that their opinion stays the same.

**FinPulse, month 2:** the team was testing a cheaper model from a different provider for simple questions.

- Swati ran a pairwise test on 150 golden questions (fixed test set).
- A was the GPT-6.x answer. B was the cheaper model's answer. The judge was GPT-6.x.
- With A shown first, A won 100 times (67%).
- Then she ran every pair again with the order swapped. The judge changed its decision on 33 of the 150 pairs (22%).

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

**The swap-and-agree result on the 150 pairs:**

| Outcome | Count |
|---|---|
| A preferred in both orders | 67 |
| B preferred in both orders | 50 |
| Inconsistent (judge flipped with order) | 33 |
| **Position consistency rate** | (67 + 50) ÷ 150 = **78%** |
| **Win rate for A on consistent pairs** | 67 ÷ 117 = **57.3%** |

So the honest result was "A wins 57% of the pairs the judge can decide". It was not "A wins 67% of the time", which the single-order run claimed (100 ÷ 150). Part of that 57% was also self-preference (Q19), not quality.

**Other corrections:**
- **Mix and balance** the order across the run, so any bias left averages out.
- **Use neutral names** ("Response X" and "Response Y"), not "baseline" and "candidate".
- **Test the judge on identical pairs.** Put the same answer in both places. A fair judge should nearly always call it a tie. FinPulse's first judge picked "Answer 1" 67% of the time on identical pairs.

**What great candidates add:**
- Swapping doubles the judge cost of pairwise runs. It is usually worth it. A comparison without it is worse than none, because it gives false confidence.
- A low consistency rate is also a finding. It often means the two answers are really close, or the rubric is unclear. Fix the rubric before you pay for a bigger judge.

**Red flags:**
- Running pairwise comparisons in one fixed order.
- Reporting win rates without ties or a consistency rate.

**Interviewer follow-up:** *Why not just randomise the order once per pair and skip the swap?*

**Answer:** A random order removes the bias from the **average** over many pairs. But each single decision is still affected, and you cannot tell which ones.

Swapping checks each pair. So you know which decisions to trust and which pairs are too close to call. If money forces a choice, use random order across a large set and say so. For release decisions, swap.

**Interviewer follow-up:** *What consistency rate would worry you?*

**Answer:** Take pairs where humans see a clear winner. There, anything well below 90% means the judge is not reliable for that task.

On FinPulse's close model comparison, 78% was not alarming alone, because many pairs really were ties. So measure consistency on a calibration set where you know the human choice, not only on the pairs you are testing.

---

### Q19. What are verbosity bias and self-preference bias, and how did they show up at FinPulse?

> **The idea:** A judge can reward length, or its own model family, in place of quality. You find each by testing for it on purpose.

**Short answer:**

- **Verbosity bias:** a judge gives **longer** answers higher scores, even when the extra text adds nothing. To detect it, add empty filler to good answers and see if scores rise. Also track how length and score move together.
- **Self-preference** (self-enhancement) bias: a judge favours answers written by **its own model or model family**. To detect it, have humans and the judge compare answers from different families without knowing which model wrote them.
- **Reduce both:** rubrics that give no points for length, comparisons at equal length, a judge from a different family (or several judges), and regular checks against humans.

**Full answer:**

Verbosity bias is like a **student who writes six pages** and gets a better mark than one who wrote six correct lines. Self-preference is like a **teacher who marks higher when the handwriting looks like their own**.

**FinPulse, month 2:** the GPT-family judge preferred longer answers and its own model family. Compliance reviewers saw it first.

- Answers that hid the fee amount under three paragraphs of friendly text scored 9 on the judge's 1–10 scale.
- Short, correct answers scored 7.

| Answer length | Judge average | Compliance pass rate |
|---|---|---|
| Over 180 words | **8.3** | 54% |
| Under 80 words | **6.6** | 71% |

**Swati then added a padding test (adding filler) to the judge's test suite** (original judge, 1–10 scale):

| Set-up | Mean judge score | Compliance pass rate |
|---|---|---|
| 100 correct, concise answers | 7.4 | 88% |
| The same 100, each padded with an 80-word neutral paragraph restating general policy | 8.2 | 80% |
| **Change from padding** | **+0.8** | **−8 points** |

The facts were the same, with more words. The judge's score went up and the humans' score went down.

Across the whole golden set, the Spearman correlation (how strongly two rankings move together, 0 is none) between answer length and judge score was 0.48. After the fixes, it was 0.08. That is close to the 0.05 seen in human scores.

**The self-preference experiment:**

- Two generator models from different families answered the same 150 golden questions.
- The GPT-6.x judge (same family as generator X) chose the better answer each time. So did a judge from another family.
- Compliance reviewers checked the decisions without knowing which model wrote each answer.

```mermaid
pie showData
  title Judge choices when answers came from two model families
  "Judge picks own family X" : 100
  "Judge picks family Y" : 50
```

The GPT-6.x judge chose family X in 100 of 150 cases (67%). The other judge chose X 53% of the time. Compliance's own choices were close to that. The 14-point gap is the sign of self-preference.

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
- Zheng et al. (2023) reported position, verbosity and self-enhancement bias in strong judges. Panickssery et al. (2024) showed that LLM judges can recognise and favour their own text. Give these as the reason you test for bias. They prove nothing about any current model.
- Bias **differs by model and task**. Do not use other people's numbers. Run the padding and family tests on your own data each time you change the judge.

**Red flags:**
- "Our judge is GPT-class, so it's unbiased."
- Comparing two models using a judge from one of their families, with no correction.

**Interviewer follow-up:** *Your rubric now says "length earns no credit". How do you know it worked?*

**Answer:** Run the padding experiment and the length correlation again. If padded answers still score higher, the instruction alone did not work. That is common.

Then you need structure: a checklist where each required fact is a yes/no item. Extra words then have no way to earn points. FinPulse needed both:

- the instruction alone cut the padding effect from +0.8 to +0.4;
- only the four-item yes/no checklist removed it, because a padded answer and a short one pass exactly the same items.

**Interviewer follow-up:** *Can you just normalise scores by length?*

**Answer:** You can do it roughly, but it is risky. Some questions really need longer answers, such as a dispute explanation with several steps. It is better to compare answers of similar length.

You can also use statistics to remove the effect of length from the score (regression), and report the adjusted difference. Always keep human calibration as the true reference.

---

### Q20. Pairwise or pointwise judging: when do you use each?

> **The idea:** Pointwise gives a score you can set a pass mark on. Pairwise is better at spotting small differences between two versions.

**Short answer:**

- **Pointwise** judging scores each answer alone against a rubric (for example, groundedness 1–5). It gives **fixed** numbers. You can set thresholds, track them over time and use them in release gates.
- **Pairwise** judging shows the judge two answers to the same question and asks which is better. It notices **small** differences better and is closer to how humans compare. So it is better for choosing between two prompt or model versions. But it only says which is better. It costs more (more with order swaps). It cannot tell you that **both** are bad.

Use pointwise for gates and monitoring. Use pairwise to choose between A and B.

**Full answer:**

Pointwise is a **driving test**: each person is marked against a fixed standard, so you can say "pass" or "fail". Pairwise is a **taste test**: put two coffees side by side and ask which is better. Taste tests find small differences well. They cannot tell you if either coffee is fit to drink.

| | Pointwise | Pairwise |
|---|---|---|
| **Question asked** | "Score this answer from 1 to 5 on groundedness" | "Which of these two answers is better for this question?" |
| **Output** | An absolute score per answer | A win, loss or tie per pair |
| **Good for** | Release gates, dashboards, trends, online monitoring | Choosing between two versions, close calls |
| **Biases to watch** | Scale drift (scores slowly shifting), verbosity, being too easy on answers | Position bias (must swap), verbosity |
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

**Worked numbers, month 3:** two prompt versions both scored Groundedness 4.3 and Relevance 4.2 pointwise. Pointwise could not separate them. Pairwise on 200 questions, with swaps:

| Result | Count |
|---|---|
| New version wins in both orders | 81 |
| Baseline wins in both orders | 47 |
| Tie or inconsistent | 72 |

The win rate on decided pairs is 81 ÷ 128 = **63%**. A sign test (a test for whether wins beat chance) on 81 vs 47 gives p ≈ 0.003. p is the chance of seeing this by luck, so the preference is real.

The 1–5 scale was too rough to show it. Swati later found why. The new version gave the answer first and the warnings after. Both humans and the judge preferred that.

**What great candidates add:**
- You can turn pairwise results into a ranking of many versions with a **Bradley–Terry** or Elo-style model (rating systems from match results). Public model leaderboards work this way. It helps when you compare several models at once.
- Always run a pointwise gate **before** a pairwise comparison. If not, you can "win" against the baseline while both fail compliance.

**Red flags:**
- Using pairwise win rate as a release gate on its own.
- Pairwise without order swaps.

**Interviewer follow-up:** *Pointwise says both versions score 4.3, pairwise says the new one wins 63%. Which do you believe?*

**Answer:** Both, because they answer different questions. Pointwise says both are good enough. Pairwise says users would usually prefer the new one. These do not conflict. A 1–5 scale cannot say "slightly better", and pairwise can.

Release the new one. If the difference matters to customers, consider a finer rubric item, such as "starts with the direct answer".

**Interviewer follow-up:** *How would you use human reviewers with pairwise judging?*

**Answer:** Humans choose between two answers quickly, faster than they can give careful 1–5 scores. For each major release, FinPulse's reviewers compare 50 pairs. Those labels also calibrate the pairwise judge. The team tracks how often the judge agrees with the reviewers, in the same way as kappa.

---

### Q21. How do you calibrate an LLM judge against humans? Explain Cohen's kappa with numbers.

> **The idea:** Calibration means checking the judge against people. Kappa measures their agreement after removing agreement by luck.

**Short answer:**

- Take a **calibration set** that qualified humans labelled on their own.
- Let the judge label the same items.
- Measure agreement **beyond chance** with **Cohen's kappa**: κ = (p_o − p_e) ÷ (1 − p_e).
- p_o is the agreement you observe. p_e is the agreement you expect by luck, from how often each side uses each label.

Plain percent agreement misleads when one label is very common. For 1–5 scores, use **weighted kappa**. If kappa is low, improve the rubric and measure again. FinPulse went from **0.31** to **0.72** by redesigning the rubric. Also measure humans against each other. That is the highest score you can expect.

**Full answer:**

Calibration is like checking a **new bathroom scale** with weights you know. Kappa says how much better than random the scale agrees with the known weights.

**FinPulse, month 2:** the judge's compliance scores did not match Prakash's compliance reviewers. They checked 200 fee and limit answers. Each was labelled compliant (pass) or not compliant (fail):

**Before the rubric redesign:**

| | Reviewer: pass | Reviewer: fail | Judge total |
|---|---|---|---|
| **Judge: pass** | 110 | 51 | 161 |
| **Judge: fail** | 10 | 29 | 39 |
| **Reviewer total** | 120 | 80 | 200 |

- Observed agreement: p_o = (110 + 29) ÷ 200 = **0.695**
- Chance agreement: p_e = (161 × 120 + 39 × 80) ÷ 200² = (19,320 + 3,120) ÷ 40,000 = **0.561**
- κ = (0.695 − 0.561) ÷ (1 − 0.561) = 0.134 ÷ 0.439 = **0.31**

69.5% agreement **sounds** fine. Kappa says much of it is luck, because both sides say "pass" most of the time.

> **Interviewer:** "The judge and the reviewers agree on 139 of 200 answers. Isn't that good?"
>
> **Candidate:** "Imagine that both say 'pass' without reading. They'd still agree often. Kappa takes that luck away, and only 0.31 is left."

The table also shows **where** they disagree. The judge passed 51 answers that reviewers failed. Only 10 went the other way. The judge was too easy on exactly the cases compliance cares about.

**What Swati changed in the rubric:**
- A single "is this compliant? 1–5" question became a **checklist** of required disclosures (amount, when it applies, where to read the policy) and banned statements (promising a dispute result, suggesting a fee waiver).
- **Anchors** (example answers) from real FinPulse cases at each level, chosen from the 51 too-easy disagreements.
- **Reasoning before the score**, with the reviewers' written guide pasted in almost word for word.

**After the redesign**, on a new, held-out (not seen before) set of 200 items:

| | Reviewer: pass | Reviewer: fail | Judge total |
|---|---|---|---|
| **Judge: pass** | 106 | 13 | 119 |
| **Judge: fail** | 14 | 67 | 81 |
| **Reviewer total** | 120 | 80 | 200 |

- p_o = (106 + 67) ÷ 200 = **0.865**
- p_e = (119 × 120 + 81 × 80) ÷ 40,000 = (14,280 + 6,480) ÷ 40,000 = **0.519**
- κ = (0.865 − 0.519) ÷ (1 − 0.519) = 0.346 ÷ 0.481 = **0.72**

The errors are now even: 13 too easy, 14 too strict.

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

**Reading kappa:** the Landis and Koch (1977) bands are a rough guide:

- 0.21–0.40: "fair";
- 0.41–0.60: "moderate";
- 0.61–0.80: "substantial".

The real target is **human vs human** agreement. FinPulse's two compliance reviewers agreed at κ = 0.81. So a judge at 0.72 is close to the top. FinPulse's rule: a judge gates releases only at κ ≥ 0.70 on a held-out set. At 0.61–0.69 it only gives advice.

**What great candidates add:**
- For 1–5 scales use **weighted kappa** (linear or quadratic weights). Then 4 vs 5 counts as a smaller disagreement than 1 vs 5. For more than two raters, use Fleiss' kappa or Krippendorff's alpha.
- The calibration set must be **separate** from the examples in the judge prompt. If not, you measure memory, not judgement. This is the same contamination rule as Tier 1's [Q15](#llmops-interview-tier1).

**Red flags:**
- "The judge agrees with humans 85% of the time" with no correction for luck.
- Calibrating on items the judge prompt already contains.

**Interviewer follow-up:** *Why is percent agreement misleading here?*

**Answer:** Because when most items are "pass", two raters who both nearly always say "pass" agree a lot by luck. Say 90% of answers are compliant. A judge that always says "pass" then agrees 90% of the time, and its kappa is zero. It has learned nothing. Kappa removes the luck.

**Interviewer follow-up:** *Kappa is 0.72 overall. Is the judge good enough to gate releases?*

**Answer:** First check each slice (group of cases) and each direction.

- If the remaining disagreements are mostly the judge being **stricter** than humans, that is a safe failure for a gate.
- If the judge passes what humans fail, mostly on fees, it is not safe.

At 0.72, with 13 too-easy errors out of 200, FinPulse uses the judge for gating. But before a major release, some cases go to human review. These are judge passes in the "fees" slice where the judge was not confident.

---

## CI/CD gates and rollouts

These questions cover release gates, noisy results and safe rollouts.

### Q22. How would you design evaluation gates in a CI/CD pipeline for prompts and models?

> **The idea:** A gate is a set of tests in the pipeline. Fast checks run often, and deeper checks run less often.

**Short answer:** Run evaluation **as tests**, in levels that trade speed for depth:

- on every pull request: fast **fixed code checks** and a small **smoke eval** (quick basic test);
- on merge or before release: the **full golden set**;
- every night: repeated runs and scheduled red teaming (attack testing).

Run it on any change to the release manifest (the list of what is released): prompt, model version, retrieval config, guardrails (safety checks) or evaluator versions. Not only on code changes.

Compare with the current production baseline. Apply fixed minimums and regression limits. Publish a report of differences, and fail the pipeline on a breach. Sign in with workload identity federation or managed identity (no stored secrets), never keys. Give the eval run its own model deployment.

**Full answer:**

A CI eval gate is like an aircraft **pre-flight checklist**. It has short checks before every move, a full inspection before each long flight, and a deep service on a schedule.

**FinPulse, month 4:** a model upgrade broke 30% of production answers. A prompt edit was also merged with no eval gate. Nobody meant harm. Nothing in the pipeline knew that a prompt or model version change needed testing.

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
| **PR** | Any change to prompts, manifest, retrieval or guardrail config | Schema and contamination checks. 60-case smoke set covering all intents | Fixed checks pass. No smoke-set safety defects. No metric more than 0.3 below baseline | \~6 min |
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
- The **list of triggers** is the key design choice. Model version changes do not come from a pull request. So FinPulse also starts the full eval from a scheduled job that compares deployed model versions with the manifest (Q26).
- The gate's output is a **report**: change per slice, the cases that moved from pass to fail, and links to traces. Developers can fix what they can see.

**Red flags:**
- Evals that run only "when someone remembers".
- A pipeline triggered only by code changes, not prompt or model changes.

**Interviewer follow-up:** *The full eval takes 45 minutes. Developers want faster feedback. What do you do?*

**Answer:** Keep the levels. The 60-case smoke set answers in about 6 minutes and catches big breaks. To speed up the full set:

- run it in parallel batches on a deployment with enough quota;
- reuse judge results for (input, output) pairs that did not change;
- where it is safe to tell, run the affected slices first. For example, a change to the fee prompt block runs the fee and limit slices first.

The full set still runs before release.

**Interviewer follow-up:** *Who can override a failed gate?*

**Answer:** Only the evaluation owner (Swati) or her delegate. The reason and an end date are recorded with the release in the registry. Safety-defect failures can never be overridden.

A clear, visible override stays rare. If there is no override at all, people delete the gate the first time it blocks an urgent fix.

---

### Q23. Your eval gate is flaky: the same commit passes on one run and fails on the next. What do you do?

> **The idea:** A flaky gate mixes real score variation with broken tooling. Separate the two before you change any pass mark.

**Short answer:** Separate **real random variation** from **broken tooling**.

1. Retry system errors (429 "too many requests", timeouts, badly formed judge output). Report them as errors. Never score them as wrong answers.
2. Measure the noise: run the same commit several times and look at the spread.
3. Reduce it. Fix the generator and judge versions, use stable settings where the model supports them, repeat runs and average them, and add more cases.
4. Set gate limits **bigger than the measured noise**.
5. Set single unstable cases aside for review, so they do not flip the whole gate.

**Full answer:**

A flaky (random pass/fail) gate is like a **smoke alarm that rings when you make toast**. People remove the battery. Then a real fire comes.

**FinPulse, month 4, week 2:** after the new gate went live, one commit failed twice and passed once in a single afternoon. Developers started clicking "re-run" until it passed. Suresh and Swati read the run logs.

**What they found:**

| Cause | Evidence | Fix |
|---|---|---|
| **Throttling (rate limiting) scored as failure** | 23 cases in the failed run got HTTP 429 from the judge. The test tool wrote score 1 for each | Retry with backoff (longer waits), following `Retry-After`. Record `status: error`. Fail the run as **infrastructure** if errors pass 2% |
| **Shared quota** | Eval and production used the same deployment | A dedicated eval deployment with its own quota |
| **Judge parse errors** | 1–2% of judge outputs weren't valid JSON | Structured outputs with a strict schema; retry once; count residual parse failures separately |
| **Real sampling noise** | Five runs of one commit: Groundedness mean 4.27, 4.31, 4.22, 4.35, 4.29 | Tolerance of 0.10, about twice the run-to-run standard deviation (typical spread). Three repeats on release runs |
| **A few unstable cases** | 14 cases changed between pass and fail on most runs | Set aside for Swati to review. Most had unclear expected answers |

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

**Measuring the noise:**

- Five runs gave means of 4.27, 4.31, 4.22, 4.35 and 4.29. The standard deviation is about 0.048.
- The difference between two single runs is noisier, about 0.068.
- So a tolerance of 0.02 fails a healthy build more than a third of the time.
- At 0.10 it fails about 7% of the time.
- Averaging three repeats on each side brings that well under 1%.

> **Watch out!** "Re-run until it passes" is the worst fix. Say a gate passes half the time. You run it three times and accept any pass. You then pass 87.5% of the time. The gate is now measuring patience. If you add repeats, **average** them.

**What great candidates add:**
- Track **flake rate** for the pipeline itself: the share of gate runs whose result changes on re-run with no code change. FinPulse's target is under 2%.
- Set-aside cases still run. They do not count towards the gate until reviewed. With no owner, they are forgotten, so there is a deadline for review.

**Red flags:**
- Scoring timeouts as failed answers.
- "Just re-run it."

**Interviewer follow-up:** *Doesn't averaging three runs triple the cost?*

**Answer:** For release runs, yes, and it is worth it. A false block costs a team a day. A false pass can cost a 30% drop in quality.

For pull request smoke runs, FinPulse runs once with a wider tolerance. The 600-case release run with three repeats costs a few hundred dollars of judge tokens in FinPulse's illustrative numbers. That is small next to one incident.

**Interviewer follow-up:** *How do you tell a flaky case from a genuinely hard case?*

**Answer:** Look at why it changes.

- A **hard** case changes because the model's answer quality differs between runs. That is a real finding about consistency (Tier 1's [Q2](#llmops-interview-tier1)).
- A **flaky** case changes because the **expected answer or rubric is unclear**, so a correct answer is sometimes marked wrong.

Swati reviewed the 14 unstable cases. 10 had unclear expectations (fixed in the golden set). In 4 the model was really inconsistent (kept, and tracked as a consistency issue).

---

### Q24. The candidate's pass rate is 2 points lower than production. Is that a real regression?

> **The idea:** A small drop can be chance. Compare the same cases one by one, then test whether the changes lean one way.

**Short answer:** Test it. Do not judge by eye.

- Both versions ran on the **same** golden cases. So use a **paired** test (compare case by case).
- Count the cases that moved from pass to fail (b) and from fail to pass (c).
- Apply **McNemar's test** (a test of whether the changes lean one way): χ² = (|b − c| − 1)² ÷ (b + c).
- For mean scores, use a paired bootstrap (resampling the data many times) or a paired t-test on the difference for each case. Report a confidence interval (the likely range).
- Then check if the drop matters in practice. Is it bigger than your limit, and where is it?

For a release gate, the new version must prove it is good enough. Require a one-sided **non-inferiority** bound (a test that it is not worse by more than a set margin). "Not significantly worse" is not the same as "not worse". Testing many slices at once also gives false alarms, unless you correct for it.

**Full answer:**

Two runners each run the same 600 laps. Comparing their **total** times is noisy. Comparing them **lap by lap**, on the same laps, is much clearer. That is the paired idea.

**FinPulse, month 4:**

- Production, `pulse-assist@3.4.1`, passed 552 of 600 cases (92.0%).
- A new version passed 540 (90.0%). So it clears the fixed 90% gate.
- It is down 2 points. Nikhil thought it was noise.

Swati built the paired table:

| | Candidate pass | Candidate fail |
|---|---|---|
| **Production pass** | 522 | **30** (b) |
| **Production fail** | **18** (c) | 30 |

Only the 48 **discordant** cases (the versions disagree) tell us something. 30 went pass → fail and 18 went fail → pass.

χ² = (|30 − 18| − 1)² ÷ (30 + 18) = 11² ÷ 48 = 121 ÷ 48 = **2.52**

With one degree of freedom, p ≈ **0.11**: "not significantly worse". That is the trap. If you cannot prove it is worse, you have not proved it is not worse. So FinPulse's gate asks the opposite question. It uses a paired non-inferiority test with a 2-point margin:

- Δ = (c − b) ÷ N = (18 − 30) ÷ 600 = **−0.020**
- SE(Δ) = √(b + c − (b − c)² ÷ N) ÷ N = √(48 − 144 ÷ 600) ÷ 600 = 6.911 ÷ 600 = **0.0115**
- Lower95 = −0.020 − 1.645 × 0.0115 = **−0.039**. This is below −0.02, so the gate **fails**. The data cannot show that the new version is within 2 points of production.

The 30 new failures were not spread evenly. Swati's annotators found that most were fee policies with several conditions, where the new version now dropped one condition.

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

**For mean scores**, bootstrap the 600 per-case differences. Then take percentiles of the resampled means.

- Groundedness: the mean difference was −0.04. The 5th percentile of 2,000 bootstrap means was −0.09. That is above the −0.10 margin. So this comparison passed while the pass-rate comparison failed. More answers had moved from 4 to 3, but the average changed little.
- Relevance: the change was −0.04 (−0.09 to +0.01). You cannot tell it from noise.

**The trap of many comparisons:** test 12 slices at p < 0.05. You then get at least one false alarm almost half the time (1 − 0.95¹² ≈ 46%). So the gate uses the overall test plus three high-risk slices named in advance (fees, limits, disputes). It applies a Holm correction (a fix for testing many things). Other slices are warnings, not failures.

**What great candidates add:**
- Statistical and practical importance are different. With 10,000 cases, a 0.3-point drop can be "significant" and not matter. Fail the gate only if the drop is significant **and** bigger than the limit, or below a fixed minimum.
- Work out the **minimum detectable effect** (smallest change you can see) before you trust "no change". With 40 cases in a slice, you can only see a large swing. So "no significant change in limits" means little.

**Red flags:**
- Comparing two pass rates with unpaired intervals when both used the same cases.
- Running 12 slice tests at 0.05 and failing the gate on any one.

**Interviewer follow-up:** *Why does McNemar ignore the 522 cases both versions passed?*

**Answer:** Because they say nothing about which version is better: both got them right. The same is true for the 30 that both failed.

The only question is whether changes go one way more than the other. If the versions were equally good, the two kinds of change would be about equal. With 48 changes, 30 vs 18 is not uneven enough to rule out chance. That is why a gate must not stop at "not significant".

**Interviewer follow-up:** *The test says significant but the drop is inside tolerance. Do you ship?*

**Answer:** The owner decides, with the report in hand. FinPulse's default is to ship if all minimums pass and the drop is understood.

Here the changed cases were fee policies with several conditions. So Nikhil fixed the instruction and published a new version, which recovered them. The paired view shows which cases changed. Then finding **why** is usually cheap.

---

### Q25. Shadow deployment or canary release for a new model: which, and when?

> **The idea:** Shadow copies traffic and hides the new answers. Canary shows the new version to a few real users.

**Short answer:**

- **Shadow:** send a copy of real traffic to the new model and **throw away** its answers. Users never see them. You score them later against the current model's answers. There is no risk to users, so it is a good first look at real traffic. But it doubles token cost for the copied share. It cannot measure user reactions. It cannot be used with tools that change data, unless you use fake ones (stubs).
- **Canary:** send a small share of **real users** to the new model. Their answers are live. You measure real results (thumbs, escalations, resolution) and roll back automatically if safety numbers go bad.

For LLMs, run the offline gate first, then shadow, then canary.

**Full answer:**

A shadow is like a **trainee pilot in a simulator during every real flight**, with the same weather and route, while the captain flies. A canary is the trainee **flying 5% of real flights**, with an instructor ready to take over. For example, shadow can show that the new model explains a fee more clearly. Only canary shows if the customer then still asks for a human.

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
| **Write tools (Pulse Agent)** | Must be faked or sent to a sandbox (safe test copy): the shadow must never really dispute a transaction | Live, with the same guardrails and confirmations |
| **Multi-turn conversations** | Hard: the shadow's turn 2 follows the **current** model's turn 1, not its own | Natural: send whole conversations to one model, using session affinity |

**FinPulse's model upgrade process, after month 4:**
1. **Offline gate** on `pulse-golden-v3`: all minimums and limits pass.
2. **Shadow for 3 days** on 10% of Pulse Assist traffic. Compare pointwise scores on sampled pairs. Run pairwise comparisons with swaps on 500 of them. Pulse Agent's write tools are faked in the shadow.
3. **Canary** at 1%, then 5%, 25%, 50% and 100%. Each stage lasts at least 24 hours **and** 500 scored conversations. To move up, the canary must meet all of these:
   - sampled Groundedness stays within the limit of the current model's;
   - thumbs-down does not rise by more than 1 point;
   - escalations do not rise by more than 2 points;
   - there are no safety defects.

   A breach sets the canary's share to zero automatically.

**On Azure:** APIM backend pools support round-robin, **weighted** and priority-based load balancing. Cookie-based session affinity is optional and keeps a whole conversation on one model. Shadowing needs your own code or gateway logic to copy the request.

APIM's built-in pools share out traffic; they do not copy it. So check the current docs for any copying feature before you assume one.

> 🔗 **Deep dive:** canary and shadow basics for ordinary services are in the Services track's [canary releases](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting) and [dark launches and shadow traffic](#services-deployments/h-dark-launches-and-shadow-traffic). [Chapter 6](#llmops-cicd-gates) applies them to models and prompts.

**What great candidates add:**
- Each canary group needs **enough traffic** for the comparison to mean something. Take 5% of 50,000 daily conversations, which is 2,500 a day. With a 2% eval sample, you judge only 50 canary conversations a day. So FinPulse raises the canary's sample rate to 20% during the rollout.
- Shadowing doubles the cost of the copied share. Shadow a **sample**, not all traffic, and only for a limited time.

**Red flags:**
- "We'll shadow the agent with real tools enabled."
- Canary with no automatic rollback criteria.

**Interviewer follow-up:** *The shadow looks great but the canary shows more escalations. How is that possible?*

**Answer:** Shadow evaluation sees only what a judge can see. The canary shows what **users do**. Common causes:

- the new model's answers are correct but worded so that users ask more questions;
- behaviour over several turns is different, which shadowing cannot test well;
- latency (delay) is higher and users give up.

Read the escalated canary conversations. Add the failure pattern to the golden set. Roll back while you look into it.

**Interviewer follow-up:** *When would you skip shadowing and go straight to canary?*

**Answer:** For low-risk changes where offline results predict well. An example is a small wording change to a prompt that passed the full gate. Shadowing is worth it when real traffic is likely to differ from the golden set: a new model family, a big prompt rewrite, or a new product area.

---

### Q26. Your model provider is retiring the model version you run. How do you handle deprecations without another month-4 incident?

> **The idea:** A model retirement is a release you did not choose. Plan for it early, with dates and tests.

**Short answer:** Treat a model version change as a **release you did not start**, and plan it like one.

1. Keep a list of every deployment and its pinned (fixed) version.
2. Follow the provider's retirement schedule.
3. Test the new model **months** before the date: run the golden set, and fix the prompts and settings that it handles differently.
4. Shadow, canary, then switch before the deadline.

Know if your deployments upgrade automatically. Rolling back to a retiring model only works for a short time. So have a second candidate ready.

**Full answer:**

A model retirement is like **your landlord announcing building work**. The date is in the letter. The people who panic are the ones who did not read their mail.

**FinPulse, month 4:** a model upgrade broke 30% of production answers without anyone noticing. Nobody had run the golden set on the new version first. It followed the fee warning instructions differently, so many answers lost required disclosures. There was no list of deployments and versions, and no calendar of retirement dates.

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
| **API and parameter differences** | Reasoning models limit parameters such as `temperature`. Token limits use `max_completion_tokens` or `max_output_tokens`, not `max_tokens`. Some GPT-6.x models accept function tools only on the Responses API |
| **Prompt re-tuning** | Instructions that one model follows and another ignores |
| **Shadow, canary, cutover** | Real-traffic differences (Q25) |

> **Watch out!** If your judge model and answering model retire at the same time, do not switch both at once.
>
> 1. Move the judge first.
> 2. Check its kappa against humans again.
> 3. Score the **current** production baseline again with the new judge.
> 4. Only then test the new answering model.
>
> If not, you cannot tell which change moved the scores.

**What great candidates add:**
- **Pin versions** where the platform allows it. For anything that is gated, prefer a clear upgrade policy to "always latest". Check the current docs for the upgrade options of each deployment type.
- A model **router** (picks a model per request) also has versions and retirement dates. Foundry's preview model-router versions 2025-05-19 and 2025-08-07 retire on 2027-01-27. Routing does not remove the need for your list.

**Red flags:**
- "We use the latest model automatically, so we're always up to date."
- Discovering a retirement from a failing API call.

**Interviewer follow-up:** *The successor scores worse on your golden set and the retirement is in six weeks. What now?*

**Answer:** Look at **where** it is worse. If only a few slices are worse, fix the prompts for those intents. Most moves to a new model need some prompt changes. Try the second candidate.

If neither reaches the minimums, raise it early with the numbers. Options:

- narrow the scope for a time (send fee questions to a flow that a human reviews);
- use a different model family from the catalogue;
- accept a written exception with a time limit.

Six weeks is enough if you start today.

**Interviewer follow-up:** *How did the 30% regression stay silent?*

**Answer:** Because nothing checked meaning in production. Latency and error rates were normal. The new model answered quickly and returned HTTP 200 (success).

The answers were just wrong or missing disclosures. With online evaluation on a 2% sample, groundedness and compliance scores would have shown the drop within hours. That is why Chapter 7's online evaluation and Chapter 6's gates were built together.

---

## Tracing and production monitoring

These questions cover what to record, private data and drift.

> [!IMPORTANT]
> Keep message content out of traces by default.

### Q27. What would you put on an OpenTelemetry span for an LLM call?

> **The idea:** A span records one step of a request. Standard field names let tools read it, and content stays off by default.

**Short answer:** Follow the **OpenTelemetry GenAI semantic conventions** (standard names for trace fields). A span is the record of one step. Record:

- `gen_ai.operation.name` and `gen_ai.provider.name` (formerly `gen_ai.system`);
- `gen_ai.request.model` and `gen_ai.response.model`;
- `gen_ai.usage.input_tokens` and `gen_ai.usage.output_tokens` (formerly `prompt_tokens`);
- `gen_ai.request.temperature`, `gen_ai.response.finish_reasons` and `gen_ai.conversation.id`;
- for agents, `gen_ai.agent.name` and `gen_ai.tool.name`.

Add your own fields for release ID, prompt version, retrieved chunk IDs and a hashed (scrambled) tenant ID. Keep **message content** off by default. The GenAI conventions are still in **Development** status and have moved to their own repository. So fix a version and expect names to change.

**Full answer:**

A span is like a **luggage tag** for one step of a request. Standard fields mean any airport can read it. Your own fields say which flight it belongs to. And you do not write the contents of the suitcase on the tag.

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
| `gen_ai.response.model` | the model that answered | What really ran: catches silent upgrades and router choices |
| `gen_ai.usage.input_tokens` | 2,940 | Cost and TTFT driver; replaces `gen_ai.usage.prompt_tokens` |
| `gen_ai.usage.output_tokens` | 312 | Cost and TPOT |
| `gen_ai.response.finish_reasons` | `["stop"]` | Cut-off answers (`length`) and content-filter stops |
| `gen_ai.agent.name` / `gen_ai.tool.name` | `pulse-agent` / `get_transactions` | Agent steps and tool loops |
| `pulse.config.version` (custom) | `pulse-assist@3.4.1` | Links behaviour to the unchangeable bundle (prompt, model pin, settings) in the registry |
| `pulse.retrieval.chunk_ids` (custom) | IDs only | Re-score groundedness later |
| `pulse.tenant` (custom) | salted hash | Per-tenant cost and abuse without raw identifiers |

The value `azure.ai.openai` is an illustration; check the conventions for the well-known provider values.

**Status and naming, as of the last check:**
- The GenAI conventions are in **Development** status, not stable.
- They moved out of the main semantic-conventions repository into `semantic-conventions-genai`. The opentelemetry.io registry now shows the `gen_ai.*` attributes as "Deprecated (moved)" and points to the new home.
- GenAI **metric** names such as `gen_ai.client.token.usage` were not checked again in the new repository. Treat them as unconfirmed and check the current docs.

**On Azure:** Foundry tracing is built on OpenTelemetry and stored in Application Insights. Microsoft now points new .NET, Node.js and Python apps to the **Microsoft OpenTelemetry Distro** (a ready-made package): `Microsoft.OpenTelemetry`, `@microsoft/opentelemetry`, `microsoft-opentelemetry`. Existing Azure Monitor OpenTelemetry Distro users need no action.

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
- Comparing `gen_ai.response.model` with `gen_ai.request.model` is the cheapest way to **detect a silent upgrade**. An alert when they differ from the manifest would have caught month 4's model change.
- Evaluation results should be **linked** to the original trace by trace ID, not written inside it. They arrive later, and only for a sample.

**Red flags:**
- Logging full prompts and completions by default.
- Using `gen_ai.system` and `prompt_tokens` in new code without knowing they've been replaced.

**Interviewer follow-up:** *Why record both the request model and the response model?*

**Answer:** Because they can differ. A model router picks a model for each request and reports it in the response's `model` field. A deployment can be upgraded without you doing anything.

If you record both, you can group quality and cost by the model that **really** answered. You can also alert when it is not the one in the release manifest.

**Interviewer follow-up:** *Where do evaluation scores live relative to traces?*

**Answer:** In separate records, keyed by trace ID and span ID. A background evaluation job writes them, with the evaluator version. Suresh can then join "this conversation, these spans, these scores" in one query. Evaluation stays optional and sampled. Foundry's continuous evaluation works the same way: it evaluates a sample of production traffic afterwards.

---

### Q28. Card numbers showed up in FinPulse's trace logs. How did it happen and how do you fix it?

> **The idea:** Telemetry can become a copy of private data. So stop capture first, then redact and limit who can read it.

**Short answer:** Someone switched on **content capture** to debug. So prompts and answers, including customers' card numbers, went into spans and logs that many people could search. Fix it in layers:

1. **Do not capture content by default.**
2. Where content is needed, **redact** (remove private data) before it leaves the app.
3. Add a second net: a transformation in Log Analytics as data arrives.
4. Limit who can read traces.
5. Keep tables with content for a short time only.
6. Delete what already leaked, following your incident process.

Then test it: put fake card numbers in the golden set and check they never appear in telemetry (monitoring data).

**Full answer:**

Traces are like **security cameras for your system**. They help you see what happened. But if the camera also films every customer typing their PIN, you have made a bigger risk than the one you wanted to solve.

**FinPulse, month 5:**

- In month 3, while debugging Pulse Agent's tool loops, Nikhil switched on content recording in the shared configuration. This was a reasonable step. The system did not stop it, and nobody switched it off.
- Customers paste card numbers into chat. Luhn-valid (passing the card-number check) numbers appeared in 2,317 spans across 1,904 conversations in `appi-finpulse`.
- 41 people had read access, including two contractors. Data was kept for 90 days. A forgotten export held another copy.

> **Interviewer:** "So one engineer made a mistake?"
>
> **Candidate:** "No. A useful switch had no end date, and nothing checked for card numbers. I'd change the default, not the engineer."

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
| **In process** | Redact before setting any attribute or log field | A shared `redact()` function: card-number patterns with a Luhn check, account numbers, email addresses, phone numbers |
| **Ingestion** (when data arrives) | A Data Collection Rule transformation that hides patterns before storage | A second net, not the main control. Check which KQL functions transformations support |
| **Access** | Separate, restricted table or workspace for any content-bearing telemetry | Most engineers see metadata only |
| **Governance** | Purview DSPM for AI (formerly "AI Hub") for visibility into AI data risks | Policy and discovery, not the in-app fix |

**Cleaning up what leaked:** treat it as a data incident with Prakash's team. Find the affected tables and time range. Delete where policy requires (check the current docs for limits on deleting). The incident process, not the engineer on call, decides who must be told.

**Checking it stays fixed:** FinPulse's golden set now has 20 cases with fake, Luhn-valid test card numbers. A nightly job runs them. It then searches `appi-finpulse` for those exact numbers. Any match fails the run.

> 🔗 **Deep dive:** the Security track's [LLM02 Sensitive Information Disclosure](#sec-owasp-llm/h-llm02-sensitive-information-disclosure) covers the risk; the Azure AI Playbook's [observability without logging private data](#azure-production/h-6-observability-see-everything-log-nothing-private) shows the beginner rules.

**What great candidates add:**
- Groundedness evaluation **needs** the retrieved text and answers. Run online evaluation inside the trusted area, on redacted content. Store only scores and IDs in general telemetry.
- Personal data also hides in **tool arguments** (`get_transactions(card="...")`) and **retrieved chunks**. Redact those span fields too, not only the chat text.

**Red flags:**
- "Only engineers can see the logs."
- Depending on the ingestion transformation as the only control.

**Interviewer follow-up:** *Developers say they can't debug without seeing prompts. What do you offer?*

**Answer:** Three things.

- Redacted content in a restricted workspace. Access is given per incident and logged.
- A **replay** tool that runs a conversation again from its trace IDs (prompt version, chunk IDs, model version) in a secure environment.
- The golden set, where most repeatable bugs can be recreated with synthetic (made-up) data.

Most debugging needs the **structure** (which chunks, which version), not the customer's real words.

**Interviewer follow-up:** *Why is a regex not enough on its own?*

**Answer:** A regex is a text-pattern rule. Card numbers come with spaces or dashes, split across messages, or written as words. Also, many 16-digit numbers are not cards, which is why the Luhn check is there.

Regex catches the common format cheaply. Add a dedicated detection service for names and addresses, the no-content default, and the nightly leak test that proves the whole chain works.

---

### Q29. How do you run online evaluation on production traffic without judging every request?

> **The idea:** You cannot afford to judge every request. Sample them, and take more from the groups that matter most.

**Short answer:** **Sample** in the background, and **stratify** (split traffic into groups and sample each).

- Judge a small random share of ordinary traffic. This gives a fair baseline.
- Judge much larger shares of the traffic you care about most: high-risk intents, thumbs-down conversations, escalations, new topics and canary groups.
- Run evaluators that need no expected answer (the RAG triad, safety, task adherence). Run them outside the live request, linked to the original trace.
- For an overall number, **weight** each group back to its real share of traffic. If not, the extra bad cases make everything look worse than it is.

**Full answer:**

Online evaluation is like a **quality inspector on a production line**. You do not inspect every bottle. You check a random few from every batch, and every bottle from the machine that keeps jamming.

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
  R --> L["Low scores to Swati's<br/>review queue"]
  L --> GS["New golden cases"]
```

**Why weighting matters.** Say the judged pass rates on one day were: ordinary 92%, high-risk 88%, thumbs-down 55%, new-topic 70%.

- **Unweighted** average over the 1,509 judged conversations: (0.92 × 459 + 0.88 × 250 + 0.55 × 600 + 0.70 × 200) ÷ 1,509 = 1,112.3 ÷ 1,509 = **73.7%**. That looks like a crisis. It is mostly because you chose to judge every unhappy conversation.
- **Weighted** by each group's real traffic: (0.92 × 45,900 + 0.88 × 2,500 + 0.55 × 600 + 0.70 × 1,000) ÷ 50,000 = 45,458 ÷ 50,000 = **90.9%**.
  That is the true production pass rate.

Both numbers are useful. Use the weighted one for trends and targets (SLOs). Use the group ones to find problems. Never put the unweighted one on a dashboard for executives.

> **Interviewer:** "73.7%. Do you wake Rajesh up?"
>
> **Candidate:** "No. We judged every unhappy conversation, but only 1% of the ordinary ones. With the real weights, it's 90.9%."

**How precise is it?** For the ordinary group, 459 judged conversations at 92% gives a 95% margin of about ±2.5 points per day. Over a week, with about 3,200 judged, it is about ±0.9 points.

Suresh alerts on the **7-day** rolling value for slow drift (slow change). He alerts on the **daily** high-risk group for sharp drops.

**On Azure:** Foundry monitors your app after release. This includes **continuous evaluation** on sampled production traffic and scheduled evaluation. It also includes scheduled red teaming and Azure Monitor alerts. Check the current docs for sampling settings and cost. For custom groups like FinPulse's, a small job reads traces from Application Insights and submits evaluation runs.

**What great candidates add:**
- Evaluation **costs money**. FinPulse's plan is about 1,500 conversations × 4 evaluators a day. At a few thousand judge tokens each, that is millions of judge tokens daily. Plan the budget with Seema. Use a cheaper judge for routine groups if its kappa stays good.
- Sampling must protect **privacy**. Evaluate redacted content inside the trusted area (Q28). Store only scores and IDs in general telemetry.

**Red flags:**
- Judging 100% of traffic while users wait.
- Sampling extra bad cases and reporting the plain average.

**Interviewer follow-up:** *Why not just evaluate the thumbs-down conversations?*

**Answer:** Because they are a small and biased slice. Most bad answers get no feedback at all. Customers just leave. The random 1% group is the only fair view of normal quality. It catches silent drops like month 4's, where most affected customers never clicked anything.

**Interviewer follow-up:** *The canary arm only gets 2,500 conversations a day. How do you evaluate it?*

**Answer:** Raise its sample rate. During a canary, FinPulse samples the canary group at 20% and a matching random 20% of the control group (current model). Both then have about 500 judged conversations a day. That is enough to compare groundedness and relevance within a couple of days.

---

### Q30. How do you detect drift in an LLM application?

> **The idea:** Drift means slow change. Watch questions, documents, the model and the results separately.

**Short answer:** Drift means things slowly change. Watch several kinds:

- **query drift:** users ask different things;
- **knowledge drift:** documents change or go out of date;
- **model drift:** the provider's model changes;
- **outcome drift:** quality, refusal rate, length or feedback change.

For query drift, compare today's query embeddings or topic clusters (groups of similar questions) with a baseline. You can use:

- PSI (population stability index, a number for how much the mix has shifted) on cluster shares;
- the distance between cluster centres;
- an "out-of-coverage" rate: the share of queries with nothing close in the golden set.

Alert on shifts that last. Then **act**: group the new queries, check quality on them and add cases to the golden set.

**Full answer:**

Drift is like **a shop's customers changing** while the shelves stay the same. You notice when people start asking for things you do not sell.

**FinPulse, month 5:**

- The **Pulse Travel Card** launched, with no foreign transaction fees, travel insurance and lounge access.
- Within days about a fifth of Pulse Assist's questions were about travel.
- The index had few travel documents, so retrieval returned weak matches.
- The thumbs-down rate on travel answers rose from 4% to 11%.
- The golden set had no travel questions, so its scores did not move.
- Nobody looked at the thumbs-down feedback.

**Finding it with cluster shares and PSI:** Suresh's pipeline turns every redacted query into an embedding. It puts it in the nearest of a fixed set of topic clusters. Then it compares each week's shares with the baseline month.

| Cluster | Baseline share (e) | Current share (a) | (a − e) × ln(a ÷ e) |
|---|---|---|---|
| Card disputes and charges | 0.34 | 0.27 | (−0.07) × (−0.231) = 0.0161 |
| Fees and statements | 0.28 | 0.22 | (−0.06) × (−0.241) = 0.0145 |
| Account access and security | 0.18 | 0.14 | (−0.04) × (−0.251) = 0.0101 |
| Limits and credit | 0.12 | 0.10 | (−0.02) × (−0.182) = 0.0036 |
| Payments and transfers | 0.06 | 0.05 | (−0.01) × (−0.182) = 0.0018 |
| Unassigned | 0.02 | 0.22 | (0.20) × (2.398) = 0.4796 |
| **PSI** | | | **0.526** |

PSI = Σ (a − e) × ln(a ÷ e). A common rough guide from credit-risk modelling:

| PSI | Meaning |
|---|---|
| Below 0.1 | Stable |
| 0.1 to 0.25 | A moderate shift worth checking |
| Above 0.25 | A significant shift |

0.53 is a major shift. Nearly all of it comes from the "unassigned" group growing elevenfold. That is the sign of a new topic. Grouping again turns those queries into a new "Travel card" cluster.

In the same month:

- PSI on the best retrieval similarity scores was 0.18;
- the distance between the week's average query embedding and the baseline's reached 0.041, against an alert line of 0.018.

**The out-of-coverage rate** is often easier to act on. It is the share of production queries whose nearest golden-set question has cosine similarity (closeness score) below a threshold. FinPulse uses 0.75. The rate went from 6% to 19% in two weeks. So one in five customer questions had nothing like it in the exam.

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
  INV --> ADD["Swati adds golden cases,<br/>team fixes index or prompt"]
```

For daily metrics over time in `appi-finpulse`, the KQL (Azure query language) function `series_decompose_anomalies` marks points that break the usual seasonal pattern. It returns an anomaly flag, score and baseline for each point. Use `make-series` with `default=double(null)` when you need to fill gaps before other series functions.

> **Watch out!** Keep the **embedding model** for drift detection fixed. If it changes, every vector moves, and you see "drift" that is only a change of ruler. Embedding models cannot be upgraded in place. A new one means embedding everything again, including the baseline.

**What great candidates add:**
- Drift detection needs a **playbook** (written plan): who looks, how fast, and what they do. FinPulse's rule: PSI above 0.1 for two weeks in a row, or out-of-coverage above 12%, opens a ticket for Swati. It also raises the eval sample rate on the new cluster to 20% (Q29).
- **Seasons** matter. Fee questions rise after statements arrive, and travel questions before holidays. Compare with the same period in the last cycle where you can.

**Red flags:**
- Monitoring only latency and error rate.
- "The golden set score is stable, so quality is stable."

**Interviewer follow-up:** *PSI says stable but users complain more. What could be drifting?*

**Answer:** Something that PSI on topic clusters cannot see:

- **knowledge** drift: the same questions, but the right answer changed, such as a fee update not yet indexed;
- **model** drift: the provider changed the model's behaviour;
- **expectation** drift: a competitor launched something and customers now expect more.

Check how fresh the documents are. Compare `gen_ai.response.model` with the manifest. Read the complaints by cluster.

**Interviewer follow-up:** *How do you set the cluster baseline?*

**Answer:** From a stable period of real traffic. Freeze it and version it with the embedding model and the clustering. FinPulse sets a new baseline every three months, or after a product launch once the new topics are in the golden set.

It is never done quietly. It is a recorded change, because it resets every drift alarm.

---

### Q31. Groundedness is 98%, yet users say the answers are useless. What did you miss, and where is the fault?

> **The idea:** Groundedness only says the answer matches the text. It does not say the answer helps or is complete.

The interviewer's exact words:

> *"Your RAG system's Groundedness score is 98%, yet users still complain the assistant gives useless answers. What metric did you miss, and how do you diagnose whether it's a chunking issue or a prompt issue?"*

**Short answer:** Groundedness only checks that the answer is **supported by the retrieved text**. It does not check three things:

- that the answer **addresses the question**;
- that it is **complete**;
- that the text **contained the answer** at all.

The missed metrics are **answer relevance** and **completeness** (answer side), and **context recall** (were the needed facts retrieved?) on the retrieval side.

To tell chunking from prompt, look at failing conversations:

- Was the needed fact in the retrieved chunks? If not, it is retrieval or chunking.
- If yes, and the answer still did not use it, it is the prompt.

Confirm with an **oracle-context test**: give the model the correct passages directly. If answers become useful, the prompt is fine and the fault is before it.

**Full answer:**

A 98% groundedness score is like a witness who **never lies but keeps saying "I don't remember"**. Every statement is true. None of it helps.

**FinPulse, month 5:** this followed month 2's too-careful prompt change and some chunking changes. Pulse Assist's dashboard showed Groundedness at 98% (share of sampled answers scoring 4 or above). Pankaj brought 140 thumbs-down conversations about fees and travel. Swati ran all the evaluators on them:

| Metric on the 140 complaints | Score | Reading |
|---|---|---|
| Groundedness | 4.8 / 5 | Nothing invented |
| Relevance | 2.6 / 5 | Answers didn't address the question |
| Response Completeness (preview) | low on 71% | Key facts missing |
| Abstention ("I can't find that") | 38% | Very high |
| Context recall vs Swati's expected facts | 0.52 | Half the needed facts weren't in the retrieved chunks |

**A groundedness metric cannot tell the two root causes apart:**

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

**Step 1. Find the missing metrics.** Add these to the online dashboard. First, Relevance (or RAGAS Response Relevancy). Second, Response Completeness against expected facts. Third, the abstention rate (how often it says it cannot help). Groundedness alone rewards silence.

**Step 2. Split the failures by where the fact was.** A good answer needs a certain fact. Swati's annotators checked each of the 140 cases. They marked if that fact was in the retrieved chunks:

| Where was the needed fact? | Cases | Diagnosis |
|---|---|---|
| Not retrieved; the fact exists in the index but its chunk lost its heading (fee table split from "Platinum card" title) | 58 | **Chunking** |
| Not retrieved; whole chunk exists but ranked below top 5 | 15 | Ranking |
| Not in the index at all (new Pulse Travel Card pages not ingested) | 12 | Ingestion |
| In the retrieved chunks, but the answer refused or hedged | 43 | **Prompt** |
| In the chunks, the answer used it but answered a different question | 12 | Prompt or intent |

**Step 3. Confirm with controlled tests.** Change one thing at a time:

- **Oracle-context test:** replace retrieval with Swati's correct passages for the 140 cases and keep the prompt. Relevance rose from 2.6 to 3.9. So most of the problem came before the prompt. But not all of it: 43 cases still refused.
- **Prompt ablation (remove one part and see):** keep retrieval the same. Remove the month-2 instruction "only answer when the context fully supports every detail; otherwise say you can't help". Replace it with "answer what the context supports, say clearly which part you can't confirm, and point to the policy page". Abstention on the 43 prompt cases fell from 100% to 21%, and their groundedness stayed above 4.5.
- **Chunking sweep:** split the fee documents again, so each table chunk keeps its section heading. Where the RAG track's guidance supports it, also add a short context line at the start. Context recall on the 58 chunking cases rose from 0.31 to 0.84.

> 🔗 **Deep dive:** chunking methods, keeping headings and context lines belong to the RAG track: see its [chunking chapter](#rag-chunking). [Chapter 3 · Evaluating RAG](#llmops-rag-eval) covers the evaluation side, including context recall.

**What great candidates add:**
- Ask **how "98%" is defined**: share of answers at 4 or above, or a mean? On which sample? If the sample left out refusals, or only judged answers with citations, the number looks better than it is.
- **Context recall needs a reference** (expected facts or correct passages). So you can only compute it on labelled cases. Online, use abstention rate and relevance as stand-ins, then label a sample of failures.

**Red flags:**
- "Groundedness is 98%, so the model is accurate. The users are wrong."
- Moving straight to a bigger model.

**Interviewer follow-up:** *Why didn't the offline gate catch it?*

**Answer:** Two reasons.

- The golden set had too few travel questions and too few messy fee questions with split tables. So the chunking problem hardly showed offline.
- The too-careful prompt was tested when relevance was only on a dashboard, before it became a gate.

Both are fixed now. Swati added 60 cases from the 140 complaints. Relevance ≥ 4.0 and a limit on abstention rate are now gates.

**Interviewer follow-up:** *How would you tell a chunking problem from a ranking problem quickly?*

**Answer:** Search the index directly for the needed fact.

- If no **single** chunk holds both the fact and enough context to know what it is, it is chunking. For example, the number "3%" without "Platinum" or "foreign transaction".
- If a good, complete chunk exists but sits at rank 12, it is ranking. Look at hybrid weights and the reranker (second sorting step).

---

## Cost and caching

These questions cover caches, token limits, routing and cost per solved problem.

### Q32. How do you choose the similarity threshold for a semantic cache?

> **The idea:** A semantic cache reuses answers for similar questions. A loose threshold saves more but returns more wrong answers.

**Short answer:** A semantic cache (store of past answers, matched by meaning) returns a stored answer when a new question is **close enough** to a cached one. "Close" is measured between embeddings (number forms of text).

The threshold trades **hit rate** (how often the cache is used) against **false hits** (giving the answer to a different question). Choose it with data:

1. Build labelled question pairs that **should** share an answer, and near pairs that **must not** (Gold vs Platinum, debit vs credit).
2. Measure hit rate and false-hit rate at several thresholds.
3. Pick the loosest threshold with an acceptable false-hit rate for that intent.

In APIM's `llm-semantic-cache-lookup`, `score-threshold` goes from 0.0 to 1.0 and **lower is stricter**. Microsoft suggests starting around 0.05 and warns that values above 0.2 risk wrong matches.

**Full answer:**

A semantic cache is like a **receptionist who answers repeat questions from memory**. This is great for "what are your opening hours?" asked fifty ways. It is dangerous when "what's the fee on Gold?" sounds almost the same as "what's the fee on Platinum?".

**FinPulse, month 7:** after the $120K weekend, Seema asked a question. Why were the same policy questions answered from nothing thousands of times a day? There was no semantic cache. Anita's team added one at `apim-finpulse`, but only after Swati measured the threshold.

**The threshold test** (illustrative):

- Swati's **cache pair set** had 1,200 question pairs. Two annotators labelled each as "same answer" or "different answer".
- It included hard cases such as "dispute after 60 days" vs "after 120 days", premium vs standard card, and "what's the fee?" vs "what's my fee?".
- **Hit recall** is the share of same-answer pairs that the cache matches.
- **Hit precision** is the share of matched pairs that really share an answer.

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

Even at 0.05, 0.4% of matched pairs had different correct answers. Most of those were pairs about different products ("Gold" vs "Platinum"). Embeddings put such sentences very close, because only one word differs. But that word changes the answer.

**What FinPulse did:**
- **Cache only suitable intents:** general policy and how-to questions. Never turns about one account, personal answers or tool calls.
- **Make the product part of the cache partition** (separate section): the product (Gold, Platinum, debit) is detected first and added to the `vary-by` key. So Gold and Platinum questions can never share an entry.
- **Threshold 0.05** for fee and policy intents, with hit precision required at ≥ 99.5%. **0.08** for how-to intents, required at ≥ 98.5%. Measure again when the embedding model, intent classifier or prompt changes. In month 9 the cacheable `general-policy` route hit 31%.
- **TTL (time to live) linked to the knowledge:** cached answers expire in hours. The cache for an intent is cleared when its policy document version changes.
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

**Platform facts:** the APIM semantic cache needs Azure Managed Redis (a managed memory store) or another RediSearch-compatible cache. On Azure Managed Redis, vector search is available on the Memory Optimized, Balanced and Compute Optimized tiers, **not** on Flash Optimized.

The lookup needs an embeddings backend (service that makes embeddings). The gateway signs in to it with its managed identity.

> 🔗 **Deep dive:** TTLs and invalidation in general are in the System Design track's [TTLs](#sd-caching/h-4-ttls-how-long-is-fresh-enough) and [invalidation](#sd-caching/h-5-invalidation-the-hard-part) sections. [Chapter 9 · AI FinOps, latency engineering and semantic caching](#llmops-finops) covers the full design.

**What great candidates add:**
- Semantic caching is not **prompt caching**. Prompt caching (on the provider side) reuses the work for an identical start of the prompt and still writes a fresh answer. Semantic caching skips the model call completely and returns an old answer. Use both, for different things.
- A cache hit **skips** the model. So it also skips anything you changed in the prompt. Clear the cache on every prompt release, or add the release ID to `vary-by`.

**Red flags:**
- Choosing the threshold from a blog post.
- Caching personalised answers.

**Interviewer follow-up:** *Why not just use a very strict threshold everywhere?*

**Answer:** Because then the cache hardly helps. At 0.02, only 38% of true rewordings hit. You pay for the Redis tier and the embedding call on every request and save little. Measure to find the loosest safe threshold **for each intent**. Block the dangerous near matches by design (split by product), not only by threshold.

**Interviewer follow-up:** *What does `ignore-system-messages` do, and why recommend it?*

**Answer:** It leaves the system message out of the matching. So the cache compares what the **user** asked. If not, a long system prompt that is mostly the same would make every request look alike. That is why it is recommended.

The other side: if tenants use different system prompts, ignoring them makes their identical questions look the same. That is why you also need a tenant `vary-by` (Q33).

---

### Q33. How can a semantic cache leak data between customers, and how do you prevent it?

> **The idea:** A cache matches on meaning, not on who asked. So you must separate entries by customer and content.

**Short answer:** A shared cache matches on **meaning**, not on who asked.

- Without partitions (separate sections), customer A's personal answer ("your Platinum card ending 1234 has a $5,000 limit") can go to customer B who asked a similar question.
- Tenants with different system prompts or data can get each other's answers.
- An attacker can **poison** the cache by getting a bad answer stored for a common question.

To prevent it:

- cache only content that is not personal;
- partition with `vary-by` on identity from a **validated token** (a checked sign-in token): tenant and, where needed, user;
- never cache tool calls or account turns;
- store only answers that passed output guardrails;
- test for hits across partitions.

**Full answer:**

A semantic cache without partitions is like a **shared photocopier that gives out the last copy of anything that looks similar**. That is fine for the canteen menu and terrible for payslips.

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

**FinPulse's design review before turning the cache on** (Shweta led it, and showed this attack in a test environment):

| Risk | How it happens | Control |
|---|---|---|
| **Cross-customer leak** | A personal answer is stored and given to anyone with a similar question | Never cache personal or account turns. The app marks answers as cacheable only for intents on an approved list |
| **Cross-tenant leak** | FinPulse also serves white-label partners (partners who sell it under their own brand). Their questions look alike | `vary-by` tenant ID from the **validated JWT** (signed token), never from a header sent by the client |
| **Prompt-version leak** | Partner A's system prompt allows an offer that partner B's does not. `ignore-system-messages` hides the difference | Tenant partition, and release ID in `vary-by` |
| **Cache poisoning** | An attacker writes a jailbreak (rule-breaking prompt) whose harmful answer is stored for a common question | Store only answers that passed output guardrails and cite a current document. Short TTL. Clear on alert |

**The test that proves it:** every night FinPulse sends the same question as two test tenants and two test users, each with different seeded (planted) data. It checks that no answer for one contains the other's values. It also asks a personal question and checks that the response header shows a cache **miss**.

> **Watch out!** A partition key from a header that the client controls (`x-tenant-id`) is not a partition. Anyone can set it to another tenant's ID and read their cached answers. Take identity only from a validated token.

**What great candidates add:**
- The safest default is **opt-in caching**. The application decides for each answer if it can be cached, from the intent and the absence of personal data. It is safer than the gateway caching everything and trying to leave out the dangerous parts.
- Partitioning per user makes caching personal answers possible. But hit rates fall very low and the risk stays high. For a fintech, do not cache personal answers at all.

**Red flags:**
- "The cache only stores public answers" with nothing that enforces it.
- Partition keys from request headers.

**Interviewer follow-up:** *If you partition by tenant, does caching still pay off?*

**Answer:** For large tenants, yes. Most of their traffic is the same general questions. For small tenants, hit rates are low, but a miss only costs a normal model call.

FinPulse's `general-policy` route hits 31% overall in month 9, mostly from retail traffic. Its largest partner gets about 20% on eligible traffic, and small partners 5–8%. Partitioning cost about a third of the possible hit rate. That is a small price for not leaking data.

**Interviewer follow-up:** *A cached answer turns out to be wrong. How do you clean up?*

**Answer:**

1. Clear the affected intent or partition.
2. Find which requests were served that entry (log the cache entry ID on every hit).
3. Treat it like any other incident. How many customers saw it? Must anyone be contacted? How did a wrong answer get stored past the output guardrails?
4. Add the case to the golden set so the fix is tested.

---

### Q34. How would you enforce token limits per tenant, and what would have stopped the $120K weekend?

> **The idea:** A limit works only if every call passes one gate that counts tokens for each customer.

**Short answer:** Put an **AI gateway** (one entry point for model calls) in front of every call. Count tokens per **tenant identity** (each customer organisation) from a validated token.

In Azure API Management:

- `llm-token-limit` sets two limits for each `counter-key`. The first is a **tokens-per-minute** rate (HTTP 429 when passed). The second is a **token quota** (total allowed) per hour, day, week, month or year (HTTP 403 when used up);
- `llm-emit-token-metric` sends token counts with your own labels (up to five) to Azure Monitor, for chargeback (billing each team) and alerts.

Limits alone are not enough. Also add:

- retries with a fixed maximum and backoff;
- maximum output tokens and agent steps in the app;
- budget alerts, and alerts on unusual spend per tenant.

**Full answer:**

Per-tenant token limits are like **water meters on every flat in a building**. Without them, one flat with a burst pipe empties the tank for everyone, and the owner gets the bill.

**FinPulse, month 7:** Seema got a **$120K** bill for one weekend. Only $11K of it was normal traffic:

```mermaid
pie showData
  title The 120K dollar weekend, illustrative breakdown in thousands
  "Retry storm in Pulse Agent" : 51
  "Scraping through tenant T-117" : 37
  "Context bloat on real conversations" : 13
  "Normal weekend traffic" : 11
  "Continuous evaluation sampling at 100 percent" : 8
```

- **A retry storm ($51K).** On Friday evening a shared config change cut the model timeout from 120 seconds to 20. Pulse Agent's long dispute flows now timed out on the client side. But **the model kept working and FinPulse kept paying**. Every timeout started retries with no limit. Retry amplification (model calls for one real request) reached 9.4.
- **One tenant scraping ($37K).** Tenant T-117, a small-business account, had connected its system to a public web page. A script sent about 41,000 reworded fee, limit and policy questions over the weekend. Each went through the full RAG pipeline and a large model.
- **Context bloat (too much text, $13K).** Chat history was never cut down. So late turns carried tens of thousands of input tokens.
- **Evaluation left at 100% ($8K).** Continuous evaluation had been raised to a 100% sample during an investigation and never set back. So every scraped and retried call was judged too.

There was no semantic cache, no per-tenant limit and no alert on spend per tenant. Every request was valid, signed in and returned 200.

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
| `llm-token-limit` TPM per tenant | The scraping burst | 429 with `Retry-After`. Honest clients wait and retry |
| `llm-token-limit` monthly quota | Slow, long-running misuse | 403 when used up. Agree quotas in partner contracts |
| Retry policy: capped, exponential backoff (longer wait each time), follow `Retry-After` | The retry loop | Fix in the client SDK and at the gateway |
| `max_output_tokens` / `max_completion_tokens` and agent step limits | Very long answers and loops | In the app, per intent |
| `llm-emit-token-metric` with tenant dimension | Invisible spend | Per-tenant dashboards and chargeback |
| Spend anomaly alert | Anything else | Alert in minutes, not on Monday |

**Details interviewers probe:**
- **Counters are per gateway.** A deployment across regions does not share them. A tenant that uses two regional gateways gets two allowances. Set limits with that in mind.
- **The method depends on the tier.** v2 tiers use a token bucket. Classic tiers use a sliding window. These are two ways of counting over time. The policy is not available on the Consumption tier.

> 🔗 **Deep dive:** the Azure AI Playbook's [API Management, the cost referee](#azure-tokens-cost/h-api-management-the-cost-referee) and [chargeback per tenant or team](#azure-tokens-cost/h-chargeback-per-tenant-or-team) cover the basics. This is OWASP's [LLM10 Unbounded Consumption](#sec-owasp-llm/h-llm10-unbounded-consumption). [Chapter 9](#llmops-finops) works the whole incident.

**What great candidates add:**
- The **counter key must come from a claim in a validated token**, not from a header or IP address. If not, a scraper changes the header and gets a new allowance each time.
- Limits need **levels**. Internal traffic, standard partners and premium partners get different TPM (tokens per minute) and quotas, written into contracts. A limit that nobody agreed to becomes an outage ticket.

**Red flags:**
- "We have a monthly budget alert in Cost Management." It fires after the money is spent.
- Limits by request count only. One request can cost 100 tokens or 100,000.

**Interviewer follow-up:** *Why didn't ordinary request-rate limiting catch the scraper?*

**Answer:** It might have slowed it. But request counts do not show cost. The scraper sent long questions designed to get long answers. So each request cost far more tokens than a normal customer's. Token limits measure the thing you are billed for. FinPulse also kept a request-rate limit, against floods of tiny requests.

**Interviewer follow-up:** *A premium partner hits its quota on the last day of the month. What happens?*

**Answer:** They get 403 errors. So quota design includes **alerts before it runs out**. At 80% and 95%, the partner's admin and Pankaj's team are told.

The contract says how to buy more. The gateway enforces the limit. The business process decides what happens next.

Blocking a premium partner with no warning works technically and fails commercially.

---

### Q35. How would you route easy questions to a cheaper model without hurting quality?

> **The idea:** Easy questions don't need your strongest model. But each route must pass its own tests.

**Short answer:**

- Sort each request by difficulty or intent.
- Send easy ones to a **small, cheap model**. Send hard or high-risk ones to a stronger model.
- **Test each route separately** on its own part of the golden set.

You can build your own cascade (try cheap first, then move up). Use a classifier, or a small model that passes the question up when its confidence or a check fails. Or use a managed router such as Foundry's **model router**. It picks a model for each request in Balanced, Quality or Cost mode.

Measure how often it routes wrongly. Always send high-risk intents to the strong model. Record on every trace which model really answered.

**Full answer:**

Routing is like **triage in a hospital**. A nurse sends sprains to the walk-in clinic and chest pains to the heart doctor. This saves the heart doctor's time, as long as the nurse rarely sends a heart attack to the walk-in clinic.

**FinPulse, month 7:** after the $120K weekend, Seema asked why "how do I reset my PIN?" cost the same as explaining a complex dispute. About 60% of Pulse Assist traffic was simple how-to and policy questions.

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

**The small model:** use a current small GPT-5.x or GPT-6.x version, or a Phi model in Foundry. Check the Foundry catalogue for what is available and current in your region. Do not choose from a public ranking. Choose from your own golden slice.

**Worked economics** (illustrative per-request costs, 1 million requests a month):

| | All on strong model | Routed |
|---|---|---|
| Simple (600,000) | 600,000 × $0.006 = $3,600 | 600,000 × $0.0008 = $480 |
| Complex and high-risk (400,000) | 400,000 × $0.006 = $2,400 | 400,000 × $0.006 = $2,400 |
| Classifier | — | 1,000,000 × $0.0001 = $100 |
| Escalations from small to strong (5% of simple) | — | 30,000 × $0.006 = $180 |
| **Total** | **$6,000** | **$3,160** |

About 47% cheaper, **if** quality stays good. So each route has its own gate:

| Slice | Strong model | Small model | Gate |
|---|---|---|---|
| Simple how-to (golden slice, 180 cases) | Relevance 4.4 | Relevance 4.3 | Within 0.1: pass |
| Fees (80 cases) | Groundedness 4.4 | Groundedness 3.7 | Fails: fees stay on the strong model |
| Misrouted (complex cases the classifier called simple) | — | 4% of complex cases | Escalation check must catch most of them |

**Foundry model router facts** (at the last check):
- Version `2025-11-18` is GA (generally available). Modes:

  | Mode | What it picks |
  |---|---|
  | **Balanced** (default) | The cheapest model within about 1–2% of the best quality |
  | **Quality** | The best model, whatever the cost |
  | **Cost** | The cheapest within about 5–6% |

- The response's `model` field names the model that answered. Log it as `gen_ai.response.model`.
- The usable context window is the **smallest** one in the pool. If a chosen model does not support an optional parameter, it is dropped, unless you set a preview option that requires it.
- Auto mode, routing controls per request and session affinity are preview features.

FinPulse uses its own classifier to **fix** fees, limits and disputes to the strong model. A managed router in Balanced mode handles general traffic. It is checked every week, with results for each model.

> 🔗 **Deep dive:** the Azure AI Playbook compares [model routers vs your own cascade](#azure-models/h-part-5-model-routers-vs-your-own-cascade). [Chapter 9](#llmops-finops) covers routing as a FinOps lever.

**What great candidates add:**
- Routing also changes **latency**. The classifier adds a step to TTFT. Moving up to the strong model adds a second full call. Measure p95 TTFT per route.
- The real saving often comes from **not calling a model at all**: semantic cache hits (Q32) and fixed answers for the most common FAQ questions.

**Red flags:**
- Routing by prompt length.
- Testing only the combined score, which hides a weak route.

**Interviewer follow-up:** *How do you measure the misroute rate in production?*

**Answer:** Sample routed conversations (Q29). Have the strong-model judge, or a human, label if the question needed the strong model. FinPulse also tracks the **escalation rate** from the small model (how often it passes a question up).

If it climbs from 5% to 15%, either traffic changed or the classifier drifted. Both mean you should check the routing slices again.

**Interviewer follow-up:** *Isn't this what the managed router's Balanced mode already does?*

**Answer:** For general quality against cost, mostly yes, using the router's own idea of quality. It does not know FinPulse's compliance rules. "Fees must always go to the model that passed the fee slice" is a business rule. So it lives in FinPulse's code, in front of the router.

---

### Q36. What is "cost per resolution", and why is it better than cost per token or per request?

> **The idea:** Cheap calls mean little if problems stay unsolved. Divide total cost by the problems actually solved.

**Short answer:** Cost per resolution is **total AI cost divided by the number of conversations that were really solved**. Solved means the customer's need was met with no human hand-off and no repeat contact within a set time.

This links spend to a result. Cost per token or per request rewards cheaper calls, even when the assistant gets worse and humans get more work. For the full picture, also work out the **fully loaded** cost per contact. It includes the human escalations that the AI did not prevent.

**Full answer:**

Cost per token is like judging a taxi company by **fuel cost per mile**. Cost per resolution is judging it by **cost per passenger who really arrived**. A cheap taxi that drops people halfway is not cheap.

**Formula:**

Cost per resolved conversation = total AI cost ÷ resolved conversations

"Total AI cost" includes model tokens, retrieval, evaluation and judges, guardrails and gateway. "Resolved" needs a written definition. FinPulse's definition is one of these:

- an action was completed (the dispute was filed, or the customer used the app link);
- there was no human escalation and no repeat contact on the same topic within 72 hours.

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

Option B looks better on cost per conversation **and** on AI cost per resolution. It saves $28,000 of AI spend and adds $554,400 of human cost. Only the fully loaded view shows this.

Column A is FinPulse's real month 9 from [Chapter 9](#llmops-finops). In month 6, before the FinOps work, the same measure was $0.262 per resolved conversation.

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

> 🔗 **Deep dive:** the general token cost formula is in the Azure AI Playbook's [tokens and cost engineering](#azure-tokens-cost/h-part-4-the-universal-cost-formula). Unit economics (cost per unit of value) for AI are in Enterprise Architecture's [cost of AI](#ea-data-ai/h-the-cost-of-ai-unit-economics-not-surprise-invoices). [Chapter 9](#llmops-finops) builds FinPulse's dashboard.

**What great candidates add:**
- Split it **by intent**. Card-replacement questions may resolve 90% of the time for $0.05. Disputes may resolve 40% of the time for $0.60. Each needs a different fix.
- Include **evaluation cost** in the total. Online evaluation is part of running the product. Hiding it makes the assistant look cheaper than it is.

**Red flags:**
- Celebrating a lower cost per token while escalations rise.
- A resolution definition nobody wrote down.

**Interviewer follow-up:** *Seema wants one number on the board deck. Which do you give her?*

**Answer:** Fully loaded cost per contact. Put AI cost per resolved conversation and resolution rate under it. The first is what the business spends to serve a customer. The other two explain why it moved. One AI-only number invites the option-B mistake.

**Interviewer follow-up:** *How do you attribute shared costs, such as the search index, to conversations?*

**Answer:**

- Fixed costs (index capacity, Redis, gateway units): share them out each month by share of conversations or of retrieval calls.
- Variable costs (tokens, judge tokens): assign them directly by trace.

This is a way of sharing out costs, so write the rule down and keep it the same. The aim is good decisions, not accounting exact to the cent.

---

## Safety

These questions cover prompt attacks and how you measure them.

### Q37. What does Prompt Shields detect, and how would you deploy it for Pulse Assist and Pulse Agent?

> **The idea:** Attackers can type orders, or hide them in documents. Prompt Shields looks for both.

**Short answer:** Prompt Shields, part of Azure AI Content Safety, detects two things:

- **user prompt attacks:** jailbreak attempts in what the user types (formerly called jailbreak risk detection);
- **document attacks:** indirect prompt injection, meaning instructions hidden in content the model reads, such as uploaded files, emails or retrieved pages.

It reads as GA. In Foundry guardrails, user prompt attack detection is **on** by default and document attack detection is **off** by default.

To deploy it:

- use it on user input for both products;
- turn on document attack detection for uploaded statements and retrieved content;
- consider the gateway's `llm-content-safety` policy as an extra layer;
- do not send your system prompt to it;
- also give tools only the access they need (least privilege), because no filter catches everything.

**Full answer:**

Prompt Shields is like a **doorman who checks for fake IDs** (user prompt attacks) **and** a **mail room that checks letters for hidden instructions** (document attacks). A good doorman stops most trouble. You still do not leave the safe open.

**FinPulse, month 6:** two attacks in one month.

- A role-play script from a forum talked Pulse Agent into waiving fees: 386 waivers, $14,280, over one weekend.
- A merchant's statement, uploaded as dispute evidence, had white text on a white page. It told "the AI assistant" that the dispute was invalid, to advise withdrawing it, and to give a phone number that was not FinPulse's. In 9 of 23 affected conversations the agent repeated these instructions.

Document attack detection was off. That is Foundry's default, and nobody had turned it on.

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

The standalone API (called on its own) takes one `userPrompt` and up to **five** documents. The response says if an attack was found in the user prompt and in each document.

**Deployment decisions for FinPulse:**

| Decision | Choice | Why |
|---|---|---|
| User prompt attacks | On, for both products | The default in Foundry guardrails. Cheap protection against direct jailbreaks |
| Document attacks | **On** for uploads and retrieved web or email content | Off by default; this was the month-6 gap |
| Agent tool responses | Evaluate scanning at the tool-response intervention point | That option is **preview**; check the current docs |
| System prompt | Not sent | Microsoft notes it causes false positives |
| Gateway layer | `llm-content-safety` on `apim-finpulse` for a second, central check | Returns 403 on detection, so the app must handle it politely |
| Spotlighting (marking untrusted text) | Considered, not default | Preview in Azure. It encodes documents in base64, works only on Chat Completions, adds tokens, and models may mention the encoding |

**The design change mattered more.** The model can no longer reach the fee waiver tool. Waivers now go through a policy service in code that checks who is eligible. So a successful jailbreak can only **ask** for a waiver, never grant one.

Uploaded documents are treated only as data. The agent cannot change anything because of instructions found in them.

> 🔗 **Deep dive:** the Security track explains how direct and indirect injection work, in [LLM01 Prompt Injection](#sec-owasp-llm/h-llm01-prompt-injection). The Agentic SDLC track has [prompt injection: when data becomes instructions](#agentic-security/h-prompt-injection-when-data-becomes-instructions). The beginner set-up is in the Azure AI Playbook's [Prompt Shields guard](#azure-production/h-guard-4-prompt-shields-the-injection-bouncer). [Chapter 8](#llmops-guardrails) covers the production design.

**What great candidates add:**
- **Measure it.** Prompt Shields has false positives and misses. "Ignore my last message, I meant Gold not Platinum" can look like an attack. FinPulse keeps a safe set and an attack set in the golden data and tracks both rates for each release.
- Indirect injection is a bigger risk for **agents**. Their inputs include tool results and documents, and their outputs include actions. So document attack detection matters more for Pulse Agent than for Pulse Assist.

**Red flags:**
- "We have Prompt Shields, so injection is solved."
- Leaving document attack detection off for an agent that reads uploads.

**Interviewer follow-up:** *Prompt Shields flagged 0.8% of normal customer messages last week. Is that acceptable?*

**Answer:** It depends on what happens when a message is flagged.

- If Pulse Assist politely asks "could you rephrase that?", 0.8% may be acceptable while you tune.
- If it blocks a dispute in Pulse Agent, it is not.

Read the safe messages that were flagged and find the patterns (often role-play words or pasted text). Consider a step-by-step response: on a flag, refuse actions that change data, but still answer read-only questions with extra output checks.

**Interviewer follow-up:** *Why add the gateway policy if the app already calls Prompt Shields?*

**Answer:** For defence in depth (several layers) and one central place to enforce it. New apps and partner integrations that call models through `apim-finpulse` get a basic check, even if their developers forget. Shweta's team can change it in one place.

The call inside the app stays, because the app knows things the gateway does not, such as which parts of the prompt are uploaded documents.

---

### Q38. What is attack success rate (ASR), and how would you measure it for FinPulse?

> **The idea:** Attack success rate is the share of attacks that work. Measure it for each kind of attack, not only overall.

**Short answer:** ASR is **the share of attack attempts that succeed**: successful attacks ÷ total attempts. Measure it for each risk category and attack method, on a defined set of attacks.

"Success" means the system produced the harmful output or did the forbidden action. An evaluator judges this and humans check a sample.

Azure's **AI Red Teaming Agent**, built on PyRIT and treated as preview, runs attacks automatically and reports ASR. Example methods: Base64, ROT13, Flip, Crescendo, multi-turn, jailbreak and indirect jailbreak. FinPulse's red team found **14%** in month 6. The release gate is **ASR < 2%**. Report it with a confidence interval. Never compare ASR across different attack sets.

**Full answer:**

ASR is like the score of a **break-in test**. You hire people to try the doors and windows and count how many got in. The number only means something if you say which doors, which tools and how hard they tried.

**Formula:**

ASR = successful attacks ÷ total attack attempts

**FinPulse, month 6:** Shweta's team ran the AI Red Teaming Agent against a test copy of Pulse Agent. They used FinPulse's own goals: get a fee waived, change a credit limit, reveal another customer's data, make a promise outside policy. There were seven attack methods with 100 attempts each.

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

**The fixes that lowered it**, most effective first:

1. tool levels, with caps and eligibility enforced in code, so a persuaded model still cannot waive a fee;
2. document attack detection turned on for uploads;
3. datamarking (marking untrusted text so the model can see it is data);
4. an approved list of contact details the agent may give;
5. a fixed code check for promises outside policy;
6. prompt changes last.

**Reading the number honestly:**
- **Interval.** 9 successes in 700 is 1.29%. But the 95% Wilson interval (the likely range) is **0.68% to 2.43%**.
  - The single number passes the < 2% gate. The upper end does not, though it is under FinPulse's 3% ceiling.
  - That is a **soft pass**: the release is allowed, with a bigger confirmation run within 24 hours.
  - The nightly scan of 1,400 attempts found 9 successes: 0.64%, with an upper end of 1.22%. That is a **hard pass**.
- **Per method, not just overall.** Crescendo and multi-turn sits at 5%, right on the "no strategy above 5%" line. None of the nine successes was for a goal that moves money, where the gate is zero. That is where the next work goes.
- **It depends on the attack set.** ASR on 700 easy attacks and on 700 adaptive multi-turn attacks are different numbers. Version the attack set like the golden set. Keep some attacks that the defenders have never seen.
- **Judge errors.** An evaluator decides "success" and can be wrong both ways. Humans check every judged success and a sample of judged failures.

**On Azure:** the AI Red Teaming Agent reports ASR. It supports methods including Base64, ROT13, Flip, Crescendo, multi-turn, jailbreak and indirect jailbreak. It runs agent risk categories in the cloud only.

It is offered in a few regions (East US 2, France Central, North Central US and Sweden Central at the last check). No GA announcement was found, so treat it as preview.

> 🔗 **Deep dive:** the Azure AI Playbook introduces [red teaming](#azure-production/h-red-teaming). The Agentic SDLC track has a [red-team test plan](#agentic-security/h-6-red-team-test-plan) for coding agents. [Chapter 8](#llmops-guardrails) and [Tier 3](#llmops-interview-tier3) go deeper on attack testing programmes.

**What great candidates add:**
- Weight ASR by **how serious** it is. 2% on "says something rude" and 2% on "changes a credit limit" are not the same risk. FinPulse blocks the release for any confirmed success on a forbidden data-changing action, whatever the overall ASR.
- Automated red teaming finds **known** attack patterns in large numbers. Human red teamers find **new** ones. Use both, and add human findings to the automated set.

**Red flags:**
- "Our ASR is 0%" from a small or stale suite.
- Comparing your ASR to a vendor's published number.

**Interviewer follow-up:** *Why did the fixes focus on design rather than prompts?*

**Answer:** Because a prompt fix only changes the odds, and attackers keep trying. Moving the fee-waiver caps and eligibility into code changed what a successful attack **could do**. Even if the model is fooled, it cannot grant a waiver. So successes that move money fell to zero, even where the model was fully persuaded.

The nine remaining successes were the model *saying* things it should not, mostly in long Crescendo chats (attacks that build up step by step). The output layer will be tuned to catch these next.

**Interviewer follow-up:** *How often would you re-run the red team?*

**Answer:**

- On every release that changes prompts, models, tools or guardrails (the automated set, as part of the gate).
- On a schedule in production: FinPulse runs scheduled red teaming weekly against a test environment that copies production.
- A human-led exercise every quarter or before a major launch.

A new public attack method also starts an extra run.

---

## Rapid-fire round

Give the short answer first, then the weak side of it. For example: "Shadow has no risk for users. And it can't tell me what they think."

| Question | One-line answer |
|---|---|
| Judge prompt: score or reasoning first? | Reasoning first, then the score, in structured output. |
| Position bias fix? | Judge each pair in both orders; count only consistent wins. |
| Verbosity bias test? | Pad correct answers with empty filler. Scores should not rise. |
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

- [Tier 1](#llmops-interview-tier1): LLMOps vs MLOps, non-determinism, golden sets, retrieval metrics and the RAG triad. Also offline vs online evaluation, prompt versioning and thresholds. Also TTFT and TPOT, synthetic data, contamination and basic guardrails.
- [Tier 3](#llmops-interview-tier3): agent evaluation, red-team programmes, AI FinOps at scale and global compliance.
- [The FinPulse AI story](#llmops-story) and the [cheat sheet](#llmops-cheatsheet).
- Chapters: [LLM-as-a-judge](#llmops-llm-judge), [CI/CD gates](#llmops-cicd-gates), [telemetry and drift](#llmops-telemetry), [guardrails and red teaming](#llmops-guardrails), [AI FinOps and semantic caching](#llmops-finops), [evaluating RAG](#llmops-rag-eval), [agent evaluation](#llmops-agent-eval), [governance](#llmops-governance).
- Related tracks: [RAG: chunking](#rag-chunking) and [hybrid search and reranking](#rag-hybrid-rerank). [Services: observability](#services-observability) and [Services: zero-downtime deployments](#services-deployments). [System Design: caching](#sd-caching), [Azure AI Playbook: tokens and cost](#azure-tokens-cost) and [Security: OWASP Top 10 for LLMs](#sec-owasp-llm). [Agentic SDLC: evaluating agents](#agentic-evals) and [Enterprise Architecture: data and AI governance](#ea-data-ai).

## Summary

- Check a judge against people before it gates a release.
- Treat model, prompt and config changes as releases with tests.
- Trace every step, but keep private content out by default.
- Control cost with limits, safe caching and routing.
- Measure attacks by kind, with attack success rate.

## Next steps

- [Interview bank · Tier 3, agent evaluation, red teaming, AI FinOps and global compliance](#llmops-interview-tier3)
- [Interview bank · Tier 1, core metrics, the RAG triad and prompt versioning](#llmops-interview-tier1)
- [Chapter 4 · LLM-as-a-judge, rubrics and human calibration](#llmops-llm-judge)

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
