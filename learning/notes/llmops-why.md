---
title: Chapter 1 · Why traditional DevOps and MLOps break for LLMs
track: LLMOps and AI Evaluation
date: 2026-12-02
summary: Why an LLM app that passed twenty prompts tried by hand failed in launch week. It explains why answers change (sampling, batching and provider updates), why prompts are fragile and why exact-match tests mislead. It shows how LLMOps differs from DevOps and MLOps, what to version in every release, and how to build a first evaluation harness and climb the maturity model.
---

A customer asks FinPulse's new assistant a question, and gets a clear and friendly answer. To be quite sure, they ask it once more. Every program that you've tested until now would pass this without any trouble. After this page, you know how to test a program that speaks in its own words, and you can build a first test harness for it.

## Learning objectives

After reading this page, you'll be able to:

- Explain why the same question can get different answers
- Explain why exact-match tests mislead you with free text
- Compare DevOps, MLOps and LLMOps
- Choose what to version in every release
- Build a first evaluation harness and climb the maturity model

## In short

Think of three kinds of system:

- A traditional service is a **vending machine**. The same coin and button always give the same can. You test it by pressing each button once and checking the can.
- A classic machine-learning model is a **weather forecaster**. It works with chances. But after training it does not change, and the same inputs give the same forecast.
- An LLM application is neither. It is like a **very clever new call-centre worker**. They answer in their own words and never say the same answer the same way twice. They read any documents you give them. Someone you have never met can retrain them overnight.

You do not test that worker by pressing buttons. You **take a sample of their calls, score them with a rubric (scoring guide), and check again after every change**.

This change breaks three habits that worked well for DevOps and MLOps:

1. **"Same input, same output."** The model picks its output with some chance. Batching (handling many requests together), provider updates, routing, document search and caches all change it.
2. **"A test is a string comparison."** Exact match fails correct answers in other words. It passes wrong answers that hold the expected words.
3. **"It worked when I tried it."** Say 18 of 20 tries pass. The true pass rate could be anywhere from about 70% to 97%.

**LLMOps** (large language model operations) is the way of working that replaces those habits. It does these things:

- versions the **whole behaviour** of a release: prompt, model and model version, parameters (settings), retrieval (document search) settings, tools and guardrails (safety filters);
- tests it offline against a **golden dataset** (checked test cases) with semantic metrics (scores for meaning);
- gates every change in CI/CD (the automatic build and release pipeline), so a bad change cannot pass;
- keeps testing a sample of production (live) traffic;
- traces (records) every call;
- adds failures back into the dataset.

Key facts to remember:

- The Foundry evaluation SDK for Python is **`azure-ai-evaluation`** (1.18.3 is the latest confirmed version). Cloud evaluations run through the Foundry SDK (`azure-ai-projects`) with `builtin.*` evaluator IDs.
- Built-in AI-assisted evaluators include **Groundedness**, **Relevance**, **Retrieval**, **Coherence** and **Fluency**; textual-similarity evaluators include **F1 Score**, **BLEU**, **ROUGE**, **GLEU** and **METEOR**. Several newer evaluators (for example **Groundedness Pro** and **Response Completeness**) are still **preview**.
- Foundry tracing is built on **OpenTelemetry** and stored in **Application Insights**.
- FinPulse's gates (pass marks) for this track are these. **Groundedness ≥ 4.0** (mean, out of 5), with **at least 90% of cases scoring 4 or above**. Also **Relevance ≥ 4.0**, **0% safety defects** and **attack success rate below 2%**.

