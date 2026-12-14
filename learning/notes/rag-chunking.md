---
title: Chapter 5 · Chunking strategies and metadata enrichment
track: RAG and LLM Applications
date: 2026-12-02
summary: Why a chunk boundary can separate a clause from its exception, how fixed-size, recursive, structure-aware, semantic, parent-child, late-chunking and contextual-retrieval strategies cut the same contract differently, how to size chunks, and how to design tenant, ACL, effective-date and version metadata so that filters run inside the vector query rather than after it.
---

## In short

A retriever never sees your documents. It sees **chunks**: the pieces you cut the documents into before embedding them. Whatever you cut apart, the retriever can't put back together, and the model can't reason about what it was never given. Chunking is the step that decides what "a fact" means to your whole RAG system, and it's usually written in an afternoon by someone who is about to move on to something more interesting.

Think of a librarian who has to answer questions by handing out index cards. If each card holds half a sentence, the cards are useless. If each card holds a whole chapter, the reader drowns. If a card says "except as provided in 12.3" and the card for 12.3 sits in another drawer, the reader walks away with the wrong answer and full confidence. Chunking is deciding what goes on each card. **Metadata** is what's written on the back of the card: whose it is, which version, when it applies and who may read it.

This chapter covers both halves:

1. **Chunking strategies**, each applied to the same short contract so you can see the outputs side by side: fixed-size with overlap, recursive character splitting, document-structure (Markdown header) chunking, semantic chunking, parent-child ("small-to-big"), late chunking, contextual retrieval, and a note on RAPTOR.
2. **Chunk size trade-offs**: why small chunks retrieve precisely but answer badly, and large chunks do the opposite.
3. **Metadata schema design**: tenant, ACL groups, effective dates, version, source URL, page, section path, language and document type, and why each one exists.
4. **Pre-filtering vs post-filtering**: why a filter applied after the vector search silently starves your results, and why security filters must never be applied that way.
5. **The Azure AI Search index schema** for DocuMind's `contracts-v2` index, with Python and C# to build, load and query it.

Key facts to anchor on:

- There is no universally best chunker. **Structure first, then size**: cut along the document's own headings and clauses, and only fall back to character or token limits inside a section that is too long.
- **Parent-child retrieval** (search small, answer big) is the most reliable fix for "the answer was split across chunks". You match on a precise child and hand the model its parent.
- Anthropic's **Contextual Retrieval** write-up (September 2024) prepended 50–100 tokens of generated context to each chunk and reported a **35%** drop in top-20 retrieval failures from contextual embeddings alone, **49%** with contextual BM25 added, and **67%** with reranking on top.
- **Late chunking** (Jina AI, arXiv 2409.04701) embeds the whole document first and pools token vectors per chunk afterwards, so each chunk's vector "knows" its surroundings. It needs an embedding model that exposes token-level outputs, which the Azure OpenAI embeddings API doesn't.
- **Effective dates and version are retrieval inputs, not reporting columns.** Without them, two versions of a policy compete for the same query and the model blends them.
- In Azure AI Search, filters on a vector query can run **before** the vector search (pre-filter) or **after** it (post-filter). Tenant and ACL filters belong in the query, pre-filtered, every time.

> 🔗 **Deep dive:** if chunking, overlap and metadata are new to you, start with the beginner's on-ramp: [Step 2: chunking, how to cut the cake](#azure-rag-search/h-step-2-chunking-how-to-cut-the-cake) and [Step 3: metadata, the labels on the shelf](#azure-rag-search/h-step-3-metadata-the-labels-on-the-shelf) in the Azure AI Playbook. The indexing patterns this chapter goes deep on are catalogued in [Part 2: Build a smarter shelf (indexing patterns)](#azure-rag-patterns/h-part-2-build-a-smarter-shelf-indexing-patterns). This chapter is the engineering depth behind them.

## The production AI failure

### Month 4, Wednesday 11:05: the clause that lost its exception

11:05 on a wet Wednesday. In a glass meeting room at Halden Freight, the general counsel has a supplier's breach notice open on one screen and DocuMind on the other. Her board meets at two, and she needs one fact before then: if Brightwater Systems leaked their customers' data, how much can Halden recover? She types the question. The answer is back before her coffee has cooled.

By month 4, DocuMind's contract-analysis product is in front of paying customers. Sushma Karve, head of product for contract analysis, has signed three enterprise tenants on the strength of one feature: "Ask your contracts". A customer's legal team types a question, and the assistant answers with citations to the exact clause.

On Wednesday morning, the general counsel of Halden Freight, one of those tenants, asks a question that matters:

> "If our supplier, Brightwater Systems, leaks our customer data, is their liability capped?"

The assistant answers in under three seconds:

> "Yes. Under clause 12.1 of the Master Services Agreement, each party's total liability in any contract year is capped at the fees paid by the Customer in the twelve months before the claim. [MSA v3, clause 12.1, page 14]"

The citation is real. The clause is real. The text is quoted accurately. And the answer is wrong.

Clause 12.1 begins with six words the model never weighed properly: "Except as provided in clause 12.3". Clause 12.3 says the cap doesn't apply to a breach of clause 14, Confidentiality and Data Protection. A data leak is exactly that kind of breach. The supplier's liability for leaking customer data is **uncapped**.

Mrunal Ghate, DocuMind's in-house legal expert, is reviewing a sample of customer conversations that afternoon as part of the weekly quality check she set up after the hallucinated-citation incident in month 2. She stops on this one. "This isn't a hallucination," she writes in the incident channel. "It's worse. Every word is true, and the conclusion is wrong. A lawyer would get struck off for this answer."

### 11:40: why the retriever never saw 12.3

You pull the request trace. The retrieval step returned five chunks. Clause 12.1 was the top hit, with a strong similarity score: it talks about liability, caps and claims, which is exactly what the question was about. Clause 12.3 wasn't in the top five. It wasn't in the top fifty.

The reason is the chunker. The production ingestion pipeline still uses the splitter from Nilesh Bapat's weekend prototype: 1,000-character chunks with no overlap, cut wherever the character count runs out. Nilesh built it in a weekend to prove the idea worked, and it did. Nobody had revisited it since, because nothing had visibly broken.

In the Halden Freight MSA, clause 12 runs across a page break, with a long running header and a table of defined terms in the middle of it. The 1,000-character window put 12.1 and 12.2 in one chunk and 12.3 in the next. The second chunk starts with "The cap in clause 12.1 does not apply to: (a) breach of clause 14". Its embedding is about *exceptions*, *confidentiality* and *indemnities*. To an embedding model, that's a different topic from "is liability capped for a data leak?", so it scored lower than four other chunks about liability in general.

So the retriever did its job: it found the chunks most similar to the question. The model did its job: it answered from the context it was given. The failure happened at ingestion, weeks earlier, when a character counter decided where one legal thought ended.

```mermaid
sequenceDiagram
  participant U as Halden Freight counsel
  participant API as DocuMind API
  participant S as Azure AI Search
  participant M as Azure OpenAI
  U->>API: Is the supplier's liability capped for a data leak?
  API->>S: Hybrid query on contracts-v2, tenant filter, top 5
  S-->>API: Chunk 12.1 and 12.2, plus 4 general liability chunks
  Note over S: Chunk holding 12.3 ranks 63rd, never returned
  API->>M: Question plus 5 chunks
  M-->>API: Yes, capped under 12.1, with citation
  API-->>U: Confident, cited and wrong
```

### Thursday 09:30: two versions, one answer

While you're still writing up the clause incident, Satish Limaye, the customer-support operations lead, forwards a second problem. A different tenant, a facilities company, uses DocuMind to answer staff questions about its internal policies. A member of staff asked:

> "How quickly do we have to tell a customer about a security incident?"

The assistant replied "within 72 hours", citing the company's Information Security Policy. The customer's compliance manager complained the same day: the policy changed in June. Version 5.0, effective from 1 June, says **24 hours**. Version 4.2, effective from January the year before, said 72.

Both versions were in the index. The ingestion pipeline treated each upload as a new document and never retired the old one. When the question came in, both versions matched almost equally well, because they share 95% of their wording. The retriever returned two chunks from 4.2 and one from 5.0. The model saw "72 hours" twice and "24 hours" once, and went with the majority.

Nothing in the index said which version was current. There was no `version` field, no `effectiveFrom`, no `effectiveTo`. The file name included "v5" but nothing parsed it. The chunk text of 5.0 didn't mention its own version number on any page except the cover, and the cover page was a separate chunk.

> **Aha!** Both incidents look like generation failures, because the wrong words came out of the model. Both are ingestion failures. The model answered faithfully from what retrieval gave it, and retrieval returned faithfully what ingestion had built. If you only ever debug the prompt, you'll never find these.

### Thursday 14:00: the review

Anand Deshmukh, the CTO, calls a review. Nilesh is there, and he's braced for blame. He doesn't get any. You open with the point that matters: "The prototype did what a prototype should. The system let a prototype's chunker run in production for three months with no evaluation that could have caught this. That's on the system, and we fix the system."

Gitanjali Sathe, the search and information-retrieval engineer, has spent the morning testing the clause problem across the corpus. She builds a quick check: for every clause in every contract that contains "except as provided in", "subject to" or "notwithstanding", does the referenced clause sit in the same chunk? The answer: in **41%** of cases, it doesn't (an illustrative figure for this story, but the shape is typical of legal text cut by a character counter).

Ketaki Bhave, the security and compliance lead, raises a third worry: under GDPR, erasing a document means removing every chunk of every version. Chunks carry a `docId` but no lineage between versions, so the erasure job finds the latest upload and misses the older ones.

Mrunal brings the golden set she has been building since month 2: 240 contract questions, each with the clause or clauses a correct answer must cite. Gitanjali runs it against the current index. **Recall@5 is 0.61**: for 39% of questions, at least one required clause is missing from the top five chunks. For questions whose answer needs two clauses, recall@5 drops to 0.38 (illustrative figures).

The review's findings:

