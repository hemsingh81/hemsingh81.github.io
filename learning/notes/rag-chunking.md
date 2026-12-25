---
title: Chapter 5 · Chunking strategies and metadata enrichment
track: RAG and LLM Applications
date: 2026-12-02
summary: Why a chunk edge can separate a clause from its exception. How fixed-size, recursive, structure-aware, semantic, parent-child, late-chunking and contextual-retrieval methods cut the same contract differently. How to choose chunk sizes, and how to design tenant, access, start-date and version metadata so that filters run inside the vector query, not after it.
---

Take a long contract and scissors, and cut it into small cards. One card says: "This is the rule, except when..." The next card falls under the table, and nobody misses it. After this chapter, you can cut documents so that a rule and its exception arrive together. And you can label each piece with its owner, date and version.

## Learning objectives

After reading this page, you'll be able to:

- Explain how a chunk edge can lose an exception.
- Compare the main chunking strategies.
- Choose a chunk size for your documents.
- Design metadata for tenant, access, dates and versions.

## In short

A retriever (search step) never sees your documents. It sees **chunks**: the pieces you cut documents into before embedding them (turning them into numbers that show meaning). Search cannot join back what you cut apart.

The model cannot reason about what it never received. So chunking decides what "a fact" means to your whole RAG system. Often someone writes it in one afternoon, before moving on to something more interesting.

Think of a librarian who answers questions by handing out small cards.

- If each card has half a sentence, the cards are useless.
- If each card has a whole chapter, the reader has far too much to read.
- A card may say "except as provided in 12.3" while the card for 12.3 is in another drawer. Then the reader leaves with the wrong answer and full confidence.

Chunking decides what goes on each card. **Metadata** is what is written on the back: whose it is, which version, when it applies and who may read it.

This chapter covers both:

1. **Ways of chunking**, each used on the same short contract, so you can compare the results. They are: fixed-size with overlap, recursive character splitting, document-structure (Markdown header) chunking, semantic chunking, parent-child ("small-to-big"), late chunking, contextual retrieval, and a note on RAPTOR.
2. **Chunk size choices:** why small chunks are found exactly but answer badly, and large chunks do the opposite.
3. **Metadata design:** tenant, ACL groups (who may read), start and end dates, version, source URL, page, section path, language and document type, and why each exists.
4. **Pre-filtering and post-filtering:** why a filter applied after the vector search silently leaves you with few results. Security filters must never work that way.
5. **The Azure AI Search index schema** for DocuMind's `contracts-v2` index, with Python and C# to build, load and search it.

Key facts to remember:

- No chunker is best everywhere. **Structure first, then size.** Cut along the document's own headings and clauses. Use character or token limits only inside a section that is too long.
- **Parent-child retrieval** (search small, answer big) is the most reliable fix when "the answer was split across chunks". You match a small exact child and give the model its parent.
- Anthropic's **Contextual Retrieval** article (September 2024) added 50–100 tokens of generated context to the start of each chunk. It reported **35%** fewer top-20 search failures from contextual embeddings alone. It was **49%** with contextual BM25 (keyword search) added, and **67%** with reranking (a second, better sorting) on top.
- **Late chunking** (Jina AI, arXiv 2409.04701) embeds the whole document first and then averages the token vectors for each chunk. So each chunk's vector "knows" its surroundings. It needs an embedding model that returns vectors for each token. The Azure OpenAI embeddings API does not.
- **Start dates and versions are inputs to search, not just report columns.** Without them, two versions of a policy compete for the same question. The model then mixes them.
- In Azure AI Search, filters on a vector query can run **before** the vector search (pre-filter) or **after** it (post-filter). Tenant and access filters belong inside the query, as pre-filters, every time.

