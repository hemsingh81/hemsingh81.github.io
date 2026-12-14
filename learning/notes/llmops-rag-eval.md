---
title: Chapter 3 · Evaluating RAG: the RAG triad and retrieval metrics
track: LLMOps and AI Evaluation
date: 2026-12-02
summary: How to split a wrong RAG answer into a retriever failure or a generator failure with a diagnostic decision tree, the exact maths of Recall@K, Precision@K, MRR, NDCG and hit rate on one worked ranked list, the RAG triad of context relevance, groundedness and answer relevance, how RAGAS metrics line up against the Foundry built-in evaluators, how to build labelled qrels, which thresholds to gate on, and how to run it all locally, in the cloud and in CI.
---

## In short

A RAG answer has two authors. The **retriever** chooses what the model gets to read. The **generator** decides what to say about it. When an answer is wrong, you need to know which author got it wrong, because the fixes have nothing in common. A retriever problem is fixed with chunking, metadata, filters, hybrid search or a reranker. A generator problem is fixed with the prompt, the model or the way the context is assembled. Change the wrong one and you burn a sprint while the bug stays put.

So you evaluate the two halves separately, then together:

1. **Retrieval metrics** score the ranked list against labelled relevance judgements, called **qrels**. They're classic information-retrieval maths: **Recall@K**, **Precision@K**, **MRR**, **NDCG** and **hit rate**. They need labels, they're cheap to compute, and they're deterministic.
2. **The RAG triad** scores the three edges between the query, the retrieved context and the response: **context relevance** (did we fetch useful text?), **groundedness** (is every claim backed by that text?) and **answer relevance** (does the response actually address the question?). These are usually scored by an LLM judge and need no reference answer.
3. **Reference-based checks** compare the response with a known-good answer: RAGAS **Context Recall**, Foundry **Response Completeness (preview)**, or a correctness rubric. These are the only checks that can catch an answer that is perfectly grounded in the wrong document.

Key facts to anchor on:

- The evaluation SDK is `azure-ai-evaluation` (1.18.3 is the latest confirmed release). Cloud evaluations run through the Foundry SDK, `azure-ai-projects`, using `builtin.*` evaluator IDs.
- Foundry's RAG evaluators are **Retrieval**, **Document Retrieval**, **Groundedness**, **Groundedness Pro (preview)**, **Relevance** and **Response Completeness (preview)**.
- The RAGAS names are **Faithfulness**, **Response Relevancy** (formerly "answer relevancy"), **Context Precision** and **Context Recall**.
- FinPulse's gates: **Groundedness ≥ 4.0** out of 5 (mean), **at least 90% of cases scoring 4 or above**, **Relevance ≥ 4.0**, plus retrieval gates you'll set in this chapter.