| Finding | Root cause | What fixes it |
|---|---|---|
| Clause separated from its exception | Fixed 1,000-character chunks with no regard for clause boundaries | Structure-aware chunking on clause headings; parent-child retrieval; cross-reference expansion |
| Exception chunk ranks low for the question | The chunk's embedding has no context about what it modifies | Contextual retrieval: prepend a short generated context to each chunk before embedding |
| Old and new policy versions mixed | No version or effective-date metadata; old versions never retired | `version`, `effectiveFrom`, `effectiveTo`, `isLatest` on every chunk; a date filter in every query |
| Erasure misses older versions | No lineage from chunk to logical document across versions | `docId` stable across versions, `versionId` per upload, erasure by `docId` |
| Nobody noticed for three months | No retrieval evaluation in the pipeline | Golden set, recall@5 and MRR on every chunking change (full evaluation is covered in the [LLMOps and AI Evaluation track](#llmops-story)) |

```mermaid
pie showData
  title Share of the 94 golden-set misses by root cause, per cent, illustrative
  "Clause split from its dependency" : 38
  "Wrong or mixed version retrieved" : 21
  "Answer in a table chunk with no headers" : 17
  "Chunk too large, vector diluted" : 14
  "Other" : 10
```

The pie chart is from Gitanjali's triage of the 94 golden-set misses (illustrative numbers). The biggest slice is the clause problem. The second is versions. The table slice is the pricing-table problem from Chapter 4, where the parser was fixed but the chunker still split tables from their header rows.

You leave the review with a mandate from Anand: rebuild chunking and metadata for the `contracts-v2` index, prove it on Mrunal's golden set, and don't ship until both incidents are impossible by construction, not merely unlikely.

### What "impossible by construction" means here

"Be more careful with chunk size" isn't a fix. Neither is "tell the model to look for exceptions". The model can't look for a chunk it was never given. The fixes need to be structural:

- A clause and the clause it depends on must reach the model together, **whatever** the retriever's top-k ranking does. That means retrieval returns a unit bigger than the unit it matched (parent-child), and that explicit cross-references are followed at query time.
- A superseded version must be **unable** to reach the model for a "what applies now?" question. That means the query carries a date filter, and the filter runs inside the vector search, not after it.
- A tenant's chunks must be **unable** to reach another tenant. That was already true through a tenant filter, but the review found it was applied as a post-filter in one code path. Ketaki makes it a release blocker.

The rest of this chapter is how you build each of those.

## Under the hood

### What a chunk is for

A chunk does two jobs, and they pull in opposite directions.

1. **It's a search key.** Its embedding (and its keywords, for BM25) must be specific enough that a question about one topic lands on it and not on its neighbours. A vector is a single point summarising everything in the chunk. The more topics a chunk mixes, the more its vector drifts towards a blurry average, and the worse it matches any one question.
2. **It's evidence.** Once retrieved, it's pasted into the prompt. It must carry enough surrounding meaning for the model to answer correctly: the exception, the defined term, the table header, the version it came from.

A small chunk is a sharp search key and thin evidence. A large chunk is rich evidence and a blunt search key. Every strategy in this section is a different way of resolving that tension, and the best ones stop pretending a single unit can do both jobs.

> **Aha!** The question "what chunk size should we use?" hides two questions: "what unit should we *match* on?" and "what unit should we *give the model*?" Once you separate them, most chunking problems get easier.

**In plain English:** a chunk is the piece of a document that search can find and the model can read. Making it small helps search find the right spot; making it big helps the model understand what it reads. You can't have both in one piece, so good designs use two.

Where the index-card analogy from the start of the chapter breaks: a librarian can walk to the next drawer when a card says "see 12.3". The retriever can't. It hands over the cards that matched and nothing else, so any "see also" has to be built into the system.

**A real-life worked example.** Clause 12.1 from the incident, doing both jobs:

| Job | As a 60-token chunk (12.1 alone) | As a 170-token chunk (all of clause 12) |
|---|---|---|
| Search key for "is liability capped?" | Sharp: it's about caps and nothing else | Blurred by excluded losses and exceptions, but still on topic |
| Evidence for "capped for a data leak?" | Wrong: no exception in sight | Right: 12.3 sits beside the rule |

The small chunk wins the search and loses the answer. That one table is the whole chapter in miniature.

> **Boundary check:** "match small, answer big" fixes dependencies that sit near each other. It doesn't fix a rule on page 4 and its exception on page 40, and it can't fix a document whose meaning lives in a table the parser mangled. Those need explicit links and a better parser.

### The sample contract

Every strategy below is applied to the same short extract, the shape of Halden Freight's MSA after the Chapter 4 parser has turned it into Markdown (817 characters):

```markdown
# Master Services Agreement

## 12. Limitation of liability

### 12.1 Liability cap
Except as provided in clause 12.3, each party's total liability under this Agreement in any contract year shall not exceed the fees paid by the Customer in the twelve months before the claim.

### 12.2 Excluded losses
Neither party is liable for indirect or consequential loss, or for loss of profit, revenue or goodwill.

### 12.3 Exceptions to the cap
The cap in clause 12.1 does not apply to: (a) breach of clause 14 (Confidentiality and Data Protection); (b) either party's indemnity obligations under clause 15; (c) death or personal injury caused by negligence; or (d) fraud.

## 13. Term and termination

### 13.1 Termination for convenience
Either party may terminate this Agreement on not less than 90 days' written notice.
```

The extract is tiny so you can see every boundary. The sizes used below (400 characters) are scaled down to match; real settings are in the size section later. The question to keep in mind is the one from the incident: "Is the supplier's liability capped for a data leak?" A correct answer needs 12.1 **and** 12.3 together.

```mermaid
flowchart TD
  Q["Does the document have<br/>reliable structure?"] -->|"Yes: headings, clauses"| S["Structure-aware split<br/>on headings"]
  Q -->|"No: plain text, transcripts"| R["Recursive split<br/>by separators"]
  S --> L["Any section too long<br/>for the child size?"]
  L -->|"Yes"| R
  L -->|"No"| P["Parent-child:<br/>clause is child, section is parent"]
  R --> P
  P --> C["Add context:<br/>contextual prefix or late chunking"]
  C --> X["Enrich metadata:<br/>tenant, ACL, version, dates, section path"]
  X --> E["Embed and index"]
  R -.->|"Topic drift inside<br/>long unstructured text"| SEM["Semantic chunking<br/>as a refinement"]
  SEM --> P
```

That flowchart is the recipe DocuMind ended up with. The sections below earn each box.

### Strategy 1: fixed-size with overlap

**The idea.** Count characters (or, better, tokens) and cut every N. To soften hard cuts, repeat the last M characters of each chunk at the start of the next. It's the slicing machine at the deli: every slice is the same thickness, whatever is inside the loaf.

Here's the sample with a 400-character window and 50 characters of overlap. These outputs come from running the splitter in the implementation section on the extract above:

```plaintext
--- chunk 1 (400 chars)
# Master Services Agreement

## 12. Limitation of liability

### 12.1 Liability cap
Except as provided in clause 12.3, each party's total liability under this
Agreement in any contract year shall not exceed the fees paid by the Customer
in the twelve months before the claim.

### 12.2 Excluded losses
Neither party is liable for indirect or consequential loss, or for loss of
profit, revenue or good

--- chunk 2 (400 chars)
ntial loss, or for loss of profit, revenue or goodwill.

### 12.3 Exceptions to the cap
The cap in clause 12.1 does not apply to: (a) breach of clause 14
(Confidentiality and Data Protection); (b) either party's indemnity
obligations under clause 15; (c) death or personal injury caused by
negligence; or (d) fraud.

## 13. Term and termination

### 13.1 Termination for convenience
Either party may

--- chunk 3 (117 chars)
13.1 Termination for convenience
Either party may terminate this Agreement on not less than 90 days' written notice.
```

Look at what happened:

- Chunk 1 ends mid-word ("good"), and chunk 2 starts mid-word ("ntial"). The overlap repeated text but didn't rescue a sentence boundary.
- 12.1 and 12.3 are in different chunks. The incident is reproduced exactly.
- Chunk 2 mixes the end of 12.2, all of 12.3 and the start of section 13. Its vector is an average of "exclusions", "exceptions" and "termination".
- Chunk 3 has lost its "###" marker, so any downstream code that reads headings to build a section path now gets it wrong.

**What overlap does and doesn't do.** Overlap helps when the answer is a sentence or two that straddles a boundary: with enough overlap, one chunk contains it whole. It doesn't help when the dependency is long-range ("except as provided in 12.3", three paragraphs later), and it costs storage and embedding tokens in proportion: 15% overlap means roughly 15% more chunks to embed, store and search. It also produces near-duplicate hits, so two of your top five can be the same sentence twice.

**When it's still right.** Fixed-size chunking is the honest baseline. It's predictable, fast, language-agnostic and trivially parallel. For homogeneous text without structure, such as chat transcripts or OCR output where headings are unreliable, a token-based fixed window with 10–15% overlap is a reasonable start. Always count **tokens**, not characters: the embedding model's limit and your prompt budget are both in tokens, and character counts vary wildly across DocuMind's six languages.

Where the deli analogy breaks: a slicer never cuts a slice in half mid-ham. A character counter happily cuts "goodwill" into "good" and "will", and a sentence fragment produces a vector that means nothing in particular.

> **Boundary check:** overlap buys insurance for short facts that straddle a cut, nothing more. It can't reach a dependency three paragraphs away, it never respects a heading, and it grows the index by roughly the overlap percentage for no gain on structured text.

**Edge cases and exceptions:**

- **Multi-byte text.** Slicing a UTF-8 byte buffer, rather than a string, can split a character in half and leave invalid bytes at a chunk edge. Slice decoded strings, or better, token lists.
- **Tokens differ by language.** The same 400 characters can be about 100 tokens in English and noticeably more in Polish or German. A character window that fits the embedding limit in English can overflow it elsewhere; count tokens.
- **The tail chunk.** The last chunk is often tiny (117 characters here) and matches on almost nothing. Merge a tail under a minimum size into its predecessor.

> **Mini-challenge:** the sample is 817 characters. With a 400-character window, how many chunks do you get with 50 characters of overlap, and with 200?

<details><summary>Answer</summary>

With 50, the window advances 350 characters at a time, starting at 0, 350 and 700: three chunks, as shown above. With 200 it advances 200 at a time, starting at 0, 200, 400 and 600, and the chunk from 600 reaches the end: four chunks. Doubling the overlap added a chunk to embed, store and search, and 12.1 and 12.3 still never share one.

</details>

### Strategy 2: recursive character splitting

**The idea.** Try to split on the "biggest" natural separator first. Only if a piece is still too long, split it on the next separator down. A typical separator ladder for Markdown is: section heading, sub-heading, blank line (paragraph), line break, sentence end, space, and finally individual characters. Then greedily merge neighbouring pieces back together up to the size limit. It's how you'd cut a long letter to fit envelopes: first by section, then by paragraph, and only tear a sentence in half as a last resort.

LangChain's `RecursiveCharacterTextSplitter` is the well-known implementation; the version in the implementation section is a dozen lines so you can see the mechanics. With a 400-character limit and the ladder `\n## `, `\n### `, `\n\n`, `\n`, `. `, space:

```plaintext
--- chunk 1 (28 chars)
# Master Services Agreement

--- chunk 2 (378 chars)
## 12. Limitation of liability

### 12.1 Liability cap
Except as provided in clause 12.3, each party's total liability under this
Agreement in any contract year shall not exceed the fees paid by the Customer
in the twelve months before the claim.

### 12.2 Excluded losses
Neither party is liable for indirect or consequential loss, or for loss of
profit, revenue or goodwill.

--- chunk 3 (260 chars)
### 12.3 Exceptions to the cap
The cap in clause 12.1 does not apply to: (a) breach of clause 14
(Confidentiality and Data Protection); (b) either party's indemnity
obligations under clause 15; (c) death or personal injury caused by
negligence; or (d) fraud.

--- chunk 4 (151 chars)
## 13. Term and termination

### 13.1 Termination for convenience
Either party may terminate this Agreement on not less than 90 days' written notice.
```

This is much better. No word is cut. Every chunk starts at a heading, so it is self-describing. Section 13 is on its own. But 12.1 and 12.3 are **still** in different chunks, because section 12 was too long for one chunk and the splitter, quite reasonably, cut at the next sub-heading.

Chunk 1 is also a 28-character orphan: a title with no content. Production splitters merge tiny pieces into a neighbour or drop them; the title is better stored as metadata on every chunk than as a chunk of its own.

> **Watch out!** Recursive splitting respects *layout*. It doesn't understand *logic*. A clause that says "subject to clause 9" is logically bound to clause 9 even when they're pages apart. No separator ladder can see that. You need either a bigger retrieval unit (parent-child) or an explicit link (cross-reference metadata).

Where the envelope analogy breaks: you'd never post the second half of a letter without the first page's greeting. A recursive splitter does exactly that: chunk 3 above starts at 12.3 with no hint that it belongs to "Limitation of liability" unless you add the heading path yourself.

> **Boundary check:** recursive splitting is only as good as its separator ladder. The ladder above suits Markdown; for HTML, transcripts or code, you need a different ladder, or the splitter quietly falls through to spaces and characters and behaves like strategy 1.

**Edge cases and exceptions:**

- **Lists.** A numbered list of conditions ("(a) breach of clause 14; (b) indemnities…") can be split between items, so (c) and (d) lose their lead-in. Treat a list as one piece unless it alone exceeds the limit.
- **Code blocks and tables.** Splitting on blank lines cuts a table between rows. Detect tables and code blocks first and handle them as units.
- **No separator at all.** A 5,000-character OCR line with no breaks falls straight to the character cut. Run a sentence splitter first.

> **Mini-challenge:** someone "fixes" the incident by raising the recursive limit from 400 to 800 characters. Do 12.1 and 12.3 now share a chunk, and is the problem solved?

<details><summary>Answer</summary>

On this tiny sample, yes: all of section 12 is about 640 characters and fits. In a real MSA, clause 12 runs to thousands of characters, so the cut moves, but the class of failure doesn't. You've also blurred every other chunk's vector. Fix the unit (parent-child) and the links (cross-references), not the number.

</details>

### Strategy 3: document structure (Markdown headers)

**The idea.** Treat the document's own headings as the chunk boundaries, and carry the heading path as metadata. A clause, a policy section or a manual's procedure is usually written to be read as a unit. The author already chunked it; you just have to listen.

**The everyday analogy:** a cookbook. Nobody tears a cookbook into 400-character strips; you cut it at the recipes, because each recipe is written to be read whole. The heading path is the chapter name on the page ("Desserts > Tarts > Lemon tart"), so a stray page still says where it belongs.

This depends on Chapter 4's parser producing reliable Markdown headings. Azure AI Document Intelligence's layout model (and the AI Search Document Layout skill that wraps it) emits section headings and a Markdown hierarchy, with `markdownHeaderDepth` controlling how deep it goes. Content Understanding can return Markdown too. For contracts, DocuMind adds one more rule: a line that starts with a clause number (`12.1`, `12.1.3`, `(a)`) is promoted to a heading if the parser missed it, because scanned contracts often lose their heading styles.

A header splitter on the sample, splitting on `##` and `###`, produces one chunk per clause, each with its path:

```plaintext
--- chunk 1   sectionPath: Master Services Agreement > 12. Limitation of liability > 12.1 Liability cap
Except as provided in clause 12.3, each party's total liability under this
Agreement in any contract year shall not exceed the fees paid by the Customer
in the twelve months before the claim.

--- chunk 2   sectionPath: Master Services Agreement > 12. Limitation of liability > 12.2 Excluded losses
Neither party is liable for indirect or consequential loss, or for loss of
profit, revenue or goodwill.

--- chunk 3   sectionPath: Master Services Agreement > 12. Limitation of liability > 12.3 Exceptions to the cap
The cap in clause 12.1 does not apply to: (a) breach of clause 14
(Confidentiality and Data Protection); (b) either party's indemnity
obligations under clause 15; (c) death or personal injury caused by
negligence; or (d) fraud.

--- chunk 4   sectionPath: Master Services Agreement > 13. Term and termination > 13.1 Termination for convenience
Either party may terminate this Agreement on not less than 90 days' written notice.
```

Each chunk is now one legal thought, and its vector is about one thing. The section path goes into metadata for display and filtering, and a short form of it can be prepended before embedding so the vector knows "this is about limitation of liability in an MSA".

It still doesn't solve the incident on its own. Chunk 1 and chunk 3 are separate retrieval units. If the question matches chunk 1 strongly and chunk 3 weakly, the model still sees 12.1 without 12.3. Structure gives you the right **children**. You still need a way to bring back the right **family**.

Two practical problems with header chunking:

- **Sections come in wildly different sizes.** A definitions clause can run to 6,000 tokens; a notice clause can be 20. Long sections must be split further (recursively, inside the section, keeping the path); tiny ones can be merged with siblings under the same parent.
- **It trusts the parser.** If the PDF had no real headings and the parser guessed, you inherit its guesses. Keep a fallback: if a document produces fewer than, say, one heading per three pages, treat it as unstructured and use recursive splitting.

> **Boundary check:** headings tell you where a topic starts, not what it depends on. Header chunking gives each clause a clean vector, but 12.1 and 12.3 are still two separate retrieval units. On its own, it reproduces the incident with tidier chunks.

> **Mini-challenge:** a scanned contract comes back from the parser with every clause title in bold body text and no Markdown headings at all. What does the header splitter produce, and what should the pipeline do?

<details><summary>Answer</summary>

One giant chunk per document, or one per page, because there are no headings to split on. DocuMind's two safeguards catch it: clause-number promotion turns lines starting "12.1" into headings, and the fallback rule (fewer than about one heading per three pages) switches the document to recursive splitting and flags it for a parser review.

</details>

### Strategy 4: semantic chunking

**The idea.** Split where the *meaning* changes, not where the layout does. Embed each sentence, measure the cosine distance between each sentence and the next, and cut wherever the distance jumps above a threshold (often a high percentile of all the distances in the document). It's like a film editor cutting where the scene changes rather than every ten minutes.

On the sample, split into sentences and embedded, an illustrative run (the distances depend on the embedding model, so treat these as indicative) produces:

```plaintext
sentence pair                                distance   cut?
12.1 cap        -> 12.2 excluded losses        0.21      no
12.2 excluded   -> 12.3 exceptions             0.34      yes  (above the 90th percentile)
12.3 exceptions -> 13.1 termination            0.52      yes

--- semantic chunk 1: 12.1 + 12.2   (caps and exclusions)
--- semantic chunk 2: 12.3          (exceptions: confidentiality, indemnity, injury, fraud)
--- semantic chunk 3: 13.1          (termination)
```

Semantic chunking found the topic change before 13.1, which is useful on text with no headings. But it also cut between 12.2 and 12.3, because "exceptions for confidentiality, indemnity, injury and fraud" really is semantically different from "caps on fees". **Semantic similarity is not logical dependency.** The sentence that most needs to travel with 12.1 is precisely the one that *sounds* least like it.

It also costs a second embedding pass over the corpus (every sentence, then every chunk), and it's unstable: change the model or the percentile and every boundary moves, so chunk IDs churn. On contracts, policies and manuals, the author's structure is simply a better boundary.

Where the film-editor analogy breaks: an editor knows that a flashback belongs to the scene before it. Cosine distance doesn't; it sees only that the next sentence sounds different.

**When it earns its place.** Long unstructured text with topic drift: meeting transcripts, support chat logs, email threads, OCR of documents whose headings were lost. DocuMind uses it only for support-ticket transcripts in the `support-kb` index, and only inside the recursive splitter as a refinement for pieces still over the size limit.

> **Boundary check:** semantic chunking finds topic changes, not dependencies, and its boundaries move whenever the embedding model or the percentile changes. That makes chunk IDs churn between runs, which breaks deterministic IDs, caching of contextual prefixes and any golden-set labels tied to chunks.

**Edge cases and exceptions:**

- **Very short sentences** ("Agreed." "See below.") have noisy embeddings and produce spurious cuts. Merge sentences under a few words with their neighbour before measuring distances.
- **A uniform document** (a long list of similar FAQ answers) has no big jumps, so a percentile threshold still cuts somewhere, arbitrarily. Set a minimum distance as well as a percentile.

### Strategy 5: parent-child (small-to-big)

**The idea.** Index small chunks for matching, but return their larger parent for answering. The small "child" chunk is a sharp search key. When it matches, you look up its parent (the whole clause group, section or a fixed window around it) and give *that* to the model. It's how a good index at the back of a book works: the entry points you to one line, but you read the whole page.

For contracts, DocuMind's mapping is:

- **Child** = one clause or sub-clause (the header-chunk output above), split further only if it exceeds about 400 tokens.
- **Parent** = the top-level clause group (all of clause 12), capped at about 1,500 tokens. If a group is bigger, it's split into parent windows along sub-clause boundaries, each holding the clauses that cross-reference each other where possible.

On the sample:

```plaintext
PARENT p-12  (clause 12, all of it, ~170 tokens)
  ├─ CHILD c-12.1   "Except as provided in clause 12.3, each party's total liability..."
  ├─ CHILD c-12.2   "Neither party is liable for indirect or consequential loss..."
  └─ CHILD c-12.3   "The cap in clause 12.1 does not apply to: (a) breach of clause 14..."
PARENT p-13  (clause 13)
  └─ CHILD c-13.1   "Either party may terminate this Agreement on not less than 90 days'..."

Query: "Is the supplier's liability capped for a data leak?"
  child hits:  c-12.1 (rank 1), c-14.2 (rank 2), c-15.1 (rank 3) ...
  returned to the model: p-12 (contains 12.1 AND 12.3), p-14, p-15
```

The child c-12.1 matched, as it did in the incident. But the model now receives all of clause 12, including 12.3. The incident can't happen as long as the exception sits in the same parent, and for contracts it almost always does, because drafters put exceptions next to the rule.

For the cases where it doesn't (12.1 says "except as provided in clause 27"), DocuMind adds **cross-reference expansion**: at ingestion, a regular expression plus a small model pass extracts every "clause N" reference into a `crossRefs` metadata field on the child. At query time, if a returned chunk has cross-references, the referenced clauses are fetched by exact key lookup (not by similarity) and appended, within a token budget. It's deterministic and cheap, and it's precisely the kind of logic a similarity search can't do.

```mermaid
flowchart LR
  Q["User question"] --> AOAI["Azure OpenAI<br/>embed query"]
  AOAI --> SRCH["Azure AI Search<br/>search child chunks"]
  SRCH --> TOP["Top 50 children<br/>reranked to top 8"]
  TOP --> DEDUP["Group by parentId<br/>keep best 5 parents"]
  DEDUP --> FETCH["Lookup parents by key<br/>from Azure AI Search"]
  FETCH --> XREF["Follow crossRefs<br/>exact clause lookup"]
  XREF --> BUDGET["Trim to token budget<br/>keep matched child verbatim"]
  BUDGET --> LLM["Azure OpenAI<br/>answer with citations"]
```

Design choices that matter:

- **Where parents live.** Either as separate documents in the same index (with a `chunkKind` of `parent` and no vector, so they never match a vector query), in a separate index, or in a key-value store such as Azure Cosmos DB or Blob Storage. DocuMind stores parents in the same AI Search index without vectors: one service, one ACL model, one erasure path.
- **Deduplicate by parent.** Three children from the same parent should produce one parent in the prompt, not three copies.
- **Cite the child, show the parent.** The citation points to the clause that matched (12.1) and also to any clause the answer relies on (12.3). Chapter 3's citation checks validate both against the parent text.

The beginner's version of this pattern, with a simpler example, is [7. Small-to-big: parent-child retrieval](#azure-rag-patterns/h-7-small-to-big-parent-child-retrieval). Its close cousin, the **sentence window** (match one sentence, return N sentences either side), is in [8. Sentence window](#azure-rag-patterns/h-8-sentence-window); it suits prose with no structure.

Where the book-index analogy breaks: a reader turns to the page and stops at the right paragraph. The model gets the whole parent, all 1,500 tokens of it, and every sentence competes for its attention. That's why the matched child is kept verbatim and the parent is capped.

> **Boundary check:** parent-child guarantees that the **neighbours** of a match arrive with it. It doesn't bring a dependency that lives in another parent (that's cross-reference expansion), and it multiplies prompt tokens: five 1,500-token parents is 7,500 tokens where five children were about 2,000.

**Edge cases and exceptions:**

- **A huge clause group.** A 6,000-token definitions clause can't be one parent. Split it into parent windows along sub-clause boundaries, as above, and accept that a definition may sit in the neighbouring window; cross-references then do the rest.
- **Parent and child disagree on metadata.** If an ACL update reaches the children but not the parent, a permitted child can fetch a forbidden parent by key. Update parents and children in the same job and verify the counts per `docId`.
- **Children from different versions.** A child from version 3.0 must never fetch a parent from 4.0. Put the `versionId` in both IDs, which the deterministic ID scheme already does.
- **Many children, one parent.** If all eight reranked children come from clause 12, deduplication leaves one parent and the prompt is thin. Fetch more children (top 50 in the flow above) so that five distinct parents survive.

> **Mini-challenge:** the top 8 reranked children for a question are c-12.1, c-12.3, c-14.2, c-12.2, c-15.1, c-14.1, c-27.4 and c-15.3. With "group by parent, keep the best 5 parents", which parents reach the model, in what order, and how many prompt tokens if each parent is capped at 1,500?

<details><summary>Answer</summary>

Grouping by first appearance gives p-12 (from c-12.1), p-14 (c-14.2), p-15 (c-15.1) and p-27 (c-27.4): four parents, because the eight children come from only four clause groups. At most 4 × 1,500 = 6,000 tokens, plus any cross-referenced clauses, within the 7,500-token parent budget.

</details>

### Strategy 6: late chunking

**The idea.** Normal ("early") chunking cuts the text first and embeds each chunk on its own, so a chunk's vector knows nothing about the rest of the document. **Late chunking** reverses the order. You run the *whole document* (up to the embedding model's context length) through a long-context embedding model once, take the per-token output vectors, and only then pool (average) the token vectors inside each chunk's span. Each chunk vector is computed from token representations that attended to the entire document, so "the cap" in 12.3 has already "seen" 12.1.