> 🔗 **Deep dive:** are chunking, overlap and metadata new to you? Then start with [Step 2: chunking, how to cut the cake](#azure-rag-search/h-step-2-chunking-how-to-cut-the-cake) and [Step 3: metadata, the labels on the shelf](#azure-rag-search/h-step-3-metadata-the-labels-on-the-shelf) in the Azure AI Playbook.
> The indexing patterns in this chapter are listed in [Part 2: Build a smarter shelf (indexing patterns)](#azure-rag-patterns/h-part-2-build-a-smarter-shelf-indexing-patterns). This chapter gives the engineering details behind them.

## Words you need

| Word | Simple meaning |
|---|---|
| Chunk | A small piece of a document that search can find |
| Token | A small piece of text. Models count text in tokens. |
| Embedding | A list of numbers that shows the meaning of text |
| Vector search | Finding text with a close meaning, using embeddings |
| Overlap | Text repeated at the end of one chunk and start of the next |
| Parent-child | Search small pieces, but give the model the bigger section |
| Metadata | Labels stored with a chunk, such as owner and date |
| Tenant | One customer company in a shared system |
| ACL | The list of who may read a document |
| Pre-filter | Remove disallowed chunks before the search |
| Post-filter | Remove disallowed results after the search |
| Recall@5 | Were the needed pieces in the top 5 results? |
| MRR | A score for how near the top the first right result is |
| Effective date | The date from which a version applies |

## The production AI failure

Read the assistant's answer below as a lawyer would. Every word in it is true. What would you still want to see?

### Month 4, Wednesday 11:05: the clause that lost its exception

It is 11:05 on a wet Wednesday, in a glass meeting room at Halden Freight. The company's head lawyer has a supplier's breach notice (a report that something went wrong) on one screen and DocuMind on the other.

Her board meets at two, and she needs one fact first: if Brightwater Systems leaked their customers' data, how much money can Halden get back? She types the question. The answer arrives very quickly.

By month 4, paying customers use DocuMind's contract-analysis product. Divya, head of product for contract analysis, has signed three big customers on one feature: "Ask your contracts". A customer's legal team types a question, and the assistant answers with citations to the exact clause.

Halden Freight is one of those customers. This is the question on its lawyer's screen:

> "If our supplier, Brightwater Systems, leaks our customer data, is their liability capped?"

The assistant answers in under three seconds:

> "Yes. Under clause 12.1 of the Master Services Agreement, each party's total liability in any contract year is capped.
> The cap is the fees paid by the Customer in the twelve months before the claim. [MSA v3, clause 12.1, page 14]"

The citation is real. The clause is real. The text is quoted correctly. And the answer is wrong.

Clause 12.1 begins with six words that the model did not weigh properly: "Except as provided in clause 12.3". Clause 12.3 says the cap (upper limit) does not apply to a breach of clause 14, Confidentiality and Data Protection.

A data leak is exactly that kind of breach. So the supplier's liability for leaking customer data has **no limit**.

That afternoon, Rekha, DocuMind's own legal expert, is checking a sample of customer conversations. She started this weekly quality check after the invented-citation incident in month 2. She stops on this one.

"This isn't a hallucination," she writes in the incident channel. "It's worse. Every word is true, and the conclusion is wrong. A lawyer would get struck off (lose their licence) for this answer."

### 11:40: why the retriever never saw 12.3

You open the record of the request. Search returned five chunks. Clause 12.1 was the top one, with a strong similarity score, because it talks about liability, caps and claims, just like the question. Clause 12.3 was not in the top five. It was not even in the top fifty.

The reason is the chunker. The production pipeline still uses the splitter from Nikhil's weekend prototype: chunks of 1,000 characters with no overlap, cut wherever the count ends. Nikhil built it in a weekend to show that the idea worked, and it did. Nobody had looked at it again, because nothing had visibly broken.

In the Halden Freight MSA (master services agreement), clause 12 crosses a page break. A long repeated header and a table of defined terms sit in the middle of it. The 1,000-character window put 12.1 and 12.2 in one chunk and 12.3 in the next.

The second chunk starts with "The cap in clause 12.1 does not apply to: (a) breach of clause 14". Its embedding is about *exceptions*, *confidentiality* and *indemnities* (promises to cover losses). To an embedding model, that is a different topic from "is liability capped for a data leak?".

So it scored lower than four other chunks about liability in general.

So search did its job: it found the chunks most like the question. The model did its job: it answered from the text it was given. The failure happened weeks earlier, during loading, when a character counter decided where one legal idea ended.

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

While you are still writing up the clause incident, Pankaj, head of customer support operations, sends a second problem. A different tenant, a building-services company, uses DocuMind to answer staff questions about its policies. A staff member asked:

> "How quickly do we have to tell a customer about a security incident?"

The assistant replied "within 72 hours", citing the company's Information Security Policy. The same day, the customer's compliance manager complained: the policy changed in June. Version 5.0, effective from 1 June, says **24 hours**. Version 4.2, effective from January of the year before, said 72.

Both versions were in the index. The loading pipeline treated each upload as a new document and never retired the old one. Both versions matched the question almost equally, because 95% of their words are the same.

Search returned two chunks from 4.2 and one from 5.0. The model saw "72 hours" twice and "24 hours" once, and went with the majority.

Nothing in the index said which version was current. There was no `version` field, no `effectiveFrom` and no `effectiveTo`. The file name had "v5" in it, but nothing read it. In 5.0, only the cover page showed its version number, and the cover page was a separate chunk.

> **Aha!** Both incidents look like failures of the model, because the wrong words came out of it. Both are really loading failures. The model answered faithfully from what search gave it, and search returned exactly what loading had built. If you only ever debug the prompt, you will never find these.

### Thursday 14:00: the review

Vikram, the CTO, calls a review. Nikhil is there, and he expects blame. He gets none.

You start with the point that matters: "The prototype did what a prototype should. Our system let a prototype's chunker run in production for three months, with no test that could catch this. That is a system problem, and we fix the system."

Anjali, the search engineer, has tested the clause problem across all documents that morning. She writes a quick check. For every clause that contains "except as provided in", "subject to" or "notwithstanding" (despite), is the clause it refers to in the same chunk?

In **41%** of cases, it is not. This figure is illustrative, but it is typical for legal text cut by a character counter.

Shweta, head of security and compliance, raises a third worry. Under GDPR, erasing a document means removing every chunk of every version. Chunks have a `docId`, but nothing links the versions. So the erasure job finds the latest upload and misses the older ones.

Rekha brings the golden set (test questions with known answers) that she has built since month 2. It has 240 contract questions, each with the clause or clauses a correct answer must cite. Anjali runs it on the current index.

**Recall@5 is 0.61**: for 39% of questions, at least one needed clause is missing from the top five chunks. For questions that need two clauses, recall@5 falls to 0.38 (illustrative figures).

The review's findings:

| Finding | Root cause | What fixes it |
|---|---|---|
| Clause separated from its exception | Fixed 1,000-character chunks that ignore clause edges | Chunking by clause headings; parent-child retrieval; following cross-references |
| Exception chunk ranks low for the question | The chunk's embedding has no information about what it changes | Contextual retrieval: add a short generated context to each chunk before embedding |
| Old and new policy versions mixed | No version or start-date metadata; old versions never retired | `version`, `effectiveFrom`, `effectiveTo`, `isLatest` on every chunk; a date filter in every query |
| Erasure misses older versions | Nothing links a chunk to the same document across versions | `docId` the same across versions, `versionId` per upload, erase by `docId` |
| Nobody noticed for three months | No search testing in the pipeline | Golden set, recall@5 and MRR on every chunking change (full evaluation is in the [LLMOps and AI Evaluation track](#llmops-story)) |

```mermaid
pie showData
  title Share of the 94 golden-set misses by root cause, per cent, illustrative
  "Clause split from its dependency" : 38
  "Wrong or mixed version retrieved" : 21
  "Answer in a table chunk with no headers" : 17
  "Chunk too large, vector diluted" : 14
  "Other" : 10
```

The pie chart shows how Anjali grouped the 94 golden-set misses (illustrative numbers). The biggest part is the clause problem. The second is versions. The table part is the price-table problem from Chapter 4: the parser was fixed, but the chunker still separated tables from their header rows.

Vikram gives you a clear task at the end. Rebuild chunking and metadata for the `contracts-v2` index. Prove it on Rekha's golden set. Do not release until both incidents are impossible because of the design, not just unlikely.

### What "impossible by construction" means here

"Be more careful with chunk size" is not a fix. "Tell the model to look for exceptions" is not a fix either, because the model cannot look for a chunk it never got. The fixes must be in the design:

- A clause and the clause it depends on must reach the model together, **whatever** the top-k ranking does. So search returns a bigger unit than the one it matched (parent-child), and clear cross-references are followed at question time.
- An old version must be **unable** to reach the model for a "what applies now?" question. So the query has a date filter, and it runs inside the vector search, not after it. For example, the 72 hours from the old policy can't win a vote any more, because they aren't in the room.
- One tenant's chunks must be **unable** to reach another tenant. A tenant filter already did this. But the review found that one code path applied it as a post-filter. Shweta says the release cannot happen until this is fixed.

The rest of this chapter shows how to build each of these.

## Under the hood

You'll cut the same contract in several ways and compare the results. **Metadata** means the labels stored with each chunk, such as who may read it.

**Think of it like this:** cutting a recipe in half between two pages is risky. One page says "bake", and the other says "except when using this tray".

> [!IMPORTANT]
> Keep a rule and its exceptions together, or make sure both are returned. Half a rule can be worse than none.

### What a chunk is for

A chunk does two jobs, and they pull in opposite directions.

1. **It is a search key.** Its embedding (and its keywords, for BM25) must be specific, so a question about one topic finds it and not its neighbours. A vector is one point that summarises everything in the chunk. The more topics a chunk mixes, the more its vector becomes a blurry average, and the worse it matches any one question.
2. **It is evidence.** After search finds it, it goes into the prompt. It must carry enough surrounding meaning for a correct answer: the exception, the defined term, the table header, the version.

> **Aha!** "What chunk size should we use?" hides two questions. What unit should we *match* on? What unit should we *give the model*? When you separate them, most chunking problems get easier.

**In plain English:** a chunk is a piece of a document that search can find and the model can read. Small pieces help search find the right spot. Big pieces help the model understand. One piece cannot do both, so good designs use two.

Remember the librarian with the cards. A librarian can walk to the next drawer when a card says "see 12.3". Search cannot. It hands over the cards that matched and nothing else. So the system must be built to follow any "see also".

**A real example.** Clause 12.1 from the incident, doing both jobs:

| Job | As a 60-token chunk (12.1 alone) | As a 170-token chunk (all of clause 12) |
|---|---|---|
| Search key for "is liability capped?" | Sharp: it is only about caps | Blurred by excluded losses and exceptions, but still on topic |
| Evidence for "capped for a data leak?" | Wrong: no exception in sight | Right: 12.3 is next to the rule |

The small chunk wins the search and loses the answer. That table is the whole chapter in small form.

> **Boundary check:** "match small, answer big" fixes links between text that is close together. It does not fix a rule on page 4 with its exception on page 40. It also cannot fix a document whose meaning is in a table that the parser broke. Those need clear links and a better parser.

### The sample contract

Every method below is used on the same short extract (part of a document). It looks like Halden Freight's MSA after the Chapter 4 parser turned it into Markdown (817 characters):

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

The extract is tiny so you can see every edge. The sizes below (400 characters) are made small to match. Real settings are in the size section later. Keep the incident question in mind: "Is the supplier's liability capped for a data leak?" A correct answer needs 12.1 **and** 12.3 together.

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

That flowchart is DocuMind's final recipe. The sections below explain why each box is there.

### Strategy 1: fixed-size with overlap

**The idea.** Count characters (or better, tokens) and cut every N. To soften sharp cuts, repeat the last M characters of each chunk at the start of the next. It is like a slicing machine: every slice is the same thickness, whatever is inside.

Here is the sample with a 400-character window and 50 characters of overlap. These results come from running the splitter in the implementation section on the extract above:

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

- Chunk 1 ends in the middle of a word ("good"), and chunk 2 starts in the middle of one ("ntial"). Overlap repeated text but did not save the sentence edge.
- 12.1 and 12.3 are in different chunks. This repeats the incident exactly.
- Chunk 2 mixes the end of 12.2, all of 12.3 and the start of section 13. Its vector is an average of "exclusions", "exceptions" and "termination".
- Chunk 3 has lost its "###" mark. So later code that reads headings to build a section path now gets it wrong.

**What overlap does and does not do.** Overlap helps when the answer is a sentence or two that crosses an edge. With enough overlap, one chunk holds it all. It does not help with a far-away link ("except as provided in 12.3", three paragraphs later).

It costs storage and embedding tokens: 15% overlap means about 15% more chunks to embed, store and search. It also gives near-duplicate results, so two of your top five can be the same sentence twice.

**When it is still right.** Fixed-size chunking is the honest starting point. It is predictable, fast, works in any language and is easy to run in parallel. Some text has no structure, such as chat records or OCR output with unreliable headings.

There, a fixed token window with 10–15% overlap is a sensible start. Always count **tokens**, not characters. The embedding model's limit and your prompt budget are both in tokens, and character counts differ a lot across DocuMind's six languages.

A slicing machine does not cut one slice into broken halves. But a character counter happily cuts "goodwill" into "good" and "will", and a broken sentence gives a vector that means nothing clear.

> **Boundary check:** overlap only protects short facts that cross a cut. It cannot reach a link three paragraphs away. It never respects a heading. It grows the index by about the overlap percentage, with no gain on structured text.

**Edge cases and exceptions:**

- **Multi-byte text.** Cutting raw UTF-8 bytes, instead of a text string, can split a character in half and leave invalid bytes at the edge. Cut decoded strings, or better, token lists.
- **Tokens differ by language.** The same 400 characters can be about 100 tokens in English and clearly more in Polish or German. A character window that fits the embedding limit in English can go over it elsewhere. Count tokens.
- **The last chunk.** It is often tiny (117 characters here) and matches almost nothing. Merge a tail under a minimum size into the chunk before it.

> **Mini-challenge:** the sample is 817 characters. With a 400-character window, how many chunks do you get with 50 characters of overlap, and with 200?

<details><summary>Answer</summary>

With 50, the window moves 350 characters each time, starting at 0, 350 and 700: three chunks, as above. With 200, it moves 200 each time, starting at 0, 200, 400 and 600, and the chunk from 600 reaches the end: four chunks.

Doubling the overlap added one chunk to embed, store and search. And 12.1 and 12.3 still never share one.

</details>

### Strategy 2: recursive character splitting

**The idea.** Try to split at the "biggest" natural break first. Only if a piece is still too long, split it at the next smaller break. A normal order for Markdown is: section heading, sub-heading, empty line (paragraph), line break, end of sentence, space, and last, single characters. Then join small neighbouring pieces again, up to the size limit. It is like cutting a long letter to fit envelopes: first by section, then by paragraph, and only cut a sentence as a last choice.

LangChain's `RecursiveCharacterTextSplitter` is the well-known version. The one in the implementation section is about a dozen lines, so you can see how it works. With a 400-character limit and the order `\n## `, `\n### `, `\n\n`, `\n`, `. `, space:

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

This is much better. No word is cut. Every chunk starts at a heading, so it explains itself. Section 13 is separate. But 12.1 and 12.3 are **still** in different chunks. Section 12 was too long for one chunk, and the splitter sensibly cut at the next sub-heading.

Chunk 1 is also a tiny 28-character piece left alone: a title with no content. Production splitters merge tiny pieces into a neighbour or drop them. The title is better stored as metadata on every chunk than as its own chunk.

> **Watch out!** Recursive splitting follows *layout*. It does not understand *logic*. A clause that says "subject to clause 9" is linked to clause 9 even when they are pages apart. No list of breaks can see that. You need a bigger unit (parent-child) or a clear link (cross-reference metadata).

Still, you would never post the second half of a letter without the greeting. A recursive splitter does that: chunk 3 above starts at 12.3, with no sign that it belongs to "Limitation of liability", unless you add the heading path yourself.

> **Boundary check:** recursive splitting is only as good as its list of breaks. The list above suits Markdown. HTML, transcripts or code need a different list. Otherwise the splitter silently falls back to spaces and characters and behaves like method 1.

**Edge cases and exceptions:**

- **Lists.** A numbered list of conditions ("(a) breach of clause 14; (b) indemnities…") can be split between items, so (c) and (d) lose their opening line. Keep a list as one piece unless it alone is over the limit.
- **Code blocks and tables.** Splitting on empty lines cuts a table between rows. Find tables and code blocks first and keep each as one unit.
- **No break at all.** A 5,000-character OCR line with no breaks goes straight to character cuts. Run a sentence splitter first.

> **Mini-challenge:** someone "fixes" the incident by raising the recursive limit from 400 to 800 characters. Do 12.1 and 12.3 now share a chunk, and is the problem solved?

<details><summary>Answer</summary>

On this tiny sample, yes: all of section 12 is about 640 characters and fits. In a real MSA, clause 12 is thousands of characters, so the cut just moves, and the same kind of failure remains. You also blur every other chunk's vector. Fix the unit (parent-child) and the links (cross-references), not the number.

</details>

### Strategy 3: document structure (Markdown headers)

**The idea.** Use the document's own headings as chunk edges, and keep the heading path as metadata. A clause, a policy section or a manual procedure is usually written to be read as one unit. The author already made the chunks; you only need to follow them.

**An everyday example:** a cookbook. Nobody cuts a cookbook into 400-character strips. You cut between recipes, because each recipe is written to be read whole. The heading path is the chapter name on the page ("Desserts > Tarts > Lemon tart"), so a loose page still says where it belongs.

This depends on Chapter 4's parser giving reliable Markdown headings. The Azure AI Document Intelligence layout model (and the AI Search Document Layout skill that uses it) outputs section headings and Markdown levels. The setting `markdownHeaderDepth` controls how deep the levels go.

Content Understanding can return Markdown too. For contracts, DocuMind adds one rule. If the parser missed it, a line starting with a clause number (`12.1`, `12.1.3`, `(a)`) becomes a heading, because scanned contracts often lose their heading styles.

A header splitter on the sample, splitting at `##` and `###`, gives one chunk per clause, each with its path:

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

Each chunk is now one legal idea, and its vector is about one thing. The section path goes into metadata for display and filtering. A short form of it can be added before embedding, so the vector knows "this is about limitation of liability in an MSA".

This still does not solve the incident by itself. Chunk 1 and chunk 3 are separate search units. If the question matches chunk 1 strongly and chunk 3 weakly, the model still sees 12.1 without 12.3. Structure gives you the right **children**. You still need a way to bring back the right **family**.

Two practical problems with header chunking:

- **Sections have very different sizes.** A definitions clause can be 6,000 tokens; a notice clause can be 20. Split long sections further (recursively, inside the section, keeping the path). Merge tiny ones with sibling sections under the same parent.
- **It trusts the parser.** If the PDF had no real headings and the parser guessed, you get its guesses. Have a backup rule: a document with fewer than about one heading per three pages counts as unstructured, so use recursive splitting.

> **Boundary check:** headings show where a topic starts, not what it depends on. Header chunking gives each clause a clean vector, but 12.1 and 12.3 are still two search units. Alone, it repeats the incident with tidier chunks.

> **Mini-challenge:** a scanned contract comes back from the parser with every clause title in bold text and no Markdown headings. What does the header splitter produce, and what should the pipeline do?

<details><summary>Answer</summary>

It produces one huge chunk per document, or one per page, because there are no headings to split on. DocuMind has two protections. Clause-number promotion turns lines starting "12.1" into headings. The backup rule (fewer than about one heading per three pages) switches the document to recursive splitting and flags it for a parser review.

</details>

### Strategy 4: semantic chunking

**The idea.** Split where the *meaning* changes, not where the layout does. Embed each sentence. Measure the cosine distance (how different the meanings are) between each sentence and the next. Cut where the distance is above a limit, often a high percentile of all distances in the document. It is like a film editor cutting when the scene changes, not every ten minutes.

Here is an illustrative run on the sample, split into sentences and embedded. The distances depend on the embedding model, so treat them as examples only:

```plaintext
sentence pair                                distance   cut?
12.1 cap        -> 12.2 excluded losses        0.21      no
12.2 excluded   -> 12.3 exceptions             0.34      yes  (above the 90th percentile)
12.3 exceptions -> 13.1 termination            0.52      yes

--- semantic chunk 1: 12.1 + 12.2   (caps and exclusions)
--- semantic chunk 2: 12.3          (exceptions: confidentiality, indemnity, injury, fraud)
--- semantic chunk 3: 13.1          (termination)
```

Semantic chunking found the topic change before 13.1, which is useful for text without headings. But it also cut between 12.2 and 12.3, because "exceptions for confidentiality, indemnity, injury and fraud" really does mean something different from "caps on fees".

**Similar meaning is not the same as logical dependency.** The sentence that most needs to stay with 12.1 *sounds* the least like it.

It also needs a second embedding run over all documents (every sentence, then every chunk). And it is unstable: change the model or the percentile and every edge moves, so chunk IDs keep changing. For contracts, policies and manuals, the author's structure is simply a better edge.

A good film editor knows that a flashback belongs to the scene before it. Cosine distance does not. It only sees that the next sentence sounds different.

**When it is worth it.** Long unstructured text where the topic slowly changes: meeting records, support chat logs, email threads, and OCR text whose headings were lost. DocuMind uses it only for support-ticket records in the `support-kb` index. Even there, it only refines pieces from the recursive splitter that are still over the size limit.

> **Boundary check:** semantic chunking finds topic changes, not dependencies. Its edges move whenever the embedding model or percentile changes. So chunk IDs change between runs. That breaks fixed IDs, saved context notes and any golden-set labels tied to chunks.

**Edge cases and exceptions:**

- **Very short sentences** ("Agreed." "See below.") have noisy embeddings and cause false cuts. Join sentences of only a few words to their neighbour before measuring.
- **A uniform document** (a long list of similar FAQ answers) has no big jumps, so a percentile limit still cuts somewhere, at random. Set a minimum distance as well as a percentile.

### Strategy 5: parent-child (small-to-big)

**The idea.** Index small chunks for matching, but return their larger parent for answering. The small "child" chunk is a sharp search key. When it matches, you fetch its parent (the clause group, section or a fixed window around it) and give *that* to the model. It is like the index at the back of a book: it points to one line, but you read the whole page.

For contracts, DocuMind maps it like this:

- **Child** = one clause or sub-clause (the header-chunk result above), split more only if it is over about 400 tokens.
- **Parent** = the top-level clause group (all of clause 12), limited to about 1,500 tokens. A bigger group is split into parent windows at sub-clause edges. Where possible, each window holds clauses that refer to each other.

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

The child c-12.1 matched, as in the incident. But now the model receives all of clause 12, including 12.3. The incident cannot happen while the exception is in the same parent. For contracts it almost always is, because contract writers put exceptions next to the rule.

Sometimes it is not (12.1 says "except as provided in clause 27"). For this, DocuMind adds **cross-reference expansion** (fetching the clauses that are referred to):

- During loading, a regular expression (text pattern) plus a small model step finds every "clause N" reference. It is stored in a `crossRefs` metadata field on the child.
- At question time, if a returned chunk has cross-references, DocuMind fetches those clauses by exact key lookup, not by similarity, and adds them within a token budget.

It gives the same result every time and is cheap. A similarity search cannot do this.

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

- **Where parents live.** They can be separate documents in the same index (`chunkKind` of `parent`, with no vector, so vector queries never match them). They can be in a separate index, or in a key-value store such as Azure Cosmos DB or Blob Storage. DocuMind keeps parents in the same AI Search index without vectors: one service, one access model, one erasure path.
- **Remove duplicate parents.** Three children from one parent should put one parent in the prompt, not three copies.
- **Cite the child, show the parent.** The citation points to the matched clause (12.1) and to any other clause the answer depends on (12.3). Chapter 3's citation checks test both against the parent text.

The beginner's version, with a simpler example, is [7. Small-to-big: parent-child retrieval](#azure-rag-patterns/h-7-small-to-big-parent-child-retrieval). A close relative is the **sentence window** (match one sentence, return N sentences on each side), in [8. Sentence window](#azure-rag-patterns/h-8-sentence-window). It suits normal text with no structure.

A reader opens the page of the book and stops at the right paragraph. The model gets the whole parent, all 1,500 tokens, and every sentence competes for its attention. So the matched child is kept word for word and the parent is limited.

> **Boundary check:** parent-child makes sure that the **neighbours** of a match arrive with it. It does not bring a clause that is in another parent (cross-reference expansion does that). It also uses many more prompt tokens: five 1,500-token parents are 7,500 tokens, where five children were about 2,000.

**Edge cases and exceptions:**

- **A huge clause group.** A 6,000-token definitions clause cannot be one parent. Split it into parent windows at sub-clause edges, as above. A definition may then be in the next window; cross-references handle that.
- **Parent and child metadata disagree.** If an access update reaches the children but not the parent, an allowed child can fetch a forbidden parent by key. Update parents and children in the same job, and check the counts for each `docId`.
- **Children from different versions.** A child from version 3.0 must never fetch a parent from 4.0. Put the `versionId` in both IDs, which the fixed ID scheme already does.
- **Many children, one parent.** If all eight reranked children are from clause 12, removing duplicates leaves one parent, and the prompt is thin. Fetch more children (top 50 in the flow above), so that five different parents remain.

> **Mini-challenge:** the top 8 reranked children for a question are c-12.1, c-12.3, c-14.2, c-12.2, c-15.1, c-14.1, c-27.4 and c-15.3. With "group by parent, keep the best 5 parents", which parents reach the model, in what order? How many prompt tokens, if each parent is limited to 1,500?

<details><summary>Answer</summary>

Group them in order of first appearance: p-12 (from c-12.1), p-14 (c-14.2), p-15 (c-15.1) and p-27 (c-27.4). That is four parents, because the eight children come from only four clause groups. At most 4 × 1,500 = 6,000 tokens, plus any cross-referenced clauses, inside the 7,500-token parent budget.

</details>

### Strategy 6: late chunking

**The idea.** Normal ("early") chunking cuts the text first and embeds each chunk alone. So a chunk's vector knows nothing about the rest of the document. **Late chunking** does it in the other order:

1. Run the *whole document* (up to the model's context limit) through a long-context embedding model once.
2. Take the vector for every token.
3. Only then average the token vectors inside each chunk's range.

Each chunk vector comes from tokens that have looked at the whole document. So "the cap" in 12.3 has already "seen" 12.1.

An example: early chunking is asking ten people to each summarise one page of a contract they have never seen. Late chunking is one person reading the whole contract and then summarising each page. The page edges are the same, but the summaries are much better.

The method is from **"Late Chunking: Contextual Chunk Embeddings Using Long-Context Embedding Models"**. Its authors are Michael Günther, Isabelle Mohr, Daniel James Williams, Bo Wang and Han Xiao of Jina AI (arXiv 2409.04701, September 2024). They report better search than simple chunking on several tests, with bigger gains on longer documents.

```plaintext
early chunking:  [12.1 text] -> embed -> v1     [12.3 text] -> embed -> v3
                 v3 knows only "the cap in clause 12.1 does not apply to..."

late chunking:   [whole MSA, all tokens] -> embed once -> token vectors t1..tN
                 v1 = mean(t over 12.1 span)    v3 = mean(t over 12.3 span)
                 v3's tokens attended to 12.1, so v3 "knows" it is about the liability cap
```

The problem on Azure: late chunking needs an embedding model that reads long input. It must **return a vector for each token** (or do the averaging for you, given the chunk edges). The Azure OpenAI embeddings API returns one vector per input, with a maximum input of about 8K tokens.

So you cannot do late chunking with `text-embedding-3-large`. You would run an open long-context embedding model yourself (for example on Foundry managed compute or AKS) and do the averaging. Check the current model catalogue for a hosted choice.

DocuMind tested it on a sample and saw gains similar to contextual retrieval. It chose not to run its own embedding model for one technique. Know the idea, and use it when you already run your own embeddings.

Even the person who read the whole contract forgets things. In the same way, an embedding model's attention fades over very long input. So with a 200-page contract in one go, the late pages see the early ones less well.

> **Boundary check:** late chunking adds context only inside the model's input limit. A longer document must first be split into very large blocks, and each block cannot see the others. It improves hidden context. It does not follow a clear "see clause 27" better than early chunking.

### Strategy 7: contextual retrieval

**The idea.** Before embedding a chunk, ask a language model to write a short note. The note says where the chunk sits in its document. Add the note to the start of the chunk. Embed (and BM25-index) the joined text. It is like a sticky note on each card. It says "this card is from the Halden Freight MSA, clause 12 on liability; it lists the exceptions to the cap in 12.1".

Anthropic published the method as **"Contextual Retrieval"** (blog post, 19 September 2024). It measured the top-20 search failure rate (1 minus recall@20), starting from 5.7%:

| Configuration | Failure rate | Reduction |
|---|---|---|
| Baseline embeddings + BM25 | 5.7% | — |
| Contextual embeddings only | 3.7% | **35%** |
| Contextual embeddings + contextual BM25 | 2.9% | **49%** |
| Plus reranking | 1.9% | **67%** |

The added context was usually 50–100 tokens.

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

Now the chunk's vector is about "liability cap exceptions, data protection breach". That is close to the question "is liability capped for a data leak?". The context also goes into the BM25 field, so a keyword search for "liability cap data protection" finds it too.

In Anjali's test, c-12.3 moved from rank 63 to rank 2 for the incident question.

The cost is one model call per chunk during loading. **Prompt caching** makes it affordable. Put the whole document first in the prompt (the same for every chunk of that document) and the chunk last.

The document part is cached after the first call, so the other calls pay mostly for cached input tokens. On Azure OpenAI, caching needs a prompt of at least 1,024 tokens whose first 1,024 tokens are identical; every contract is easily longer.

From GPT-5.6, you can mark the end of the document part with an explicit cache breakpoint. Check the current docs for the price of cache writes.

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

- **Also store the context separately.** Keep `contextPrefix` in its own field. Then you can make it again without chunking again, show it in debugging tools, and decide whether the model sees it. DocuMind does not show the generated context to the answering model, only the original clause text. So a slightly wrong context sentence cannot become a "fact" in an answer.
- **Use a small, cheap model** (a GPT-5.x mini or nano class with low reasoning effort). This is summarising, not reasoning.
- **Give the context model facts you already know.** Put the title, parties, version and start date from metadata into the prompt. Do not ask the model to guess them from the cover page.

The beginner's version is [9. Contextual chunk headers and contextual retrieval](#azure-rag-patterns/h-9-contextual-chunk-headers-and-contextual-retrieval). The cheap version with no language model is a **contextual chunk header**: add the title and section path to the start ("Halden Freight MSA v3.0 > 12. Limitation of liability > 12.3 Exceptions to the cap").

It gets a surprisingly large part of the gain for no model cost, and DocuMind also does it for every chunk.

A colleague who writes a sticky note has understood the contract. Here a machine writes the note, and sometimes it is simply wrong. That is why it helps search but never reaches the answering model.

**A real example.** The Halden Freight MSA has about 300 chunks and about 20,000 tokens (illustrative). Generating the context notes:

| | Without caching | With the document-first layout |
|---|---|---|
| Input tokens per chunk call | About 20,000 + the chunk | The same, but about 20,000 of them are cached after the first call |
| Total input for the document | About 6 million tokens at the full rate | About 20,000 at the full rate, then about 6 million cached |
| Output | 300 × up to 100 tokens, about 30,000 | The same |

Cached input costs less and is faster. So the layout decides whether contextual retrieval costs almost nothing or shows up clearly in Manoj's cost report. Check your own deployment's price for cached tokens.

> **Boundary check:** contextual retrieval improves **ranking**, not logic. c-12.3 rose from 63rd to 2nd, but if only three chunks are returned it can still be left out. You must also generate it again whenever the document changes, because each note describes the whole document.

**Edge cases and exceptions:**

- **Documents longer than the context model's limit** cannot go in whole. Use the section or chapter around the chunk as the "document", and say so in the prompt.
- **Template contracts.** The cover page can have sample company names (see the war stories). Pass parties, version and dates from metadata, never from the model's reading.
- **A cold cache (nothing saved yet).** If you send all 300 calls at once, you pay for 300 uncached starts. Send the first, then the rest.

> **Mini-challenge:** after a small prompt change, `cached_tokens` is zero on every context call for every document, but answers are the same. What is the most likely cause, and what does it cost?

<details><summary>Answer</summary>

Something now changes at the top of the prompt: a time stamp, a request ID, or the chunk placed before the document. You then pay full price for the whole document on every chunk call.

For this one contract, that is about 6 million full-price input tokens instead of about 20,000. Quality does not change, so only the `cached_tokens` measure shows the problem.

</details>

### RAPTOR: a note

**RAPTOR** ("RAPTOR: Recursive Abstractive Processing for Tree-Organized Retrieval", Sarthi et al., arXiv 2401.18059) groups similar chunks and summarises each group with a language model. Then it groups and summarises the summaries. This builds a tree from the leaves (raw chunks) to the root (a summary of everything).

Search looks at all levels. So a broad question can match a high summary, and a narrow one can match a leaf.

It is for questions that need many chunks combined, which no single chunk answers. An example is "top 5 recurring themes across 10,000 contracts". DocuMind handles that in Chapter 8, together with GraphRAG. RAPTOR is not a chunking method like the others here. It is an index that you build on top of good chunks.

> **Boundary check:** RAPTOR's upper levels are model summaries of many chunks, so they have every weakness of summaries. The words are changed and cannot be quoted, sources are mixed, and you must rebuild when the leaves change. Never build one tree across tenants or permission levels.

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

The positions are DocuMind's opinion for contracts, not a measured test. For support transcripts, semantic chunking moves up and header-based moves down.

### Chunk size: the trade-offs in numbers

Size is the setting everyone changes first. It matters, but only after you choose the *edges*. Here is what changes with size, for a child chunk used as a search key:

**In plain English:** smaller chunks make search more exact and answers thinner. Bigger chunks do the opposite. The right size is the one that wins on your own questions, inside the limits of your embedding model and prompt.

**An everyday example:** a camera zoom. Zoomed far in, you can recognise one face, but not what the crowd is doing. Zoomed far out, you see the whole scene, but cannot tell who anyone is. Parent-child is two photos: a close one to find the face and a wide one to show the scene.

| Child size | Search-key quality | Evidence quality | Index cost | Typical failure |
|---|---|---|---|---|
| Under 100 tokens | Very sharp but fragile; short chunks match on surface words | Poor: part of a sentence with no context | Many vectors (about 4× the number at 400 tokens) | Finds the right sentence, but the model lacks the exception or definition |
| 200–400 tokens | Sharp: one clause or paragraph, one topic | Fair alone, good with a parent | Medium | Answers needing several clauses require parent-child |
| 500–1,000 tokens | Blurrier: several topics mixed in one vector | Good | Fewer vectors | The right chunk loses to a more "on-topic" one; lost in the middle |
| Over 1,500 tokens | Blunt: the vector summarises a whole section | Rich, but the model must find the small fact | Fewest vectors, most prompt tokens | The chunk matches everything a little and nothing exactly |

Four things set the size in practice:

1. **The embedding model's useful range.** Models have a firm input limit (about 8K tokens for `text-embedding-3-large`; **512 tokens** for Cohere `embed-v-4-0` text input). Their *useful* range is much smaller, because one vector can hold only so much meaning. If you might switch to a model with a 512-token limit, bigger chunks will be silently cut off. This is partly why DocuMind limits children to 400 tokens.
   The cut is silent: the API embeds the first part and drops the rest with no error. So the clause's last sentence, often the exception, never reaches the vector.
2. **The type of question.** Short fact questions ("what's the notice period?") suit small children. Broad questions ("summarise the liability position") suit larger units. Parent-child serves both from one index.
3. **The prompt budget.** Top-k × chunk size is your context. Five 1,500-token parents are 7,500 tokens. Fifty 1,000-token chunks would be 50,000 tokens and cause the "lost in the middle" effect from Chapter 1.
4. **The number of vectors.** Halving the chunk size roughly doubles the number of vectors. Chapter 6 shows what that means for index memory at 40 million chunks.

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
| Tables | One chunk per table, or per row group with the header row repeated | Up to 600 tokens | The table plus its caption and the paragraph before it | Header row repeated in every split |
| Support transcripts | Recursive with semantic refinement | Up to 300 tokens | The whole ticket, up to 2,000 | 10% |

> **Try this yourself:** take ten of your own documents and twenty real questions. For each question, mark the passages a correct answer needs. Chunk the documents at 200, 400 and 800 tokens. Count for how many questions all needed passages are in the top five. You will learn more in that hour than from any blog post about the "best chunk size", including this one.

**A real example.** What happens when you halve the child size at DocuMind's scale (illustrative, using this chapter's figures):

| Child size | Children in `contracts-v2` | Prompt tokens for 5 children | Prompt tokens for 5 parents |
|---|---|---|---|
| 800 tokens | About 20 million | About 4,000 | About 7,500 |
| 400 tokens | About 40 million (today) | About 2,000 | About 7,500 |
| 200 tokens | About 80 million | About 1,000 | About 7,500 |

With parent-child, prompt cost hardly changes with child size, because the model reads parents. What changes is the index: twice the vectors means about twice the vector memory ([Chapter 6](#rag-embeddings-indexes) does that maths).

> **Boundary check:** a size that works on one set of documents can fail on another. DocuMind's table is for contracts and policies; support transcripts got 300 tokens for other reasons. Test again when the content type, embedding model or question mix changes.

> **Mini-challenge:** a team suggests 1,500-token children "so we don't need parents". Using the table above, what do they gain and what breaks?

<details><summary>Answer</summary>

They gain the fewest vectors and the simplest pipeline. Matching breaks. Each vector now summarises a whole section, so a short question about one clause matches weakly and loses to "more on-topic" chunks.

The model also gets 1,500 tokens per result, needed or not. And with a model limited to 512 tokens of input, two thirds of every chunk is silently dropped.

</details>

### Metadata: what goes on the back of the card

Chunk text answers "what does it say?". Metadata answers all the other questions. Every field below exists because some query must **filter**, **show**, **trace** or **erase** by it.

**In plain English:** metadata is the label on each chunk. It says whose it is, which version it came from, when it applies, who may read it and where it sits in the original. Search uses the label to include or exclude chunks before it compares meanings.

**An everyday example:** labels on hospital blood samples. A sample with no patient name, date and ward is useless, however good the lab is. A sample with the wrong name is dangerous.

A sample has one label of its own. But a chunk's labels are copies of the document's.

So when the document's permissions change, 300 labels must change with it.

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

The fields DocuMind puts on **every** chunk, child and parent:

| Field | Type in AI Search | Filterable | Why it exists |
|---|---|---|---|
| `id` | `Edm.String` (key) | — | Same input gives the same ID: `{tenantId}_{docId}_{versionId}_{chunkOrdinal}`. So loading the same version again overwrites and does not duplicate. |
| `tenantId` | `Edm.String` | Yes | Strict separation of tenants in a shared index. In **every** query, as a pre-filter. |
| `aclGroupIds` | `Collection(Edm.String)` | Yes | Entra group IDs allowed to read the source document, copied onto every chunk. Used for security trimming in the query (Chapter 10). |
| `docId` | `Edm.String` | Yes | The document itself, the same across versions. GDPR erasure deletes by `docId`. |
| `versionId` | `Edm.String` | Yes | One upload of one version. Lets you delete or re-index one version. |
| `version` | `Edm.String` | Yes | The version label people use ("5.0"), for display and "as of version" questions. |
| `effectiveFrom` | `Edm.DateTimeOffset` | Yes, sortable | When this version starts to apply. |
| `effectiveTo` | `Edm.DateTimeOffset` | Yes, sortable | When it stops. A very late date (9999-12-31) means "still in force", so filters never handle empty values. |
| `isLatest` | `Edm.Boolean` | Yes | A quick way to ask for "current version only". The job that replaces versions keeps it in step with the dates. |
| `sourceUrl` | `Edm.String` | No | The link a citation opens: the original file in Blob Storage or SharePoint, at the right page. |
| `page` | `Edm.Int32` | Yes | Page number for citations and "on page 14" questions. Start and end page if a chunk covers two. |
| `sectionPath` | `Edm.String` | Searchable | "MSA v3.0 > 12. Limitation of liability > 12.3 Exceptions to the cap". Shown in citations, used in the context header, searchable so "clause 12.3" finds it. |
| `clauseNumber` | `Edm.String` | Yes | "12.3". Exact lookup when following cross-references. |
| `crossRefs` | `Collection(Edm.String)` | Yes | Clause numbers this chunk refers to ("12.3"). |
| `parentId` | `Edm.String` | Yes | The parent chunk to fetch after a child matches. |
| `chunkKind` | `Edm.String` | Yes | `child` or `parent`. Parents have no vector. |
| `language` | `Edm.String` | Yes | ISO language code ("en", "de", "fr", "nl", "es", "pl"). Chooses the analyzer field, the answer language and the context prompt. |
| `docType` | `Edm.String` | Yes, facetable | `contract`, `amendment`, `policy`, `manual`, `support-article`. Routes questions and narrows the search. |
| `contextPrefix` | `Edm.String` | Searchable | The generated context note, stored separately. |
| `contentHash` | `Edm.String` | No | SHA-256 (fingerprint) of the cleaned text, to skip unchanged chunks when loading again. |

Some design rules that save trouble later:

- **Copy onto every chunk (denormalise).** Azure AI Search cannot join records. If `tenantId` or `aclGroupIds` is only on a "document" record, you cannot filter chunks by it inside a vector query. Copying onto 40 million chunks seems wasteful. It is the price of a filter that runs inside the index. When access lists change, you update every chunk of that document, so plan the loading job for that from the start.
- **Make IDs predictable.** Random IDs for each chunk mean every reload creates duplicates that you must find and delete. Predictable IDs make loading safe to repeat.
- **Extract metadata when loading; do not guess it at question time.** A policy's version and start date come from its control table, file properties, the upload API or a person. DocuMind's upload API now requires `effectiveFrom` for policies and contracts. For bulk imports, a small extraction model suggests it from the cover page. A person confirms anything below a confidence limit.
- **Keep the number of fields sensible.** At the time of writing, AI Search allows up to 1,000 simple fields per index on most services. Some older Basic services allow fewer. Every filterable field costs index space. Do not add a field unless you can name a query that uses it.
- **Do not put personal data in metadata unless you need it.** Metadata is returned with results and written to logs. Under GDPR, every field is data you must be able to find and erase.

**A real example.** The child chunk for clause 12.3 of the Halden Freight MSA, as stored (some fields only; values illustrative):

| Field | Value | The query that needs it |
|---|---|---|
| `id` | `t-halden_msa-bw_v3_00042` | Reloading overwrites instead of duplicating |
| `tenantId` | `t-halden` | Every query's first filter |
| `aclGroupIds` | `grp-legal` | Only the legal team's searches see it |
| `docId`, `versionId`, `version` | `msa-bw`, `v3`, "3.0" | Erase by `docId`; "what did version 2 say?" |
| `effectiveFrom`, `effectiveTo` | 2026-04-01, 9999-12-31 | "What applies today?" |
| `sectionPath` | "MSA v3.0 > 12. Limitation of liability > 12.3 Exceptions to the cap" | The citation the lawyer sees |
| `clauseNumber`, `crossRefs` | "12.3"; "12.1", "14", "15" | Following cross-references from 12.1 |
| `parentId` | `t-halden_msa-bw_v3_00039` | Fetching all of clause 12 |

Remove any one row and one of this chapter's failures comes back.

> **Boundary check:** filters are only as true as the values written during loading. A wrong `effectiveFrom` is worse than none, because the filter then confidently removes the right version. Every filterable field also costs index space; do not add one you cannot name a query for.

**Edge cases and exceptions:**

- **Long access lists.** A document shared with hundreds of groups gives every chunk a long `aclGroupIds` list. A user in many groups sends a long `search.in` list. Prefer a few broad groups per document, and check the service's filter size limits in the current docs.
- **Group overage.** A user in too many groups gets a token without the group list. Look up groups on the server; do not trust only the token (see the deep link above).
- **Mixed-language documents.** A two-language contract has one `language` per chunk, not per document. Detect it per chunk, or the BM25 field and analyzer are wrong for half the text.

> **Mini-challenge:** an auditor asks a question. "What did the Information Security Policy say about incident reporting on 15 March last year?" Which fields does the query filter on, and which field must it **not** use?

<details><summary>Answer</summary>

Filter on `tenantId`, the access field, `docId` (or `docType` plus a title match) and the date range: `effectiveFrom le` 15 March and `effectiveTo gt` 15 March. Do not filter on `isLatest = true`. The version in force on that date has since been replaced, so `isLatest` would hide exactly the answer the auditor wants.

</details>

> **Watch out!** Group IDs on chunks are a copy from one moment. Someone may be removed from an Entra group. The chunks then do not change, but the user's token does. So filtering by the user's *current* groups at question time still works. But if a *document's* permissions change, the chunks are old until indexed again.
> Native document-level access control in AI Search works the same way. It is GA in REST API `2026-10-01` for ADLS Gen2, Blob, SharePoint and push ACLs. Access lists are copies taken at indexing time, refreshed on a schedule. Chapter 10 covers this delay. Also watch for Entra group overage in tokens; see [Group overage and token bloat](#sec-entra-authz/h-group-overage-and-token-bloat).

### Versions and effective dates: the policy that changed in June

The version fields fix the second incident, but only if versions go through fixed stages. Think of a railway timetable. Each printed one says "valid from" and "valid until".

The station keeps old ones for anyone asking what ran last winter. The filter is the passenger checking the dates before trusting the page. A version moves through states, and the loading pipeline moves it, not a person who has to remember:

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

When version 5.0 of the security policy is loaded with `effectiveFrom = 1 June`:

1. Its chunks are written with `effectiveFrom = 1 June`, `effectiveTo = 9999-12-31`, `isLatest = true`.
2. The supersession job (the job that retires old versions) finds the previous active version of the same `docId` (4.2). It sets `effectiveTo = 1 June` and `isLatest = false` on every one of its chunks.
3. Version 4.2 stays in the index on purpose. "What did the policy say last March?" is a fair question from an auditor, and the date filter answers it.

At question time, the normal filter is "in force now":

```plaintext
tenantId eq 't-halden'
and effectiveFrom le 2026-12-02T00:00:00Z
and effectiveTo gt 2026-12-02T00:00:00Z
and aclGroupIds/any(g: search.in(g, 'grp-legal,grp-all-staff', ','))
```

An "as of" question changes the date. The model never sees two versions of one clause unless the user asks to compare them. Then the app fetches both on purpose and labels them in the prompt.

> **Aha!** `isLatest` and the date range look like the same thing. They are not. `isLatest` answers "what is the newest version I hold?", which matters for drafts and future versions. The date range answers "what applies on a given day?". A policy uploaded today but starting next month is `isLatest = true` and not yet in force. Use the date range for answers; use `isLatest` for admin screens.

**Amendments** are the contract version of this. An amendment changes some clauses of a base contract from a date. DocuMind indexes each amendment as its own document (`docType = amendment`), with an `amendsDocId` field and the changed clause numbers in `crossRefs`.

When search returns a base-contract clause, cross-reference expansion also fetches any current amendment for that clause. The prompt labels it "Amendment No. 2, effective 1 March, replaces clause 13.1". A fully combined contract text would be even better, and it is planned.

But this linked method could be released in a week.

**A real example.** The building-services tenant's security policy, asked the same question on three dates:

| Asked on | `effectiveFrom le` and `effectiveTo gt` that date | Chunks eligible | Answer |
|---|---|---|---|
| 20 May | Version 4.2 only (5.0 has not started) | 4.2 | 72 hours |
| 1 June | Version 5.0 only (4.2's `effectiveTo` is 1 June) | 5.0 | 24 hours |
| 2 December, "as of 15 March" | Version 4.2 only | 4.2 | 72 hours, labelled as the March position |

4.2's `effectiveTo` equals 5.0's `effectiveFrom`, and the filter uses `le` on one side and `gt` on the other. So exactly one version is in force at every moment. There is no gap and no overlap.

> **Boundary check:** dates fix "which version applies", not "which version is correct". If a policy owner uploads 5.0 with the wrong start date, the filter faithfully shows the wrong text. Have a person confirm any date that was extracted, not typed in.

**Edge cases and exceptions:**

- **Time zones.** "Effective 1 June" in the UK starts at 23:00 UTC on 31 May in summer time. Store UTC, convert the document's local date on purpose, and say which you used.
- **Back-dated versions.** A version uploaded today but effective from last month must still replace the old one from last month. The job must use `effectiveFrom`, not the upload time.
- **Two versions with the same `effectiveFrom`.** A correction issued again on the same day creates an overlap. Treat a later upload with the same date as replacing that version, not as a new one.
- **The supersession job fails halfway.** Some chunks of 4.2 say "in force" and some do not. Alert on any `docId` with more than one version in force on the same date.

> **Mini-challenge:** version 5.1 of the policy is uploaded on 2 December with `effectiveFrom` of 1 January. What does a question asked on 2 December return, and what do `isLatest` and the admin screen show?

<details><summary>Answer</summary>

The question still gets version 5.0, because 5.1 is not in force until 1 January. `isLatest` is true for 5.1 (the newest version held), so the admin screen shows 5.1 as "pending from 1 January".

On 1 January, 5.1 starts. The job had written `effectiveTo` of 1 January onto 5.0, so 5.0 leaves the answers. This is why the `Aha!` above says: answer using dates, and use `isLatest` only for admin views.

</details>

### Pre-filtering vs post-filtering

A filter can run at two points around the approximate nearest neighbour (ANN) search, which quickly finds the closest vectors:

**In plain English:** you can pick the right shelf before searching it, or search the whole library and then throw away what you may not see. The first gives you a full set of results from the right shelf. The second often gives you almost nothing.

**An everyday example:** finding a dress for a wedding. Pre-filtering is going straight to the rail in your size and picking the ten you like best. Post-filtering is picking the ten you like best in the whole shop, then finding that nine are the wrong size.

In a shop you would notice and go back. Software does not.

It gives you one dress and calls it a full search.

- **Pre-filter:** limit the candidates first, then find the closest matches among the chunks that pass. You get k results that all pass the filter (if k such chunks exist).
- **Post-filter:** find the k closest matches in the whole index, then remove those that fail the filter. You get *at most* k results, maybe far fewer, maybe none.

Post-filtering sounds harmless until you do the maths.

- DocuMind's `contracts-v2` index has about 40 million chunks at peak.
- Halden Freight owns about 40,000 of them, which is 0.1%.
- A post-filtered vector query asks for the 50 closest chunks across all tenants, then keeps only Halden's.
- Unless Halden's chunks are closer to the question than everyone else's, the expected number left is 50 × 0.1% = **0.05 chunks**.

So the user gets an empty or almost empty result. The model says "I don't know" or, worse, answers from the few pieces left.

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

How the databases handle it:

- **Azure AI Search** lets you choose on the query with `vectorFilterMode`: `preFilter` and `postFilter` (and a stricter post-filter in recent preview APIs). Pre-filtering is the default on current API versions. Check the current docs for the exact values your API version supports. With a very narrow filter, pre-filtering can make HNSW search (the graph index that finds close vectors) slower, because many neighbours are filtered out. The service handles this inside, but a test with your own filters is worth an afternoon.
- **pgvector** applies a `WHERE` clause during an HNSW scan. Before 0.8.0, the scan stopped after `ef_search` candidates, so a narrow filter could return too few rows, which was really post-filtering. **Iterative index scans** (0.8.0 and later, `hnsw.iterative_scan`) keep scanning until enough rows pass. Chapter 6 shows the settings.
- **Azure SQL**'s DiskANN index (v3) added iterative filtering for the same reason.
- **Cosmos DB** applies the `WHERE` clause inside the query. With `tenantId` as partition key, the tenant filter also sends the query to one partition, which is even cheaper. See [Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys).

> **Watch out!** Security filters must **always** be pre-filters, or you must use separate indexes. A post-filtered access check does not leak data by itself, because it still removes forbidden chunks. But empty results push people to "fix" them by raising k or dropping the filter in a backup path. That is how the leaks in Chapter 10 happen. The review found exactly such a backup path in DocuMind's code: "if fewer than 3 results, retry without filters". Shweta had it removed the same day.

The beginner's version of this idea is [Vector search with filters: pre vs post](#azure-semantic-search/h-vector-search-with-filters-pre-vs-post).

> **Boundary check:** pre-filtering guarantees that results pass the filter, not that they are good. With a very narrow filter (one tenant, one document type, one date range), the closest allowed chunk may still be a poor match. HNSW search can also slow down as many neighbours are filtered out. The promise is "allowed", never "relevant". Relevance is still the reranker's job.

**Edge cases and exceptions:**

- **Big tenants hide the bug.** A tenant with 30% of the index loses only part of its results to post-filtering. Its answers look fine, so the bug gets released. Test filters with your smallest tenant.
- **A filter that matches nothing** returns an empty result, which is correct. Do not treat empty as an error and retry without the filter. Treat it as an answer ("no documents in force on that date").
- **Hybrid queries.** The keyword half of a hybrid query applies the filter as a normal filter. If you build the request by hand, make sure both halves have the same security filter.

> **Mini-challenge:** a tenant owns 12,000 of the 40 million chunks, and one code path post-filters a top-50 vector query. How many of that tenant's chunks should you expect back, and what does the user see?

<details><summary>Answer</summary>

12,000 / 40,000,000 is 0.03%. So the expected number left is 50 × 0.0003 = 0.015 chunks: almost always none. The user sees "I don't know" for questions their own documents answer. That is exactly the pressure that tempts someone to add a "retry without filters" backup.

</details>

### The rebuilt ingestion pipeline

**Sunita** looks at the new drawing. "So many boxes for one PDF! Which of them would have saved the lawyer at Halden Freight?"

Rekha points to the chunker. "This one. Now 12.1 and 12.3 belong to one family."

Follow one contract from the top to the bottom:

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

Every arrow uses managed identity (Azure signs in the service, with no password). There are no API keys in the pipeline (see [Chapter 4 of the Security track on managed identity](#sec-managed-identity) for the pattern). Chapter 4 of this track covers parsing. Chapter 6 covers embedding and index settings.

> **Boundary check:** this pipeline fixes how a contract is cut and labelled. It cannot repair a bad parse. If Document Intelligence reads a two-column page in the wrong order, every later step gets the mix-up. Measure parsing separately, as [Chapter 4](#rag-ingestion) does.

### When the question says find every one

Search returns the few best passages. A question like "find **every** contract with no liability limit" needs all of them. These are different jobs.

**The everyday analogy:** a librarian can hand you five good books on a topic. To know every book that lacks an index, someone must check each one once and keep a list.

So pull the key facts out **when you load** each document, and put them in a database table. The table shows made-up rows.

| Contract | Liability cap | Where it says so |
|---|---|---|
| C-101 | 100,000 | Page 7, clause 12.1 |
| C-102 | None | Page 9, clause 11.4 |

Then the question is a database query, which checks every row. The model can explain the result and quote the clause.

Make it trustworthy:

- Keep the exact words, page and position for each fact.
- Allow "not found" and "unclear", and send those to a person.
- Fix the model version and the field rules, and test them on contracts that people labelled.
- Report coverage: "checked 4,000 of 4,000, 12 unclear".

New questions may need new fields, so plan to run extraction again.

**The mistake:** you raise the number of search results to 50 and call it complete. You can't know what was left out.

## Boundaries, trade-offs and anti-patterns

This section says when the clever methods pay off and when a simple cut is enough.

### When to use it

"Just tell me which strategy is the best," says **Vikram**.

"Show me the document first," says Anjali. "And then the question that people ask about it."

- **Structure-aware chunking** whenever the parser gives reliable headings: contracts, policies, manuals, standards, regulations, wiki pages. It is the default, and everything else improves it.
- **Recursive splitting** as the backup inside a too-long section, and as the main method for text with paragraphs but no headings.
- **Parent-child** when answers often need more than the best-matching passage: legal text with exceptions and definitions, procedures with preconditions, policies with scope sections. If your golden set has questions needing several passages, you probably need it.
- **Cross-reference expansion** when documents refer to their own numbers (contracts, regulations, standards). An exact lookup beats similarity for "see clause 12.3".
- **Contextual retrieval** for important documents, where a search miss is expensive and long documents make chunks lose their context. You pay at loading time, once per chunk version, so it suits text that rarely changes.
- **Semantic chunking** for long, unstructured text whose topic changes: transcripts, chat logs, email threads.
- **Rich metadata** always. Tenant, access, version and dates are required in a product with many tenants.

### When NOT to use it

**Divya** has a new customer with 30 short policies. "Which of the seven strategies do they get?"

"None," says Anjali. "All 30 fit in one long prompt. Sometimes the best cut is no cut."

- **Do not use fixed-size chunks on structured documents** because "it's simple". It is simple in the same way that cutting a book with a big blade is simple.
- **Do not use semantic chunking on contracts or policies.** The author's structure is a better edge than a distance limit, and semantic splits change when models change.
- **Do not run contextual retrieval on fast-changing content** (live support articles edited hourly) unless you have calculated the cost of generating it again. Use a context header (title plus section path) instead: most of the gain, no model call.
- **Do not use late chunking with Azure OpenAI embeddings.** It needs a vector per token, which the API does not return. Use it only if you already run your own long-context embedding model.
- **Do not chunk at all** if documents are short and few. A tenant with 30 two-page policies fits in one long prompt. Chapter 2 covers when that is better than search.
- **Do not add overlap between sections in structure-aware chunks.** Clause edges are real edges, and overlap there only makes near-copies. Use it only where you had to split inside a section.

### Hard boundaries and failure modes

- **Similarity cannot see logic.** "Except", "subject to", "notwithstanding" and "as defined in" create links that no embedding detects. For example, clause 12.3 came 63rd for the lawyer's question. Only bigger search units or clear links handle them.
- **Embedding input limits cut text silently.** Send a 900-token chunk to a model with a 512-token text limit, and the end is ignored with no error. Check chunk token counts against the model's limit in the pipeline.
- **Parent-child uses many more prompt tokens.** A 300-token match becomes a 1,500-token parent. Budget for it, remove duplicate parents and limit the total.
- **Context notes can be wrong.** A model-written note is a summary, and summaries can mislabel ("this clause is about indemnities" when it is about insurance). Keep the note out of the answering prompt, generate it again when the document changes, and check samples.
- **Metadata gets old.** Access groups and dates on chunks are copies. Changing them means updating every chunk. If the update job fails halfway, a document is only partly restricted. Make the job safe to repeat and alert on partial updates.
- **Post-filtering leaves few results**, and the "fix" (raise k, drop the filter) is how leaks happen.
- **Changing the chunker means embedding everything again.** New edges make new texts, which need new vectors. At DocuMind's scale, that is a planned move to a new index, the subject of Chapter 6.

> **How to choose:**
>
> - cut along the document's own structure;
> - split further only inside sections that are too long;
> - match on the small piece and answer with its parent;
> - follow clear cross-references by key;
> - add a context header to every chunk, and a generated context where misses are expensive;
> - copy tenant, access, version and dates onto every chunk so the query can pre-filter on them.

> **Mini-challenge:** Pankaj's team wants the support knowledge base, 4,000 product articles edited several times a day, to get the same treatment as contracts, including generated context notes. Which parts do you give them, and which do you hold back?

<details><summary>Answer</summary>

Give them these:

- chunking by the articles' headings;
- parent-child (procedure steps as children, the whole procedure as parent);
- the free context header (title and section path);
- full metadata with pre-filters.

Hold back generated context notes. With hourly edits, every change means new notes for every chunk of that article, and the header gets most of the gain for free. Look again if the golden set shows misses that the header does not fix.

</details>

## Architecture decision matrix

Find your own document in the first column, and read only that row. For example, **Pankaj** has chat logs. So the text is cut recursively, refined by meaning, and the model gets the whole ticket.

**Chunking strategy by content type**

| Content | Primary strategy | Refinement | Parent unit | Context |
|---|---|---|---|---|
| Contracts and amendments | Clause headings | Recursive inside long clauses | Clause group | Generated context + header; crossRefs |
| Policies and standards | Markdown headings | Recursive | Top-level section | Header; generated context for key policies |
| Product manuals | Headings; procedures whole | Recursive | Chapter section | Header |
| Tables and price lists | One table or row group, header repeated | — | Table + caption + the paragraph before | Header |
| Support transcripts, chat logs | Recursive | Semantic | Whole ticket | Header (ticket title, product) |
| Scanned forms | Layout areas / key-value pairs | — | Whole form | Header (form type) |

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

Shweta has one question for every row: "When a customer wants a document erased, in how many places must we look?"

| Option | Pros | Cons | DocuMind |
|---|---|---|---|
| Same AI Search index, no vector | One service, one access model, one erasure path, fast key lookup | Parents count towards index size and field limits | **Chosen** |
| Separate AI Search index | Clean separation | Two indexes to keep in step; access lists twice | No |
| Azure Cosmos DB | Cheap single reads by key, flexible schema | Second store, second access check, second erasure path | Considered |
| Blob Storage | Cheapest | Slow, no filtering, access only per container | No |

**Filter placement**

| Filter | Placement | Why |
|---|---|---|
| Tenant | Pre-filter in every query, or a separate index per tenant | Separation; post-filter leaves few results and tempts backups |
| ACL groups / native document ACL | Pre-filter (or native permission filtering with the user's token) | Security; Chapter 10 |
| Effective date | Pre-filter | Old versions push out current ones |
| docType, language | Pre-filter when the user or router chooses a scope | Accuracy |
| Relevance thresholds | After reranking | It is a score, not a filter |

> **Mini-challenge:** a new tenant uploads 30 two-page HR policies and expects 200 questions a day. Which row of the strategy table do you start from, and is there a reason not to chunk at all?

<details><summary>Answer</summary>

There is a strong reason not to chunk. 30 two-page policies fit easily in one long prompt, and with a fixed layout most of it is cached ([Chapter 2](#rag-vs-long-context) compares this). If you do index them, start with structure (Markdown headings), a context header and the full metadata set.

Start dates and access lists matter for HR policies even at small scale.

</details>

## Python, C# and Azure implementation

The code splits documents, adds labels, searches with filters and measures the result.

You'll read the core of DocuMind's rebuilt chunking path. It uses managed identity everywhere: `DefaultAzureCredential` on a developer machine, and `ManagedIdentityCredential` with a user-assigned identity in production. The model deployment names are placeholders; say which model family you deploy.

### 1. Python: the fixed and recursive splitters behind the outputs above

These are small on purpose, so you can see how they work. They made the chunk lists in "Under the hood". In production, measure in tokens, not characters (the `tiktoken` `o200k_base` encoding is a fair estimate for current OpenAI models).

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

This takes the Markdown from the layout step, cuts at headings, builds parents and children, finds cross-references and adds the metadata. It is simplified (no table handling, no merging of tiny siblings), but it has the production shape.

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

`recursive_chunks(body, CHILD_MAX * 4)` assumes about four characters per token, which works for English. For other languages, split on tokens directly.

### 3. Python: contextual prefixes with a cached document prompt

The document goes first and is the same for every chunk, so the service can cache it. The chunk goes last. For example, with one time stamp at the top, **Manoj** would pay the full price 300 times for one contract. This uses the v1 endpoint with the plain `OpenAI` client, an Entra token provider and the Responses API.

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

- Send the first chunk of a document alone, then the rest, so the cache is ready. Sending all 300 chunk calls at once pays for 300 uncached starts.
- Log `cached_tokens`. If it is zero after the first call for a document, something in your start changes (a time stamp, a request ID, spaces).
- On GPT-5.6 and later, you can use explicit cache breakpoints and a cache TTL (time to live). Cache writes are reported in `cache_write_tokens` and can be billed. Field names and places: shape only — check the current docs.
- The `reasoning` and `prompt_cache_key` settings depend on the model. Some models reject settings they do not support. Check the model's page.

### 4. The `contracts-v2` index schema (REST)

This is the index definition, sent with `PUT https://srch-documind-prod.search.windows.net/indexes/contracts-v2?api-version=2026-10-01`. Chapter 6 explains the vector settings (dimensions, HNSW, compression). This chapter is about the metadata fields. Read each one as the answer to a question that somebody really asked. For example, `effectiveTo` is here because of the policy with two deadlines.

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

- **`aclGroupIds` is filterable but not retrievable.** The app filters on it but never returns it to clients. With native document-level access lists (GA in `2026-10-01`), the field also has a permission-filter mark for `groupIds`, and the index turns permission filtering on. The exact property names are shape only — check the current docs before you depend on them.
- **One content field per analyzer language.** BM25 needs a language-aware analyzer to reduce words to their base form (stemming). DocuMind writes each chunk's text into the field for its language (`content`, `contentDe`, and so on for its six languages) and searches the right field using `language`. Only two are shown here.
- **The vector field is not retrievable or stored.** You never need the raw vector in a result, so `stored: false` drops that copy and saves space. (Rescoring keeps its own originals; see Chapter 6.)
- **`embeddingModel` on every chunk** protects against the month-5 incident in Chapter 6.
- **Parents** are documents with `chunkKind = parent` and no `contentVector` value. Vector queries never match them, but keyword queries do unless filtered. So DocuMind adds `chunkKind eq 'child'` to search queries and fetches parents by key.

You could use **integrated vectorization** (the search service chunks and embeds for you) instead of pushing from your own code. Then the Document Layout skill can output Markdown sections, and **index projections** turn each section into a chunk document with parent fields copied onto it.

That is a good choice for simple document sets. DocuMind pushes from its own code, because cross-references, context notes and version replacement do not fit the skillset model. The beginner's comparison is [Step 6: filling the index, two ways](#azure-rag-search/h-step-6-filling-the-index-two-ways).

### 5. Python: upload, then query with pre-filters and parent expansion

Watch where the filter stands: inside the search, not after it. The parents come later, by a key that only an allowed chunk can give us.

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

Cross-reference expansion runs after this. Collect `crossRefs` from the matched children. Drop the ones already inside a returned parent.

Look up the rest with a filter on `clauseNumber`, the same `docId` and `versionId`, and the same security filter. Never fetch a referenced clause without the tenant and access filter. A key lookup is still a read.

> **Watch out!** `get_document` by key skips the query filter. It is safe here only because the parent key came from a child that had passed the tenant and access filter. Also, parents have the same `tenantId` and `aclGroupIds`. If you ever fetch by a key from the user or the model, use a filter instead.

### 6. C#: the same query with Azure.Search.Documents (.NET 10)

`SearchFilter.Create` formats and escapes values safely, which is better than joining strings for OData.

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

When a new version becomes active, every chunk of the previous version gets new `effectiveTo` and `isLatest` values. `MergeDocumentsAsync` changes only the fields you send.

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

The loop runs the query again instead of paging, because each update removes those chunks from the filter's results. Index updates are nearly real time, not instant. So in production DocuMind waits a short time between rounds, limits the number of rounds, and alerts if chunks remain.

### 8. C#: a clause-aware splitter

This is the heading walk from section 2, for .NET loading, without the token logic:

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

Every chunking change runs on Rekha's golden set before release. The check is small. Recall@5 asks: did all needed clauses reach the model? MRR asks: how high was the first needed clause? Full evaluation pipelines are in the [LLMOps and AI Evaluation track](#llmops-story). This is just enough to choose a chunking method.

```python
def recall_at_k(returned_clauses: list[set[str]], required: list[set[str]], k: int = 5) -> float:
    """Fraction of questions whose required clauses ALL appear in the top-k returned parents."""
    hits = sum(1 for got, need in zip(returned_clauses, required) if need <= got)
    return hits / len(required)

def mrr(first_hit_ranks: list[int | None]) -> float:
    return sum(1 / r for r in first_hit_ranks if r) / len(first_hit_ranks)
```

Note that "returned clauses" counts every clause inside a returned parent and every followed cross-reference. That is intended: the measure shows what the **model** sees, not what **search** matched.

DocuMind's results on the 240-question golden set (illustrative):

| Configuration | Recall@5 | Recall@5, two-clause questions | MRR |
|---|---|---|---|
| Prototype: 1,000 characters, no overlap | 0.61 | 0.38 | 0.52 |
| Recursive, 400 tokens, 15% overlap | 0.68 | 0.44 | 0.58 |
| Clause headings + contextual header | 0.74 | 0.51 | 0.66 |
| + parent-child | 0.84 | 0.79 | 0.70 |
| + cross-reference expansion | 0.88 | 0.86 | 0.70 |
| + contextual retrieval prefixes | **0.92** | **0.89** | **0.78** |

For two-clause questions, parent-child gave the biggest jump. For MRR, context notes gave the biggest jump, because they move exception clauses up the ranking.

### Production checklist

Shweta reads only one line of this list aloud: "There is no code path that retries without filters." Start with that one. The other points protect the quality of an answer. This one protects a customer's secrets.

- [ ] Chunk edges follow the document's structure (headings, clause numbers). Character or token limits apply only inside too-long sections.
- [ ] Chunk sizes are measured in **tokens**, and every chunk is checked against the embedding model's input limit before embedding.
- [ ] Small leftover chunks (titles, lone headings) are merged or turned into metadata.
- [ ] Tables are chunked whole, or by row group with the header row repeated in every piece.
- [ ] Parent-child is used where answers cross passages. Duplicate parents are removed and total context is limited.
- [ ] Clear cross-references ("clause 12.3") are found during loading and fetched by key at question time, with the same security filter.
- [ ] Every chunk has a context header (title and section path). Important documents also have a generated context note, stored in its own field and kept out of the answering prompt.
- [ ] Context generation uses a cache-friendly prompt (document first, chunk last) and logs `cached_tokens`.
- [ ] Every chunk has `tenantId`, `aclGroupIds` (or native ACL fields), `docId`, `versionId`, `version`, `effectiveFrom`, `effectiveTo`, `isLatest`, `sourceUrl`, `page`, `sectionPath`, `language`, `docType` and `embeddingModel`.
- [ ] Chunk IDs are predictable; loading a version again overwrites and does not duplicate.
- [ ] The upload API requires `effectiveFrom` for versioned document types. Bulk imports have an extraction step that a person confirms.
- [ ] A supersession job sets `effectiveTo` and `isLatest` on the previous version, and alerts if it cannot finish.
- [ ] Every search query pre-filters on tenant, access and start date. There is **no** code path that retries without filters.
- [ ] GDPR erasure deletes by `docId` across all versions, parents and children, and is tested.
- [ ] A golden set with multi-passage questions runs on every chunking change. Recall@5 and MRR are recorded and compared with the last release.
- [ ] A change of chunker is handled as a re-embedding move (Chapter 6), never as an in-place edit.

## War stories

These stories show how small choices in cutting and labelling cause real trouble.

> [!WARNING]
> Updating access labels touches many chunks and can stop halfway. Retry safely, then count the chunks to check.

> **War story:** *The price list with no prices.* A distributor's support bot said "the trade price is £4.20" for the wrong product about one time in five. Its chunker split a 300-row price table every 40 rows, and only the first chunk had the header row ("Product code, Description, Trade price, RRP"). The other seven chunks were columns of codes and numbers with no names. Embeddings of rows without headers all look alike, so search returned whichever was closest by chance. **Lesson:** a table is one unit. Keep it whole if it fits. Otherwise split into row groups, repeat the header in every piece, and use the table's caption as a context header.

> **War story:** *The access update that stopped halfway.* A firm limited a board pack to a smaller group. The sync job updated chunks in batches, hit a rate-limit error on batch 14 of 30, and stopped with no retry and no alert. For four days, a question matching the early pages was correctly refused. A question matching the later pages was answered for anyone in the old, larger group. **Lesson:** a metadata change touches many chunks with no all-or-nothing guarantee. Make the job safe to repeat, retry with waits, then count chunks per `docId` per access value to check, and alert on any mismatch.

> **War story:** *The context that became a clause.* A team used contextual retrieval and, to "help the model", also put the generated context into the answering prompt. For a contract made from a template, the context model had read the sample company names on the cover and written them into every note. The answering model then named the sample company as a party in a client's real contract. **Lesson:** generated context helps search; it is not evidence. Keep it out of the answer, or mark it clearly as machine-written and never cite it. Pass known facts (parties, version, dates) from metadata, not from the model's reading of the cover page.

## Interview corner

These questions test how you choose a strategy. Say what the documents look like first.

The [Tier 1 interview bank](#rag-interview-tier1) (chunking basics) and the [Tier 2 interview bank](#rag-interview-tier2) (parent-child chunking and metadata) have longer versions of these questions, with follow-ups.

**Q1. How do you choose a chunk size?**

I do not start with a size. I start with edges: I cut along the document's structure (headings, clauses, procedures). I split further only inside sections over a limit, measured in tokens and well below the embedding model's input limit.

Then I separate the chunk's two jobs. I match on small children (200–400 tokens, one topic each, sharp vectors) and give the model their parents (up to about 1,500 tokens). Last, I compare two or three sizes on a golden set of real questions, including ones needing several passages, using recall@5 and MRR.

**Q2. A legal answer cited the right clause but ignored its exception in another clause. What went wrong and how do you fix it?**

It is a loading failure, not a prompt failure. The chunker put the rule and its exception in different chunks, and the exception's embedding did not look like the question, so search missed it. Telling the model to "look for exceptions" cannot help, because it never saw the exception. Fixes, in order:

1. chunk by clause edges;
2. parent-child retrieval, so a matched clause brings its whole clause group;
3. find cross-references, so "except as provided in 12.3" fetches 12.3 by key;
4. add context notes, so the exception clause's vector says what it changes.

Then prove it with a golden set that has two-clause questions.

**Q3. What metadata do you put on chunks in a multi-tenant RAG system, and why denormalise it?**

For ownership and versions: tenant, access groups, a fixed document ID, version ID and label, dates and an is-latest flag. For place and links: source URL, page, section path, clause number and cross-references. Also language, document type, content hash and embedding model.

Each one serves a filter, a citation, a history link or an erasure. I copy them onto every chunk because the search engine cannot join records: a filter runs inside the vector query only if the field is on the chunk.

The cost is that changing access means updating every chunk of that document. So that job must be safe to repeat and monitored.

**Q4. Pre-filter or post-filter?**

Pre-filter for any narrow condition, and always for tenant, access and start date. Post-filtering finds the top k across the whole index and then removes what does not match. A tenant holding 0.1% of a 40-million-chunk index can expect about 0.05 of 50 results to remain.

The answer gets nothing to work with, and the usual "fix" (raise k or retry without the filter) is how leaks between tenants happen. In Azure AI Search I set `vectorFilterMode` to pre-filter. In pgvector I use iterative index scans from 0.8.0.

In Cosmos DB I partition by tenant, so the filter also routes the query.

**Q5. When would you use contextual retrieval, and what does it cost?**

Use it when misses are expensive and chunks lose meaning on their own: contracts, policies, long technical documents. It adds 50–100 tokens of model-written context to each chunk before embedding and BM25 indexing. The published results showed 35%, 49% and 67% fewer top-20 failures as contextual embeddings, contextual BM25 and reranking were added.

The cost is one small-model call per chunk per version. Prompt caching makes it affordable if the whole document is first and the chunk last. I store the context separately, keep it out of the answering prompt, and use a free context header (title and section path) everywhere else.

## Check your understanding

1. Why couldn't a prompt instruction such as "always look for exceptions" have fixed the Halden Freight answer?

<details><summary>Answer</summary>

The model never received clause 12.3. A prompt can only change how the model uses the text it has. The failure happened during loading, when the exception went into a chunk that did not rank.

</details>

2. What happens if you send a 900-token chunk to an embedding model with a 512-token text limit?

<details><summary>Answer</summary>

The end is ignored with no error. The vector describes only the first part, so anything at the end, often the exception or condition, cannot be found. Check token counts before embedding.

</details>

3. Header chunking or semantic chunking for a library of support-call transcripts?

<details><summary>Answer</summary>

Transcripts have no reliable headings. So use recursive splitting with semantic refinement, inside a parent that is the whole ticket. Header chunking needs a structure that is not there.

</details>

4. A policy has `isLatest = true` but isn't in force yet. Which filter keeps it out of answers?

<details><summary>Answer</summary>

The date range: `effectiveFrom le` now and `effectiveTo gt` now. `isLatest` only says it is the newest version held.

</details>

5. Why is "if fewer than 3 results, retry without filters" dangerous even though the first query was correctly filtered?

<details><summary>Answer</summary>

The retry removes the tenant and access filters, so it can return another tenant's chunks or a restricted document's chunks. An empty result is an answer, not an error.

</details>

6. Parents stored in the same AI Search index or in Cosmos DB?

<details><summary>Answer</summary>

DocuMind chose the same index, without vectors: one access model, one erasure path and fast key lookups. Cosmos DB works, but it is a second store to secure, erase and keep in step.

</details>

## Key takeaways

1. **Chunking decides what a "fact" is.** Neither search nor the model can join back what you cut apart.
2. **Structure first, then size.** Cut along headings and clauses; split by tokens only inside too-long sections.
3. **Match small, answer big.** Parent-child retrieval separates the search key from the evidence, and fixes most "the answer was split" failures.
4. **Follow clear references by key.** Similarity cannot see "except as provided in 12.3"; a lookup can.
5. **Give chunks their context.** Always a title-and-section header. A generated context note where misses are costly (35%, 49% and 67% fewer failures in the published results). Late chunking only if you run your own embeddings.
6. **Versions and start dates are inputs to search.** Without them, old and new policies compete and the model mixes them.
7. **Copy metadata onto every chunk and pre-filter on it.** Post-filtering leaves few results and invites unsafe backups.
8. **Measure what the model sees.** Measure recall@5 over the clauses that really reach the prompt, on a golden set with multi-passage questions, at every chunking change.

## Next steps

- [Chapter 6 · Embeddings and vector index internals](#rag-embeddings-indexes)
- [Chapter 7 · Hybrid search, query transformation and reranking](#rag-hybrid-rerank)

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
