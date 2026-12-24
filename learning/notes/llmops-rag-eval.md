---
title: Chapter 3 · Evaluating RAG: the RAG triad and retrieval metrics
track: LLMOps and AI Evaluation
date: 2026-12-02
summary: How to split a wrong RAG answer into a retriever failure or a generator failure with a diagnostic decision tree, the exact maths of Recall@K, Precision@K, MRR, NDCG and hit rate on one worked ranked list, the RAG triad of context relevance, groundedness and answer relevance, how RAGAS metrics line up against the Foundry built-in evaluators, how to build labelled qrels, which thresholds to gate on, and how to run it all locally, in the cloud and in CI.
---

The answer is wrong. "The search brought the wrong page," says one colleague. "The page was fine, the model can't read," says the other. Both are sure, and the meeting gets longer and longer. After this page, you can end that meeting: you know how to score each half of the system, and how to show which one failed.

## Learning objectives

After reading this page, you'll be able to:

- Explain why you score the retriever and the generator separately
- Calculate Recall@K, Precision@K, MRR, hit rate and NDCG
- Explain the three checks of the RAG triad
- Find the stage that caused a wrong answer
- Choose retrieval and answer gates

## In short

A RAG answer is made by two parts. The **retriever** chooses what the model gets to read. The **generator** decides what to say about it. When an answer is wrong, you must know which part got it wrong. The fixes are completely different:

- A retriever problem: fix chunking (how documents are cut into pieces), metadata, filters, hybrid search or a reranker.
- A generator problem: fix the prompt, the model or how the context is put together.

If you change the wrong one, you lose a sprint (a short work period) and the bug is still there. For example, you work on the prompt for two weeks, and the right page was never in the index.

So you test the two parts separately, then together:

1. **Retrieval metrics** score the ranked list against **qrels**. Qrels are labels that say which documents are relevant. The metrics are standard search maths: **Recall@K**, **Precision@K**, **MRR**, **NDCG** and **hit rate**. They need labels, they're cheap to compute, and they're deterministic (same input, same score).
2. **The RAG triad** scores three links between the query, the retrieved context and the response:
   - **Context relevance**: did we fetch useful text?
   - **Groundedness**: does that text support every claim?
   - **Answer relevance**: does the response really answer the question?

   An LLM judge (a model that gives scores) usually does this. It needs no reference answer.
3. **Reference-based checks** compare the response with a known-good answer: RAGAS **Context Recall**, Foundry **Response Completeness (preview)**, or a correctness rubric (scoring rules). Only these checks can catch an answer that fully matches the wrong document.

Key facts to remember:

- The evaluation SDK (code library) is `azure-ai-evaluation` (1.18.3 is the latest confirmed release). Cloud evaluations run through the Foundry SDK, `azure-ai-projects`, using `builtin.*` evaluator IDs.
- Foundry's RAG evaluators (scoring tools) are **Retrieval**, **Document Retrieval**, **Groundedness**, **Groundedness Pro (preview)**, **Relevance** and **Response Completeness (preview)**.
- The RAGAS names are **Faithfulness**, **Response Relevancy** (formerly "answer relevancy"), **Context Precision** and **Context Recall**.
- FinPulse's gates (pass rules) are these. **Groundedness ≥ 4.0** out of 5 (mean), with **at least 90% of cases scoring 4 or above**. Also **Relevance ≥ 4.0**, plus retrieval gates that you'll set in this chapter.