The analogy: early chunking is asking ten people to summarise one page each of a contract they've never seen. Late chunking is having one person read the whole contract, then asking them to summarise each page. Same page boundaries, much better summaries.

The method is from **"Late Chunking: Contextual Chunk Embeddings Using Long-Context Embedding Models"** by Michael Günther, Isabelle Mohr, Daniel James Williams, Bo Wang and Han Xiao of Jina AI (arXiv 2409.04701, September 2024). They report retrieval gains over naive chunking on several benchmarks, with larger gains on longer documents.

```plaintext
early chunking:  [12.1 text] -> embed -> v1     [12.3 text] -> embed -> v3
                 v3 knows only "the cap in clause 12.1 does not apply to..."

late chunking:   [whole MSA, all tokens] -> embed once -> token vectors t1..tN
                 v1 = mean(t over 12.1 span)    v3 = mean(t over 12.3 span)
                 v3's tokens attended to 12.1, so v3 "knows" it is about the liability cap
```

The catch on Azure: late chunking needs an embedding model that **returns token-level vectors** (or does the pooling for you given span boundaries) and has a long context. The Azure OpenAI embeddings API returns one pooled vector per input, with a maximum input of about 8K tokens, so you can't do late chunking with `text-embedding-3-large`. You'd self-host an open long-context embedding model (for example on Foundry managed compute or AKS) and run your own pooling. Check the current model catalogue for a hosted option.

DocuMind tested it on a sample and saw gains similar to contextual retrieval, but chose not to self-host an embedding model for one technique. Know the idea; reach for it when you already self-host embeddings.

Where the analogy breaks: the one person who read the whole contract still forgets. An embedding model's attention fades over very long inputs, so a 200-page contract fed in one pass gives its late pages a weaker view of the early ones.

> **Boundary check:** late chunking adds context only within the model's input window. A document longer than that has to be processed in long macro-chunks first, and each macro-chunk is blind to the others. It improves implicit context; it doesn't follow an explicit "see clause 27" any better than early chunking.

### Strategy 7: contextual retrieval

**The idea.** Before embedding a chunk, ask an LLM to write a short note that situates the chunk in its document, and prepend that note to the chunk. Embed (and BM25-index) the combined text. It's a sticky note on every index card saying "this card is from the Halden Freight MSA, clause 12 on liability; it lists the exceptions to the cap in 12.1".

The technique was published by Anthropic as **"Contextual Retrieval"** (blog post, 19 September 2024). Measured on top-20 retrieval failure rate (1 minus recall@20) from a 5.7% baseline, it reported:

| Configuration | Failure rate | Reduction |
|---|---|---|
| Baseline embeddings + BM25 | 5.7% | — |
| Contextual embeddings only | 3.7% | **35%** |
| Contextual embeddings + contextual BM25 | 2.9% | **49%** |
| Plus reranking | 1.9% | **67%** |

The prepended context was usually 50–100 tokens.

Here is chunk c-12.3 with its generated context, as DocuMind indexes it:

```plaintext
[context] This chunk is from the Master Services Agreement between Halden
Freight Ltd (Customer) and Brightwater Systems Ltd (Supplier), version 3.0,
effective 1 April 2026, clause 12 Limitation of liability. It lists the
exceptions to the liability cap set in clause 12.1: confidentiality and data
protection breaches, indemnities, death or personal injury, and fraud.
[/context]
The cap in clause 12.1 does not apply to: (a) breach of clause 14
(Confidentiality and Data Protection); (b) either party's indemnity
obligations under clause 15; (c) death or personal injury caused by
negligence; or (d) fraud.
```

Now the chunk's vector is about "liability cap exceptions, data protection breach", which is close to the question "is liability capped for a data leak?". And because the context also goes into the BM25 field, a keyword search for "liability cap data protection" hits it too. In Gitanjali's test, c-12.3 moved from rank 63 to rank 2 for the incident question.

The cost is one LLM call per chunk at ingestion. The trick that makes it affordable is **prompt caching**: put the whole document first in the prompt (identical for every chunk of that document) and the chunk last. The document prefix is cached after the first call, so the remaining calls for that document pay mostly for cached input tokens. On Azure OpenAI, caching needs a prompt of at least 1,024 tokens whose first 1,024 tokens are identical, which every contract comfortably exceeds. From GPT-5.6, explicit cache breakpoints let you mark the end of the document prefix deliberately; check the current docs for the pricing of cache writes.

```mermaid
sequenceDiagram
  participant ING as Ingestion worker
  participant M as Azure OpenAI small model
  participant E as Azure OpenAI embeddings
  participant S as Azure AI Search
  ING->>M: Document prefix plus chunk 1, write 50 to 100 tokens of context
  M-->>ING: Context for chunk 1, cache write for the prefix
  loop Each remaining chunk in the document
    ING->>M: Same document prefix plus chunk N
    M-->>ING: Context for chunk N, prefix served from cache
  end
  ING->>E: Batch of context plus chunk texts, dimensions 1024
  E-->>ING: Vectors
  ING->>S: Upload chunks with context, vectors and metadata
```

Things to get right:

- **Store the context separately as well.** Keep `contextPrefix` in its own field so you can regenerate it without re-chunking, show it in debugging tools, and decide per use whether the model sees it. DocuMind doesn't show the generated context to the answering model, only the original clause text, so a slightly wrong context sentence can't become a "fact" in an answer.
- **Use a small, cheap model** (a GPT-5.x mini or nano class with low reasoning effort); this is summarisation, not reasoning.
- **Pin the context to facts you already have.** Pass the title, parties, version and effective date from metadata into the prompt, rather than asking the model to infer them from the cover page.

The beginner's version is [9. Contextual chunk headers and contextual retrieval](#azure-rag-patterns/h-9-contextual-chunk-headers-and-contextual-retrieval). The cheap, no-LLM version is a **contextual chunk header**: prepend the title and section path ("Halden Freight MSA v3.0 > 12. Limitation of liability > 12.3 Exceptions to the cap"). It gets a surprising share of the gain for no ingestion LLM cost, and DocuMind does it for every chunk as well.

Where the sticky-note analogy breaks: a colleague's sticky note is written by someone who understood the contract. The context here is machine-written, and an occasional note is simply wrong. That's why it helps search but never reaches the answering model.

**A real-life worked example.** The Halden Freight MSA has about 300 chunks and runs to about 20,000 tokens (illustrative). Generating the contexts:

| | Without caching | With the document-first layout |
|---|---|---|
| Input tokens per chunk call | About 20,000 + the chunk | The same, but about 20,000 of them are cached after the first call |
| Total input for the document | About 6 million tokens at the full rate | About 20,000 at the full rate, then about 6 million cached |
| Output | 300 × up to 100 tokens, about 30,000 | The same |

Cached input is billed at a discount and served faster, so the layout decides whether contextual retrieval is a rounding error or a line on Pradyumna's report. Check your own deployment's cached-token pricing.