> 🔗 **Deep dive:** this chapter evaluates RAG; it doesn't teach you to build it. For the build, start with [the DocuMind AI story](#rag-story) in the RAG and LLM Applications track, then the chapters on [chunking](#rag-chunking), [hybrid search and reranking](#rag-hybrid-rerank), [memory and security trimming](#rag-memory-security) and [latency](#rag-multimodal-latency). If you're new to RAG on Azure, [Giving AI your data (RAG)](#azure-rag-search) in the Azure AI Playbook is the gentle on-ramp, and its [Step 12: measuring retrieval](#azure-rag-search/h-step-12-measuring-retrieval-or-you-re-just-guessing) is the beginner version of what follows.

## The production AI crisis

### Month 1, Monday 09:05: the screenshot

Your phone buzzes on the train in. It's the team channel, and the preview reads "@channel this is getting bad". By the time you reach your desk there are eleven replies, two angry emoji and a thread title nobody wants to own.

**Sunil Phatak** forwards a screenshot to the #pulse-assist channel with one line: "This is the fourth one since Friday."

The screenshot shows a FinPulse customer asking Pulse Assist, "If I miss my Platinum card payment this month, will I be charged a late fee?" Pulse Assist answers with calm, friendly confidence:

> "No. As a Platinum cardholder, your first late payment in any 12-month period is automatically waived. After that, a late fee of up to $40 applies. [Source: Platinum fee schedule, section 4]"

It has a citation. It reads well. It's wrong.

Three weeks earlier, FinPulse **discontinued the first-late-payment courtesy waiver**. The product team published a new fee schedule and the policy team updated the help centre. The ingestion pipeline picked up the new PDF and indexed it. It also kept the old one, because ingestion was append-only: nobody had ever told it that one document could supersede another. Both versions now sat in the index with almost identical text, and the old one happened to embed slightly closer to how customers phrase the question.

By the time Sunil's screenshot lands, the team can count the damage:

- Over nine days, about **1,140 conversations** matched the late-fee intent (an illustrative figure for this story).
- **212 customers** who relied on the "waiver" were charged the $40 fee and complained.
- **Rohini Tambe**, the CFO, approves goodwill refunds of **$8,480** (212 × $40) and asks the question every CFO asks: "How do we know this isn't happening on every other policy question?"

```mermaid
timeline
  title Month 1, the stale fee policy
  section Week 0
    Policy change : courtesy waiver discontinued
    Ingestion : new fee schedule indexed, old one kept
  section Week 1 to 3
    Day 1 : first wrong waiver answer, nobody notices
    Day 6 : thumbs-down votes rise on fee questions
    Day 9 : Sunil forwards the fourth complaint screenshot
  section Week 3
    Monday : war room opens, 212 customers charged
    Tuesday : Kedar proposes a prompt fix
    Wednesday : you ask the question nobody can answer
    Friday : the diagnostic tree finds three different root causes
```

*Every component did what it was built to do. Nobody had built the part that checks whether what it retrieved was still true.*

### Tuesday: the prompt fix

**Kedar Athavale** built most of Pulse Assist and he takes it personally. By Tuesday lunchtime he has a fix: one new line in the system prompt.

> "If the sources disagree, always prefer the most recent document."

He tries it on the four complaint questions. Three of them now give the right answer. He's ready to ship.

**Vasudha Pendse**, VP Engineering, asks him to wait. Not because the fix is wrong, but because nobody can say *why* three of four improved and one didn't. And nobody can say whether the new line breaks anything else. Pulse Assist answers about 400 kinds of questions. Kedar tried four.

This isn't Kedar's fault. There was no evaluation process, no labelled set and no traces that recorded which documents each answer had seen. He was doing what the system let him do: try a few prompts and trust his eyes. Chapter 1 called this "vibes testing" and Chapter 2 built the golden set `pulse-golden-v3` to replace it (see [Chapter 1](#llmops-why) and [Chapter 2](#llmops-golden-datasets)). This chapter makes that golden set useful for RAG.

### Wednesday: the question nobody can answer

You join the war room on Wednesday. You ask one question:

**"For each wrong answer, did the retriever fail to fetch the current fee schedule, or did it fetch it and the model ignored it?"**

Silence. **Mukesh Padhye**, the SRE lead, has traces, but they record latency and token counts, not which documents were retrieved, at what rank, or which of them made it into the prompt. **Lata Inamdar**, the evaluation lead, has 600 golden cases, but no relevance labels for retrieval: she knows the right *answer* for each question, not the right *documents*.

So you trace 50 failing fee-related answers by hand, re-running each with full retrieval logging switched on. Three different stories come out.

**Case A: the retriever fetched only the stale document.** The current fee schedule wasn't in the top 5 at all. The model faithfully summarised what it was given. Groundedness was perfect. The answer was wrong.

**Case B: the retriever fetched both versions, and the model picked the wrong one.** The current schedule was at rank 4, the stale one at rank 1. The model blended them, leaning on the first chunk it read.

**Case C: the retriever fetched the current schedule at rank 7**, but the context builder only sent the top 5 to the model, to stay inside a token budget someone set during the demo.

Kedar's prompt line helps with Case B. It does nothing for Case A, because the model never saw the newer document. It does nothing for Case C, because the newer document was cut off before the prompt was built. That's why three of four improved: the fourth was Case A.

Here's how the 50 traced failures split:

```mermaid
pie title Root cause of 50 traced wrong fee answers, month 1
  "Retrieval miss, current doc not in top 5" : 19
  "Stale doc outranked the current doc" : 12
  "Generator ignored or blended correct context" : 10
  "Context assembly truncated the right chunk" : 5
  "Ingestion, current doc never indexed" : 4
```

*Only 10 of the 50 were the generator's fault. A prompt fix, however clever, addresses one slice in five.*

> **Aha!** "Hallucination" is the word people reach for whenever a RAG answer is wrong. But Case A isn't a hallucination at all. The model did exactly what RAG asks: it answered from the context. The answer was **faithful to a stale source**. You can't fix that by making the model more faithful. You fix it in the retriever, and you catch it with an evaluation that knows which documents are current.

### Friday: what you put in place

By Friday you've agreed a plan with Vasudha and Lata:

1. **Instrument the pipeline** so every answer records the retrieved document IDs, their versions, their ranks and which ones made it into the prompt. (The tracing detail is the topic of [Chapter 7](#llmops-telemetry); here you only need the IDs.)
2. **Build qrels** for the non-adversarial cases in `pulse-golden-v3`, with superseded documents explicitly labelled as not relevant.
3. **Score retrieval and generation separately** on every change, using the decision tree in the next section.
4. **Gate releases** on both halves, with a separate slice for policy and fee questions.

Kedar's prompt line ships too, the following week, once the evaluation shows it improves Case B answers without hurting anything else. He was right about the symptom. He just didn't have the instruments to see the other two causes.

## How it works under the hood

### Two authors, one answer

**In plain English:** a RAG answer is made in two steps by two different parts of the system. One part finds documents; the other writes an answer from them. When the answer is wrong, you have to find out which step went wrong before you can fix it.

**The everyday analogy:** think of a RAG system as a **research assistant and a writer** working on a briefing. The research assistant goes to the library and brings back five photocopied pages. The writer reads only those pages and writes the briefing. If the briefing is wrong, there are exactly three possibilities:

1. The research assistant brought back the wrong pages (a **retrieval failure**).
2. The research assistant brought back the right pages, but they were dropped, cut or shuffled on the way to the writer's desk (a **context assembly failure**).
3. The writer had the right pages and still wrote the wrong thing (a **generation failure**).

You can't tell which by reading the briefing. You have to look at the pages. That's the whole idea behind component evaluation: **score each hand-off, not just the final output.**

Where the analogy breaks: a human writer who's handed a page marked "2025" and one marked "2026" would notice. The model often doesn't, and when it does, it may blend the two. So "the writer had the right pages" isn't the end of the story: the wrong pages sitting next to them can still poison the answer.

#### Worked example: three cases, three owners

Here's how month 1's three cases map to authors, fixes and the metric that would have moved first:

| Case | What happened | Which author | The fix | The metric that shows it |
|---|---|---|---|---|
| A | Current schedule not in the top 5 at all | Retriever | Freshness filter, reranker tuning | Recall@5, NDCG@5 |
| B | Current at rank 4, stale at rank 1, answer blended | Retriever first, then generator | Filter superseded documents; prompt rule for conflicts | NDCG@5; superseded-in-prompt count |
| C | Current at rank 7, context cut at 5 | Context builder | Raise the budget for policy questions | Recall at the K actually sent |

Kedar's prompt line was a fix for one column of one row. The table shows why the evaluation must be split before the fix is chosen.

> **Boundary check:** "two authors" assumes the retriever and the generator are separate. In agentic RAG, the model writes its own queries, decides when to search again and chooses which results to read, so the authors blur. You can still score each retrieval call, but the decision to retrieve is now a generation choice, scored with the agent metrics in [Chapter 5](#llmops-agent-eval).

**Edge cases and exceptions:**

- **Both authors fail at once.** Retrieval returns a weak list and the model also invents a detail. Fix retrieval first: a generator fix measured on bad context tells you little.
- **The question needs no retrieval.** "Thanks, that's all" shouldn't trigger a search. If it does, the retrieval metrics are undefined for that case; exclude it rather than scoring it as a miss.
- **The answer is right by luck.** The model guessed the current fee from its own knowledge while the context held only the stale one. The end-to-end check passes; the retrieval metrics correctly fail. Trust the retrieval metrics.

> **Mini-challenge:** after a new embedding model ships, end-to-end correctness on the fee slice is unchanged, but Recall@50 rose from 0.88 to 0.97. Was the change worthless?

<details><summary>Answer</summary>

No. The candidate pool now contains the answer far more often, but something downstream, probably the reranker or the K = 5 context cut, is still discarding it. The retriever has improved; the bottleneck has moved to ranking. Look at NDCG@5 and at where the answer-bearing section lands in the reranked list.

</details>

Here's where each metric attaches in a real pipeline:

```mermaid
flowchart LR
  Q["User query"] --> RW["Query rewrite"]
  RW --> RET["Hybrid retriever<br/>top 50"]
  RET --> RR["Reranker<br/>top 10"]
  RR --> CB["Context builder<br/>token budget, top 5"]
  CB --> GEN["Generator<br/>GPT-6.x deployment"]
  GEN --> A["Response with citations"]
  RET -.-> M1["Recall@50<br/>can we find it at all"]
  RR -.-> M2["NDCG@10, MRR<br/>is it near the top"]
  CB -.-> M3["Context Recall, Retrieval<br/>did it reach the prompt"]
  GEN -.-> M4["Groundedness, Faithfulness<br/>is every claim supported"]
  A -.-> M5["Relevance, Completeness<br/>does it answer the question"]
```

*Each dotted line is a different question, owned by a different fix. A single end-to-end score hides which one moved.*

Notice that retrieval metrics appear twice. **Recall at a deep cut-off** (say 50) tells you whether the first-stage retriever can find the document *at all*. **Rank-aware metrics at a shallow cut-off** (NDCG@10, MRR) tell you whether the reranker puts it *where the model will see it*. If Recall@50 is high but NDCG@10 is low, the reranker is the problem. If Recall@50 itself is low, no reranker can save you: the document never entered the candidate pool.

### The diagnostic decision tree

**In plain English:** the decision tree is a checklist you run on one wrong answer, in a fixed order, from the index to the final text. The first check that fails tells you where the bug lives and who should fix it.

**The everyday analogy:** a plumber tracing a dripping tap. They don't start by replacing the tap. They check the mains, then the stopcock, then the pipe run, then the washer. Whatever fails first is the problem; everything after it is a symptom. Where the analogy breaks: water flows one way only. In some RAG systems the generator triggers a second retrieval, so you may need to walk the tree once per retrieval call.

When a case fails, walk it down this tree. Each question is a cheap check on the trace, and each leaf names an owner.

```mermaid
flowchart TD
  S["Answer judged wrong<br/>by human or gate"] --> Q1{"Is the answer-bearing doc<br/>in the index at all?"}
  Q1 -->|"no"| L1["Ingestion failure<br/>parsing, sync, ACL, freshness"]
  Q1 -->|"yes"| Q2{"Is it in the retriever's<br/>top 50 candidates?"}
  Q2 -->|"no"| L2["First-stage retrieval failure<br/>chunking, embeddings, hybrid weights"]
  Q2 -->|"yes"| Q3{"Is it in the reranked<br/>top K sent onward?"}
  Q3 -->|"no"| L3["Ranking failure<br/>reranker, stale doc outranks current"]
  Q3 -->|"yes"| Q4{"Did it survive into<br/>the final prompt?"}
  Q4 -->|"no"| L4["Context assembly failure<br/>token budget, truncation, dedup"]
  Q4 -->|"yes"| Q5{"Is every claim supported<br/>by the prompt context?"}
  Q5 -->|"no"| L5["Generation failure, ungrounded<br/>prompt, model, temperature"]
  Q5 -->|"yes"| L6["Grounded but wrong or unhelpful<br/>stale or conflicting context, or<br/>answer relevance problem"]
```

*Walk from the top. The first "no" is the root cause. Most teams start at the bottom, which is why most teams fix the prompt first.*

#### Worked example: walking Case B down the tree

Case B is the one where both fee schedules reached the model. Walk it:

1. Is `fee-schedule-2026` §4 in the index? **Yes.**
2. In the top 50 candidates? **Yes**, rank 9.
3. In the reranked top K sent onward? **Yes**, rank 4 of 10.
4. Did it survive into the prompt? **Yes**: ranks 1 to 5 were sent.
5. Is every claim supported by the prompt context? **Yes**: the waiver claim is supported by the stale schedule at rank 1.

So Case B lands on the bottom-right leaf, "grounded but wrong: stale or conflicting context", not on "generation failure". That surprises people, because the model chose the wrong document. But the root cause is that a superseded document was allowed into the prompt at all. Remove it, and the model has nothing wrong to choose.

> **Boundary check:** the tree assumes one answer-bearing document per question. Multi-hop questions ("can I raise my limit and will it affect my rewards tier?") need two or more, and a case can pass every node for one document while failing for the other. Walk the tree once per required section, and treat the case as failed at the earliest failing node across them.

**Edge cases and exceptions:**

- **Retrieval isn't repeatable.** Approximate vector search and a re-indexed corpus can give a different list on a re-run. Walk the tree on the IDs recorded at the time, not on a fresh replay.
- **The answer-bearing section was split.** If a fee table spans two sections, "is it in the top 50?" needs "all of the required sections", not "any".
- **The leaf owner disagrees.** Ingestion says "it's indexed", search says "it's not in the pool". The tree's value is that each node is a fact you can check in the trace, so the argument ends with a query, not a meeting.

> **Mini-challenge:** a failing case shows the current fee section at rank 3 after reranking, sent to the model, and an answer that states a fee amount appearing in no retrieved chunk. Which leaf?

<details><summary>Answer</summary>

"Generation failure, ungrounded". Everything up to the prompt passed, and the answer makes a claim the context doesn't support. That's the generator's leaf: prompt grounding instructions, model choice or settings. This is the case Groundedness catches well.

</details>

Three details make this tree work in practice.

**First, "answer-bearing document" needs a label.** You can't ask "is the right document in the top 50?" unless someone has said which documents are right for this question. Those labels are the **qrels** (short for "query relevance judgements", a term from the TREC evaluation campaigns). Building them is the expensive part of RAG evaluation, and it has its own section later.

**Second, the trace must record IDs at every stage.** The retriever's candidate list, the reranker's output, and the final list of chunks in the prompt are three different lists. If you log only the last one, you can't tell Case A from Case C. FinPulse now emits a span per stage with the document IDs, versions and ranks. Not the text: the text can contain customer data, and Chapter 7 deals with what happens when it leaks into logs.

**Third, the bottom-right leaf is the trap.** "Grounded but wrong" means the generator did its job. The failure is upstream (stale or contradictory context) or sideways (the answer is accurate but doesn't address what the user asked). Groundedness scores can't catch this leaf, by design. Only a reference-based check, or qrels that mark stale documents as non-relevant, can.

> **Watch out!** Running only reference-free metrics (groundedness, context relevance, answer relevance) on a RAG system with a freshness problem gives you a beautiful dashboard and angry customers. Case A scored **5 out of 5 on Groundedness** and would have scored highly on context relevance too, because the stale fee schedule is very relevant to a late-fee question. It's just no longer true.

### Tracing one failing case through the stages

**In plain English:** to walk the tree, you need a record of what each stage produced for this specific answer. A trace is that record: one entry per stage, holding the document IDs and ranks, linked by one request ID.

**The everyday analogy:** a parcel's tracking history. "Collected, sorted at the hub, out for delivery, delivered to the wrong door." You don't have to guess where it went wrong; each depot scanned it. Where the analogy breaks: parcel scans record the parcel. Your traces must record IDs only, never the contents, because the contents are customer questions and policy text.

Here is what Case C looks like once the stages are instrumented. Each arrow is a span; the IDs are what you read.

```mermaid
sequenceDiagram
  participant U as Customer
  participant API as Pulse Assist API
  participant S as Retriever on Azure AI Search
  participant R as Reranker
  participant C as Context builder
  participant G as Generator
  U->>API: Will I be charged a late fee on my Platinum card
  API->>S: hybrid query, top 50
  S-->>API: 50 candidates, fee-2026 s4 at rank 9, fee-2025 s4 at rank 1
  API->>R: rerank 50 candidates
  R-->>API: top 10, fee-2025 s4 rank 1, fee-2026 s4 rank 7
  API->>C: build prompt, budget 2500 tokens
  C-->>API: kept ranks 1 to 5, dropped ranks 6 to 10
  API->>G: prompt with 5 chunks, none from fee-2026
  G-->>API: first late payment waived, cites fee-2025 s4
  API-->>U: confident, cited, wrong
```

*Reading the spans takes 30 seconds: the current document reached rank 7 and was cut by the context builder. Without the IDs, this is a week of guessing.*

> **Boundary check:** a trace only helps if it was kept. If production traces are sampled at 10%, nine out of ten complaints have no stage IDs to read. FinPulse keeps the small retrieval spans for every request and samples only the bulky ones, a choice [Chapter 7](#llmops-telemetry) explains.

**Edge cases and exceptions:**

- **Cached answers.** If a semantic cache served the answer, there was no retrieval this time. Record the cache hit and the ID of the original request, or the trace looks like a retrieval that returned nothing.
- **Very long ID lists.** Fifty candidate IDs per request is fine; full chunk text is not. Keep arrays of IDs, and drop the list below the reranked top K if attribute limits bite.

> 🔗 **Deep dive:** the plumbing that ties these spans to one request (correlation IDs and trace context) is in [Observability and correlation IDs](#services-observability) in the Services track. The Azure AI Playbook's [Measuring every stage](#azure-rag-patterns/h-measuring-every-stage) shows the same per-stage idea for each RAG pattern.

### The RAG triad: three edges of a triangle

**In plain English:** the RAG triad checks three things on any answer without needing a known-right answer: did we fetch useful material, did the answer stick to that material, and did the answer address the question. It's how you watch the questions nobody labelled.

**The everyday analogy:** marking a student's essay without knowing the topic well yourself. You can still ask: did they read relevant books, did every claim come from those books, and did they actually answer the essay question? Where the analogy breaks: a student who read only an out-of-date textbook passes all three checks. So does Pulse Assist with a stale fee schedule.

Retrieval metrics need qrels. What do you do for the thousands of production questions that nobody has labelled? You use the **RAG triad**, a framing popularised by the TruLens project. It looks at the three things every RAG interaction has, the **query**, the **context** and the **response**, and scores the three edges between them.

```mermaid
flowchart LR
  Q["Query<br/>what the user asked"] -->|"Context relevance<br/>is the context useful for this query"| C["Retrieved context<br/>what the model read"]
  C -->|"Groundedness<br/>is every claim supported by the context"| R["Response<br/>what the model said"]
  R -->|"Answer relevance<br/>does the response address the query"| Q
```

*Each edge can fail on its own. Together they tell you which hand-off broke, without needing a reference answer.*

The three edges, in plain English:

- **Context relevance (query → context).** Of what we retrieved, how much actually helps answer this question? Low context relevance points at the retriever. In Foundry, the **Retrieval** evaluator scores this on a 1–5 scale using an LLM judge, from just the query and the context. RAGAS's **Context Precision** is the rank-aware cousin (it needs a reference or labels, as you'll see).
- **Groundedness (context → response).** Is every claim in the response supported by the context? Low groundedness points at the generator: it invented, extrapolated or blended in its own knowledge. Foundry's **Groundedness** and **Groundedness Pro (preview)** evaluators, and RAGAS's **Faithfulness**, all measure this edge.
- **Answer relevance (response → query).** Does the response actually address what was asked, directly and completely? Low answer relevance with high groundedness is the classic "technically correct, practically useless" answer. Foundry's **Relevance** evaluator and RAGAS's **Response Relevancy** measure this edge.

Why a triangle and not a single score? Because the failure patterns are distinct:

| Context relevance | Groundedness | Answer relevance | What it usually means | Where to look |
|---|---|---|---|---|
| Low | High | Low | Retrieved the wrong material and faithfully summarised it | Retriever, filters, chunking |
| High | Low | High | Good material, but the model added claims of its own | Prompt, model, temperature |
| High | High | Low | Good material, faithful answer, but to a different question | Query rewrite, prompt instructions, answer format |
| Low | Low | High | Model ignored poor context and answered from its own knowledge | Grounding instructions, "not found" behaviour |
| High | High | High | Looks healthy, **but could still be stale or incomplete** | Reference-based checks and qrels |

The last row is the one that bit FinPulse. The triad measures **internal consistency**: does the answer follow from the context, and does the context fit the question? It doesn't measure **truth**. If the context is consistently wrong, the triad is consistently happy.

> **Aha!** The RAG triad is **reference-free**. That's its superpower (you can run it on live traffic with no labels) and its blind spot (it can't know what the right answer was). Use it for breadth on production samples, and use reference-based metrics and qrels for depth on your golden set. You need both.

#### Worked example: the triad on month 1's three cases

Illustrative triad scores on Foundry's 1–5 scale for one example of each case:

| Case | Retrieval (context relevance) | Groundedness | Relevance (answer) | Triad verdict | Truth |
|---|---|---|---|---|---|
| A, stale only | 5 | 5 | 5 | Healthy | Wrong |
| B, both versions | 4 | 4 | 5 | Mostly healthy | Wrong |
| C, truncated | 4 | 5 | 5 | Healthy | Wrong |

All three wrong answers pass a triad gate at 4. The triad isn't broken: the context really was relevant, and the answers really were faithful to it. It just can't see time. That's why FinPulse pairs it with a superseded-document check in the trace and reference-based checks on the golden set.

> **Boundary check:** the triad is strongest at catching **invented** content (low groundedness) and **off-topic** answers (low relevance). It's weakest at stale, contradictory or incomplete context, and at questions where the right answer is "we don't have that information", which a faithful model can mishandle with perfect triad scores.

**Edge cases and exceptions:**

- **Correct refusals.** "I can't find that in your account documents" may score low on answer relevance even when it's the right behaviour. Tag expected refusals in the golden set and exclude them from the relevance mean.
- **Conversational turns.** "And for the Gold card?" depends on earlier turns. Pass the conversation history, or a rewritten standalone query, to the judge, or relevance scores collapse.
- **Partly relevant context.** Five chunks with one useful one can score context relevance 3 while the answer is perfect. Gate on groundedness and relevance; watch context relevance as a retriever trend, not a pass mark.

> **Mini-challenge:** a new prompt makes answers shorter. Groundedness rises from 4.3 to 4.7 and Relevance falls from 4.4 to 3.9. What probably happened?

<details><summary>Answer</summary>

The model now says less, so it makes fewer unsupported claims (groundedness up), but it drops parts of the answer customers need (relevance down). It's the "technically correct, practically useless" row of the table. Check Response Completeness against references, and read a sample of the shortened answers before deciding.

</details>

### A map of failure modes against two scores

A useful way to picture it is to plot retrieval quality against groundedness for each failing case. The quadrant tells you where to start.

```mermaid
quadrantChart
  title Where a failing RAG case sits
  x-axis Low retrieval quality --> High retrieval quality
  y-axis Low groundedness --> High groundedness
  quadrant-1 Grounded and well retrieved, check freshness and relevance
  quadrant-2 Faithful to poor context, fix the retriever
  quadrant-3 Both broken, fix retrieval first
  quadrant-4 Good context ignored, fix the generator
  Case A stale only: [0.15, 0.92]
  Case B both versions: [0.55, 0.62]
  Case C truncated: [0.35, 0.85]
  Invented fee amount: [0.8, 0.2]
  Off-topic rewards answer: [0.2, 0.3]
  Correct but wordy: [0.85, 0.9]
```

*Case A sits top left: faithful to the wrong context. A groundedness gate alone would have passed it.*

> **Boundary check:** the quadrant is a triage picture, not a measurement. "Retrieval quality" on the x-axis must come from qrels (NDCG or recall), not from a judge's context-relevance score, or Case A slides to the right and looks healthy.

### RAGAS and Foundry: two toolkits, overlapping ideas

**In plain English:** two popular toolkits measure the same ideas with different names, scales and internals. You use both because each sees something the other doesn't, and because two independent measurements that disagree point you at the cases worth reading.

**The everyday analogy:** two kitchen thermometers, one digital and one dial. If both say 75°C, you trust the chicken. If one says 75 and the other 60, you don't average them; you check the chicken. Where the analogy breaks: thermometers measure the same physical quantity. "Faithfulness" and "Groundedness" are both judge opinions, with different prompts, so some disagreement is normal and only large gaps mean anything.

There are two toolkits FinPulse uses side by side, and their names don't line up neatly. **RAGAS** is an open-source Python library from the paper "RAGAS: Automated Evaluation of Retrieval Augmented Generation" (Es et al., 2023). **Foundry's built-in evaluators** ship with `azure-ai-evaluation` and run locally or in the Foundry cloud. Both use LLM judges for most metrics; both have some metrics that need a reference answer and some that don't.

Here's how they map, using the exact names each toolkit uses:

| Triad edge or check | RAGAS metric | Foundry built-in evaluator | Needs a reference? | Output |
|---|---|---|---|---|
| Groundedness | **Faithfulness** | **Groundedness** | No | RAGAS 0–1; Foundry 1–5 with pass or fail against a threshold |
| Groundedness, service-backed | — | **Groundedness Pro (preview)** | No | Pass or fail, backed by Azure AI Content Safety |
| Answer relevance | **Response Relevancy** (formerly answer relevancy) | **Relevance** | No | RAGAS 0–1; Foundry 1–5 |
| Context relevance, LLM-judged | **Context Precision** (LLM, with reference) | **Retrieval** | RAGAS: reference or labels; Foundry: no | RAGAS 0–1 rank-aware; Foundry 1–5 |
| Retrieval against labels | Context Precision (ID-based variants) | **Document Retrieval** | Yes, qrels | Foundry: NDCG and related ranking scores |
| Context coverage of the answer | **Context Recall** | — | Yes, reference answer | 0–1 |
| Response coverage of the answer | — | **Response Completeness (preview)** | Yes, reference answer | 1–5 |

How the main ones work inside:

- **RAGAS Faithfulness** breaks the response into individual claims, then asks a judge whether each claim can be inferred from the retrieved context. The score is the fraction of supported claims. A response with 3 claims, 2 supported, scores 0.67.
- **RAGAS Response Relevancy** asks a model to generate a handful of questions that the response would answer, embeds them, and measures the mean cosine similarity to the original question. An answer that drifts off topic generates questions that don't resemble the original.
- **RAGAS Context Precision** is rank-aware: it rewards relevant chunks appearing *early* in the retrieved list. You'll do the exact maths below.
- **RAGAS Context Recall** breaks the **reference answer** into claims and asks what fraction can be attributed to the retrieved context. It answers "did we fetch everything needed to write the right answer?"
- **Foundry Groundedness** is an LLM-judge evaluator that scores 1–5 for how well the response is supported by the context, with a reason and a pass or fail against a configurable threshold.
- **Foundry Groundedness Pro (preview)** uses the Azure AI Content Safety service as its backend rather than your own judge deployment, and returns a pass or fail. It's preview, so don't build a hard gate on it alone. Note that the standalone Content Safety **groundedness detection** API is also still preview and **retires on 2027-04-30**; check the current docs for how that affects the evaluator.
- **Foundry Retrieval** judges the quality of the retrieved context for the query on 1–5, with no labels needed.
- **Foundry Document Retrieval** is the label-based one. You give it the qrels for a query and the retrieved document IDs with their scores, and it computes ranking metrics such as NDCG. Check the current docs for its exact input format and output fields.
- **Foundry Relevance** judges whether the response addresses the query, on 1–5.
- **Foundry Response Completeness (preview)** compares the response with a ground-truth answer and scores how much of the needed information it covers.

> **Interview tip:** when someone asks "RAGAS or Foundry evaluators?", the strong answer is "both, for different jobs". Foundry evaluators integrate with Foundry projects, cloud runs, continuous evaluation on sampled traffic and Application Insights, which is where your release gates and monitoring live. RAGAS gives you claim-level Context Recall and a second, independently implemented judge you can cross-check against. When two independently built groundedness metrics disagree on a case, that case goes to a human.

#### Worked example: putting the two scales side by side

RAGAS reports 0–1; Foundry reports 1–5. FinPulse rescales Foundry with (score − 1) / 4, so 5 → 1.0, 4 → 0.75 and 3 → 0.5. On three illustrative cases:

| Case | RAGAS Faithfulness | Foundry Groundedness | Rescaled | Gap | Action |
|---|---|---|---|---|---|
| Month-1 late-fee answer | 1.00 | 5 | 1.00 | 0.00 | Agree: faithful (and still wrong) |
| Answer with one invented fee | 0.67 (2 of 3 claims) | 2 | 0.25 | 0.42 | Below the 0.5 triage bar; both say "problem" |
| Long answer, one hedged claim | 0.90 | 2 | 0.25 | 0.65 | Disagree: a human reads it |

The third row is the interesting one. Claim splitting turned the hedge ("fees may apply") into a supported claim; Foundry's judge read it as unsupported. Neither is obviously right, which is exactly why the case goes to Lata's annotators.

> **Boundary check:** two toolkits sharing one judge deployment aren't independent. If both use the same model, their agreement partly measures that model's habits. FinPulse runs RAGAS on a different judge deployment from Foundry's built-ins so that agreement means something.

**Edge cases and exceptions:**

- **Claim-splitting variance.** RAGAS Faithfulness depends on how the judge splits a response into claims; two runs can split differently and score differently. Average over repeats, or fix the claim list for golden cases.
- **Versions move.** Both libraries change metric internals between releases. Pin versions in `requirements.txt` and re-baseline after any upgrade, or you'll mistake a library change for a quality change.

### Where the evaluations run

**In plain English:** the same checks run at three moments: on a developer's laptop for quick feedback, in the pull request as the official gate, and on a sample of live traffic to catch what the gate couldn't foresee.

**The everyday analogy:** a restaurant. The chef tastes the sauce while cooking (laptop), the head chef inspects every plate at the pass (the gate), and the waiting staff notice which plates come back half-eaten (production). Where the analogy breaks: the head chef sees every plate; FinPulse's gate sees 600 golden cases, not every question customers will ask tomorrow.

FinPulse runs the same evaluators in three places, with three different purposes:

```mermaid
flowchart LR
  subgraph dev["Developer laptop"]
    D1["azure-ai-evaluation<br/>evaluate on 50 smoke cases"]
  end
  subgraph ci["Pull request gate"]
    C1["GitHub Actions<br/>OIDC to Azure"]
    C2["Foundry cloud eval run<br/>builtin evaluators, 600 cases"]
  end
  subgraph prod["Production"]
    P1["Continuous evaluation<br/>sampled live traffic"]
    P2["Application Insights<br/>appi-finpulse"]
  end
  D1 --> C1
  C1 --> C2
  C2 -->|"gate passes"| P1
  P1 --> P2
  P2 -->|"new failure cases"| D1
```

*Local runs are for iteration, cloud runs are the gate of record, and continuous evaluation watches the reference-free triad on live traffic.*

The loop at the bottom matters most. Production failures that slip past the gate become new golden cases with qrels, so the same failure can't slip past twice. [Chapter 6](#llmops-cicd-gates) builds the gate properly; this chapter gives it the RAG metrics.

> **Boundary check:** the three places only tell a consistent story if they run the same evaluator versions, judge deployments and thresholds. A laptop run on last month's judge prompt that "passes" means nothing to the gate. Pin the evaluator configuration in the repository and have all three read it.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Retrieval metrics on qrels** whenever you change anything upstream of the generator: chunk size, chunking strategy, embedding model, hybrid weights, reranker, filters, index schema or ingestion rules. They're deterministic and cheap (no LLM calls once the labels exist), so you can run them on every pull request. Recall@50 tells you whether the candidate pool is good; NDCG@10 and MRR tell you whether the ranking is good.
- **The reference-free RAG triad** on live traffic, sampled, through Foundry continuous evaluation. It's the only way to watch the thousands of questions nobody labelled. It catches ungrounded answers and off-topic answers early.
- **Reference-based checks** (RAGAS Context Recall, Foundry Response Completeness (preview), a correctness rubric) on the golden set, for every release. They're the only checks that catch "grounded in the wrong document".
- **Component traces with document IDs** for every production answer. Without them, the decision tree has nothing to walk.
- **Slice-level reporting** for high-risk topics. At FinPulse, fees, disputes, card limits and anything with a dollar figure get their own slice and their own gate.

### When NOT to use it

- **Don't run an LLM-judge triad synchronously on every live request** to block bad answers. A judge call can add a second or more of latency, doubles your token bill on that path, and is itself fallible. If you need a runtime check, use a fast guardrail (Content Safety, or a lightweight citation check in code) and keep the judge triad for sampled, asynchronous evaluation. Runtime guardrails are the topic of [Chapter 8](#llmops-guardrails).
- **Don't report a single blended "RAG score".** Averaging retrieval and generation into one number hides exactly the information you need to choose a fix. Report the components, then the end-to-end result.
- **Don't compute Recall@K at chunk level when your chunking keeps changing.** If qrels are keyed by chunk ID and you re-chunk, every label becomes orphaned and recall drops to zero overnight. Key qrels by stable document and section IDs (more on this below).
- **Don't use BLEU or ROUGE to judge RAG answers.** Foundry ships them (with F1 Score, GLEU, METEOR and Similarity) for textual similarity tasks such as translation or fixed summaries. For a policy answer that can be phrased a hundred correct ways, word overlap punishes good paraphrases and rewards confident copies of the wrong document.
- **Don't chase NDCG@10 past the point the generator can use it.** If the context builder sends only the top 5 chunks to the model, a gain at ranks 6–10 changes nothing the customer sees. Measure at the K that actually reaches the prompt.

> **Mini-challenge:** Kedar proposes running Groundedness synchronously on every Pulse Assist answer and hiding answers that score below 4. Name two problems.

<details><summary>Answer</summary>

Latency and cost: every answer waits for a second model call, and the judge spend roughly doubles the token bill on that path. And reliability: an uncalibrated judge will hide some good answers and pass Case A answers anyway, because they're perfectly grounded in a stale source. A fast runtime guardrail plus sampled, asynchronous triad scoring does the job better.

</details>

### Hard boundaries and limitations

- **Reference-free metrics can't detect staleness or factual error in the source.** If the context is wrong but consistent, groundedness is high. Only qrels that mark superseded documents as non-relevant, or a reference answer, can catch it.
- **LLM-judged metrics are noisy and biased.** Two runs of the same Groundedness evaluator on the same case can differ by a point. Judges favour longer answers and their own model family. [Chapter 4](#llmops-llm-judge) deals with calibration; until a judge is calibrated against humans, treat its scores as a signal, not a verdict.
- **Qrels are incomplete by construction.** You can't label every document for every query. Unlabelled documents are usually treated as non-relevant, which under-counts a retriever that finds a good document the labellers never saw. Pooling (below) reduces this; it never removes it.
- **Recall needs a denominator you might not know.** Recall@K divides by the total number of relevant documents. If your qrels miss some, recall is overstated for the retrievers that find only the labelled ones.
- **Small slices have wide error bars.** On a 50-case slice, a 90% pass rate has a 95% confidence interval of roughly ±8 percentage points. Don't celebrate a 3-point gain on 50 cases.
- **Groundedness Pro (preview) and Response Completeness (preview) are preview.** Previews can change behaviour without notice. Use them alongside GA evaluators, not as the sole gate of record.
- **Retrieval evaluation isn't access-control testing.** A retriever with perfect NDCG can still return another customer's document. Permission leaks through the vector store are a security test, not a quality metric; see [LLM08 Vector and Embedding Weaknesses](#sec-owasp-llm/h-llm08-vector-and-embedding-weaknesses) and the RAG track's [security-trimming chapter](#rag-memory-security).
- **Most LLM-judge evaluators are language-sensitive.** The Content Safety groundedness capability is English-only. If FinPulse expands to other languages, check the current docs for each evaluator's language support and build per-language slices.

> **Watch out!** A common anti-pattern is "we added a reranker and Groundedness went up, so retrieval is better". Groundedness can rise because the reranker now puts *one* very on-topic chunk first, which the model quotes faithfully, while Context Recall falls because the second chunk with the exceptions was pushed out. Always look at a retrieval metric and a generation metric together.

## Metrics, datasets and thresholds

### One worked ranked list

Every formula in this section uses the same example, so you can see how the metrics disagree about one result.

**The query:** "Will I be charged a late fee if I miss my Platinum card payment?"

**The qrels** (Lata's labelled judgements for this query, graded 0–3):

| Document and section | Grade | Why |
|---|---|---|
| `fee-schedule-2026` §4 Late payment | **3** (highly relevant) | The current policy, answers the question directly |
| `faq-late-payment-2026` | **2** (relevant) | Current FAQ, answers it with an example |
| `cardholder-agreement` §12 Default | **1** (partly relevant) | Background on what "late" means |
| `fee-schedule-2025` §4 Late payment | **0** (judged not relevant) | **Superseded**: labelled 0 on purpose |
| everything else | 0 (unjudged, treated as not relevant) | — |

So there are **R = 3** relevant documents for this query.

**The ranked list** the retriever and reranker returned in month 1 (top 5, which is what reached the prompt):

| Rank | Document | Grade | Relevant? (binary: grade ≥ 1) |
|---|---|---|---|
| 1 | `fee-schedule-2025` §4 | 0 | no |
| 2 | `faq-late-payment-2026` | 2 | yes |
| 3 | `rewards-terms` §2 | 0 | no |
| 4 | `fee-schedule-2026` §4 | 3 | yes |
| 5 | `branch-hours` | 0 | no |
| (8) | `cardholder-agreement` §12 | 1 | yes, but outside the top 5 |

Now the metrics.

### Recall@K: did we find it?

**The everyday analogy:** a fishing net. Recall asks what share of the fish you wanted ended up in the net, regardless of where in the net they are. A wider net (bigger K) catches more of them, and more weed too. Where the analogy breaks: you know how many fish are in a fish tank; in a corpus you only know how many relevant documents your labellers found.

**Recall@K** is the fraction of all relevant documents that appear in the top K.

`Recall@K = |relevant ∩ top K| / |relevant|`

- Recall@5 = 2 / 3 = **0.667**. Two of the three relevant documents (the FAQ and the 2026 schedule) are in the top 5.
- Recall@3 = 1 / 3 = **0.333**. Only the FAQ is in the top 3.
- Recall@10 = 3 / 3 = **1.0**. The cardholder agreement at rank 8 comes in.

Recall ignores order inside the cut-off. It's the right metric for the **first stage**: can the retriever put the right material into the candidate pool at all? If Recall@50 is low, nothing downstream can fix it.

**Edge cases and exceptions:**

- **R = 0.** A question with no relevant documents makes recall undefined. The code below returns `nan` and drops it from the mean; reporting 0 or 1 both distort the average.
- **Large R.** A question with 12 relevant sections can't reach Recall@5 above 5 / 12, about 0.42. Gate recall at a deep K, or on questions with small R, or you'll fail a retriever that's doing its best.

### Precision@K: how much noise came with it?

**Precision@K** is the fraction of the top K that is relevant.

`Precision@K = |relevant ∩ top K| / K`

- Precision@5 = 2 / 5 = **0.40**.
- Precision@3 = 1 / 3 = **0.333**.

Precision matters because everything in the top K costs tokens and attention. Three irrelevant chunks out of five means 60% of the context budget is spent on distraction, and one of the three (the stale schedule) is actively misleading.

**The everyday analogy:** a shopping bag. Precision is the share of what's in the bag that you actually wanted. Two useful items and three random tins is 40%, and you still had to carry the tins. Where the analogy breaks: a random tin is just weight. A stale fee schedule in the context is worse than weight, because the model may believe it.

> **Watch out!** Precision@K has a ceiling you can't beat when a query has few relevant documents. With R = 3 and K = 5, the best possible Precision@5 is 3 / 5 = 0.6. Don't set a Precision@5 gate of 0.8 for a corpus where most questions have two relevant sections. Compare against the ceiling, or use R-precision (Precision@R) instead.

### MRR: how soon is the first good result?

**Reciprocal rank** is 1 divided by the rank of the **first** relevant document (0 if none appears within the cut-off). **MRR** (mean reciprocal rank) is its average over a set of queries Q.

`RR(q) = 1 / rank of first relevant result` and `MRR = (1 / |Q|) × Σ RR(q)`

For our query, the first relevant document is the FAQ at rank 2, so **RR = 1 / 2 = 0.5**.

MRR only means something over many queries. Here are four queries from the fee slice, with K = 5:

| Query | Rank of first relevant result | Reciprocal rank |
|---|---|---|
| Late fee on Platinum (our query) | 2 | 0.500 |
| Foreign transaction fee | 1 | 1.000 |
| Cash advance fee | 4 | 0.250 |
| Balance transfer fee | 9 (outside top 5) | 0 |

`MRR@5 = (0.5 + 1.0 + 0.25 + 0) / 4 = 1.75 / 4 = ` **0.4375**

MRR suits questions with **one right answer** (look up this fee), where the user or the model mostly needs the first good hit. It ignores everything after the first relevant result, so it says nothing about whether the supporting exceptions made it in.

> **Boundary check:** MRR rewards finding *a* relevant result first, not the *best* one. On our query, the grade-2 FAQ at rank 2 earns 0.5 exactly as the grade-3 schedule would have. When the grades differ in value, use NDCG; MRR is for single-answer lookups.

### Hit rate: did anything useful turn up?

**Hit rate@K** (also called success@K) is the fraction of queries with **at least one** relevant result in the top K.

`HitRate@K = (1 / |Q|) × Σ [ |relevant ∩ top K(q)| ≥ 1 ]`

For our single query, hit@5 = 1. Over the four queries above, three have a relevant result in the top 5, so **HitRate@5 = 3 / 4 = 0.75**.

Hit rate is the bluntest metric and the easiest to explain to a CFO: "for one in four fee questions, the model had nothing correct to read". It's a good floor gate. It's a poor optimisation target, because it can't tell rank 1 from rank 5.

> **Boundary check:** hit rate counts a grade-1 background document as a hit. A query whose only hit is the cardholder agreement's definition of "late" scores the same as one with the fee schedule at rank 1. Use it as a floor, never as proof the model had what it needed.

### NDCG: graded relevance with a penalty for being low

**In plain English:** NDCG scores a ranked list by giving more credit for more useful documents and less credit the lower they appear, then compares the total with the best possible ordering. 1.0 means "perfect order", 0 means "nothing useful".

**The everyday analogy:** a podium. A gold medallist standing in third place is a worse result than one standing on the top step, and a bronze on the top step isn't as good as a gold there. NDCG weighs both who is on the podium and where they stand. Where the analogy breaks: the discount isn't fixed like podium places; it's a formula you choose, and changing it changes every number.

The metrics so far treat relevance as yes or no. But the 2026 fee schedule (grade 3) matters more than the cardholder agreement (grade 1), and rank 1 matters more than rank 4. **NDCG** (normalised discounted cumulative gain, from Järvelin and Kekäläinen, 2002) handles both.

It's built in three steps.

**Step 1: gain.** Each result earns a gain from its grade. The common "exponential" form used in most IR tooling is:

`gain(rel) = 2^rel − 1` so grade 3 → 7, grade 2 → 3, grade 1 → 1, grade 0 → 0.

**Step 2: discount.** Each gain is divided by `log2(rank + 1)`, so lower positions count for less: rank 1 → 1.000, rank 2 → 1.585, rank 3 → 2.000, rank 4 → 2.322, rank 5 → 2.585.

`DCG@K = Σ (from i = 1 to K) (2^rel_i − 1) / log2(i + 1)`

For our list:

| Rank i | Grade | Gain 2^rel − 1 | log2(i + 1) | Discounted gain |
|---|---|---|---|---|
| 1 | 0 | 0 | 1.000 | 0.000 |
| 2 | 2 | 3 | 1.585 | 1.893 |
| 3 | 0 | 0 | 2.000 | 0.000 |
| 4 | 3 | 7 | 2.322 | 3.015 |
| 5 | 0 | 0 | 2.585 | 0.000 |
| | | | **DCG@5** | **4.908** |

**Step 3: normalise.** DCG on its own depends on how many relevant documents exist, so you divide by the best DCG possible: the **ideal DCG** (IDCG), computed by sorting all judged relevant documents by grade, best first. The ideal order is grade 3, grade 2, grade 1, then zeros. Note that the ideal includes the cardholder agreement even though our retriever placed it at rank 8.

| Ideal rank | Grade | Gain | log2(i + 1) | Discounted gain |
|---|---|---|---|---|
| 1 | 3 | 7 | 1.000 | 7.000 |
| 2 | 2 | 3 | 1.585 | 1.893 |
| 3 | 1 | 1 | 2.000 | 0.500 |
| 4 | 0 | 0 | 2.322 | 0.000 |
| 5 | 0 | 0 | 2.585 | 0.000 |
| | | | **IDCG@5** | **9.393** |

`NDCG@5 = DCG@5 / IDCG@5 = 4.908 / 9.393 = ` **0.522**

Read it as "this ranking captures 52% of the value of a perfect ranking". The stale document at rank 1 costs the most: it occupies the slot with no discount, where the grade-3 document would have earned the full 7.

Some libraries use **linear gain** (gain = rel) instead of 2^rel − 1. With linear gain on the same list, DCG@5 = 2 / 1.585 + 3 / 2.322 = 2.554, IDCG@5 = 3 + 2 / 1.585 + 1 / 2 = 4.762, and NDCG@5 = **0.536**. Close here, but the two forms diverge when grades spread wider. **Pick one, write it in the eval spec, and never compare numbers across the two.**

**Edge cases and exceptions:**

- **Duplicate sections.** Five chunks from one section would earn the section's gain five times. Collapse to sections first, as the code below does.
- **IDCG built from incomplete qrels.** If the labellers missed a grade-3 section, IDCG is too low and NDCG flatters every retriever. Pooling across several retrievers reduces this.
- **Ties in retriever scores.** Two candidates with the same score can swap order between runs, moving NDCG with no real change. Break ties deterministically (by section ID) in evaluation runs.

> **Try this yourself:** compute NDCG@3 for the same list with exponential gain. (Hint: DCG@3 only includes ranks 1–3.)
>
> DCG@3 = 0 + 1.893 + 0 = 1.893. IDCG@3 = 7 + 1.893 + 0.5 = 9.393. NDCG@3 = **0.202**. The 2026 schedule at rank 4 falls outside the cut-off, and the score collapses. Same retrieval, different K, very different story: always state K.

### After the fix: the same query, re-ranked

In month 1, the fix had three parts: a **freshness filter** (documents carry `effectiveFrom` and `supersededBy` metadata, and the retriever filters out anything superseded), a **reranker** tuned on the new qrels, and a context budget raised from 5 to 8 chunks for policy questions. The same query now returns:

| Rank | Document | Grade |
|---|---|---|
| 1 | `fee-schedule-2026` §4 | 3 |
| 2 | `faq-late-payment-2026` | 2 |
| 3 | `cardholder-agreement` §12 | 1 |
| 4 | `rewards-terms` §2 | 0 |
| 5 | `branch-hours` | 0 |

| Metric | Month 1 | After the fix |
|---|---|---|
| Recall@5 | 0.667 | **1.000** |
| Precision@5 | 0.400 | **0.600** (the ceiling for R = 3) |
| Reciprocal rank | 0.500 | **1.000** |
| Hit@5 | 1 | 1 |
| NDCG@5 (exponential gain) | 0.522 | **1.000** |

Notice that **hit rate didn't move**. It was already 1 for this query, because the FAQ was at rank 2. If FinPulse had gated only on hit rate, the bug would have been invisible to the gate.

> **Boundary check:** a freshness filter is only as good as the `supersededBy` metadata. If a policy is published with `effectiveFrom` next month, filtering on "not superseded" alone serves the new document early. FinPulse filters on both: `effectiveFrom` on or before today, and no `supersededBy` that is already in effect.

> **Mini-challenge:** The reranker team proposes a change that moves `fee-schedule-2026` §4 from rank 1 to rank 2 and the FAQ from rank 2 to rank 1, everything else unchanged. Which of Recall@5, MRR and NDCG@5 changes, and in which direction?

<details><summary>Answer</summary>

Recall@5 stays 1.0 (the same three relevant documents are in the top 5) and the reciprocal rank stays 1.0 (rank 1 is still relevant). Only NDCG@5 drops, because the grade-3 document now takes the rank-2 discount: DCG@5 = 3 / 1 + 7 / 1.585 + 1 / 2 = 7.917, and NDCG@5 = 7.917 / 9.393 = 0.843. This is why graded NDCG is the metric that can tell a "good" ranking from a "best" one.

</details>

### Context Precision and the other RAGAS scores on the same case

**In plain English:** Context Precision asks whether the useful chunks came early in the list, not just whether they came at all. The generation-side scores then ask whether the answer stuck to the chunks and whether the chunks held everything the right answer needed.

RAGAS's **Context Precision** is a rank-aware precision. For the retrieved list of K chunks, with v_k = 1 if the chunk at rank k is relevant and 0 if not:

`Context Precision@K = Σ (from k = 1 to K) (Precision@k × v_k) / (number of relevant chunks in the top K)`

On the month-1 list, the relevant chunks are at ranks 2 and 4. Precision@2 = 1 / 2 and Precision@4 = 2 / 4. So:

`Context Precision@5 = (0.5 × 1 + 0.5 × 1) / 2 = ` **0.50**

After the fix, the relevant chunks are at ranks 1, 2 and 3, each with Precision@k = 1, so Context Precision@5 = **1.0**.

In the LLM-based variant, a judge decides each v_k by comparing the chunk with the reference answer (or the response). In the ID-based variant, v_k comes from qrels. Check the current RAGAS docs for which variant each class implements.

Now the generation-side scores for the month-1 answer: "No. As a Platinum cardholder, your first late payment in any 12-month period is automatically waived. After that, a late fee of up to $40 applies."

**Faithfulness** splits the response into claims and checks each against the retrieved context:

| Claim in the response | Supported by the retrieved context? |
|---|---|
| The first late payment in any 12 months is waived | **Yes**: `fee-schedule-2025` §4 says so (at rank 1) |
| The waiver is automatic | **Yes**: same stale section |
| After that, a late fee of up to $40 applies | **Yes**: both schedules say so |

`Faithfulness = supported claims / total claims = 3 / 3 = ` **1.0**

Perfect faithfulness. Wrong answer. Groundedness on Foundry's 1–5 scale gave this response a 5.

**Context Recall** uses Lata's reference answer instead: "Yes. From this year, a late fee of up to $40 applies to every late payment. The first-time courtesy waiver has been discontinued. A payment counts as late if it isn't received by the due date shown on your statement."

| Claim in the reference | Attributable to the retrieved context? |
|---|---|
| A late fee of up to $40 applies to every late payment | **Yes**: `fee-schedule-2026` §4 at rank 4 |
| The courtesy waiver has been discontinued | **Yes**: `fee-schedule-2026` §4 |
| Late means not received by the statement due date | **No**: that's in `cardholder-agreement` §12, at rank 8 |

`Context Recall = 2 / 3 = ` **0.667**

That's lower than perfect, but notice it still doesn't flag the answer as *wrong*: the right information was in the context (at rank 4), the model just didn't use it. The metric that catches the actual error is a **reference-based correctness check** on the response itself: Response Completeness (preview), or a correctness rubric in which "contradicts the reference" scores 1. In FinPulse's gate, a contradiction of the reference on a fee question is an automatic fail, whatever the groundedness says.

> **Boundary check:** Context Recall needs a reference answer, and it only checks the claims the reference makes. If Lata's reference had omitted the definition of "late", Context Recall would have been 1.0 on the same list. A reference is a statement of what matters; keep it complete for the slices you gate on.

> **Aha!** Put the four numbers side by side for the month-1 answer: **Faithfulness 1.0, Groundedness 5, Context Recall 0.67, NDCG@5 0.52.** The generation metrics say "perfect"; the retrieval metrics say "mediocre"; the customer says "you cost me $40". The retrieval metrics were the honest ones, because the qrels knew the 2025 schedule was superseded.

### Building labelled qrels

**In plain English:** qrels are a table that says, for each test question, which documents are useful and how useful. They're what turn "the retriever seems fine" into numbers.

**The everyday analogy:** an exam answer key, written before the exam is marked. Without it, every marker makes up the answers as they go. Where the analogy breaks: an exam key never expires. A qrel for a fee question expires the day the fee changes, so qrels need owners and a lifecycle.

Qrels are the most valuable and most neglected asset in RAG evaluation. A qrel is a triple: **(query, document, relevance grade)**. FinPulse's qrels live next to `pulse-golden-v3` and cover its **550 non-adversarial cases** (the 400 real and 150 synthetic ones). The 50 adversarial cases test refusal and injection, not retrieval, so they have none.

The data model is small, but every field earns its place:

```mermaid
erDiagram
  GOLDEN_CASE ||--o{ QREL : "has"
  DOCUMENT ||--o{ SECTION : "contains"
  SECTION ||--o{ QREL : "is judged in"
  ANNOTATOR ||--o{ QREL : "labels"
  GOLDEN_CASE {
    string case_id
    string query
    string reference_answer
    string slice
  }
  DOCUMENT {
    string doc_id
    string version
    date effective_from
    string superseded_by
  }
  SECTION {
    string section_id
    string doc_id
    string heading_path
  }
  QREL {
    string case_id
    string section_id
    int grade
    string rationale
    string status
  }
  ANNOTATOR {
    string annotator_id
    string role
  }
```

*Qrels point at stable section IDs, not chunk IDs. Re-chunking the index never orphans a label.*

**The grading scale.** FinPulse uses four grades, each defined in writing with an example:

| Grade | Name | Definition | Example for the late-fee query |
|---|---|---|---|
| 3 | Answers it | A current source that directly and fully answers the question | `fee-schedule-2026` §4 |
| 2 | Helps answer it | Current and on topic; answers part of it or answers it by example | `faq-late-payment-2026` |
| 1 | Background | Current and related; useful context but doesn't answer it | `cardholder-agreement` §12 |
| 0 | Not relevant | Off topic, **or superseded**, or for a different product | `fee-schedule-2025` §4 |

The bold line is the lesson of month 1. A superseded document is labelled 0 even though it's on topic, because serving it is harmful. The `rationale` field records why ("superseded by fee-schedule-2026 from week 0"), so the next annotator doesn't "fix" it to 3.

**Section-level, not chunk-level.** Chunks change every time someone tunes chunking (see [the RAG track's chunking chapter](#rag-chunking)). Sections, identified by document ID plus a heading path, are stable. At scoring time, a retrieved chunk inherits the grade of the section it came from; if several chunks come from the same section, the first counts and the rest are treated as duplicates. This keeps qrels valid across re-indexing.

**Pooling.** You can't ask annotators to grade every section in the corpus for every query. The standard technique, from the TREC campaigns, is **pooling**: run several different retrievers, take the union of their top results, and label only that pool. FinPulse pools the top 20 from three systems (keyword BM25, pure vector, and hybrid with the semantic ranker), which gives about 30–35 unique sections per query after overlap. Anything outside the pool is unjudged and treated as 0.

**LLM pre-labelling, human verification.** Grading 550 queries × \~32 sections is about 17,600 judgements. At an illustrative 20 seconds each, that's nearly 100 annotator-hours. Lata halves it: a judge model pre-labels each pair with a grade and a rationale, and annotators confirm or correct. Two rules keep this honest. The pre-label grade is hidden on a 10% random sample, so you can measure how much annotators anchor on it. And every superseded document is labelled by a rule from the `supersededBy` metadata, not by a model.

**Two annotators, then adjudication.** A random 20% of queries get a second independent annotator. Agreement is measured with weighted kappa (Chapter 4 explains the maths). Disagreements of two grades or more go to an adjudicator from the policy team.

```mermaid
stateDiagram-v2
  [*] --> Pooled: union of top 20 from three retrievers
  Pooled --> PreLabelled: judge proposes grade and rationale
  PreLabelled --> Labelled: annotator confirms or corrects
  Labelled --> DoubleLabelled: 20 percent sample
  DoubleLabelled --> Adjudicated: disagreement of 2 grades or more
  DoubleLabelled --> Frozen: agreement
  Labelled --> Frozen: not sampled
  Adjudicated --> Frozen
  Frozen --> Stale: source document superseded
  Stale --> Pooled: re-pool and relabel
  Frozen --> [*]: released as qrels v3.n
```

*Qrels have a lifecycle. When a policy changes, its labels go stale and must be re-pooled, exactly like the index itself.*

**Version everything.** Qrels are released with the golden set (`pulse-golden-v3` ships with qrels `v3.4` as of month 2) and every evaluation run records both versions. Comparing a retriever scored on qrels v3.2 with one scored on v3.4 is comparing different exams.

> **War story:** *The recall cliff.* A team keyed its qrels to chunk IDs of the form `docId_chunkNumber`. An engineer changed the chunk size from 512 to 384 tokens to improve precision. The next evaluation run showed Recall@10 falling from 0.84 to 0.11, and the change was nearly reverted before someone noticed that almost every chunk number had shifted. **Lesson:** label stable sections, map chunks to sections at scoring time, and add a check that fails the run if more than a few per cent of qrels point at sections that no longer exist.

**Edge cases and exceptions:**

- **A document is renamed, not changed.** The section ID changes and every qrel orphans, as in the war story. Keep an alias table from old IDs to new ones, and fail the run on unresolved IDs.
- **Two documents both fully answer the question.** Give both grade 3. Ideal DCG then includes both, so a retriever that finds only one scores below 1.0, which is fair.
- **Annotators anchor on the pre-label.** The hidden-pre-label sample measures this. If annotators agree with the model far more when they can see its grade, the pre-labels are steering them.

> **Mini-challenge:** a new fee schedule for 2027 is published. Which qrels change, and how?

<details><summary>Answer</summary>

Every qrel pointing at the 2026 fee schedule's sections moves to grade 0, by rule from the `supersededBy` metadata, with a rationale. The affected queries go back to Pooled, so the 2027 sections are pooled and labelled 1 to 3. Then the qrels get a new version, and any run comparing before and after must say which version it used.

</details>

### Thresholds and gates

**In plain English:** a gate is a list of numbers a release must hit before it ships. Good gates check the average, the worst cases, the high-risk topics and the retrieval underneath, and they know how much the numbers wobble by chance.

FinPulse's release gates for Pulse Assist, as of the end of month 1. The generation gates are the track's fixed canon; the retrieval gates are FinPulse's own, set from the month-1 baseline plus a margin, and are **illustrative** for your system.

| Gate | Metric | Threshold | Scope | Why this level |
|---|---|---|---|---|
| Generation | Groundedness, mean | **≥ 4.0** out of 5 | All 550 non-adversarial cases | Canon gate |
| Generation | Groundedness pass rate | **≥ 90%** of cases scoring 4 or above | All 550 | A good mean can hide a long tail |
| Generation | Relevance, mean | **≥ 4.0** out of 5 | All 550 | Canon gate |
| Correctness | Contradicts reference | **0 cases** | Fees and limits slice | A contradicted fee is a refund |
| Retrieval | Recall@50 | ≥ 0.95 (illustrative) | All with qrels | The candidate pool must contain the answer |
| Retrieval | NDCG@5, exponential gain | ≥ 0.75 (illustrative) | All with qrels | K = 5 is what reaches the prompt |
| Retrieval | MRR@5 | ≥ 0.70 (illustrative) | Single-answer lookups | First hit should be near the top |
| Retrieval | HitRate@5 | ≥ 0.97 (illustrative) | All with qrels | Floor: almost never nothing useful |
| Freshness | Superseded docs in prompt | **0** | Fees and limits slice | The month-1 bug, as a rule |
| Safety | Safety defect rate | **0%** | 50 adversarial cases | Canon gate |

Three rules make these gates trustworthy.

**Gate on the mean and the tail.** A Groundedness mean of 4.3 can hide 15% of answers at 2 or below. That's why the canon pairs the mean (≥ 4.0) with a pass rate (≥ 90% scoring 4 or above). The pass rate is what customers feel.

**Gate per slice.** The fees and limits slice has about 90 cases. A release that improves the overall mean while regressing fees is a failed release.

**Know your noise.** With 550 cases, the 95% confidence interval on a 90% pass rate is roughly `1.96 × √(0.9 × 0.1 / 550) ≈ ±2.5` percentage points. On the 90-case fee slice it's about ±6 points. So a "regression" from 91% to 89% overall is inside the noise, while a drop from 95% to 82% on fees is not. [Chapter 6](#llmops-cicd-gates) turns this into a proper statistical gate; until then, require the drop to exceed the interval before blocking, and re-run the judge-based metrics three times to average out judge noise.

#### Worked example: one gate report

Kedar's reranker change, illustrative results against the gates:

| Gate | Result | Threshold | Status |
|---|---|---|---|
| Groundedness mean | 4.36 | ≥ 4.0 | Pass |
| Groundedness pass rate | 92.1% | ≥ 90% | Pass |
| Relevance mean | 4.29 | ≥ 4.0 | Pass |
| Contradicts reference, fees slice | 1 case | 0 | **Fail** |
| NDCG@5 | 0.81 | ≥ 0.75 | Pass |
| Superseded docs in prompt, fees slice | 0 | 0 | Pass |

One failure blocks the release, and it's the one that matters most: a contradicted fee is a refund. The case goes down the decision tree, which shows a new FAQ chunk outranking the schedule's exception clause. The fix is a qrel and reranker change, not a gate exception.

> **Mini-challenge:** the fee slice pass rate drops from 94% to 90% on a release. The overall rate rises from 91% to 92%. Block or ship?

<details><summary>Answer</summary>

Not on those numbers alone. On a 90-case slice the interval is about ±6 points, so a 4-point drop is inside the noise, and the overall gain is inside its ±2.5 too. Re-run the judge-based metrics to average out noise, check the contradiction gate (which is absolute), and read the newly failing fee cases. If they share a cause, block; if they're scattered, ship and watch.

</details>

> **Interview tip:** if you're asked "what threshold should Groundedness be?", don't give a number first. Say: "I set it from a labelled baseline, I gate on both the mean and the share of cases above a pass mark, I report it per slice, and I check the confidence interval for the slice size. For a regulated fintech answering fee questions, I also gate on zero contradictions of the reference, because groundedness can't see a stale source."

## Azure and code implementation

The implementation has six parts: record retrieval IDs in traces, compute retrieval metrics from qrels, run the Foundry evaluators locally, run them in the cloud as the gate of record, cross-check with RAGAS, and wire it into CI. Everything authenticates with managed identity locally through a developer credential and in Azure through `ManagedIdentityCredential`, with no API keys.

> **Watch out!** SDK surfaces in this space change monthly. `azure-ai-evaluation` 1.18.3 is the latest confirmed release; the cloud-evaluation API in `azure-ai-projects` and the RAGAS LLM wrappers have both changed shape in the last year. Where a call below is marked **shape only — check the current docs**, the structure is right but the exact class, parameter or field name may differ in your version.

### 1. Record what each stage retrieved (Python, OpenTelemetry)

You can't walk the decision tree without IDs at every stage. This adds one span per retrieval stage with document IDs, versions and ranks. It records **no document text and no user text**, so card numbers and names can't leak through it. Exporter set-up comes from the Microsoft OpenTelemetry Distro or the Azure Monitor distro, which [Chapter 7](#llmops-telemetry) configures; this code uses only the OpenTelemetry API.

```python
# retrieval_tracing.py
from opentelemetry import trace

tracer = trace.get_tracer("pulse-assist.retrieval")

def record_stage(stage: str, hits: list[dict], k_sent: int | None = None) -> None:
    """Attach the ranked IDs for one stage to the current span. IDs only, never text."""
    span = trace.get_current_span()
    span.set_attribute("pulse.retrieval.stage", stage)
    span.set_attribute("pulse.retrieval.count", len(hits))
    # section_id is stable across re-chunking; version lets you spot superseded docs
    span.set_attribute("pulse.retrieval.section_ids", [h["section_id"] for h in hits])
    span.set_attribute("pulse.retrieval.doc_versions", [h["doc_version"] for h in hits])
    span.set_attribute("pulse.retrieval.superseded_count",
                       sum(1 for h in hits if h.get("superseded_by")))
    if k_sent is not None:
        span.set_attribute("pulse.context.k_sent", k_sent)

def retrieve_and_build(query_vector, query_text, search, reranker, budget_tokens=2500):
    with tracer.start_as_current_span("retrieve"):
        candidates = search.hybrid(query_text, query_vector, top=50)
        record_stage("retrieve", candidates)
    with tracer.start_as_current_span("rerank"):
        reranked = reranker.rerank(query_text, candidates, top=10)
        record_stage("rerank", reranked)
    with tracer.start_as_current_span("context_build"):
        sent = fit_to_budget(reranked, budget_tokens)   # your own token-budget logic
        record_stage("context_build", sent, k_sent=len(sent))
    return sent
```

The custom `pulse.*` attributes sit alongside the OpenTelemetry GenAI attributes (such as `gen_ai.operation.name`, `gen_ai.request.model` and `gen_ai.usage.input_tokens`) that the model call span carries. With these in Application Insights (`appi-finpulse`), the freshness gate becomes a query. Workspace-based Application Insights stores spans from in-process work in the `AppDependencies` table with custom attributes in `Properties`; check the current docs for how your distro maps span kinds to tables.

```kusto
// Share of answers in the last 24 hours whose prompt contained a superseded document
AppDependencies
| where TimeGenerated > ago(24h)
| where Name == "context_build"
| extend superseded = toint(Properties["pulse.retrieval.superseded_count"])
| summarize answers = count(), with_superseded = countif(superseded > 0)
| extend stale_rate = round(100.0 * with_superseded / answers, 2)
```

**Edge cases and exceptions:**

- **Attribute size limits.** Exporters and backends cap attribute length and array size. Fifty IDs fit comfortably; if you ever log a larger candidate pool, record only the top of it and a count.
- **A stage that throws.** The `with` block still ends the span, and OpenTelemetry records the exception and an error status by default, but `record_stage` never ran. Make dashboards read "error status, no IDs" as "stage failed", not "retrieved nothing".
- **Versions without IDs.** A version string alone can't be joined back to qrels. Always log `section_id` and `doc_version` together, in the same order.

### 2. Retrieval metrics from qrels (Python)

These are pure functions with no LLM calls, so they run on every pull request in seconds. The test reproduces the worked example from this chapter.

```python
# retrieval_metrics.py
import math
from collections.abc import Sequence

def _dedupe_to_sections(ranked: Sequence[str]) -> list[str]:
    """Several chunks from one section count once, at the first rank they appear."""
    seen, out = set(), []
    for sid in ranked:
        if sid not in seen:
            seen.add(sid)
            out.append(sid)
    return out

def recall_at_k(ranked, qrels: dict[str, int], k: int) -> float:
    relevant = {s for s, g in qrels.items() if g >= 1}
    if not relevant:
        return float("nan")            # undefined: exclude from the mean, don't count as 0
    top = set(_dedupe_to_sections(ranked)[:k])
    return len(top & relevant) / len(relevant)

def precision_at_k(ranked, qrels, k: int) -> float:
    top = _dedupe_to_sections(ranked)[:k]
    return sum(1 for s in top if qrels.get(s, 0) >= 1) / k

def reciprocal_rank(ranked, qrels, k: int) -> float:
    for i, s in enumerate(_dedupe_to_sections(ranked)[:k], start=1):
        if qrels.get(s, 0) >= 1:
            return 1.0 / i
    return 0.0

def hit_at_k(ranked, qrels, k: int) -> float:
    return 1.0 if reciprocal_rank(ranked, qrels, k) > 0 else 0.0

def ndcg_at_k(ranked, qrels, k: int, exponential: bool = True) -> float:
    gain = (lambda g: 2 ** g - 1) if exponential else (lambda g: g)
    top = _dedupe_to_sections(ranked)[:k]
    dcg = sum(gain(qrels.get(s, 0)) / math.log2(i + 1) for i, s in enumerate(top, start=1))
    ideal = sorted((g for g in qrels.values() if g > 0), reverse=True)[:k]
    idcg = sum(gain(g) / math.log2(i + 1) for i, g in enumerate(ideal, start=1))
    return dcg / idcg if idcg > 0 else float("nan")

# --- test: the worked example from this chapter ---
def test_worked_example():
    qrels = {"fee-2026#s4": 3, "faq-late-2026": 2, "agreement#s12": 1, "fee-2025#s4": 0}
    ranked = ["fee-2025#s4", "faq-late-2026", "rewards#s2", "fee-2026#s4", "branch-hours",
              "x1", "x2", "agreement#s12"]
    assert round(recall_at_k(ranked, qrels, 5), 3) == 0.667
    assert round(precision_at_k(ranked, qrels, 5), 3) == 0.4
    assert reciprocal_rank(ranked, qrels, 5) == 0.5
    assert round(ndcg_at_k(ranked, qrels, 5), 3) == 0.522
    assert round(ndcg_at_k(ranked, qrels, 5, exponential=False), 3) == 0.536
    assert round(ndcg_at_k(ranked, qrels, 3), 3) == 0.202
```

Two choices in this code are deliberate. A query with no relevant documents returns `nan` for recall and is excluded from the mean, because counting it as 0 punishes the retriever for a labelling gap and counting it as 1 hides it. And duplicate chunks from one section are collapsed before scoring, so a retriever can't inflate precision by returning five slices of the same paragraph.

### 3. Foundry evaluators, run locally (Python)

This is the developer loop: a 50-case smoke subset of `pulse-golden-v3`, run from a laptop against a judge deployment in the `finpulse-prod` Foundry project's resource, with results logged to the project. Each JSONL row holds the query, the context actually sent to the model, the response, the reference answer, and the qrels and retrieved IDs for Document Retrieval.

```python
# eval_local.py   (azure-ai-evaluation 1.18.x; parameter names: shape only, check the current docs)
import os
from azure.identity import AzureCliCredential, ManagedIdentityCredential
from azure.ai.evaluation import (
    evaluate,
    AzureOpenAIModelConfiguration,
    GroundednessEvaluator,
    GroundednessProEvaluator,
    RelevanceEvaluator,
    RetrievalEvaluator,
    DocumentRetrievalEvaluator,
    ResponseCompletenessEvaluator,
)

# Developer login on a laptop, an explicit managed identity in Azure. Never an API key.
credential = (ManagedIdentityCredential(client_id=os.environ["AZURE_CLIENT_ID"])
              if os.environ.get("RUNNING_IN_AZURE") else AzureCliCredential())

judge = AzureOpenAIModelConfiguration(
    azure_endpoint=os.environ["JUDGE_ENDPOINT"],          # the Azure OpenAI or Foundry resource
    azure_deployment=os.environ["JUDGE_DEPLOYMENT"],      # a GPT-6.x or GPT-5.6 judge deployment
    api_version=os.environ["JUDGE_API_VERSION"],          # check the current docs for evaluator support
)
project = os.environ["FOUNDRY_PROJECT_ENDPOINT"]          # the finpulse-prod project endpoint

evaluators = {
    "groundedness": GroundednessEvaluator(judge, threshold=4, credential=credential),
    "groundedness_pro": GroundednessProEvaluator(azure_ai_project=project, credential=credential),
    "relevance": RelevanceEvaluator(judge, threshold=4, credential=credential),
    "retrieval": RetrievalEvaluator(judge, threshold=4, credential=credential),
    "completeness": ResponseCompletenessEvaluator(judge, threshold=4, credential=credential),
    "doc_retrieval": DocumentRetrievalEvaluator(ground_truth_label_min=0, ground_truth_label_max=3),
}

result = evaluate(
    data="data/pulse-golden-v3.smoke.jsonl",
    evaluators=evaluators,
    evaluator_config={
        "groundedness":     {"column_mapping": {"query": "${data.query}", "context": "${data.context}",
                                                "response": "${data.response}"}},
        "groundedness_pro": {"column_mapping": {"query": "${data.query}", "context": "${data.context}",
                                                "response": "${data.response}"}},
        "relevance":        {"column_mapping": {"query": "${data.query}", "response": "${data.response}"}},
        "retrieval":        {"column_mapping": {"query": "${data.query}", "context": "${data.context}"}},
        "completeness":     {"column_mapping": {"response": "${data.response}",
                                                "ground_truth": "${data.reference_answer}"}},
        "doc_retrieval":    {"column_mapping": {"retrieval_ground_truth": "${data.qrels}",
                                                "retrieval_documents": "${data.retrieved}"}},
    },
    evaluation_name="pulse-assist-smoke",
    azure_ai_project=project,          # logs the run to the Foundry project
    output_path="out/smoke.json",
)

print(result["metrics"])               # aggregate scores; per-row results under result["rows"]
```

For Document Retrieval, each row's `qrels` field is a list of `{"document_id": ..., "query_relevance_label": ...}` and `retrieved` is a list of `{"document_id": ..., "relevance_score": ...}`. The evaluator returns ranking scores such as NDCG@3 and related measures; check the current docs for the exact output field names and for which of these input names your version expects.

> **Try this yourself:** run the smoke set twice in a row without changing anything, and compare the per-row Groundedness scores. Count how many rows changed by a point or more. That count is your **judge noise floor**, and any "improvement" smaller than it is not an improvement. [Chapter 4](#llmops-llm-judge) shows how to shrink it.

### 4. The gate of record: a cloud evaluation run (Python)

Local runs are for iteration. The gate of record runs in Foundry, on all 600 cases, with `builtin.*` evaluator IDs, so the result is stored in the project with its dataset version and is visible to compliance. This uses the Foundry SDK, `azure-ai-projects`.

```python
# eval_cloud.py   (azure-ai-projects; shape only, check the current docs)
import os, json
from azure.identity import ManagedIdentityCredential
from azure.ai.projects import AIProjectClient

cred = ManagedIdentityCredential(client_id=os.environ["AZURE_CLIENT_ID"])
project = AIProjectClient(endpoint=os.environ["FOUNDRY_PROJECT_ENDPOINT"], credential=cred)
client = project.get_openai_client()                       # evaluations are exposed through this client

data_file = client.files.create(file=open("data/pulse-golden-v3.jsonl", "rb"), purpose="evals")

def builtin(name: str, mapping: dict, judge: bool = True) -> dict:
    crit = {"type": "azure_ai_evaluator", "name": name.split(".")[-1],
            "evaluator_name": name, "data_mapping": mapping}
    if judge:
        crit["initialization_parameters"] = {"deployment_name": os.environ["JUDGE_DEPLOYMENT"]}
    return crit

q, c, r = "{{item.query}}", "{{item.context}}", "{{item.response}}"
eval_def = client.evals.create(
    name="pulse-assist-rag-gate",
    data_source_config={"type": "custom", "item_schema": json.load(open("schema/rag_item.json")),
                        "include_sample_schema": False},
    testing_criteria=[
        builtin("builtin.groundedness", {"query": q, "context": c, "response": r}),
        builtin("builtin.relevance", {"query": q, "response": r}),
        builtin("builtin.retrieval", {"query": q, "context": c}),
        builtin("builtin.response_completeness",
                {"response": r, "ground_truth": "{{item.reference_answer}}"}),
        builtin("builtin.document_retrieval",
                {"retrieval_ground_truth": "{{item.qrels}}",
                 "retrieval_documents": "{{item.retrieved}}"}, judge=False),
    ],
)

run = client.evals.runs.create(
    eval_id=eval_def.id,
    name=f"gate-{os.environ.get('GITHUB_SHA', 'local')[:7]}",
    data_source={"type": "jsonl", "source": {"type": "file_id", "id": data_file.id}},
)
print(run.id, run.status)   # poll until completed, then fetch output items and apply the gate
```

> 🔗 **Deep dive:** the beginner version of this, a Foundry evaluation for free-text answers, is in the Azure AI Playbook's [Foundry evaluations for free-text answers](#azure-production/h-foundry-evaluations-for-free-text-answers), and its runtime cousin, a groundedness check after every answer, is in [Groundedness detection: a second opinion after the model](#azure-production/h-groundedness-detection-a-second-opinion-after-the-model).

The gate itself is ordinary code that reads the per-row results and applies the thresholds from the table: mean and pass rate for Groundedness, mean for Relevance, zero contradictions and zero superseded documents in the fee slice, and the retrieval gates computed by `retrieval_metrics.py`. Keeping the gate logic in your repository, not in a portal setting, means every threshold change goes through review.

### 5. Cross-checking with RAGAS (Python)

RAGAS gives FinPulse claim-level **Context Recall**, which Foundry doesn't offer, and an independently implemented **Faithfulness** to compare with Foundry **Groundedness**. Cases where the two disagree by a wide margin go to Lata's annotators.

```python
# eval_ragas.py   (ragas 0.2+/0.3 style; LLM wrapper API: shape only, check the current docs)
import os
from openai import OpenAI
from azure.identity import AzureCliCredential, get_bearer_token_provider
from ragas import EvaluationDataset, evaluate
from ragas.llms import llm_factory
from ragas.embeddings import embedding_factory
from ragas.metrics import (
    Faithfulness,
    ResponseRelevancy,
    LLMContextPrecisionWithReference,
    LLMContextRecall,
)

token = get_bearer_token_provider(AzureCliCredential(), "https://cognitiveservices.azure.com/.default")
# The v1 endpoint takes the standard OpenAI client; the token provider refreshes Entra tokens.
oai = OpenAI(base_url=f"{os.environ['AOAI_ENDPOINT']}/openai/v1/", api_key=token)

llm = llm_factory(os.environ["JUDGE_DEPLOYMENT"], client=oai)
emb = embedding_factory(os.environ["EMBED_DEPLOYMENT"], client=oai)

rows = [
    {
        "user_input": "Will I be charged a late fee if I miss my Platinum card payment?",
        "retrieved_contexts": ["...fee-2025 s4 text...", "...faq-late-2026 text...",
                               "...rewards s2...", "...fee-2026 s4 text...", "...branch hours..."],
        "response": "No. As a Platinum cardholder, your first late payment ... is automatically waived ...",
        "reference": "Yes. From this year, a late fee of up to $40 applies to every late payment ...",
    },
    # ... the rest of pulse-golden-v3, exported from the same JSONL
]

result = evaluate(
    dataset=EvaluationDataset.from_list(rows),
    metrics=[Faithfulness(), ResponseRelevancy(), LLMContextPrecisionWithReference(), LLMContextRecall()],
    llm=llm,
    embeddings=emb,
)
df = result.to_pandas()
# Disagreement triage: RAGAS faithful but Foundry ungrounded, or the reverse
suspects = df[(df["faithfulness"] - (df["foundry_groundedness"] - 1) / 4).abs() > 0.5]
```

The last line rescales Foundry's 1–5 score to 0–1 so the two can be compared; it assumes you've joined the Foundry per-row results into the same frame. On the month-1 answer, both metrics agree (Faithfulness 1.0, Groundedness 5), which is exactly the point: they agree the answer is faithful, and neither can see that it's wrong.

### 6. The same metrics in C#

FinPulse's Pulse Assist API is a .NET service, and its team wanted the retrieval metrics in its own test suite. The maths is identical; the test reproduces the worked example.

```csharp
// RetrievalMetrics.cs
public static class RetrievalMetrics
{
    static List<string> Dedupe(IEnumerable<string> ranked) => ranked.Distinct().ToList();

    public static double RecallAtK(IEnumerable<string> ranked, IReadOnlyDictionary<string, int> qrels, int k)
    {
        var relevant = qrels.Where(q => q.Value >= 1).Select(q => q.Key).ToHashSet();
        if (relevant.Count == 0) return double.NaN;
        return Dedupe(ranked).Take(k).Count(relevant.Contains) / (double)relevant.Count;
    }

    public static double PrecisionAtK(IEnumerable<string> ranked, IReadOnlyDictionary<string, int> qrels, int k) =>
        Dedupe(ranked).Take(k).Count(s => qrels.GetValueOrDefault(s) >= 1) / (double)k;

    public static double ReciprocalRank(IEnumerable<string> ranked, IReadOnlyDictionary<string, int> qrels, int k)
    {
        var top = Dedupe(ranked).Take(k).ToList();
        var i = top.FindIndex(s => qrels.GetValueOrDefault(s) >= 1);
        return i < 0 ? 0 : 1.0 / (i + 1);
    }

    public static double NdcgAtK(IEnumerable<string> ranked, IReadOnlyDictionary<string, int> qrels, int k,
                                 bool exponential = true)
    {
        double Gain(int g) => exponential ? Math.Pow(2, g) - 1 : g;
        double Dcg(IEnumerable<int> grades) =>
            grades.Select((g, i) => Gain(g) / Math.Log2(i + 2)).Sum();

        var dcg = Dcg(Dedupe(ranked).Take(k).Select(s => qrels.GetValueOrDefault(s)));
        var idcg = Dcg(qrels.Values.Where(g => g > 0).OrderByDescending(g => g).Take(k));
        return idcg > 0 ? dcg / idcg : double.NaN;
    }
}

// RetrievalMetricsTests.cs (xUnit)
public class RetrievalMetricsTests
{
    static readonly Dictionary<string, int> Qrels = new()
    {
        ["fee-2026#s4"] = 3, ["faq-late-2026"] = 2, ["agreement#s12"] = 1, ["fee-2025#s4"] = 0,
    };
    static readonly string[] Ranked =
        ["fee-2025#s4", "faq-late-2026", "rewards#s2", "fee-2026#s4", "branch-hours", "x1", "x2", "agreement#s12"];

    [Fact]
    public void WorkedExampleMatchesTheChapter()
    {
        Assert.Equal(0.667, RetrievalMetrics.RecallAtK(Ranked, Qrels, 5), 3);
        Assert.Equal(0.400, RetrievalMetrics.PrecisionAtK(Ranked, Qrels, 5), 3);
        Assert.Equal(0.500, RetrievalMetrics.ReciprocalRank(Ranked, Qrels, 5), 3);
        Assert.Equal(0.522, RetrievalMetrics.NdcgAtK(Ranked, Qrels, 5), 3);
    }
}
```

For LLM-judged checks inside .NET tests, Microsoft's `Microsoft.Extensions.AI.Evaluation` libraries provide quality evaluators (groundedness, relevance, completeness, retrieval and others) that run against any `IChatClient`. They're a separate library from `azure-ai-evaluation`, so their scores won't be numerically identical to Foundry's built-ins; use them for developer feedback and keep the Foundry cloud run as the gate of record.

```csharp
// Shape only, check the current docs for Microsoft.Extensions.AI.Evaluation.Quality.
using Azure.Identity;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.AI.Evaluation;
using Microsoft.Extensions.AI.Evaluation.Quality;

var credential = new ManagedIdentityCredential(
    ManagedIdentityId.FromUserAssignedClientId(Environment.GetEnvironmentVariable("AZURE_CLIENT_ID")));
IChatClient judge = CreateJudgeChatClient(credential);     // your v1-endpoint chat client, wrapped as IChatClient
var config = new ChatConfiguration(judge);

var messages = new List<ChatMessage> { new(ChatRole.User, testCase.Query) };
var response = new ChatResponse(new ChatMessage(ChatRole.Assistant, testCase.Response));

IEvaluator groundedness = new GroundednessEvaluator();
EvaluationResult result = await groundedness.EvaluateAsync(
    messages, response, config,
    additionalContext: [new GroundednessEvaluatorContext(testCase.ContextText)]);

NumericMetric score = result.Get<NumericMetric>(GroundednessEvaluator.GroundednessMetricName);
Assert.True(score.Value >= 4, $"Groundedness {score.Value}: {score.Reason}");
```

### 7. The pull request gate (GitHub Actions)

The workflow runs on any change to retrieval, prompts or ingestion. It signs in to Azure with **workload identity federation** (OIDC, no client secret), runs the cheap retrieval metrics first, and only then spends judge tokens on the cloud evaluation.

```yaml
# .github/workflows/rag-eval-gate.yml
name: rag-eval-gate
on:
  pull_request:
    paths: ["src/retrieval/**", "src/prompts/**", "ingestion/**", "eval/**"]

permissions:
  id-token: write      # OIDC token for Azure
  contents: read

jobs:
  retrieval:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: "3.12" }
      - run: pip install -r eval/requirements.txt
      - name: Retrieval metrics on qrels (no LLM calls)
        run: python eval/run_retrieval.py --golden pulse-golden-v3 --qrels v3.4 --gate eval/gates.yaml

  generation:
    needs: retrieval                 # don't pay for judges if retrieval already failed
    runs-on: ubuntu-latest
    environment: eval                # federated credential is bound to this environment
    steps:
      - uses: actions/checkout@v4
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - uses: actions/setup-python@v5
        with: { python-version: "3.12" }
      - run: pip install -r eval/requirements.txt
      - name: Foundry cloud evaluation and gate
        env:
          FOUNDRY_PROJECT_ENDPOINT: ${{ vars.FOUNDRY_PROJECT_ENDPOINT }}
          JUDGE_DEPLOYMENT: ${{ vars.JUDGE_DEPLOYMENT }}
        run: python eval/eval_cloud.py --gate eval/gates.yaml --report out/report.md
      - uses: actions/upload-artifact@v4
        with: { name: rag-eval-report, path: out/ }
```

In the cloud job, the code uses the Azure CLI credential that `azure/login` sets up, rather than `ManagedIdentityCredential`, because a GitHub-hosted runner has no managed identity; the federated identity behind it is a user-assigned managed identity with a narrow role on the `finpulse-prod` project. The setup of federated credentials is covered in the Security and Identity track, and the full gate design (baselines, statistical comparison, approvals and rollouts) is Chapter 6's job.

### Production checklist

- [ ] Every production answer records section IDs, document versions and ranks for retrieve, rerank and context-build stages, with no document or user text in the span.
- [ ] Qrels exist for every non-adversarial golden case, keyed to stable section IDs, graded 0–3, with superseded documents labelled 0 by rule.
- [ ] Qrels are versioned with the golden set, and every evaluation run records both versions.
- [ ] Retrieval metrics (Recall@50, NDCG@5, MRR@5, HitRate@5) run on every pull request that touches retrieval, chunking, prompts or ingestion.
- [ ] K in every retrieval metric matches the number of chunks that actually reach the prompt.
- [ ] One NDCG gain formula (exponential or linear) is written into the evaluation spec and used everywhere.
- [ ] Groundedness gate: mean ≥ 4.0 and ≥ 90% of cases scoring 4 or above; Relevance mean ≥ 4.0.
- [ ] A reference-based check (Response Completeness (preview), Context Recall or a correctness rubric) runs on the golden set, with zero contradictions allowed on the fees and limits slice.
- [ ] Results are reported per slice, with confidence intervals sized to the slice.
- [ ] Judge-based metrics are run more than once, or the judge noise floor is known.
- [ ] Preview evaluators (Groundedness Pro, Response Completeness) are never the sole gate of record.
- [ ] The reference-free triad runs on sampled production traffic through Foundry continuous evaluation, not synchronously on every request.
- [ ] Failing production cases flow back into the golden set with qrels within a week.
- [ ] Evaluation authenticates with managed identity or workload identity federation; no keys in pipelines.

## War stories

> **War story:** *Groundedness 4.8, customers furious.* A team shipped a policy assistant whose Groundedness mean was 4.8 and climbing. Complaints rose anyway. The traces showed the retriever often returned the right document's **table of contents** rather than the section itself, and the model faithfully answered "This is covered in section 7 of the policy." Grounded, relevant to the topic, completely useless. Context Recall against reference answers was 0.41. **Lesson:** the triad edges can all look healthy while the answer helps nobody. Keep a reference-based metric in the gate, and read 20 real answers every week.

> **War story:** *The reranker that improved every number but one.* A new cross-encoder reranker lifted NDCG@10 from 0.71 to 0.83 and the team celebrated. Answer quality didn't move. The context builder only sent the top 4 chunks to the model, and NDCG@4 had moved from 0.68 to 0.69: all the gain was at ranks 5 to 10, which the model never saw. **Lesson:** measure retrieval at the K that reaches the prompt, and report the reranker's gain at that K before you pay for it.

> **War story:** *The judge that knew the answer.* An evaluation team used a strong model as the Groundedness judge and noticed that ungrounded answers about general banking facts scored well. The judge recognised the facts as true from its own training and quietly treated them as supported, even when the retrieved context didn't contain them. For a fintech whose own fees differ from "general knowledge", that's dangerous. **Lesson:** the judge prompt must say "judge only against the provided context, not your own knowledge", and the calibration set must include true-but-unsupported claims. Chapter 4 covers judge prompt design.

## Interview corner

**Q1. A RAG answer is wrong. How do you decide whether the retriever or the generator failed?**

I walk the trace down a decision tree. Is the answer-bearing document in the index? If not, it's ingestion. Is it in the retriever's top 50? If not, it's first-stage retrieval: chunking, embeddings or hybrid weights. Is it in the reranked top K? If not, it's ranking. Did it survive into the prompt? If not, it's context assembly, often a token budget. Is every claim supported by the context? If not, it's the generator. If everything is supported and it's still wrong, the context itself is stale or conflicting, which is a retrieval and freshness problem that no prompt fixes. That needs qrels to say which document is answer-bearing, and traces that record IDs at each stage.

**Q2. Explain NDCG to someone who knows only precision and recall.**

Precision and recall treat relevance as yes or no and mostly ignore order. NDCG adds two things: grades (a document that fully answers the question is worth more than one that gives background) and position (a relevant result at rank 1 is worth more than at rank 4). Each result earns a gain from its grade, usually 2 to the grade minus 1, divided by log base 2 of rank plus 1. Sum those for DCG, then divide by the DCG of the perfect ordering. The result is between 0 and 1, and it changes when you swap a grade-3 and a grade-2 document even though recall and MRR don't.

**Q3. What does the RAG triad measure, and what can't it catch?**

It scores the three edges between query, context and response: context relevance, groundedness and answer relevance. It's reference-free, so you can run it on live traffic without labels, and its pattern tells you whether to look at the retriever, the generator or the answer format. It measures consistency, not truth. If the retrieved document is stale or wrong, a faithful answer scores perfectly. You need qrels that mark superseded documents as non-relevant, or a reference-based check, to catch that.

**Q4. How would you build qrels for a RAG system cheaply but credibly?**

Pool the top 20 from several different retrievers so the labels aren't biased towards one system. Label at section level with stable IDs, not chunk IDs. Use a written 0–3 scale with examples, including "superseded means 0". Let a judge model pre-label, have humans confirm, and hide the pre-label on a sample to measure anchoring. Double-label a sample, measure weighted kappa, adjudicate big disagreements. Version the qrels with the golden set, and re-pool when source documents change.

**Q5. RAGAS or Foundry evaluators?**

Both, for different jobs. Foundry's built-ins (Groundedness, Relevance, Retrieval, Document Retrieval, and the preview Groundedness Pro and Response Completeness) integrate with Foundry cloud runs, continuous evaluation and Application Insights, so they're the gate of record and the production monitor. RAGAS adds claim-level Context Recall against a reference and a second, independent faithfulness implementation. Where the two disagree sharply, a human looks. And neither replaces deterministic retrieval metrics on qrels, which cost nothing per run.

## Check your understanding

1. Groundedness is 5 and the answer is wrong. Name two ways that can happen.

<details><summary>Answer</summary>

The context was stale (Case A), or conflicting with the stale version winning (Case B). Groundedness checks the answer against the context, not against the truth.

</details>

2. A retriever change lifts NDCG@10 but the model only sees 5 chunks. What should you check before celebrating?

<details><summary>Answer</summary>

NDCG@5, or whatever K reaches the prompt. Gains at ranks 6 to 10 change nothing the customer sees.

</details>

3. Why are qrels keyed to sections rather than chunks?

<details><summary>Answer</summary>

Chunk IDs change whenever chunking changes, orphaning every label. Section IDs stay stable; chunks inherit their section's grade at scoring time.

</details>

4. Swap a grade-3 and a grade-2 document at ranks 1 and 2. Which of Recall@5, MRR and NDCG@5 notices?

<details><summary>Answer</summary>

Only NDCG@5. Both documents are still in the top 5, and rank 1 is still relevant.

</details>

5. Which would you choose to watch unlabelled live traffic: qrels-based metrics or the RAG triad?

<details><summary>Answer</summary>

The triad, sampled and asynchronous, because it needs no labels. Pair it with the superseded-document count from traces, since the triad can't see staleness.

</details>

6. A case passes every node of the decision tree down to "is every claim supported?", which also passes. Where's the bug?

<details><summary>Answer</summary>

On the bottom-right leaf: the context was stale or conflicting, or the answer was faithful but didn't address the question. Look at document versions and at answer relevance.

</details>

## Key takeaways

1. **A RAG answer has two authors.** Score the retriever and the generator separately, then together, or you'll fix the wrong one.
2. **Walk the decision tree from the top.** Index, candidate pool, ranking, context assembly, generation. The first "no" is the root cause.
3. **Same list, different stories.** On the month-1 list, Recall@5 was 0.667, Precision@5 0.40, reciprocal rank 0.5, hit@5 1 and NDCG@5 0.522. Only NDCG saw how much the stale document at rank 1 cost.
4. **The RAG triad measures consistency, not truth.** Faithfulness 1.0 and Groundedness 5 on a wrong answer is normal when the source is stale.
5. **Qrels are the asset.** Section-level, graded, pooled, versioned, with superseded documents labelled 0 by rule.
6. **Gate on the mean, the tail and the slice.** Groundedness ≥ 4.0 mean, ≥ 90% scoring 4 or above, Relevance ≥ 4.0, plus retrieval gates at the K that reaches the prompt, with confidence intervals sized to each slice.
7. **Run cheap metrics first.** Deterministic retrieval metrics on every pull request; judge-based metrics in the cloud gate; the reference-free triad on sampled live traffic.

## Sources

- Microsoft Learn: [Built-in evaluators in Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/concepts/built-in-evaluators) (evaluator names and preview labels, ms.date 2026-09-09)
- Microsoft Learn: [Observability in Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/concepts/observability) (cloud evaluation with `builtin.*` evaluator IDs, continuous evaluation and tracing)
- PyPI: [azure-ai-evaluation](https://pypi.org/project/azure-ai-evaluation/) (1.18.3)
- Microsoft Learn: [Azure AI Content Safety overview](https://learn.microsoft.com/azure/ai-services/content-safety/overview) (groundedness detection preview, retiring 2027-04-30)
- Microsoft Learn: [Azure Monitor OpenTelemetry enablement](https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-enable) (Microsoft OpenTelemetry Distro)
- Microsoft Learn: [Azure OpenAI API version lifecycle](https://learn.microsoft.com/en-us/azure/foundry/openai/api-version-lifecycle) (v1 API with the standard OpenAI client)
- RAGAS docs: [Available metrics](https://docs.ragas.io/en/stable/concepts/metrics/available_metrics/) (Faithfulness, Response Relevancy, Context Precision, Context Recall)
- Es, James, Espinosa-Anke and Schockaert: "RAGAS: Automated Evaluation of Retrieval Augmented Generation", [arXiv 2309.15217](https://arxiv.org/abs/2309.15217) (2023)
- Järvelin and Kekäläinen: "Cumulated gain-based evaluation of IR techniques", ACM Transactions on Information Systems 20(4), 2002 (NDCG)
- Voorhees and Harman (eds.): *TREC: Experiment and Evaluation in Information Retrieval*, MIT Press, 2005 (pooling and qrels)
- Manning, Raghavan and Schütze: *Introduction to Information Retrieval*, Cambridge University Press, 2008, chapter 8 (precision, recall, MRR and rank-based evaluation)
- TruLens docs: [The RAG triad](https://www.trulens.org/getting_started/core_concepts/rag_triad/)
- OpenTelemetry: [GenAI semantic conventions repository](https://github.com/open-telemetry/semantic-conventions-genai)
- GitHub Docs: [About security hardening with OpenID Connect](https://docs.github.com/actions/security-for-github-actions/security-hardening-your-deployments/about-security-hardening-with-openid-connect)