> 🔗 **Deep dive:** this chapter tests RAG. It doesn't teach you to build it. For the build, start with [the DocuMind AI story](#rag-story) in the RAG and LLM Applications track. Then read the chapters on [chunking](#rag-chunking), [hybrid search and reranking](#rag-hybrid-rerank), [memory and security trimming](#rag-memory-security) and [latency](#rag-multimodal-latency). If you're new to RAG on Azure, start with [Giving AI your data (RAG)](#azure-rag-search) in the Azure AI Playbook. Its [Step 12: measuring retrieval](#azure-rag-search/h-step-12-measuring-retrieval-or-you-re-just-guessing) is the beginner version of this chapter.

## Words you need

| Word | Simple meaning |
|---|---|
| RAG | Find documents first, then let the model answer from them |
| Retriever | The part that searches for documents |
| Generator | The model that writes the answer |
| Chunk | A small piece of a document |
| Context | The text the model reads before it answers |
| Context builder | The code that chooses which chunks go into the prompt |
| Reranker | A second model that puts the best results at the top |
| Top K | The first K results in a ranked list |
| Qrels | Labels that say which documents are right for a question |
| LLM judge | A model that scores the answers of another model |
| Groundedness | Every claim in the answer is supported by the context |
| Golden set | A fixed list of test questions that people have checked |
| Trace | A record of what each step did for one request |
| Gate | A pass rule that can stop a release |
| Stale | Old and no longer true |

## The production AI crisis

A customer gets a confident but wrong answer. The team cannot say which part failed.

### Month 1, Monday 09:05: the screenshot

Your phone buzzes on the train to work. It's the team channel. The preview reads "@channel this is getting bad". When you reach your desk, there are eleven replies, two angry emoji and a new thread about a problem.

**Pankaj** forwards a screenshot to the #pulse-assist channel. He writes one line: "This is the fourth one since Friday."

In the screenshot, a FinPulse customer asks Pulse Assist, "If I miss my Platinum card payment this month, will I be charged a late fee?" Pulse Assist answers in a calm, friendly and confident way:

> "No. As a Platinum cardholder, your first late payment in any 12-month period is automatically waived. After that, a late fee of up to $40 applies. [Source: Platinum fee schedule, section 4]"

It gives a source. It reads well. It's wrong.

Three weeks earlier, FinPulse **stopped the free pass for the first late payment**.

- The product team published a new fee schedule.
- The policy team updated the help centre.
- The ingestion pipeline (the job that loads documents into search) found the new PDF and indexed it.
- It also kept the old one. Ingestion only added files. Nothing told it that one document can replace another.

Now both versions were in the index, with almost the same text. The old one was a slightly closer match to how customers ask the question.

When Pankaj's screenshot arrives, the team can count the damage:

- In nine days, about **1,140 conversations** were about late fees (an illustrative figure for this story).
- **212 customers** trusted the "waiver" (the fee is not charged). They were charged the $40 fee and complained.
- **Seema**, the CFO (head of finance), approves goodwill refunds of **$8,480** (212 × $40). She asks: "How do we know this isn't happening on every other policy question?"

```mermaid
timeline
  title Month 1, the stale fee policy
  section Week 0
    Policy change : courtesy waiver discontinued
    Ingestion : new fee schedule indexed, old one kept
  section Week 1 to 3
    Day 1 : first wrong waiver answer, nobody notices
    Day 6 : thumbs-down votes rise on fee questions
    Day 9 : Pankaj forwards the fourth complaint screenshot
  section Week 3
    Monday : war room opens, 212 customers charged
    Tuesday : Nikhil proposes a prompt fix
    Wednesday : you ask the question nobody can answer
    Friday : the diagnostic tree finds three different root causes
```

*Every part did what it was built to do. Nobody had built the part that checks whether the found text was still true.*

### Tuesday: the prompt fix

**Nikhil** built most of Pulse Assist, and he feels this failure is his. By Tuesday lunchtime he has a fix: one new line in the system prompt (the fixed instructions to the model).

> "If the sources disagree, always prefer the most recent document."

He tries it on the four complaint questions. Three of them now give the right answer. He wants to release it.

**Anita**, VP Engineering, asks him to wait. The fix may be fine. But nobody can say *why* three of the four got better and one didn't. Nobody can say if the new line breaks other things. Pulse Assist answers about 400 kinds of questions. Nikhil tried four.

This isn't Nikhil's fault. There was no evaluation (testing) process, no labelled set and no record of which documents each answer had seen. The system only let him try a few prompts and read the results.

Chapter 1 called this "vibes testing" (judging by feeling). Chapter 2 built the golden set `pulse-golden-v3` to replace it (see [Chapter 1](#llmops-why) and [Chapter 2](#llmops-golden-datasets)). This chapter makes that golden set useful for RAG.

### Wednesday: the question nobody can answer

You join the war room (the emergency meeting) on Wednesday. You ask one question:

**"For each wrong answer, did the retriever fail to fetch the current fee schedule, or did it fetch it and the model ignored it?"**

Nobody can answer. **Suresh**, the SRE lead (keeps the site running), has traces. But they record only latency (time taken) and token counts.

They don't record which documents were found, at what rank, or which ones went into the prompt. **Swati**, the evaluation lead, has 600 golden cases. But she has no relevance labels for search.

She knows the right *answer* for each question, not the right *documents*.

So you check 50 wrong fee answers by hand. You run each one again with full search logging turned on. You find three different stories.

**Case A: the retriever fetched only the old document.** The current fee schedule wasn't in the top 5 at all. The model correctly summarised what it was given. Groundedness was perfect. The answer was wrong.

**Case B: the retriever fetched both versions, and the model picked the wrong one.** The current schedule was at rank 4. The old one was at rank 1. The model mixed them and relied more on the first chunk it read.

**Case C: the retriever fetched the current schedule at rank 7.** But the context builder sent only the top 5 to the model. Someone had set this small token budget (size limit) for the demo.

Nikhil's prompt line helps with Case B. It does nothing for Case A, because the model never saw the newer document. It does nothing for Case C, because the newer document was cut before the prompt was built. That's why three of four got better: the fourth was Case A.

Here's how the 50 checked failures divide:

```mermaid
pie title Root cause of 50 traced wrong fee answers, month 1
  "Retrieval miss, current doc not in top 5" : 19
  "Stale doc outranked the current doc" : 12
  "Generator ignored or blended correct context" : 10
  "Context assembly truncated the right chunk" : 5
  "Ingestion, current doc never indexed" : 4
```

*Only 10 of the 50 were the generator's fault. A prompt fix, even a clever one, only helps one case in five.*

> **Aha!** People often say "hallucination" (the model made it up) when a RAG answer is wrong. But Case A isn't a hallucination at all. The model did what RAG asks: it answered from the context. The answer was **true to an old source**. Making the model follow the source more closely will not help. You fix it in the retriever. You catch it with a test that knows which documents are current.

### Friday: what you put in place

On Friday, Seema asks her question again. Is this happening with the other policies, too?

"Today, I can't tell you," you say. "With this plan, I can." You've agreed it with Anita and Swati:

1. **Add logging to the pipeline.** Every answer records the found document IDs, their versions, their ranks and which ones went into the prompt. ([Chapter 7](#llmops-telemetry) covers tracing in detail. Here you only need the IDs.)
2. **Build qrels** for the non-adversarial cases (normal questions, not attacks) in `pulse-golden-v3`. Label replaced documents clearly as not relevant.
3. **Score search and answer writing separately** on every change. Use the decision tree in the next section.
4. **Gate releases** on both parts, with a separate group of tests for policy and fee questions.

Nikhil's prompt line is released too, the next week. By then the tests show that it improves Case B answers and breaks nothing else. He was right about the symptom. He just had no tools to see the other two causes.

## How it works under the hood

This section walks you from a bad answer back to its cause. You'll use a decision tree and the RAG triad.

> [!CAUTION]
> A high groundedness score only means the answer matches the retrieved text. If that text is old, the answer can still be wrong.

### Two authors, one answer

**In plain English:** a RAG answer is made in two steps by two parts of the system. One part finds documents. The other writes an answer from them. When the answer is wrong, find out which step went wrong before you fix it.

**The everyday analogy:** think of a RAG system as a **research assistant and a writer** making a short report. The research assistant goes to the library and brings back five copied pages. The writer reads only those pages and writes the report. If the report is wrong, there are only three possibilities:

1. The research assistant brought the wrong pages (a **retrieval failure**).
2. The research assistant brought the right pages, but some were dropped, cut or mixed up on the way to the writer (a **context assembly failure**).
3. The writer had the right pages and still wrote the wrong thing (a **generation failure**).

You can't tell which one by reading the report. You have to look at the pages. That's the main idea of testing each part: **score each hand-over, not only the final output.**

Where the analogy breaks: a human writer with one page marked "2025" and one marked "2026" would notice. The model often doesn't. When it does, it may mix the two. So "the writer had the right pages" is not the whole story. Wrong pages next to them can still spoil the answer.

#### Worked example: three cases, three owners

Here's how month 1's three cases match to parts, fixes and the metric (score) that would have changed first:

| Case | What happened | Which part | The fix | The metric that shows it |
|---|---|---|---|---|
| A | Current schedule not in the top 5 at all | Retriever | Freshness filter (prefer current documents), reranker tuning | Recall@5, NDCG@5 |
| B | Current at rank 4, old at rank 1, answer mixed | Retriever first, then generator | Filter out replaced documents; prompt rule for conflicts | NDCG@5; count of replaced documents in prompts |
| C | Current at rank 7, context cut at 5 | Context builder | Raise the budget for policy questions | Recall at the K actually sent |

Nikhil's prompt line fixed one column of one row. "And I was sure that it was the whole table," he says. So test the parts separately first, and choose a fix after that.

> **Boundary check:** "two parts" assumes the retriever and the generator are separate. In agentic RAG, the model writes its own search queries, decides when to search again and chooses which results to read. So the two parts mix. You can still score each search call. But the decision to search is now made by the model. Score it with the agent metrics in [Chapter 5](#llmops-agent-eval).

**Edge cases and exceptions:**

- **Both parts fail at once.** Search returns a weak list and the model also invents a detail. For example, the search brings the old fee page, and the model adds a discount that nobody offers. Fix search first. A generator fix measured on bad context tells you little.
- **The question needs no search.** "Thanks, that's all" shouldn't start a search. If it does, search metrics have no meaning for that case. Leave it out. Don't score it as a miss.
- **The answer is right by luck.** The model guessed the current fee from its own knowledge, but the context had only the old one. The end-to-end check (whole system) passes. The search metrics correctly fail. Trust the search metrics.

> **Mini-challenge:** you release a new embedding model (turns text into numbers for search). End-to-end correctness on the fee questions is the same. But Recall@50 rose from 0.88 to 0.97. Was the change useless?

<details><summary>Answer</summary>

No. The first list of results now contains the answer much more often. But a later step is still throwing it away, probably the reranker or the K = 5 context cut.

The retriever got better. The weak point is now ranking. Look at NDCG@5.

Look at where the section with the answer lands in the reranked list.

</details>

Here's where each metric is measured in a real pipeline:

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

*Each dotted line is a different question with a different fix. One end-to-end score hides which one changed.*

Notice that search is measured twice:

- **Recall at a deep cut-off** (say 50) tells you whether the first search step can find the document *at all*.
- **Rank-aware metrics at a shallow cut-off** (NDCG@10, MRR) tell you whether the reranker puts it *where the model will see it*.

If Recall@50 is high but NDCG@10 is low, the reranker is the problem. If Recall@50 is low, no reranker can help. The document never got into the first list.

### The diagnostic decision tree

**In plain English:** the decision tree is a checklist for one wrong answer. You follow it in a fixed order, from the index to the final text. The first check that fails tells you where the bug is and who should fix it.

**The everyday analogy:** a plumber looking for the cause of a dripping tap. They don't replace the tap first. They check the water supply, then the valve, then the pipe, then the washer (small rubber ring). The first thing that fails is the problem. Everything after it is only a symptom. Where the analogy breaks: water flows one way only. In some RAG systems the generator starts a second search. Then you may need to follow the tree once for each search call.

When a case fails, follow this tree. Each question is a quick check on the trace. Each end box names an owner.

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

*Start at the top. The first "no" is the root cause. Most teams start at the bottom, so most teams fix the prompt first.*

#### Worked example: walking Case B down the tree

In Case B, both fee schedules reached the model. Follow the tree:

1. Is `fee-schedule-2026` §4 in the index? **Yes.**
2. In the top 50 candidates? **Yes**, rank 9.
3. In the reranked top K sent forward? **Yes**, rank 4 of 10.
4. Did it get into the prompt? **Yes**: ranks 1 to 5 were sent.
5. Does the prompt context support every claim? **Yes**: the old schedule at rank 1 supports the waiver claim.

So Case B ends on the bottom-right box: "grounded but wrong: stale or conflicting context". It is not a "generation failure". That surprises people, because the model chose the wrong document.

But the root cause is that a replaced document got into the prompt at all. Remove it, and the model has nothing wrong to choose.

> **Boundary check:** the tree assumes one document holds the answer to each question. Some questions need two or more ("can I raise my limit and will it affect my rewards tier?"). A case can pass every check for one document and fail for the other. Follow the tree once for each needed section. Treat the case as failed at the earliest failing check.

**Edge cases and exceptions:**

- **Search may not repeat the same way.** Approximate vector search and a re-indexed set of documents can give a different list on a new run. Follow the tree with the IDs recorded at the time, not with a new run.
- **The answer section was split.** If a fee table covers two sections, "is it in the top 50?" means "all of the needed sections", not "any".
- **The owner disagrees.** The ingestion team says "it's indexed". The search team says "it's not in the list". Each check in the tree is a fact you can see in the trace. So a query ends the argument, not a meeting.

> **Mini-challenge:** in a failing case, the current fee section is at rank 3 after reranking and is sent to the model. The answer gives a fee amount that is in no found chunk. Which end box?

<details><summary>Answer</summary>

"Generation failure, ungrounded". Everything up to the prompt passed, and the answer makes a claim the context doesn't support. That is the generator's box: the prompt instructions about using sources, the model choice or the settings. Groundedness catches this case well.

</details>

Three details make this tree work in real life.

**First, someone must label the right document.** You can't ask "is the right document in the top 50?" yet. First, someone must say which documents are right for this question. Those labels are the **qrels** (short for "query relevance judgements"). The term comes from the TREC evaluation campaigns, which are public search tests.

Building them is the costly part of RAG testing. A later section covers it.

**Second, the trace must record IDs at every step.** There are three different lists. They are the first search list, the reranker's list and the final list of chunks in the prompt. If you log only the last one, you can't tell Case A from Case C.

FinPulse now records one span (one timed step in a trace) for each step, with the document IDs, versions and ranks. It does not record the text. The text can contain customer data, and Chapter 7 explains the risk when it gets into logs.

**Third, the bottom-right box can trick you.** "Grounded but wrong" means the generator did its job. The failure is before it (old or conflicting context). Or the answer is correct but doesn't answer what the user asked.

Groundedness scores can't catch this box, by design. Only a check against a reference answer, or qrels that mark old documents as not relevant, can catch it.

> **Watch out!** You can use only metrics without reference answers (groundedness, context relevance, answer relevance). On a RAG system with old documents, this gives a great dashboard and angry customers. Case A scored **5 out of 5 on Groundedness**. It would also score high on context relevance, because the old fee schedule is very relevant to a late-fee question. It's just not true any more.

### Tracing one failing case through the stages

**In plain English:** to follow the tree, you need a record of what each step produced for this answer. A trace is that record. It has one entry per step, with the document IDs and ranks, joined by one request ID.

**The everyday analogy:** the tracking history of a parcel. "Collected, sorted at the hub, out for delivery, delivered to the wrong door." You don't need to guess where it went wrong, because each stop scanned it. Where the analogy breaks: parcel scans record the parcel. Your traces must record IDs only, never the contents. The contents are customer questions and policy text.

Here is Case C after the steps are logged. Each arrow is a span. You read the IDs.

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

*Reading the spans takes 30 seconds: the current document reached rank 7 and the context builder cut it. Without the IDs, this is a week of guessing.*

> **Boundary check:** a trace only helps if you kept it. If you keep only 10% of production traces (sampling), nine out of ten complaints have no step IDs to read. FinPulse keeps the small search spans for every request and samples only the large ones. [Chapter 7](#llmops-telemetry) explains this choice.

**Edge cases and exceptions:**

- **Cached answers.** If a semantic cache (saved answers to similar questions) gave the answer, there was no search this time. Record the cache hit and the ID of the first request. Without this, the trace looks like a search that returned nothing.
- **Very long ID lists.** Fifty candidate IDs per request is fine. Full chunk text is not. Keep lists of IDs. If the size limit of the trace field is a problem, drop the list below the reranked top K.

> 🔗 **Deep dive:** [Observability and correlation IDs](#services-observability) in the Services track shows how these spans are joined to one request (correlation IDs and trace context). [Measuring every stage](#azure-rag-patterns/h-measuring-every-stage) in the Azure AI Playbook shows the same step-by-step idea for each RAG pattern.

### The RAG triad: three edges of a triangle

**In plain English:** the RAG triad checks three things on any answer. You don't need to know the right answer. Did we find useful material? Did the answer stay with that material? Did the answer answer the question? This is how you watch the questions nobody has labelled.

**The everyday analogy:** marking a student's essay on a topic you don't know well. You can still ask: did they read useful books? Does every claim come from those books? Did they answer the essay question? Where the analogy breaks: a student who read only an old textbook passes all three checks. So does Pulse Assist with an old fee schedule.

Search metrics need qrels. But thousands of production questions have no labels. For them you use the **RAG triad**, an idea made popular by the TruLens project. Every RAG request has a **query**, a **context** and a **response**. The triad scores the three links between them.

```mermaid
flowchart LR
  Q["Query<br/>what the user asked"] -->|"Context relevance<br/>is the context useful for this query"| C["Retrieved context<br/>what the model read"]
  C -->|"Groundedness<br/>is every claim supported by the context"| R["Response<br/>what the model said"]
  R -->|"Answer relevance<br/>does the response address the query"| Q
```

*Each link can fail on its own. Together they show which hand-over broke, without a reference answer.*

The three links, in plain English:

- **Context relevance (query → context).** How much of the found text really helps to answer this question?
  - A low score points to the retriever.
  - In Foundry, the **Retrieval** evaluator scores this from 1 to 5 with an LLM judge, using only the query and the context.
  - RAGAS's **Context Precision** is similar and also looks at rank order (it needs a reference or labels, as you'll see).
- **Groundedness (context → response).** Does the context support every claim in the response?
  - A low score points to the generator: it invented, guessed further or added its own knowledge.
  - Foundry's **Groundedness** and **Groundedness Pro (preview)** evaluators, and RAGAS's **Faithfulness**, all measure this link.
- **Answer relevance (response → query).** Does the response answer what was asked, directly and fully?
  - Low answer relevance with high groundedness is the common "correct but useless" answer. For example, somebody asks what a late payment costs, and gets a correct text about paying on time.
  - Foundry's **Relevance** evaluator and RAGAS's **Response Relevancy** measure this link.

Why three scores and not one? Because each failure has its own pattern:

| Context relevance | Groundedness | Answer relevance | What it usually means | Where to look |
|---|---|---|---|---|
| Low | High | Low | Retrieved the wrong material and faithfully summarised it | Retriever, filters, chunking |
| High | Low | High | Good material, but the model added claims of its own | Prompt, model, temperature |
| High | High | Low | Good material, true to it, but answers a different question | Query rewrite, prompt instructions, answer format |
| Low | Low | High | Model ignored poor context and answered from its own knowledge | Source-use instructions, "not found" behaviour |
| High | High | High | Looks healthy, **but could still be old or incomplete** | Reference-based checks and qrels |

The last row is what hurt FinPulse. The triad checks that things **agree with each other**: does the answer follow from the context, and does the context fit the question? It doesn't check **truth**. If the context is wrong in a consistent way, all three scores stay high.

> **Aha!** The RAG triad is **reference-free** (needs no right answer). That is its strength: you can run it on live traffic with no labels. It is also its weak point: it can't know what the right answer was. Use it widely on production samples. Use reference-based metrics and qrels for a deeper check on your golden set. You need both.

#### Worked example: the triad on month 1's three cases

Example triad scores (illustrative) on Foundry's 1–5 scale, one for each case:

| Case | Retrieval (context relevance) | Groundedness | Relevance (answer) | Triad verdict | Truth |
|---|---|---|---|---|---|
| A, stale only | 5 | 5 | 5 | Healthy | Wrong |
| B, both versions | 4 | 4 | 5 | Mostly healthy | Wrong |
| C, truncated | 4 | 5 | 5 | Healthy | Wrong |

All three wrong answers pass a triad gate at 4. The triad isn't broken. The context really was relevant, and the answers really did follow it. It just can't see dates. So FinPulse adds two things: a check in the trace for replaced documents, and reference-based checks on the golden set.

> **Boundary check:** the triad is best at catching **invented** content (low groundedness) and **off-topic** answers (low relevance). It is weakest with old, conflicting or incomplete context. It is also weak when the right answer is "we don't have that information". A model can follow its context, get this wrong, and still get perfect triad scores.

**Edge cases and exceptions:**

- **Correct refusals.** "I can't find that in your account documents" may score low on answer relevance, even when it is the right thing to say. Mark expected refusals in the golden set and leave them out of the relevance mean.
- **Follow-up questions.** "And for the Gold card?" depends on earlier messages. Give the judge the chat history, or a rewritten full question. Without it, relevance scores drop sharply.
- **Partly relevant context.** Five chunks with one useful one can score 3 on context relevance while the answer is perfect. Gate on groundedness and relevance. Watch context relevance as a trend for the retriever, not as a pass mark.

> **Mini-challenge:** a new prompt makes answers shorter. Groundedness rises from 4.3 to 4.7 and Relevance falls from 4.4 to 3.9. What probably happened?

<details><summary>Answer</summary>

The model now says less. So it makes fewer claims without support (groundedness goes up). But it leaves out parts of the answer that customers need (relevance goes down). This is the "correct but useless" case. Check Response Completeness against reference answers. Read a sample of the short answers before you decide.

</details>

### A map of failure modes against two scores

A simple picture helps. For each failing case, plot search quality against groundedness. The area where the case falls tells you where to start.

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

*Case A is at the top left: true to the wrong context. A groundedness gate alone would have passed it.*

> **Boundary check:** this chart is only a quick sorting picture, not a measurement. "Retrieval quality" on the x-axis must come from qrels (NDCG or recall). Don't use a judge's context-relevance score. Otherwise Case A moves to the right and looks healthy.

### RAGAS and Foundry: two toolkits, overlapping ideas

**In plain English:** two popular toolkits measure the same ideas with different names, scales and inner methods. You use both because each sees something the other doesn't. And when two separate measurements disagree, you know which cases to read.

**The everyday analogy:** two kitchen thermometers, one digital and one with a dial. If both say 75°C, you trust that the chicken is cooked. If one says 75 and the other 60, you don't take the average. You check the chicken. Where the analogy breaks: thermometers measure the same physical thing. "Faithfulness" and "Groundedness" are both judge opinions, with different prompts. So small differences are normal, and only large gaps matter.

FinPulse uses two toolkits together, and their names don't match exactly.

- **RAGAS** is an open-source Python library from the paper "RAGAS: Automated Evaluation of Retrieval Augmented Generation" (Es et al., 2023).
- **Foundry's built-in evaluators** come with `azure-ai-evaluation`. They run locally or in the Foundry cloud.

Both use LLM judges for most metrics. In both, some metrics need a reference answer and some don't.

Here's how they match, with the exact names each toolkit uses:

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

- **RAGAS Faithfulness** splits the response into single claims. A judge then checks whether the found context supports each claim. The score is the share of supported claims. 3 claims with 2 supported scores 0.67.
- **RAGAS Response Relevancy** asks a model to write a few questions that the response would answer. It turns them into embeddings (number lists that show meaning). Then it measures the mean cosine similarity (how close they are) to the real question. An answer that goes off topic produces questions that don't look like the real one.
- **RAGAS Context Precision** cares about order: it gives more credit when relevant chunks appear *early* in the list. You'll do the exact maths below.
- **RAGAS Context Recall** splits the **reference answer** into claims and checks what share of them the found context supports. It answers "did we fetch everything needed to write the right answer?"
- **Foundry Groundedness** is an LLM judge. It scores 1–5 for how well the context supports the response. It gives a reason and a pass or fail against a threshold (pass mark) that you can set.
- **Foundry Groundedness Pro (preview)** uses the Azure AI Content Safety service, not your own judge model, and returns a pass or fail. It's preview, so don't build a strict gate on it alone. Also, the separate Content Safety **groundedness detection** API is still preview and **retires on 2027-04-30**. Check the current docs for how that affects the evaluator.
- **Foundry Retrieval** judges how good the found context is for the query, from 1 to 5, with no labels.
- **Foundry Document Retrieval** uses labels. You give it the qrels for a query and the found document IDs with their scores. It calculates ranking metrics such as NDCG. Check the current docs for its exact input format and output fields.
- **Foundry Relevance** judges whether the response answers the query, from 1 to 5.
- **Foundry Response Completeness (preview)** compares the response with a ground-truth (known correct) answer. It scores how much of the needed information is there.

> **Interview tip:** someone asks "RAGAS or Foundry evaluators?". A strong answer is "both, for different jobs".
>
> - Foundry evaluators work with Foundry projects, cloud runs, continuous evaluation on sampled traffic and Application Insights. Your release gates and monitoring live there.
> - RAGAS gives you Context Recall claim by claim. It also gives a second judge, built separately, to compare against.
>
> When two separately built groundedness metrics disagree on a case, a person reviews that case.

#### Worked example: putting the two scales side by side

RAGAS reports 0–1. Foundry reports 1–5. FinPulse changes the Foundry score to 0–1 with (score − 1) / 4. So 5 → 1.0, 4 → 0.75 and 3 → 0.5. On three illustrative cases:

| Case | RAGAS Faithfulness | Foundry Groundedness | Rescaled | Gap | Action |
|---|---|---|---|---|---|
| Month-1 late-fee answer | 1.00 | 5 | 1.00 | 0.00 | Agree: follows the context (and still wrong) |
| Answer with one invented fee | 0.67 (2 of 3 claims) | 2 | 0.25 | 0.42 | Below the 0.5 review line; both say "problem" |
| Long answer, one unsure claim | 0.90 | 2 | 0.25 | 0.65 | Disagree: a human reads it |

Look at the third row. The claim splitter counted the unsure sentence ("fees may apply") as a supported claim. Foundry's judge read it as unsupported. Neither is clearly right. That is why the case goes to Swati's annotators (people who label cases).

> **Boundary check:** two toolkits that share one judge model are not independent. If both use the same model, part of their agreement is just that model's habits. FinPulse runs RAGAS on a different judge deployment from Foundry's built-ins, so agreement means something.

**Edge cases and exceptions:**

- **Claim splitting changes between runs.** RAGAS Faithfulness depends on how the judge splits a response into claims. Two runs can split differently and score differently. Average several runs, or fix the claim list for golden cases.
- **Versions change.** Both libraries change how metrics work between releases. Pin (fix) versions in `requirements.txt`. After any upgrade, measure a new baseline (starting score). Otherwise you'll think a library change is a quality change.

### Where the evaluations run

**In plain English:** the same checks run at three moments. On a developer's laptop for quick feedback. In the pull request (code review step) as the official gate. And on a sample of live traffic, to catch what the gate missed.

**The everyday analogy:** a restaurant. The cook tastes the sauce while cooking (laptop). The head chef checks every plate before it leaves the kitchen (the gate). The waiters see which plates come back half full (production). Where the analogy breaks: the head chef sees every plate. FinPulse's gate sees 600 golden cases, not every question customers will ask tomorrow.

FinPulse runs the same evaluators in three places, for three different reasons:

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

*Local runs are for trying changes. Cloud runs are the official gate. Continuous evaluation watches the triad, without reference answers, on live traffic.*

The bottom loop matters most. Some production failures get past the gate. Each one becomes a new golden case with qrels, so it can't get past twice. [Chapter 6](#llmops-cicd-gates) builds the gate properly. This chapter gives it the RAG metrics.

> **Boundary check:** the three places only agree if they run the same evaluator versions, judge deployments and thresholds. A laptop "pass" with last month's judge prompt means nothing to the gate. Keep the evaluator settings in the repository (code store) and make all three read them.

## Boundaries, trade-offs and anti-patterns

Here you learn when these checks help, when to skip them and what they cannot prove.

### When to use it

- **Retrieval metrics on qrels** whenever you change anything before the generator: chunk size, chunking method, embedding model, hybrid weights, reranker, filters, index schema or ingestion rules.
  - They're deterministic and cheap (no LLM calls once the labels exist), so you can run them on every pull request.
  - Recall@50 tells you whether the first list is good. NDCG@10 and MRR tell you whether the order is good.
- **The RAG triad without reference answers** on a sample of live traffic, through Foundry continuous evaluation. It's the only way to watch the thousands of questions nobody labelled. It catches unsupported and off-topic answers early.
- **Reference-based checks** (RAGAS Context Recall, Foundry Response Completeness (preview), a correctness rubric) on the golden set, for every release. Only these checks catch "grounded in the wrong document".
- **Step traces with document IDs** for every production answer. Without them, you can't follow the decision tree.
- **Separate reports for high-risk topics.** At FinPulse, these are fees, disputes, card limits and anything with a dollar figure. Each gets its own slice (group of cases) and its own gate.

### When NOT to use it

"I need one RAG score for the board," says Rajesh.

"I can mix them all into one," says Swati. "It'll look nice, and it won't tell anybody what to repair." So there are things that you shouldn't do with these numbers:

- **Don't run an LLM-judge triad on every live request while the user waits.** A judge call can add a second or more of delay. It doubles your token bill on that path. And it can be wrong. If you need a check at run time, use a fast guardrail (safety check), such as Content Safety or a simple citation check in code. Keep the judge triad for samples, run in the background. [Chapter 8](#llmops-guardrails) covers run-time guardrails.
- **Don't report one mixed "RAG score".** If you average search and answer writing into one number, you hide what you need to choose a fix. Report each part, then the end-to-end result.
- **Don't measure Recall@K at chunk level while your chunking keeps changing.** If qrels use chunk IDs and you re-chunk, every label points to nothing. Recall drops to zero overnight. Use stable document and section IDs in qrels (more on this below).
- **Don't use BLEU or ROUGE to judge RAG answers.** Foundry includes them (with F1 Score, GLEU, METEOR and Similarity). They are for text similarity tasks such as translation or fixed summaries. A policy answer can be worded in a hundred correct ways. Word matching scores a good rewording low. It scores a confident copy of the wrong document high.
- **Don't chase NDCG@10 beyond what the generator can use.** Say only the top 5 chunks go to the model. Then a gain at ranks 6–10 changes nothing for the customer. Measure at the K that really reaches the prompt.

> **Mini-challenge:** Nikhil proposes to run Groundedness on every Pulse Assist answer while the user waits, and hide answers that score below 4. Name two problems.

<details><summary>Answer</summary>

Delay and cost: every answer waits for a second model call. The judge cost roughly doubles the token bill on that path. And trust: a judge that has not been calibrated (checked against humans) will hide some good answers.

It will still pass Case A answers, because they match the old source perfectly. A fast safety check at run time, plus sampled triad scoring in the background, does the job better.

</details>

### Hard boundaries and limitations

- **Metrics without reference answers can't find old or wrong facts in the source.** If the context is wrong but consistent, groundedness is high. Only qrels that mark replaced documents as not relevant, or a reference answer, can catch it.
- **LLM-judge metrics are noisy and biased.** Two runs of the same Groundedness evaluator on one case can differ by a point. Judges prefer longer answers and their own model family. [Chapter 4](#llmops-llm-judge) covers calibration. Until a judge is calibrated against humans, treat its scores as a hint, not a final decision.
- **Qrels are never complete.** You can't label every document for every query. Unlabelled documents are usually counted as not relevant. So a retriever that finds a good document the labellers never saw gets too little credit. Pooling (below) reduces this, but never removes it.
- **Recall needs a total you might not know.** Recall@K divides by the total number of relevant documents. For example, Swati marks three pages, and a fourth good one waits in the help centre. If your qrels miss some, recall looks too high for retrievers that find only the labelled ones.
- **Small groups have a large margin of error.** On 50 cases, a 90% pass rate has a 95% confidence interval (likely range) of about ±8 percentage points. Don't celebrate a 3-point gain on 50 cases.
- **Groundedness Pro (preview) and Response Completeness (preview) are preview.** Previews can change without notice. Use them together with GA (fully released) evaluators, not as the only official gate.
- **Search testing isn't access-control testing.** A retriever with perfect NDCG can still return another customer's document. Permission leaks through the vector store are a security test, not a quality metric. See [LLM08 Vector and Embedding Weaknesses](#sec-owasp-llm/h-llm08-vector-and-embedding-weaknesses) and the RAG track's [security-trimming chapter](#rag-memory-security).
- **Most LLM-judge evaluators depend on language.** The Content Safety groundedness feature is English-only. If FinPulse adds other languages, check the current docs for each evaluator's language support and build test groups for each language.

> **Watch out!** A common mistake is to say "we added a reranker and Groundedness went up, so search is better". Groundedness can rise because the reranker now puts *one* very on-topic chunk first, and the model quotes it. At the same time Context Recall can fall, because the second chunk with the exceptions was pushed out. Always look at a search metric and an answer metric together.

## Metrics, datasets and thresholds

One ranked list is used to work out every retrieval score by hand. Then you set the pass marks.

### One worked ranked list

Every formula in this section uses the same example. So you can see how the metrics disagree about one result.

**The query:** "Will I be charged a late fee if I miss my Platinum card payment?"

**The qrels** (Swati's labels for this query, with grades 0–3):

| Document and section | Grade | Why |
|---|---|---|
| `fee-schedule-2026` §4 Late payment | **3** (highly relevant) | The current policy, answers the question directly |
| `faq-late-payment-2026` | **2** (relevant) | Current FAQ, answers it with an example |
| `cardholder-agreement` §12 Default | **1** (partly relevant) | Background on what "late" means |
| `fee-schedule-2025` §4 Late payment | **0** (judged not relevant) | **Replaced**: labelled 0 on purpose |
| everything else | 0 (unjudged, treated as not relevant) | — |

So there are **R = 3** relevant documents for this query.

**The ranked list** from the retriever and reranker in month 1 (top 5, which is what reached the prompt):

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

**The everyday analogy:** a fishing net. Recall asks what share of the fish you wanted are in the net, wherever they are in the net. A wider net (bigger K) catches more of them, and also more weed. Where the analogy breaks: you can count the fish in a fish tank. In a set of documents you only know the relevant ones your labellers found.

**Recall@K** is the fraction of all relevant documents that appear in the top K.

`Recall@K = |relevant ∩ top K| / |relevant|`

- Recall@5 = 2 / 3 = **0.667**. Two of the three relevant documents (the FAQ and the 2026 schedule) are in the top 5.
- Recall@3 = 1 / 3 = **0.333**. Only the FAQ is in the top 3.
- Recall@10 = 3 / 3 = **1.0**. The cardholder agreement at rank 8 comes in.

"Two of three in the first five. That's not bad," says Nikhil.

"The missing one says what 'late' means," says Swati. "Without it, nobody knows when the fee begins."

Recall ignores order inside the cut-off. It's the right metric for the **first stage**: can the retriever get the right material into the first list at all? If Recall@50 is low, no later step can fix it.

**Edge cases and exceptions:**

- **R = 0.** A question with no relevant documents has no recall value. The code below returns `nan` (not a number) and leaves it out of the mean. Reporting 0 or 1 would both bend the average.
- **Large R.** A question with 12 relevant sections can't get Recall@5 above 5 / 12, about 0.42. Gate recall at a deep K, or on questions with small R. Otherwise you'll fail a retriever that is doing its best.

### Precision@K: how much noise came with it?

**Precision@K** is the fraction of the top K that is relevant.

`Precision@K = |relevant ∩ top K| / K`

- Precision@5 = 2 / 5 = **0.40**.
- Precision@3 = 1 / 3 = **0.333**.

Pankaj looks at rank 5. "Branch hours? The customer didn't ask when we're open."

"No," says Swati. "But the model had to read it, and we paid for that."

Precision matters because everything in the top K costs tokens and the model's attention. Three irrelevant chunks out of five means 60% of the context budget is wasted. One of the three (the old schedule) also misleads the model.

**The everyday analogy:** a shopping bag. Precision is the share of the bag's content that you really wanted. Two useful items and three random tins is 40%, and you still had to carry the tins. Where the analogy breaks: a random tin is only extra weight. An old fee schedule in the context is worse, because the model may believe it.

> **Watch out!** Precision@K has a maximum you can't pass when a query has few relevant documents. With R = 3 and K = 5, the best possible Precision@5 is 3 / 5 = 0.6. Don't set a Precision@5 gate of 0.8 if most questions have two relevant sections. Compare with the maximum, or use R-precision (Precision@R).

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

"0.44," says Suresh. "Is that good or bad?" Turn it round, and it's easier: the first useful page usually comes second or third.

MRR fits questions with **one right answer** (look up this fee), where the user or the model mainly needs the first good result. It ignores everything after the first relevant result. So it can't tell you whether the exceptions were also found.

> **Boundary check:** MRR gives credit for *a* relevant result first, not the *best* one. On our query, the grade-2 FAQ at rank 2 earns 0.5, the same as the grade-3 schedule would earn there. When grades differ in value, use NDCG. MRR is for single-answer look-ups.

### Hit rate: did anything useful turn up?

**Hit rate@K** (also called success@K) is the fraction of queries with **at least one** relevant result in the top K.

`HitRate@K = (1 / |Q|) × Σ [ |relevant ∩ top K(q)| ≥ 1 ]`

For our single query, hit@5 = 1. Over the four queries above, three have a relevant result in the top 5, so **HitRate@5 = 3 / 4 = 0.75**.

Hit rate is the simplest metric and the easiest to explain to a CFO: "for one in four fee questions, the model had nothing correct to read". It's a good minimum gate. It's a poor target for tuning, because it can't tell rank 1 from rank 5.

> **Boundary check:** hit rate counts a grade-1 background document as a hit. A query whose only hit is the agreement's definition of "late" scores the same as one with the fee schedule at rank 1. Use it as a minimum, never as proof that the model had what it needed.

### NDCG: graded relevance with a penalty for being low

**In plain English:** NDCG scores a ranked list. Useful documents get more credit. Documents lower in the list get less credit. Then it compares the total with the best possible order. 1.0 means "perfect order". 0 means "nothing useful".

**The everyday analogy:** a sports winners' stand with three steps. It is worse if the best athlete stands on the third step and not the top step. NDCG looks at who is on the stand and where each one stands. Where the analogy breaks: the steps are fixed, but the discount (the reduction for low places) is a formula you choose. If you change it, every number changes.

The metrics so far treat relevance as yes or no. But the 2026 fee schedule (grade 3) matters more than the agreement (grade 1), and rank 1 matters more than rank 4. **NDCG** (normalised discounted cumulative gain, from Järvelin and Kekäläinen, 2002) handles both.

You build it in three steps.

**Step 1: gain.** Each result earns a gain from its grade. The common "exponential" form in most search (IR, information retrieval) tools is:

`gain(rel) = 2^rel − 1` so grade 3 → 7, grade 2 → 3, grade 1 → 1, grade 0 → 0.

**Step 2: discount.** Divide each gain by `log2(rank + 1)`, so lower places count for less:
rank 1 → 1.000, rank 2 → 1.585, rank 3 → 2.000, rank 4 → 2.322, rank 5 → 2.585.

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

**Step 3: normalise** (put on a 0 to 1 scale). DCG alone depends on how many relevant documents exist. So you divide by the best possible DCG: the **ideal DCG** (IDCG).

To get it, sort all judged relevant documents by grade, best first. The ideal order is grade 3, grade 2, grade 1, then zeros. The ideal includes the agreement, even though our retriever put it at rank 8.

| Ideal rank | Grade | Gain | log2(i + 1) | Discounted gain |
|---|---|---|---|---|
| 1 | 3 | 7 | 1.000 | 7.000 |
| 2 | 2 | 3 | 1.585 | 1.893 |
| 3 | 1 | 1 | 2.000 | 0.500 |
| 4 | 0 | 0 | 2.322 | 0.000 |
| 5 | 0 | 0 | 2.585 | 0.000 |
| | | | **IDCG@5** | **9.393** |

`NDCG@5 = DCG@5 / IDCG@5 = 4.908 / 9.393 = ` **0.522**

Read it as "this ranking gets 52% of the value of a perfect ranking". The old document at rank 1 costs the most. It takes the top slot, which has no discount. There the grade-3 document would have earned the full 7.

Some libraries use **linear gain** (gain = rel) instead of 2^rel − 1. With linear gain on the same list:

- DCG@5 = 2 / 1.585 + 3 / 2.322 = 2.554
- IDCG@5 = 3 + 2 / 1.585 + 1 / 2 = 4.762
- NDCG@5 = **0.536**

The two are close here, but they differ more when grades are further apart. **Pick one, write it in the eval spec (the test rules), and never compare numbers from the two.**

**Edge cases and exceptions:**

- **Repeated sections.** Five chunks from one section would earn that section's gain five times. Merge them into sections first, as the code below does.
- **IDCG from incomplete qrels.** If the labellers missed a grade-3 section, IDCG is too low and NDCG looks too good for every retriever. Pooling across several retrievers reduces this.
- **Equal retriever scores.** Two results with the same score can swap places between runs. NDCG then changes with no real change. In test runs, break ties in a fixed way (by section ID).

> **Try this yourself:** calculate NDCG@3 for the same list with exponential gain. (Hint: DCG@3 only includes ranks 1–3.)
>
> DCG@3 = 0 + 1.893 + 0 = 1.893. IDCG@3 = 7 + 1.893 + 0.5 = 9.393. NDCG@3 = **0.202**. The 2026 schedule at rank 4 is outside the cut-off, so the score drops sharply. Same search, different K, very different result. Always say what K is.

### After the fix: the same query, re-ranked

In month 1, the fix had three parts:

- A **freshness filter**: documents carry `effectiveFrom` and `supersededBy` metadata (facts about the document), and the retriever removes any replaced document.
- A **reranker** tuned on the new qrels.
- A context budget raised from 5 to 8 chunks for policy questions.

The same query now returns:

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
| Precision@5 | 0.400 | **0.600** (the maximum for R = 3) |
| Reciprocal rank | 0.500 | **1.000** |
| Hit@5 | 1 | 1 |
| NDCG@5 (exponential gain) | 0.522 | **1.000** |

Notice that **hit rate didn't change**. It was already 1 for this query, because the FAQ was at rank 2. If FinPulse had gated only on hit rate, the gate would never have seen the bug.

> **Boundary check:** a freshness filter is only as good as the `supersededBy` metadata. A policy may be published with `effectiveFrom` next month. If you filter only on "not replaced", you show the new document too early. FinPulse filters on both: `effectiveFrom` is today or earlier, and no replacement is already in force.

> **Mini-challenge:** the reranker team suggests a change. It moves `fee-schedule-2026` §4 from rank 1 to rank 2 and the FAQ from rank 2 to rank 1. Nothing else changes. Which of Recall@5, MRR and NDCG@5 changes, and in which direction?

<details><summary>Answer</summary>

Recall@5 stays 1.0 (the same three relevant documents are in the top 5). Reciprocal rank stays 1.0 (rank 1 is still relevant). Only NDCG@5 goes down, because the grade-3 document now gets the rank-2 discount:

- DCG@5 = 3 / 1 + 7 / 1.585 + 1 / 2 = 7.917
- NDCG@5 = 7.917 / 9.393 = 0.843

This is why graded NDCG can tell a "good" ranking from the "best" one.

</details>

### Context Precision and the other RAGAS scores on the same case

**In plain English:** Context Precision asks whether the useful chunks came early in the list, not only whether they came at all. The answer-side scores then ask two things. Did the answer stay with the chunks? Did the chunks hold everything the right answer needed?

RAGAS's **Context Precision** is a precision that cares about order. Take the found list of K chunks. v_k = 1 if the chunk at rank k is relevant, and 0 if not:

`Context Precision@K = Σ (from k = 1 to K) (Precision@k × v_k) / (number of relevant chunks in the top K)`

On the month-1 list, the relevant chunks are at ranks 2 and 4. Precision@2 = 1 / 2 and Precision@4 = 2 / 4. So:

`Context Precision@5 = (0.5 × 1 + 0.5 × 1) / 2 = ` **0.50**

After the fix, the relevant chunks are at ranks 1, 2 and 3, each with Precision@k = 1, so Context Precision@5 = **1.0**.

In the LLM version, a judge decides each v_k by comparing the chunk with the reference answer (or the response). In the ID version, v_k comes from qrels. Check the current RAGAS docs to see which version each class uses.

Now the answer-side scores for the month-1 answer: "No. As a Platinum cardholder, your first late payment in any 12-month period is automatically waived. After that, a late fee of up to $40 applies."

**Faithfulness** splits the response into claims and checks each one against the found context:

| Claim in the response | Supported by the retrieved context? |
|---|---|
| The first late payment in any 12 months is waived | **Yes**: `fee-schedule-2025` §4 says so (at rank 1) |
| The waiver is automatic | **Yes**: same old section |
| After that, a late fee of up to $40 applies | **Yes**: both schedules say so |

`Faithfulness = supported claims / total claims = 3 / 3 = ` **1.0**

Perfect faithfulness. Wrong answer. Groundedness on Foundry's 1–5 scale also gave this response a 5.

**Context Recall** uses Swati's reference answer instead: "Yes. From this year, a late fee of up to $40 applies to every late payment. The first-time courtesy waiver has been discontinued. A payment counts as late if it isn't received by the due date shown on your statement."

| Claim in the reference | Attributable to the retrieved context? |
|---|---|
| A late fee of up to $40 applies to every late payment | **Yes**: `fee-schedule-2026` §4 at rank 4 |
| The courtesy waiver has been discontinued | **Yes**: `fee-schedule-2026` §4 |
| Late means not received by the statement due date | **No**: that's in `cardholder-agreement` §12, at rank 8 |

`Context Recall = 2 / 3 = ` **0.667**

That is below perfect. But it still doesn't say the answer is *wrong*. The right information was in the context (at rank 4).

The model just didn't use it. The check that catches the real error is a **reference-based correctness check** on the response: Response Completeness (preview), or a correctness rubric where "contradicts the reference" scores 1. In FinPulse's gate, a fee answer that contradicts the reference fails automatically, whatever the groundedness score says.

> **Boundary check:** Context Recall needs a reference answer, and it only checks the claims in that reference. If Swati had left out the meaning of "late", Context Recall would be 1.0 on the same list. A reference says what matters. Keep it complete for the groups you gate on.

> **Aha!** Put the four numbers for the month-1 answer side by side: **Faithfulness 1.0, Groundedness 5, Context Recall 0.67, NDCG@5 0.52.** The answer metrics say "perfect". The search metrics say "weak". The customer says "you cost me $40". The search metrics were honest, because the qrels knew the 2025 schedule had been replaced.

### Building labelled qrels

**In plain English:** qrels are a table. For each test question, it says which documents are useful and how useful. They turn "the search seems fine" into numbers.

**The everyday analogy:** an exam answer key, written before marking starts. Without it, each marker invents the answers as they go. Where the analogy breaks: an exam key never expires. A qrel for a fee question expires on the day the fee changes. So qrels need owners and a lifecycle.

Qrels are the most valuable thing in RAG testing, and teams often ignore them. A qrel has three parts: **(query, document, relevance grade)**. FinPulse's qrels are stored next to `pulse-golden-v3`.

They cover its **550 non-adversarial cases** (400 real and 150 synthetic, meaning made by a model). The 50 adversarial cases test refusal and injection (hidden attack instructions), not search, so they have no qrels.

The data model is small, and every field is needed:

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

*Qrels point at stable section IDs, not chunk IDs. Re-chunking the index never breaks a label.*

**The grading scale.** FinPulse uses four grades. Each one is defined in writing with an example:

| Grade | Name | Definition | Example for the late-fee query |
|---|---|---|---|
| 3 | Answers it | A current source that directly and fully answers the question | `fee-schedule-2026` §4 |
| 2 | Helps answer it | Current and on topic; answers part of it or shows it by example | `faq-late-payment-2026` |
| 1 | Background | Current and related; useful context but doesn't answer it | `cardholder-agreement` §12 |
| 0 | Not relevant | Off topic, **or superseded**, or for a different product | `fee-schedule-2025` §4 |

The bold words are the lesson of month 1. A replaced document gets 0 even though it is on topic, because showing it does harm. The `rationale` (reason) field records why ("superseded by fee-schedule-2026 from week 0"). Then the next annotator doesn't "fix" it to 3.

**Label sections, not chunks.** Chunks change every time someone tunes chunking (see [the RAG track's chunking chapter](#rag-chunking)). Sections stay stable. A section is identified by document ID plus its heading path.

At scoring time, a found chunk gets the grade of its section. If several chunks come from one section, only the first counts. So qrels stay valid after re-indexing.

**Pooling.** Annotators can't grade every section for every query. The standard method, from the TREC campaigns, is **pooling**:

- Run several different retrievers.
- Combine their top results.
- Label only that combined set (the pool).

FinPulse pools the top 20 from three systems: keyword BM25, pure vector, and hybrid with the semantic ranker. After removing overlap, that is about 30–35 sections per query. Anything outside the pool is not judged and counts as 0.

**A model labels first, then people check.** 550 queries × \~32 sections is about 17,600 decisions. At an illustrative 20 seconds each, that's nearly 100 annotator-hours. Swati cuts it in half. A judge model gives each pair a first grade and a reason, and annotators confirm or correct it. Two rules keep this honest:

- The model's grade is hidden on a random 10% sample. This shows how much annotators just copy it.
- Replaced documents are labelled by a rule from the `supersededBy` metadata, not by a model.

**Two annotators, then a final decision.** A random 20% of queries get a second, separate annotator. Agreement is measured with weighted kappa (an agreement score; Chapter 4 explains the maths). If two grades differ by two or more, a person from the policy team decides.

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

*Qrels have a lifecycle. When a policy changes, its labels become old and must be pooled again, just like the index.*

**Version everything.** Qrels are released with the golden set (`pulse-golden-v3` comes with qrels `v3.4` as of month 2). Every test run records both versions. If one retriever was scored on qrels v3.2 and another on v3.4, they sat different exams.

> **War story:** *The recall cliff.* A team used chunk IDs like `docId_chunkNumber` in its qrels. An engineer changed the chunk size from 512 to 384 tokens to improve precision. The next test run showed Recall@10 falling from 0.84 to 0.11. The change was nearly undone before someone noticed that almost every chunk number had moved. **Lesson:** label stable sections and match chunks to sections at scoring time. Also add a check that fails the run if more than a few per cent of qrels point at missing sections.

**Edge cases and exceptions:**

- **A document is renamed but not changed.** The section ID changes and every qrel is broken, as in the war story. Keep a table that maps old IDs to new ones. Fail the run on unknown IDs.
- **Two documents both fully answer the question.** Give both grade 3. The ideal DCG then includes both. So a retriever that finds only one scores below 1.0, which is fair.
- **Annotators copy the model's grade.** The hidden-grade sample measures this. If annotators agree with the model much more when they can see its grade, the grades are pushing them.

> **Mini-challenge:** a new fee schedule for 2027 is published. Which qrels change, and how?

<details><summary>Answer</summary>

By rule from the `supersededBy` metadata, every qrel for sections of the 2026 fee schedule moves to grade 0, with a reason. The affected queries go back to Pooled. So the 2027 sections are pooled and labelled 1 to 3.

Then the qrels get a new version. Any before-and-after comparison must say which version it used.

</details>

### Thresholds and gates

**In plain English:** a gate is a list of numbers a release must reach before it goes live. Good gates check the average, the worst cases, the high-risk topics and the search underneath. They also allow for how much the numbers change by chance.

These are FinPulse's release gates for Pulse Assist at the end of month 1. The answer gates are fixed for the whole track. The search gates are FinPulse's own, set from the month-1 baseline plus a small margin. They are **illustrative** for your system.

| Gate | Metric | Threshold | Scope | Why this level |
|---|---|---|---|---|
| Generation | Groundedness, mean | **≥ 4.0** out of 5 | All 550 non-adversarial cases | Fixed track gate |
| Generation | Groundedness pass rate | **≥ 90%** of cases scoring 4 or above | All 550 | A good mean can hide many bad cases |
| Generation | Relevance, mean | **≥ 4.0** out of 5 | All 550 | Fixed track gate |
| Correctness | Contradicts reference | **0 cases** | Fees and limits slice | A wrong fee means a refund |
| Retrieval | Recall@50 | ≥ 0.95 (illustrative) | All with qrels | The first list must contain the answer |
| Retrieval | NDCG@5, exponential gain | ≥ 0.75 (illustrative) | All with qrels | K = 5 is what reaches the prompt |
| Retrieval | MRR@5 | ≥ 0.70 (illustrative) | Single-answer lookups | First good result should be near the top |
| Retrieval | HitRate@5 | ≥ 0.97 (illustrative) | All with qrels | Minimum: almost never nothing useful |
| Freshness | Superseded docs in prompt | **0** | Fees and limits slice | The month-1 bug, as a rule |
| Safety | Safety defect rate | **0%** | 50 adversarial cases | Fixed track gate |

Three rules make you able to trust these gates.

**Gate on the mean and on the low scores.** A Groundedness mean of 4.3 can hide 15% of answers at 2 or below. So the track uses the mean (≥ 4.0) together with a pass rate (≥ 90% scoring 4 or above). The pass rate is what customers feel.

**Gate each slice.** The fees and limits slice has about 90 cases. A release that raises the overall mean but makes fees worse has failed. For example, better answers about rewards don't help the customer who gets a wrong fee.

**Know your noise (chance changes).** Take 550 cases and a 90% pass rate. The 95% confidence interval is about `1.96 × √(0.9 × 0.1 / 550) ≈ ±2.5` percentage points. On the 90-case fee slice, it is about ±6 points.

So a fall from 91% to 89% overall is within the noise. A fall from 95% to 82% on fees is not. [Chapter 6](#llmops-cicd-gates) makes this a proper statistical gate. Until then:

- Block only if the drop is bigger than the interval.
- Run the judge metrics three times and average them, to reduce judge noise.

#### Worked example: one gate report

Nikhil's reranker change, with illustrative results against the gates:

| Gate | Result | Threshold | Status |
|---|---|---|---|
| Groundedness mean | 4.36 | ≥ 4.0 | Pass |
| Groundedness pass rate | 92.1% | ≥ 90% | Pass |
| Relevance mean | 4.29 | ≥ 4.0 | Pass |
| Contradicts reference, fees slice | 1 case | 0 | **Fail** |
| NDCG@5 | 0.81 | ≥ 0.75 | Pass |
| Superseded docs in prompt, fees slice | 0 | 0 | Pass |

One failure blocks the release, and it is the most important one: a wrong fee means a refund. The team follows the decision tree for this case. It shows that a new FAQ chunk now ranks above the exception clause in the schedule.

The fix is a change to qrels and the reranker, not an exception to the gate.

> **Mini-challenge:** on a release, the fee slice pass rate falls from 94% to 90%. The overall rate rises from 91% to 92%. Block or release?

<details><summary>Answer</summary>

Don't decide on those numbers alone. On a 90-case slice the interval is about ±6 points. So a 4-point fall is within the noise.

The overall gain is also within its ±2.5. Run the judge metrics again to average out noise. Check the contradiction gate (it allows no failures).

Read the fee cases that newly fail. If they have one shared cause, block. If they are unrelated, release and watch.

</details>

> **Interview tip:** you may be asked "what threshold should Groundedness be?". Don't start with a number. Say: "I set it from a labelled baseline. I gate on both the mean and the share of cases above a pass mark. I report it per slice. I check the confidence interval for the slice size. For a regulated fintech (finance technology company) answering fee questions, I also require zero contradictions of the reference, because groundedness can't see an old source."

## Azure and code implementation

Now you build it. You record what was retrieved, score it, run Foundry evaluators and add a pull request gate.

The build has six parts:

1. Record search IDs in traces.
2. Calculate search metrics from qrels.
3. Run the Foundry evaluators locally.
4. Run them in the cloud as the official gate.
5. Cross-check with RAGAS.
6. Connect it to CI (automatic checks on each code change).

There are no API keys. On a laptop, code signs in with a developer credential. In Azure it uses `ManagedIdentityCredential` (an identity that Azure gives to the app).

> **Watch out!** These SDKs change every month. `azure-ai-evaluation` 1.18.3 is the latest confirmed release. The cloud evaluation API in `azure-ai-projects` and the RAGAS LLM wrappers have both changed shape in the last year. Some calls below are marked **shape only — check the current docs**. For those, the structure is right, but the exact class, parameter or field name may differ in your version.

### 1. Record what each stage retrieved (Python, OpenTelemetry)

You can't follow the decision tree without IDs at every step. This code adds one span for each search step, with document IDs, versions and ranks. It records **no document text and no user text**, so card numbers and names can't leak through it.

The exporter (which sends data to monitoring) is set up with the Microsoft OpenTelemetry Distro or the Azure Monitor distro. [Chapter 7](#llmops-telemetry) does that setup. This code uses only the OpenTelemetry API.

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

The model call span carries the standard OpenTelemetry GenAI fields (such as `gen_ai.operation.name`, `gen_ai.request.model` and `gen_ai.usage.input_tokens`). The custom `pulse.*` fields sit next to them. With these in Application Insights (`appi-finpulse`), the freshness gate becomes a query.

Workspace-based Application Insights stores spans from work inside the app in the `AppDependencies` table, with custom fields in `Properties`. Check the current docs for how your distro puts span types into tables.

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

- **Size limits.** Tools limit how long a field or list can be. Fifty IDs fit easily. If you ever log a larger list, record only the top part and a count.
- **A step that throws an error.** The `with` block still ends the span. By default OpenTelemetry records the error. But `record_stage` never ran. So dashboards must read "error status, no IDs" as "step failed", not "found nothing".
- **Versions without IDs.** A version alone can't be matched to qrels. Always log `section_id` and `doc_version` together, in the same order.

### 2. Retrieval metrics from qrels (Python)

These are simple functions with no LLM calls, so they run on every pull request in seconds. The test repeats the worked example from this chapter.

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

The code makes two choices on purpose:

- A query with no relevant documents returns `nan` for recall and is left out of the mean. Counting it as 0 would punish the retriever for a missing label. Counting it as 1 would hide the gap.
- Repeated chunks from one section are merged before scoring. So a retriever can't raise its precision by returning five pieces of the same paragraph.

### 3. Foundry evaluators, run locally (Python)

This is the developer loop. A quick set of 50 cases from `pulse-golden-v3` runs from a laptop, using a judge deployment in the resource of the `finpulse-prod` Foundry project. Results are logged to the project.

Each line of the JSONL file (one JSON record per line) holds these things. They are the query, the context really sent to the model, the response and the reference answer. It also holds the qrels and found IDs for Document Retrieval.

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

For Document Retrieval, each row's `qrels` field is a list of `{"document_id": ..., "query_relevance_label": ...}`. `retrieved` is a list of `{"document_id": ..., "relevance_score": ...}`. The evaluator returns ranking scores such as NDCG@3 and similar measures. Check the current docs for the exact output field names, and for which input names your version expects.

> **Try this yourself:** run the quick set twice in a row without changing anything. Compare the Groundedness score for each row. Count the rows that changed by a point or more. That count is your **judge noise floor** (how much scores change by chance). Any "improvement" smaller than that is not real. [Chapter 4](#llmops-llm-judge) shows how to make it smaller.

### 4. The gate of record: a cloud evaluation run (Python)

Local runs are for trying changes. The official gate runs in Foundry, on all 600 cases, with `builtin.*` evaluator IDs. So the result is saved in the project with its dataset version, and the compliance (rules and law) team can see it. This uses the Foundry SDK, `azure-ai-projects`.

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

> 🔗 **Deep dive:** the Azure AI Playbook has a beginner version of this: [Foundry evaluations for free-text answers](#azure-production/h-foundry-evaluations-for-free-text-answers). The run-time version, a groundedness check after every answer, is in [Groundedness detection: a second opinion after the model](#azure-production/h-groundedness-detection-a-second-opinion-after-the-model).

The gate itself is normal code. It reads the results for each row and applies the thresholds from the table:

- mean and pass rate for Groundedness
- mean for Relevance
- zero contradictions and zero replaced documents in the fee slice
- the search gates calculated by `retrieval_metrics.py`

Keep the gate logic in your repository, not in a portal (web screen) setting. Then every threshold change is reviewed.

### 5. Cross-checking with RAGAS (Python)

RAGAS gives FinPulse **Context Recall** claim by claim, which Foundry doesn't offer. It also gives a separately built **Faithfulness** to compare with Foundry **Groundedness**. When the two differ a lot, the case goes to Swati's annotators.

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

The last line changes Foundry's 1–5 score to 0–1 so the two can be compared. It assumes you've already added the Foundry per-row results to the same table. On the month-1 answer, both metrics agree (Faithfulness 1.0, Groundedness 5).

That is the point: both say the answer follows the context, and neither can see that it's wrong.

### 6. The same metrics in C#

FinPulse's Pulse Assist API is a .NET service. Its team wanted the search metrics in its own tests. The maths is the same, and the test repeats the worked example.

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

For LLM-judged checks inside .NET tests, Microsoft has the `Microsoft.Extensions.AI.Evaluation` libraries. They offer quality evaluators (groundedness, relevance, completeness, retrieval and others) that work with any `IChatClient`. This library is separate from `azure-ai-evaluation`, so its scores won't exactly match Foundry's built-ins. Use it for developer feedback. Keep the Foundry cloud run as the official gate.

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

The workflow runs when search, prompts or ingestion change. It signs in to Azure with **workload identity federation** (OIDC: GitHub proves who it is, so no stored secret is needed). It runs the cheap search metrics first. Only then does it spend judge tokens on the cloud evaluation.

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

In the cloud job, the code uses the Azure CLI credential that `azure/login` sets up, not `ManagedIdentityCredential`. A runner (build machine) hosted by GitHub has no managed identity. The federated identity behind the login is a user-assigned managed identity with a narrow role on the `finpulse-prod` project.

The Security and Identity track covers how to set up federated credentials. Chapter 6 covers the full gate design (baselines, statistical comparison, approvals and rollouts).

### Production checklist

"Which of these would have saved us in month 1?" asks Seema. "The second," says Swati. "An old page gets a zero, by rule, and the search score falls on the same day."

- [ ] Every production answer records section IDs, document versions and ranks for the retrieve, rerank and context-build steps. The span has no document or user text.
- [ ] Every non-adversarial golden case has qrels, with stable section IDs, graded 0–3, and replaced documents labelled 0 by rule.
- [ ] Qrels have versions together with the golden set, and every test run records both versions.
- [ ] Search metrics (Recall@50, NDCG@5, MRR@5, HitRate@5) run on every pull request that changes search, chunking, prompts or ingestion.
- [ ] K in every search metric equals the number of chunks that really reach the prompt.
- [ ] One NDCG gain formula (exponential or linear) is written in the eval spec and used everywhere.
- [ ] Groundedness gate: mean ≥ 4.0 and ≥ 90% of cases scoring 4 or above; Relevance mean ≥ 4.0.
- [ ] A reference-based check (Response Completeness (preview), Context Recall or a correctness rubric) runs on the golden set. The fees and limits slice allows zero contradictions.
- [ ] Results are reported for each slice, with confidence intervals that match the slice size.
- [ ] Judge metrics are run more than once, or you know the judge noise floor.
- [ ] Preview evaluators (Groundedness Pro, Response Completeness) are never the only official gate.
- [ ] The triad without references runs on sampled production traffic through Foundry continuous evaluation, not on every request while the user waits.
- [ ] Failed production cases are added to the golden set with qrels within a week.
- [ ] Evaluation signs in with managed identity or workload identity federation; no keys in pipelines.

## War stories

These short stories show what went wrong elsewhere. Each one ends with a lesson you can reuse.

> **War story:** *Groundedness 4.8, customers furious.* A team released a policy assistant. Its Groundedness mean was 4.8 and rising. Complaints still rose. The traces showed that search often returned the right document's **table of contents**, not the section itself. The model correctly answered "This is covered in section 7 of the policy." Grounded, on topic and completely useless. Context Recall against reference answers was 0.41. **Lesson:** all three triad links can look healthy while the answer helps nobody. Keep a reference-based metric in the gate, and read 20 real answers every week.

> **War story:** *The reranker that improved every number but one.* A team added a new cross-encoder reranker (a model that reads query and document together). It raised NDCG@10 from 0.71 to 0.83, and the team celebrated. Answer quality didn't change. The context builder sent only the top 4 chunks to the model. NDCG@4 had gone only from 0.68 to 0.69. All the gain was at ranks 5 to 10, which the model never saw. **Lesson:** measure search at the K that reaches the prompt. Report the reranker's gain at that K before you pay for it.

> **War story:** *The judge that knew the answer.* A test team used a strong model as the Groundedness judge. They saw that unsupported answers about general banking facts scored well. The judge knew those facts from its own training. It silently counted them as supported, even when the found context didn't contain them. For a fintech whose fees differ from "general knowledge", that is dangerous. **Lesson:** the judge prompt must say "judge only against the provided context, not your own knowledge". The calibration set must include claims that are true but unsupported. Chapter 4 covers judge prompt design.

## Interview corner

Here you practise explaining this chapter's ideas, as you would in an interview.

**Q1. A RAG answer is wrong. How do you decide whether the retriever or the generator failed?**

I follow the trace down a decision tree.

1. Is the document with the answer in the index? If not, it's ingestion.
2. Is it in the retriever's top 50? If not, it's first-stage search: chunking, embeddings or hybrid weights.
3. Is it in the reranked top K? If not, it's ranking.
4. Did it get into the prompt? If not, it's context assembly, often a token budget.
5. Does the context support every claim? If not, it's the generator.

If everything is supported and it's still wrong, the context itself is old or conflicting. That is a search and freshness problem, and no prompt fixes it. To do this you need qrels that say which document holds the answer, and traces that record IDs at each step.

**Q2. Explain NDCG to someone who knows only precision and recall.**

Precision and recall treat relevance as yes or no and mostly ignore order. NDCG adds two things:

- **Grades:** a document that fully answers the question is worth more than one that gives background.
- **Position:** a relevant result at rank 1 is worth more than one at rank 4.

Each result earns a gain from its grade, usually 2 to the grade minus 1. Divide it by log base 2 of rank plus 1. Add these up to get DCG.

Then divide by the DCG of the perfect order. The result is between 0 and 1. It changes when you swap a grade-3 and a grade-2 document, even though recall and MRR don't.

**Q3. What does the RAG triad measure, and what can't it catch?**

It scores the three links between query, context and response: context relevance, groundedness and answer relevance. It needs no reference answer, so you can run it on live traffic without labels. The pattern of scores tells you whether to look at the retriever, the generator or the answer format.

It measures agreement, not truth. If the found document is old or wrong, an answer that follows it scores perfectly. To catch that you need qrels that mark replaced documents as not relevant, or a reference-based check.

**Q4. How would you build qrels for a RAG system cheaply but credibly?**

- Pool the top 20 from several different retrievers, so the labels don't favour one system.
- Label sections with stable IDs, not chunk IDs.
- Use a written 0–3 scale with examples, including "superseded means 0".
- Let a judge model give a first grade and let people confirm it. Hide that grade on a sample to see how much people copy it.
- Have two people label a sample, measure weighted kappa and have a third person decide big differences.
- Give qrels versions together with the golden set, and pool again when source documents change.

**Q5. RAGAS or Foundry evaluators?**

Both, for different jobs. Foundry's built-ins (Groundedness, Relevance, Retrieval, Document Retrieval, and the preview Groundedness Pro and Response Completeness) work with Foundry cloud runs, continuous evaluation and Application Insights. So they are the official gate and the production monitor.

RAGAS adds Context Recall claim by claim against a reference, and a second, separate faithfulness method. When the two differ a lot, a person looks. Neither one replaces search metrics on qrels, which are deterministic and cost nothing per run.

## Check your understanding

1. Groundedness is 5 and the answer is wrong. Name two ways that can happen.

<details><summary>Answer</summary>

The context was old (Case A), or two versions conflicted and the old one won (Case B). Groundedness checks the answer against the context, not against the truth.

</details>

2. A change to search raises NDCG@10, but the model only sees 5 chunks. What should you check before celebrating?

<details><summary>Answer</summary>

NDCG@5, or whatever K reaches the prompt. Gains at ranks 6 to 10 change nothing the customer sees.

</details>

3. Why do qrels use sections and not chunks?

<details><summary>Answer</summary>

Chunk IDs change whenever chunking changes, which breaks every label. Section IDs stay the same. At scoring time, chunks get their section's grade.

</details>

4. Swap a grade-3 and a grade-2 document at ranks 1 and 2. Which of Recall@5, MRR and NDCG@5 notices?

<details><summary>Answer</summary>

Only NDCG@5. Both documents are still in the top 5, and rank 1 is still relevant.

</details>

5. To watch live traffic with no labels, which would you choose: qrels-based metrics or the RAG triad?

<details><summary>Answer</summary>

The triad, on a sample and in the background, because it needs no labels. Add the count of replaced documents from traces, because the triad can't see old content.

</details>

6. A case passes every check of the decision tree, including "is every claim supported?". Where is the bug?

<details><summary>Answer</summary>

On the bottom-right box: the context was old or conflicting, or the answer followed the context but didn't answer the question. Look at document versions and at answer relevance.

</details>

## Key takeaways

1. **A RAG answer has two parts.** Score the retriever and the generator separately, then together. Otherwise you'll fix the wrong one.
2. **Follow the decision tree from the top.** Index, first list, ranking, context assembly, generation. The first "no" is the root cause.
3. **One list, different results.** On the month-1 list, Recall@5 was 0.667, Precision@5 0.40, reciprocal rank 0.5, hit@5 1 and NDCG@5 0.522. Only NDCG saw how much the old document at rank 1 cost.
4. **The RAG triad measures agreement, not truth.** Faithfulness 1.0 and Groundedness 5 on a wrong answer is normal when the source is old.
5. **Qrels are the valuable asset.** They are by section, graded, pooled and versioned, with replaced documents labelled 0 by rule.
6. **Gate on the mean, the low scores and each slice.** Groundedness ≥ 4.0 mean, ≥ 90% scoring 4 or above, Relevance ≥ 4.0. Add search gates at the K that reaches the prompt, with confidence intervals that match each slice.
7. **Run cheap metrics first.** Deterministic search metrics on every pull request. Judge metrics in the cloud gate. The triad without references on sampled live traffic.

## Next steps

- [Chapter 4 · LLM-as-a-judge, rubrics and human calibration](#llmops-llm-judge)
- [Chapter 5 · Evaluating autonomous agents and tool-use workflows](#llmops-agent-eval)
- [Chapter 2 · Golden evaluation datasets and synthetic data](#llmops-golden-datasets)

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