> **Boundary check:** contextual retrieval improves **ranking**, not logic. c-12.3 rose from 63rd to 2nd, but if only three chunks are returned it can still miss the cut. It also has to be regenerated whenever the document changes, because each context describes the whole document.

**Edge cases and exceptions:**

- **Documents longer than the context model's window** can't go in whole. Use the section or chapter around the chunk as the "document", and say so in the prompt.
- **Templated contracts.** The cover page can carry placeholder parties (see the war stories). Pass parties, version and dates from metadata, never from the model's reading.
- **A cold cache.** Firing all 300 calls at once pays for 300 uncached prefixes. Send the first, then the rest.

> **Mini-challenge:** after a prompt tweak, `cached_tokens` is zero on every context call for every document, but answers are unchanged. What's the likeliest cause, and what does it cost?

<details><summary>Answer</summary>

Something now varies at the top of the prompt: a timestamp, a request ID, or the chunk placed before the document. The cost is the whole document at full price on every chunk call, about 6 million full-rate input tokens for this one contract instead of about 20,000. Quality doesn't change, so only the `cached_tokens` metric shows it.

</details>

### RAPTOR: a note

**RAPTOR** ("RAPTOR: Recursive Abstractive Processing for Tree-Organized Retrieval", Sarthi et al., arXiv 2401.18059) clusters chunks, summarises each cluster with an LLM, then clusters and summarises the summaries, building a tree from leaves (raw chunks) to a root (a whole-corpus summary). You retrieve across all levels, so a broad question can match a high-level summary and a narrow one a leaf. It targets questions that need a synthesis across many chunks, which no single chunk answers. That's the "top 5 recurring themes across 10,000 contracts" problem, and DocuMind tackles it in Chapter 8 alongside GraphRAG. It isn't a chunking strategy in the sense of this chapter; it's an index you build on top of good chunks.

> **Boundary check:** RAPTOR's upper levels are LLM summaries of many chunks, so they inherit every weakness of summaries: paraphrase instead of quotable text, mixed sources, and a rebuild whenever the leaves change. Never build one tree across tenants or permission levels.

### The strategies side by side

```mermaid
quadrantChart
  title Chunking strategies, ingestion cost vs answer quality on contracts
  x-axis Low ingestion cost --> High ingestion cost
  y-axis Lower quality --> Higher quality
  quadrant-1 Worth it for high-value text
  quadrant-2 Best value
  quadrant-3 Baseline only
  quadrant-4 Rarely justified
  Fixed size: [0.1, 0.2]
  Recursive: [0.18, 0.38]
  Header based: [0.25, 0.58]
  Semantic: [0.55, 0.42]
  Parent child: [0.35, 0.78]
  Contextual retrieval: [0.72, 0.85]
  Late chunking: [0.82, 0.72]
```

The positions are DocuMind's judgement for contracts, not a benchmark. On support transcripts, semantic chunking moves up and header-based moves down.

### Chunk size: the trade-offs in numbers

Size is the dial everyone reaches for first. It matters, but only after you've chosen the *boundaries*. Here's what moves when you turn it, for a child chunk used as a search key:

**In plain English:** smaller chunks make search more precise and answers thinner; bigger chunks do the reverse. The right size is the one that wins on your own questions, inside the limits of your embedding model and your prompt.

**The everyday analogy:** a camera zoom. Zoomed right in, you can identify one face in the crowd but not what the crowd is doing. Zoomed right out, you see the whole scene and can't tell who anyone is. Parent-child is two photos: a close-up to find the face and a wide shot to show the scene.

| Child size | Search-key quality | Evidence quality | Index cost | Typical failure |
|---|---|---|---|---|
| Under 100 tokens | Very sharp but brittle; short chunks match on surface words | Poor: a sentence fragment with no context | Many vectors (about 4× the 400-token count) | Retrieves the right sentence, model lacks the exception or definition |
| 200–400 tokens | Sharp: one clause or paragraph, one topic | Fair on its own, good with a parent | Moderate | Multi-clause answers need parent-child |
| 500–1,000 tokens | Blurrier: several topics averaged into one vector | Good | Fewer vectors | Relevant chunk outranked by a more "on-topic" one; lost in the middle |
| Over 1,500 tokens | Blunt: the vector is a summary of a whole section | Rich, but the model must find the needle | Fewest vectors, most prompt tokens | Chunk matches everything vaguely and nothing precisely |

Four forces set the size in practice:

1. **The embedding model's useful range.** Models have a hard input limit (about 8K tokens for `text-embedding-3-large`; **512 tokens** for Cohere `embed-v-4-0` text input), but their *useful* range is much lower: a single vector can only carry so much meaning. If you might ever switch to a model with a 512-token limit, chunks above it will be silently truncated. DocuMind's 400-token child cap was chosen partly for that reason.
 Truncation is silent: the API embeds the first part and drops the rest without an error, so the clause's last sentence, often the exception, simply never reaches the vector.2. **The query's shape.** Short factual questions ("what's the notice period?") favour small children. Broad questions ("summarise the liability position") favour larger units. Parent-child lets you serve both from one index.
3. **The prompt budget.** Top-k × chunk size is your context. Five 1,500-token parents is 7,500 tokens; fifty 1,000-token chunks stuffed in would be 50,000 tokens and invite the "lost in the middle" effect from Chapter 1.
4. **The vector count.** Every halving of chunk size roughly doubles the number of vectors, and Chapter 6 shows what that does to index memory at 40 million chunks.

```mermaid
quadrantChart
  title Child chunk size, match precision vs evidence completeness
  x-axis Low evidence completeness --> High evidence completeness
  y-axis Low match precision --> High match precision
  quadrant-1 Parent child gets you here
  quadrant-2 Sharp key, thin evidence
  quadrant-3 Worst of both
  quadrant-4 Rich but blunt
  50 tokens: [0.12, 0.62]
  250 tokens: [0.35, 0.82]
  400 tokens: [0.45, 0.75]
  800 tokens: [0.65, 0.5]
  1500 tokens: [0.82, 0.3]
  Child 300 plus parent 1500: [0.85, 0.8]
```

DocuMind's settings after the rebuild:

| Content | Boundary rule | Child | Parent | Overlap |
|---|---|---|---|---|
| Contracts | Clause headings, clause-number promotion | Up to 400 tokens | Clause group, up to 1,500 tokens | None between clauses; 15% inside a split long clause |
| Policies | Markdown headings | Up to 400 tokens | Top-level section, up to 1,500 | Same |
| Product manuals | Headings; procedures kept whole | Up to 500 tokens | Chapter section, up to 2,000 | Same |
| Tables | One chunk per table, or per row group with the header row repeated | Up to 600 tokens | The table plus its caption and preceding paragraph | Header row repeated in every split |
| Support transcripts | Recursive with semantic refinement | Up to 300 tokens | The whole ticket, up to 2,000 | 10% |

> **Try this yourself:** take ten of your own documents and twenty real questions. For each question, mark which passages a correct answer needs. Chunk the documents at 200, 400 and 800 tokens, and count for how many questions all required passages land in the top five. You'll learn more from that hour than from any blog post about "optimal chunk size", including this one.

**A real-life worked example.** What halving the child size does at DocuMind's scale (illustrative, using the chapter's own figures):

| Child size | Children in `contracts-v2` | Prompt tokens for 5 children | Prompt tokens for 5 parents |
|---|---|---|---|
| 800 tokens | About 20 million | About 4,000 | About 7,500 |
| 400 tokens | About 40 million (today) | About 2,000 | About 7,500 |
| 200 tokens | About 80 million | About 1,000 | About 7,500 |

