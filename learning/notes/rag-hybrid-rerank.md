---
title: Chapter 7 · Hybrid search, query transformation and reranking
track: RAG and LLM Applications
date: 2026-12-02
summary: Why pure vector search missed the error code ERR-9042B, how BM25 scores words with IDF and TF saturation, how reciprocal rank fusion with k = 60 merges keyword and vector results, when query rewriting, multi-query, HyDE and step-back prompting help, how a two-stage retriever (top 50 candidates, then the semantic ranker or Cohere Rerank v4.0, then the top 5) fits a latency budget, and how to prove the gain with recall@k and MRR on a small golden set.
---

## In short

Vector search finds text that **means** the same thing as the question. Keyword search finds text that **says** the same thing. Most production questions need both, and some (error codes, SKUs, clause numbers, acronyms) need the second far more than the first.

This chapter fixes DocuMind's month-6 crisis, where the support bot couldn't find the one article about `ERR-9042B`. The fix comes in four layers, cheapest first:

1. **Make the keyword side work.** Index codes as whole tokens, so BM25 can match `ERR-9042B` exactly and reward it for being rare.
2. **Run keyword and vector search together and fuse the lists** with reciprocal rank fusion (RRF). Each list contributes `1 / (k + rank)` per document, with **k = 60** (Cormack, Clarke and Büttcher, SIGIR 2009). Azure AI Search does this for you in a hybrid query.
3. **Transform the query when the user's words are the problem.** Use rewriting, multi-query expansion, HyDE or step-back prompting, each only where it earns its latency.
4. **Rerank a wide candidate set with a slower, smarter model.** Take the top 50, rescore them with the semantic ranker (scores 0–4) or Cohere Rerank v4.0, and send the top 5 to the LLM.

