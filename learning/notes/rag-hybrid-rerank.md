---
title: Chapter 7 · Hybrid search, query transformation and reranking
track: RAG and LLM Applications
date: 2026-12-02
summary: Why pure vector search missed the error code ERR-9042B, how BM25 scores words with IDF and TF saturation, how reciprocal rank fusion with k = 60 merges keyword and vector results, when query rewriting, multi-query, HyDE and step-back prompting help, how a two-stage retriever (top 50 candidates, then the semantic ranker or Cohere Rerank v4.0, then the top 5) fits a latency budget, and how to prove the gain with recall@k and MRR on a small golden set.
---

A customer types one exact error code. Back come friendly articles about sync, about updates and about nearly everything else. Only the code itself is nowhere. After this chapter, you can join search by meaning with search by exact words. You can also repair a weak question, and prove with numbers that the right page is near the top.

## Learning objectives

After reading this page, you'll be able to:

- Explain why vector search can miss codes and acronyms.
- Describe how BM25 and rank fusion work.
- Choose when to rewrite or expand a question.
- Prove the gain with recall@k and MRR.

## In short

Vector search finds text that **means** the same thing as the question. Keyword search finds text that **says** the same thing. Most real questions need both. Some questions (error codes, SKUs, clause numbers, short forms) need the second much more than the first.

This chapter fixes DocuMind's month-6 crisis. The support bot could not find the one article about `ERR-9042B`. The fix has four layers, cheapest first:

1. **Make the keyword side work.** Index each code as one whole token (word unit). Then BM25 can match `ERR-9042B` exactly and give it a high score because it is rare.
2. **Run keyword and vector search together and join the lists** with reciprocal rank fusion (RRF). Each list gives `1 / (k + rank)` per document, with **k = 60** (Cormack, Clarke and Büttcher, SIGIR 2009). Azure AI Search does this for you in a hybrid query.
3. **Change the query when the user's words are the problem.** Use rewriting, multi-query expansion, HyDE or step-back prompting. Use each one only where it is worth the extra time.
4. **Rank a wide set of candidates again with a slower, smarter model** (reranking). Take the top 50, score them again with the semantic ranker (scores 0–4) or Cohere Rerank v4.0, and send the top 5 to the LLM.