With parent-child, the prompt cost barely moves with child size, because the model reads parents. What moves is the index: twice the vectors means roughly twice the vector memory ([Chapter 6](#rag-embeddings-indexes) does that maths).

> **Boundary check:** a size that wins on one corpus can lose on another. DocuMind's table is for contracts and policies; support transcripts landed at 300 tokens for different reasons. Re-run the comparison when the content type, the embedding model or the question mix changes.

> **Mini-challenge:** a team proposes 1,500-token children "so we don't need parents". Using the table above, what do they gain and what breaks?

<details><summary>Answer</summary>

They gain the fewest vectors and the simplest pipeline. What breaks is matching: each vector now summarises a whole section, so a short question about one clause matches vaguely and gets outranked by "more on-topic" chunks. The model also receives 1,500 tokens per hit whether it needs them or not. And if they ever move to a model with a 512-token input limit, two thirds of every chunk is silently dropped.

</details>

### Metadata: what goes on the back of the card

Chunk text answers "what does it say?". Metadata answers everything else: whose is it, which version, does it apply today, who may read it, where did it come from and where in the document is it. Every field below exists because a query needs to **filter**, **display**, **trace** or **erase** by it.

**In plain English:** metadata is the label on each chunk. It says whose it is, which version it came from, when it applies, who may read it and where it sits in the original. Search uses the label to rule chunks in or out before it compares meanings.

**The everyday analogy:** the tag on hospital specimens. A blood sample with no patient name, date and ward is worthless however good the lab is, and a sample with the wrong name is dangerous. Where the analogy breaks: a specimen has one tag. A chunk's labels are copies of the document's, so when the document's permissions change, 300 labels must change with it.

```mermaid
erDiagram
  TENANT ||--o{ DOCUMENT : owns
  DOCUMENT ||--|{ VERSION : has
  VERSION ||--|{ PARENT_CHUNK : contains
  PARENT_CHUNK ||--|{ CHILD_CHUNK : contains
  CHILD_CHUNK }o--o{ CHILD_CHUNK : cross_references
  DOCUMENT {
    string docId
    string tenantId
    string docType
    string title
  }
  VERSION {
    string versionId
    string version
    datetime effectiveFrom
    datetime effectiveTo
    bool isLatest
  }
  CHILD_CHUNK {
    string id
    string parentId
    string sectionPath
    int page
    string language
    string aclGroupIds
  }
```

The fields DocuMind puts on **every** chunk, child and parent alike:

| Field | Type in AI Search | Filterable | Why it exists |
|---|---|---|---|
| `id` | `Edm.String` (key) | — | Deterministic: `{tenantId}_{docId}_{versionId}_{chunkOrdinal}`, so re-ingesting the same version overwrites rather than duplicates. |
| `tenantId` | `Edm.String` | Yes | Hard tenant isolation in a shared index. In **every** query, pre-filtered. |
| `aclGroupIds` | `Collection(Edm.String)` | Yes | Entra group object IDs allowed to read the source document, copied onto every chunk. Security trimming in the query (Chapter 10). |
| `docId` | `Edm.String` | Yes | The logical document, stable across versions. GDPR erasure deletes by `docId`. |
| `versionId` | `Edm.String` | Yes | One upload of one version. Lets you delete or re-index one version. |
| `version` | `Edm.String` | Yes | The human version label ("5.0"), for display and "as of version" questions. |
| `effectiveFrom` | `Edm.DateTimeOffset` | Yes, sortable | When this version starts to apply. |
| `effectiveTo` | `Edm.DateTimeOffset` | Yes, sortable | When it stops. A far-future sentinel (9999-12-31) for "still in force", so filters never deal with nulls. |
| `isLatest` | `Edm.Boolean` | Yes | Fast path for "current version only". Kept in step with the dates by the supersession job. |
| `sourceUrl` | `Edm.String` | No | The link a citation opens: the original file in Blob Storage or SharePoint, with a page anchor. |
| `page` | `Edm.Int32` | Yes | Page number for citations and for "on page 14" questions. Start and end page if a chunk spans two. |
| `sectionPath` | `Edm.String` | Searchable | "MSA v3.0 > 12. Limitation of liability > 12.3 Exceptions to the cap". Shown in citations, used in the contextual header, searchable so "clause 12.3" hits it. |
| `clauseNumber` | `Edm.String` | Yes | "12.3". Exact lookup for cross-reference expansion. |
| `crossRefs` | `Collection(Edm.String)` | Yes | Clause numbers this chunk refers to ("12.3"). |
| `parentId` | `Edm.String` | Yes | The parent chunk to fetch after a child matches. |
| `chunkKind` | `Edm.String` | Yes | `child` or `parent`. Parents have no vector. |
| `language` | `Edm.String` | Yes | ISO code ("en", "de", "fr", "nl", "es", "pl"). Picks the analyzer field, the answer language and the context-generation prompt. |
| `docType` | `Edm.String` | Yes, facetable | `contract`, `amendment`, `policy`, `manual`, `support-article`. Routes questions and scopes the search. |
| `contextPrefix` | `Edm.String` | Searchable | The generated contextual-retrieval note, stored separately. |
| `contentHash` | `Edm.String` | No | SHA-256 of the normalised text, to skip unchanged chunks on re-ingestion. |

A few design rules that save pain later:

- **Denormalise onto every chunk.** Azure AI Search has no joins. If `tenantId` or `aclGroupIds` lives only on a "document" record, you can't filter chunks by it inside a vector query. Copying it onto 40 million chunks feels wasteful; it is the price of a filter that runs in the index. When ACLs change, you update every chunk of that document; design the ingestion job for that from day one.
- **Make IDs deterministic.** Random GUIDs per chunk mean every re-ingestion creates duplicates that you then have to find and delete. Deterministic IDs make ingestion idempotent.
- **Extract metadata, don't infer it at query time.** The version and effective date of a policy come from the document's control table, the file's properties, the upload API or a human. DocuMind's upload API now requires `effectiveFrom` for policies and contracts, and a small extraction model proposes it from the cover page for bulk imports, with a human confirming anything below a confidence threshold.
- **Keep the field count sane.** AI Search allows up to 1,000 simple fields per index on most services at the time of writing (fewer on some older Basic services), but every filterable field costs index space. Don't add a field you can't name a query for.
- **Never put personal data in metadata you don't need.** Metadata is returned with results and logged in traces, and under GDPR every field is data you must find and erase.

**A real-life worked example.** The child chunk for clause 12.3 of the Halden Freight MSA, as stored (a subset of fields; values illustrative):

| Field | Value | The query that needs it |
|---|---|---|
| `id` | `t-halden_msa-bw_v3_00042` | Re-ingestion overwrites instead of duplicating |
| `tenantId` | `t-halden` | Every query's first filter |
| `aclGroupIds` | `grp-legal` | Only the legal team's searches see it |
| `docId`, `versionId`, `version` | `msa-bw`, `v3`, "3.0" | Erasure by `docId`; "what did version 2 say?" |
| `effectiveFrom`, `effectiveTo` | 2026-04-01, 9999-12-31 | "What applies today?" |
| `sectionPath` | "MSA v3.0 > 12. Limitation of liability > 12.3 Exceptions to the cap" | The citation the counsel sees |
| `clauseNumber`, `crossRefs` | "12.3"; "12.1", "14", "15" | Cross-reference expansion from 12.1 |
| `parentId` | `t-halden_msa-bw_v3_00039` | Fetching all of clause 12 |

Remove any one row and one of this chapter's failures comes back.

> **Boundary check:** metadata filters are only as true as the values written at ingestion. A wrong `effectiveFrom` is worse than none, because the filter then confidently excludes the right version. And every filterable field costs index space; don't add a field you can't name a query for.

**Edge cases and exceptions:**

- **Large ACL lists.** A document shared with hundreds of groups gives every chunk a long `aclGroupIds` collection, and a user in many groups sends a long `search.in` list. Prefer a few broad groups per document, and check the service's filter-size limits in the current docs.
- **Group overage.** A user in too many groups gets a token without the group list. Resolve groups server-side rather than trusting the token alone (see the deep link above).
- **Mixed-language documents.** A bilingual contract has one `language` per chunk, not per document. Detect it per chunk, or the BM25 field and analyser will be wrong for half the text.

> **Mini-challenge:** an auditor asks, "What did the Information Security Policy say about incident notification on 15 March last year?" Which fields does the query filter on, and which field must it **not** use?

<details><summary>Answer</summary>

`tenantId`, the ACL field, `docId` (or `docType` plus a title match) and the date range: `effectiveFrom le` 15 March and `effectiveTo gt` 15 March. It must not filter on `isLatest = true`, because the version in force on that date is a superseded one; `isLatest` would hide exactly the answer the auditor wants.

</details>

> **Watch out!** Group IDs on chunks are a snapshot. If someone is removed from an Entra group, the chunks don't change, but the user's token does, so filtering by the user's *current* groups at query time still works. If a *document's* permissions change, though, the chunks are stale until re-indexed. Native document-level access control in AI Search (GA in REST API `2026-10-01` for ADLS Gen2, Blob, SharePoint and push ACLs) has the same property: ACLs are indexed snapshots, refreshed on a schedule. Chapter 10 covers the freshness gap. Also beware Entra group overage in tokens; see [Group overage and token bloat](#sec-entra-authz/h-group-overage-and-token-bloat).

### Versions and effective dates: the policy that changed in June

The version fields fix the second incident, but only with a lifecycle around them. Think of a railway timetable: every printed timetable says "valid from" and "valid until", and the station keeps the old one in the archive for anyone asking what ran last winter. The filter is the passenger checking the dates before trusting the page. A version moves through states, and the ingestion pipeline (not a human remembering) moves it:

```mermaid
stateDiagram-v2
  [*] --> Uploaded
  Uploaded --> Parsed: layout and chunking succeed
  Parsed --> Pending: effectiveFrom in the future
  Parsed --> Active: effectiveFrom today or earlier
  Pending --> Active: effectiveFrom reached
  Active --> Superseded: newer version becomes active
  Superseded --> Expired: retention period ends
  Active --> Erased: GDPR erasure by docId
  Superseded --> Erased: GDPR erasure by docId
  Expired --> [*]
  Erased --> [*]
```

When version 5.0 of the security policy is ingested with `effectiveFrom = 1 June`:

1. Its chunks are written with `effectiveFrom = 1 June`, `effectiveTo = 9999-12-31`, `isLatest = true`.
2. The supersession job finds the previous active version of the same `docId` (4.2) and merges `effectiveTo = 1 June` and `isLatest = false` onto every one of its chunks.
3. Version 4.2 stays in the index. That's deliberate: "what did the policy say last March?" is a legitimate question for an auditor, and the effective-date filter answers it.

At query time, the default filter is "in force now":

```plaintext
tenantId eq 't-halden'
and effectiveFrom le 2026-12-02T00:00:00Z
and effectiveTo gt 2026-12-02T00:00:00Z
and aclGroupIds/any(g: search.in(g, 'grp-legal,grp-all-staff', ','))
```

and an "as of" question swaps the date. The model never sees two versions of the same clause unless the user asks to compare them, in which case the app retrieves both explicitly and labels them in the prompt.

> **Aha!** `isLatest` and the date range look redundant. They aren't. `isLatest` answers "what's the newest version I hold?", which matters for drafts and future-dated versions. The date range answers "what applies on a given day?". A policy uploaded today but effective next month is `isLatest = true` and not yet in force. Use the date range for answers; use `isLatest` for admin screens.

**Amendments** are the contract-world version of this. An amendment changes some clauses of a base contract from a date. DocuMind indexes each amendment as its own document (`docType = amendment`) with an `amendsDocId` field and the clause numbers it changes in `crossRefs`. When a base-contract clause is returned, cross-reference expansion also fetches any in-force amendment touching that clause, and the prompt labels it "Amendment No. 2, effective 1 March, replaces clause 13.1". Building a fully consolidated contract text is a better answer still, and it's on the roadmap, but the linked approach was shippable in a week.

**A real-life worked example.** The facilities tenant's security policy, asked the same question on three dates:

| Asked on | `effectiveFrom le` and `effectiveTo gt` that date | Chunks eligible | Answer |
|---|---|---|---|
| 20 May | Version 4.2 only (5.0 is pending) | 4.2 | 72 hours |
| 1 June | Version 5.0 only (4.2's `effectiveTo` is 1 June) | 5.0 | 24 hours |
| 2 December, "as of 15 March" | Version 4.2 only | 4.2 | 72 hours, labelled as the March position |

Because 4.2's `effectiveTo` equals 5.0's `effectiveFrom`, and the filter uses `le` on one side and `gt` on the other, exactly one version is in force at every instant. No gap, no overlap.

> **Boundary check:** dates fix "which version applies", not "which version is correct". If a policy owner uploads 5.0 with the wrong effective date, the filter will faithfully serve the wrong text. Keep a human confirmation step for anything extracted rather than entered.

**Edge cases and exceptions:**

- **Time zones.** "Effective 1 June" in the UK starts at 23:00 UTC on 31 May during summer time. Store UTC, convert the document's local date deliberately, and say which you used.
- **Back-dated versions.** A version uploaded today but effective from last month must still supersede the old one from last month; the supersession job must use `effectiveFrom`, not the upload time.
- **Two versions with the same `effectiveFrom`.** A correction re-issued on the same day creates an overlap. Treat a later upload with the same date as a replacement of the same version, not a new one.
- **The supersession job fails halfway.** Some chunks of 4.2 say "in force" and some don't. Alert on any `docId` with more than one version in force on the same date.

> **Mini-challenge:** version 5.1 of the policy is uploaded on 2 December with `effectiveFrom` of 1 January. What does a question asked on 2 December return, and what do `isLatest` and the admin screen show?

<details><summary>Answer</summary>

The question still gets version 5.0, because 5.1 isn't in force until 1 January. `isLatest` is true for 5.1 (it's the newest version held), so the admin screen shows 5.1 as "pending from 1 January". On 1 January, 5.1 comes into force, and the `effectiveTo` of 1 January that the supersession job wrote onto 5.0 takes it out of answers. This is exactly why the `Aha!` above says to answer from dates and use `isLatest` only for admin views.

</details>

### Pre-filtering vs post-filtering

A filter can run at two points relative to the approximate nearest neighbour (ANN) search:

**In plain English:** you can narrow the shelf before searching it, or search the whole library and then throw away what you weren't allowed. The first gives you a full set of results from the right shelf. The second often gives you almost nothing.

**The everyday analogy:** finding a dress for a wedding. Pre-filtering is walking straight to your size rail and picking the ten you like best. Post-filtering is picking the ten you like best from the whole shop, then discovering that nine are the wrong size. Where the analogy breaks: in the shop you'd notice and go back. Software doesn't; it hands you one dress and calls it a full search.

- **Pre-filter:** restrict the candidate set first, then find the nearest neighbours among the chunks that pass. You get k results that all satisfy the filter (if k such chunks exist).
- **Post-filter:** find the k nearest neighbours in the whole index, then drop those that fail the filter. You get *at most* k results, possibly far fewer, possibly none.

Post-filtering sounds harmless until you do the arithmetic. DocuMind's `contracts-v2` index peaks at about 40 million chunks. Halden Freight owns about 40,000 of them, 0.1%. A post-filtered vector query asks for the 50 nearest chunks across all tenants, then keeps Halden's. Unless Halden's chunks happen to be closer to the query than everyone else's, the expected number of survivors is 50 × 0.1% = **0.05 chunks**. The user gets an empty or near-empty result, and the model either says "I don't know" or, worse, answers from whatever crumbs survived.

```mermaid
flowchart LR
  subgraph PRE["Pre-filter"]
    direction TB
    A1["40M chunks"] --> A2["Filter: tenant, dates, ACL<br/>about 40,000 remain"]
    A2 --> A3["HNSW search within<br/>filtered set"]
    A3 --> A4["50 results,<br/>all allowed"]
  end
  subgraph POST["Post-filter"]
    direction TB
    B1["40M chunks"] --> B2["HNSW search,<br/>top 50 overall"]
    B2 --> B3["Filter: tenant, dates, ACL"]
    B3 --> B4["0 to 50 results,<br/>often 0 or 1"]
  end
```

How the stores handle it:

- **Azure AI Search** exposes the choice on the query as `vectorFilterMode`, with `preFilter` and `postFilter` (and a stricter post-filter variant in recent preview APIs). Pre-filtering is the default on current API versions. Check the current docs for the exact values your API version supports. Pre-filtering on a very selective filter can make HNSW traversal slower, because many graph neighbours are filtered out; the service handles this internally, but a test on your selectivity is worth an afternoon.
- **pgvector** applies a `WHERE` clause during an HNSW scan, but before 0.8.0 the scan stopped after `ef_search` candidates, so a selective filter could return too few rows: effectively post-filtering. **Iterative index scans** (0.8.0 and later, `hnsw.iterative_scan`) keep scanning until enough rows pass. Chapter 6 shows the settings.
- **Azure SQL**'s DiskANN index (v3) added iterative filtering for the same reason.
- **Cosmos DB** applies the `WHERE` clause in the query; with a partition key on `tenantId`, the tenant filter also routes the query to one partition, which is cheaper still. See [Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys).

> **Watch out!** Security filters must be pre-filters, or index-level isolation, **always**. A post-filtered ACL check doesn't leak data by itself (the filter still removes forbidden chunks), but it creates pressure to "fix" the empty results by raising k or dropping the filter in a fallback path, and that's how the leaks in Chapter 10 happen. The review found exactly such a fallback in DocuMind's code: "if fewer than 3 results, retry without filters". Ketaki had it removed the same day.

The beginner's take on the same idea is [Vector search with filters: pre vs post](#azure-semantic-search/h-vector-search-with-filters-pre-vs-post).

> **Boundary check:** pre-filtering guarantees that results satisfy the filter, not that they're good. On a very selective filter (one tenant, one document type, one date range), the nearest allowed chunk may still be a poor match, and HNSW traversal can slow down as many neighbours are filtered out. The guarantee is "allowed", never "relevant"; relevance is still the reranker's job.

**Edge cases and exceptions:**

- **Big tenants hide the bug.** A tenant holding 30% of the index loses only part of its results to post-filtering, so its answers look fine and the defect ships. Test filters with your smallest tenant.
- **A filter that matches nothing** returns an empty result, which is correct. Don't treat empty as an error to retry without the filter; treat it as an answer ("no documents in force on that date").
- **Hybrid queries.** The keyword half of a hybrid query applies the filter as an ordinary filter; make sure both halves carry the same security filter when you build the request by hand.

> **Mini-challenge:** a tenant owns 12,000 of the 40 million chunks, and a code path post-filters a top-50 vector query. How many of that tenant's chunks should you expect back, and what does the user see?

<details><summary>Answer</summary>

12,000 / 40,000,000 is 0.03%, so the expected survivors are 50 × 0.0003 = 0.015 chunks: almost always none. The user sees "I don't know" on questions their own documents answer, which is precisely the pressure that tempts someone to add a "retry without filters" fallback.

</details>

### The rebuilt ingestion pipeline

Putting it together, the `contracts-v2` ingestion path now looks like this:

```mermaid
flowchart TD
  UP["Upload API<br/>requires tenant, docType, effectiveFrom"] --> BLOB["Storage Account<br/>raw PDFs"]
  BLOB --> DI["Azure AI Document Intelligence<br/>layout to Markdown"]
  DI --> CH["Chunker<br/>clauses, parents, tables"]
  CH --> MD["Metadata enricher<br/>section path, crossRefs, ACL groups"]
  MD --> CTX["Azure OpenAI<br/>contextual prefix, cached prompt"]
  CTX --> EMB["Azure OpenAI<br/>embeddings, 1024 dims"]
  EMB --> SRCH["Azure AI Search<br/>contracts-v2"]
  SRCH --> SUP["Supersession job<br/>sets effectiveTo, isLatest"]
  ENTRA["Microsoft Entra ID"] -.->|"group IDs for ACLs,<br/>managed identity tokens"| MD
```

Every arrow uses managed identity; there are no API keys in the pipeline (see [Chapter 4 of the Security track on managed identity](#sec-managed-identity) for the pattern). Chapter 4 of this track covers the parsing step; Chapter 6 covers the embedding and index settings.

> **Boundary check:** this pipeline fixes how a contract is cut and labelled. It can't rescue a bad parse: if Document Intelligence reads a two-column page in the wrong order, every downstream box inherits the scramble. Measure parsing separately, as [Chapter 4](#rag-ingestion) does.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Structure-aware chunking** whenever the parser gives you reliable headings: contracts, policies, manuals, standards, regulations, wiki pages. It's the default, and everything else refines it.
- **Recursive splitting** as the fallback inside an over-long section, and as the main strategy for text with paragraphs but no headings.
- **Parent-child** when answers routinely need more context than the best-matching passage holds: legal text with exceptions and definitions, procedures with prerequisites, policies with scope sections. If your golden set has multi-passage questions, you probably need it.
- **Cross-reference expansion** when documents refer to themselves by number (contracts, regulations, standards). Deterministic lookups beat similarity for "see clause 12.3".
- **Contextual retrieval** for high-value corpora where a retrieval miss is expensive and documents are long enough that chunks lose their context. It's an ingestion cost, paid once per chunk version, so it suits text that changes rarely.
- **Semantic chunking** for long, unstructured, topic-drifting text: transcripts, chat logs, email threads.
- **Rich metadata** always. Tenant, ACL, version and dates are not optional in a multi-tenant product.

### When NOT to use it

- **Don't use fixed-size chunks on structured documents** because "it's simple". It's simple the way cutting a book with a guillotine is simple.
- **Don't use semantic chunking on contracts or policies.** The author's structure is a better boundary than a distance threshold, and semantic splits are unstable across model changes.
- **Don't run contextual retrieval on fast-changing content** (live support articles edited hourly) unless you've costed the regeneration. Use a contextual chunk header (title plus section path) instead: most of the gain, no LLM call.
- **Don't reach for late chunking on Azure OpenAI embeddings.** It needs token-level outputs the API doesn't return. Use it only if you already self-host a long-context embedding model.
- **Don't chunk at all** if documents are short and few. A tenant with 30 two-page policies fits in a long-context prompt; Chapter 2 covers when that beats retrieval.
- **Don't add overlap to structure-aware chunks between sections.** Clause boundaries are real boundaries; overlap there only creates near-duplicates. Use it only where you had to split mid-section.

### Hard boundaries and failure modes

- **Similarity can't see logic.** "Except", "subject to", "notwithstanding" and "as defined in" create dependencies that no embedding detects. Only bigger retrieval units or explicit links handle them.
- **Embedding input limits truncate silently.** Send a 900-token chunk to a model with a 512-token text limit and the tail is ignored without an error. Validate chunk token counts against the model's limit in the pipeline.
- **Parent-child multiplies prompt tokens.** A 300-token match becomes a 1,500-token parent. Budget for it, deduplicate parents, and cap the total.
- **Contextual prefixes can be wrong.** An LLM-written context is a summary, and summaries can mislabel ("this clause is about indemnities" when it's about insurance). Keep the prefix out of the answering prompt, regenerate it when the document changes, and sample-check it.
- **Metadata goes stale.** ACL groups and effective dates on chunks are copies. Changing them means updating every chunk. If the update job fails halfway, a document is half-trimmed. Make the job idempotent and alert on partial updates.
- **Post-filtering starves results**, and the "fix" (raise k, drop the filter) is how leaks happen.
- **Changing the chunker means re-embedding the corpus.** New boundaries are new texts, which need new vectors. At DocuMind's scale that's a planned migration with a new index, the subject of Chapter 6.

> **How to choose:** cut along the document's own structure; split further only inside sections that are too long; match on the small piece and answer with its parent; follow explicit cross-references by key; add a contextual header to every chunk and a generated context where misses are expensive; and copy tenant, ACL, version and dates onto every chunk so they can be pre-filtered in the query.

> **Mini-challenge:** Satish's team wants the support knowledge base, 4,000 product articles edited several times a day, to get the same treatment as contracts, including generated contextual prefixes. Which parts do you give them, and which do you hold back?

<details><summary>Answer</summary>

Give them structure-aware chunking on the articles' headings, parent-child (procedure steps as children, the whole procedure as parent), the free contextual header (title and section path) and full metadata with pre-filters. Hold back generated contextual prefixes: with hourly edits, every change regenerates context for every chunk of that article, and the header gets most of the gain for free. Revisit if the golden set shows misses the header doesn't fix.

</details>

## Architecture decision matrix

**Chunking strategy by content type**

| Content | Primary strategy | Refinement | Parent unit | Context |
|---|---|---|---|---|
| Contracts and amendments | Clause headings | Recursive inside long clauses | Clause group | Generated context + header; crossRefs |
| Policies and standards | Markdown headings | Recursive | Top-level section | Header; generated context for key policies |
| Product manuals | Headings; procedures whole | Recursive | Chapter section | Header |
| Tables and price lists | One table or row group, header repeated | — | Table + caption + lead-in paragraph | Header |
| Support transcripts, chat logs | Recursive | Semantic | Whole ticket | Header (ticket title, product) |
| Scanned forms | Layout regions / key-value pairs | — | Whole form | Header (form type) |

**Strategy comparison**

| Strategy | Ingestion cost | Query cost | Handles long-range dependencies | Stable across re-runs | Azure-native option |
|---|---|---|---|---|---|
| Fixed-size + overlap | Lowest | Lowest | No | Yes | Text Split skill |
| Recursive | Low | Low | No | Yes | Your code (or LangChain) |
| Structure / headers | Low | Low | Within a section | Yes | Document Layout skill (Markdown) + your code |
| Semantic | Medium (sentence embeddings) | Low | No | No | Your code |
| Parent-child | Low | Medium (parent fetch, more tokens) | Within a parent | Yes | Index projections + your code |
| Cross-reference expansion | Low | Low (key lookups) | Yes, explicit ones | Yes | Your code |
| Late chunking | Medium (long-context pass) | Low | Yes, implicit | Yes | Self-hosted model only |
| Contextual retrieval | High (one LLM call per chunk, cached) | Low | Partly, through the context | Mostly | Your code + Azure OpenAI |
| RAPTOR | High (clustering + summaries) | Medium | Corpus-wide themes | No | Your code (Chapter 8) |

**Where to keep parent chunks**

| Option | Pros | Cons | DocuMind |
|---|---|---|---|
| Same AI Search index, no vector | One service, one ACL model, one erasure path, key lookup is fast | Parents count toward index size and field limits | **Chosen** |
| Separate AI Search index | Clean separation | Two indexes to keep in step; ACLs twice | No |
| Azure Cosmos DB | Cheap point reads by key, flexible schema | Second store, second ACL check, second erasure path | Considered |
| Blob Storage | Cheapest | Slow, no filtering, ACLs by container only | No |

**Filter placement**

| Filter | Placement | Why |
|---|---|---|
| Tenant | Pre-filter in every query, or separate index per tenant | Isolation; post-filter starves and tempts fallbacks |
| ACL groups / native document ACL | Pre-filter (or native permission filtering with the user's token) | Security; Chapter 10 |
| Effective date | Pre-filter | Superseded versions crowd out current ones |
| docType, language | Pre-filter when the user or router chooses a scope | Precision |
| Relevance thresholds | After reranking | It's a score, not a filter |

> **Mini-challenge:** a new tenant uploads 30 two-page HR policies and expects 200 questions a day. Which row of the strategy table do you start from, and is there a case for not chunking at all?

<details><summary>Answer</summary>

There's a strong case for not chunking: 30 two-page policies fit comfortably in one long-context prompt, and with a stable layout most of it is cached ([Chapter 2](#rag-vs-long-context) weighs this). If you do index them, start with structure (Markdown headings), a contextual header, and the full metadata set, because effective dates and ACLs matter for HR policies even at small scale.

</details>

## Python, C# and Azure implementation

The code below is the core of DocuMind's rebuilt chunking path. It uses managed identity throughout: `DefaultAzureCredential` on a developer machine, `ManagedIdentityCredential` with a user-assigned identity in production. Model deployment names are placeholders; say which model family you deploy.

### 1. Python: the fixed and recursive splitters behind the outputs above

These are deliberately small so you can see the mechanics. They produced the chunk listings in "Under the hood". In production, measure in tokens (the `tiktoken` `o200k_base` encoding is a reasonable proxy for current OpenAI models) rather than characters.

```python
def fixed_chunks(text: str, size: int, overlap: int) -> list[str]:
    """Cut every `size` characters, repeating `overlap` characters between chunks."""
    chunks, start = [], 0
    while start < len(text):
        chunks.append(text[start:start + size])
        if start + size >= len(text):
            break
        start += size - overlap
    return chunks


SEPARATORS = ["\n## ", "\n### ", "\n\n", "\n", ". ", " "]

def recursive_chunks(text: str, size: int, seps: list[str] = SEPARATORS) -> list[str]:
    """Split on the biggest separator present; recurse into pieces still too long."""
    if len(text) <= size:
        return [text]
    sep = next((s for s in seps if s in text), None)
    if sep is None:
        return fixed_chunks(text, size, 0)          # last resort: hard cut
    pieces = text.split(sep)
    pieces = [pieces[0]] + [sep + p for p in pieces[1:]]   # keep the separator (the heading marker)
    rest = seps[seps.index(sep) + 1:]
    chunks, current = [], ""
    for piece in pieces:
        if len(current) + len(piece) <= size:
            current += piece                          # greedily merge small neighbours
            continue
        if current:
            chunks.append(current)
        if len(piece) > size:
            chunks.extend(recursive_chunks(piece, size, rest))
            current = ""
        else:
            current = piece
    if current:
        chunks.append(current)
    return chunks
```

### 2. Python: clause-aware parent-child chunks with metadata

This takes the Markdown from the layout step, cuts on headings, builds parents and children, extracts cross-references and stamps the metadata. It's simplified (no table handling, no merge of tiny siblings), but the shape is the production one.

```python
import hashlib
import re
from dataclasses import dataclass, field

import tiktoken

ENC = tiktoken.get_encoding("o200k_base")
HEADING = re.compile(r"^(#{1,6})\s+(.*)$")
CLAUSE_NO = re.compile(r"^(\d+(?:\.\d+)*)\b")
XREF = re.compile(r"\bclauses?\s+(\d+(?:\.\d+)*)", re.IGNORECASE)
CHILD_MAX, PARENT_MAX = 400, 1500   # tokens


@dataclass
class DocMeta:
    tenant_id: str
    doc_id: str
    version_id: str
    version: str
    effective_from: str              # ISO 8601, from the upload API, never guessed at query time
    effective_to: str = "9999-12-31T00:00:00Z"
    doc_type: str = "contract"
    language: str = "en"
    title: str = ""
    source_url: str = ""
    acl_group_ids: list[str] = field(default_factory=list)


def tokens(text: str) -> int:
    return len(ENC.encode(text))


def sections(markdown: str):
    """Yield (heading_path, level, body) for each heading in the document."""
    path: list[tuple[int, str]] = []
    body: list[str] = []
    for line in markdown.splitlines():
        m = HEADING.match(line)
        if m:
            if path and body:
                yield [h for _, h in path], path[-1][0], "\n".join(body).strip()
            level, title = len(m.group(1)), m.group(2).strip()
            path = [(l, h) for l, h in path if l < level] + [(level, title)]
            body = []
        else:
            body.append(line)
    if path and body:
        yield [h for _, h in path], path[-1][0], "\n".join(body).strip()


def build_chunks(markdown: str, meta: DocMeta, page_of=lambda text: None) -> list[dict]:
    docs, ordinal = [], 0
    parents: dict[str, dict] = {}

    def base(kind: str, text: str, section_path: list[str]) -> dict:
        nonlocal ordinal
        ordinal += 1
        clause = CLAUSE_NO.match(section_path[-1])
        return {
            "id": f"{meta.tenant_id}_{meta.doc_id}_{meta.version_id}_{ordinal:05d}",
            "chunkKind": kind,
            "tenantId": meta.tenant_id,
            "aclGroupIds": meta.acl_group_ids,
            "docId": meta.doc_id,
            "versionId": meta.version_id,
            "version": meta.version,
            "effectiveFrom": meta.effective_from,
            "effectiveTo": meta.effective_to,
            "isLatest": True,
            "docType": meta.doc_type,
            "language": meta.language,
            "title": meta.title,
            "sourceUrl": meta.source_url,
            "page": page_of(text),
            "sectionPath": " > ".join([meta.title or "Document"] + section_path),
            "clauseNumber": clause.group(1) if clause else None,
            "crossRefs": sorted(set(XREF.findall(text))),
            "content": text,
            "contentHash": hashlib.sha256(text.encode()).hexdigest(),
        }

    for path, level, body in sections(markdown):
        if not body:
            continue
        top = path[1] if len(path) > 1 else path[0]          # the clause group, e.g. "12. Limitation of liability"
        parent = parents.get(top)
        if parent is None or tokens(parent["content"]) + tokens(body) > PARENT_MAX:
            parent = base("parent", "", path[:2])
            parents[top] = parent
            docs.append(parent)
        parent["content"] = (parent["content"] + f"\n\n{path[-1]}\n{body}").strip()

        # Children: the clause itself, split further only if it is too long.
        pieces = [body] if tokens(body) <= CHILD_MAX else recursive_chunks(body, CHILD_MAX * 4)
        for piece in pieces:
            child = base("child", piece, path)
            child["parentId"] = parent["id"]
            docs.append(child)

    for p in (d for d in docs if d["chunkKind"] == "parent"):  # every parent, including overflow windows
        p["contentHash"] = hashlib.sha256(p["content"].encode()).hexdigest()
        p["crossRefs"] = sorted(set(XREF.findall(p["content"])))
    return docs
```

`recursive_chunks(body, CHILD_MAX * 4)` uses a rough four-characters-per-token conversion for English; for other languages, split on tokens directly.

### 3. Python: contextual prefixes with a cached document prompt

The document goes first and is identical for every chunk, so the service can cache it. The chunk goes last. This uses the v1 endpoint with the plain `OpenAI` client and an Entra token provider, and the Responses API.

```python
from azure.identity import DefaultAzureCredential, get_bearer_token_provider
from openai import OpenAI

token_provider = get_bearer_token_provider(
    DefaultAzureCredential(), "https://cognitiveservices.azure.com/.default"
)
client = OpenAI(
    base_url="https://<your-resource>.openai.azure.com/openai/v1/",
    api_key=token_provider,                  # refreshed automatically; no key anywhere
)

CONTEXT_INSTRUCTIONS = (
    "You write retrieval context. Given a whole document and one chunk from it, "
    "write 1 to 3 sentences (at most 100 tokens) that situate the chunk: document title, "
    "parties, version, the clause or section it belongs to, and what the chunk is about. "
    "Mention clauses it depends on. Do not add facts that are not in the document. "
    "Reply with the context only."
)

def contextual_prefix(document_md: str, chunk: dict, meta: DocMeta) -> tuple[str, int]:
    resp = client.responses.create(
        model="<small-gpt-5.x-deployment>",          # a mini or nano class model is enough
        instructions=CONTEXT_INSTRUCTIONS,
        input=[{
            "role": "user",
            "content": [
                # 1. The stable prefix: identical for every chunk of this document, so it caches.
                {"type": "input_text",
                 "text": f"<document title='{meta.title}' version='{meta.version}' "
                         f"effective_from='{meta.effective_from}'>\n{document_md}\n</document>"},
                # 2. The variable part goes last.
                {"type": "input_text",
                 "text": f"<chunk section='{chunk['sectionPath']}'>\n{chunk['content']}\n</chunk>"},
            ],
        }],
        reasoning={"effort": "low"},
        max_output_tokens=200,
        prompt_cache_key=f"ctx-{meta.doc_id}-{meta.version_id}",   # routing hint on pre-GPT-5.6 models
    )
    cached = resp.usage.input_tokens_details.cached_tokens
    return resp.output_text.strip(), cached
```

Notes:

- Send the first chunk of a document alone, then the rest, so the cache is warm. Firing all 300 chunk calls in parallel pays for 300 cold prefixes.
- Log `cached_tokens`. If it's zero after the first call for a document, something in your prefix varies (a timestamp, a request ID, whitespace).
- On GPT-5.6 and later, explicit cache breakpoints and a cache TTL are available, and cache writes are reported in `cache_write_tokens` and can be billed. Field names and placement: shape only — check the current docs.
- The `reasoning` and `prompt_cache_key` parameters depend on the model; some models reject parameters they don't support. Check the model's page.

### 4. The `contracts-v2` index schema (REST)

This is the index definition, as you'd send it with `PUT https://srch-documind-prod.search.windows.net/indexes/contracts-v2?api-version=2026-10-01`. The vector settings (dimensions, HNSW, compression) are explained in Chapter 6; this chapter's focus is the metadata fields.

```json
{
  "name": "contracts-v2",
  "fields": [
    { "name": "id", "type": "Edm.String", "key": true, "filterable": true },
    { "name": "chunkKind", "type": "Edm.String", "filterable": true },
    { "name": "parentId", "type": "Edm.String", "filterable": true },
    { "name": "tenantId", "type": "Edm.String", "filterable": true },
    { "name": "aclGroupIds", "type": "Collection(Edm.String)", "filterable": true, "retrievable": false },
    { "name": "docId", "type": "Edm.String", "filterable": true },
    { "name": "versionId", "type": "Edm.String", "filterable": true },
    { "name": "version", "type": "Edm.String", "filterable": true },
    { "name": "effectiveFrom", "type": "Edm.DateTimeOffset", "filterable": true, "sortable": true },
    { "name": "effectiveTo", "type": "Edm.DateTimeOffset", "filterable": true, "sortable": true },
    { "name": "isLatest", "type": "Edm.Boolean", "filterable": true },
    { "name": "docType", "type": "Edm.String", "filterable": true, "facetable": true },
    { "name": "language", "type": "Edm.String", "filterable": true, "facetable": true },
    { "name": "title", "type": "Edm.String", "searchable": true },
    { "name": "sectionPath", "type": "Edm.String", "searchable": true },
    { "name": "clauseNumber", "type": "Edm.String", "filterable": true },
    { "name": "crossRefs", "type": "Collection(Edm.String)", "filterable": true },
    { "name": "page", "type": "Edm.Int32", "filterable": true },
    { "name": "sourceUrl", "type": "Edm.String", "filterable": false },
    { "name": "contextPrefix", "type": "Edm.String", "searchable": true, "analyzer": "en.microsoft" },
    { "name": "content", "type": "Edm.String", "searchable": true, "analyzer": "en.microsoft" },
    { "name": "contentDe", "type": "Edm.String", "searchable": true, "analyzer": "de.microsoft" },
    { "name": "contentHash", "type": "Edm.String", "filterable": true },
    { "name": "embeddingModel", "type": "Edm.String", "filterable": true },
    {
      "name": "contentVector",
      "type": "Collection(Edm.Single)",
      "searchable": true,
      "retrievable": false,
      "stored": false,
      "dimensions": 1024,
      "vectorSearchProfile": "hnsw-int8"
    }
  ],
  "vectorSearch": {
    "algorithms": [
      { "name": "hnsw-default", "kind": "hnsw",
        "hnswParameters": { "m": 4, "efConstruction": 400, "efSearch": 500, "metric": "cosine" } }
    ],
    "compressions": [
      { "name": "int8", "kind": "scalarQuantization",
        "scalarQuantizationParameters": { "quantizedDataType": "int8" },
        "rescoringOptions": { "enableRescoring": true, "defaultOversampling": 4,
                              "rescoreStorageMethod": "preserveOriginals" } }
    ],
    "profiles": [
      { "name": "hnsw-int8", "algorithm": "hnsw-default", "compression": "int8" }
    ]
  },
  "semantic": {
    "configurations": [
      { "name": "contracts-semantic",
        "prioritizedFields": {
          "titleField": { "fieldName": "sectionPath" },
          "prioritizedContentFields": [ { "fieldName": "content" } ],
          "prioritizedKeywordsFields": [ { "fieldName": "contextPrefix" } ] } }
    ]
  }
}
```

Points to notice:

- **`aclGroupIds` is filterable but not retrievable.** The app filters on it but never returns it to clients. With native document-level ACLs (GA in `2026-10-01`), the field also carries a permission-filter annotation for `groupIds` and the index enables permission filtering; the exact property names are shape only — check the current docs before relying on them.
- **One content field per analyzer language.** BM25 needs a language-aware analyzer for stemming. DocuMind writes a chunk's text into the field for its language (`content`, `contentDe`, and so on for its six languages) and searches the right field based on `language`. Only two are shown here.
- **The vector field is not retrievable or stored.** You never need the raw vector back in a result, so `stored: false` drops the retrievable copy and saves space. (Rescoring keeps its own originals; see Chapter 6.)
- **`embeddingModel` on every chunk** is the guard against the month-5 incident in Chapter 6.
- **Parents** are documents with `chunkKind = parent` and no `contentVector` value. They never match a vector query, but match keyword queries unless filtered; DocuMind adds `chunkKind eq 'child'` to retrieval queries and fetches parents by key.

If you use **integrated vectorization** instead of pushing from your own code, the Document Layout skill can emit Markdown sections, and **index projections** map each section to a chunk document with parent fields copied onto it. That's a good option for simple corpora. DocuMind pushes from its own code because cross-references, contextual prefixes and supersession don't fit the skillset model. The beginner's comparison is [Step 6: filling the index, two ways](#azure-rag-search/h-step-6-filling-the-index-two-ways).

### 5. Python: upload, then query with pre-filters and parent expansion

```python
from datetime import datetime, timezone

from azure.identity import DefaultAzureCredential
from azure.search.documents import SearchClient
from azure.search.documents.models import VectorizedQuery

search = SearchClient(
    endpoint="https://srch-documind-prod.search.windows.net",
    index_name="contracts-v2",
    credential=DefaultAzureCredential(),          # ManagedIdentityCredential in production
)

def upload(chunks: list[dict], vectors: dict[str, list[float]]) -> None:
    for c in chunks:
        if c["chunkKind"] == "child":
            c["contentVector"] = vectors[c["id"]]
            c["embeddingModel"] = "text-embedding-3-large@1024"
    for i in range(0, len(chunks), 500):          # stay well under 1,000 docs and 16 MB per batch
        results = search.merge_or_upload_documents(chunks[i:i + 500])
        failed = [r.key for r in results if not r.succeeded]
        if failed:
            raise RuntimeError(f"{len(failed)} chunks failed, first: {failed[0]}")


def odata_str(value: str) -> str:
    return value.replace("'", "''")               # escape quotes in OData literals


def in_force_filter(tenant_id: str, groups: list[str], as_of: datetime | None = None) -> str:
    when = (as_of or datetime.now(timezone.utc)).strftime("%Y-%m-%dT%H:%M:%SZ")
    group_list = ",".join(odata_str(g) for g in groups)
    return (
        f"tenantId eq '{odata_str(tenant_id)}' and chunkKind eq 'child' "
        f"and effectiveFrom le {when} and effectiveTo gt {when} "
        f"and aclGroupIds/any(g: search.in(g, '{group_list}', ','))"
    )


def retrieve(question: str, qvec: list[float], tenant_id: str, groups: list[str],
             max_parents: int = 5) -> list[dict]:
    hits = search.search(
        search_text=question,                      # BM25 side of the hybrid query
        vector_queries=[VectorizedQuery(vector=qvec, k_nearest_neighbors=50,
                                        fields="contentVector")],
        vector_filter_mode="preFilter",            # filters run inside the vector search
        filter=in_force_filter(tenant_id, groups),
        query_type="semantic",
        semantic_configuration_name="contracts-semantic",
        select=["id", "parentId", "sectionPath", "clauseNumber", "crossRefs", "page", "sourceUrl"],
        top=8,
    )
    parents, seen = [], set()
    for h in hits:                                 # already in reranked order
        if h["parentId"] in seen:
            continue
        seen.add(h["parentId"])
        parent = search.get_document(key=h["parentId"])
        parent["matchedChild"] = h                 # cite the child, show the parent
        parents.append(parent)
        if len(parents) == max_parents:
            break
    return parents
```

Cross-reference expansion runs after this: collect `crossRefs` from the matched children, drop the ones already inside a returned parent, and look up the rest with a filter on `clauseNumber`, the same `docId` and `versionId`, and the same security filter. Never fetch a cross-referenced clause without the tenant and ACL filter; a key lookup is still a read.

> **Watch out!** `get_document` by key bypasses the query filter. It's safe here only because the parent key came from a child that already passed the tenant and ACL filter, and parents carry the same `tenantId` and `aclGroupIds`. If you ever fetch by a key that came from the user or the model, filter instead.

### 6. C#: the same query with Azure.Search.Documents (.NET 10)

`SearchFilter.Create` formats and escapes values safely, which beats string concatenation for OData.

```csharp
using System.Text.Json;
using Azure.Core.Serialization;
using Azure.Identity;
using Azure.Search.Documents;
using Azure.Search.Documents.Models;

var credential = new ManagedIdentityCredential(
    ManagedIdentityId.FromUserAssignedClientId(Environment.GetEnvironmentVariable("AZURE_CLIENT_ID")!));

// Web defaults: camelCase JSON fields map onto PascalCase C# properties.
var clientOptions = new SearchClientOptions
{
    Serializer = new JsonObjectSerializer(new JsonSerializerOptions(JsonSerializerDefaults.Web))
};
var search = new SearchClient(
    new Uri("https://srch-documind-prod.search.windows.net"), "contracts-v2", credential, clientOptions);

static string InForceFilter(string tenantId, IReadOnlyCollection<string> groups, DateTimeOffset asOf) =>
    SearchFilter.Create(
        $"tenantId eq {tenantId} and chunkKind eq 'child' and effectiveFrom le {asOf} and effectiveTo gt {asOf}")
    + $" and aclGroupIds/any(g: search.in(g, '{string.Join(',', groups.Select(g => g.Replace("'", "''")))}', ','))";

async Task<IReadOnlyList<SearchDocument>> RetrieveAsync(
    string question, ReadOnlyMemory<float> queryVector, string tenantId,
    IReadOnlyCollection<string> groups, int maxParents = 5, CancellationToken ct = default)
{
    var options = new SearchOptions
    {
        Filter = InForceFilter(tenantId, groups, DateTimeOffset.UtcNow),
        Size = 8,
        QueryType = SearchQueryType.Semantic,
        SemanticSearch = new SemanticSearchOptions { SemanticConfigurationName = "contracts-semantic" },
        VectorSearch = new VectorSearchOptions
        {
            FilterMode = VectorFilterMode.PreFilter,
            Queries = { new VectorizedQuery(queryVector) { KNearestNeighborsCount = 50, Fields = { "contentVector" } } }
        }
    };
    foreach (var f in new[] { "id", "parentId", "sectionPath", "clauseNumber", "crossRefs", "page", "sourceUrl" })
        options.Select.Add(f);

    var response = await search.SearchAsync<ChunkHit>(question, options, ct);
    var parents = new List<SearchDocument>();
    var seen = new HashSet<string>();
    await foreach (var hit in response.Value.GetResultsAsync())
    {
        if (!seen.Add(hit.Document.ParentId)) continue;            // one parent per family
        var parent = await search.GetDocumentAsync<SearchDocument>(hit.Document.ParentId, cancellationToken: ct);
        parent.Value["matchedChildId"] = hit.Document.Id;
        parents.Add(parent.Value);
        if (parents.Count == maxParents) break;
    }
    return parents;
}

public sealed record ChunkHit(string Id, string ParentId, string SectionPath, string? ClauseNumber,
                              string[] CrossRefs, int? Page, string SourceUrl);
```

### 7. C#: the supersession job

When a new version becomes active, every chunk of the previous version gets its `effectiveTo` and `isLatest` updated. `MergeDocumentsAsync` changes only the fields you send.

```csharp
async Task SupersedeAsync(string tenantId, string docId, string newVersionId,
                          DateTimeOffset newEffectiveFrom, CancellationToken ct)
{
    var options = new SearchOptions
    {
        Filter = SearchFilter.Create(
            $"tenantId eq {tenantId} and docId eq {docId} and versionId ne {newVersionId} and isLatest eq true"),
        Size = 1000
    };
    options.Select.Add("id");

    while (true)
    {
        var page = await search.SearchAsync<SearchDocument>("*", options, ct);
        var batch = new List<SearchDocument>();
        await foreach (var r in page.Value.GetResultsAsync())
            batch.Add(new SearchDocument
            {
                ["id"] = r.Document["id"],
                ["effectiveTo"] = newEffectiveFrom,
                ["isLatest"] = false
            });

        if (batch.Count == 0) break;                           // nothing left to supersede
        var result = await search.MergeDocumentsAsync(batch, new IndexDocumentsOptions { ThrowOnAnyError = true }, ct);
        // The next query no longer matches the merged chunks (isLatest is now false), so loop until empty.
    }
}
```

The loop re-queries rather than paging, because each merge removes those chunks from the filter's result set. Index updates are near real time, not instant, so in production DocuMind waits briefly between rounds and caps the number of iterations, alerting if chunks remain.

### 8. C#: a clause-aware splitter

The heading walk from section 2, for .NET ingestion, without the token logic:

```csharp
using System.Text.RegularExpressions;

public sealed record Section(IReadOnlyList<string> Path, string Body);

public static partial class ClauseSplitter
{
    [GeneratedRegex(@"^(#{1,6})\s+(.*)$")] private static partial Regex Heading();
    [GeneratedRegex(@"\bclauses?\s+(\d+(?:\.\d+)*)", RegexOptions.IgnoreCase)] public static partial Regex CrossRef();

    public static IEnumerable<Section> Sections(string markdown)
    {
        var path = new List<(int Level, string Title)>();
        var body = new List<string>();
        foreach (var line in markdown.Split('\n'))
        {
            var m = Heading().Match(line);
            if (!m.Success) { body.Add(line); continue; }
            if (path.Count > 0 && body.Count > 0)
                yield return new Section(path.Select(p => p.Title).ToList(), string.Join('\n', body).Trim());
            var level = m.Groups[1].Value.Length;
            path = path.Where(p => p.Level < level).Append((level, m.Groups[2].Value.Trim())).ToList();
            body.Clear();
        }
        if (path.Count > 0 && body.Count > 0)
            yield return new Section(path.Select(p => p.Title).ToList(), string.Join('\n', body).Trim());
    }

    public static string[] CrossRefs(string text) =>
        CrossRef().Matches(text).Select(m => m.Groups[1].Value).Distinct().Order().ToArray();
}
```

### 9. Measuring it: the golden-set check

Every chunking change runs against Mrunal's golden set before it ships. The check is small: recall@5 (did all required clauses reach the model?) and MRR (how high was the first required clause?). Full evaluation pipelines are covered in the [LLMOps and AI Evaluation track](#llmops-story); this is just enough to make a chunking decision.

```python
def recall_at_k(returned_clauses: list[set[str]], required: list[set[str]], k: int = 5) -> float:
    """Fraction of questions whose required clauses ALL appear in the top-k returned parents."""
    hits = sum(1 for got, need in zip(returned_clauses, required) if need <= got)
    return hits / len(required)

def mrr(first_hit_ranks: list[int | None]) -> float:
    return sum(1 / r for r in first_hit_ranks if r) / len(first_hit_ranks)
```

Note that "returned clauses" counts every clause inside a returned parent and every expanded cross-reference. That's the point: the metric measures what the **model** sees, not what the **retriever** matched.

DocuMind's results on the 240-question golden set (illustrative):

| Configuration | Recall@5 | Recall@5, two-clause questions | MRR |
|---|---|---|---|
| Prototype: 1,000 characters, no overlap | 0.61 | 0.38 | 0.52 |
| Recursive, 400 tokens, 15% overlap | 0.68 | 0.44 | 0.58 |
| Clause headings + contextual header | 0.74 | 0.51 | 0.66 |
| + parent-child | 0.84 | 0.79 | 0.70 |
| + cross-reference expansion | 0.88 | 0.86 | 0.70 |
| + contextual retrieval prefixes | **0.92** | **0.89** | **0.78** |

The biggest single jump for two-clause questions came from parent-child. The biggest jump in MRR came from contextual prefixes, because they move the exception clauses up the ranking.

### Production checklist

- [ ] Chunk boundaries follow the document's structure (headings, clause numbers); character or token limits apply only inside over-long sections.
- [ ] Chunk sizes are measured in **tokens**, and every chunk is checked against the embedding model's input limit before embedding.
- [ ] Small orphan chunks (titles, lone headings) are merged or turned into metadata.
- [ ] Tables are chunked whole or by row group with the header row repeated in every piece.
- [ ] Parent-child is in place where answers span passages; parents are deduplicated and the total context is capped.
- [ ] Explicit cross-references ("clause 12.3") are extracted at ingestion and expanded by key at query time, with the same security filter.
- [ ] Every chunk carries a contextual header (title and section path); high-value corpora also carry a generated contextual prefix, stored in its own field and kept out of the answering prompt.
- [ ] Context generation uses a cache-friendly prompt (document first, chunk last) and logs `cached_tokens`.
- [ ] Every chunk carries `tenantId`, `aclGroupIds` (or native ACL fields), `docId`, `versionId`, `version`, `effectiveFrom`, `effectiveTo`, `isLatest`, `sourceUrl`, `page`, `sectionPath`, `language`, `docType` and `embeddingModel`.
- [ ] Chunk IDs are deterministic; re-ingesting a version overwrites rather than duplicates.
- [ ] The upload API requires `effectiveFrom` for versioned document types; bulk imports have a confirmed extraction step.
- [ ] A supersession job sets `effectiveTo` and `isLatest` on the previous version, and alerts if it can't finish.
- [ ] Every retrieval query pre-filters on tenant, ACL and effective date; there is **no** code path that retries without filters.
- [ ] GDPR erasure deletes by `docId` across all versions, parents and children, and is tested.
- [ ] A golden set with multi-passage questions runs on every chunking change; recall@5 and MRR are recorded and compared with the last release.
- [ ] Changing the chunker is treated as a re-embedding migration (Chapter 6), never an in-place edit.

## War stories

> **War story:** *The price list with no prices.* A distributor's support bot answered "the trade price is £4.20" for the wrong product about one time in five. Its chunker split a 300-row price table every 40 rows, and only the first chunk had the header row ("Product code, Description, Trade price, RRP"). The other seven chunks were columns of codes and numbers with no names. The embedding of a header-less row block is close to the embedding of every other header-less row block, so the retriever returned whichever was nearest by accident. **Lesson:** a table is a unit. Chunk it whole if it fits; otherwise split by row groups and repeat the header in every piece, with the table's caption as a contextual header.

> **War story:** *The ACL update that stopped halfway.* A firm restricted a board pack to a smaller group. The ACL sync job updated chunks in batches, hit a throttling error on batch 14 of 30, and exited without retrying or alerting. For four days, a question that matched the early pages was correctly refused, and one that matched the later pages was answered for anyone in the old, wider group. **Lesson:** metadata changes are multi-chunk transactions without a transaction. Make the job idempotent, retry with backoff, verify by counting chunks per `docId` per ACL value afterwards, and alert on any mismatch.

> **War story:** *The context that became a clause.* A team adopted contextual retrieval and, to "help the model", passed the generated context into the answering prompt alongside the chunk. For a templated contract, the context model had read the template's placeholder parties on the cover and written them into every context. The answering model then cited the placeholder company as a party in a client's real contract. **Lesson:** generated context is a search aid, not evidence. Keep it out of the answer, or label it clearly as machine-written and never cite it. Pass known facts (parties, version, dates) from metadata, not from the model's reading of the cover page.

## Interview corner

These questions are expanded, with follow-ups, in the [Tier 1 interview bank](#rag-interview-tier1) (chunking basics) and the [Tier 2 interview bank](#rag-interview-tier2) (parent-child chunking and metadata).

**Q1. How do you choose a chunk size?**

I don't start with a size; I start with boundaries. I cut along the document's structure (headings, clauses, procedures) and only split further inside sections that exceed a limit, measured in tokens and kept well under the embedding model's input limit. Then I separate the two jobs a chunk does: I match on small children (200–400 tokens, one topic each, sharp vectors) and give the model their parents (up to about 1,500 tokens). Finally I compare two or three sizes on a golden set of real questions, including multi-passage ones, using recall@5 and MRR.

**Q2. A legal answer cited the right clause but ignored its exception in another clause. What went wrong and how do you fix it?**

It's an ingestion failure, not a prompt failure: the chunker put the rule and its exception in different chunks, and the exception's embedding didn't look like the question, so it wasn't retrieved. Prompting the model to "look for exceptions" can't help; it never saw the exception. Fixes, in order: structure-aware chunking on clause boundaries; parent-child retrieval so a matched clause brings its whole clause group; cross-reference extraction so "except as provided in 12.3" fetches 12.3 by key; and contextual prefixes so the exception clause's vector says what it modifies. Then a golden-set check with two-clause questions to prove it.

**Q3. What metadata do you put on chunks in a multi-tenant RAG system, and why denormalise it?**

Tenant, ACL groups, a stable document ID, version ID and label, effective dates, an is-latest flag, source URL, page, section path, clause number, cross-references, language, document type, content hash and embedding model. Each serves a filter, a citation, a lineage or an erasure. I copy them onto every chunk because the search engine has no joins: a filter can only run inside the vector query if the field is on the chunk itself. The cost is that changing an ACL means updating every chunk of that document, so that job has to be idempotent and monitored.

**Q4. Pre-filter or post-filter?**

Pre-filter for anything selective, and always for tenant, ACL and effective date. Post-filtering finds the top k across the whole index and then drops what doesn't match, so a tenant holding 0.1% of a 40-million-chunk index expects about 0.05 of 50 results to survive. That starves the answer, and the usual "fix" (raise k or retry without the filter) is how cross-tenant leaks happen. In Azure AI Search I set `vectorFilterMode` to pre-filter; in pgvector I use iterative index scans from 0.8.0; in Cosmos DB I partition by tenant so the filter also routes the query.

**Q5. When would you use contextual retrieval, and what does it cost?**

When misses are expensive and chunks lose meaning out of context: contracts, policies, long technical documents. It prepends 50–100 tokens of LLM-written context to each chunk before embedding and BM25 indexing; the published results showed 35%, 49% and 67% fewer top-20 failures as contextual embeddings, contextual BM25 and reranking were added. The cost is one small-model call per chunk per version, which prompt caching makes affordable by putting the whole document first and the chunk last. I store the context separately, keep it out of the answering prompt, and use a free contextual header (title and section path) everywhere else.

## Check your understanding

1. Why couldn't a prompt instruction such as "always look for exceptions" have fixed the Halden Freight answer?

<details><summary>Answer</summary>

The model never received clause 12.3. A prompt can only shape how the model uses what's in its context; the failure happened at ingestion, when the exception was cut into a chunk that didn't rank.

</details>

2. What happens if you send a 900-token chunk to an embedding model with a 512-token text limit?

<details><summary>Answer</summary>

The tail is ignored without an error. The vector describes only the first part, so anything at the end, often the exception or condition, is unsearchable. Validate token counts before embedding.

</details>

3. Header chunking or semantic chunking for a library of support-call transcripts?

<details><summary>Answer</summary>

Transcripts have no reliable headings, so recursive splitting with semantic refinement, inside a parent that is the whole ticket. Header chunking needs structure that isn't there.

</details>

4. A policy has `isLatest = true` but isn't in force yet. Which filter keeps it out of answers?

<details><summary>Answer</summary>

The effective-date range: `effectiveFrom le` now and `effectiveTo gt` now. `isLatest` only says it's the newest version held.

</details>

5. Why is "if fewer than 3 results, retry without filters" dangerous even though the first query was correctly filtered?

<details><summary>Answer</summary>

The retry drops the tenant and ACL filters, so it can return another tenant's or a restricted document's chunks. Empty results are an answer, not an error.

</details>

6. Parents stored in the same AI Search index or in Cosmos DB?

<details><summary>Answer</summary>

DocuMind chose the same index, without vectors: one ACL model, one erasure path and fast key look-ups. Cosmos DB works, but it's a second store to secure, erase and keep in step.

</details>

## Key takeaways

1. **Chunking decides what a "fact" is.** Whatever you cut apart, neither the retriever nor the model can put back together.
2. **Structure first, then size.** Cut along headings and clauses; split by tokens only inside sections that are too long.
3. **Match small, answer big.** Parent-child retrieval separates the search key from the evidence, and fixes most "the answer was split" failures.
4. **Follow explicit references by key.** Similarity can't see "except as provided in 12.3"; a lookup can.
5. **Give chunks their context.** A title-and-section header always; a generated contextual prefix where misses are costly (35%, 49% and 67% fewer failures in the published results); late chunking only if you self-host embeddings.
6. **Version and effective dates are retrieval inputs.** Without them, old and new policies compete and the model blends them.
7. **Denormalise metadata onto every chunk and pre-filter on it.** Post-filtering starves results and invites unsafe fallbacks.
8. **Measure what the model sees.** Recall@5 over the clauses that actually reach the prompt, on a golden set with multi-passage questions, on every chunking change.

## Sources

- Günther, Mohr, Williams, Wang and Xiao (Jina AI): [Late Chunking: Contextual Chunk Embeddings Using Long-Context Embedding Models](https://arxiv.org/abs/2409.04701), arXiv 2409.04701, September 2024.
- Anthropic: [Introducing Contextual Retrieval](https://www.anthropic.com/news/contextual-retrieval), 19 September 2024.
- Sarthi, Abdullah, Tuli, Khanna, Goldie and Manning: [RAPTOR: Recursive Abstractive Processing for Tree-Organized Retrieval](https://arxiv.org/abs/2401.18059), arXiv 2401.18059.
- Liu et al.: [Lost in the Middle: How Language Models Use Long Contexts](https://arxiv.org/abs/2307.03172), arXiv 2307.03172.
- Microsoft Learn: [Chunk large documents for vector search solutions in Azure AI Search](https://learn.microsoft.com/azure/search/vector-search-how-to-chunk-documents).
- Microsoft Learn: [Document Layout skill](https://learn.microsoft.com/azure/search/cognitive-search-skill-document-intelligence-layout) and [Index projections](https://learn.microsoft.com/azure/search/index-projections-concept-intro).
- Microsoft Learn: [Filters in vector queries](https://learn.microsoft.com/azure/search/vector-search-filters) and [Create a vector index](https://learn.microsoft.com/azure/search/vector-search-how-to-create-index).
- Microsoft Learn: [Document-level access control in Azure AI Search](https://learn.microsoft.com/azure/search/search-document-level-access-overview) and [Service limits](https://learn.microsoft.com/azure/search/search-limits-quotas-capacity).
- Microsoft Learn: [Prompt caching](https://learn.microsoft.com/azure/foundry/openai/how-to/prompt-caching) and [Responses API](https://learn.microsoft.com/azure/foundry/openai/how-to/responses).
- Microsoft Learn: [Document Intelligence layout model](https://learn.microsoft.com/azure/ai-services/document-intelligence/prebuilt/layout).
- Microsoft Learn: [Azure OpenAI and Foundry models: embeddings](https://learn.microsoft.com/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure) (input limits for `text-embedding-3` and Cohere `embed-v-4-0`).
- Azure SDK: [Azure AI Search client library for Python](https://learn.microsoft.com/python/api/overview/azure/search-documents-readme) and [for .NET](https://learn.microsoft.com/dotnet/api/overview/azure/search.documents-readme).
- LangChain: [Text splitters](https://python.langchain.com/docs/concepts/text_splitters/) (`RecursiveCharacterTextSplitter`, `MarkdownHeaderTextSplitter`).
- pgvector: [CHANGELOG](https://github.com/pgvector/pgvector/blob/master/CHANGELOG.md) (iterative index scans from 0.8.0).