Then you **measure** it, because every one of these layers can make things worse. A 60-question golden set, recall@5, recall@50 and MRR are enough to make design decisions. The full evaluation discipline is covered in the [LLMOps and AI Evaluation track](#llmops-story).

Key facts to anchor on (as of December 2026):

- Azure AI Search is now branded **Foundry IQ (Azure AI Search)**. The current GA REST API is `2026-10-01`.
- RRF runs whenever more than one query executes (text plus vector, or several vector fields). Its constant is **k = 60**, which is separate from the vector query's `k`.
- The **semantic ranker** reranks only the **top 50** results and returns `@search.rerankerScore` from **0 to 4**. Its query rewrite feature (up to 10 variants) is still **preview**.
- **Cohere Rerank v4.0** (`-pro` and `-fast`) is GA and sold by Azure in Foundry. v5 is preview.

> 🔗 **Deep dive:** if BM25, HNSW, hybrid search or the semantic ranker are new to you, read [Semantic search and vector stores](#azure-semantic-search) in the Azure AI Playbook first. It's the beginner's on-ramp; this chapter is the engineering depth. The pattern catalogue for query transformation lives in [Part 1: Fix the question before you search](#azure-rag-patterns/h-part-1-fix-the-question-before-you-search-pre-retrieval).

## The production AI failure

### Month 6, Monday 08:40: the code nobody could find

DocuMind's support bot has been live since month 2. **Satish Limaye**'s support agents use it on every ticket. It answers well on questions like "how do I share a folder with an external user?", and his team trusts it.

On Monday morning, a desktop client update goes out to one of DocuMind's largest customers. By 08:40 the first ticket arrives: "Sync stopped, error ERR-9042B after the 4.2 update." A support agent pastes the message into the bot. The bot answers confidently. It explains general sync troubleshooting and ends with: "If the problem persists, uninstall and reinstall the client."

There is an article about exactly this error. It's `KB-1187`, written by a senior engineer two weeks earlier, and its first line is in bold: **do not reinstall; reinstalling deletes unsynced offline drafts. Clear the token cache instead.**

The bot never retrieved `KB-1187`. By 15:00, 37 tickets have followed the bot's advice, and 11 customers have lost offline drafts.

At 15:20 Satish pauses the bot for sync questions and walks over to Gitanjali's desk with two windows open side by side. On the left, the bot's answer, neatly cited to three real articles. On the right, `KB-1187`, bold warning first. "Every citation checks out," he says. "It just never opened the one page that mattered." One of the 11 customers had written a week of field reports offline on a laptop, on trains, and now has nothing to show for it.

### Tuesday: the room

**Anand Deshmukh** pulls the team together. **Gitanjali Sathe**, who owns search, has already reproduced it:

- The query "ERR-9042B sync fails after 4.2 update" returns five chunks about sync failures in general. `KB-1187` is ranked **9th** in the vector results. The prompt only takes the top 5.
- The query "ERR-9042B" on its own returns `KB-1186`, the article about `ERR-9042A`, a licensing error, in first place.

Nobody blames **Nilesh Bapat**, whose original pipeline used a single vector index. As Anand says before anyone else can: "We built a semantic search engine and asked it a lexical question. The system allowed it."

Gitanjali has a list of other failures that support, legal and product have reported but nobody had linked together:

- **Mrunal Ghate** asked the contract bot about "clause 14.2(b)" of a master agreement. It returned 14.3 and 12.4(b), which are about similar topics.
- **Sushma Karve**'s team asked about the SKU `DM-PRO-4410` and got the manual for `DM-PRO-4401`.
- Questions with acronyms such as "DPA", "SCCs" and "RPO" returned vague, general chunks.
- Questions in German about an English policy found nothing useful.

```mermaid
timeline
  title Month 6, the ERR-9042B incident
  section Monday
    08.40 : First ticket mentions ERR-9042B after the 4.2 update
    08.45 : The bot advises reinstalling the client
    11.30 : Ten tickets, all with the same bot answer
    15.00 : 37 tickets and 11 customers with lost offline drafts
    15.20 : Satish pauses the bot for sync questions
  section Tuesday
    09.00 : Gitanjali reproduces it, KB-1187 is ranked 9th
    10.30 : Root cause, vector-only retrieval and top-5 cut-off
    14.00 : Plan agreed, hybrid search, code analyzer and a reranker
  section Week 2
    Friday : Golden set of 60 queries built from real tickets
  section Week 3
    Thursday : Hybrid plus semantic ranker ships behind a flag
```

*The bot didn't hallucinate. It answered faithfully from the wrong five chunks.*

That last point matters. Every guardrail DocuMind added in [Chapter 3](#rag-context-engineering) was working. The model cited its sources, and the sources were real. The failure happened earlier, at **retrieval**, and no amount of prompt engineering can fix a document that never reached the prompt.

### The failure taxonomy

Gitanjali sorts the reported failures into groups. Each one points at a different fix:

```mermaid
mindmap
  root((Month 6 misses))
    Exact identifiers
      Error codes like ERR-9042B
      SKUs like DM-PRO-4410
      Clause numbers like 14.2 b
    Short and rare terms
      Acronyms DPA SCC RPO
      Product code names
    Vocabulary mismatch
      User says crash, article says fault
      German query, English policy
    Ranking depth
      Right chunk at rank 9
      Prompt takes only 5
    Near-duplicates
      ERR-9042A beats ERR-9042B
      Old policy beats new policy
```

*Five kinds of miss. Hybrid search fixes the first two, query transformation the third, and reranking the fourth and fifth.*

> **Mini-challenge:** three new reports arrive on Wednesday. Put each in its branch of the mind map. (1) "Asked about SSO, got nothing useful", though the article is titled "Single sign-on setup". (2) "Asked about firmware `DM-PRO-4410`, got the 4401 manual." (3) "The right article was there, at rank 7."

<details><summary>Answer</summary>

(1) **Short and rare terms**: an acronym the article never writes. Glossary expansion on the query plus hybrid search. (2) **Exact identifiers**: an identifier field with an analyzer that keeps SKUs whole, then the reranker. (3) **Ranking depth**: recall is fine, precision isn't, so it's the reranker's job. Three reports, three different fixes, which is why Gitanjali sorts before she builds.

</details>

## Under the hood

### Two kinds of search, two kinds of memory

Picture two librarians.

The first has read every book and remembers what each one is **about**. Ask her for "something on why sync breaks after updates" and she'll bring you the right shelf, even if no book uses those words. But ask her for "the leaflet with code ERR-9042B on it" and she'll hand you the leaflet about sync errors that she remembers best. She stores the gist, not the exact characters.

The second librarian has a card index. Every word in every book has a card listing where it appears. He doesn't understand meaning at all. Ask him about "why sync breaks" and he'll find every page with "sync" and "breaks", including a page about a broken sync cable. But ask him for `ERR-9042B` and he'll find the one page that has it, in a second, and tell you it's rare enough to matter.

The first librarian is **dense vector search**. The second is **sparse keyword search**, which in Azure AI Search, Elasticsearch, OpenSearch and Lucene means **BM25**. The rest of this chapter is about getting both librarians to work on every question, and then asking a third, slower expert to check their picks.

**In plain English:** there are two ways to decide that a passage matches a question. One compares **meanings**, so different words can still match. The other compares **words**, so the exact string has to appear. Each is blind exactly where the other sees.

Where the analogy breaks: real librarians can talk to each other ("you take the codes, I'll take the vague ones"). The two retrievers never confer. Each produces its own ranked list, and the only conversation they have is the fusion step later in this chapter, held entirely in ranks.

**A real-life worked example.** Four questions from DocuMind's month-6 logs, and which librarian finds the right chunk in the top 5 (from Gitanjali's reproduction; illustrative):

| Question | Vector librarian | Keyword librarian | Why |
|---|---|---|---|
| "ERR-9042B sync fails after 4.2 update" | No (rank 9) | Yes (rank 1) | One rare code decides it |
| "Why does my laptop stop syncing after updates?" | Yes | No | The article says "client" and "upgrade", never "laptop" or "updates" |
| "DM-PRO-4410 firmware notes" | No (4401 wins) | Yes, with the right analyzer | Near-identical codes look alike as vectors |
| German question, English policy | Yes, with multilingual embeddings | No | No shared words at all |

> **Boundary check:** "meaning versus words" is a useful split, not a law. Vectors do carry some exact-term signal, and BM25 with stemming catches some variation. What the split predicts reliably is the **failure** pattern: vector search fails on rare identifiers, keyword search fails on paraphrase and other languages.

**Edge cases and exceptions:**

- **Famous identifiers embed fine.** "HTTP 404" or "ISO 27001" appeared millions of times in training text, so their vectors carry meaning. It's **your** codes, invented last quarter, that vectors can't place.
- **Very short queries** ("VPN") are hard for both: the keyword side matches thousands of chunks, the vector side averages several meanings. Expansion helps more than either retriever.

### How BM25 works

BM25 ("Best Matching 25", from the Okapi research system in the 1990s) scores a document for a query by adding up a score for each query term. Each term's score has two parts:

- **IDF (inverse document frequency):** how rare the term is across the whole index. Rare terms carry more information.
- **TF with saturation:** how often the term appears in this document, with diminishing returns, adjusted for document length.

**In plain English:** BM25 gives a passage points for every query word it contains. Rare words are worth a lot, common words almost nothing, and saying a word ten times earns only a little more than saying it twice.

**The everyday analogy:** finding someone in a phone book. "Smith" narrows nothing down: there are pages of them. "Wojciechowska" narrows it to one line. A rare surname is **evidence**; a common one is noise. That's IDF. Where the analogy breaks: a phone book has one entry per person, but a chunk can repeat a word to look more relevant, which is why BM25 also needs the saturation half.

The standard form is:

```text
score(D, Q) = sum over terms q in Q of
              IDF(q) * TF(q, D)

TF(q, D) = f(q, D) * (k1 + 1)
           / ( f(q, D) + k1 * (1 - b + b * |D| / avgdl) )

IDF(q) = ln( 1 + (N - n(q) + 0.5) / (n(q) + 0.5) )

N       = number of documents (chunks) in the index
n(q)    = number of chunks that contain q
f(q, D) = how many times q appears in chunk D
|D|     = length of D in tokens
avgdl   = average chunk length
k1      = saturation constant (commonly 1.2)
b       = length normalisation (commonly 0.75)
```

Azure AI Search uses BM25 for full-text relevance, and the commonly used defaults are k1 = 1.2 and b = 0.75. You can tune both per index through the similarity setting; the exact property names and allowed ranges are in the docs, so check the current docs before you change them.

#### IDF: why a rare term wins

Take the `support-kb` index with **200,000 chunks**. Here are illustrative document frequencies for the words in Satish's query, after the analyzer has split the text into tokens (more on that in a moment):

| Token | Chunks containing it, n | IDF = ln(1 + (N − n + 0.5)/(n + 0.5)) |
|---|---|---|
| `error` | 60,000 | 1.204 |
| `err` | 41,000 | 1.585 |
| `update` | 30,000 | 1.897 |
| `sync` | 18,000 | 2.408 |
| `fails` | 9,000 | 3.101 |
| `9042b` | 12 | **9.680** |

*N = 200,000. Counts are illustrative; the arithmetic is exact.*

A token that appears in 12 chunks out of 200,000 is worth eight times as much as "error". That's the whole reason keyword search finds codes: **rarity is evidence**. A dense embedding has no equivalent of this table.

#### TF saturation: why ten mentions aren't ten times better

The second factor stops a chunk that repeats a word from running away with the score. With k1 = 1.2 and a chunk of average length, the TF factor `f × 2.2 / (f + 1.2)` grows like this:

| Times the term appears, f | TF factor, average length | TF factor, chunk twice average length | TF factor, chunk half average length |
|---|---|---|---|
| 1 | 1.000 | 0.710 | 1.257 |
| 2 | 1.375 | 1.073 | 1.600 |
| 3 | 1.571 | 1.294 | 1.760 |
| 5 | 1.774 | 1.549 | 1.913 |
| 10 | 1.964 | 1.818 | 2.047 |
| 20 | 2.075 | 1.991 | 2.120 |

*The factor can never exceed k1 + 1 = 2.2. Long chunks need more mentions to score the same, which is what b = 0.75 does.*

The analogy is a job interview. The first time a candidate mentions Kubernetes, you learn a lot. The tenth time, you learn almost nothing new. BM25 bakes that intuition into arithmetic.

#### The worked example

Query: "ERR-9042B sync fails". Assume the analyzer produces the tokens `err`, `9042b`, `sync` and `fails`. Two chunks, both of average length:

- **Chunk A** (`KB-1187`, the right answer) contains `err` twice, `9042b` twice, `sync` once and `fails` zero times.
- **Chunk B** (`KB-0420`, a general sync article) contains `sync` three times and `fails` twice, and no error code.

| Token | IDF | Chunk A: f, TF factor, contribution | Chunk B: f, TF factor, contribution |
|---|---|---|---|
| `err` | 1.585 | 2, 1.375, **2.179** | 0, 0, 0 |
| `9042b` | 9.680 | 2, 1.375, **13.310** | 0, 0, 0 |
| `sync` | 2.408 | 1, 1.000, **2.408** | 3, 1.571, **3.783** |
| `fails` | 3.101 | 0, 0, 0 | 2, 1.375, **4.264** |
| **Total** | | **17.897** | **8.047** |

*Chunk A wins by more than double, almost entirely on one rare token. This is exactly what the vector index couldn't do.*

> **Aha!** BM25's scores aren't on a fixed scale. 17.9 means nothing on its own; it only means "more than 8.0 for this query". That's why you can't simply add BM25 scores to cosine similarities, and why fusion works on **ranks** instead.

> **Boundary check:** BM25 only counts words that are **literally there**, after the analyzer has had its say. It knows nothing of synonyms, paraphrase or other languages, and IDF is only as good as the corpus statistics behind it. Change the corpus a lot (a bulk upload of release notes) and the same query can rank differently tomorrow without any code change.

**Edge cases and exceptions:**

- **Statistics per shard.** On a multi-partition index, Azure AI Search computes term statistics per shard by default, so the same chunk can score slightly differently depending on where it lives. A query option to use global statistics exists (`scoringStatistics`); check the current docs before relying on it, and expect it to cost a little latency.
- **Duplicated chunks dilute IDF.** If one release note was indexed 500 times through a re-upload bug, `9042b` now appears in 512 chunks, its IDF falls from 9.68 to about 5.97, and a code that used to decide the ranking merely helps. Deduplicate at ingestion.
- **Chunks that are lists of codes.** `KB-3301`, the list of all error codes, contains `9042b` once in a short chunk, so it scores well while explaining nothing. That's exactly why chunk E sits at BM25 rank 3 in the fusion table below, and why a reranker follows.

> **Mini-challenge:** a user types only "sync fails". Using the IDF table, which chunk wins, A or B, and why?

<details><summary>Answer</summary>

Chunk B. Without the code, A scores only `sync` (2.408) and nothing for `fails`, while B scores 3.783 + 4.264 = 8.047. BM25 has no idea that A is "about" sync failures in a deeper sense; it counts what's written. The question has become a meaning question, and that's the vector librarian's job.

</details>

#### Analyzers decide what a "term" is

The worked example assumed tokens `err` and `9042b`. That assumption is where many teams go wrong. Before BM25 sees any text, an **analyzer** splits it into tokens and normalises them. A standard Lucene-style analyzer splits on hyphens and punctuation and lower-cases everything, so:

- `ERR-9042B` becomes `err` and `9042b`.
- `DM-PRO-4410` becomes `dm`, `pro` and `4410`.
- `14.2(b)` may become `14.2` and `b`, depending on the tokenizer's rules for dots and brackets.

```mermaid
flowchart LR
  Raw["Chunk text<br/>Error ERR-9042B after 4.2"] --> Std["Standard analyzer"]
  Raw --> Kw["Code field with<br/>keyword or pattern analyzer"]
  Std --> T1["Tokens: error, err,<br/>9042b, after, 4.2"]
  Kw --> T2["Token: ERR-9042B"]
  T1 --> Risk["Partial matches score too,<br/>ERR-9042A shares err"]
  T2 --> Exact["Exact match only,<br/>very high IDF"]
```

*The same text indexed twice: once for natural-language matching and once as whole identifiers.*

Splitting is mostly fine for ranking, because `9042b` is still rare. But it has two side effects. First, `ERR-9042A` shares the token `err` and a near-identical structure, so it scores too. Second, a phrase like "pro 4410" matches the SKU in odd ways. The robust fix is to **extract identifiers into their own field at ingestion** (a regular expression per identifier family) and index that field with an analyzer that keeps them whole, such as a keyword analyzer or a custom pattern tokenizer. You then search both the content field and the codes field. Field-level analyzers are configured in the index definition; check the current docs for the analyzer names your API version supports.

> **Watch out!** You can't change a field's analyzer on an existing index; you have to add a new field or rebuild the index. Gitanjali adds a new `codes` field to `support-kb` and backfills it with a re-index, rather than editing `content`. Plan identifier fields on day one for any corpus with codes.

**Edge cases and exceptions (analyzers):**

- **Case.** A plain keyword analyzer keeps the whole value as one token **without lower-casing it**, so `err-9042b` typed in lower case won't match `ERR-9042B`. Either upper-case identifiers on both sides (ingestion and query) or build a custom analyzer from a keyword tokenizer plus a lowercase filter. Note that the Python `ERR-` pattern in the implementation section is case-sensitive, so a lower-case code in a ticket isn't extracted at all; add `re.IGNORECASE` if your users type that way.
- **Variants of the same code.** Users write `ERR 9042B`, `ERR9042B` and `err-9042-b`. A pattern tokenizer won't unify these; normalise them in your extraction code, then index and query the normalised form.
- **Stemming surprises.** A language analyzer may stem `fails` and `failing` to one root, which helps prose but can merge product names that look like English words. Keep names and codes out of stemmed fields.

### Why dense vectors miss codes and acronyms

**In plain English:** an embedding turns a whole chunk into one point that captures its **gist**. Codes are a tiny part of the gist and look alike to the model, so the point barely moves when the code changes.

**The everyday analogy:** a police sketch artist. Give her a witness and she'll draw a face you'd recognise: build, hair, expression. Ask her for the number plate of the car and she has nothing useful, because the sketch was never meant to hold exact characters. Where the analogy breaks: the artist knows she doesn't have the plate. An embedding gives you a confident nearest neighbour either way.

Now the first librarian. [Chapter 6](#rag-embeddings-indexes) explains how `text-embedding-3-large` (at 1,024 dimensions with MRL truncation, in DocuMind's case) turns a chunk into a point in space. Three things about that process work against identifiers.

**1. Subword tokenisation scatters the code.** The embedding model's tokenizer breaks `ERR-9042B` into several subword pieces, something like `ERR`, `-`, `904`, `2`, `B`. The exact split depends on the tokenizer. None of those pieces is meaningful on its own. `ERR-9042A` splits into almost the same pieces. The model has seen millions of error codes in training and has learned that they all "mean" roughly "an error identifier". It hasn't learned what `9042B` means, because it can't have.

**2. One vector summarises the whole chunk.** A 400-token chunk about `ERR-9042B` is mostly about token caches, sync and drafts. The code is 5 tokens out of 400. The pooled embedding is dominated by the topic. So `KB-1187` lands near every other article about sync problems, and the specific code barely moves it.

**3. Similarity is smooth; identity is not.** Embeddings are designed so that similar meanings are close together. That's a feature for "crash" versus "fault". It's a bug for `ERR-9042A` versus `ERR-9042B`, `DM-PRO-4401` versus `DM-PRO-4410`, or clause 14.2 versus clause 14.3. For identifiers, "almost the same" means "wrong".

Acronyms fail for a related reason. "DPA" is three characters with several expansions (data processing agreement, data protection authority and others). The query vector for "DPA" alone is a blurry average of those meanings. The chunk that says "data processing agreement" in full sits somewhere else. BM25 struggles here too, because the article may never write "DPA". Acronyms are where **query transformation** (expanding "DPA" before search) and **reranking** pay off.

```mermaid
quadrantChart
  title Which retriever wins for which query
  x-axis Paraphrased wording --> Exact wording
  y-axis Common terms --> Rare identifiers
  quadrant-1 BM25 wins clearly
  quadrant-2 Hybrid plus expansion
  quadrant-3 Vector wins clearly
  quadrant-4 Either works
  ERR-9042B lookup: [0.9, 0.92]
  SKU DM-PRO-4410: [0.85, 0.85]
  Clause 14.2 b: [0.8, 0.75]
  DPA acronym: [0.35, 0.7]
  Why does sync break: [0.15, 0.2]
  Share folder externally: [0.55, 0.15]
  German query on English policy: [0.1, 0.4]
```

*Most real query logs have points in every quadrant, which is why the answer is "both", not "pick one".*

There are dense models designed to close part of this gap. Learned sparse models such as SPLADE (Formal, Piwowarski and Clinchant, arXiv 2107.05720) produce term-weighted sparse vectors that behave a bit like BM25 with learned expansions. Late-interaction models such as ColBERT (Khattab and Zaharia, arXiv 2004.12832) keep one vector per token, so exact tokens can still match. Both are valid designs, but neither is a built-in retriever in Azure AI Search as of December 2026, so on Azure you'd host them yourself. For DocuMind, BM25 plus dense vectors plus a reranker is the pragmatic answer.

> **Interview tip:** when asked "why not just use a better embedding model?", say that no embedding model can know what a code means if the code was invented after training, and that a single pooled vector per chunk will always dilute a 5-token identifier in a 400-token chunk. Then name the fix: hybrid retrieval with an identifier-aware keyword field.

**A real-life worked example.** Gitanjali's `debug` output for the query "ERR-9042B" on its own, vector side only (cosine similarities illustrative, ranks as she found them):

| Chunk | What it's about | Cosine similarity | Vector rank |
|---|---|---|---|
| `KB-1186` | `ERR-9042A`, a licensing error | 0.861 | 1 |
| `KB-3301` | The list of all error codes | 0.855 | 2 |
| `KB-1187` | `ERR-9042B`, the token cache fix | 0.849 | 3 |

The three scores sit within about 0.01 of each other: to the model they're the same kind of text. The wrong article wins by a hair, and nothing in the score warns you that the hair is the whole question.

> **Boundary check:** dense vectors aren't bad at identifiers because they're badly trained. They're doing exactly what they were built for, smoothing over surface differences. No model upgrade changes that for codes invented after training; only an exact-match signal (BM25 or a filter) or a reranker that reads both texts does.

**Edge cases and exceptions:**

- **Numbers inside prose.** "Version 4.2" and "version 4.12" embed almost identically, as do "30 days" and "90 days". If the number decides the answer, extract it as metadata and filter, as [Chapter 5 · Metadata](#rag-chunking/h-metadata-what-goes-on-the-back-of-the-card) does.
- **Negation.** "Do not reinstall" and "reinstall" sit close together as vectors. This is one more reason a cross-encoder, which reads the words together with the question, belongs in the pipeline.
- **An exact ID in the question.** When the user gives an article or contract ID, don't search at all: filter or look it up directly. It's faster and can't be wrong.

> **Mini-challenge:** Nilesh suggests fine-tuning the embedding model on DocuMind's 900 error codes so vectors finally "know" them. Name two problems.

<details><summary>Answer</summary>

First, new codes ship every release, so the model is out of date the day a client update introduces `ERR-9043C`, and you'd re-embed every chunk in `support-kb` after each retrain. Second, even a code-aware model pools a 5-token code into one vector for a 400-token chunk, so the dilution problem stays. An identifier field plus BM25 handles new codes the moment they're indexed, for free.

</details>

### Hybrid search: run both, fuse the ranks

A **hybrid query** runs a full-text (BM25) query and one or more vector queries in parallel, then merges the result lists into one. The merge is the hard part, because the two scores live on different scales. BM25 gave chunk A 17.9; the vector score for the same chunk might be 0.84. Adding them would let BM25 drown the vector signal on one query and vanish on the next.

**Reciprocal rank fusion** sidesteps scales entirely. It throws the scores away and uses only each document's **rank** in each list:

```text
RRF_score(d) = sum over result lists r of
               1 / (k + rank_r(d)),   with k = 60
```

A document that doesn't appear in a list gets nothing from that list. The method comes from Gordon V. Cormack, Charles L. A. Clarke and Stefan Büttcher, "Reciprocal Rank Fusion outperforms Condorcet and individual Rank Learning Methods" (SIGIR 2009). They report that k = 60 "was fixed during a pilot investigation and not altered during subsequent validation". Azure AI Search uses the same constant.

Why add k at all? Without it, rank 1 would score 1/1 = 1.0 and rank 2 would score 0.5: the top spot in one list would dominate everything. With k = 60, rank 1 scores 1/61 ≈ 0.0164 and rank 10 scores 1/70 ≈ 0.0143. The curve is flat enough that **being found by both retrievers beats being first in one**. That's the behaviour you want: agreement is evidence.

**In plain English:** ask both retrievers, then combine their **positions** in the two lists rather than their scores. A chunk both of them rank fairly high beats a chunk only one of them loves.

**The everyday analogy:** two wine judges. One marks out of 20, the other out of 100, and one is famously generous. You can't add a 17 to a 92. But you can add their **rankings**: a wine both put in their top five beats one that a single judge adored and the other never tasted. Where the analogy breaks: RRF throws away **how much** better first place was. A chunk that BM25 rates far above everything else gets the same 1/61 as one that won by a whisker.

#### The worked fusion table

Here is Satish's query, "ERR-9042B sync fails after 4.2 update", with the `codes` field added. Each list is the top results from one retriever, and the RRF columns are exact:

| Chunk | BM25 rank | Vector rank | 1/(60 + BM25 rank) | 1/(60 + vector rank) | RRF score | Fused rank |
|---|---|---|---|---|---|---|
| B `KB-0420` sync fails after update | 4 | 1 | 0.01562 | 0.01639 | **0.03202** | 1 |
| D `KB-1186` ERR-9042A licence error | 2 | 6 | 0.01613 | 0.01515 | **0.03128** | 2 |
| G `KB-5120` update rollback | 5 | 4 | 0.01538 | 0.01562 | **0.03101** | 3 |
| A `KB-1187` ERR-9042B token cache | 1 | 9 | 0.01639 | 0.01449 | **0.03089** | 4 |
| C `KB-2210` offline mode sync | — | 2 | 0 | 0.01613 | 0.01613 | 5 |
| E `KB-3301` list of error codes | 3 | — | 0.01587 | 0 | 0.01587 | 6 |
| F `KB-0777` sync troubleshooting | — | 3 | 0 | 0.01587 | 0.01587 | 7 |

*RRF moved the right answer from vector rank 9 to fused rank 4, inside the candidate window. It did not make it first.*

That last line is the honest lesson of hybrid search. RRF is a **recall** tool. It makes sure the right chunk is in the candidate set. It's not a precision tool: chunk A is still behind three chunks that are each "fairly good" on both lists. Getting A to rank 1 is the reranker's job, which is why the two are always deployed together.

```mermaid
flowchart LR
  Q["User query"] --> E["Embed query<br/>Azure OpenAI"]
  Q --> T["Full-text query<br/>content and codes fields"]
  E --> V["Vector query<br/>HNSW, k 50"]
  T --> B["BM25 ranked list"]
  V --> VL["Vector ranked list"]
  B --> F["RRF fusion<br/>k 60"]
  VL --> F
  F --> C["Top 50 candidates"]
  C --> R["Semantic ranker<br/>scores 0 to 4"]
  R --> P["Top 5 chunks<br/>to the prompt"]
```

*The worked pipeline from the story: top 50 candidates, reranker, top 5 chunks to the LLM.*

#### Hybrid in Azure AI Search: what happens on one request

In Azure AI Search, you don't call two services. You send one query with both `search` (text) and `vectorQueries`, and the service runs them in parallel and fuses them:

```mermaid
sequenceDiagram
  participant App as Support bot API
  participant OAI as Azure OpenAI embeddings
  participant S as Azure AI Search srch-documind-prod
  participant SR as Semantic ranker
  App->>OAI: embed the query with text-embedding-3-large at 1024 dims
  OAI-->>App: query vector
  App->>S: POST search on support-kb with text, vector k 50, filter, top 50, semantic config
  par full-text
    S->>S: BM25 over content and codes, filter applied
  and vector
    S->>S: HNSW over contentVector, filter applied
  end
  S->>S: RRF with k 60 over both lists
  S->>SR: top 50 fused results, title, keywords and content
  SR-->>S: rerankerScore 0 to 4 per result
  S-->>App: 50 results with search score, reranker score and captions
  App->>App: keep rerankerScore above threshold, take top 5
```

*One round trip, two retrievers, one fusion and one reranker. The embedding call is the only extra hop.*

A few Azure details matter in practice:

- **RRF runs whenever more than one query executes.** Text plus one vector query fuses two lists. Text plus two vector fields (say, content and title vectors) fuses three. Each list counts.
- **The fused `@search.score` is small.** Each list contributes at most about 1/(k + 1), so a hybrid score's upper bound depends on how many queries were fused. Don't compare hybrid scores with BM25 or vector scores, and don't threshold on them.
- **`weight` on a vector query** multiplies that list's RRF contribution (default 1.0). It's the main knob for "trust the vectors more" or "trust them less". There's no per-query weight on the text side in the same way, so you lower the vector weight instead.
- **Full-text recall is capped.** Full-text search stops at 1,000 matches, and `maxTextRecallSize` (preview) controls how many text results feed the fusion. For a query with very common words, the text list may be shallow.
- **`debug`** (`vector`, `semantic` or `all`) returns the subscores, which is how Gitanjali found the rank-9 problem in the first place.

> **Boundary check:** RRF can only reorder what the retrievers returned. A chunk missing from **both** lists scores zero, and a chunk that only one retriever finds can still be beaten by "fairly good on both" chunks, as chunk A was. Fusion raises recall into the candidate set; it never guarantees the right chunk comes first.

**Edge cases and exceptions:**

- **An empty list.** If the text query matches nothing (a German question over English text), hybrid quietly becomes vector-only for that query. That's fine, but your dashboards should know which list contributed, or you'll misread the scores.
- **Many chunks from one document.** Five chunks of one long article can fill the top of the fused list and crowd out a second source. Cap chunks per document after fusion, or retrieve parents ([Ch 5 · Strategy 5: parent-child](#rag-chunking/h-strategy-5-parent-child-small-to-big)).
- **Vector `k` sets the list's depth.** With `k` = 10, a chunk at vector rank 11 contributes nothing at all. DocuMind uses 50 so the fusion sees enough of both lists.

> **Mini-challenge:** in the fusion table, chunk A is ranked 1 by BM25 and 9 by vectors. What vector rank would it need to overtake chunk B, if nothing else changed?
>
> <details><summary>Answer</summary>
>
> Chunk B scores 0.03202. Chunk A has 0.01639 from BM25, so it needs more than 0.03202 − 0.01639 = 0.01563 from the vector list. 1/(60 + r) > 0.01563 means 60 + r < 64, so r ≤ 3. Vector rank 3 or better. This is why tuning RRF weights alone rarely fixes identifier queries: you'd have to distort the vector side for every query to fix one kind.
>
> </details>

### Query transformation: fix the question before you search

Sometimes the documents are fine and the **question** is the problem. Users write "it's broken after the update", "DPA stuff for Germany", or a 300-word ticket where the useful part is one line. Query transformation uses an LLM (or rules) to turn the user's text into better search input. The beginner's catalogue is in [Part 1: Fix the question before you search](#azure-rag-patterns/h-part-1-fix-the-question-before-you-search-pre-retrieval); here is the engineering view of the four that matter most.

**In plain English:** before searching, rewrite what the user typed into what the index can match: pull out the codes, spell out the acronyms, resolve "the German one", or ask several versions of the question at once.

**The everyday analogy:** a good pharmacist. A customer says "something for my tummy, the thing my sister had". Before reaching for a shelf, the pharmacist turns that into a searchable request: which symptoms, since when, which product the sister used. Where the analogy breaks: the pharmacist asks the customer. A query rewriter guesses silently, and a wrong guess sends the search confidently in the wrong direction.

#### Query rewriting

A single rewrite turns a conversational or messy question into a self-contained search query:

- Resolve references from the chat history: "and what about the German one?" becomes "data processing agreement Germany amendment 2026".
- Pull identifiers out and put them first: "ticket says ERR-9042B, client just updated" becomes "ERR-9042B client update sync".
- Expand acronyms you know about from a glossary: "DPA" becomes "DPA data processing agreement".
- Translate, if the corpus is mostly in one language and your embedding model handles that language best.

Rewriting is one small LLM call (a fast model at low or no reasoning effort, structured output). Azure AI Search also offers a built-in **query rewrite** step tied to the semantic ranker, which generates up to 10 variants. It's still **preview** as of December 2026, so DocuMind uses its own rewrite for the production path and tests the built-in one separately.

> **Watch out!** A rewrite can delete the very thing you need. An early prompt at DocuMind "normalised" `ERR-9042B` to "error code" because it looked like noise. Always pass identifiers through untouched: extract them with a regular expression before the LLM call and append them to whatever the LLM returns.

#### Multi-query expansion and RAG-Fusion

Instead of one rewrite, ask the LLM for three to five **different phrasings** of the question, run a hybrid search for each in parallel, and fuse all the lists with RRF. This is often called **RAG-Fusion**. It helps when a question can be described in several vocabularies, for example a legal question that could match "limitation of liability", "liability cap" or "aggregate liability".

The cost is linear: five variants means five embedding calls and five search calls, and five times the semantic ranker load if you rerank each. The trick that keeps it affordable is to **fuse first, rerank once**: merge the five candidate lists with RRF on your side, deduplicate, and send one set of 50 to the reranker.

```mermaid
flowchart TB
  U["User question"] --> L["Fast LLM<br/>3 variants plus original"]
  L --> Q1["Variant 1"]
  L --> Q2["Variant 2"]
  L --> Q3["Variant 3"]
  L --> Q0["Original"]
  Q1 --> H["Parallel hybrid searches<br/>Azure AI Search"]
  Q2 --> H
  Q3 --> H
  Q0 --> H
  H --> F["Client-side RRF<br/>and dedupe by chunk id"]
  F --> R["Rerank once<br/>top 50 to top 5"]
```

*Fan out, fuse, rerank once. Reranking each variant separately multiplies cost for little gain.*

#### HyDE: search with a fake answer

**HyDE** comes from "Precise Zero-Shot Dense Retrieval without Relevance Labels" by Luyu Gao, Xueguang Ma, Jimmy Lin and Jamie Callan (arXiv 2212.10496). The insight: a question and its answer don't look alike. "What happens if a customer terminates early?" is short and interrogative. The clause that answers it is long and declarative: "In the event that the Customer terminates this Agreement prior to the end of the Initial Term, the Customer shall pay…". Their embeddings are less close than you'd hope.

HyDE asks an LLM to **write a hypothetical answer** first, without retrieval, and then embeds that fake answer and searches with it. The fake answer may be factually wrong, and that's fine. It only needs to **sound like** the documents, so it lands in the right neighbourhood. The paper's encoder then "grounds" the search in real documents.

Where HyDE helps DocuMind:

- **Contract questions in plain English** against formal legal text. Sushma's contract-analysis team saw the clearest gains here.
- **Short, vague questions** where the user doesn't know the domain's vocabulary.

Where it hurts:

- **Identifier queries.** The LLM will happily invent a plausible paragraph about `ERR-9042B` that describes the wrong fix, and its vector will drift to whatever the model guessed. HyDE should **never** replace the BM25 side; use it as an extra vector query alongside the original.
- **Latency.** Generating 100–200 tokens before you can search adds a full LLM round trip to the critical path.
- **Facts the model believes strongly and wrongly.** If the model "knows" a standard clause, it writes the standard clause, and you retrieve standard clauses instead of the customer's unusual one.

#### Step-back prompting

**Step-back prompting** (Huaixiu Steven Zheng and colleagues at Google DeepMind, "Take a Step Back: Evoking Reasoning via Abstraction in Large Language Models", arXiv 2310.06117; this reference wasn't part of the track's fact check, so verify the details) asks the model to first write a more **general** question, then answer using both. For retrieval, you search with both the specific and the general question.

"Can a German customer on the 2024 master agreement refuse a new sub-processor?" steps back to "What are the sub-processor change rules in DocuMind's data processing terms?". The specific query finds the German amendment; the step-back query finds the general rule that the amendment modifies. Together they give the LLM the rule and the exception, which is exactly the pairing that [Chapter 5](#rag-chunking) worried about when chunking split a clause from its exception.

#### Choosing among them

```mermaid
quadrantChart
  title Query transformations, cost against typical gain
  x-axis Low added latency --> High added latency
  y-axis Small recall gain --> Large recall gain
  quadrant-1 Use selectively
  quadrant-2 Use by default
  quadrant-3 Cheap polish
  quadrant-4 Rarely worth it
  Identifier extraction: [0.05, 0.75]
  Acronym glossary expansion: [0.08, 0.5]
  Single LLM rewrite: [0.35, 0.55]
  Multi-query RAG-Fusion: [0.6, 0.65]
  HyDE: [0.55, 0.45]
  Step-back: [0.5, 0.4]
  Built-in query rewrite preview: [0.3, 0.45]
  Rewrite with a reasoning model: [0.85, 0.5]
```

*Positions are illustrative and depend on your corpus. Measure each one on your golden set before you keep it.*

DocuMind's rule after month 6: **deterministic transformations always** (identifier extraction, glossary expansion), **one fast LLM rewrite for conversational turns**, and multi-query, HyDE or step-back **only on routes where the golden set shows a gain**. In practice that meant multi-query and HyDE for the contract-analysis route and nothing extra for support.

**A real-life worked example.** One follow-up turn in the support chat, after the agent first asked about `ERR-9042B`:

| Step | Output |
|---|---|
| User's turn | "same thing after SSO login, is it safe to reinstall?" |
| Identifier extraction (regex) | none in this turn; `ERR-9042B` carried from the previous turn |
| Glossary expansion | "SSO" becomes "SSO single sign-on" |
| Single LLM rewrite | "ERR-9042B after SSO single sign-on login, is reinstalling the client safe" |
| Final search text | `ERR-9042B` + the rewrite |

The rewrite resolved "same thing" from history and kept the code untouched, so `KB-1187` and its bold "do not reinstall" line come back first.

> **Boundary check:** query transformation fixes **wording** problems. It can't find what isn't indexed, and every LLM-based transformation adds latency and a new way to fail. Treat each one as part of the retriever: versioned, tested on the golden set, and switched on per route.

**Edge cases and exceptions:**

- **Glossaries are per route and per tenant.** "DPA" means a data processing agreement in a contract and a data protection authority in a regulator's letter, and a customer may use it for something else again. Key the glossary by route and tenant, or expansion becomes confident misdirection.
- **Rewrites and caches.** If you cache results by the rewritten query, two different users' questions can collapse into one cache key. Cache on the original question plus the tenant, never on the rewrite alone.
- **Long tickets.** A 300-word ticket with a stack trace makes a poor query. Extract identifiers and the user's one-line ask first; don't embed the whole log.

> **Mini-challenge:** the contract route uses HyDE. Mrunal asks, "What's the liability cap in this customer's MSA, clause 11.2?" Should HyDE run on this question?

<details><summary>Answer</summary>

Not as the deciding signal. The question carries a clause number and a named agreement, which are exact lookups: filter by the agreement and match `CLAUSE 11.2` in the identifier field. HyDE would write a generic liability clause with a made-up cap, which is precisely the drift that hurts. If HyDE runs at all here, it must stay an extra, half-weight vector query, as in implementation section 5.

</details>

### Two-stage retrieval: a fast net, then a careful eye

The first stage (hybrid search) has to look at millions of chunks in tens of milliseconds, so it must be cheap per document. The second stage only looks at 50, so it can afford to be expensive per document. That's the whole idea of **two-stage retrieval**, and it's how every serious search engine works.

**In plain English:** first, cast a wide, cheap net to catch every passage that might be relevant. Then let a slower, smarter model read just those fifty carefully and put them in order.

#### Bi-encoders and cross-encoders

The embedding model is a **bi-encoder**. It encodes the query and each document **separately**, and compares the two vectors afterwards. Documents are encoded once, at indexing time, which is what makes it fast. But the query and document never "see" each other: the model has to guess, at indexing time, what about this chunk will matter to a question it hasn't seen.

A reranker is usually a **cross-encoder**. It takes the query and one document **together** as a single input and outputs one relevance score. Every word in the query can attend to every word in the document. It can notice that the query says `ERR-9042B` and this chunk says `ERR-9042A`, and that this is a mismatch, not a near-match. It can notice that the chunk says "do not reinstall" and the question is about what to do. The price is that nothing can be precomputed: for 50 candidates, you run the model 50 times (in a batch) on every query.

The analogy is hiring. The bi-encoder is a CV keyword filter: fast, runs on thousands of CVs, and judges each CV against a fixed idea of the job. The cross-encoder is the interview: slow, expensive, and only for the shortlist, but it judges the candidate against the actual questions.

Where the analogy breaks: an interviewer can ask for more than the CV. The semantic ranker reads only about the first 2,000 tokens it builds from each document's title, keywords and content fields. If the deciding sentence sits beyond that, the interview never sees it.

```mermaid
flowchart LR
  subgraph BI["Bi-encoder, stage 1"]
    QB["Query"] --> EQ["Encoder"]
    DB["Document"] --> ED["Encoder<br/>run at index time"]
    EQ --> CS["Compare two vectors"]
    ED --> CS
  end
  subgraph CE["Cross-encoder, stage 2"]
    QD["Query plus document<br/>as one input"] --> M["Reranker model<br/>full attention"]
    M --> SC["One relevance score"]
  end
  CS --> CE
```

*The bi-encoder compares two summaries. The cross-encoder reads both texts at once.*

#### The two reranker options on Azure

**The semantic ranker** in Azure AI Search is an L2 reranker built from multilingual models adapted from Bing. It reranks the **top 50** results of a BM25 or hybrid query using text only, and returns `@search.rerankerScore` from **0.0 to 4.0**, where 4 means highly relevant and answering the question completely and 0 means irrelevant. It summarises each document from the fields in your semantic configuration (title, keywords and content), using up to about 2,000 tokens per document. It also returns verbatim captions and optional answers. It's a GA premium feature with a free monthly allowance and pay-as-you-go beyond that. It runs **after** RRF, and its score is reported separately from `@search.score`.

**Cohere Rerank v4.0** (`Cohere-rerank-v4.0-pro` and `Cohere-rerank-v4.0-fast`) is GA in Foundry as a model sold by Azure, with 14 languages and JSON output. It's a separate call: you send the query and up to your chosen number of candidate texts, and it returns relevance scores. Use it when you retrieve from a store without a built-in reranker (pgvector, Cosmos DB, Azure SQL), when you need to rerank results merged from several stores, or when your golden set shows it beats the semantic ranker on your data. v4.0 retires on 2027-09-14, replaced by v5, which is in preview, so plan a re-evaluation for mid-2027.

| | Semantic ranker | Cohere Rerank v4.0 |
|---|---|---|
| Where it runs | Inside Azure AI Search, same request | Separate Foundry deployment, separate call |
| Candidates | Top 50 of the query, fixed | Whatever you send; 50 is a sensible default |
| Score | `@search.rerankerScore`, 0–4 | Relevance score from the model (check the current docs for its range) |
| Works with other stores | No, AI Search only | Yes, any candidate text |
| Extras | Captions, answers, query rewrite (preview) | Pro and fast variants |
| Throttling | Concurrent requests per search unit (2 on Basic, 3 on S1, 4 on S2 and above) | Deployment quota |
| Lifecycle | Managed by the service; score distribution can drift | Versioned model; v4.0 retires 2027-09-14 |

> **Watch out!** The semantic ranker's score distribution can shift with infrastructure and model updates. Microsoft's own guidance is not to set thresholds too finely. A threshold of 1.5 or 2.0 as a "low confidence" signal is reasonable; a threshold of 2.37 is a future incident.

#### Back to chunk A

Here's what the semantic ranker did with the fused list from the worked table (scores illustrative, from Gitanjali's `debug` output on the test index):

| Chunk | Fused rank | `@search.rerankerScore` | Final rank |
|---|---|---|---|
| A `KB-1187` ERR-9042B token cache | 4 | **3.61** | **1** |
| B `KB-0420` sync fails after update | 1 | 2.12 | 2 |
| G `KB-5120` update rollback | 3 | 1.88 | 3 |
| D `KB-1186` ERR-9042A licence error | 2 | 1.07 | 4 |
| C `KB-2210` offline mode sync | 5 | 0.94 | 5 |

*The reranker read "ERR-9042B" in both texts, saw the exact match, and pushed the near-miss ERR-9042A down. Recall from RRF, precision from the reranker.*

#### The latency budget

Pradyumna Kale, who owns latency, sets the rule: the support bot must show its first token within **2.5 seconds at p95**. Here's how the retrieval budget splits (illustrative numbers from DocuMind's tests, not service guarantees):

```mermaid
pie title Illustrative p95 budget to first token, 2,500 ms
  "Identifier extraction and glossary" : 5
  "Fast LLM query rewrite" : 350
  "Query embedding" : 60
  "Hybrid search with RRF" : 120
  "Semantic ranker on top 50" : 250
  "Prompt assembly" : 15
  "LLM time to first token" : 900
  "Network and gateway" : 150
  "Headroom" : 650
```

*Retrieval with reranking is about a third of the budget. The LLM rewrite is the biggest optional item, so it only runs on follow-up turns.*

```mermaid
gantt
  title One support query, illustrative p95 timeline in ms
  dateFormat x
  axisFormat %L
  section Query
  Extract codes and expand acronyms :a1, 0, 5ms
  LLM rewrite on follow-up turns only :a2, after a1, 350ms
  section Retrieval
  Embed query :b1, after a2, 60ms
  Hybrid search and RRF :b2, after b1, 120ms
  Semantic ranker top 50 :b3, after b2, 250ms
  section Generation
  Build prompt with top 5 :c1, after b3, 15ms
  Time to first token :c2, after c1, 900ms
```

*Read it as a critical path. Anything that can run in parallel with the embedding call, such as loading chat history, should.*

The budget explains three design decisions:

- **Rerank 50, not 200.** The semantic ranker is fixed at 50. With Cohere you could send more, but latency and cost grow roughly with the number of documents, and DocuMind's golden set showed almost no recall gain beyond 50 candidates.
- **Rewrite only when needed.** The first turn of a conversation is usually self-contained; only follow-ups need history resolution.
- **No HyDE on the support route.** An extra LLM generation before search would eat the headroom.

> **Boundary check:** a reranker improves **order**, never recall: it can't promote a chunk stage one didn't return. It also adds the single largest retrieval cost in the budget (about 250 ms here) and a throttling limit per search unit, so it needs capacity planning like any other dependency.

**Edge cases and exceptions:**

- **The answer is in the tail of a long chunk.** The ranker summarises each document to about 2,000 tokens. Keep chunks well under that, or put the most important fields first in the semantic configuration.
- **Fewer than 50 candidates.** A tight filter (one tenant, one product version) may return 12 results. The ranker still orders them, but it can't add the 13th. Don't read a low top score as "bad ranking" when it's really "thin candidates".
- **Peak-hour throttling.** At 09:00 the semantic ranker's concurrency limit can queue requests. Decide in advance what happens when it times out: fall back to the fused order and mark the answer "low confidence", rather than failing the whole request.

> **Mini-challenge:** Gitanjali's team proposes quadrupling support chunks from 400 to 1,600 tokens "so the reranker sees more context". Predict the effect on the semantic ranker, and on the prompt.

<details><summary>Answer</summary>

The ranker still reads only about 2,000 tokens per document, so it sees each chunk whole but has less room for title and keywords, and the deciding sentence is diluted by more unrelated text. The prompt's top 5 grows from about 2,000 to 8,000 tokens, which costs money and pushes more text into the "lost in the middle" zone. Better: keep chunks small for ranking and expand to the parent section after reranking.

</details>

### Scoring profiles and filters

Two more tools shape what comes back, and they're often confused.

**In plain English:** a filter decides what's **allowed** in the results. A scoring profile decides what's **preferred** among the allowed. One is a wall, the other is a nudge.

**The everyday analogy:** a busy restaurant. The door policy is a filter: no booking, no entry, whoever you are. The host who seats regulars by the window is a scoring profile: everyone inside still eats, some just get a better table. Where the analogy breaks: in hybrid search with a reranker, the semantic ranker re-seats the whole room afterwards, so the host's choice may not survive to the end.

A **filter** is a hard rule: documents that fail it are excluded. "Only `support-kb` chunks for product version 4.x", "only contracts for this tenant", "only policies with `effective_to` empty". Filters are OData expressions over `filterable` fields. For vector queries, `vectorFilterMode` decides whether the filter runs **before** the HNSW search (`preFilter`, the default for new indexes, accurate but can be slower on very selective filters) or **after** it (`postFilter`, faster but can return fewer than k results when the filter is selective). The beginner's explanation is in [Vector search with filters: pre vs post](#azure-semantic-search/h-vector-search-with-filters-pre-vs-post).

A **scoring profile** is a soft preference: it changes BM25 scores but excludes nothing. It can:

- **weight fields**, so a match in `title` or `codes` counts more than a match in `content`;
- add **freshness** boosts, so recently updated articles rise;
- add **magnitude** boosts, such as an article's helpfulness rating;
- add **tag** boosts, such as the user's product line.

For DocuMind's support index, Gitanjali's profile weights `codes` at 5, `title` at 2 and `content` at 1, and adds a gentle freshness boost on `last_updated`. How a scoring profile interacts with RRF and with the semantic ranker in hybrid queries has changed across API versions, so test it with `debug` on your API version and check the current docs; don't assume that a boost on the text side survives fusion and reranking unchanged.

| Need | Use a filter | Use a scoring profile |
|---|---|---|
| Tenant isolation or permissions | Yes, always | Never |
| Only current policy versions | Yes, on `effective_to` | No |
| Prefer recent articles | No | Yes, freshness |
| Prefer matches in codes or titles | No | Yes, field weights |
| Only the user's product version | Yes, if versions conflict | Tag boost, if older ones still help |

> **Watch out!** A scoring profile is never a security control. If a chunk must not be seen, it must be filtered out in the query. [Chapter 10](#rag-memory-security) covers security trimming with native document-level access control in depth.

**A real-life worked example.** Satish's agent asks about `ERR-9042B` for a customer on client 4.2. The filter is `product_version eq '4.x'`. Before and after Gitanjali notices a gap (illustrative):

| Chunk | `product_version` | Old filter `eq '4.x'` | Fixed filter, including generic articles |
|---|---|---|---|
| `KB-1187`, the token cache fix | `4.x` | Included | Included |
| `KB-0777`, general sync troubleshooting | empty (applies to all versions) | **Excluded** | Included |
| `KB-0310`, the 3.x installer | `3.x` | Excluded | Excluded |

The fixed filter is `product_version eq '4.x' or product_version eq null`. A null never equals anything, so every article written for **all** versions was silently invisible to version-filtered queries.

> **Boundary check:** filters are exact and absolute, which is why they're right for tenants and permissions and dangerous for preferences: one wrong value removes results with no error. Scoring profiles are safe to get slightly wrong but give no guarantees, and their effect on a hybrid query after fusion and reranking must be measured, not assumed.

**Edge cases and exceptions:**

- **Freshness boosts and superseded articles.** A boost on `last_updated` lifts an old article that someone just fixed a typo in. Filter superseded versions out; don't rely on freshness to bury them.
- **Very selective filters with post-filtering.** One tenant with 200 chunks in a multi-million-chunk index can get fewer than 5 vector results after `postFilter`. Use `preFilter` for tenant and permission filters ([Ch 5 · Pre-filtering vs post-filtering](#rag-chunking/h-pre-filtering-vs-post-filtering)).
- **Values from the user's text.** Never take tenant or version from what the user typed. They come from the authenticated session, and they're escaped before they reach OData (implementation section 3).

> **Mini-challenge:** Sushma wants contract answers to prefer the customer's own negotiated clauses over DocuMind's standard templates, but still show templates when nothing negotiated exists. Filter or scoring profile?

<details><summary>Answer</summary>

A scoring profile, such as a tag or magnitude boost on an `is_negotiated` field. A filter would hide the templates completely, so questions with no negotiated clause would get no answer. Then check on the golden set that the boost still matters after the semantic ranker re-sorts; if it doesn't, pass the preference to the prompt, or apply it after reranking.

</details>

### Measuring the gains: a small golden set

Every change in this chapter can make things worse. HyDE can drift. A rewrite can strip a code. A scoring profile can bury the right answer. So before Gitanjali ships anything, she builds a **golden set**: 60 real questions taken from support tickets, contract queries and product questions, each labelled with the chunk IDs that answer it. Satish's team labels the support ones, Mrunal the legal ones. It takes two people three days.

**In plain English:** write down real questions and the passages that answer them. After every change, run all of them through the retriever and count how often, and how high, the right passage comes back.

**The everyday analogy:** a cricket coach's net session with a bowling machine set to the same deliveries every week. Because the balls don't change, you can see whether the batter did. Where the analogy breaks: real bowlers invent new deliveries. Your users do too, so the golden set needs new questions from fresh failures every month, or it slowly measures last season.

Three numbers come out of it:

- **Recall@k:** for each question, did at least one correct chunk appear in the top k? Average over questions. Recall@50 tells you whether the **first stage** finds the answer at all. Recall@5 tells you whether the answer reaches the **prompt**.
- **MRR (mean reciprocal rank):** for each question, take 1 divided by the rank of the first correct chunk (0 if none in the top 10), then average. It rewards putting the right answer **first**, which matters because of the "lost in the middle" effect from [Chapter 1](#rag-llm-internals).
- **Latency at p95** for the whole retrieval path.

A tiny worked MRR example with five questions, where the first correct chunk appeared at ranks 1, 3, none, 2 and 1:

```text
MRR = (1/1 + 1/3 + 0 + 1/2 + 1/1) / 5
    = (1 + 0.333 + 0 + 0.5 + 1) / 5
    = 0.567
```

Here are DocuMind's results on the 60-question set (illustrative but typical in shape):

| Configuration | Recall@50 | Recall@5 | MRR@10 | p95 retrieval ms |
|---|---|---|---|---|
| Vector only (Nilesh's original) | 0.83 | 0.62 | 0.48 | 90 |
| BM25 only, standard analyzer | 0.78 | 0.60 | 0.51 | 40 |
| Hybrid RRF, plus `codes` field | 0.95 | 0.75 | 0.60 | 130 |
| Hybrid plus semantic ranker | 0.95 | **0.88** | **0.79** | 380 |
| Hybrid plus Cohere Rerank v4.0 fast | 0.95 | 0.87 | 0.78 | 420 |
| Plus multi-query, contract route only | 0.97 | 0.90 | 0.80 | 900 |

*Hybrid fixes recall@50. Reranking turns that into recall@5 and MRR. Multi-query adds a little and costs a lot.*

Read it the way Anand did. The biggest single jump in recall@5 came from the reranker, but the reranker could only do that because hybrid search had raised recall@50 from 0.83 to 0.95. **You can't rerank what you didn't retrieve.** Multi-query earned its place only on the contract route, where Mrunal's questions had the most vocabulary mismatch.

> **Try this yourself:** take 20 questions from your own logs, label the correct chunk for each, and compute recall@5 and MRR for vector-only and hybrid. If you have any identifiers in your corpus, the gap will be obvious in an afternoon.

Sixty questions is enough to see a 10-point change; it isn't enough to see a 2-point one. Building a larger, versioned evaluation set, scoring generated answers (not only retrieval) with LLM judges, and gating releases in CI are covered in the [LLMOps and AI Evaluation track](#llmops-story).

**A real-life worked example.** Five of the 60 questions, scored for one configuration, hybrid plus the semantic ranker (ranks of the first correct chunk; illustrative):

| Question | Rank of first correct chunk | In top 50? | In top 5? | Reciprocal rank |
|---|---|---|---|---|
| ERR-9042B sync fails | 1 | Yes | Yes | 1.000 |
| DM-PRO-4410 firmware notes | 2 | Yes | Yes | 0.500 |
| Clause 14.2(b) notice | 4 | Yes | Yes | 0.250 |
| SCCs for a Polish subsidiary | 12 | Yes | **No** | 0.000 (outside the top 10) |
| Restore a deleted shared folder | not found | **No** | No | 0.000 |

Recall@50 = 4/5 = 0.80, recall@5 = 3/5 = 0.60, MRR@10 = 1.75/5 = 0.35. The two misses need different fixes: the SCC question **was** retrieved, so it's a ranking or expansion problem; the folder question never was, so it's stage one (vocabulary, chunking, or a missing document).

> **Boundary check:** retrieval metrics say whether the right passage **reached** the prompt, not whether the answer was right. And with 60 questions, each question moves recall by about 1.7 points, so differences of 2–3 points are noise. Use the set to make big decisions; use the LLMOps-style harness to make small ones.

**Edge cases and exceptions:**

- **Labels that point at chunk IDs.** Re-chunking renames every chunk, and the golden set silently scores zero. Label by document and passage (or a text span), then map to chunk IDs at scoring time.
- **Unlabelled correct answers.** A second article that also answers the question counts as a miss if nobody labelled it. When a "miss" looks right on inspection, add the label rather than trusting the number ([LLMOps · Building labelled qrels](#llmops-rag-eval/h-building-labelled-qrels)).
- **Questions with no answer.** Include a few whose correct result is "nothing relevant", and check the top reranker score stays low for them. Otherwise you never test the "I can't find that" path.

> **Mini-challenge:** after adding a glossary, recall@5 moves from 0.75 to 0.77 on the 60 questions, and p95 is unchanged. Ship it?

<details><summary>Answer</summary>

The 0.02 change is about one question (0.02 × 60 = 1.2), so the aggregate proves nothing either way. Look at **which** questions changed: if the acronym questions improved and nothing regressed, ship it, because it's cheap and deterministic. If one acronym question improved and another unrelated one regressed, investigate before calling it a gain.

</details>

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Hybrid search: almost always.** Any corpus with identifiers (codes, SKUs, ticket numbers, clause numbers, names, acronyms) needs BM25 in the loop. Even corpora without them usually gain a few points of recall@50. On Azure AI Search, it costs one extra parallel query inside the same request.
- **A dedicated identifier field** whenever identifiers follow patterns you can write a regular expression for. It's the cheapest, highest-precision fix in this chapter.
- **A reranker** whenever the prompt takes a small number of chunks (5–10) from a larger candidate set, and the cost of a wrong answer is real. Support advice that deletes drafts and legal answers that cite the wrong clause both qualify.
- **Query rewriting** for multi-turn chat, where follow-up questions depend on earlier turns.
- **Multi-query, HyDE or step-back** on specific routes where the golden set proves a gain, typically formal text queried in informal language.

### When NOT to use it

- **Don't add a reranker to fix a recall problem.** If recall@50 is low, the reranker has nothing to promote. Fix the first stage (analyzers, hybrid, chunking) first.
- **Don't use HyDE for identifier, numeric or date queries.** The hypothetical answer invents the details that matter most.
- **Don't run multi-query on every request** "just in case". It multiplies embedding, search and token costs, and on DocuMind's support route it added 500 ms for no measurable gain.
- **Don't rerank tiny result sets.** If a filter narrows a query to 6 chunks (one contract's clauses, for example), send all 6 to the LLM, or rerank only to order them; a cross-encoder can't add recall.
- **Don't rewrite queries with a reasoning model** on the hot path. A small, fast model with structured output is enough; the reasoning effort belongs in generation, if anywhere.
- **Don't use keyword search alone** because "it found the code". Vector-only and BM25-only had similar MRR on DocuMind's golden set for opposite reasons; neither is the answer.

### Hard boundaries and failure modes

| Failure mode | What you see | Cause | Fix |
|---|---|---|---|
| Code split by analyzer | `ERR-9042A` outranks `ERR-9042B` | Standard analyzer splits on hyphens; shared tokens score | Identifier field with a keyword or pattern analyzer; reranker |
| Right chunk at rank 9, prompt takes 5 | Confident answer from the wrong chunks | Recall@5 low while recall@50 is fine | Reranker over the top 50 |
| Hybrid scores thresholded | Random "no answer" responses | RRF scores are tiny and depend on how many lists were fused | Threshold on `@search.rerankerScore`, not `@search.score` |
| Rewrite strips identifiers | Code queries get worse after "improvement" | LLM normalises codes as noise | Extract codes before the LLM; append them after |
| HyDE drifts | Standard clauses returned instead of the customer's unusual one | Model writes what it believes, not what's in the corpus | HyDE only as an extra vector query; never replace the original |
| Post-filter starves results | Fewer than 5 results for selective filters | `postFilter` filters after k neighbours are chosen | `preFilter`, or a larger k with post-filtering |
| Semantic ranker throttled | 503s or slow queries at peak | Concurrent request limits per search unit | Add replicas; cache frequent queries; measure queue time |
| Reranker threshold too fine | Sudden drop in answered questions after a service update | Score distribution drifted | Coarse thresholds (1.5–2.0), monitored weekly |
| Text recall cap | Common-word queries miss deep matches | Full-text stops at 1,000 matches | Better fields and filters; don't rely on deep text recall |
| Cross-lingual miss | German query finds nothing in an English policy | BM25 has no cross-lingual matching | Multilingual embeddings carry the vector side; optional translation rewrite |

> **Aha!** The most common trap with reranker scores is using them as a **confidence in the answer**. A score of 3.6 means "this chunk is highly relevant to this query". It doesn't mean the LLM's answer is right. But a **low top score** (say, below 1.5) is a strong signal that retrieval failed, and that's what [Chapter 8](#rag-agentic-graphrag) uses to trigger corrective retrieval.

## Architecture decision matrix

### Retrieval strategy

| | Vector only | BM25 only | Hybrid RRF | Hybrid plus reranker |
|---|---|---|---|---|
| Paraphrases and synonyms | Strong | Weak | Strong | Strong |
| Codes, SKUs, clause numbers | Weak | Strong with the right analyzer | Strong | Strongest |
| Acronyms | Weak to medium | Medium | Medium | Medium to strong (with expansion) |
| Cross-lingual | Strong with multilingual embeddings | Weak | Strong | Strong |
| Recall@50 on DocuMind's set | 0.83 | 0.78 | 0.95 | 0.95 |
| MRR on DocuMind's set | 0.48 | 0.51 | 0.60 | 0.79 |
| Added latency (illustrative) | Baseline | Lower | +30–50 ms | +250–300 ms |
| When to pick it | Prototype only | Search box over structured catalogues | Background jobs where order matters less | Default for RAG |

### Query transformation

| Technique | Extra calls | Helps with | Hurts with | DocuMind route |
|---|---|---|---|---|
| Identifier extraction | None (regex) | Codes, SKUs, clauses | Nothing | All routes |
| Glossary expansion | None (lookup) | Acronyms | Ambiguous acronyms without context | All routes |
| Single rewrite | 1 fast LLM call | Follow-ups, messy tickets | Identifiers (if not protected) | Follow-up turns |
| Built-in query rewrite | Inside AI Search (preview) | Vocabulary mismatch | Unknown until tested; preview | Evaluation only |
| Multi-query RAG-Fusion | 1 LLM call, N embeddings, N searches | Many ways to phrase one need | Latency, cost | Contract analysis |
| HyDE | 1 LLM generation, 1 extra embedding | Plain question, formal corpus | Identifiers, numbers, latency | Contract analysis, as an extra vector query |
| Step-back | 1 LLM call, 1 extra search | Rule plus exception questions | Simple lookups | Policy questions |

### Reranker

| | Semantic ranker | Cohere Rerank v4.0 pro | Cohere Rerank v4.0 fast | No reranker |
|---|---|---|---|---|
| Integration effort | A query parameter | A separate call, your code | A separate call, your code | None |
| Works over pgvector, Cosmos DB, SQL | No | Yes | Yes | n/a |
| Candidate count | Fixed at 50 | You choose | You choose | n/a |
| Quality on DocuMind's set (MRR) | 0.79 | Not tested on the hot path | 0.78 | 0.60 |
| Best for | AI Search users; captions needed | Highest quality across stores | Latency-sensitive cross-store reranking | Small filtered sets |

```mermaid
flowchart TD
  S["Start: retrieval quality problem"] --> R50{"Recall at 50<br/>below 0.9?"}
  R50 -->|"yes"| FIX1["Fix stage 1: analyzers,<br/>identifier field, hybrid, chunking"]
  R50 -->|"no"| R5{"Recall at 5 or MRR<br/>well below recall at 50?"}
  R5 -->|"yes"| RR{"Using Azure AI Search?"}
  RR -->|"yes"| SEM["Add the semantic ranker"]
  RR -->|"no"| COH["Add Cohere Rerank v4.0"]
  R5 -->|"no"| VOC{"Misses caused by<br/>user wording?"}
  VOC -->|"yes"| QT["Add a query transformation<br/>on that route only"]
  VOC -->|"no"| GEN["Retrieval is fine,<br/>look at generation"]
  FIX1 --> M["Re-measure on the golden set"]
  SEM --> M
  COH --> M
  QT --> M
```

*Diagnose by the gap between recall@50, recall@5 and MRR before you add any component.*

## Python, C# and Azure implementation

All samples use managed identity, the OpenAI v1 endpoint on Azure (`/openai/v1/`, no `api-version`), and `azure-search-documents`. Deployment names are placeholders. The embedding deployment is `text-embedding-3-large` at 1,024 dimensions; the rewrite deployment is a small, fast GPT-5.x-family model. Exact SDK method and property names change between versions: anything marked "shape only" needs checking against the current docs.

### 1. The index: content, vectors and an identifier field

The key additions for month 6 are the `codes` field with a keyword-style analyzer, the semantic configuration, and the scoring profile. This is REST JSON for `2026-10-01`; shape only — check the current docs for exact property names.

```json
{
  "name": "support-kb",
  "fields": [
    { "name": "chunk_id", "type": "Edm.String", "key": true, "filterable": true },
    { "name": "title", "type": "Edm.String", "searchable": true },
    { "name": "content", "type": "Edm.String", "searchable": true, "analyzer": "en.microsoft" },
    { "name": "codes", "type": "Collection(Edm.String)", "searchable": true, "filterable": true, "analyzer": "keyword" },
    { "name": "product_version", "type": "Edm.String", "filterable": true, "facetable": true },
    { "name": "last_updated", "type": "Edm.DateTimeOffset", "filterable": true, "sortable": true },
    { "name": "tenant_id", "type": "Edm.String", "filterable": true },
    { "name": "contentVector", "type": "Collection(Edm.Single)", "searchable": true,
      "dimensions": 1024, "vectorSearchProfile": "hnsw-1024" }
  ],
  "vectorSearch": {
    "algorithms": [ { "name": "hnsw", "kind": "hnsw",
      "hnswParameters": { "m": 4, "efConstruction": 400, "efSearch": 500, "metric": "cosine" } } ],
    "profiles": [ { "name": "hnsw-1024", "algorithm": "hnsw", "vectorizer": "aoai-large" } ]
  },
  "semantic": {
    "configurations": [ {
      "name": "support-semantic",
      "prioritizedFields": {
        "titleField": { "fieldName": "title" },
        "prioritizedKeywordsFields": [ { "fieldName": "codes" } ],
        "prioritizedContentFields": [ { "fieldName": "content" } ]
      } } ]
  },
  "scoringProfiles": [ {
    "name": "codes-first",
    "text": { "weights": { "codes": 5, "title": 2, "content": 1 } },
    "functions": [ { "type": "freshness", "fieldName": "last_updated", "boost": 1.5,
      "interpolation": "logarithmic", "freshness": { "boostingDuration": "P180D" } } ]
  } ]
}
```

Putting `codes` in the semantic configuration's keywords means the semantic ranker sees the identifiers explicitly, which is part of why it pushed `ERR-9042A` down.

### 2. Extract identifiers at ingestion

Identifier extraction is a few regular expressions, run once per chunk during ingestion (see [Chapter 4](#rag-ingestion)) and again on every query.

```python
import re

# One pattern per identifier family. Keep them in config, reviewed by the owning team.
IDENTIFIER_PATTERNS = {
    "error_code": re.compile(r"\bERR-\d{4}[A-Z]?\b"),
    "sku": re.compile(r"\bDM-[A-Z]{2,5}-\d{4}\b"),
    "clause": re.compile(r"\b(?:clause|section)\s+(\d+(?:\.\d+)*(?:\([a-z]\))?)", re.IGNORECASE),
    "kb_article": re.compile(r"\bKB-\d{4}\b"),
}

def extract_identifiers(text: str) -> list[str]:
    found: set[str] = set()
    for name, pattern in IDENTIFIER_PATTERNS.items():
        for match in pattern.finditer(text):
            value = match.group(1) if name == "clause" else match.group(0)
            found.add(value.upper() if name != "clause" else f"CLAUSE {value}")
    return sorted(found)

assert extract_identifiers("Sync stops with ERR-9042B on DM-PRO-4410") == ["DM-PRO-4410", "ERR-9042B"]
```

```csharp
using System.Text.RegularExpressions;

public static partial class Identifiers
{
    [GeneratedRegex(@"\bERR-\d{4}[A-Z]?\b")] private static partial Regex ErrorCode();
    [GeneratedRegex(@"\bDM-[A-Z]{2,5}-\d{4}\b")] private static partial Regex Sku();
    [GeneratedRegex(@"\b(?:clause|section)\s+(\d+(?:\.\d+)*(?:\([a-z]\))?)", RegexOptions.IgnoreCase)]
    private static partial Regex Clause();

    public static IReadOnlyList<string> Extract(string text)
    {
        var found = new SortedSet<string>(StringComparer.Ordinal);
        foreach (Match m in ErrorCode().Matches(text)) found.Add(m.Value.ToUpperInvariant());
        foreach (Match m in Sku().Matches(text)) found.Add(m.Value.ToUpperInvariant());
        foreach (Match m in Clause().Matches(text)) found.Add($"CLAUSE {m.Groups[1].Value}");
        return [.. found];
    }
}
```

### 3. The hybrid query with the semantic ranker

**Python.** One request: text over `content`, `title` and `codes`; one vector query with k = 50; a filter; the semantic ranker; and the top 5 kept by reranker score.

```python
import os
from azure.identity import DefaultAzureCredential, ManagedIdentityCredential, get_bearer_token_provider
from azure.search.documents import SearchClient
from azure.search.documents.models import VectorizedQuery, QueryType
from openai import OpenAI

credential = (ManagedIdentityCredential(client_id=os.environ["AZURE_CLIENT_ID"])
              if os.environ.get("RUNNING_IN_AZURE") else DefaultAzureCredential())

token_provider = get_bearer_token_provider(credential, "https://cognitiveservices.azure.com/.default")
llm = OpenAI(base_url=f"{os.environ['AOAI_ENDPOINT']}/openai/v1/", api_key=token_provider)

search = SearchClient(endpoint="https://srch-documind-prod.search.windows.net",
                      index_name="support-kb", credential=credential)

RERANK_FLOOR = 1.5   # coarse on purpose; the score distribution can drift

def embed(text: str) -> list[float]:
    resp = llm.embeddings.create(model="<embedding-deployment>", input=text, dimensions=1024)
    return resp.data[0].embedding

def hybrid_retrieve(question: str, product_version: str, tenant_id: str, top_n: int = 5):
    codes = extract_identifiers(question)
    # Put identifiers first so BM25 and the ranker both see them, even after any rewrite.
    search_text = " ".join(codes + [question])
    results = search.search(
        search_text=search_text,
        search_fields=["content", "title", "codes"],
        vector_queries=[VectorizedQuery(vector=embed(question), k_nearest_neighbors=50,
                                        fields="contentVector", weight=1.0)],
        filter=f"tenant_id eq '{tenant_id}' and product_version eq '{product_version}'",
        query_type=QueryType.SEMANTIC,
        semantic_configuration_name="support-semantic",
        scoring_profile="codes-first",
        top=50,
        select=["chunk_id", "title", "content", "codes"],
    )
    ranked = [r for r in results if (r.get("@search.reranker_score") or 0) >= RERANK_FLOOR]
    ranked.sort(key=lambda r: r["@search.reranker_score"], reverse=True)
    return ranked[:top_n]
```

The tenant and version values must come from your own authenticated context, never from the user's text, and should be validated before they go into an OData string. Native document-level permissions are a better option for per-user access; see [Chapter 10](#rag-memory-security).

**C# (.NET 10).** The same query with `Azure.Search.Documents`:

```csharp
using Azure.Identity;
using Azure.Search.Documents;
using Azure.Search.Documents.Models;
using OpenAI;
using OpenAI.Embeddings;
using System.ClientModel.Primitives;

var credential = builder.Environment.IsDevelopment()
    ? (Azure.Core.TokenCredential)new DefaultAzureCredential()
    : new ManagedIdentityCredential(ManagedIdentityId.FromUserAssignedClientId(config["AZURE_CLIENT_ID"]));

// OpenAI v1 endpoint on Azure with an Entra token. Shape only — check the current docs.
var openAi = new OpenAIClient(
    new BearerTokenPolicy(credential, "https://cognitiveservices.azure.com/.default"),
    new OpenAIClientOptions { Endpoint = new Uri($"{config["AOAI_ENDPOINT"]}/openai/v1/") });
EmbeddingClient embeddings = openAi.GetEmbeddingClient("<embedding-deployment>");

var search = new SearchClient(new Uri("https://srch-documind-prod.search.windows.net"), "support-kb", credential);

async Task<IReadOnlyList<SupportChunk>> HybridRetrieveAsync(
    string question, string productVersion, string tenantId, CancellationToken ct)
{
    var codes = Identifiers.Extract(question);
    var vector = (await embeddings.GenerateEmbeddingAsync(question,
        new EmbeddingGenerationOptions { Dimensions = 1024 }, ct)).Value.ToFloats();

    var options = new SearchOptions
    {
        Size = 50,
        QueryType = SearchQueryType.Semantic,
        ScoringProfile = "codes-first",
        Filter = SearchFilter.Create($"tenant_id eq {tenantId} and product_version eq {productVersion}"),
        SemanticSearch = new() { SemanticConfigurationName = "support-semantic" },
        VectorSearch = new()
        {
            Queries = { new VectorizedQuery(vector) { KNearestNeighborsCount = 50, Fields = { "contentVector" } } }
        }
    };
    options.SearchFields.Add("content"); options.SearchFields.Add("title"); options.SearchFields.Add("codes");

    var response = await search.SearchAsync<SupportChunk>(string.Join(' ', codes.Append(question)), options, ct);
    var kept = new List<(double Score, SupportChunk Doc)>();
    await foreach (var r in response.Value.GetResultsAsync())
        if (r.SemanticSearch?.RerankerScore is double s && s >= 1.5) kept.Add((s, r.Document));

    return [.. kept.OrderByDescending(k => k.Score).Take(5).Select(k => k.Doc)];
}

public sealed record SupportChunk(string chunk_id, string title, string content, string[] codes);
```

`SearchFilter.Create` escapes interpolated values, which is the .NET answer to OData injection.

### 4. Multi-query with client-side RRF and one rerank

For the contract route, the LLM writes three variants. Each runs as a hybrid query **without** the semantic ranker, the lists are fused on the client with k = 60, and the merged top 50 go to Cohere Rerank v4.0 once.

```python
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pydantic import BaseModel

class Variants(BaseModel):
    queries: list[str]

def make_variants(question: str) -> list[str]:
    resp = llm.responses.parse(
        model="<fast-rewrite-deployment>",
        input=[{"role": "developer", "content":
                "Write 3 different search queries for the question. Keep every identifier, clause "
                "number and defined term exactly as written. Expand acronyms in brackets."},
               {"role": "user", "content": question}],
        text_format=Variants,
    )
    return [question] + resp.output_parsed.queries[:3]

def rrf_fuse(ranked_lists: list[list[str]], k: int = 60) -> list[tuple[str, float]]:
    scores: dict[str, float] = defaultdict(float)
    for ranked in ranked_lists:
        for rank, chunk_id in enumerate(ranked, start=1):
            scores[chunk_id] += 1.0 / (k + rank)
    return sorted(scores.items(), key=lambda kv: kv[1], reverse=True)

def contract_retrieve(question: str, tenant_id: str) -> list[dict]:
    variants = make_variants(question)
    def one(q: str) -> list[dict]:
        return list(contracts.search(           # SearchClient for contracts-v2
            search_text=" ".join(extract_identifiers(q) + [q]),
            vector_queries=[VectorizedQuery(vector=embed(q), k_nearest_neighbors=50, fields="contentVector")],
            filter=f"tenant_id eq '{tenant_id}'", top=50, select=["chunk_id", "content"]))
    with ThreadPoolExecutor(max_workers=len(variants)) as pool:
        lists = list(pool.map(one, variants))
    by_id = {d["chunk_id"]: d for docs in lists for d in docs}
    fused = rrf_fuse([[d["chunk_id"] for d in docs] for docs in lists])[:50]
    return cohere_rerank(question, [by_id[cid] for cid, _ in fused], top_n=5)
```

The Cohere call is a plain HTTPS request to the Foundry deployment. The route and payload below are shape only — check the current docs for the model's endpoint, request body and response fields.

```python
import httpx

def cohere_rerank(query: str, docs: list[dict], top_n: int = 5) -> list[dict]:
    token = credential.get_token("https://cognitiveservices.azure.com/.default").token
    body = {"model": "<cohere-rerank-v4-fast-deployment>", "query": query,
            "documents": [d["content"][:4000] for d in docs], "top_n": top_n}
    r = httpx.post(f"{os.environ['FOUNDRY_ENDPOINT']}/<rerank-route>", json=body,
                   headers={"Authorization": f"Bearer {token}"}, timeout=5.0)
    r.raise_for_status()
    return [docs[item["index"]] | {"rerank_score": item["relevance_score"]} for item in r.json()["results"]]
```

```csharp
using System.Diagnostics;

// Client-side RRF in C#: the same 12 lines you'd unit-test against the worked table.
static IReadOnlyList<(string Id, double Score)> RrfFuse(IEnumerable<IReadOnlyList<string>> lists, int k = 60)
{
    var scores = new Dictionary<string, double>();
    foreach (var list in lists)
        for (int rank = 1; rank <= list.Count; rank++)
            scores[list[rank - 1]] = scores.GetValueOrDefault(list[rank - 1]) + 1.0 / (k + rank);
    return [.. scores.OrderByDescending(kv => kv.Value).Select(kv => (kv.Key, kv.Value))];
}

// Unit test: reproduce the worked fusion table.
var bm25 = new[] { "A", "D", "E", "B", "G" };
var vec = new[] { "B", "C", "F", "G", "x5", "D", "x7", "x8", "A" };
var fused = RrfFuse([bm25, vec]);
Debug.Assert(fused[0].Id == "B" && fused[3].Id == "A");
Debug.Assert(Math.Abs(fused[0].Score - 0.03202) < 1e-5);
```

### 5. HyDE as an extra vector query, never a replacement

```python
def hyde_retrieve(question: str, tenant_id: str):
    draft = llm.responses.create(
        model="<fast-rewrite-deployment>",
        input=[{"role": "developer", "content":
                "Write a 120-word passage, in the style of a commercial contract, that would answer "
                "the question. Do not invent party names. It will only be used for search."},
               {"role": "user", "content": question}],
        max_output_tokens=200,
    ).output_text
    return contracts.search(
        search_text=" ".join(extract_identifiers(question) + [question]),     # BM25 stays on the real question
        vector_queries=[
            VectorizedQuery(vector=embed(question), k_nearest_neighbors=50, fields="contentVector", weight=1.0),
            VectorizedQuery(vector=embed(draft), k_nearest_neighbors=50, fields="contentVector", weight=0.5),
        ],
        filter=f"tenant_id eq '{tenant_id}'",
        query_type=QueryType.SEMANTIC, semantic_configuration_name="contracts-semantic", top=50)
```

Three lists are fused here: the text query, the question vector and the HyDE vector at half weight. If HyDE drifts, it can only nudge the fusion, not take it over.

### 6. The golden-set check: recall@k and MRR

This is the script Gitanjali runs on every retrieval change. It's deliberately small. A full evaluation harness belongs to the [LLMOps and AI Evaluation track](#llmops-story).

```python
import json, statistics, time

def evaluate(retrieve, golden_path: str = "golden_support.jsonl", ks=(5, 50)):
    rows = [json.loads(line) for line in open(golden_path, encoding="utf-8")]
    recall = {k: [] for k in ks}; rr = []; latency = []
    for row in rows:                    # {"q": "...", "relevant": ["KB-1187#3"], "version": "4.x"}
        start = time.perf_counter()
        ids = [d["chunk_id"] for d in retrieve(row["q"], row["version"])]
        latency.append((time.perf_counter() - start) * 1000)
        relevant = set(row["relevant"])
        for k in ks:
            recall[k].append(1.0 if relevant & set(ids[:k]) else 0.0)
        first = next((i for i, cid in enumerate(ids[:10], start=1) if cid in relevant), None)
        rr.append(1.0 / first if first else 0.0)
    p95 = statistics.quantiles(latency, n=20)[18]
    return {**{f"recall@{k}": round(statistics.mean(v), 3) for k, v in recall.items()},
            "mrr@10": round(statistics.mean(rr), 3), "p95_ms": round(p95)}
```

For recall@50 to mean anything, the function under test must return the full candidate list (before the top-5 cut). Gitanjali's harness calls a variant of `hybrid_retrieve` with `top_n=50`.

```csharp
// The same metrics in C#, for teams whose CI runs .NET.
static (double RecallAt5, double Mrr) Score(IEnumerable<(IReadOnlyList<string> Ranked, HashSet<string> Relevant)> runs)
{
    var list = runs.ToList();
    double recall5 = list.Average(r => r.Ranked.Take(5).Any(r.Relevant.Contains) ? 1.0 : 0.0);
    double mrr = list.Average(r =>
    {
        int i = r.Ranked.Take(10).ToList().FindIndex(r.Relevant.Contains);
        return i < 0 ? 0.0 : 1.0 / (i + 1);
    });
    return (recall5, mrr);
}
```

### 7. Where it sits in the platform

```mermaid
flowchart LR
  U["Support agent"] --> APIM["API Management<br/>apim-documind"]
  APIM --> API["Retrieval API<br/>Azure Container Apps"]
  API --> AOAI["Azure OpenAI<br/>embeddings and rewrite"]
  API --> SRCH["Azure AI Search<br/>srch-documind-prod"]
  API --> COH["Cohere Rerank v4.0<br/>Foundry deployment"]
  API --> REDIS["Azure Managed Redis<br/>query and embedding cache"]
  API --> GEN["Azure OpenAI<br/>generation"]
  ID["Microsoft Entra ID"] -.-> API
  KV["Key Vault"] -.-> API
```

*One managed identity for the retrieval API, with data-plane roles on Search and the model deployments. No keys. Cohere is only on the contract route.*

The identity setup follows [Managed identity to Search, OpenAI and Cosmos DB](#sec-managed-identity). Caching repeated query embeddings and frequent queries in Azure Managed Redis saves the embedding call on popular questions; the caching patterns are in [Distributed caching](#sd-caching).

### Production checklist

- [ ] Every index with identifiers has a dedicated identifier field, filled at ingestion by reviewed regular expressions, with a keyword-style analyzer.
- [ ] Queries pass extracted identifiers through untouched, before and after any LLM rewrite.
- [ ] Hybrid search is the default: text over content, title and codes, plus one vector query with k = 50.
- [ ] The reranker (semantic ranker or Cohere Rerank v4.0) rescores the top 50; the prompt gets the top 5.
- [ ] Thresholds use `@search.rerankerScore` (coarse, around 1.5–2.0), never the fused `@search.score`.
- [ ] A low top reranker score is logged and passed downstream as "low confidence" (see Chapter 8).
- [ ] Filters carry tenant, version and effective-date rules; scoring profiles carry preferences only.
- [ ] Filter values come from the authenticated context and are escaped (`SearchFilter.Create`, or validated strings in Python).
- [ ] Multi-query, HyDE and step-back run only on routes where the golden set proves a gain.
- [ ] Multi-query fuses on the client and reranks once.
- [ ] A 60-question golden set, labelled by domain owners, runs on every retrieval change: recall@5, recall@50, MRR@10 and p95.
- [ ] `debug` subscores are captured for a sample of production queries, so rank problems can be diagnosed.
- [ ] Semantic ranker throttling (concurrent requests per search unit) is part of capacity planning.
- [ ] A calendar reminder exists to re-evaluate the reranker before Cohere Rerank v4.0 retires on 2027-09-14.
- [ ] All calls use managed identity; no Search admin keys or model keys in configuration.

## War stories

> **War story:** *The rewrite that ate the code.* A team added an LLM rewrite step to "clean up" support tickets before search. Overall answer quality looked better in a quick demo. Two weeks later, error-code tickets were failing far more often than before. The rewrite prompt said "remove noise such as ticket IDs and log fragments", and the model treated error codes as log fragments. **Lesson:** extract identifiers with code, not with a prompt, and re-run the golden set after every prompt change to the retrieval path, because a rewrite prompt is part of the retriever.

> **War story:** *The threshold that moved.* A team blocked answers whenever the top `@search.rerankerScore` was below 2.4, a value tuned carefully on a test set. After a service-side model update, scores across the board shifted slightly down, and the bot started refusing a quarter of legitimate questions. Nothing in their code had changed. **Lesson:** reranker scores are calibrated for ranking, not as a stable probability. Use coarse thresholds, monitor the share of low-confidence answers weekly, and alert on sudden changes.

> **War story:** *Reranking the wrong 50.* Another team added a cross-encoder to a vector-only pipeline and celebrated a jump in MRR. Their complaint rate barely moved. The golden set had been built from questions the vector search already answered well, so recall@50 looked high. Real complaints were about part numbers that never reached the top 50. **Lesson:** build the golden set from **failures** as well as successes, and always report recall@50 next to recall@5. You can't rerank what you didn't retrieve.

## Interview corner

These questions are expanded, with follow-ups, in the Tier 2 interview bank ([Interview bank · Tier 2](#rag-interview-tier2)).

**Q1. Why does pure vector search miss exact identifiers like error codes, and what do you do about it?**

An embedding model breaks a code like `ERR-9042B` into meaningless subword pieces, has never learned what that specific code means, and pools a 400-token chunk into one vector where the 5-token code barely registers. Similarity is smooth, so `ERR-9042A` looks almost identical. BM25 handles it well because a token that appears in 12 chunks out of 200,000 has a very high IDF. So I run hybrid search, index identifiers in their own field with an analyzer that keeps them whole, extract identifiers from the query with regular expressions, and add a reranker so exact matches rise to the top.

**Q2. Explain reciprocal rank fusion. Why k = 60?**

RRF ignores each retriever's raw scores, which live on incompatible scales, and gives each document 1/(k + rank) from each list it appears in, summed across lists. k = 60 comes from Cormack, Clarke and Büttcher's 2009 SIGIR paper, where it was fixed in a pilot and not tuned further, and Azure AI Search uses the same value. A large k flattens the curve, so a document found by both retrievers beats one ranked first by only one. RRF improves recall into the candidate set; it doesn't guarantee the best document is first, which is the reranker's job.

**Q3. Bi-encoder vs cross-encoder: where does each belong?**

A bi-encoder embeds query and document separately, so documents can be encoded once at index time and searched with ANN over millions of chunks. It's fast but never sees the two texts together. A cross-encoder reads the query and one document as a single input with full attention, so it catches exact matches, negations and near-miss identifiers, but it can't precompute anything. So bi-encoders (plus BM25) do stage one over the whole corpus, and a cross-encoder reranks the top 50 in stage two. On Azure that's the semantic ranker inside AI Search, or Cohere Rerank v4.0 when candidates come from other stores.

**Q4. When would you use HyDE, and when would you avoid it?**

HyDE (Gao, Ma, Lin and Callan, arXiv 2212.10496) generates a hypothetical answer and searches with its embedding, because answers look more like documents than questions do. I use it when plain-language questions hit a formal corpus, like legal contracts, and I add it as an extra vector query at reduced weight, never as a replacement. I avoid it for identifiers, numbers and dates, where the fake answer invents exactly the details that matter, and on latency-sensitive routes, because it puts an LLM generation before search.

**Q5. How do you prove a retrieval change helped?**

A small golden set of real questions, labelled with the correct chunks by domain owners, including past failures. I report recall@50 (does stage one find it), recall@5 (does it reach the prompt), MRR (is it near the top) and p95 latency. The gap between recall@50 and recall@5 tells me whether to invest in reranking or in stage one. Answer-level scoring with LLM judges and CI gates is the next layer, which the [LLMOps and AI Evaluation track](#llmops-story) covers.

## Check your understanding

1. **Recall:** why does a token that appears in 12 chunks out of 200,000 dominate a BM25 score?

<details><summary>Answer</summary>

IDF. Its IDF is about 9.68, eight times that of a common word like "error" (1.20). Rarity is evidence, so one rare code can outweigh several common words.

</details>

2. **What happens if** you threshold on the fused `@search.score` of a hybrid query to decide "no good answer"?

<details><summary>Answer</summary>

You get random refusals. RRF scores are tiny (at most about 1/61 per list) and their range depends on how many lists were fused, so a fixed threshold means different things on different queries. Threshold coarsely on `@search.rerankerScore` instead.

</details>

3. **What happens if** the identifier field uses a plain keyword analyzer and a user types `err-9042b` in lower case?

<details><summary>Answer</summary>

No exact match: a keyword analyzer keeps case. Normalise identifiers to one case at ingestion and at query time, or use a custom analyzer with a lowercase filter.

</details>

4. **Which would you choose:** a reranker or a better first stage, when recall@50 is 0.70 and recall@5 is 0.62?

<details><summary>Answer</summary>

The first stage. The small gap between recall@50 and recall@5 says ranking is already doing well with what it gets; the problem is that the right chunk often isn't among the 50 at all. A reranker can't promote what wasn't retrieved.

</details>

5. **Which would you choose:** a filter or a scoring profile, to keep one tenant's chunks out of another tenant's answers?

<details><summary>Answer</summary>

A filter, always, from the authenticated context. A scoring profile only reorders; the other tenant's chunks would still be eligible to appear.

</details>

6. **What happens if** HyDE replaces the original query on an identifier question?

<details><summary>Answer</summary>

The model writes a plausible passage with an invented or generic fix, and the search lands near whatever it guessed. The real `ERR-9042B` article can drop out entirely. Keep BM25 and the original query vector; add HyDE only as an extra, lower-weight vector query.

</details>

## Key takeaways

1. **Vector search finds meaning; BM25 finds words.** Identifiers, SKUs, clause numbers and acronyms need the words.
2. **BM25 rewards rarity (IDF) and saturates repetition (TF with k1 and b).** That's why one rare code token can decide a ranking.
3. **Analyzers decide what a term is.** Give identifiers their own field with an analyzer that keeps them whole.
4. **Hybrid search with RRF (k = 60) is the default.** It fuses ranks, not scores, and it's a recall tool.
5. **Rerank the top 50 to pick the top 5.** The semantic ranker (0–4) or Cohere Rerank v4.0 provides the precision that fusion can't.
6. **Transform queries deliberately.** Deterministic extraction always, one fast rewrite for follow-ups, and multi-query, HyDE or step-back only where measured.
7. **Filters exclude; scoring profiles prefer.** Never use a boost as a security control.
8. **Measure with recall@50, recall@5 and MRR on a golden set** built from real failures, and fit everything into a latency budget.

## Sources

- Gordon V. Cormack, Charles L. A. Clarke, Stefan Büttcher: [Reciprocal Rank Fusion outperforms Condorcet and individual Rank Learning Methods](http://cormack.uwaterloo.ca/cormacksigir09-rrf.pdf), SIGIR 2009, pp. 758–759, DOI 10.1145/1571941.1572114
- Luyu Gao, Xueguang Ma, Jimmy Lin, Jamie Callan: [Precise Zero-Shot Dense Retrieval without Relevance Labels](https://arxiv.org/abs/2212.10496) (HyDE), arXiv 2212.10496
- Huaixiu Steven Zheng and others: [Take a Step Back: Evoking Reasoning via Abstraction in Large Language Models](https://arxiv.org/abs/2310.06117), arXiv 2310.06117 (not part of this track's fact check; verify details)
- Thibault Formal, Benjamin Piwowarski, Stéphane Clinchant: [SPLADE: Sparse Lexical and Expansion Model for First Stage Ranking](https://arxiv.org/abs/2107.05720), arXiv 2107.05720
- Omar Khattab, Matei Zaharia: [ColBERT: Efficient and Effective Passage Search via Contextualized Late Interaction over BERT](https://arxiv.org/abs/2004.12832), arXiv 2004.12832
- Nelson F. Liu and others: [Lost in the Middle: How Language Models Use Long Contexts](https://arxiv.org/abs/2307.03172), arXiv 2307.03172
- Microsoft Learn: [Hybrid search scoring (RRF)](https://learn.microsoft.com/en-us/azure/search/hybrid-search-ranking)
- Microsoft Learn: [Semantic ranking in Azure AI Search](https://learn.microsoft.com/en-us/azure/search/semantic-search-overview)
- Microsoft Learn: [Relevance in vector search](https://learn.microsoft.com/en-us/azure/search/vector-search-ranking) and [Create a vector index](https://learn.microsoft.com/en-us/azure/search/vector-search-how-to-create-index)
- Microsoft Learn: [Service limits for Azure AI Search](https://learn.microsoft.com/en-us/azure/search/search-limits-quotas-capacity)
- Microsoft Learn: [Foundry models sold directly by Azure](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure) (Cohere Rerank v4.0 and v5) and [Model retirement schedule](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirement-schedule)
- Microsoft Learn: [Azure OpenAI v1 API lifecycle](https://learn.microsoft.com/en-us/azure/foundry/openai/api-version-lifecycle)
- Microsoft Learn: Azure AI Search documentation on scoring profiles, analyzers and vector filter modes (check the current docs for your API version)
- Stephen Robertson, Hugo Zaragoza: *The Probabilistic Relevance Framework: BM25 and Beyond*, Foundations and Trends in Information Retrieval, 2009