Then you **measure** it, because every one of these layers can make things worse. A golden set (test questions with known answers) of 60 questions, recall@5, recall@50 and MRR are enough for design decisions. The [LLMOps and AI Evaluation track](#llmops-story) covers evaluation fully.

Key facts to remember (as of December 2026):

- Azure AI Search is now called **Foundry IQ (Azure AI Search)**. The current GA REST API is `2026-10-01`.
- RRF runs when more than one query runs (text plus vector, or several vector fields). Its constant is **k = 60**. This is different from the vector query's `k`.
- The **semantic ranker** ranks only the **top 50** results again. It returns `@search.rerankerScore` from **0 to 4**. Its query rewrite feature (up to 10 versions) is still **preview**.
- **Cohere Rerank v4.0** (`-pro` and `-fast`) is GA and sold by Azure in Foundry. v5 is preview.

> 🔗 **Deep dive:** are BM25, HNSW, hybrid search or the semantic ranker new to you? Then first read [Semantic search and vector stores](#azure-semantic-search) in the Azure AI Playbook. It is the beginner start.
> This chapter goes deeper. The list of query change patterns is in [Part 1: Fix the question before you search](#azure-rag-patterns/h-part-1-fix-the-question-before-you-search-pre-retrieval).

## Words you need

| Word | Simple meaning |
|---|---|
| Chunk | A small piece of a document |
| Vector search | Search by meaning, using lists of numbers |
| Keyword search / BM25 | Search by exact words; BM25 is the usual score |
| Token | A word or word part that the software counts |
| Hybrid search | Keyword search and vector search together |
| RRF | A way to join two ranked lists using only positions |
| Reranker | A second model that sorts the best results again |
| Analyzer | The part that cuts text into words for keyword search |
| Recall@5 | How often the right chunk is in the top 5 |
| MRR | A score that is higher when the right chunk is near the top |
| Golden set | Test questions with known correct answers |
| Latency / p95 | Response time; 95 of 100 requests are faster than p95 |

## The production AI failure

Follow one error code through a Monday. Every answer in this story names real sources. At 15:00, count what that was worth.

### Month 6, Monday 08:40: the code nobody could find

DocuMind's support bot has been live since month 2. **Pankaj**'s support agents use it on every ticket. It answers questions like "how do I share a folder with an external user?" well, and his team trusts it.

On Monday morning, one of DocuMind's largest customers gets an update to the desktop app. By 08:40 the first ticket arrives: "Sync stopped, error ERR-9042B after the 4.2 update." A support agent pastes the message into the bot.

The bot answers with confidence. It explains general sync fixes and ends with: "If the problem persists, uninstall and reinstall the client."

There is an article about exactly this error. It is `KB-1187`, written by a senior engineer two weeks earlier. Its first line is in bold: **do not reinstall; reinstalling deletes unsynced offline drafts. Clear the token cache instead.**

The bot never found `KB-1187`. By 15:00, 37 tickets have followed the bot's advice, and 11 customers have lost offline drafts.

At 15:20 Pankaj stops the bot for sync questions. He walks to Anjali's desk with two windows open side by side. On the left is the bot's answer, with links to three real articles.

On the right is `KB-1187`, with the bold warning first. "Every citation checks out," he says. "It just never opened the one page that mattered." One of the 11 customers had written a week of field reports offline on a laptop, on trains. Now that customer has nothing left.

### Tuesday: the room

**Vikram** calls the team together. **Anjali**, who owns search, has already made the problem happen again:

- The query "ERR-9042B sync fails after 4.2 update" returns five chunks about sync failures in general. `KB-1187` is ranked **9th** in the vector results. The prompt only takes the top 5.
- The query "ERR-9042B" alone returns `KB-1186` in first place. That is the article about `ERR-9042A`, a licence error.

Nobody blames **Nikhil**, whose first pipeline used only one vector index. The contracts got a new index with word search in month 4. The support articles are still waiting for theirs. Vikram says, before anyone else can: "We built a search engine that works by meaning, and we asked it an exact-word question. The system allowed it."

Anjali has a list of other failures. Support, legal and product had reported them, but nobody had connected them:

- **Rekha** asked the contract bot about "clause 14.2(b)" of a master agreement. It returned 14.3 and 12.4(b), which are about similar topics. Word search is on there, but it cuts "14.2(b)" into pieces.
- **Divya**'s team asked about the product code (SKU) `DM-PRO-4410` and got the manual for `DM-PRO-4401`.
- Questions with short forms such as "DPA", "SCCs" and "RPO" returned unclear, general chunks.
- Questions in German about an English policy found the right policy, but the right clause wasn't in the first five.

```mermaid
timeline
  title Month 6, the ERR-9042B incident
  section Monday
    08.40 : First ticket mentions ERR-9042B after the 4.2 update
    08.45 : The bot advises reinstalling the client
    11.30 : Ten tickets, all with the same bot answer
    15.00 : 37 tickets and 11 customers with lost offline drafts
    15.20 : Pankaj pauses the bot for sync questions
  section Tuesday
    09.00 : Anjali reproduces it, KB-1187 is ranked 9th
    10.30 : Root cause, vector-only retrieval and top-5 cut-off
    14.00 : Plan agreed, hybrid search, code analyzer and a reranker
  section Week 2
    Friday : Golden set of 60 queries built from real tickets
  section Week 3
    Thursday : Hybrid plus semantic ranker ships behind a flag
```

*The bot did not make things up. It answered honestly from the wrong five chunks.*

That last point matters. Every safety rule DocuMind added in [Chapter 3](#rag-context-engineering) was working. The model cited its sources, and the sources were real. The failure happened earlier, at **retrieval** (finding the chunks). No prompt change can fix a document that never reached the prompt.

### The failure taxonomy

Anjali puts the reported failures into groups. Each group needs a different fix:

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

*Five kinds of miss. Hybrid search fixes the first two, query changes fix the third, and reranking fixes the fourth and fifth.*

> **Mini-challenge:** three new reports arrive on Wednesday. Put each one in its branch of the mind map. (1) "Asked about SSO, got nothing useful", but the article is titled "Single sign-on setup". (2) "Asked about firmware `DM-PRO-4410`, got the 4401 manual." (3) "The right article was there, at rank 7."

<details><summary>Answer</summary>

(1) **Short and rare terms**: a short form that the article never writes. Add the long form to the query (from a glossary, a word list), plus hybrid search. (2) **Exact identifiers**: a field for codes with an analyzer that keeps SKUs whole, then the reranker. (3) **Ranking depth**: the article was found, but too low, so this is the reranker's job.

Three reports, three different fixes. That is why Anjali sorts before she builds.

</details>

## Under the hood

You combine keyword search with vector search, then rerank the best results. **Reranking** means a second, more careful model sorts a short list again.

> [!IMPORTANT]
> Reranking can't fix what search never found. Check that the right chunk is in the first list.

### Two kinds of search, two kinds of memory

Think of two librarians.

The first has read every book and remembers what each one is **about**. Ask her for "something on why sync breaks after updates" and she brings you the right shelf, even if no book uses those words.

But ask her for "the leaflet with code ERR-9042B on it" and she gives you the sync error leaflet that she remembers best. She stores the main idea, not the exact letters.

The second librarian has a card index. Every word in every book has a card that lists where it appears. He does not understand meaning at all.

Ask him about "why sync breaks" and he finds every page with "sync" and "breaks", including a page about a broken sync cable. But ask him for `ERR-9042B` and he finds the one page that has it, in a second.

He also tells you it is rare, so it matters.

The first librarian is **dense vector search**. The second is **sparse keyword search**. In Azure AI Search, Elasticsearch, OpenSearch and Lucene, this means **BM25**. The rest of this chapter makes both librarians work on every question. Then a third, slower expert checks their choices.

**In plain English:** there are two ways to decide that a passage matches a question. One compares **meanings**, so different words can still match. The other compares **words**, so the exact text must appear. Each one is blind where the other can see.

But real librarians can talk to each other ("you take the codes, I'll take the unclear ones"). The two search methods never talk. Each makes its own ranked list. The only contact is the joining step later in this chapter, and it uses only ranks.

**A real example.** Four questions from DocuMind's month-6 logs, and which librarian finds the right chunk in the top 5 (from Anjali's tests; example data):

| Question | Vector librarian | Keyword librarian | Why |
|---|---|---|---|
| "ERR-9042B sync fails after 4.2 update" | No (rank 9) | Yes (rank 1) | One rare code decides it |
| "Why does my laptop stop syncing after updates?" | Yes | No | The article says "client" and "upgrade", never "laptop" or "updates" |
| "DM-PRO-4410 firmware notes" | No (4401 wins) | Yes, with the right analyzer | Near-identical codes look alike as vectors |
| German question, English policy | Yes, with multilingual embeddings | No | No shared words at all |

> **Where this stops:** "meaning versus words" is a useful split, not a law. Vectors do carry some exact-word signal. BM25 with stemming (cutting words to their root) catches some word changes. What the split predicts well is the **failure** pattern: vector search fails on rare codes, keyword search fails on different wording and other languages.

**Edge cases and exceptions:**

- **Famous codes work fine.** "HTTP 404" or "ISO 27001" appeared millions of times in training text, so their vectors carry meaning. It is **your** codes, created last quarter, that vectors cannot place.
- **Very short queries** ("VPN") are hard for both. The keyword side matches thousands of chunks. The vector side mixes several meanings. Adding more words to the query helps more than either search method.

### How BM25 works

BM25 ("Best Matching 25", from the Okapi research system in the 1990s) scores a document for a query. It adds a score for each query word. Each word's score has two parts:

- **IDF (inverse document frequency):** how rare the word is in the whole index. Rare words carry more information.
- **TF with saturation:** how often the word appears in this document. Each extra time adds less. It is adjusted for document length.

**In plain English:** BM25 gives a passage points for every query word it contains. Rare words are worth a lot and common words almost nothing. Saying a word ten times earns only a little more than saying it twice.

**An everyday picture:** finding someone in a phone book. "Smith" does not help much: there are pages of them. "Wojciechowska" gives you one line.

A rare surname is **evidence**. A common one is noise. That is IDF.

A phone book has only one entry per person, though. A chunk can repeat a word to look more relevant. That is why BM25 also needs the saturation part.

The usual formula is:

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

Azure AI Search uses BM25 for full-text relevance, and the usual defaults are k1 = 1.2 and b = 0.75. You can change both for each index through the similarity setting. The exact property names and allowed values are in the docs, so check the current docs before you change them.

#### IDF: why a rare term wins

Take the `support-kb` index with **200,000 chunks**. Here are example counts for the words in Pankaj's query, after the analyzer has cut the text into tokens (more on that soon):

| Token | Chunks containing it, n | IDF = ln(1 + (N − n + 0.5)/(n + 0.5)) |
|---|---|---|
| `error` | 60,000 | 1.204 |
| `err` | 41,000 | 1.585 |
| `update` | 30,000 | 1.897 |
| `sync` | 18,000 | 2.408 |
| `fails` | 9,000 | 3.101 |
| `9042b` | 12 | **9.680** |

*N = 200,000. Counts are illustrative; the arithmetic is exact.*

A token that appears in 12 chunks out of 200,000 is worth eight times as much as "error". That is why keyword search finds codes: **rarity is evidence**. A dense embedding has nothing like this table.

#### TF saturation: why ten mentions aren't ten times better

The second part stops a chunk that repeats a word from getting a very high score. With k1 = 1.2 and a chunk of average length, the TF factor `f × 2.2 / (f + 1.2)` grows like this:

| Times the term appears, f | TF factor, average length | TF factor, chunk twice average length | TF factor, chunk half average length |
|---|---|---|---|
| 1 | 1.000 | 0.710 | 1.257 |
| 2 | 1.375 | 1.073 | 1.600 |
| 3 | 1.571 | 1.294 | 1.760 |
| 5 | 1.774 | 1.549 | 1.913 |
| 10 | 1.964 | 1.818 | 2.047 |
| 20 | 2.075 | 1.991 | 2.120 |

*The factor can never be more than k1 + 1 = 2.2. Long chunks need the word more times to get the same score. That is what b = 0.75 does.*

It is like a job interview. The first time a candidate mentions Kubernetes, you learn a lot. The tenth time, you learn almost nothing new. BM25 puts that idea into maths.

#### The worked example

Query: "ERR-9042B sync fails". Assume the analyzer makes the tokens `err`, `9042b`, `sync` and `fails`. There are two chunks, both of average length:

- **Chunk A** (`KB-1187`, the right answer) contains `err` twice, `9042b` twice, `sync` once and `fails` zero times.
- **Chunk B** (`KB-0420`, a general sync article) contains `sync` three times and `fails` twice, and no error code.

| Token | IDF | Chunk A: f, TF factor, contribution | Chunk B: f, TF factor, contribution |
|---|---|---|---|
| `err` | 1.585 | 2, 1.375, **2.179** | 0, 0, 0 |
| `9042b` | 9.680 | 2, 1.375, **13.310** | 0, 0, 0 |
| `sync` | 2.408 | 1, 1.000, **2.408** | 3, 1.571, **3.783** |
| `fails` | 3.101 | 0, 0, 0 | 2, 1.375, **4.264** |
| **Total** | | **17.897** | **8.047** |

*Chunk A wins by more than double, mostly because of one rare token. This is exactly what the vector index could not do.*

> **Aha!** BM25's scores have no fixed scale. 17.9 means nothing alone. It only means "more than 8.0 for this query". That is why you cannot simply add BM25 scores to cosine similarities. And that is why joining the lists uses **ranks** instead.

> **Where this stops:** BM25 only counts words that are **really there**, after the analyzer has processed them. It knows nothing about synonyms, different wording or other languages. IDF is only as good as the data behind it. If you change the data a lot (for example, upload many release notes), the same query can rank differently tomorrow with no code change.

**Edge cases and exceptions:**

- **Counts per shard (part of the index).** On an index with several partitions, Azure AI Search counts words for each shard separately by default. So the same chunk can get a slightly different score in a different place. A query option to use counts from the whole index exists (`scoringStatistics`). Check the current docs before you use it, and expect a little extra time.
- **Copies of chunks make IDF weaker.** Suppose a bug indexed one release note 500 times. Now `9042b` appears in 512 chunks. Its IDF falls from 9.68 to about 5.97. A code that used to decide the ranking now only helps a little. Remove copies when you load documents.
- **Chunks that are lists of codes.** `KB-3301`, the list of all error codes, contains `9042b` once in a short chunk. So it scores well but explains nothing. That is exactly why chunk E is at BM25 rank 3 in the table below, and why a reranker comes next.

> **Mini-challenge:** a user types only "sync fails". Using the IDF table, which chunk wins, A or B, and why?

<details><summary>Answer</summary>

Chunk B. Without the code, A scores only `sync` (2.408) and nothing for `fails`. B scores 3.783 + 4.264 = 8.047. BM25 does not know that A is really "about" sync failures. It counts what is written. The question has become a meaning question, and that is the vector librarian's job.

</details>

#### Analyzers decide what a "term" is

The example assumed the tokens `err` and `9042b`. Many teams get this wrong. Before BM25 sees any text, an **analyzer** cuts it into tokens and makes them uniform. A standard Lucene-style analyzer cuts at hyphens and punctuation and changes everything to lower case, so:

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

*The same text indexed twice: once for normal language matching and once as whole codes.*

Cutting is mostly fine for ranking, because `9042b` is still rare. But it has two side effects:

- `ERR-9042A` shares the token `err` and looks almost the same, so it scores too.
- A phrase like "pro 4410" matches the SKU in strange ways.

The strong fix is to **take codes out into their own field when you load documents** (one regular expression, a text pattern, for each type of code). Index that field with an analyzer that keeps codes whole, such as a keyword analyzer or a custom pattern tokenizer.

Then search both the content field and the codes field. You set the analyzer for each field in the index definition. Check the current docs for the analyzer names your API version supports.

> **Watch out!** You cannot change the analyzer of a field in an existing index. You must add a new field or rebuild the index. Anjali adds a new `codes` field to `support-kb` and fills it by indexing again. She does not edit `content`. For any data with codes, plan the code fields from day one.

**Edge cases and exceptions (analyzers):**

- **Upper and lower case.** A plain keyword analyzer keeps the whole value as one token **without changing it to lower case**. So `err-9042b` typed in lower case will not match `ERR-9042B`. Either change codes to upper case on both sides (loading and query), or build a custom analyzer from a keyword tokenizer plus a lowercase filter. Note: the Python `ERR-` pattern in the code section is case-sensitive, so it does not find a lower-case code in a ticket at all. Add `re.IGNORECASE` if your users type that way.
- **Different spellings of the same code.** Users write `ERR 9042B`, `ERR9042B` and `err-9042-b`. A pattern tokenizer will not make these the same. Make them uniform in your own code, then index and query that uniform form.
- **Stemming surprises.** A language analyzer may cut `fails` and `failing` to one root word. That helps normal text, but it can mix up product names that look like English words. Keep names and codes out of stemmed fields.

### Why dense vectors miss codes and acronyms

**In plain English:** an embedding turns a whole chunk into one point that holds its **main idea**. Codes are a very small part of that idea and look alike to the model. So the point hardly moves when the code changes.

**An everyday picture:** a police artist who draws faces. A witness describes a person, and she draws a face you would know: body shape, hair, expression. Ask her for the number plate of the car and she has nothing useful, because a drawing was never meant to hold exact letters.

But the artist knows she does not have the plate. An embedding gives you a nearest result with confidence in both cases.

Now the first librarian. [Chapter 6](#rag-embeddings-indexes) explains how `text-embedding-3-large` turns a chunk into a point in space (DocuMind uses 1,024 dimensions with MRL truncation, which means shorter vectors). Three things in that process work against codes.

**1. The code is cut into small pieces.** The embedding model's tokenizer (word cutter) cuts `ERR-9042B` into several pieces, something like `ERR`, `-`, `904`, `2`, `B`. The exact cut depends on the tokenizer.

No piece means anything alone. `ERR-9042A` cuts into almost the same pieces. The model has seen millions of error codes in training.

It learned that they all roughly "mean" "an error code". It has not learned what `9042B` means, because it cannot.

**2. One vector sums up the whole chunk.** A 400-token chunk about `ERR-9042B` is mostly about token caches, sync and drafts. The code itself is 5 tokens out of 400. So the topic controls the vector. `KB-1187` lands near every other article about sync problems, and the code hardly moves it.

**3. Similarity is gradual. Identity is not.** Embeddings are built so that similar meanings are close together. That is good for "crash" and "fault". It is bad for `ERR-9042A` and `ERR-9042B`, `DM-PRO-4401` and `DM-PRO-4410`, or clause 14.2 and clause 14.3. For codes, "almost the same" means "wrong".

Short forms fail for a similar reason. "DPA" is three letters with several meanings (data processing agreement, data protection authority and others). The query vector for "DPA" alone is an unclear mix of those meanings.

The chunk that says "data processing agreement" in full sits somewhere else. BM25 also struggles here, because the article may never write "DPA". For short forms, **changing the query** (writing "DPA" in full before search) and **reranking** help.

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

*Most real query logs have points in every corner. That is why the answer is "use both", not "choose one".*

Some models try to close part of this gap:

- Learned sparse models such as SPLADE (Formal, Piwowarski and Clinchant, arXiv 2107.05720) give weights to words. They work a bit like BM25 with extra learned words.
- Late-interaction models such as ColBERT (Khattab and Zaharia, arXiv 2004.12832) keep one vector per token, so exact tokens can still match.

Both are good designs. But neither is built into Azure AI Search as of December 2026, so on Azure you would host them yourself. For DocuMind, BM25 plus dense vectors plus a reranker is the practical answer.

> **Interview tip:** if they ask "why not just use a better embedding model?", say two things. No embedding model can know what a code means if the code was created after training. And one vector per chunk will always make a 5-token code weak inside a 400-token chunk. Then name the fix: hybrid search with a keyword field that understands codes.

**A real example.** Anjali's `debug` output for the query "ERR-9042B" alone, vector side only (cosine similarities are examples, ranks are as she found them):

| Chunk | What it's about | Cosine similarity | Vector rank |
|---|---|---|---|
| `KB-1186` | `ERR-9042A`, a licensing error | 0.861 | 1 |
| `KB-3301` | The list of all error codes | 0.855 | 2 |
| `KB-1187` | `ERR-9042B`, the token cache fix | 0.849 | 3 |

The three scores are within about 0.01 of each other. To the model they are the same kind of text. The wrong article wins by a tiny amount. Nothing in the score warns you that this tiny amount is the whole question.

> **Where this stops:** dense vectors are not weak on codes because of bad training. They do exactly what they were built for: they ignore small surface differences. No model upgrade changes this for codes created after training. Only an exact-match signal (BM25 or a filter) or a reranker that reads both texts can.

**Edge cases and exceptions:**

- **Numbers inside normal text.** "Version 4.2" and "version 4.12" get almost the same vectors, and so do "30 days" and "90 days". If the number decides the answer, save it as metadata (extra data about the chunk) and filter on it, as [Chapter 5 · Metadata](#rag-chunking/h-metadata-what-goes-on-the-back-of-the-card) does.
- **"Not" sentences.** "Do not reinstall" and "reinstall" have close vectors. This is one more reason to have a cross-encoder, which reads the words together with the question.
- **An exact ID in the question.** When the user gives an article or contract ID, do not search at all. Filter or look it up directly. It is faster and cannot be wrong.

> **Mini-challenge:** Nikhil suggests fine-tuning (extra training of) the embedding model on DocuMind's 900 error codes, so vectors finally "know" them. Name two problems.

<details><summary>Answer</summary>

First, every release adds new codes. So the model is out of date on the day an update adds `ERR-9043C`, and you would have to embed every chunk in `support-kb` again after each training. Second, even a model that knows codes puts a 5-token code into one vector for a 400-token chunk, so the code stays weak.

A code field plus BM25 handles new codes as soon as they are indexed, for free.

</details>

### Hybrid search: run both, fuse the ranks

A **hybrid query** runs a full-text (BM25) query and one or more vector queries at the same time. Then it joins the result lists into one. Joining is the hard part, because the two scores use different scales.

BM25 gave chunk A 17.9. The vector score for the same chunk might be 0.84. If you add them, BM25 would hide the vector signal on one query and disappear on the next.

**Reciprocal rank fusion** avoids the scale problem completely. It ignores the scores and uses only each document's **rank** in each list:

```text
RRF_score(d) = sum over result lists r of
               1 / (k + rank_r(d)),   with k = 60
```

A document that is not in a list gets nothing from that list. The method comes from Gordon V. Cormack, Charles L.

A. Clarke and Stefan Büttcher, "Reciprocal Rank Fusion outperforms Condorcet and individual Rank Learning Methods" (SIGIR 2009). They report that k = 60 "was fixed during a pilot investigation and not altered during subsequent validation". Azure AI Search uses the same constant.

Why add k at all? Without it, rank 1 would score 1/1 = 1.0 and rank 2 would score 0.5. The top place in one list would beat everything.

With k = 60, rank 1 scores 1/61 ≈ 0.0164 and rank 10 scores 1/70 ≈ 0.0143. The difference is so small that **being found by both searches beats being first in one**. That is what you want: agreement is evidence.

**In plain English:** ask both searches, then combine their **positions** in the two lists, not their scores. A chunk that both rank fairly high beats a chunk that only one of them loves. For example, fourth place in both lists beats first place in only one.

**An everyday picture:** two wine judges. One gives marks out of 20, the other out of 100, and one always gives high marks. You cannot add 17 to 92.

But you can combine their **rankings**: a wine that both put in their top five beats a wine that one judge loved and the other never tasted. One thing gets lost: RRF ignores **how much** better first place was.

A chunk that BM25 rates far above all others gets the same 1/61 as one that won by very little.

#### The worked fusion table

Here is Pankaj's query, "ERR-9042B sync fails after 4.2 update", with the `codes` field added. Each list is the top results from one search, and the RRF columns are exact:

| Chunk | BM25 rank | Vector rank | 1/(60 + BM25 rank) | 1/(60 + vector rank) | RRF score | Fused rank |
|---|---|---|---|---|---|---|
| B `KB-0420` sync fails after update | 4 | 1 | 0.01562 | 0.01639 | **0.03202** | 1 |
| D `KB-1186` ERR-9042A licence error | 2 | 6 | 0.01613 | 0.01515 | **0.03128** | 2 |
| G `KB-5120` update rollback | 5 | 4 | 0.01538 | 0.01562 | **0.03101** | 3 |
| A `KB-1187` ERR-9042B token cache | 1 | 9 | 0.01639 | 0.01449 | **0.03089** | 4 |
| C `KB-2210` offline mode sync | — | 2 | 0 | 0.01613 | 0.01613 | 5 |
| E `KB-3301` list of error codes | 3 | — | 0.01587 | 0 | 0.01587 | 6 |
| F `KB-0777` sync troubleshooting | — | 3 | 0 | 0.01587 | 0.01587 | 7 |

*RRF moved the right answer from vector rank 9 to joined rank 4, inside the candidate set. It did not make it first.*

That last line is the honest lesson of hybrid search. RRF improves **recall** (finding the right thing at all). It makes sure the right chunk is in the candidate set.

It does not improve precision (the best order): chunk A is still behind three chunks that are "quite good" on both lists. Moving A to rank 1 is the reranker's job. That is why the two are always used together.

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

*The full path from the story: top 50 candidates, reranker, top 5 chunks to the LLM.*

#### Hybrid in Azure AI Search: what happens on one request

In Azure AI Search, you do not call two services. You send one query with both `search` (text) and `vectorQueries`. The service runs them at the same time and joins them:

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

*One round trip, two searches, one joining step and one reranker. The only extra call is the embedding call.*

Some Azure details matter in practice:

- **RRF runs when more than one query runs.** Text plus one vector query joins two lists. Text plus two vector fields (for example, content and title vectors) joins three. Each list counts.
- **The joined `@search.score` is small.** Each list adds at most about 1/(k + 1). So the highest possible hybrid score depends on how many queries were joined. Do not compare hybrid scores with BM25 or vector scores, and do not set a limit on them.
- **`weight` on a vector query** multiplies that list's RRF share (default 1.0). It is the main setting for "trust vectors more" or "trust them less". The text side has no similar weight for each query, so you lower the vector weight instead.
- **Full-text results have a limit.** Full-text search stops at 1,000 matches, and `maxTextRecallSize` (preview) controls how many text results go into the joining. For a query with very common words, the text list may not go deep enough.
- **`debug`** (`vector`, `semantic` or `all`) returns the separate scores. This is how Anjali first found the rank-9 problem.

> **Where this stops:** RRF can only reorder what the searches returned. A chunk that is in **neither** list scores zero. A chunk that only one search finds can still lose to chunks that are "quite good on both", as chunk A did. Joining gets more right chunks into the candidate set. It never promises that the right chunk comes first.

**Edge cases and exceptions:**

- **An empty list.** If the text query matches nothing (a German question over English text), hybrid search silently becomes vector-only for that query. That is fine, but your dashboards should show which list gave results, or you will read the scores wrongly.
- **Many chunks from one document.** Five chunks of one long article can fill the top of the joined list and push out a second source. Limit the chunks per document after joining, or return parent sections ([Ch 5 · Strategy 5: parent-child](#rag-chunking/h-strategy-5-parent-child-small-to-big)).
- **Vector `k` sets how deep the list goes.** With `k` = 10, a chunk at vector rank 11 adds nothing at all. DocuMind uses 50, so the joining sees enough of both lists.

> **Mini-challenge:** in the table above, chunk A is ranked 1 by BM25 and 9 by vectors. What vector rank would it need to pass chunk B, if nothing else changed?
>
> <details><summary>Answer</summary>
>
> Chunk B scores 0.03202. Chunk A has 0.01639 from BM25, so it needs more than 0.03202 − 0.01639 = 0.01563 from the vector list. 1/(60 + r) > 0.01563 means 60 + r < 64, so r ≤ 3. It needs vector rank 3 or better. This is why changing RRF weights alone rarely fixes code queries: you would have to distort the vector side for every query to fix one kind.
>
> </details>

### Query transformation: fix the question before you search

Sometimes the documents are fine and the **question** is the problem. Users write "it's broken after the update", "DPA stuff for Germany", or a 300-word ticket where only one line is useful. Query transformation (query change) uses an LLM or rules to turn the user's text into better search input.

The beginner list is in [Part 1: Fix the question before you search](#azure-rag-patterns/h-part-1-fix-the-question-before-you-search-pre-retrieval). Here is the engineering view of the four that matter most.

**In plain English:** before searching, rewrite what the user typed into what the index can match. Take out the codes, write the short forms in full, work out what "the German one" means, or ask several versions of the question at once.

**An everyday picture:** a good pharmacist. A customer says "something for my tummy, the thing my sister had". Before taking anything from a shelf, the pharmacist turns this into a clear request: which symptoms, since when, which product the sister used.

The difference is that the pharmacist asks the customer. A query rewriter guesses without asking, and a wrong guess sends the search in the wrong direction with confidence.

#### Query rewriting

One rewrite turns a chatty or messy question into a search query that makes sense on its own:

- Understand words that point back to earlier chat: "and what about the German one?" becomes "data processing agreement Germany amendment 2026".
- Take codes out and put them first: "ticket says ERR-9042B, client just updated" becomes "ERR-9042B client update sync".
- Write out short forms you know from a glossary: "DPA" becomes "DPA data processing agreement".
- Translate, if most documents are in one language and your embedding model handles that language best.

Rewriting is one small LLM call (a fast model at low or no reasoning effort, with structured output, which means a fixed format). Azure AI Search also has a built-in **query rewrite** step linked to the semantic ranker, which makes up to 10 versions.

It is still **preview** as of December 2026. So DocuMind uses its own rewrite in production and tests the built-in one separately.

> **Watch out!** A rewrite can delete the very thing you need. An early prompt at DocuMind changed `ERR-9042B` to "error code" because it looked like noise. Always keep codes unchanged: take them out with a regular expression before the LLM call, and add them to whatever the LLM returns.

#### Multi-query expansion and RAG-Fusion

Instead of one rewrite, ask the LLM for three to five **different wordings** of the question. Run a hybrid search for each at the same time, and join all the lists with RRF. This is often called **RAG-Fusion**.

It helps when a question can be described with different words. For example, a legal question could match "limitation of liability", "liability cap" or "aggregate liability".

The cost grows with each version. Five versions means five embedding calls and five search calls. It also means five times the semantic ranker work if you rerank each.

The way to keep it cheap is to **join first, rerank once**. Join the five lists with RRF in your own code, remove copies, and send one set of 50 to the reranker.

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

*Split, join, rerank once. Reranking each version separately costs much more for little gain.*

#### HyDE: search with a fake answer

**HyDE** comes from "Precise Zero-Shot Dense Retrieval without Relevance Labels" by Luyu Gao, Xueguang Ma, Jimmy Lin and Jamie Callan (arXiv 2212.10496). The idea: a question and its answer do not look alike. "What happens if a customer terminates early?" is short and a question.

The clause that answers it is long, and it is a statement. It says: "In the event that the Customer terminates this Agreement prior to the end of the Initial Term, the Customer shall pay…". The two vectors are not as close as you would hope.

HyDE asks an LLM to **write a pretend answer** first, without searching. Then it embeds that pretend answer and searches with it. The pretend answer may have wrong facts, and that is fine.

It only needs to **sound like** the documents, so that it lands near the right ones. The real search results then bring back the real documents.

Where HyDE helps DocuMind:

- **Contract questions in everyday English** against formal legal text. Divya's contract-analysis team saw the clearest gains here.
- **Short, unclear questions** where the user does not know the words of the subject.

Where it hurts:

- **Code queries.** The LLM will happily write a believable paragraph about `ERR-9042B` that describes the wrong fix. Its vector then moves to whatever the model guessed. HyDE should **never** replace the BM25 side. Use it as an extra vector query next to the original.
- **Speed.** Writing 100–200 tokens before you can search adds one full LLM call to the main path.
- **Things the model believes strongly and wrongly.** If the model "knows" a standard clause, it writes the standard clause. Then you get standard clauses back, not the customer's unusual one.

#### Step-back prompting

**Step-back prompting** asks the model to first write a more **general** question. It is by Huaixiu Steven Zheng and colleagues at Google DeepMind. The paper is "Take a Step Back: Evoking Reasoning via Abstraction in Large Language Models" (arXiv 2310.06117). This source was not part of the track's fact check, so check the details.

Then it uses both. For search, you search with both the exact question and the general question.

Take "Can a German customer on the 2024 master agreement refuse a new sub-processor?". The step back is "What are the sub-processor change rules in DocuMind's data processing terms?". The exact query finds the German amendment.

The general query finds the general rule that the amendment changes. Together they give the LLM the rule and the exception. [Chapter 5](#rag-chunking) worried about exactly this pair when chunking cut a clause away from its exception.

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

*The positions are examples and depend on your data. Measure each one on your golden set before you keep it.*

DocuMind's rule after month 6:

- **Fixed rules always** (take out codes, add glossary words).
- **One fast LLM rewrite for follow-up chat turns.**
- Multi-query, HyDE or step-back **only on routes where the golden set shows a gain**.

In practice this meant multi-query and HyDE for the contract-analysis route, and nothing extra for support.

**A real example.** One follow-up turn in the support chat, after the agent first asked about `ERR-9042B`:

| Step | Output |
|---|---|
| User's turn | "same thing after SSO login, is it safe to reinstall?" |
| Identifier extraction (regex) | none in this turn; `ERR-9042B` carried from the previous turn |
| Glossary expansion | "SSO" becomes "SSO single sign-on" |
| Single LLM rewrite | "ERR-9042B after SSO single sign-on login, is reinstalling the client safe" |
| Final search text | `ERR-9042B` + the rewrite |

The rewrite understood "same thing" from the chat history and kept the code unchanged. So `KB-1187` and its bold "do not reinstall" line come back first.

> **Where this stops:** changing the query fixes **wording** problems. It cannot find what is not indexed. Every LLM-based change adds time and a new way to fail. Treat each one as part of the search system: give it a version, test it on the golden set, and turn it on route by route.

**Edge cases and exceptions:**

- **Glossaries are per route and per tenant.** "DPA" means a data processing agreement in a contract and a data protection authority in a letter from a regulator. A customer may use it for something else again. Keep a glossary for each route and tenant, or the extra words will send the search the wrong way with confidence.
- **Rewrites and caches.** If you cache results by the rewritten query, two different users' questions can end up with the same cache key. Cache on the original question plus the tenant, never on the rewrite alone.
- **Long tickets.** A 300-word ticket with a stack trace (error log) makes a bad query. Take out the codes and the user's one-line request first. Do not embed the whole log.

> **Mini-challenge:** the contract route uses HyDE. Rekha asks, "What's the liability cap in this customer's MSA, clause 11.2?" Should HyDE run on this question?

<details><summary>Answer</summary>

Not as the main signal. The question has a clause number and a named agreement, which are exact lookups. Filter by the agreement and match `CLAUSE 11.2` in the code field.

HyDE would write a general liability clause with an invented cap, which is exactly the harmful drift. If HyDE runs at all here, it must stay an extra, half-weight vector query, as in code section 5.

</details>

### Two-stage retrieval: a fast net, then a careful eye

The first stage (hybrid search) must look at millions of chunks in tens of milliseconds, so it must be cheap for each document. The second stage looks at only 50, so it can spend more on each document. That is the whole idea of **two-stage retrieval**, and every serious search engine works this way.

**In plain English:** first, use a wide, cheap net to catch every passage that might be relevant. Then let a slower, smarter model read just those fifty carefully and put them in order.

#### Bi-encoders and cross-encoders

The embedding model is a **bi-encoder**. It processes the query and each document **separately**, and compares the two vectors afterwards. Documents are processed once, when you index, which makes it fast.

But the query and document never "see" each other. When indexing, the model has to guess what in this chunk will matter to a question it has not seen.

A reranker is usually a **cross-encoder**. It takes the query and one document **together** as one input and gives one relevance score. Every word in the query can look at every word in the document.

It can see that the query says `ERR-9042B` and this chunk says `ERR-9042A`, and that this is a mismatch, not a near-match. It can see that the chunk says "do not reinstall" and the question asks what to do.

The cost is that nothing can be prepared in advance. For 50 candidates, you run the model 50 times (in one batch) on every query.

It is like hiring. The bi-encoder is a CV keyword filter: fast, runs on thousands of CVs, and judges each CV against a fixed idea of the job. The cross-encoder is the interview: slow, expensive, and only for the short list, but it judges the person against the real questions.

An interviewer can also ask for more than the CV. The semantic ranker reads only about the first 2,000 tokens that it builds from each document's title, keywords and content fields. If the deciding sentence is after that, the ranker never sees it.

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

**The semantic ranker** in Azure AI Search is an L2 (second-level) reranker built from multilingual models adapted from Bing. Facts about it:

- It reranks the **top 50** results of a BM25 or hybrid query, using text only.
- It returns `@search.rerankerScore` from **0.0 to 4.0**. 4 means very relevant and answers the question completely. 0 means not relevant.
- It sums up each document from the fields in your semantic configuration (title, keywords and content), using up to about 2,000 tokens per document.
- It also returns exact quotes (captions) and optional answers.
- It is a GA paid feature, with a free amount each month and pay-as-you-go after that.
- It runs **after** RRF, and its score is shown separately from `@search.score`.

**Cohere Rerank v4.0** (`Cohere-rerank-v4.0-pro` and `Cohere-rerank-v4.0-fast`) is GA in Foundry as a model sold by Azure, with 14 languages and JSON output. It is a separate call: you send the query and as many candidate texts as you choose, and it returns relevance scores. Use it when:

- you search a store without a built-in reranker (pgvector, Cosmos DB, Azure SQL);
- you need to rerank results joined from several stores;
- your golden set shows it beats the semantic ranker on your data.

v4.0 retires on 2027-09-14. It is replaced by v5, which is in preview, so plan to test again in mid-2027.

| | Semantic ranker | Cohere Rerank v4.0 |
|---|---|---|
| Where it runs | Inside Azure AI Search, same request | Separate Foundry deployment, separate call |
| Candidates | Top 50 of the query, fixed | Whatever you send; 50 is a sensible default |
| Score | `@search.rerankerScore`, 0–4 | Relevance score from the model (check the current docs for its range) |
| Works with other stores | No, AI Search only | Yes, any candidate text |
| Extras | Captions, answers, query rewrite (preview) | Pro and fast variants |
| Limits (throttling) | Requests at the same time per search unit (2 on Basic, 3 on S1, 4 on S2 and above) | Deployment quota |
| Lifecycle | Managed by the service; scores can change over time | Model with a version; v4.0 retires 2027-09-14 |

> **Watch out!** The semantic ranker's scores can shift when Microsoft updates its systems and models. Microsoft's own advice is not to set limits too precisely. A limit of 1.5 or 2.0 as a "low confidence" signal is sensible. A limit of 2.37 is a future problem.

#### Back to chunk A

Here is what the semantic ranker did with the joined list from the table above (example scores, from Anjali's `debug` output on the test index):

| Chunk | Fused rank | `@search.rerankerScore` | Final rank |
|---|---|---|---|
| A `KB-1187` ERR-9042B token cache | 4 | **3.61** | **1** |
| B `KB-0420` sync fails after update | 1 | 2.12 | 2 |
| G `KB-5120` update rollback | 3 | 1.88 | 3 |
| D `KB-1186` ERR-9042A licence error | 2 | 1.07 | 4 |
| C `KB-2210` offline mode sync | 5 | 0.94 | 5 |

*The reranker read "ERR-9042B" in both texts, saw the exact match, and pushed down the near-miss ERR-9042A. RRF gave recall. The reranker gave precision.*

#### The latency budget

Manoj, who owns speed, sets the rule: the support bot must show its first word within **2.5 seconds at p95**. Here is how the search time splits (example numbers from DocuMind's tests, not service promises):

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

*Search with reranking is about a third of the time allowed. The LLM rewrite is the largest optional item, so it only runs on follow-up turns.*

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

*Read it as the critical path (the chain of steps that sets the total time). Anything that can run at the same time as the embedding call, such as loading chat history, should do so.*

The time budget explains three design choices:

- **Rerank 50, not 200.** The semantic ranker always uses 50. With Cohere you could send more, but time and cost grow roughly with the number of documents. DocuMind's golden set showed almost no recall gain after 50 candidates.
- **Rewrite only when needed.** The first turn of a conversation usually makes sense on its own. Only follow-ups need the chat history.
- **No HyDE on the support route.** An extra LLM call before search would use up the spare time.

> **Where this stops:** a reranker improves **order**, never recall. It cannot move up a chunk that stage one did not return. It is also the largest search cost in the budget (about 250 ms here) and has a limit per search unit. So plan its capacity like any other service you depend on.

**Edge cases and exceptions:**

- **The answer is at the end of a long chunk.** The ranker cuts each document to about 2,000 tokens. Keep chunks much smaller than that, or put the most important fields first in the semantic configuration.
- **Fewer than 50 candidates.** A strict filter (one tenant, one product version) may return 12 results. The ranker still orders them, but it cannot add a 13th. A low top score may not mean "bad ranking". It may mean "too few candidates".
- **Busy-hour limits.** At 09:00 the semantic ranker's limit on requests at the same time can make requests wait. Decide before this what happens when it times out: use the joined order and mark the answer "low confidence". Do not fail the whole request.

> **Mini-challenge:** Anjali's team suggests making support chunks four times bigger, from 400 to 1,600 tokens, "so the reranker sees more context". What happens to the semantic ranker, and to the prompt?

<details><summary>Answer</summary>

The ranker still reads only about 2,000 tokens per document. So it sees each chunk whole, but has less room for title and keywords, and the deciding sentence is mixed with more unrelated text. The top 5 in the prompt grows from about 2,000 to 8,000 tokens.

That costs money and puts more text in the "lost in the middle" zone (models miss things in the middle of long input). Better: keep chunks small for ranking, and add the parent section after reranking.

</details>

### Removing near-copies so the answer has room

A ranker scores each result on its own. It does not ask whether the result adds anything new. If ten documents are almost the same text, they all score about the same and can fill the whole top list.

That wastes the context window and hides useful evidence. Say DocuMind holds twelve office versions of one travel policy that differ only in an address. A question about hotel limits returns five copies of the general text. The one office with a special limit sits at rank 8 and never reaches the model.

Built-in duplicate removal may not help, because each copy is a different document with its own key.

Fix it in layers:

1. **Filter first.** If you know the user's office, search only its version and the shared one.
2. **Group the copies.** At ingestion, give near-identical chunks the same group ID. At query time, keep the best one per group.
3. **Pick for variety.** Fetch more candidates than you need. Then use MMR (maximal marginal relevance), which prefers results unlike those already chosen.
4. **Keep the differences.** Before you drop copies, check that they don't disagree on a fact that matters.

To check it, count the distinct texts in the top 5 for your test questions. Also check that the correct passage now gets into the context more often. Variety alone is not the goal. A very strong push for difference brings in weak, off-topic chunks.

### Scoring profiles and filters

Two more tools change what comes back, and people often mix them up.

**In plain English:** a filter decides what is **allowed** in the results. A scoring profile decides what is **preferred** among the allowed ones. One is a wall, the other is a small push.

**An everyday picture:** a busy restaurant. The door rule is a filter: no booking, no entry, whoever you are. The host who seats regular guests by the window is a scoring profile: everyone inside still eats, but some get a better table.

But in hybrid search with a reranker, the semantic ranker moves everyone again afterwards. So the host's choice may not survive to the end.

A **filter** is a strict rule: documents that fail it are removed. For example: "only `support-kb` chunks for product version 4.x", "only contracts for this tenant", "only policies with `effective_to` empty". Filters are OData expressions (a query text format) on `filterable` fields. For vector queries, `vectorFilterMode` decides when the filter runs:

- **before** the HNSW search (`preFilter`, the default for new indexes): accurate, but can be slower with very strict filters;
- **after** it (`postFilter`): faster, but can return fewer than k results when the filter is strict.

The beginner explanation is in [Vector search with filters: pre vs post](#azure-semantic-search/h-vector-search-with-filters-pre-vs-post).

A **scoring profile** is a soft preference. It changes BM25 scores but removes nothing. It can:

- **give fields more weight**, so a match in `title` or `codes` counts more than a match in `content`;
- add **freshness** boosts, so recently updated articles move up;
- add **magnitude** boosts (based on a number), such as an article's helpfulness rating;
- add **tag** boosts, such as the user's product line.

For DocuMind's support index, Anjali's profile gives `codes` a weight of 5, `title` 2 and `content` 1. It adds a small freshness boost on `last_updated`. How a scoring profile works together with RRF and the semantic ranker has changed between API versions.

So test it with `debug` on your API version and check the current docs. Do not assume that a boost on the text side stays the same after joining and reranking.

| Need | Use a filter | Use a scoring profile |
|---|---|---|
| Tenant isolation or permissions | Yes, always | Never |
| Only current policy versions | Yes, on `effective_to` | No |
| Prefer recent articles | No | Yes, freshness |
| Prefer matches in codes or titles | No | Yes, field weights |
| Only the user's product version | Yes, if versions conflict | Tag boost, if older ones still help |

> **Watch out!** A scoring profile is never a security control. If a user must not see a chunk, the query must filter it out. [Chapter 10](#rag-memory-security) covers security trimming with built-in access control for each document.

**A real example.** Pankaj's agent asks about `ERR-9042B` for a customer on client 4.2. The filter is `product_version eq '4.x'`. Here is before and after Anjali notices a gap (example data):

| Chunk | `product_version` | Old filter `eq '4.x'` | Fixed filter, including generic articles |
|---|---|---|---|
| `KB-1187`, the token cache fix | `4.x` | Included | Included |
| `KB-0777`, general sync troubleshooting | empty (applies to all versions) | **Excluded** | Included |
| `KB-0310`, the 3.x installer | `3.x` | Excluded | Excluded |

The fixed filter is `product_version eq '4.x' or product_version eq null`. A null (empty value) never equals anything. So every article written for **all** versions was silently hidden from queries filtered by version.

> **Where this stops:** filters are exact and strict. That is why they are right for tenants and permissions, and dangerous for preferences: one wrong value removes results with no error. A scoring profile can be a little wrong without harm, but it promises nothing. You must measure its effect on a hybrid query after joining and reranking.

**Edge cases and exceptions:**

- **Freshness boosts and old articles.** A boost on `last_updated` lifts an old article that someone just fixed a typo in. Filter old versions out. Do not expect freshness to push them down.
- **Very strict filters applied after search.** One tenant with 200 chunks in an index of millions can get fewer than 5 vector results after `postFilter`. Use `preFilter` for tenant and permission filters ([Ch 5 · Pre-filtering vs post-filtering](#rag-chunking/h-pre-filtering-vs-post-filtering)).
- **Values from the user's text.** Never take the tenant or version from what the user typed. Take them from the signed-in session, and escape them (make them safe) before they go into OData (code section 3).

> **Mini-challenge:** Divya wants contract answers to prefer the customer's own agreed clauses over DocuMind's standard templates, but still show templates when there is no agreed clause. Filter or scoring profile?

<details><summary>Answer</summary>

A scoring profile, such as a tag or magnitude boost on an `is_negotiated` field. A filter would hide the templates completely, so questions with no agreed clause would get no answer. Then check on the golden set that the boost still matters after the semantic ranker sorts again.

If it does not, tell the prompt about the preference, or apply it after reranking.

</details>

### Measuring the gains: a small golden set

Every change in this chapter can make things worse. HyDE can drift. A rewrite can remove a code.

A scoring profile can push down the right answer. So before Anjali releases anything, she builds a **golden set**: 60 real questions from support tickets, contract queries and product questions. Each one is labelled with the IDs of the chunks that answer it.

Pankaj's team labels the support ones and Rekha labels the legal ones. It takes two people three days.

**In plain English:** write down real questions and the passages that answer them. After every change, run all of them through the search and count how often, and how high, the right passage comes back.

**An everyday picture:** cricket practice with a bowling machine that sends the same balls every week. Because the balls do not change, you can see if the player improved. But real bowlers try new balls.

Your users do too. So the golden set needs new questions from new failures every month, or it slowly tests only old problems.

It gives three numbers:

- **Recall@k:** for each question, was at least one correct chunk in the top k? Take the average over all questions. Recall@50 shows whether the **first stage** finds the answer at all. Recall@5 shows whether the answer reaches the **prompt**.
- **MRR (mean reciprocal rank):** for each question, take 1 divided by the rank of the first correct chunk (0 if none is in the top 10). Then take the average. It gives a higher score when the right answer is **first**. That matters because of the "lost in the middle" effect from [Chapter 1](#rag-llm-internals).
- **Latency at p95** for the whole search path.

A tiny MRR example with five questions, where the first correct chunk was at ranks 1, 3, none, 2 and 1:

```text
MRR = (1/1 + 1/3 + 0 + 1/2 + 1/1) / 5
    = (1 + 0.333 + 0 + 0.5 + 1) / 5
    = 0.567
```

Here are DocuMind's results on the 60-question set (example numbers, but the pattern is typical):

| Configuration | Recall@50 | Recall@5 | MRR@10 | p95 retrieval ms |
|---|---|---|---|---|
| Vector only (Nikhil's original) | 0.83 | 0.62 | 0.48 | 90 |
| BM25 only, standard analyzer | 0.78 | 0.60 | 0.51 | 40 |
| Hybrid RRF, plus `codes` field | 0.95 | 0.75 | 0.60 | 130 |
| Hybrid plus semantic ranker | 0.95 | **0.88** | **0.79** | 380 |
| Hybrid plus Cohere Rerank v4.0 fast | 0.95 | 0.87 | 0.78 | 420 |
| Plus multi-query, contract route only | 0.97 | 0.90 | 0.80 | 900 |

*Hybrid search fixes recall@50. Reranking turns that into good recall@5 and MRR. Multi-query adds a little and costs a lot.*

Read it the way Vikram did. The biggest single jump in recall@5 came from the reranker. But the reranker could only do that because hybrid search had raised recall@50 from 0.83 to 0.95.

**You cannot rerank what you did not find.** Multi-query was worth it only on the contract route, where Rekha's questions used the most different words.

> **Try this yourself:** take 20 questions from your own logs, label the correct chunk for each, and calculate recall@5 and MRR for vector-only and hybrid. If your data has any codes, you will see the difference in one afternoon.

Sixty questions is enough to see a 10-point change. It is not enough to see a 2-point change. The [LLMOps and AI Evaluation track](#llmops-story) covers the next steps. These are a larger evaluation set with versions, and scoring of the final answers (not only search) with LLM judges. It also covers blocking releases in CI if quality drops.

**A real example.** Five of the 60 questions, scored for one setup, hybrid plus the semantic ranker (ranks of the first correct chunk; example data):

| Question | Rank of first correct chunk | In top 50? | In top 5? | Reciprocal rank |
|---|---|---|---|---|
| ERR-9042B sync fails | 1 | Yes | Yes | 1.000 |
| DM-PRO-4410 firmware notes | 2 | Yes | Yes | 0.500 |
| Clause 14.2(b) notice | 4 | Yes | Yes | 0.250 |
| SCCs for a Polish subsidiary | 12 | Yes | **No** | 0.000 (outside the top 10) |
| Restore a deleted shared folder | not found | **No** | No | 0.000 |

Recall@50 = 4/5 = 0.80, recall@5 = 3/5 = 0.60, MRR@10 = 1.75/5 = 0.35. The two misses need different fixes. The SCC question **was** found, so it is a ranking or wording problem. The folder question was never found, so the problem is in stage one (words, chunking, or a missing document).

> **Where this stops:** search scores say whether the right passage **reached** the prompt, not whether the answer was right. With 60 questions, each question moves recall by about 1.7 points, so differences of 2–3 points are noise. Use this set for big decisions. Use a larger LLMOps-style test system for small ones.

**Edge cases and exceptions:**

- **Labels that point at chunk IDs.** If you chunk again, every chunk gets a new ID, and the golden set silently scores zero. Label by document and passage (or a span of text). Then map to chunk IDs when you score.
- **Correct answers with no label.** A second article that also answers the question counts as a miss if nobody labelled it. When a "miss" looks right when you read it, add the label. Do not just trust the number ([LLMOps · Building labelled qrels](#llmops-rag-eval/h-building-labelled-qrels)).
- **Questions with no answer.** Include a few where the right result is "nothing relevant". Check that the top reranker score stays low for them. Otherwise you never test the "I can't find that" path.

> **Mini-challenge:** after adding a glossary, recall@5 moves from 0.75 to 0.77 on the 60 questions, and p95 does not change. Should you release it?

<details><summary>Answer</summary>

The 0.02 change is about one question (0.02 × 60 = 1.2), so the average proves nothing. Look at **which** questions changed. If the short-form questions improved and nothing got worse, release it, because it is cheap and always behaves the same.

If one short-form question improved and another unrelated one got worse, find out why before you call it a gain.

</details>

### Why a fixed score cut-off can break

It's tempting to say "if the best reranker score is under 2.0, answer that we don't know". The number isn't a fixed ruler.

**The everyday analogy:** a new examiner marks a bit harder. The pass mark stays at 50, and good pupils now fail.

In Azure AI Search, the semantic reranker score runs from 0 to 4. Microsoft notes that the spread of scores can change with model updates and can vary a little with infrastructure. So a cut-off that worked last month may refuse good questions today.

Make refusing safer:

- Keep a labelled set with both kinds: questions your documents answer, and ones they don't.
- Run it on a schedule. Track wrong refusals and wrong answers.
- Choose the cut-off from that data, and keep it in configuration, not in code.
- Treat the score as one signal. Then let a second step check whether the passages really answer the question.
- Alert when the refusal rate jumps.

For illustration: refusals rise from 4 to 15 per cent overnight, with no release from you. Run the labelled set first, then adjust.

**The mistake:** you set very fine limits, such as 2.15, from ten examples. The precision isn't real.

## Boundaries, trade-offs and anti-patterns

This section says when each extra step helps and when it only adds waiting time.

### When to use it

Manoj counts milliseconds. "Every layer costs time. Which one do you want first?"

"The field for codes," says Anjali. "It's the cheapest, and it would have found `KB-1187`."

- **Hybrid search: almost always.** Any data with codes (error codes, SKUs, ticket numbers, clause numbers, names, short forms) needs BM25. Even data without them usually gains a few points of recall@50. On Azure AI Search, it costs one extra query that runs at the same time, inside the same request.
- **A separate code field** when your codes follow patterns that you can write a regular expression for. It is the cheapest and most precise fix in this chapter.
- **A reranker** when the prompt takes a few chunks (5–10) from a larger set, and a wrong answer has a real cost. Support advice that deletes drafts and legal answers that cite the wrong clause both count.
- **Query rewriting** for chat with several turns, where follow-up questions depend on earlier ones.
- **Multi-query, HyDE or step-back** on routes where the golden set proves a gain. This is usually formal text asked about in informal words.

### When NOT to use it

- **Do not add a reranker to fix a recall problem.** If recall@50 is low, the reranker has nothing to move up. Fix the first stage (analyzers, hybrid, chunking) first. For example, the question about the deleted folder never reached the top 50. No reranker can help it.
- **Do not use HyDE for code, number or date queries.** The pretend answer invents the details that matter most.
- **Do not run multi-query on every request** "just in case". It multiplies embedding, search and token costs. On DocuMind's support route it added 500 ms with no gain they could measure.
- **Do not rerank very small result sets.** Say a filter leaves 6 chunks, such as the clauses of one contract. Send all 6 to the LLM, or rerank only to order them. A cross-encoder cannot add recall.
- **Do not rewrite queries with a reasoning model** on the main path. A small, fast model with structured output is enough. If you spend reasoning effort anywhere, spend it when writing the answer.
- **Do not use keyword search alone** because "it found the code". On DocuMind's golden set, vector-only and BM25-only had similar MRR for opposite reasons. Neither one is the answer.

### Hard boundaries and failure modes

Start with what you'd see at work, not with the cause. For example, "confident answer from the wrong chunks" was Pankaj's whole Monday.

| Failure mode | What you see | Cause | Fix |
|---|---|---|---|
| Analyzer cuts the code | `ERR-9042A` ranks above `ERR-9042B` | Standard analyzer cuts at hyphens; shared tokens score | Code field with a keyword or pattern analyzer; reranker |
| Right chunk at rank 9, prompt takes 5 | Confident answer from the wrong chunks | Recall@5 low while recall@50 is fine | Reranker over the top 50 |
| Limit set on hybrid scores | "No answer" at random | RRF scores are tiny and depend on how many lists were joined | Set the limit on `@search.rerankerScore`, not `@search.score` |
| Rewrite removes codes | Code queries get worse after an "improvement" | LLM removes codes as noise | Take out codes before the LLM; add them back after |
| HyDE drifts | Standard clauses returned instead of the customer's unusual one | Model writes what it believes, not what is in the data | HyDE only as an extra vector query; never replace the original |
| Post-filter leaves too few results | Fewer than 5 results for strict filters | `postFilter` filters after k neighbours are chosen | `preFilter`, or a larger k with post-filtering |
| Semantic ranker throttled | 503s or slow queries at peak | Concurrent request limits per search unit | Add replicas; cache frequent queries; measure queue time |
| Reranker limit too precise | Sudden drop in answered questions after a service update | Scores shifted | Rough limits (1.5–2.0), checked weekly |
| Text result limit | Common-word queries miss deep matches | Full-text stops at 1,000 matches | Better fields and filters; do not depend on deep text results |
| Miss across languages | German query finds nothing in an English policy | BM25 cannot match across languages | Multilingual embeddings handle the vector side; optional translation rewrite |

> **Aha!** The most common mistake with reranker scores is to use them as **confidence in the answer**. A score of 3.6 means "this chunk is very relevant to this query". It does not mean the LLM's answer is right. But a **low top score** (for example, below 1.5) is a strong sign that search failed. [Chapter 8](#rag-agentic-graphrag) uses it to start corrective retrieval (try to search again).

## Architecture decision matrix

These tables help you choose a search method, a question change and a reranker.

### Retrieval strategy

Compare the last two columns. Recall@50 is the same, so what do you buy with the extra time? Look at MRR: 0.60 becomes 0.79. For example, `KB-1187` moves from place 4 to place 1.

| | Vector only | BM25 only | Hybrid RRF | Hybrid plus reranker |
|---|---|---|---|---|
| Different wording and synonyms | Strong | Weak | Strong | Strong |
| Codes, SKUs, clause numbers | Weak | Strong with the right analyzer | Strong | Strongest |
| Acronyms | Weak to medium | Medium | Medium | Medium to strong (with expansion) |
| Cross-lingual | Strong with multilingual embeddings | Weak | Strong | Strong |
| Recall@50 on DocuMind's set | 0.83 | 0.78 | 0.95 | 0.95 |
| MRR on DocuMind's set | 0.48 | 0.51 | 0.60 | 0.79 |
| Added latency (illustrative) | Baseline | Lower | +30–50 ms | +250–300 ms |
| When to pick it | Prototype only | Search box over structured product lists | Background jobs where order matters less | Default for RAG |

### Query transformation

"If I ask badly, does the computer repair my question?" asks Rekha.

"Often," says Anjali. "But look at the second column first. Some repairs are free, and some cost a call to a model every time."

| Technique | Extra calls | Helps with | Hurts with | DocuMind route |
|---|---|---|---|---|
| Identifier extraction | None (regex) | Codes, SKUs, clauses | Nothing | All routes |
| Glossary expansion | None (lookup) | Acronyms | Ambiguous acronyms without context | All routes |
| Single rewrite | 1 fast LLM call | Follow-ups, messy tickets | Codes (if not protected) | Follow-up turns |
| Built-in query rewrite | Inside AI Search (preview) | Vocabulary mismatch | Unknown until tested; preview | Evaluation only |
| Multi-query RAG-Fusion | 1 LLM call, N embeddings, N searches | Many ways to phrase one need | Latency, cost | Contract analysis |
| HyDE | 1 LLM generation, 1 extra embedding | Plain question, formal corpus | Identifiers, numbers, latency | Contract analysis, as an extra vector query |
| Step-back | 1 LLM call, 1 extra search | Rule plus exception questions | Simple lookups | Policy questions |

### Reranker

One row can decide before any score does. For example, a team with its texts in PostgreSQL can't take the first column, however good it is.

| | Semantic ranker | Cohere Rerank v4.0 pro | Cohere Rerank v4.0 fast | No reranker |
|---|---|---|---|---|
| Integration effort | A query parameter | A separate call, your code | A separate call, your code | None |
| Works over pgvector, Cosmos DB, SQL | No | Yes | Yes | n/a |
| Candidate count | Fixed at 50 | You choose | You choose | n/a |
| Quality on DocuMind's set (MRR) | 0.79 | Not tested on the hot path | 0.78 | 0.60 |
| Best for | AI Search users; captions needed | Highest quality across stores | Fast reranking across stores | Small filtered sets |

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

*Before you add any part, look at the gap between recall@50, recall@5 and MRR.*

## Python, C# and Azure implementation

The code builds the index, runs the hybrid query and measures the result.

All samples use managed identity (an Azure login for a service, with no password), the OpenAI v1 endpoint on Azure (`/openai/v1/`, no `api-version`), and `azure-search-documents`. Deployment names are placeholders. The embedding deployment is `text-embedding-3-large` at 1,024 dimensions.

The rewrite deployment is a small, fast GPT-5.x-family model. Exact SDK method and property names change between versions: check anything marked "shape only" against the current docs.

### 1. The index: content, vectors and an identifier field

The main additions for month 6 are the `codes` field with a keyword-style analyzer, the semantic configuration, and the scoring profile. This is REST JSON for `2026-10-01`. It shows the shape only — check the current docs for exact property names.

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

Because `codes` is in the keywords of the semantic configuration, the semantic ranker sees the codes clearly. This is part of why it pushed `ERR-9042A` down.

### 2. Extract identifiers at ingestion

Code extraction is a few regular expressions. They run once per chunk when you load documents (see [Chapter 4](#rag-ingestion)), and again on every query.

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

**Python.** It is one request. It has a text search over `content`, `title` and `codes`, and one vector query with k = 50. It also has a filter and the semantic ranker. It keeps the top 5 by reranker score. While you read, follow two numbers: 50 candidates go in, and 5 come out.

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

The tenant and version values must come from your own signed-in user data, never from the user's text. Check them before you put them into an OData string. Built-in permissions on each document are a better choice for access per user; see [Chapter 10](#rag-memory-security).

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

`SearchFilter.Create` makes the inserted values safe. This is the .NET answer to OData injection (an attack that puts code into a filter).

### 4. Multi-query with client-side RRF and one rerank

For the contract route, the LLM writes three versions. Each runs as a hybrid query **without** the semantic ranker. Your own code joins the lists with k = 60, and the joined top 50 go to Cohere Rerank v4.0 once.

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

The Cohere call is a normal HTTPS request to the Foundry deployment. The route and request body below show the shape only — check the current docs for the model's address, request body and response fields.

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

Three lists are joined here: the text query, the question vector and the HyDE vector at half weight. If HyDE drifts, it can only push the result a little. It cannot take it over.

### 6. The golden-set check: recall@k and MRR

Anjali runs this script on every search change. It is small on purpose. A full evaluation system belongs to the [LLMOps and AI Evaluation track](#llmops-story).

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

For recall@50 to mean anything, the function you test must return the full candidate list (before the cut to the top 5). Anjali's test calls a version of `hybrid_retrieve` with `top_n=50`.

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

*One managed identity for the search API, with data access roles on Search and the model deployments. No keys. Cohere is only on the contract route.*

The identity setup follows [Managed identity to Search, OpenAI and Cosmos DB](#sec-managed-identity). Saving (caching) repeated query embeddings and common queries in Azure Managed Redis saves the embedding call for popular questions. The caching patterns are in [Distributed caching](#sd-caching).

### Production checklist

Pankaj asks which point would have saved his Monday. "The first two," says Anjali. "Then a code stays a code, from the ticket to the search."

- [ ] Every index with codes has a separate code field, filled at loading time by checked regular expressions, with a keyword-style analyzer.
- [ ] Queries keep the found codes unchanged, before and after any LLM rewrite.
- [ ] Hybrid search is the default: text over content, title and codes, plus one vector query with k = 50.
- [ ] The reranker (semantic ranker or Cohere Rerank v4.0) rescores the top 50; the prompt gets the top 5.
- [ ] Limits use `@search.rerankerScore` (rough, around 1.5–2.0), never the joined `@search.score`.
- [ ] A low top reranker score is logged and passed on as "low confidence" (see Chapter 8).
- [ ] Filters hold the tenant, version and effective-date rules. Scoring profiles hold preferences only.
- [ ] Filter values come from the signed-in user data and are escaped (`SearchFilter.Create`, or checked strings in Python).
- [ ] Multi-query, HyDE and step-back run only on routes where the golden set proves a gain.
- [ ] Multi-query joins lists in your own code and reranks once.
- [ ] A 60-question golden set, labelled by the subject experts, runs on every search change: recall@5, recall@50, MRR@10 and p95.
- [ ] `debug` subscores are saved for a sample of production queries, so you can find ranking problems.
- [ ] The semantic ranker's limit (requests at the same time per search unit) is part of capacity planning.
- [ ] There is a calendar reminder to test the reranker again before Cohere Rerank v4.0 retires on 2027-09-14.
- [ ] All calls use managed identity. No Search admin keys or model keys in configuration.

## War stories

These stories show fixes that looked good and did harm.

> [!WARNING]
> A rewrite prompt can delete an error code as if it were noise. Take codes out with program code, and test after every change.

> **War story:** *The rewrite that removed the code.* A team added an LLM rewrite step to "clean up" support tickets before search. In a quick demo, answers looked better overall. Two weeks later, tickets with error codes were failing much more often than before. The rewrite prompt said "remove noise such as ticket IDs and log fragments". The model treated error codes as log fragments. **Lesson:** take out codes with program code, not with a prompt. Run the golden set again after every prompt change in the search path, because a rewrite prompt is part of the search system.

> **War story:** *The limit that moved.* A team blocked answers when the top `@search.rerankerScore` was below 2.4, a value they tuned carefully on a test set. After a model update on the service side, all scores moved down a little. The bot started to refuse a quarter of good questions. Nothing in their code had changed. **Lesson:** reranker scores are made for ranking. They are not a stable probability. Use rough limits, check the share of low-confidence answers weekly, and send an alert on sudden changes.

> **War story:** *Reranking the wrong 50.* Another team added a cross-encoder to a vector-only system and were happy that MRR jumped. Their complaint rate hardly moved. They had built the golden set from questions that vector search already answered well, so recall@50 looked high. Real complaints were about part numbers that never reached the top 50. **Lesson:** build the golden set from **failures** as well as successes, and always report recall@50 next to recall@5. You cannot rerank what you did not find.

## Interview corner

These questions cover hybrid search and reranking. Explain the failure each step removes.

The Tier 2 interview bank ([Interview bank · Tier 2](#rag-interview-tier2)) covers these questions in more detail, with follow-ups.

**Q1. Why does pure vector search miss exact identifiers like error codes, and what do you do about it?**

An embedding model cuts a code like `ERR-9042B` into small pieces with no meaning. It never learned what that code means. And it puts a 400-token chunk into one vector, where the 5-token code is hardly visible. Similarity is gradual, so `ERR-9042A` looks almost the same.

BM25 handles this well, because a token that appears in 12 chunks out of 200,000 has a very high IDF. So I:

- run hybrid search;
- index codes in their own field with an analyzer that keeps them whole;
- take codes out of the query with regular expressions;
- add a reranker so exact matches move to the top.

**Q2. Explain reciprocal rank fusion. Why k = 60?**

The raw scores of the two searches use scales that cannot be compared. So RRF ignores them. It gives each document 1/(k + rank) from each list it is in, and adds them up. k = 60 comes from Cormack, Clarke and Büttcher's 2009 SIGIR paper, where it was fixed in a pilot and not tuned later. Azure AI Search uses the same value.

A large k makes the differences small, so a document found by both searches beats one that only one search ranked first. RRF gets more right documents into the candidate set. It does not promise that the best one is first. That is the reranker's job.

**Q3. Bi-encoder vs cross-encoder: where does each belong?**

A bi-encoder embeds the query and document separately. So documents can be processed once, when you index, and searched with ANN (fast approximate search) over millions of chunks. It is fast but never sees the two texts together.

A cross-encoder reads the query and one document as one input. So it catches exact matches, "not" sentences and almost-right codes, but it can prepare nothing in advance.

So bi-encoders (plus BM25) do stage one over all the data, and a cross-encoder reranks the top 50 in stage two. On Azure that is the semantic ranker inside AI Search, or Cohere Rerank v4.0 when candidates come from other stores.

**Q4. When would you use HyDE, and when would you avoid it?**

HyDE (Gao, Ma, Lin and Callan, arXiv 2212.10496) writes a pretend answer and searches with its embedding, because answers look more like documents than questions do.

I use it when everyday-language questions meet formal documents, like legal contracts. I add it as an extra vector query with a lower weight, never as a replacement.

I avoid it for codes, numbers and dates, because the pretend answer invents exactly the details that matter. I also avoid it where speed matters, because it adds an LLM call before search.

**Q5. How do you prove a retrieval change helped?**

I use a small golden set of real questions, including past failures, with the correct chunks labelled by the subject experts. I report:

- recall@50 (does stage one find it);
- recall@5 (does it reach the prompt);
- MRR (is it near the top);
- p95 latency.

The gap between recall@50 and recall@5 tells me whether to work on reranking or on stage one. The next layer, scoring answers with LLM judges and checks in CI, is covered in the [LLMOps and AI Evaluation track](#llmops-story).

## Check your understanding

1. **Recall:** why does a token that appears in 12 chunks out of 200,000 dominate a BM25 score?

<details><summary>Answer</summary>

IDF. Its IDF is about 9.68, eight times that of a common word like "error" (1.20). Rarity is evidence, so one rare code can be worth more than several common words.

</details>

2. **What happens if** you set a limit on the joined `@search.score` of a hybrid query to decide "no good answer"?

<details><summary>Answer</summary>

You get refusals at random. RRF scores are tiny (at most about 1/61 per list), and their range depends on how many lists were joined. So a fixed limit means different things on different queries. Set a rough limit on `@search.rerankerScore` instead.

</details>

3. **What happens if** the code field uses a plain keyword analyzer and a user types `err-9042b` in lower case?

<details><summary>Answer</summary>

There is no exact match, because a keyword analyzer keeps upper and lower case. Change codes to one case both when loading and at query time, or use a custom analyzer with a lowercase filter.

</details>

4. **Which would you choose:** a reranker or a better first stage, when recall@50 is 0.70 and recall@5 is 0.62?

<details><summary>Answer</summary>

The first stage. The gap between recall@50 and recall@5 is small. This means ranking already does well with what it gets. The problem is that the right chunk is often not among the 50 at all. A reranker cannot move up what was never found.

</details>

5. **Which would you choose:** a filter or a scoring profile, to keep one tenant's chunks out of another tenant's answers?

<details><summary>Answer</summary>

A filter, always, using values from the signed-in user. A scoring profile only changes the order. The other tenant's chunks could still appear.

</details>

6. **What happens if** HyDE replaces the original query on an identifier question?

<details><summary>Answer</summary>

The model writes a believable passage with an invented or general fix, and the search lands near whatever it guessed. The real `ERR-9042B` article can disappear completely. Keep BM25 and the original query vector. Add HyDE only as an extra vector query with a lower weight.

</details>

## Key takeaways

1. **Vector search finds meaning. BM25 finds words.** Codes, SKUs, clause numbers and short forms need the words.
2. **BM25 gives more points for rare words (IDF).** Repeated words add less each time (TF with k1 and b). That is why one rare code token can decide a ranking.
3. **Analyzers decide what a word is.** Give codes their own field with an analyzer that keeps them whole.
4. **Hybrid search with RRF (k = 60) is the default.** It joins ranks, not scores, and it helps recall.
5. **Rerank the top 50 to choose the top 5.** The semantic ranker (0–4) or Cohere Rerank v4.0 gives the precision that joining cannot.
6. **Change queries on purpose.** Always take out codes with rules. Use one fast rewrite for follow-ups. Use multi-query, HyDE or step-back only where you have measured a gain.
7. **Filters remove; scoring profiles prefer.** Never use a boost as a security control.
8. **Measure with recall@50, recall@5 and MRR on a golden set** built from real failures, and fit everything into a time budget.

## Next steps

- [Chapter 8 · Agentic RAG, corrective RAG, Self-RAG and GraphRAG](#rag-agentic-graphrag)
- [Chapter 6 · Embeddings and vector index internals](#rag-embeddings-indexes)

## Sources

- Microsoft Learn: [Semantic ranking in Azure AI Search](https://learn.microsoft.com/azure/search/semantic-search-overview) (score range and variation)
- Gordon V. Cormack, Charles L. A. Clarke, Stefan Büttcher: [Reciprocal Rank Fusion outperforms Condorcet and individual Rank Learning Methods](http://cormack.uwaterloo.ca/cormacksigir09-rrf.pdf), SIGIR 2009, pp. 758–759, DOI 10.1145/1571941.1572114
- Luyu Gao, Xueguang Ma, Jimmy Lin, Jamie Callan: [Precise Zero-Shot Dense Retrieval without Relevance Labels](https://arxiv.org/abs/2212.10496) (HyDE), arXiv 2212.10496
- Huaixiu Steven Zheng and others: [Take a Step Back: Evoking Reasoning via Abstraction in Large Language Models](https://arxiv.org/abs/2310.06117), arXiv 2310.06117. (This is not part of this track's fact check. Verify the details.)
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