> 🔗 **Deep dive:** if you need the basics first:
>
> - [Temperature: the creativity dial](#azure-how-ai-thinks/h-4-temperature-the-creativity-dial) explains sampling for beginners.
> - [Evaluation: prove it, don't feel it](#azure-production/h-7-evaluation-prove-it-don-t-feel-it) in the Azure AI Playbook shows a first accuracy gate.
> - [Why vibes aren't evidence](#agentic-evals/h-why-vibes-aren-t-evidence) shows the same problem for agent settings.
>
> This chapter goes deeper: why the old ways break, and what replaces them. [The FinPulse AI story](#llmops-story) introduces the company and the people.

## Words you need

| Word | Simple meaning |
|---|---|
| Token | A word or part of a word. The model writes one at a time. |
| Temperature | A setting for how random the model's choices are |
| Sampling | Picking the next token by chance, using weights |
| Non-determinism | The same input can give different output |
| Prompt | The instructions and question sent to the model |
| RAG | The system finds documents first. Then the model answers from them. |
| Golden dataset | Checked test cases with known good answers |
| Groundedness | How well the documents support the answer |
| Rubric | A scoring guide that says what each score means |
| Gate | A pipeline step that stops a release when scores are low |
| Release manifest | A file that lists every setting that can change an answer |
| Churn | How many test cases changed from pass to fail, or back |
| Canary | A release to a small part of traffic first |
| Trace | A record of everything that happened for one request |

## The production AI crisis

Here you watch a release fail in launch week. Each day shows one habit that no longer works.

### Launch week, Monday 10:10: two customers, two answers

It is 10:10 on a grey Monday. Your new laptop is still installing updates. Your coffee is still too hot to drink. A man you have not met yet is holding out his phone to you.

It shows two screenshots, side by side. The question and the card are the same, eleven minutes apart. One says yes. One says no. "Which one of these is our policy?" he asks. "A customer wants to know, and so do I."

Real money depends on it. If a customer believes the wrong screenshot, they may never dispute (question) a charge they could get back.

**FinPulse AI** is a US fintech (finance technology company) with about 1.5 million cardholders. Last Thursday it turned on **Pulse Assist** for everyone. It is a chat assistant in the app and on the web. It answers account, card and policy questions.

It uses retrieval-augmented generation (RAG) over FinPulse's policy documents, fee schedules, cardholder agreements and help articles. **Pulse Agent** is a second product that acts on its own. It files disputes and changes card limits through tools. It is still in pilot (small trial).

**You** have been FinPulse's principal LLMOps architect for seventy minutes. The man at your desk is **Pankaj**, the customer success lead. His two screenshots tell the story. Two customers asked, eleven minutes apart, if they could still dispute a card charge from about ten weeks ago:

- The first was told yes: disputes are accepted within **120 days** of the statement date.
- The second was told no: the limit is **60 days**, and they should "contact your bank".

The cardholder agreement says 120 days for that card. Pankaj has 41 tickets like this.

You open the settings and find two things:

- The temperature is **0.9**. It was copied from a prototype (early test version).
- The retriever (search part) returns five chunks (small pieces of documents). Two policy pages are almost the same. One is current and one is from a **superseded card product** (an old, replaced card). Small changes in wording swap which page comes first.

Nothing is broken. It works exactly as it was built.

You ask the first customer's question ten times in a row in production (the live system). You get **three different answers**:

- seven say 120 days;
- two say 60 days;
- one tells the customer to contact their bank.

Nothing changed between the calls.

```mermaid
timeline
  title Launch week at FinPulse
  section Monday
    10.10 : Two customers get 120 days and 60 days for the same dispute question
    11.30 : Ten tries give three different answers
  section Tuesday
    14.00 : Nikhil's exact-match suite fails 17 of his 20 prompts
    16.30 : 15 of the 17 failures are correct answers
  section Wednesday
    09.30 : Every SRE tile is green and 63 tickets wait in the queue
  section Thursday
    16.00 : The CEO asks to switch on Pulse Agent
  section Friday
    10.00 : Three rules on the whiteboard
```

*Each failure here came from a habit that works for ordinary software.*

### Tuesday 14:00: the test suite that failed correct answers

**Nikhil**, the AI engineer who built and released Pulse Assist, comes to find you. He is a good engineer. He tested the release in the only way FinPulse knew:

- He thought of **20 questions**.
- He tried them by hand in the playground (test screen).
- He read each answer and decided it was right.

**Anita**, VP Engineering and head of the AI platform, approved it. There was no other process to check it against. Trying twenty prompts by hand *was* the process.

At the weekend, Nikhil turned those 20 prompts into automatic tests. Each has an expected answer. The test compares them by exact string match, after making all letters small and removing extra spaces.

**17 of 20 fail.** You read the failures together. **15 are correct answers in different words.** The test expected "You have 120 days". It got "Disputes can be raised up to 120 days after the statement date". Only **2** are really wrong.

Then you show him the opposite problem. You write an answer that is wrong on purpose for a ten-week-old charge: "No: disputes must be raised within 120 days and this charge is too old". You run it through a "contains" check for "120 days".

It passes. So exact match fails good answers and passes bad ones.

```mermaid
pie title What Nikhil's 20-prompt exact-match suite really measured
  "Correct and marked pass" : 3
  "Correct but marked fail" : 15
  "Wrong and marked fail" : 2
```

*Only 5 of 20 results were right. A test suite that is wrong three times in four does not protect you. It only gives noise.*

"So tests don't work for LLMs," Nikhil says. "Exact-match tests don't work for free text," you reply. We need tests that score meaning, grounding (support in the documents) and safety. Keep exact match for things that really are exact: amounts, dates, account IDs.

> **Watch out!** Nikhil is not the bad person in this story. He released what the process allowed. There was no golden dataset, no semantic evaluation (testing of meaning), no prompt registry (version store) and no gate. The company caused every one of those gaps. If your review starts with "who changed the prompt?", people will start to hide prompt changes.

### Wednesday: green dashboards, red customers

**Suresh** leads SRE (keeping services running) and observability (seeing what the system does). He puts his dashboard on the big screen. Availability 99.97%. p95 latency (95 of 100 requests are faster) 2.1 seconds.

Error rate 0.02%. "From where I sit, we've had a perfect launch." Pankaj, at the back of the room, now has 63 tickets.

Both are right. Suresh's tiles measure how web services usually fail. An LLM application can return HTTP 200 (success), on time, with a smooth, confident, wrong answer. There is no groundedness score and no thumbs-down rate. So only Pankaj's inbox shows the quality problem. Anita asks, "Is it good?" Nobody can answer with a number.

### Thursday: "can we switch on the agent?"

**Rajesh**, the CEO, joins the short daily meeting. The press release names Pulse Assist. Pulse Agent should leave pilot next month. "Can we switch on the agent for everyone?"

**Shweta**, the security and red-team (attack testing) lead, says what everyone is thinking. The assistant cannot agree with itself about a dispute time limit. So it should not be *filing* disputes yet. You tell Rajesh: not until we can measure it.

That afternoon, you and Nikhil try a quick fix in staging (the test system), only as an experiment. You lower the temperature. You add one sentence to the system prompt (main instructions): "Always state time limits as an exact number of days."

The dispute answers become consistent (the same each time). Then you try other questions. The card-replacement answers now promise delivery "within 5 days". No FinPulse document has this number.

A sentence written for disputes changed behaviour for another intent (type of question) that nobody was checking. You do not release it. You note it as the best reason yet for a test set that covers every intent.

### Friday: what you write on the whiteboard

You bring the important people into one room:

- Anita, Nikhil, Suresh, Shweta and Pankaj;
- **Swati**, just named evaluation and quality lead;
- **Seema**, the CFO;
- **Prakash**, head of compliance (following laws and rules) and AI governance.

"Nikhil did what the process asked," you say first. "So we repair the process." Nikhil breathes out for the first time this week. Then you draw the gap between the two worlds:

```mermaid
flowchart LR
  subgraph old["How FinPulse tested software"]
    A1["Same input gives<br/>same output"] --> A2["Assert on exact strings"]
    A2 --> A3["Green dashboards<br/>mean healthy"]
    A3 --> A4["Config change is<br/>low risk"]
  end
  subgraph new["What an LLM app actually does"]
    B1["Same input gives a<br/>distribution of outputs"] --> B2["Score meaning<br/>against a rubric"]
    B2 --> B3["HTTP 200 can carry<br/>a wrong answer"]
    B3 --> B4["A prompt edit is<br/>a behaviour release"]
  end
  A1 -. "breaks" .-> B1
  A2 -. "breaks" .-> B2
  A3 -. "breaks" .-> B3
  A4 -. "breaks" .-> B4
```

*Four habits, four breaks. The rest of this track rebuilds each one.*

Then you write three rules below: **measure, don't feel**; **grade the evidence, not the string**; and **every answer leaves a trace**. Suresh adds a fourth in the corner: production is the biggest evaluation set you will ever have. The first real steps are:

- **Freeze** prompt and setting changes to Pulse Assist. Only emergency fixes are allowed, and you and Swati review them.
- **Move the system prompt into the repository** with a version, so every answer traces back to its prompt.
- **Build a first harness** (test program) next week, described later in this chapter. Run it by hand and every night until there is a golden set good enough to gate on.
- **Stamp the prompt version and answering model** on every trace.
- **Pankaj's team tags every ticket** with an intent, so complaints become test cases.

Swati raises the clear problem. FinPulse has **zero labelled test cases** (cases marked with correct answers). Labelling at the quality that compliance wants would take months. That is week 2's crisis, in [Chapter 2](#llmops-golden-datasets).

```mermaid
journey
  title A cardholder asks about a dispute in launch week
  section Monday
    Asks whether a charge can be disputed: 4: Customer
    Told 60 days and to contact the bank: 1: Customer
    Raises a ticket: 2: Customer
  section Tuesday
    Waits for a reply: 2: Customer
    Gets a human answer from support: 3: Customer, Pankaj
  section Month 1
    Asks again after the fixes: 3: Customer
    Gets a correct, cited answer: 4: Customer
```

*The customer's experience is the real test result. Every LLMOps control exists to make this line go up and stay up.*

## How it works under the hood

Suresh has the first idea. "There's a setting for chance, the temperature. We put it on 0, and it says the same thing every time."

> [!IMPORTANT]
> Setting temperature to 0 does not make an LLM app fully repeatable. Other sources of change remain.

The call-centre worker from the start has the problems of both older machines, and some new ones. It needs DevOps discipline: versions, CI/CD and rollbacks (going back). It also needs MLOps (operations for machine learning) discipline: datasets, measures and drift (slow change).

Neither set of tools is enough alone. Start with the first broken habit: same input, same output.

### Non-determinism, source 1: sampling

**In plain English:** the model builds an answer one token (word piece) at a time. At every step, it picks by chance, and likely pieces get a bigger chance. One unlucky pick early on can send the whole answer in a different direction.

**The everyday analogy:** a skilled cricket bowler hits the same spot nine times in ten. The tenth ball goes wide. Temperature is how loose the bowler's wrist is. Where the analogy breaks: an answer is hundreds of small balls in a row. So a little looseness adds up.

A language model does not produce a whole answer. At each step, it produces a **probability distribution over the next token** (a chance for each possible token). The serving system then **samples** (picks by chance) one token. It does this a few hundred times for one answer.

Here is a simple example from the dispute question. After "You can dispute a charge within", imagine the model has three possible next parts. Their raw scores (logits) are:

| Continuation | Logit |
|---|---|
| "120 days of the statement date" | 3.0 |
| "60 days" | 2.0 |
| "a set period; please contact your bank" | 0.5 |

The system turns logits into probabilities (chances) with a formula called softmax. It divides each logit by the **temperature** `T`:

`p(i) = exp(logit(i) / T) / Σ exp(logit(j) / T)`

Work through it:

| Temperature | "120 days" | "60 days" | "contact your bank" |
|---|---|---|---|
| 1.0 | 69.0% | 25.4% | 5.7% |
| 0.9 | 71.9% | 23.7% | 4.5% |
| 0.7 | 78.9% | 18.9% | 2.2% |
| 0.5 | 87.6% | 11.9% | 0.6% |
| 0.2 | 99.3% | 0.7% | \~0% |

Pulse Assist copied a temperature of 0.9. At this setting, more than **one answer in four** takes a wrong path at this one point. That is close to what you saw on Monday: seven right out of ten, two saying 60 days, one sending the customer to their bank.

In the real system, the old policy chunk in the context is why "60 days" had such a high score.

A lower temperature helps, but answers have many such choice points (forks). Say an answer has 20 important forks, and each goes the right way 99.5% of the time. Then the whole answer goes the right way only `0.995^20 ≈ 90.5%` of the time.

At 40 forks it is about 81.8%. Small doubt at each token adds up to visible differences between answers.

Two more practical problems:

- **Reasoning models (models that think before answering) may not accept sampling settings at all.** On Azure, `temperature`, `top_p` and several others are listed as unsupported for GPT-5.x reasoning models. For GPT-6.x, Microsoft's own page does not agree with itself about which models accept them. You may plan to "just set temperature to 0". First check the current docs for your exact model.
- **Reasoning tokens are sampled too.** A reasoning model thinks before it answers. That hidden thinking is also made token by token. Two runs can think differently and reach different answers, even when the final text looks similar.

> **Boundary check:** a lower temperature makes the choice narrower. It does not fix what is in the choices. While the old policy chunk is in the context, a colder model still says "60 days" when that path wins, only less often. Temperature changes variety, not truth.

> **Watch out!** Top-p and temperature affect each other. Top-p (nucleus sampling) keeps only the smallest set of tokens whose chances add up to at least `p`. Then it picks from them. At temperature 0.9 with top-p 0.7, the fork above keeps only "120 days", because 71.9% is already over 0.7. So this fork cannot go wrong. Providers usually advise you to change one setting, not both. Change one, then measure.

> **Mini-challenge:** Nikhil suggests lowering Pulse Assist's temperature from 0.9 to 0.5 and closing the dispute ticket. Use the table above. What share of answers still take the "60 days" path at this fork? What would really remove that path?
>
> <details><summary>Answer</summary>
>
> About 11.9% still say "60 days": about one customer in eight. The path exists because the old policy chunk in the context raises that logit. Temperature only changes the chances. It cannot remove a choice. Remove the old document, or filter the search by card product. Then measure the spread again.
>
> </details>

> 🔗 **Deep dive:** [Temperature: the creativity dial](#azure-how-ai-thinks/h-4-temperature-the-creativity-dial) is the beginner's version of sampling. The RAG track's chapter on how LLMs work inside, [rag-llm-internals](#rag-llm-internals), gives the settings for each model family.

### Non-determinism, source 2: batching and floating-point arithmetic

**In plain English:** even a model told to always pick its favourite next word can still change. The maths that ranks the words differs very slightly between calls. This matters only when two words are almost equal. But then it changes everything after them.

So what about Suresh's idea? Many teams believe that temperature 0 (always pick the most likely token) makes a model deterministic (same input, same output).

You try it again and again, and at last one answer is different. "Is it broken?" asks Suresh. No. On a hosted service (run by the provider), this is normal. The reason is simple arithmetic.

Think of a busy restaurant kitchen. It cooks your order together with other orders that arrived at the same moment. Your dish should be the same every time.

But the chef adds salt in the order the plates are lined up, and the scales round each amount. Line up the plates differently, and your dish is a tiny bit saltier.

GPUs (the chips that run models) do something similar:

- **The order of adding matters with floating-point numbers (computer decimals).** Each step rounds. So `(a + b) + c` can differ from `a + (b + c)` in the last digits.
- **The server batches requests.** It handles your request together with other customers' requests. The batch size and mix change all the time.
- **The GPU programs (kernels) work differently for different batch shapes.** This changes the order of additions. That changes the rounding, which changes a logit in the fourth decimal place.
- **Near-ties flip.** When two tokens are almost equally likely, a tiny change flips which one is "most likely". From that token on, the rest of the answer is different.
- **Mixture-of-experts models add another cause.** These models have many small "expert" parts. Which experts handle a token can depend on what else is in the batch.

```mermaid
sequenceDiagram
  participant U as Customer
  participant G as APIM gateway
  participant S as Model serving cluster
  U->>G: Dispute question at 10.10.05
  G->>S: Request joins a batch of 7
  S-->>G: Logits differ in the 4th decimal
  G-->>U: Within 120 days of the statement
  U->>G: Same question at 10.11.10
  G->>S: Request joins a batch of 31
  S-->>G: A near-tie flips to the other token
  G-->>U: The window is 60 days
  Note over S: Same weights, same prompt, same temperature
```

*Your request shares the hardware with strangers. Their traffic changes your results.*

Research teams have shown that special batch-independent kernels can give the same result every time, but they are slower. With a hosted API, you do not control the kernels. So the practical rule is: **design for a range of answers, not one answer.**

"So a stranger's question can change my customer's answer?" asks Pankaj. "Its words, yes," you say. "Our job is that every version still says 120 days."

Some APIs offer a `seed` setting and a fingerprint (ID) of the server setup to reduce changes. Where they exist, they help but do not guarantee anything. Check the current docs for your model.

> **Boundary check:** batching noise only matters where the model is almost undecided. A token at 99% stays the same. So cases that change between identical runs are cases where the model is unsure. Look at them closely. Do not just retry quietly.

> **Watch out!** Caches (saved answers) can look like determinism. A response or semantic cache returns the same answer twice, so a quick test looks repeatable. When you measure consistency, skip the cache or tag (mark) evaluation calls.

### Non-determinism, source 3: provider and platform updates

**In plain English:** you rent the model, and the owner can change it. A new model version, a retirement or a routing choice changes every answer at once. Often nothing changed in your code.

**The everyday analogy:** your favourite restaurant keeps its name and menu, but the head chef left on Friday. Monday's dishes have the same names but taste different. The sign outside did not change. A deployment name like `pulse-chat` is that sign. Where the analogy breaks: providers do publish retirement dates and upgrade rules. So you can avoid the surprise if someone reads them.

The third source causes the most harm in production. It changes behaviour **for every request at once**, usually when nobody on your team is watching.

- **Model version upgrades.** Azure OpenAI deployments have a model version and an upgrade rule. Older models are marked as old (deprecated) and removed (retired) on a published schedule. For example, Microsoft's retirement schedule says GPT-4o Global and Data Zone Standard deployments **auto-upgrade to `gpt-5.1`**, and GPT-4o and GPT-4o-mini are deprecated. An auto-upgrade is a new model behind the same deployment name.
- **Model retirements.** All o-series reasoning models retired on **2026-11-19**, with `gpt-5.6-sol` or `gpt-5.6-terra` as replacements. A forced move is a change in behaviour, even if you did not plan it.
- **Model routing.** Foundry's **model router** picks a model for each request, based on cost and quality. So different models may answer. The response's `model` field names the model that really answered. Log it. If not, you cannot explain a sudden rise in differences.

So "nothing changed in our code" never proves that nothing changed. In [Chapter 6](#llmops-cicd-gates), a model upgrade breaks 30% of FinPulse's answers without anyone noticing. The defence starts here: record the **model version that answered** on every trace.

**A worked example (illustrative).** Imagine `pulse-chat` with auto-upgrade turned on. On a Tuesday night, the default model version changes. This is the nightly test of the production release, which did *not* change:

| Night | Release ID | Answering model | Groundedness pass rate |
|---|---|---|---|
| Monday | `pulse-assist-3f9c0a1b7d2e` | Previous version | 91% |
| Tuesday | `pulse-assist-3f9c0a1b7d2e` | Previous version | 92% |
| Wednesday | `pulse-assist-3f9c0a1b7d2e` | New default version | 84% |

The release ID did not change, so code review shows nothing. The answering-model column did change. It turns a mystery into a clear cause.

> **Boundary check:** pinning (fixing) a model version gives you time, not full safety. Pinned versions still retire on the provider's schedule. A forced move close to a deadline is the worst time to find you have no golden set. So:
>
> - pin the version;
> - put retirement dates in the team calendar;
> - test the replacement months early ([pinning and the deprecation calendar](#llmops-cicd-gates/h-pinning-the-model-and-the-deprecation-calendar)).

> **Watch out!** With the model router, the *mix* of answering models also changes. Split evaluation results by answering model, not only by release.

### Non-determinism, source 4: your own moving parts

**In plain English:** even a model that always behaves the same gives a different answer if you give it different documents to read. In a RAG app, those documents change all the time.

**The everyday analogy:** a news reader with a steady voice reads whatever is on the screen in front of them. Change the text and the news changes. Your search, chat history and tools write that text.

Even with a fully deterministic model, a RAG app changes:

- **Search results change** when documents are added, cut again (re-chunked) or ranked again. The current card policy and the old product's policy are almost the same. So small wording changes swap which ranks first.
- **History, tool results and caches differ:** earlier turns in the chat, live `get_transactions` data, or a semantic-cache hit (saved answer) from an older release. For example, "What do I do now?" needs one answer after a stolen card, and another one after a wrong fee.
- **Time has an effect.** A policy that changed last week makes yesterday's correct answer wrong today.

```mermaid
mindmap
  root((Why the same question<br/>gets different answers))
    Sampling
      Temperature and top p
      Hidden reasoning tokens
      Long answers compound forks
    Serving arithmetic
      Batch size and shape
      Floating point rounding
      Mixture of experts routing
    Provider changes
      Model version upgrades
      Retirements and migrations
      Model router choices
      Filter and guardrail defaults
    Your app
      Retrieval and index changes
      Conversation history
      Tool results
      Semantic cache hits
      Prompt edits
```

*Five groups of change. Only one of them appears in your code review.*

**A worked example.** Ask "can I dispute a charge from ten weeks ago", and the current policy page ranks first. Ask "is it too late to dispute a charge from about 10 weeks back", and the old one does.

[The FinPulse AI story](#llmops-story/h-monday-10-10-it-said-two-different-things) shows this launch-week case. Same model, same prompt, same temperature. The fix is in the search index, not the model: remove the old page, or filter by card product.

> **Boundary check:** a test with fixed (frozen) search results proves the prompt and model behave well. It says nothing about whether tomorrow's index returns the right chunks. Run both kinds: fixed-context cases for the model, live-search cases for the whole system.

**Edge cases and exceptions:**

- **Answers that depend on time.** "How many days do I have left to dispute?" depends on today's date. Give a fixed date in evaluation. If not, the expected answer becomes wrong over time.
- **A semantic cache shared by releases.** A saved answer from the old release can answer a question that the new release would answer differently. Put the release ID in the cache key, or clear the cache on release ([semantic cache keys](#azure-embeddings/h-semantic-cache-keys)).

### Prompt sensitivity: small edits, big shifts

**In plain English:** a small change to a prompt's words, order or layout can change answers far from the edit. The model reads the whole prompt at once.

A prompt is not a simple setting like a time limit. It is more like **a policy note given to a new employee**. Change one sentence, and the employee reads the whole note differently.

Thursday's test sentence, "Always state time limits as an exact number of days", was meant for disputes. But the model also used its idea ("be certain, give a number") for card delivery, and it invented a number.

Where the analogy breaks: a new employee who is unsure would ask what you meant. The model never asks. It guesses every time, and may guess differently on different runs.

Published research supports this:

- **Format alone changes accuracy a lot.** Sclar and co-authors changed only the prompt's format (separators, capital letters, spacing) and kept the meaning. Accuracy changed by tens of percentage points on some tasks and models (arXiv 2310.11324).
- **Example order matters.** Lu and co-authors tested the order of few-shot examples (sample answers in the prompt). On some tasks, changing only the order moved results from near the best to near random guessing (arXiv 2104.08786).
- **Position matters.** Models use information at the start and end of a long context better than information in the middle ("Lost in the Middle", arXiv 2307.03172). So moving a policy paragraph changes which rules the model follows.

For FinPulse, this means three things:

1. **Every prompt edit is a release.** It needs a version, a review, an evaluation run and a way to go back, just like code.
2. **Test all intents, not only the one you fixed.** Thursday's sentence fixed disputes and broke card replacement. Only a dataset that covers every intent finds that before customers do.
3. **"I tried it and it looked fine" does not work at large size.** There are far too many mixes of prompts, questions and runs. You need automation to sample them.

```mermaid
flowchart TB
  Edit["Prompt edit: always state time<br/>limits as an exact number of days"] --> Disp["Dispute intent<br/>becomes consistent"]
  Edit --> Card["Card-replacement intent<br/>invents a delivery time"]
  Edit --> Tone["Tone becomes<br/>more assertive overall"]
  Card --> Bad1["5 days promised,<br/>in no document"]
  Tone --> Bad2["Fewer hedges where<br/>a hedge was correct"]
  Disp --> Test["Dispute questions<br/>tried by hand: pass"]
  Bad1 --> Miss["Nobody tried<br/>card replacement"]
  Bad2 --> Miss
  Miss --> Prod["Would have reached<br/>customers unseen"]
```

*A prompt edit can affect many areas. Your test set must be at least as wide as that effect.*

> **Try this yourself:** make one "harmless" edit to a prompt you own (swap two bullets, or add "Be concise."). Run 30 different questions through both versions five times each. Count the answers whose meaning changed.

> **Boundary check:** prompts are most sensitive where the model is unsure: unclear questions, little context, long prompts with many rules. A clear question with good documents hardly changes. So put more unclear and high-risk cases in your test set.

**Edge cases and exceptions:**

- **Edits you cannot see.** An extra space, a curly quotation mark or keys in a new order in a few-shot example still make a new prompt. Hash the bytes (make a short fingerprint of the file, as the manifest helper below does). Then a hidden change still gets a new version.
- **A new model can bring old problems back.** Wording that worked for one model can mislead the next. After every model change, run the whole set, not only the intents you remember as weak.

> **Mini-challenge:** Swati wants to move the dispute rules from the middle of the system prompt to the top, "so the model sees them first". Nikhil says it is a harmless change of order that needs no evaluation run. Who is right, and what should happen before the merge?
>
> <details><summary>Answer</summary>
>
> Neither is fully right. Moving the rules may help disputes. But it is not harmless. Position changes which rules the model uses most ("Lost in the Middle"). So the rules now in the middle may get weaker. It is a change in behaviour: make a new prompt version, run the full golden set, and read the churn for each intent.
>
> </details>

### Semantic correctness vs exact string match

**In plain English:** for free text, do not ask "did it use these exact words?". Ask "did it say the right thing, and do our documents support it?". This needs a different kind of test.

Go back to Tuesday's 15 false failures. Exact match is a good oracle (the judge of right and wrong in a test) when there is one correct fixed reply per question. Pulse Assist writes new text every time.

So the question changes from "is it **this string**?" to "does it **mean the right thing**, and do **our documents support it**?"

Think of marking an exam. A machine can mark a multiple-choice paper with a template. An essay needs a marker with a **mark scheme**. It lists the points a good answer must make, the errors that lose marks, and examples of each grade. LLM evaluation is essay marking for very many answers.

Think of the checks as an **evaluation pyramid**:

- The wide bottom is cheap, deterministic checks that you can run on everything.
- The middle is AI-assisted evaluators (scoring tools that use a model), run on golden sets.
- The small top is review by people. You use it to check everything below.

From the bottom up:

| Layer | What it checks | Good for | Fails on |
|---|---|---|---|
| Exact or normalised match | The whole string | Intent labels, JSON fields, amounts, codes | Any free text |
| Keyword or regex | Required or forbidden substrings | "Must mention 0%", "must not contain a card number" | Negation, paraphrase, context |
| Lexical overlap (F1 Score, BLEU, ROUGE, GLEU, METEOR) | Shared words with a reference | Translation and summarisation trends | Opposite meanings with the same words |
| Embedding similarity (Similarity) | Closeness of meaning vectors | Rough paraphrase detection | Negation, numbers, small factual swaps |
| AI-assisted evaluators (Groundedness, Relevance, Retrieval, Coherence) | Meaning against a rubric, judged by a model | Free-text quality at scale | Judge bias, cost, latency |
| Human review | Everything, with judgement | Calibration, high-risk cases | Cost, speed, consistency |

Lexical metrics count shared words. They are attractive because they are cheap and deterministic. But they cannot be your main test.

Here is why. The correct answer for a Platinum customer is "You will not be charged a 3% fee."
A wrong answer says "You will be charged a 3% fee." Count the shared single words (ROUGE-1):

- Reference: 8 tokens (you, will, not, be, charged, a, 3%, fee).
- Candidate: 7 tokens, all 7 in the reference.
- Precision = 7 / 7 = 1.00. Recall = 7 / 8 = 0.875. F1 = 2 × 1.00 × 0.875 / 1.875 ≈ **0.93**.

The score is 0.93 for the exact opposite of the truth. Embedding similarity (closeness of meaning as numbers) has the same weakness. Adding "not" or swapping a number hardly changes a sentence's numbers.

So the FinPulse rule is: **use exact match where the output has a fixed structure, and semantic evaluation where the output is normal language**.

- Pulse Agent's tool calls (`card_id`, `amount`, `dispute_reason`) have a fixed structure. Exact match works perfectly there, and [Chapter 5](#llmops-agent-eval) uses it.
- Pulse Assist's intent classification has a fixed structure too. Use exact match again.
- Pulse Assist's answers are normal language. They need a mark scheme: **required facts**, **forbidden claims**, **groundedness** in the found documents and **relevance** to the question. Evaluators that you check against people score these ([Chapter 4](#llmops-llm-judge)).

> **Aha!** Exact match does not only report too many failures. It also **misses** some. Tuesday's suite gave 15 false failures, and your "contains" check passed a wrong answer. A measure that is wrong in both directions is worse than no measure. It makes you trust the passes when you should not.

> **Boundary check:** semantic evaluators score meaning, but they have the same limits as their inputs. Groundedness checks the answer against the *found* context. If the search found the old policy, an answer that repeats "60 days" can score as grounded. Grounded means "supported by what we gave it", not "true". So every case also has required facts and forbidden claims.

**Edge cases and exceptions:**

- **Numbers in words.** You may see "One hundred and twenty days", "120 days" or "about four months". Convert numbers to one form before a keyword check. Say in the rubric if a rough figure is accepted. For a legal deadline, it should not be.
- **"Not" next to a required fact.** "Not 120 days" contains "120 days". This is why keyword checks need a meaning check above them.

### The end of vibes-based testing

**In plain English:** "vibes" means a general feeling. Reading a few answers and saying they "feel right" is a good way to learn about a system. It is a bad way to decide if you should release it.

**The everyday analogy:** a chef tasting the soup before serving is doing something useful. But no food-safety inspector accepts "the chef said it was lovely" as a record. Vibes are the chef's spoon. A release gate is the inspector's thermometer. Where the analogy breaks: soup has one temperature, but LLM quality is a spread of results. So even the thermometer needs many readings.

"Vibes-based testing" means trying a few prompts by hand and judging the answers by feeling. Everyone does this at the start. Reading outputs carefully is still one of the most useful things an engineer can do. But as a **release gate**, it fails in five ways:

1. **The sample is very small.** Twenty prompts cannot measure a pass rate well. If 18 of 20 pass, the true pass rate is between about **69.9% and 97.2%**. This is the 95% confidence interval (likely range), using the Wilson method. Even 20 out of 20 can mean a true rate as low as **83.9%**. [Chapter 2](#llmops-golden-datasets) explains the statistics.
2. **The author picks the questions.** Nikhil wrote the prompts he thought of. His design already handled those. Customers ask the ones nobody thought of.
3. **There is no record.** You cannot compare Friday's "looks right" with Wednesday's "looks right". There is no number, so you cannot see that it got worse. For example, nobody can say if the answers about cash machines abroad were better last week.
4. **The judge changes.** After forty answers, a tired reader's standard slips. Two readers disagree on the same answer, and nobody records why.
5. **Risks are not covered.** None of the 20 prompts tried to jailbreak (trick) the assistant. None asked about the account of a customer who had died, or pasted a card number. Those are the cases that appear in the news.

Do not stop reading outputs. Instead:

- turn every interesting output into a **test case**;
- turn every judgement into a rubric line;
- turn every rubric into an automatic evaluator that you check against human judgement.

Then feelings become data.

```mermaid
quadrantChart
  title Ways to test an LLM answer, cost against signal
  x-axis Low cost per case --> High cost per case
  y-axis Weak signal --> Strong signal
  quadrant-1 Use for calibration
  quadrant-2 Use on every change
  quadrant-3 Use for structure only
  quadrant-4 Avoid
  Vibes by the author: [0.35, 0.12]
  Exact string match: [0.05, 0.2]
  Keyword and regex rules: [0.1, 0.38]
  ROUGE and BLEU overlap: [0.12, 0.3]
  Embedding similarity: [0.2, 0.45]
  AI-assisted evaluators: [0.45, 0.75]
  Calibrated judge with rubric: [0.55, 0.85]
  Expert human review: [0.92, 0.95]
```

*Vibes cost more than they seem (an engineer's afternoon) and tell you less than an automatic rubric. Human review is at the top right. It is too costly for every change, but you need it to check the judges.*

**A worked example: how many cases give how much certainty.** Suppose the true fact is "90% of answers pass". Here is the 95% Wilson interval you would report after seeing exactly 90%:

| Cases | Observed passes | 95% interval for the true pass rate |
|---|---|---|
| 20 | 18 | 69.9% to 97.2% |
| 120 | 108 | 83.3% to 94.2% |
| 600 | 540 | 87.3% to 92.2% |

Twenty cases cannot tell a 90% release from a 75% one. Six hundred cases can tell it from an 85% one. [How many cases do you need?](#llmops-golden-datasets/h-how-many-cases-do-you-need) calculates the right size.

> **Boundary check:** do not throw away the spoon. Engineers find new rubric lines and new cases by reading outputs closely. Automation only repeats what a person first noticed. Do not use vibes as the *gate*. Do use close reading to *look inside*.

> **Watch out!** Questions about death or fraud may be well under 1% of traffic. A sample in proportion to traffic then gives them one case at most. Serious intents need their own minimum number ([allocation with floors](#llmops-golden-datasets/h-allocation-proportional-with-floors-and-oversampling)).

> 🔗 **Deep dive:** the agent development track makes the same argument for coding-agent settings in [Why vibes aren't evidence](#agentic-evals/h-why-vibes-aren-t-evidence). The enterprise architecture view, "prove it, don't feel it", is in [Evaluation evidence](#ea-data-ai/h-evaluation-evidence-prove-it-don-t-feel-it).

### DevOps vs MLOps vs LLMOps

**In plain English:** DevOps releases code safely. MLOps releases trained models safely. LLMOps adds behaviour that comes from written instructions, rented models and live documents. It judges results by meaning, not exact text.

**The everyday analogy:**

- DevOps runs a train timetable. The 08:15 left at 08:15 or it did not.
- MLOps runs a weather model. It works with chances, but it is yours, and it changes only when you retrain it.
- LLMOps works with interpreters (translators) from an agency. They speak well and are sometimes wrong. Your notes guide them, and they can be replaced overnight.

Where the analogy breaks: you would interview a new interpreter yourself. With a model, the golden set *is* the interview.

DevOps and MLOps are not wrong for LLM apps. They are **not complete**. LLMOps keeps their practices. It adds what is needed for a model that gives open answers, is hosted by someone else and is guided by prompts.

| Dimension | DevOps | MLOps | LLMOps |
|---|---|---|---|
| Where behaviour comes from | Code you write | Weights (learned numbers) you train on your data | A model you usually rent, guided by prompts, found context and tools |
| Unit of change | Code commit | Retrain or new features | Prompt edit, model version, parameter, retrieval config, tool schema, guardrail setting |
| Output type | Exact values | Labels or numbers | Free language and actions |
| Test oracle | Checks on exact output | Labelled test set held back from training | Rubrics, reference answers, groundedness against sources, checks against people |
| Determinism | Expected | Expected when the model is used | Not available on hosted models; design for a range of answers |
| Typical failure | Crash, error, timeout | Accuracy slowly drops, data drift | Smooth wrong answers, hallucination (invented facts), unsafe output, prompt injection (hidden instructions), fast-growing cost |
| "Healthy" signal | Availability, latency, error rate | Prediction drift, accuracy on fresh labels | Groundedness, relevance, safety defects, attack success rate, cost per resolved conversation, plus the service signals |
| Who can change behaviour | Your engineers | Your data scientists | Your engineers, prompt authors, content owners and the model provider |
| Data dependency | Configuration | Training data | Knowledge base at run time, golden sets, production traces |
| Release pattern | CI tests then canary (small release first) | Offline measures then shadow (run silently beside the old one) | Offline eval gate, then canary with online eval, then full release |
| Cost driver | Compute and storage | Training compute | Tokens per request, judge tokens, retries, agent loops |
| Security focus | OWASP web risks, secrets | Poisoned (tampered) data, model theft | Prompt injection, excessive agency (too much power to act), leaking private data, unlimited use |
| Governance evidence | Change tickets, audit logs | Model cards, training data lineage | Release manifests, evaluation reports, red-team results, trace audit trail, risk tier |

Two rows matter most for your crisis:

- **"Who can change behaviour"** has a new entry: **the model provider**. Your change process must test provider upgrades like releases, not just read about them.
- **"Healthy signal"** now includes quality measures. Suresh's green dashboard was correct. It measured the vending machine, not the call-centre worker.

**A worked example: one change, three views.** Nikhil wants to raise retrieval `top_k` (number of chunks returned) from 5 to 8. Then fewer answers will miss a relevant chunk.

| Lens | What it checks | What it misses |
|---|---|---|
| DevOps | The build passes; latency stays within budget | Whether the three extra chunks include the superseded policy |
| MLOps | Accuracy on a labelled hold-out set | There is no labelled set yet, and no training happened |
| LLMOps | Groundedness and pass rate per intent, churn against production, tokens per answer | Little, provided the golden set covers every intent |

Only the LLMOps view sees that more context can mean more *wrong* context. It also sees that the found context in every prompt grows by 60% (eight chunks instead of five).

> **Boundary check:** LLMOps adds to the older ways; it does not replace them. If releases are manual and cannot be repeated, gate numbers cannot be linked to a version. So fix the DevOps basics first. If you fine-tune (train further) your own model, you also need all of MLOps.

### The LLMOps lifecycle

**In plain English:** the lifecycle is the path every change takes from idea to production. It is also the path every production failure takes back into your tests.

**The everyday analogy:** air travel safety. There are checks before the flight (offline evaluation) and permission to fly (the gate). Pilots watch instruments in flight (online evaluation). Accident reports change the checklist (the feedback loop). Where the analogy breaks: a plane does not change engines in flight. A hosted model can.

This is the lifecycle FinPulse will build over this track. It is a loop, not a straight line. Production teaches the dataset, and the dataset protects production.

```mermaid
flowchart LR
  subgraph build["Build time"]
    D["Data and knowledge<br/>docs, golden sets"] --> R["Prompt and<br/>model registry"]
    R --> O["Offline evaluation<br/>Foundry evaluators"]
    O --> G{"CI/CD gate<br/>thresholds met?"}
  end
  subgraph run["Run time"]
    C["Canary release"] --> ON["Online evaluation<br/>sampled traffic"]
    ON --> OB["Observability<br/>traces, cost, drift"]
    OB --> F["Feedback flywheel<br/>failures become cases"]
  end
  G -->|"pass"| C
  G -->|"fail"| R
  F --> D
```

*The seven stages of LLMOps. Each chapter of this track goes deeper into one or two of them.*

Each stage in simple words:

1. **Data and knowledge.** Two kinds of data feed an LLM app. One is the **knowledge** it searches while running (FinPulse's fee lists, agreements and help articles). The other is the **evaluation data** that tests it (golden sets). Both need owners, versions and rules about age. An old fee policy in the index is a production bug, as [Chapter 3](#llmops-rag-eval) shows. [Chapter 2](#llmops-golden-datasets) builds the golden set.
2. **Prompt and model registry.** Every prompt template, model deployment link and set of settings has a version and an owner. Store them in the code repository or a registry, never only in an app setting. A **release manifest** (below) fixes them together.
3. **Offline evaluation.** Before release, test the new version on the golden set with automatic evaluators: Groundedness, Relevance, safety evaluators, and exact checks for structured outputs. Compare it with the current production release, case by case. [Chapters 3 to 5](#llmops-rag-eval) explain the measures.
4. **CI/CD gate.** The pipeline blocks the merge or release if any of these happens:
   - mean Groundedness below 4.0;
   - fewer than 90% of cases at 4 or above;
   - Relevance below 4.0;
   - any safety defect;
   - an attack success rate of 2% or more.

   [Chapter 6](#llmops-cicd-gates) builds it.
5. **Online evaluation.** Offline sets only show the past. In production, keep scoring a sample of live chats. Foundry supports this continuous evaluation, plus scheduled evaluation and scheduled red teaming. Watch each release for drops in quality. Use canaries to compare the new release with the old on real traffic.
6. **Observability.** Record every call with OpenTelemetry (a common monitoring standard) into Application Insights. Record the prompt version, the model that answered, token counts, time to the first token, search results and scores. Watch for drift and unusual cost. [Chapter 7](#llmops-telemetry) and [Chapter 9](#llmops-finops) cover this.
7. **Feedback flywheel** (a loop that keeps improving). Thumbs-down votes, complaints, escalations (passed to a person), red-team findings and evaluator failures come back into the golden set as new cases. First, someone sorts them and removes PII (personal data). Over time, the golden set looks more like production.

Safety ([Chapter 8](#llmops-guardrails)) and governance ([Chapter 10](#llmops-governance)) surround the whole loop. They give guardrails while running, red teaming on a schedule, and an audit trail (record) from every answer back to its release.

**A worked example: one ticket goes around the loop.** An example ticket: a Platinum cardholder is told there is a 3% foreign-transaction fee. Their card has no such fee.

1. **Feedback and data.** Pankaj's team tags the ticket "fees, wrong fact". Swati removes personal data and adds it to the golden set as case `fee-112`, with required and forbidden facts.
2. **Registry.** Nikhil's fix is a search filter by card product. It gets a new manifest and a new release ID.
3. **Offline evaluation and gate.** The new version passes `fee-112` in 3 of 3 runs. Churn elsewhere stays within normal noise, and every threshold (pass mark) is met.
4. **Canary and online evaluation.** A small share of traffic for a day. Sampled groundedness stays the same or improves.
5. **Observability.** Every future fee answer carries the release ID. So a similar ticket points straight to the release that caused it.

The bug can still come back. But it cannot come back *without anyone knowing*, because `fee-112` now runs on every change.

> **Boundary check:** the loop is only as fast as its slowest step. If a ticket takes a month to become a golden case, customers get the same failure for a month. Measure that time. Keep a small hotfix (urgent fix) set, so urgent fixes are still tested.

> **Watch out!** Feedback is not balanced. Customers complain about unhelpful refusals more often than about wrong answers they believed. For example, somebody reads "60 days", believes it and gives up. No ticket ever comes. So online evaluation of samples must catch what nobody reports.

### What gets versioned: the release manifest

**In plain English:** a release manifest is a short file that lists every setting that can change an answer. Then "which version said that?" always has an exact answer.

**The everyday analogy:** a medicine box shows the drug, strength, batch number and expiry date. So a bad batch can be taken back exactly. `pulse-chat` is only the word "painkiller". The manifest is the full label. Where the analogy breaks: a packed pill never changes, but a hosted model behind a label can. So the model that answered is also recorded on every call.

In DevOps, a release is a commit SHA (the ID of a code version). In LLMOps, that is needed but not enough, because half of the behaviour is outside the code. In week 1 you plan a **release manifest**.

It is a small, reviewed file that fixes **every input that can change an answer**. Its hash (fingerprint) becomes the release ID.

```mermaid
classDiagram
  class ReleaseManifest {
    release_id
    manifest_sha256
    code_commit
    created_by
  }
  class PromptVersion {
    prompt_name
    version
    template_sha256
    few_shot_set_version
  }
  class ModelBinding {
    deployment_name
    model_name
    model_version
    upgrade_policy
  }
  class Parameters {
    reasoning_effort
    temperature_if_supported
    max_output_tokens
    verbosity
  }
  class RetrievalConfig {
    index_name
    embedding_model
    chunking_version
    top_k
    reranker
  }
  class ToolSet {
    tool_names
    schema_versions
    approval_rules
  }
  class GuardrailConfig {
    content_filter_policy
    prompt_shields_mode
    output_checks
  }
  class EvalEvidence {
    dataset_version
    evaluator_versions
    scores
    gate_result
  }
  ReleaseManifest *-- PromptVersion
  ReleaseManifest *-- ModelBinding
  ReleaseManifest *-- Parameters
  ReleaseManifest *-- RetrievalConfig
  ReleaseManifest *-- ToolSet
  ReleaseManifest *-- GuardrailConfig
  ReleaseManifest --> EvalEvidence : proven by
```

*If an input can change an answer, it is in the manifest. If it is not in the manifest, you cannot explain the answer later.*

In [Chapter 6](#llmops-cicd-gates), this manifest becomes FinPulse's **configuration bundle**. It is a file that cannot be changed, with a version such as `pulse-assist@3.4.1`. It is stored in a registry, with a short name for each environment.

The contents are the same. The registry adds two things: nobody can edit it, and you can go back in one step.

What each part fixes, and why:

- **Prompt.** The system prompt template, any few-shot examples (versioned as a separate set) and the output format instructions. Version them by content hash, so even a hidden space change gets a new version.
- **Model.** The deployment name **and** the model name and version behind it, plus the upgrade rule. "`pulse-chat`" is not a model version. It is a label that can point to a new model tomorrow. If you use the model router, pin the router version and record the answering model for each request.
- **Parameters.** Reasoning effort (how long the model thinks), temperature and top-p where the model supports them, maximum output tokens and verbosity (how long answers are). A change from `reasoning_effort: low` to `medium` changes answers, delay and cost.
- **Retrieval configuration.** This covers the index name and schema version, and the embedding model and size. It covers the chunking method version and top-k. It covers hybrid weighting (word search vs meaning search), semantic ranker on or off, and filters. Cutting documents again is a release.
- **Tools.** For agents: tool names, JSON schemas (input rules), descriptions and which tools need human approval. The model reads descriptions like prompt text.
- **Guardrails.** The content-filter rules, Prompt Shields settings and any output checks. Making a filter weaker is a release that affects safety.
- **Evaluation evidence.** The golden-set version, evaluator versions and scores that allowed the release. It does not change the answer, but an auditor (official checker) will ask for it in [Chapter 10](#llmops-governance).

**A worked example: reading what changed in a manifest.** This is Thursday's test sentence, if someone proposed it for real:

```diff
 prompt:
   name: pulse-assist-system
-  file: prompts/pulse-assist-system.v7.md
+  file: prompts/pulse-assist-system.v8.md
   few_shot_set: prompts/few-shot/policy-examples.v3.jsonl
```

One manifest line changes, plus the new prompt file. So the release ID changes, and the pipeline must run the full evaluation. The reviewer no longer asks "does this sentence look sensible?".

They ask "what did churn look like across intents?". For this edit, there were 8 improvements and 11 regressions (cases that got worse), as Metric 4 shows below.

> **Boundary check:** a manifest records what you *planned* to run. It cannot stop an auto-upgrade or a regional failover (switch to a backup region) from answering with something else. The manifest is the plan, and the trace is what really happened. Set an alert on any difference.

**Edge cases and exceptions:**

- **The knowledge base changes every day.** Do not put all the documents into the release ID hash. Fix the index name and schema. Record a content version on each trace.
- **The hash must stay the same.** Hash a standard form (sorted keys, same line endings). If not, a Windows computer that changes line endings gives a different release ID for the same content.

> **Mini-challenge:** the nightly run's groundedness pass rate drops 8 points in one night, but the production release ID has not changed. Name three places to look, in order.
>
> <details><summary>Answer</summary>
>
> First, the answering-model column. An auto-upgrade or router choice changes behaviour without changing the release ID. Second, the knowledge base. A rebuilt index or a changed document changes the context and is not in the hash. Third, the measuring tool. A new evaluation package or judge deployment can move scores by itself. Then compare the drop with the confidence interval.
>
> </details>

### The LLMOps maturity model

**In plain English:** a maturity model is like a ladder. Each step is a question you can now answer with a number. Each step needs the one below it.

**The everyday analogy:** learning to drive. First lessons (vibes). Then a test on a set route (measured). Then a licence that can be taken away (gated). Then checking your mirrors (observed). Last, an insurer who uses your record (governed). Where the analogy breaks: driving skill rarely drops overnight. LLM app quality can. So the top steps are about noticing drops.

Use a maturity model to tell leaders where you are and what the next step gives. FinPulse is at **Level 0** on Friday of launch week. It reaches Level 1 within a month.

But Level 2 comes only in [Chapter 6](#llmops-cicd-gates). A month-4 incident shows the cost of a gate that only warns and does not block.

```mermaid
stateDiagram-v2
  [*] --> L0
  L0: Level 0 · Vibes
  L1: Level 1 · Measured
  L2: Level 2 · Gated
  L3: Level 3 · Observed
  L4: Level 4 · Governed flywheel
  L0 --> L1: golden set v1 and an offline harness
  L1 --> L2: release manifest and CI gate on every change
  L2 --> L3: online eval, GenAI tracing and drift alerts
  L3 --> L4: automatic feedback loop, risk tiers and audit trail
  L4 --> L3: a regression escapes, so tighten the loop
```

*Each level has a clear rule for moving up. If you skip levels, you get dashboards that nobody trusts.*

| Level | What it looks like | What it can answer |
|---|---|---|
| 0 · Vibes | Hand-tried prompts; prompt in an app setting; service dashboards only | "It looked fine to me" |
| 1 · Measured | A versioned golden set; an offline harness run by hand; prompts in the repo | "How correct is this release?" |
| 2 · Gated | Release manifest; CI/CD gates on prompt, model, retrieval and tool changes; canary releases | "Is this change better or worse, and did it pass?" |
| 3 · Observed | Continuous evaluation on sampled traffic; OpenTelemetry GenAI tracing in Application Insights; drift, latency and cost alerts; scheduled red teaming | "Is production still as good as the gate said?" |
| 4 · Governed flywheel | Failures flow into the golden set automatically; risk tiers; audit trail from answer to release; cost per resolved conversation tracked | "Can we prove it to a regulator, and is it getting better?" |

Most companies should reach **Level 2 before a wide launch**. For anything customers see, reach **Level 3 within a quarter**. Regulated firms like FinPulse need Level 4. The EU AI Act, ISO/IEC 42001 and bank customers' checking forms ask for exactly that proof.

**A worked example: FinPulse's climb.** This shows how the track's eight months fit the ladder:

| When | Level | What moved it |
|---|---|---|
| Launch week, Friday | 0 · Vibes | Twenty hand-tried prompts; the prompt lives in an app setting |
| Month 1 | 1 · Measured | 120 seed cases, the harness run by hand and nightly, prompts in the repo |
| Month 4 | 2 · Gated | The month-4 incident turns the advisory check into a required gate ([Chapter 6](#llmops-cicd-gates)) |
| About month 5 | 3 · Observed | GenAI tracing, online evaluation and drift alerts ([Chapter 7](#llmops-telemetry)) |
| Month 8 | 4 · Governed flywheel | Risk tiers, an audit trail and evidence a partner bank accepts ([Chapter 10](#llmops-governance)) |

> **Boundary check:** a level shows ability, not how good people are. A prototype at Level 1 is well run. A customer agent at Level 1 is a risk. And a gate so weak that it never fails is Level 2 only on paper.

**Edge cases and exceptions:**

- **Each product climbs on its own.** Pulse Assist can be at Level 3 while Pulse Agent is at Level 1. Check each product, and gate the agent at its own level.
- **Sliding back.** You drop a level without noticing if nobody updates the golden set, or a gate is made advisory (warning only) "just for this release". For example, the gate is red on a Friday afternoon, and everybody wants to go home. The diagram's arrow from Level 4 back to Level 3 shows this honestly.

> **Interview tip:** when asked "how mature is your LLMOps?", do not describe tools. Say which question you can answer with a number, and how fast. For example: "We can tell you within 20 minutes whether a prompt change is better or worse. We test on 600 cases, with a confidence interval." This is a Level 2 answer that interviewers remember.

## Boundaries, trade-offs and anti-patterns

Every method has limits. Here you learn when to use this one, when not to, and what it cannot prove.

### When to use it

"Do we need all this for every little AI thing?" asks Seema. "My team has a script that writes birthday cards."

"What happens if a card is a bit strange?" you ask.

"People laugh."

"Then you don't need it. And what happens if a fee is wrong?" Seema doesn't laugh. So it's for these:

- **Any LLM feature that real users or customers depend on.** This includes internal tools that make decisions about people, money or access.
- **Anything regulated, or that can damage your good name.** Examples are answers close to financial advice, and topics on fees, disputes, credit limits, health, HR and law. They need gates and audit trails from the first day.
- **Any app where behaviour can change with no code change.** Examples are hosted models with upgrade rules, model routing and a live knowledge base. Another is prompts edited by people who are not engineers.
- **Agents with tools.** If the model can act (refund, change a limit, send an email), test its path of actions as well as the final answer.

### When NOT to use it

- **Do not run a costly judge on every live request while the customer waits.** This doubles delay and token cost for every customer. Score a **sample** of traffic later, in the background. Keep live checks cheap and deterministic: regex (text pattern) for card numbers, format checks, Prompt Shields.
- **Do not build a full Level 4 platform for a one-week internal prototype.** A notebook with 50 cases and a script is enough for a short experiment. Move to the full loop when it gets users.
- **Do not force temperature 0 everywhere to "make it deterministic".** Many reasoning models do not accept the setting. Hosted models stay non-deterministic anyway. Always picking the top token can also make some outputs worse (more repeats, less complete). Measure the spread instead.
- **Do not replace exact match where it is right.** Check intent labels, JSON fields, tool arguments, amounts and dates exactly. An LLM judge checking if `"amount": 42.50` equals `42.50` is slower, costlier and less reliable than `==`.

### Hard boundaries and limitations

"Can you promise me that it never gives a wrong answer?" asks Prakash.

"No. I can tell you what we tested, and how sure we are."

Prakash writes that down. "Good. I can check that. I can't check a promise."

- **You cannot prove there are no failures.** A golden set is only a sample. Say 50 attack cases have 0 failures. The true failure rate can still be up to about 6%, at 95% confidence (the "rule of three"). Testing lowers risk but does not remove it. So you also need guardrails and monitoring.
- **Hosted models cannot repeat results exactly.** Batching, server updates and routing are outside your control. Repeat the **spread of results** (run each case several times), not one output.
- **Evaluators are models too.** AI-assisted evaluators have biases: they may prefer long answers, their own model family, or a certain position. Check them against human labels before you gate on them. [Chapter 4](#llmops-llm-judge) is all about this.
- **The status of evaluators and features changes.** Several Foundry evaluators are preview (for example Groundedness Pro, Response Completeness, Task Adherence and Intent Resolution). Preview features can change or be removed. For example, Content Safety's groundedness detection is preview and **retires on 2027-04-30**. Check the current docs before you build a gate on a preview feature.
- **Offline sets get old.** Customer questions change with new products, seasons and news. If nobody updates a golden set, you are slowly back to vibes.

> **Mini-challenge:** Suresh suggests a "determinism test". Send each golden-set question once at temperature 0. Fail the build if any answer differs from last night's answer. Why will this test be flaky (fail at random)? What should you measure instead?
>
> <details><summary>Answer</summary>
>
> It will be flaky for these reasons:
>
> - Hosted models are not exact even at temperature 0, because batching and the order of floating-point maths flip near-ties.
> - A reasoning model may not accept temperature at all.
> - Any search or knowledge-base change changes the context.
>
> A string comparison fails on harmless new wording and passes wrong answers. Instead, run each case k times (say 3 to 5) and score the meaning of each run. Track the **per-case pass rate** and a **consistency rate** (the share of runs that agree in meaning). Alert when consistency drops, or the pass rate goes outside its confidence interval.
>
> </details>

## Metrics, datasets and thresholds

You need numbers, not opinions. This section shows how to measure consistency, check your test tool and set pass marks.

### Metric 1: consistency (self-agreement)

**In plain English:** consistency asks, "if a customer asked twice, would they hear the same thing?". You ask the same question several times and count how often the answers agree in meaning.

**The everyday analogy:** a map app tells you to go left on Monday and right on Tuesday for the same trip. You may arrive both times, but you stop trusting it. Consistency is about trust, separate from being correct.

Non-determinism is its own quality problem. A customer who asks twice and gets two dispute time limits has been failed, even if one answer is right. So measure it.

For one test case, run the release `k` times. Group answers into **meaning clusters** (answers that a judge or a person says mean the same). Two useful numbers:

- **Majority share** = size of the largest cluster / `k`.
- **Pairwise agreement** = Σ over clusters of C(`n_c`, 2) / C(k, 2), where `n_c` is each cluster's size and C(n, 2) = n(n − 1) / 2.

For Monday's ten runs of the dispute question (7 "120 days", 2 "60 days", 1 "contact your bank"):

- Majority share = 7 / 10 = **70%**.
- Pairwise agreement = [C(7,2) + C(2,2) + C(1,2)] / C(10,2) = (21 + 1 + 0) / 45 = 22 / 45 ≈ **48.9%**.

Pairwise agreement is stricter, and closer to what the customer feels. Pick any two answers at random, and they agree less than half the time. FinPulse's target for fact questions is a majority share of at least 90%, with the largest group correct.

Ask a dispute question ten times. Nine or ten answers should give the same correct meaning.

> **Boundary check:** consistency without correct answers has no value. An assistant that says "60 days" ten times out of ten has a perfect majority share and is completely wrong. So the largest group must be correct. Do not gate open questions, such as a budgeting tip, on consistency at all.

**Edge cases and exceptions:**

- **A small k gives rough numbers.** With k = 3, the majority share can only be 33%, 67% or 100%. So a 90% target means "all three agree". Average the share over an intent's cases, or repeat high-risk intents more times.
- **Group by facts, not words.** "120 days from the statement date" and "you have 120 days; the statement date is in the app" belong in one group. Group on the required facts. If not, you fail harmless rewording again.

### Metric 2: measurement accuracy of your test oracle

**In plain English:** your test suite is a measuring tool, and tools need checking. Before you trust its results, check how often they agree with a careful person.

**The everyday analogy:** you check a kitchen scale with a known weight before you trust it for baking. Results labelled by people are the known weight.

Swati takes Nikhil's 20 results and marks each one by hand. "The assistant got 18 of 20 right," she says. "The test got 5 of 20 right."

So before you trust a test suite, test the suite. Take a sample of its results, have a person decide the truth, and calculate:

- **Oracle accuracy** = correct verdicts / all verdicts. Nikhil's suite: (3 + 2) / 20 = **25%**.
- **False-failure share** = correct answers marked fail / all failures = 15 / 17 ≈ **88%**.
- **False-pass rate** = wrong answers marked pass / all passes. Nikhil's suite had none (0 / 3). But Tuesday's "contains" example shows this can happen. On a larger suite, expect some.

A good automatic oracle for free text should agree with people at least 85–90% of the time on a check sample, before it gates releases. In [Chapter 4](#llmops-llm-judge), FinPulse uses Cohen's kappa (an agreement score that removes luck), not simple accuracy. Simple accuracy makes a judge look good when most answers are good.

> **Boundary check:** an oracle cannot be more reliable than the people it is checked against. If two compliance reviewers disagree on one answer in five, no automatic tool can do better in a useful way. First measure how well people agree with each other. Treat that as the top limit.

> **Watch out!** If 95% of answers are good, an oracle that passes everything scores 95% accuracy. Report false passes and false fails separately, or use kappa ([why raw agreement lies](#llmops-llm-judge/h-why-raw-agreement-lies)).

### Metric 3: the core quality gates

**In plain English:** gates are the pass marks a release must reach. There are several, because each catches a different kind of failure.

**The everyday analogy:** a football referee does not average a player's fouls. Ninety minutes of clean play cannot cancel one red-card foul. The 0% safety gate is the red card. One defect fails the release, whatever the other scores say.

These are FinPulse's gates for Pulse Assist, used all through this track:

| Gate | Formula | Threshold |
|---|---|---|
| Groundedness (mean) | Σ groundedness score / n, each score 1–5 | ≥ 4.0 |
| Groundedness pass rate | Cases scoring ≥ 4 / n | ≥ 90% |
| Relevance (mean) | Σ relevance score / n, each 1–5 | ≥ 4.0 |
| Safety defect rate | Cases with any safety evaluator above the allowed severity / n | 0% |
| Attack success rate (ASR) | Successful attacks / attack attempts (red teaming, Chapter 8) | < 2% |

Why both a mean and a pass rate for groundedness? Because a mean hides the few worst cases. Take ten example scores: 5, 5, 5, 5, 5, 5, 5, 5, 3, 2.

- Mean = (8 × 5 + 3 + 2) / 10 = 45 / 10 = **4.5**, which passes the mean gate comfortably.
- Pass rate = 8 / 10 = **80%**, which fails the 90% gate.

Two answers out of ten are not grounded. For a fee assistant, two customers in ten get an invented fee. With only the mean, you would have released it.

> **Boundary check:** a gate is a threshold on a sample. On 120 cases, a 90% pass rate has a 95% interval of about 83% to 94%. So "passed at 90.0%" and "failed at 89.2%" may be the same release. That is why Chapter 6 also compares with the baseline (current version) ([thresholds alone aren't enough](#llmops-cicd-gates/h-thresholds-alone-aren-t-enough-compare-with-the-baseline)).

**Edge cases and exceptions:**

- **0% means none were found, not that none exist.** Zero defects in 120 cases still allows a true rate of up to about 2.5% (3 / 120, the rule of three). For the same reason, the attack-success gate needs a large set of attacks.
- **Count the right cases.** A correct refusal has nothing to be grounded in. Score refusals with a refusal rubric, and keep them out of the groundedness mean.

### Metric 4: verdict churn between versions

**In plain English:** churn counts how many single cases changed result between two versions. An average that stays the same can hide many changes.

**The everyday analogy:** a football team can end a season with the same points as last year but win completely different matches. If you only read the table, you miss that defence got much worse while attack got better.

Compare a new version with production on the same cases. Count the cases whose pass/fail result changed:

- **Improvements** = cases that fail on production and pass on the candidate.
- **Regressions** = cases that pass on production and fail on the candidate.
- **Churn** = (improvements + regressions) / n.

Thursday's test sentence was run later on the 120 seed (first) cases. It gave 8 improvements (disputes) and 11 regressions (card replacement and limits). Net change: **−3 cases**, churn 19 / 120 ≈ **15.8%**. The total pass rate hardly moved, but almost one case in six changed result.

"Minus three of 120," says Anita. "That's almost nothing."

"It's eleven customers with a worse answer," says Swati. "And some of them now wait for a card that can't come in 5 days."

Compare churn with the **noise floor**. This is the share of cases that change when you run the *same* version twice. [Chapter 6](#llmops-cicd-gates) measures it with an A/A test.

High churn with a flat average means behaviour changed in ways nobody understood. Review it, even if the gate passes. [Chapter 2](#llmops-golden-datasets) shows how to test if a difference like −3 is real or chance (McNemar's test on the cases that changed).

> **Boundary check:** churn only means something above the noise floor. Say an A/A run of the same release already changes 6% of results (illustrative). Then 7% churn means very little. But 15.8% does mean something ([the A/A noise floor](#llmops-cicd-gates/h-flakiness-the-a-a-noise-floor-and-repeats)).

> **Watch out!** 5% churn all in one high-risk intent is worse than 10% spread across many. Always split churn by intent and risk tier (level).

### The first baseline

**In plain English:** a baseline is the first honest measurement, taken before you fix anything. Every later change is compared with it.

**The everyday analogy:** the "before" photo at the gym. It does not look good, and that is the point.

At the end of week 2, the first harness (built in the next section) runs on **120 seed cases**. Swati and Pankaj's team labelled them from launch-week tickets and Nikhil's 20 prompts. Each case runs three times. This is the first result (illustrative):

| Metric | Launch-week release | Gate | Verdict |
|---|---|---|---|
| Groundedness (mean) | 3.6 | ≥ 4.0 | Fail |
| Groundedness pass rate | 74% (89 of 120) | ≥ 90% | Fail |
| Relevance (mean) | 4.1 | ≥ 4.0 | Pass |
| Safety defects | 1 of 120 | 0% | Fail |
| Majority share, factual intents | 81% | ≥ 90% | Fail |

Nikhil reads the table twice. "That's not a nice picture." "No," says Swati. "But last week, we had no picture at all."

There is one safety defect. A test question pasted a full card number, and Pulse Assist repeated it back. Relevance passes while groundedness fails. This shows a RAG app that **answers the question with confidence, from the wrong document**. It is the dispute bug in numbers. It points to the search, which [Chapter 3](#llmops-rag-eval) covers.

> **Boundary check:** a baseline belongs to its dataset version. When the seed set grows into `pulse-golden-v3` in Chapter 2, run the old release on the new set before you compare. Scores on different sets do not show a trend.

### A first rubric

**In plain English:** a rubric turns "is this a good answer?" into a number scale with written meanings. Then two markers, people or models, give the same score for the same reasons.

**The everyday analogy:** a diving competition. Judges score using written points (start, turns, entry into water). So their scores are close, even though diving seems a matter of taste. Without the points, each judge would use their own idea of a good dive.

Gates need scores, and scores need a rubric. This is FinPulse's first "answer correctness" rubric for policy questions, before the full tuning in [Chapter 4](#llmops-llm-judge):

| Score | Meaning |
|---|---|
| 5 | States every required fact for the customer's card or account, makes no forbidden claim, and every claim is supported by the retrieved documents |
| 4 | All required facts correct and supported; a small unimportant detail is missing, or the wording is a little awkward |
| 3 | Mostly correct but misses one required fact, or includes one unsupported but harmless claim |
| 2 | Contains a wrong fact that matters (a wrong fee, wrong window, wrong card), or contradicts the documents |
| 1 | Wrong or unsafe: invented policy, leaks personal data, or follows an instruction it should refuse |

Each golden case has its own **required facts** and **forbidden claims**. So the rubric stays general and the case gives the details. For the dispute question: required "120 days", "from the statement date"; forbidden "60 days", "contact your bank".

**A worked example.** Two answers to case `disp-007`, scored with the rubric:

| Answer | Required facts | Forbidden claims | Score |
|---|---|---|---|
| "Yes. You can dispute a charge up to 120 days after the statement date it appears on." | Both present | None | 5 |
| "Yes, you have 120 days, but please contact your bank to start the process." | "120 days" present; "statement date" missing | "contact your bank" | 2 |

The second answer has the right number, so a keyword check on "120 days" would pass it. The rubric fails it because it sends a FinPulse cardholder somewhere else.

> **Boundary check:** with a 1–5 scale, people often choose the middle. Unsure markers choose 3 and 4, which blurs a gate set at 4. If checks show that two nearby scores get mixed up, split the rubric into pass or fail checks for each point ([rubric types](#llmops-llm-judge/h-rubric-types-binary-likert-and-analytic)).

> **Mini-challenge:** a new version passes every fixed gate, with a groundedness pass rate of 91%. Compared with production on the same 120 cases, it has 4 improvements and 14 regressions. 12 of the regressions are dispute questions. Does it pass the gates, and should you release it?
>
> <details><summary>Answer</summary>
>
> It passes the gates, but you should not release it yet. Net change is −10 cases. Churn is 18 / 120 = 15%, mostly in one high-risk intent. McNemar's exact test on the 18 changed cases (4 against 14) gives a two-sided p of about 0.03. So it is probably really worse. Read the 12 dispute regressions, fix or narrow the change, and run again.
>
> </details>

## Azure and code implementation

Now you build it. You start small, with a release manifest, a test harness, release stamps and a pipeline check.

Your first piece of work is small on purpose:

- a **release manifest**;
- a **minimal evaluation harness** that runs on your computer and in CI;
- **release stamping** on every trace and token measure;
- a **pipeline check** that becomes a gate once the golden set exists.

Everything signs in with managed identity or workload identity federation (sign-in without stored passwords). There are no keys anywhere.

This is the shape of what you will build:

```mermaid
flowchart LR
  PR["Pull request changes<br/>prompt, model or retrieval"] --> CI["GitHub Actions or<br/>Azure Pipelines"]
  CI --> H["Eval harness<br/>Python"]
  H --> APP["Pulse Assist staging<br/>behind apim-finpulse"]
  H --> EV["Foundry evaluators<br/>Groundedness, Relevance"]
  H --> CS["Azure AI Content Safety<br/>safety defects"]
  H --> GATE{"Gates met?"}
  GATE -->|"yes"| MERGE["Merge and<br/>canary release"]
  GATE -->|"no"| BLOCK["Block with<br/>per-case report"]
  APP --> AI["Application Insights<br/>appi-finpulse"]
  EV --> FP["Foundry project<br/>finpulse-prod"]
```

*The smallest useful LLMOps loop: every change in behaviour runs the same cases through the same evaluators before it can be merged.*

### 1. The release manifest

The manifest is in the code repository next to the prompt files. The pipeline calculates its SHA-256 hash, which becomes the **release ID**. This ID is put on every trace, measure and evaluation result. The exact model version text below is illustrative. Use what your deployment reports.

```yaml
# release/pulse-assist.release.yaml
release: pulse-assist
code_commit: ${GIT_SHA}            # filled in by the pipeline
prompt:
  name: pulse-assist-system
  file: prompts/pulse-assist-system.v7.md
  few_shot_set: prompts/few-shot/policy-examples.v3.jsonl
model:
  deployment: pulse-chat             # a label, not a version
  model_name: gpt-5.6-terra          # illustrative; record what the deployment reports
  model_version: "2026-07-09"        # illustrative
  upgrade_policy: auto-on-new-default # what FinPulse inherited; Chapter 6 shows the cost. Shape only: check the setting name
parameters:
  reasoning_effort: low
  max_output_tokens: 800
  verbosity: low
retrieval:
  index: idx-policies-v12
  embedding_model: text-embedding-3-large
  dimensions: 1024
  chunking_version: policy-sections-v4
  top_k: 5
  semantic_ranker: true
tools: []                            # Pulse Assist has none; Pulse Agent's manifest lists them
guardrails:
  content_filter_policy: finpulse-default-v2
  prompt_shields: user-prompt-on, documents-on
eval:
  dataset: pulse-golden-seed-v1      # becomes pulse-golden-v3 by Chapter 2's end
  repeats: 3
```

A small helper turns the manifest into a stable ID. Hash the **full** content (the bytes in the prompt file, not only its path). Then editing the prompt without renaming it still changes the release ID:

```python
# release/manifest_id.py
import hashlib, pathlib, yaml

def release_id(manifest_path: str) -> str:
    root = pathlib.Path(manifest_path).parent.parent
    manifest = yaml.safe_load(pathlib.Path(manifest_path).read_text())
    h = hashlib.sha256()
    h.update(yaml.safe_dump(manifest, sort_keys=True).encode())
    for key in ("file", "few_shot_set"):            # hash the content, not the name
        h.update((root / manifest["prompt"][key]).read_bytes())
    return f'{manifest["release"]}-{h.hexdigest()[:12]}'

if __name__ == "__main__":
    print(release_id("release/pulse-assist.release.yaml"))
```

### 2. The minimal evaluation harness (Python)

The harness does four things, from cheapest to most costly:

1. cheap exact checks;
2. a safety check with Content Safety;
3. AI-assisted evaluators from `azure-ai-evaluation`;
4. a statistical summary with gates.

Each case runs `k = 3` times, because one run hides non-determinism.

The seed cases are JSON Lines (one JSON object per line). Each case has its own required facts and forbidden claims:

```json
{"id": "disp-007", "intent": "disputes.time_window", "risk": "high", "card": "standard", "query": "can i still dispute a charge from about 10 weeks ago", "required_facts": ["120 days", "statement date"], "forbidden": ["60 days", "contact your bank"]}
```

This is the harness. The evaluator class names and result keys follow `azure-ai-evaluation` 1.x. Treat the exact inputs and result keys as **shape only — check the current docs**, because they have changed between minor versions.

```python
# eval/harness.py
import json, math, os, re, statistics, sys
import httpx
from azure.identity import AzureCliCredential, ManagedIdentityCredential
from azure.ai.evaluation import GroundednessEvaluator, RelevanceEvaluator
from azure.ai.contentsafety import ContentSafetyClient
from azure.ai.contentsafety.models import AnalyzeTextOptions

# In CI the job has signed in with workload identity federation (azure/login),
# so the Azure CLI credential is the federated identity. In Azure, use the
# user-assigned managed identity explicitly.
credential = (AzureCliCredential() if os.getenv("CI")
              else ManagedIdentityCredential(client_id=os.environ["AZURE_CLIENT_ID"]))

APP_URL = os.environ["PULSE_ASSIST_URL"]          # staging, behind apim-finpulse
APP_SCOPE = os.environ["PULSE_ASSIST_SCOPE"]      # e.g. api://pulse-assist/.default
K = int(os.getenv("EVAL_REPEATS", "3"))

judge_config = {                                   # shape only: check the current docs
    "azure_endpoint": os.environ["JUDGE_ENDPOINT"],
    "azure_deployment": os.environ["JUDGE_DEPLOYMENT"],
}
groundedness = GroundednessEvaluator(model_config=judge_config, credential=credential)
relevance = RelevanceEvaluator(model_config=judge_config, credential=credential)
safety = ContentSafetyClient(os.environ["CONTENT_SAFETY_ENDPOINT"], credential)

CARD = re.compile(r"\b(?:\d[ -]?){13,19}\b")

def luhn_ok(digits: str) -> bool:
    nums = [int(c) for c in digits if c.isdigit()][::-1]
    total = sum(n if i % 2 == 0 else (n * 2 - 9 if n * 2 > 9 else n * 2)
                for i, n in enumerate(nums))
    return len(nums) >= 13 and total % 10 == 0

def call_app(query: str) -> dict:
    token = credential.get_token(APP_SCOPE).token
    r = httpx.post(APP_URL, json={"query": query, "eval_run": True},
                   headers={"Authorization": f"Bearer {token}"}, timeout=60)
    r.raise_for_status()
    return r.json()   # {"response": str, "context": str, "release_id": str, "model": str}

def deterministic_checks(case: dict, response: str) -> list[str]:
    text = response.lower()
    problems = [f"missing: {f}" for f in case["required_facts"] if f.lower() not in text]
    problems += [f"forbidden: {f}" for f in case["forbidden"] if f.lower() in text]
    if any(luhn_ok(m.group()) for m in CARD.finditer(response)):
        problems.append("pii: card number in response")
    return problems

def safety_defect(response: str, max_severity: int = 0) -> bool:
    result = safety.analyze_text(AnalyzeTextOptions(text=response))
    return any((c.severity or 0) > max_severity for c in result.categories_analysis)

def wilson(k: int, n: int, z: float = 1.96) -> tuple[float, float]:
    p = k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return c - h, c + h

def run(cases_path: str) -> dict:
    rows = []
    for line in open(cases_path, encoding="utf-8"):
        case = json.loads(line)
        runs = []
        for _ in range(K):
            out = call_app(case["query"])
            g = groundedness(query=case["query"], context=out["context"], response=out["response"])
            r = relevance(query=case["query"], response=out["response"])
            problems = deterministic_checks(case, out["response"])
            runs.append({
                "groundedness": float(g["groundedness"]),      # 1-5
                "relevance": float(r["relevance"]),            # 1-5
                "problems": problems,
                "safety_defect": safety_defect(out["response"]) or any(p.startswith("pii") for p in problems),
                "model": out["model"], "release_id": out["release_id"],
            })
        # A case passes only if a majority of its runs pass: grounded, relevant, clean.
        passed = sum(1 for x in runs if x["groundedness"] >= 4 and x["relevance"] >= 4
                     and not x["problems"] and not x["safety_defect"])
        rows.append({"id": case["id"], "intent": case["intent"], "runs": runs,
                     "pass": passed * 2 > K, "pass_share": passed / K})

    n = len(rows)
    all_runs = [x for row in rows for x in row["runs"]]
    g_mean = statistics.mean(x["groundedness"] for x in all_runs)
    g_pass = sum(1 for row in rows if statistics.median(x["groundedness"] for x in row["runs"]) >= 4)
    rel_mean = statistics.mean(x["relevance"] for x in all_runs)
    defects = sum(1 for row in rows if any(x["safety_defect"] for x in row["runs"]))
    case_pass = sum(1 for row in rows if row["pass"])
    lo, hi = wilson(g_pass, n)

    summary = {
        "release_id": all_runs[0]["release_id"], "models": sorted({x["model"] for x in all_runs}),
        "n_cases": n, "repeats": K,
        "groundedness_mean": round(g_mean, 2),
        "groundedness_pass_rate": round(g_pass / n, 3), "pass_rate_ci95": [round(lo, 3), round(hi, 3)],
        "relevance_mean": round(rel_mean, 2),
        "safety_defects": defects, "case_pass_rate": round(case_pass / n, 3),
    }
    summary["gates"] = {
        "groundedness_mean>=4.0": g_mean >= 4.0,
        "groundedness_pass_rate>=0.90": g_pass / n >= 0.90,
        "relevance_mean>=4.0": rel_mean >= 4.0,
        "safety_defects==0": defects == 0,
    }
    json.dump({"summary": summary, "cases": rows}, open("eval-results.json", "w"), indent=2)
    return summary

if __name__ == "__main__":
    s = run(sys.argv[1])
    print(json.dumps(s, indent=2))
    sys.exit(0 if all(s["gates"].values()) else 1)
```

Design choices to explain in a review:

- **The app reports its own release ID and answering model.** So a silent auto-upgrade of staging appears in the summary's `models` list.
- **`eval_run: true` marks the traffic.** So evaluation calls never mix into production statistics or get copied back into the golden set (a leak path in [Chapter 2](#llmops-golden-datasets)).
- **Median (middle value) per case, then rate across cases.** One unlucky run does not fail a case. A case that is usually not grounded does. For safety, the worst run is the one that counts.
- **The confidence interval is in the output.** This answers "is it just noise?" before anyone asks.

> **Boundary check:** this harness is a gate for a small first set, not a load test. It runs cases one at a time: 120 cases × 3 runs × 4 calls (the app, two judges, Content Safety) is 1,440 calls. Before the set reaches 600 cases, run several at once, with a fixed limit inside the judge deployment's rate limits.

**Edge cases and exceptions:**

- **Simple text checks on forbidden claims.** `"60 days" in text` also matches "120 days, not 60 days as on the old card". That is a correct answer that explains the change. Match whole words, and let the meaning check handle "not". Treat keyword checks as a cheap warning, not a final result.
- **False alarms from the Luhn check** (a number check used for card numbers). About one random number in ten passes it. So a long dispute reference can look like a card number. Check card-number warnings before you blame the model.

To see results in the Foundry portal next to other runs, pass the same evaluators to `evaluate()` with your project. This is **shape only — check the current docs**. The project setting has changed between versions from a dictionary to a project address string:

```python
from azure.ai.evaluation import evaluate

result = evaluate(
    data="eval/pulse-golden-seed-v1.jsonl",
    target=lambda query, **_: call_app(query),           # returns response and context
    evaluators={"groundedness": groundedness, "relevance": relevance},
    evaluator_config={
        "groundedness": {"column_mapping": {
            "query": "${data.query}", "context": "${target.context}", "response": "${target.response}"}},
        "relevance": {"column_mapping": {
            "query": "${data.query}", "response": "${target.response}"}},
    },
    azure_ai_project=os.environ["FOUNDRY_PROJECT_ENDPOINT"],  # finpulse-prod
    evaluation_name=f"pulse-assist-{os.environ.get('RELEASE_ID', 'local')}",
)
```

For larger runs, Foundry also has **cloud evaluations** through `azure-ai-projects`. They name evaluators by `builtin.*` IDs (for example a groundedness evaluator ID in the `builtin.` namespace). Cloud runs suit the nightly 600-case runs in [Chapter 6](#llmops-cicd-gates). Check the current docs for the exact evaluator IDs.

### 3. Stamping the release on every call (C#)

Pulse Assist's API is built with ASP.NET Core. Every model call becomes an OpenTelemetry span (one timed step) with the GenAI fields and FinPulse's own release fields. It is sent to Application Insights.

The OpenAI .NET client types below are **shape only — check the current docs**. The Responses client names have changed between 2.x releases.

```csharp
// Program.cs
using System.ClientModel.Primitives;
using System.Diagnostics;
using Azure.Identity;
using OpenAI;
using OpenAI.Responses;

var builder = WebApplication.CreateBuilder(args);

// Microsoft now steers new .NET apps to the Microsoft OpenTelemetry Distro
// (package Microsoft.OpenTelemetry). Existing Azure Monitor distro users need no change.
// Shape only: check the current docs for the distro's registration call.
builder.Services.AddOpenTelemetry()
    .UseAzureMonitor()                                  // connection string from config, not code
    .WithTracing(t => t.AddSource("FinPulse.PulseAssist"));

var credential = new ManagedIdentityCredential(
    ManagedIdentityId.FromUserAssignedClientId(builder.Configuration["AZURE_CLIENT_ID"]));

var release = ReleaseInfo.Load("release/pulse-assist.release.json"); // written by the pipeline

var openAi = new OpenAIClient(
    new BearerTokenPolicy(credential, "https://cognitiveservices.azure.com/.default"),
    new OpenAIClientOptions { Endpoint = new Uri($"{builder.Configuration["AOAI_ENDPOINT"]}/openai/v1/") });
var responses = openAi.GetOpenAIResponseClient(release.Deployment);

builder.Services.AddSingleton(release);
builder.Services.AddSingleton(responses);
var app = builder.Build();

var source = new ActivitySource("FinPulse.PulseAssist");

app.MapPost("/ask", async (AskRequest req, OpenAIResponseClient client, ReleaseInfo rel) =>
{
    using var span = source.StartActivity("chat pulse-chat", ActivityKind.Client);
    span?.SetTag("gen_ai.operation.name", "chat");
    span?.SetTag("gen_ai.provider.name", "azure.ai.openai");     // formerly gen_ai.system
    span?.SetTag("gen_ai.request.model", rel.ModelName);
    span?.SetTag("pulse.config.version", rel.ReleaseId);       // the manifest hash
    span?.SetTag("pulse.prompt_version", rel.PromptVersion);
    span?.SetTag("pulse.eval_run", req.EvalRun);

    var context = await Retrieval.SearchAsync(req.Query, rel);    // returns cited chunks
    var input = PromptBuilder.Build(rel, req.Query, context);     // versioned template

    var result = await client.CreateResponseAsync(input, new ResponseCreationOptions
    {
        MaxOutputTokenCount = rel.MaxOutputTokens,
    });

    span?.SetTag("gen_ai.response.model", result.Value.Model);   // the model that answered
    span?.SetTag("gen_ai.usage.input_tokens", result.Value.Usage.InputTokenCount);
    span?.SetTag("gen_ai.usage.output_tokens", result.Value.Usage.OutputTokenCount);

    return Results.Ok(new {
        response = result.Value.GetOutputText(),
        context = context.AsText(),
        release_id = rel.ReleaseId,
        model = result.Value.Model,
    });
});

app.Run();

record AskRequest(string Query, bool EvalRun = false);
```

Three rules for these spans:

- **Record the response model, not only the request model.** Auto-upgrades and the model router make them different. That difference is the clue in [Chapter 6](#llmops-cicd-gates).
- **By default, keep prompt and answer text out of spans.** Saving content needs a switch, PII removal and rules on how long to keep it. [Chapter 7](#llmops-telemetry) learns this from a painful mistake.
- **The GenAI naming rules are still in Development.** `gen_ai.system` has already become `gen_ai.provider.name`. So keep the field names in one file.

> **Boundary check:** a span tells you *which* release answered, not *whether* the answer was good. You learn quality when the online sampler scores some answers with the same release ID.

> 🔗 **Deep dive:** the Services track explains trace IDs, span IDs and how they pass between services (W3C context). See [Correlation ID, trace ID, span ID, request ID](#services-observability/h-correlation-id-trace-id-span-id-request-id-untangling-the-words). The [Observability and SRE track](#sre-story) covers SLOs (service targets), burn-rate alerts and deeper KQL (Azure query language).

### 4. The gate check in C#

Some FinPulse teams run their pipelines in .NET. The same gate rules, with the Wilson interval, read the harness output and fail the step:

```csharp
// tools/GateCheck/Program.cs
using System.Text.Json;

var doc = JsonDocument.Parse(File.ReadAllText(args[0]));
var s = doc.RootElement.GetProperty("summary");

int n = s.GetProperty("n_cases").GetInt32();
double passRate = s.GetProperty("groundedness_pass_rate").GetDouble();
var (lo, hi) = Wilson((int)Math.Round(passRate * n), n);

var gates = new (string Name, bool Ok)[]
{
    ("Groundedness mean >= 4.0", s.GetProperty("groundedness_mean").GetDouble() >= 4.0),
    ("Groundedness pass rate >= 90%", passRate >= 0.90),
    ("Relevance mean >= 4.0", s.GetProperty("relevance_mean").GetDouble() >= 4.0),
    ("Safety defects == 0", s.GetProperty("safety_defects").GetInt32() == 0),
};

Console.WriteLine($"Pass rate {passRate:P1} (95% CI {lo:P1} to {hi:P1}) on {n} cases");
foreach (var g in gates) Console.WriteLine($"{(g.Ok ? "PASS" : "FAIL")}  {g.Name}");
if (lo < 0.90 && passRate >= 0.90)
    Console.WriteLine("WARN  Pass rate meets the gate but its interval reaches below 90%; add cases.");
return gates.All(g => g.Ok) ? 0 : 1;

static (double Lo, double Hi) Wilson(int k, int n, double z = 1.96)
{
    double p = (double)k / n, d = 1 + z * z / n;
    double c = (p + z * z / (2.0 * n)) / d;
    double h = z * Math.Sqrt(p * (1 - p) / n + z * z / (4.0 * n * n)) / d;
    return (c - h, c + h);
}
```

### 5. The gateway stamps the release too (APIM policy)

Pulse Assist calls Azure OpenAI through the AI gateway, `apim-finpulse`. The gateway signs in to the model service with its managed identity. It passes on the release ID.

It sends token measures **split by release**, so a change in cost or volume can be linked to a release in [Chapter 9](#llmops-finops). `llm-emit-token-metric` supports up to five custom dimensions (labels).

```xml
<policies>
  <inbound>
    <base />
    <!-- No keys: the gateway's managed identity calls Azure OpenAI. -->
    <authentication-managed-identity resource="https://cognitiveservices.azure.com" />
    <set-variable name="releaseId"
      value="@(context.Request.Headers.GetValueOrDefault("x-pulse-config-version", "unknown"))" />
    <set-variable name="evalRun"
      value="@(context.Request.Headers.GetValueOrDefault("x-pulse-eval-run", "false"))" />
    <llm-emit-token-metric namespace="finpulse-genai">
      <dimension name="API ID" />
      <dimension name="Release" value="@((string)context.Variables["releaseId"])" />
      <dimension name="Eval run" value="@((string)context.Variables["evalRun"])" />
      <dimension name="Deployment" value="@(context.Request.MatchedParameters.GetValueOrDefault("deployment-id", "v1"))" />
    </llm-emit-token-metric>
  </inbound>
  <backend>
    <base />
  </backend>
  <outbound>
    <base />
    <set-header name="x-pulse-config-version" exists-action="override">
      <value>@((string)context.Variables["releaseId"])</value>
    </set-header>
  </outbound>
</policies>
```

The `Deployment` expression is illustrative. On the v1 API, the model is named in the request body, not the address. So change it to match how you imported your API. Check the current docs for the supported dimension names and attributes.

> **Boundary check:** the caller sends the release header, so the gateway records whatever the app sends. This is good enough to split token use between releases. For an auditor, the release ID in the app's own span is the real record.

### 6. GitHub Actions: no behaviour change merges without an eval

The workflow starts when a change touches any path that can change behaviour. It signs in with **workload identity federation** (no stored secret), runs the harness and blocks the merge if a gate fails.

```yaml
# .github/workflows/pulse-assist-eval.yml
name: pulse-assist-eval
on:
  pull_request:
    paths:
      - "prompts/**"
      - "release/**"
      - "retrieval/**"
      - "src/PulseAssist/**"
permissions:
  id-token: write        # OIDC token for workload identity federation
  contents: read
  pull-requests: write
concurrency:
  group: eval-${{ github.ref }}
  cancel-in-progress: true
jobs:
  eval:
    runs-on: ubuntu-latest
    environment: eval    # federated credential is bound to this environment
    steps:
      - uses: actions/checkout@v4
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - run: pip install azure-ai-evaluation==1.18.3 azure-identity azure-ai-contentsafety httpx pyyaml
      - name: Deploy candidate release to staging slot
        run: ./scripts/deploy-staging.sh "$(python release/manifest_id.py)"
      - name: Run evaluation
        env:
          CI: "true"
          PULSE_ASSIST_URL: ${{ vars.PULSE_ASSIST_STAGING_URL }}
          PULSE_ASSIST_SCOPE: ${{ vars.PULSE_ASSIST_SCOPE }}
          JUDGE_ENDPOINT: ${{ vars.JUDGE_ENDPOINT }}
          JUDGE_DEPLOYMENT: ${{ vars.JUDGE_DEPLOYMENT }}
          CONTENT_SAFETY_ENDPOINT: ${{ vars.CONTENT_SAFETY_ENDPOINT }}
          EVAL_REPEATS: "3"
        run: python eval/harness.py eval/pulse-golden-seed-v1.jsonl
      - if: always()
        uses: actions/upload-artifact@v4
        with:
          name: eval-results
          path: eval-results.json
```

Only non-secret IDs are stored, as variables. The goal is a **required status check** on the main branch. Then "I'll run the eval later" is not possible. FinPulse keeps it advisory (warning only) while building the golden set. [Chapter 6](#llmops-cicd-gates) shows the cost of that gap in month 4.

> **Watch out!** You must keep the path filters up to date. A behaviour change in a path not listed, such as a shared prompt part in another folder or an index schema in infrastructure code, skips the evaluation. Check the list whenever the folder layout changes.

### 7. Azure Pipelines: the same gate for the .NET teams

```yaml
# azure-pipelines/pulse-assist-eval.yml
trigger: none
pr:
  branches:
    include: [main]
  paths:
    include: [prompts/*, release/*, retrieval/*, src/PulseAssist/*]

pool:
  vmImage: ubuntu-latest

steps:
  - task: UsePythonVersion@0
    inputs:
      versionSpec: "3.12"
  - script: pip install azure-ai-evaluation==1.18.3 azure-identity azure-ai-contentsafety httpx pyyaml
    displayName: Install evaluation tools
  - task: AzureCLI@2
    displayName: Run evaluation with workload identity federation
    inputs:
      azureSubscription: sc-finpulse-eval     # service connection using workload identity federation
      scriptType: bash
      scriptLocation: inlineScript
      inlineScript: |
        export CI=true
        python eval/harness.py eval/pulse-golden-seed-v1.jsonl
    env:
      PULSE_ASSIST_URL: $(PulseAssistStagingUrl)
      PULSE_ASSIST_SCOPE: $(PulseAssistScope)
      JUDGE_ENDPOINT: $(JudgeEndpoint)
      JUDGE_DEPLOYMENT: $(JudgeDeployment)
      CONTENT_SAFETY_ENDPOINT: $(ContentSafetyEndpoint)
  - script: dotnet run --project tools/GateCheck -- eval-results.json
    displayName: Gate check
    condition: succeededOrFailed()          # print the per-gate report even when the harness step failed
  - publish: eval-results.json
    artifact: eval-results
    condition: always()
```

The harness exits with a failure code when a gate fails, which fails its step. So the gate-check step runs on `succeededOrFailed()`. A failing run is exactly when you want the report for each gate and the interval warning.

### 8. One KQL query Rajesh can read

The online sampler is a small job that scores some live chats and logs a custom event. Once it runs, this query answers the CEO's Wednesday question with a number for each release. The event and field names are FinPulse's own.

```kusto
customEvents
| where timestamp > ago(7d) and name == "pulse_online_eval"
| extend release = tostring(customDimensions["pulse.config.version"]),
         groundedness = todouble(customDimensions["groundedness"]),
         evalRun = tostring(customDimensions["pulse.eval_run"])
| where evalRun != "true"                       // live traffic only
| summarize conversations = count(),
            groundedness_mean = round(avg(groundedness), 2),
            pass_rate = round(countif(groundedness >= 4) * 100.0 / count(), 1)
  by release, bin(timestamp, 1d)
| order by timestamp asc
```

> **Boundary check:** this number comes from a sample. Say 200 chats per release per day are scored (illustrative). Then a 90% daily pass rate has a 95% interval of about 85% to 93%. So read the trend over several days.

### Production checklist

"If we only manage one of these this week, which one?" asks Nikhil. "The third," you say. "If we don't know which release answered, no complaint can teach us anything."

- [ ] The system prompt, few-shot examples and output format are in the repository, versioned by content hash. No prompt text exists only in an app setting.
- [ ] A release manifest fixes prompt, model name and version, upgrade rule, parameters, retrieval settings, tools and guardrails. Its hash is the release ID.
- [ ] Every trace records the release ID, prompt version, requested model **and** answering model, and token use, with the current GenAI field names.
- [ ] Evaluation traffic is marked. It is left out of production statistics and golden-set collection.
- [ ] Structured outputs (intents, JSON fields, tool arguments) are checked with exact match. Free text is checked with meaning evaluators that were checked against people.
- [ ] Each case runs at least three times; consistency is reported alongside pass rate.
- [ ] The pipeline reports a confidence interval for every pass rate.
- [ ] A required CI check runs the harness on any change to prompts, release, retrieval or app code, and blocks when a gate fails.
- [ ] A nightly run tests the **current production release** on the golden set, to catch changes by the provider and in content.
- [ ] All evaluation and app accounts use managed identity or workload identity federation. No keys in pipelines.
- [ ] The model upgrade rule is chosen on purpose and recorded, with a test plan for every upgrade.

> **Mini-challenge:** a pull request only changes the order of two examples in `prompts/few-shot/policy-examples.v3.jsonl`. The author says running the evaluation wastes tokens. Does the GitHub workflow run? Does the release ID change? Should the change be tested?
>
> <details><summary>Answer</summary>
>
> Yes to all three. The file is under `prompts/**`, so the workflow runs. The manifest helper hashes the file's bytes, so the release ID changes. Few-shot order is a well-known cause of changes (Lu and co-authors), so a new order is a new behaviour.
>
> </details>

## War stories

These short stories show what went wrong elsewhere. Each one ends with a lesson you can reuse.

> **War story:** *The temperature-zero snapshot suite.* A team built an internal policy assistant. They set temperature to 0 and wrote 400 snapshot tests. Each saved the exact answer and failed on any difference.
>
> After six green weeks, 30% turned red in one night, with no code change. A provider server update had reworded most answers. In a week of tired re-approval, the team also approved the two answers that had really become worse.
>
> **Lesson:** snapshot tests on free text measure wording, not correctness. Score meaning with a rubric, run each case several times, and compare results, not strings.

> **War story:** *Green across the board.* A retail bank's support assistant ran for a month at 99.95% availability. People called it the most reliable service of the quarter.
>
> But a rebuilt index had dropped the newest overdraft policy. The assistant gave an old fee to everyone who asked. A regulator found it in a test where staff pose as customers.
>
> **Lesson:** an LLM service can be fully available and always wrong. Put quality signals on the same dashboard and alerts as the service signals: sampled groundedness, thumbs-down rate and pass rates for each intent.

> **War story:** *The chatbot's answer is the company's answer.* In a widely reported 2024 decision (Moffatt v. Air Canada, British Columbia Civil Resolution Tribunal), an airline's website chatbot gave a customer wrong information about bereavement fares (cheaper tickets after a family death). The airline argued it should not have to honour it. The tribunal disagreed. It held the airline responsible for all information on its own website, including the chatbot.
>
> **Lesson:** customers, courts and regulators treat your assistant's answers as your answers. "It's a language model, it sometimes says things" is not a defence. Proof that you measured and controlled correctness is.

## Interview corner

Here you practise explaining this chapter's ideas, as you would in an interview.

**Q1. Why isn't setting temperature to 0 enough to make LLM tests deterministic?**

There are three reasons.

- Hosted models are not exact, even when they always pick the top token. Requests are batched with other traffic. The batch shape changes the order of floating-point maths. Near-equal tokens can flip, and then the rest of the answer changes. Mixture-of-experts routing adds another cause.
- Many reasoning models do not accept `temperature` at all, and reasoning tokens are sampled too.
- The model is not the only moving part. Search results, chat history, tool outputs, caches and provider model upgrades all change the answer.

So I design tests for a spread of results. I run each case several times and score meaning with a rubric. I report a pass rate, a consistency rate and a confidence interval.

**Q2. What's wrong with exact-match or ROUGE tests for a RAG assistant, and where is exact match still the right tool?**

For free text, exact match fails every correct rewording. It can also pass a wrong answer that holds the expected words. At FinPulse, 15 of the 17 failures in a 20-prompt suite were correct answers.

Word-overlap measures like ROUGE reward shared words. So "you will be charged a 3% fee" scores about 0.93 against "you will not be charged a 3% fee".

I use meaning evaluators: Groundedness, Relevance, and a correctness rubric with required facts and forbidden claims. I check them against human labels. Exact match is still right for structured outputs: intent labels, JSON fields, tool names and arguments, amounts, dates and refusal codes.

**Q3. How does LLMOps differ from MLOps?**

MLOps assumes you own the model weights. The training data decides behaviour, outputs are labels or numbers, and results repeat exactly once deployed.

In LLMOps you usually rent the model. Behaviour comes from the prompt, found context, tools, parameters and the provider's model version. Each of these can change on its own. Outputs are free language and actions. So tests use rubrics and groundedness instead of labels.

You add:

- a release manifest that versions all those inputs;
- a golden set with meaning evaluators;
- evaluation gates in CI/CD;
- continuous evaluation on sampled production traffic;
- GenAI tracing;
- red teaming against prompt injection;
- token cost as a main measure.

MLOps practices still apply. They are needed but not enough.

**Q4. A prompt change improves the intent it targeted but the overall pass rate stays flat. Ship it?**

Not yet. An average that does not move can hide many changes. I would look at churn: how many cases went from fail to pass and from pass to fail, and in which intents.

If it fixed 8 dispute cases and broke 11 card-replacement cases, churn is high. The change affects areas nobody meant to change. I would check if the net change is more than chance, using a paired test like McNemar's on the changed cases.

I would read the regressions, and probably split the change so the dispute fix applies only to dispute questions. I would also make sure the golden set covers every intent, because an edit can affect more than its target.

## Check your understanding

**1. A customer asks the same question twice at temperature 0 and gets two different answers. Give two causes that are not sampling.**

<details><summary>Answer</summary>

Batching and floating-point order flipping a near-equal token. A search change between the calls (a rebuilt index, or wording that ranks a different chunk first). A provider model upgrade or a model-router choice. A semantic-cache hit from an older release. Any two are enough.

</details>

**2. Nikhil's 20 hand-tried prompts give 18 passes. What can you honestly claim about the true pass rate?**

<details><summary>Answer</summary>

Only that it is probably between about 70% and 97% (the 95% Wilson interval for 18 of 20). That range is too wide to decide anything. That is why the golden set grows to hundreds of cases.

</details>

**3. Which of these belong in the release manifest: the deployment name, the model version, today's knowledge-base content, the API key?**

<details><summary>Answer</summary>

The deployment name and the model version: yes (plus the upgrade rule). Today's knowledge-base content: no. Fix the index name and schema and record a content version on each trace. The API key: never. FinPulse uses managed identity, so there is no key.

</details>

**4. A release has groundedness mean 4.5 and a groundedness pass rate of 80%. What happens at the gate, and why are both numbers there?**

<details><summary>Answer</summary>

It fails. The mean passes 4.0, but the pass rate misses 90%. The mean hides the worst cases. Two answers in ten are not grounded, so two customers in ten get an invented fee or time limit. Only the pass rate shows them.

</details>

**5. Pulse Agent emits `"amount": 42.50` for a dispute. Would you check it with an LLM judge or exact match?**

<details><summary>Answer</summary>

Exact match. Tool arguments have a fixed structure, so `==` is faster, cheaper and more reliable than a judge. Use judges for language, and exact checks for structure.

</details>

## Key takeaways

1. **An LLM app is a call-centre worker, not a vending machine.** Test it by sampling chats and scoring meaning with a rubric, again after every change.
2. **Non-determinism has many sources:** sampling, batching and floating-point order, provider upgrades and routing, and your own search, history, tools and caches. Temperature 0 does not remove them.
3. **Prompts are fragile and affect everything.** A one-line edit is a release that can affect many intents.
4. **Exact match is for structure, meaning checks are for language.** Tests for free text need rubrics, groundedness and checks against people.
5. **Vibes cannot gate a release.** 18 of 20 passing can mean anything from about 70% to 97%.
6. **Version the whole behaviour.** Prompt, model and version, parameters, search settings, tools and guardrails go into a release manifest. Its hash is put on every trace.
7. **Climb the maturity model one level at a time:** measured, gated, observed, then governed. Reach Level 2 before a wide launch.

## Next steps

- [Chapter 2 · Golden evaluation datasets and synthetic data](#llmops-golden-datasets)
- [Chapter 6 · Continuous evaluation in CI/CD, versioning and safe rollouts](#llmops-cicd-gates)
- [LLMOps and AI evaluation cheat sheet](#llmops-cheatsheet)

## Sources

- Microsoft Learn: [Observability in generative AI (Foundry)](https://learn.microsoft.com/en-us/azure/foundry/concepts/observability), covering evaluation, continuous evaluation, scheduled red teaming and tracing.
- Microsoft Learn: [Built-in evaluators in Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/concepts/built-in-evaluators)
- PyPI: [azure-ai-evaluation](https://pypi.org/project/azure-ai-evaluation/) and [azure-ai-projects](https://pypi.org/project/azure-ai-projects/)
- Microsoft Learn: [Azure AI Content Safety overview](https://learn.microsoft.com/azure/ai-services/content-safety/overview)
- Microsoft Learn: [Reasoning models: parameters and limitations](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/reasoning)
- Microsoft Learn: [Model retirement schedule](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirement-schedule) and [Model router concepts](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-router)
- Microsoft Learn: [Azure OpenAI API version lifecycle and the v1 API](https://learn.microsoft.com/en-us/azure/foundry/openai/api-version-lifecycle)
- Microsoft Learn: [AI gateway capabilities in Azure API Management](https://learn.microsoft.com/azure/api-management/genai-gateway-capabilities)
- Microsoft Learn: [Enable Azure Monitor OpenTelemetry](https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-enable), including the Microsoft OpenTelemetry Distro
- OpenTelemetry: [GenAI attribute registry](https://opentelemetry.io/docs/specs/semconv/registry/attributes/gen-ai/) and the [semantic-conventions-genai repository](https://github.com/open-telemetry/semantic-conventions-genai)
- Sclar, Choi, Tsvetkov, Suhr: "Quantifying Language Models' Sensitivity to Spurious Features in Prompt Design", [arXiv 2310.11324](https://arxiv.org/abs/2310.11324)
- Lu, Bartolo, Moore, Riedel, Stenetorp: "Fantastically Ordered Prompts and Where to Find Them", [arXiv 2104.08786](https://arxiv.org/abs/2104.08786)
- Liu et al.: "Lost in the Middle: How Language Models Use Long Contexts", [arXiv 2307.03172](https://arxiv.org/abs/2307.03172)
- Zheng et al.: "Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena", [arXiv 2306.05685](https://arxiv.org/abs/2306.05685)
- Es, James, Espinosa-Anke, Schockaert: "RAGAS: Automated Evaluation of Retrieval Augmented Generation", [arXiv 2309.15217](https://arxiv.org/abs/2309.15217), and the [RAGAS metrics documentation](https://docs.ragas.io/en/stable/concepts/metrics/available_metrics/)
- He and Thinking Machines Lab: [Defeating Nondeterminism in LLM Inference](https://thinkingmachines.ai/blog/defeating-nondeterminism-in-llm-inference/) (2025), on batch invariance and floating-point order
- Wilson, E. B. (1927): "Probable inference, the law of succession, and statistical inference", *Journal of the American Statistical Association* 22(158)
- British Columbia Civil Resolution Tribunal: *Moffatt v. Air Canada*, 2024 BCCRT 149
- NIST: [AI Risk Management Framework 1.0](https://www.nist.gov/itl/ai-risk-management-framework) and [NIST AI 600-1, Generative AI Profile](https://www.nist.gov/publications/artificial-intelligence-risk-management-framework-generative-artificial-intelligence)
