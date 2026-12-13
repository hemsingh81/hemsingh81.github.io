---
title: Chapter 10 · Blobs, search and data pipelines
track: System Design
date: 2026-12-01
summary: At 60 to 80 million users, video uploads choke PulseStream's API, LIKE queries time out and analytics fights production, so this chapter covers direct-to-storage uploads with SAS, chunked uploads, inverted indexes and BM25, and batch versus stream processing, with Azure Blob Storage, Event Grid, Azure AI Search, Event Hubs, Stream Analytics and Databricks.
---

## In short

Three kinds of data outgrow the "everything through the API and into SQL" design:
- **Big files**: videos and images. They should go **straight from the phone to Blob Storage** using a short-lived SAS token, in resumable chunks, never through your API servers.
- **Text people search**: a SQL `LIKE '%…%'` scans everything and understands nothing. Search needs an **inverted index** with analyzers and relevance scoring (BM25), kept in sync from your database.
- **Events you analyse**: billions of clicks a day. They flow through **Event Hubs** into **stream processing** for live dashboards, and into a **data lake** for batch processing, away from production databases.

> **Related tracks:** [Data Engineering: The OmniRetail Data story and cross-link map](#de-story); [Data Engineering: Ch 7 · Production vector data pipelines](#de-vector-pipelines); [RAG and LLM Applications: Ch 4 · Data ingestion and layout-aware parsing](#rag-ingestion).

On Azure: Blob Storage with user delegation SAS and block uploads, Event Grid, Azure AI Search, Event Hubs with Capture, Azure Stream Analytics, Azure Databricks, Data Factory and Microsoft Fabric.

## The scaling crisis

**18:52, a Tuesday in late October.** On the big screen in the Pune office, the bandwidth graph has stopped looking like a graph and started looking like a wall. Sid reads Anushka's latest story aloud from his phone, in a flat voice: "Third time. From zero. Is anyone at PulseStream awake?" Thirty million people have just read it. Ira doesn't look up from the API dashboard. "Comments are at fourteen seconds," she says. "Why are *comments* slow because of *videos*?"

By Friday, search and analytics have asked the same question, and you're drawing three pipes where there used to be one.

PulseStream is at **62 million daily active users**. Creators post 700,000 videos a day, many of them filmed in 4K. Three things go wrong in the same fortnight.

### Tuesday: the upload that took down comments

**18:05.** Anushka Rathore starts uploading a 2.4 GB behind-the-scenes video for her Friday Drop. The app sends it the way it always has: one big `POST /videos` to the PulseStream API, which receives the bytes and writes them to Blob Storage.

**18:20.** Hundreds of creators are uploading their evening videos the same way. Every upload holds an API connection open for minutes. The API pods' network cards are saturated, their memory climbs as request buffers fill, and the autoscaler adds pods because CPU is high (it's busy copying bytes).

**18:31.** Kunal, scrolling in Pune, can't post a comment. His request is stuck behind video bytes on the same pods. Comment latency goes from 80 ms to 14 seconds.

**18:44.** Anushka's upload fails at 97% when her phone switches from Wi-Fi to mobile data. The app starts again **from zero**. She tries three times, then posts an angry story to her 30 million followers.

"Our API is a very expensive, very slow file copier," says Gauri Patil, the network and edge engineer, looking at the bandwidth graphs. "Every video byte goes in through Front Door, through the API, then out again to Storage. We pay for it twice and break comments while we do it."

### Thursday: the search box that searched nothing

**21:00.** A Drop of limited-edition "Monsoon Runner" sneakers goes live. Two million people type into the search box.

The search box runs this against Azure SQL:

```sql
SELECT TOP 20 PostId, Title FROM dbo.Posts
WHERE Title LIKE '%sneaker%' OR Description LIKE '%sneaker%'
ORDER BY CreatedAt DESC;
```

There are **900 million posts**. A leading `%` means the index on `Title` can't be used, so every search reads every row. CPU on the posts database hits 100%. Searches time out, and so does everything else on that database: likes, comments, the Drop page itself.

The searches that do finish are bad anyway. "sneakers" doesn't match "sneaker"? It does here by luck, but "running shoes" finds nothing about "runners", "Monsoon Runner" with a typo finds nothing, and results come back newest first instead of most relevant first.

### Friday: the dashboards that were always a day late

Ishaan Kapoor (CEO) wants a live dashboard of the Drop: views, add-to-carts and sales per minute, per country. What exists is a nightly SQL job that builds yesterday's numbers.

At 21:14, during the Drop, a data analyst runs a heavy "sales by creator by hour" query against the production read replica to get fresher numbers. It saturates the replica's IO, replication lag climbs to 4 minutes, and users start seeing stale stock levels ("in stock!" for sneakers already sold out).

Ira Deshpande (CTO) sums up the review: "We have three different workloads (files, search, analytics) and we've been forcing all of them through the same API and the same database. Each needs its own path."

## The core mechanism in plain English

### Part A: big files belong in blob storage, not in your API

**In plain English:** your API should decide *who* may upload *what*, and then get out of the way. The bytes go from the phone straight to storage, carrying a small, short-lived permission slip the API signed.

**Analogy: hotel valet parking.** A guest arriving with a car doesn't drive it through the hotel lobby to the reception desk. Reception checks the booking and hands over a **parking ticket**; the guest drives straight to the garage. Your API is reception. Blob Storage is the garage. A **SAS token** is the parking ticket. Where the analogy breaks: a valet looks at the car and can refuse a lorry. A SAS is checked by a machine that only reads what's printed on it: the path, the permissions and the expiry. Anything you didn't print, such as "no bigger than 3 GB", isn't enforced.

> 🔗 **Deep dive:** The general pattern, and where else it fits, is in [Design Patterns · Ch 10 · Claim check, asynchronous request-reply and valet key — Pattern: Valet Key](#dp-claim-check-async/h-pattern-valet-key).

#### Direct-to-storage uploads with SAS, step by step

1. The app asks the API: "I want to upload a 2.4 GB video."
2. The API checks who the user is and whether they're allowed (a creator, not banned, within quota), and creates an **upload record** in the database: `uploadId`, owner, expected size, status `Pending`.
3. The API generates a **SAS token** (Shared Access Signature) that allows **only** writing to **one** blob path, such as `raw-uploads/{creatorId}/{uploadId}.mp4`, for the next **15 minutes**, and returns the URL to the app.
4. The app uploads **directly to Blob Storage** with that URL, in chunks (next section). The API never sees a single video byte.
5. When the upload is committed, Blob Storage raises a **BlobCreated** event through **Event Grid**.
6. The event lands in a **queue**. A worker checks the file (size, type, malware scan, the upload record exists), then starts processing (thumbnails, transcoding) and marks the upload `Ready`.

```mermaid
sequenceDiagram
    participant App as Creator app
    participant API as PulseStream API
    participant DB as Upload records
    participant Blob as Blob Storage
    participant EG as Event Grid
    participant Q as Queue
    participant W as Processing worker
    App->>API: request upload, size 2.4 GB
    API->>DB: create upload record, status Pending
    API-->>App: SAS URL for one blob, write only, 15 minutes
    App->>Blob: upload chunks directly
    App->>Blob: commit block list
    Blob->>EG: BlobCreated event
    EG->>Q: deliver event
    Q->>W: process upload
    W->>DB: validate against upload record, status Processing
    W->>Blob: write thumbnails and renditions
    W->>DB: status Ready
```

#### Tuesday evening, replayed with SAS

Here's 18:20 again with the new flow. The numbers are illustrative; the shape is what PulseStream saw.

| | Before: bytes through the API | After: bytes straight to Storage |
|---|---|---|
| What the API does per upload | Holds a connection for minutes and copies 2.4 GB | One short request: check, write a record, sign a SAS |
| API time per upload | Minutes | Tens of milliseconds |
| Who absorbs the evening peak | API pods, scaled on CPU spent copying | Blob Storage, which is built for exactly this |
| Kunal's comment at 18:31 | Queued behind video bytes: 14 seconds | Same pods, no video bytes: back near 80 ms |
| Anushka's drop at 97% | Start again from zero | Resume the missing blocks (two sections down) |

> **Boundary check:** direct uploads move the bytes, not the responsibility. Storage can't tell whether a file is really a video, under quota or free of malware, so validation moves to the worker **after** the upload, and nothing is served until the worker says so. And a phone can only upload directly if it can reach the storage endpoint at all.

**Edge cases and exceptions:**

- **The SAS expires mid-upload.** 2.4 GB at an average 16 Mbit/s takes about 20 minutes, longer than a 15-minute SAS, so later block requests are refused. Let the app ask for a fresh SAS for the **same** `uploadId` (the API re-checks that the record is still `Pending` and belongs to this creator) and resume.
- **A locked-down storage account.** If public network access is off, phones can't reach it. Keep `raw-uploads` in a separate ingest account that accepts HTTPS with a SAS only, and keep internal data in accounts behind private endpoints.
- **Browser uploads.** The web app uploads from a different origin, so the account needs a **CORS** rule allowing PulseStream's origins and the `PUT` method. Phones don't need it; browsers do.

#### Which kind of SAS?

| SAS type | Signed with | Can be revoked by | Use it for |
|---|---|---|---|
| **User delegation SAS** | A key obtained with **Microsoft Entra ID** credentials (your API's managed identity) | Revoking the user delegation key, or the identity's permissions | **The default** for apps: no storage account keys anywhere |
| **Service SAS** | The storage **account key** | Rotating the account key (breaks every other SAS too), or a stored access policy | Legacy, or where Entra ID isn't available |
| **Account SAS** | The storage **account key** | Rotating the account key | Rarely: it can span multiple services, so it's powerful and risky |

> **Watch out!** A SAS is a bearer token: whoever holds the URL can use it. Keep the scope tiny (one blob path, write or create only, no read, no list, no delete), keep the expiry short (minutes), require HTTPS, and never log full SAS URLs. A SAS also **can't limit file size**, so the worker must check the size after upload and delete anything over quota.

**Edge cases and exceptions:**

- **User delegation keys expire.** A key is valid for at most seven days, and no SAS signed with it can outlive it (check the current docs). Cache one key per API instance for a few hours instead of fetching one per upload.
- **No stored access policies.** Those work with service SAS, not user delegation SAS (check the current docs). If someone proposes one "for revocation", they're proposing account keys again.

#### Chunked, resumable uploads with block blobs

Uploading 2.4 GB in one request is a bet that nothing goes wrong for several minutes on a phone. Lose the bet at 97% and you start again. **Block blobs** fix this.

**Analogy:** posting a big jigsaw puzzle in numbered envelopes. Each envelope can be resent on its own if it gets lost. At the end, you send a list saying "assemble envelopes 1 to 600 in this order". Where the analogy breaks: the post office never looks at the picture. If your list names the envelopes in the wrong order, Storage commits a perfectly valid, perfectly scrambled video.

**The algorithm:**
1. Split the file into blocks, for example **8 MB** each (a 2.4 GB file becomes about 300 blocks).
2. Give each block an ID. IDs must be base64 strings, and **all IDs in one blob must be the same length**, so use zero-padded numbers like `000001`.
3. Upload blocks with **Put Block**, several in parallel (4 to 8 is typical on mobile). Each block is stored but **uncommitted**: invisible as part of the blob.
4. Send a checksum (MD5 or CRC64) with each block so Storage rejects corrupted ones.
5. If the connection drops, ask Storage which blocks it already has (**Get Block List** for uncommitted blocks) and upload only the missing ones.
6. When all blocks are there, call **Put Block List** with the ordered list of IDs. This **commits** the blob atomically: it appears all at once, complete.
7. Uncommitted blocks that are never committed are discarded automatically after about a week, so abandoned uploads clean themselves up.

A single block blob can hold up to 50,000 blocks, which gives very large maximum sizes (check the current limits for block size and blob size). Anushka's next upload drops at 97%, resumes 4 seconds later and finishes. She doesn't notice.

> **Aha!** Resumable uploads aren't a nicety for big files on phones. They change the failure from "start again" to "send the last two envelopes". That's the difference between a creator finishing an upload on a train and giving up.

> **Boundary check:** block blobs make an upload resumable, not foolproof. Each block is stored whole or not at all, but nothing checks that the blocks come from the **same version** of the file, and uncommitted blocks still take up space until they're committed or cleaned up.

**Edge cases and exceptions:**

- **The file changed between attempts.** Anushka trims ten seconds and taps upload again. Blocks 1 to 290 from the old cut are still there, so a naive resume stitches old and new together. Store the file size and a hash of its first and last blocks in the upload record; if they differ, start a new `uploadId`.
- **Very large files.** With 8 MB blocks, 50,000 blocks caps one blob at about 390 GiB. Plenty for phone video; raise the block size for raw camera footage rather than hoping.

#### After the upload: event-driven processing

Don't make the app wait while you make thumbnails. The commit triggers a chain:

1. **Event Grid** publishes `Microsoft.Storage.BlobCreated` for the `raw-uploads` container (filter by path prefix, and only for the final commit).
2. Event Grid delivers it to a **Service Bus queue or Storage queue**. A queue absorbs bursts and lets workers scale (see [Messaging Ch 1](#messaging-why)).
3. **Workers** (Container Apps jobs scaled by KEDA on queue length) validate, scan, generate a thumbnail and preview, and hand video to the transcoding pipeline ([Case study 5](#sd-case-video) covers that in detail).
4. Results go to a **separate container** (`media`) that's served through **Front Door**, never the raw upload container.
5. Every step is **idempotent**: Event Grid delivers at least once, so processing the same blob twice must be harmless. Use the blob's ETag or version as the idempotency key.

**The everyday analogy:** a restaurant ticket rail. The waiter doesn't stand in the kitchen while the chef cooks. They clip the order to the rail and go back to the tables; cooks take tickets when they're free, and a busy night means a longer rail, not a blocked door. Event Grid is the waiter, the queue is the rail. Where the analogy breaks: this waiter sometimes clips the same ticket twice, and never promises the tickets are in order.

> **Boundary check:** event-driven processing makes the upload fast for the creator, not the video ready. The app must show "Processing" honestly, and nothing may link to a rendition until its record says `Ready`.

**Edge cases and exceptions:**

- **The creator overwrites after you checked.** The SAS allows `Write` until it expires, so a different file can be committed after the worker validated the first. Record the ETag you validated and make every later step read that exact version, or copy it into an internal container first. A second `BlobCreated` with a new ETag starts a fresh validation.
- **The queue is unreachable.** Event Grid retries with backoff for a limited time (up to a day by default) and then drops the event unless **dead-lettering** is configured (check the current retry policy). Turn it on, and run a nightly sweep for records stuck in `Pending` whose blob exists.

#### Storage tiers, lifecycle and protection

Not every video is watched forever. A post from yesterday is hot; a post from three years ago is watched rarely. Blob Storage has **access tiers**, and **lifecycle management** rules move data between them automatically.

| Tier | Good for | Cost shape | Watch out |
|---|---|---|---|
| **Hot** | Recent and popular media | Highest storage price, cheapest access | Paying hot prices for cold data |
| **Cool** | Older media, occasional views | Cheaper storage, more expensive reads | Minimum storage period (30 days); early-deletion charges |
| **Cold** | Rarely viewed, still online | Cheaper again | Longer minimum period (90 days) |
| **Archive** | Raw originals kept for compliance | Cheapest storage | **Offline**: reading needs rehydration that can take hours; minimum period (180 days) |

Check the current minimum periods and prices before designing around them.

**The everyday analogy:** your wardrobe, your loft and a storage unit across town. This season's clothes hang in the wardrobe (Hot): easy to reach, but space is precious. Last winter's coats go in the loft (Cool and Cold): cheaper space, a ladder to climb. Your grandmother's wedding sari goes to the storage unit (Archive): almost free to keep, but getting it out means booking a van and waiting. Where the analogy breaks: this storage unit fines you for collecting early. That's the early-deletion charge.

PulseStream's rules:
- **Raw uploads**: move to Cool after 7 days (transcoded copies serve viewers), to Archive after 90 days, keep originals for re-transcoding.
- **Renditions**: Hot for 30 days, Cool after **60 days without access** (lifecycle rules can use last-access time when access tracking is turned on), never Archive (an old video can go viral again).
- **Upload leftovers**: delete raw uploads still marked `Pending` after 2 days.

Protection features worth switching on:
- **Soft delete** for blobs and containers: deleted data is recoverable for a retention period.
- **Versioning**: overwrites keep the previous version.
- **Immutability policies** (time-based retention or legal hold) for data that must not be changed or deleted, such as payout records and moderation evidence.

> **Boundary check:** lifecycle rules save money, not data. They run on a schedule (roughly once a day, and a new rule can take a day or more to act; check the current docs), so they're no use for "archive this within the hour". Soft delete protects against deleted blobs, not overwritten ones (that's versioning), and neither survives someone deleting the whole storage account: put a **resource lock** on it.

> **Watch out!** An archived blob can't be read at all until it's rehydrated to an online tier, which can take hours (high-priority rehydration is faster for smaller blobs; check the current limits). Never archive anything a viewer might click.

#### Variants and delivery

Viewers never download the raw file. Workers produce **variants**: thumbnails, previews, several video resolutions for adaptive streaming. They're stored once and served through **Azure Front Door**, which caches them at edge locations close to viewers (see [Chapter 1](#sd-networking)). The full video pipeline, with transcoding and adaptive bitrate, is [Case study 5](#sd-case-video).

> **Mini-challenge:** Sid's first draft of the SAS issuer signs a URL for the whole `raw-uploads` container, with read, write and list permissions, valid for 24 hours, "so the app can resume tomorrow without asking again". It passes every test. What can a curious creator do with that URL, and what would you change?

<details><summary>Answer</summary>

List and download every other creator's raw uploads, including unreleased Drop videos, and overwrite them, for a whole day, from anywhere the URL leaks to: logs, screenshots, a support ticket. Sign one blob path, create and write only, for 15 minutes. Resuming tomorrow is still easy: the app asks for a fresh SAS for the same `uploadId`, and the uncommitted blocks are waiting for it.

</details>

### Part B: search, and the inverted index

**In plain English:** search is a different job from storage. A database finds a row by its key and keeps it correct. A search engine finds the **best** twenty documents for a few vague words, in milliseconds, out of hundreds of millions. It does that with a word list built in advance, not by reading anything at query time.

#### Why `LIKE '%sneaker%'` can't scale

A B-tree index (Chapter 5) is sorted, like a phone book. It's great for "names starting with Sh" and useless for "names **containing** ar", because the matches are scattered everywhere. A leading wildcard forces a **full scan**: every row, every search. And even when it works, `LIKE` knows nothing about language:
- no relevance: a post that mentions sneakers once ranks the same as one that's entirely about sneakers
- no word forms: "running" doesn't match "run"
- no typos, no synonyms, no "did you mean".

Thursday in numbers (illustrative): 900 million rows with about 300 bytes of title and description each is roughly **270 GB** to read for **one** search. Even from memory, that's seconds of CPU per query. Two million people searching turns that into a queue nobody leaves.

#### The inverted index, step by step

**Analogy:** the index at the back of a textbook. Instead of reading the whole book to find "photosynthesis", you look the word up and get page numbers. An **inverted index** is that, for every word in every document. Where the analogy breaks: a textbook's index is printed once. PulseStream's changes thousands of times a minute, so most engines add small new segments and merge them in the background. That's one reason "searchable" lags "saved".

Take three PulseStream posts:

| Post | Title |
|---|---|
| 1 | "Monsoon Runner sneakers: unboxing!" |
| 2 | "Running in the monsoon: my rain gear" |
| 3 | "Best sneakers for running in 2 minutes" |

**Indexing (done once per document, when it's added or changed):**
1. **Tokenise:** split text into words. "Monsoon Runner sneakers: unboxing!" becomes `Monsoon`, `Runner`, `sneakers`, `unboxing`.
2. **Normalise:** lowercase, remove accents and punctuation: `monsoon`, `runner`, `sneakers`, `unboxing`.
3. **Remove stop words** (optional): very common words like "the", "in", "my", "for" add little meaning.
4. **Stem or lemmatise:** reduce words to a root, so `running` and `runner` become `run` (depending on the analyzer), and `sneakers` becomes `sneaker`.
5. **Record postings:** for each term, a list of the documents containing it, how many times, and where.

The result:

| Term | Postings (document: positions) |
|---|---|
| monsoon | 1: [1], 2: [4] |
| run | 1: [2], 2: [1], 3: [4] |
| sneaker | 1: [3], 3: [2] |
| unbox | 1: [4] |
| rain | 2: [6] |
| gear | 2: [7] |
| best | 3: [1] |

**Querying "sneakers for running":**
1. Run the **same analyzer** on the query: `sneaker`, `run` ("for" is a stop word).
2. Look up each term's postings: `sneaker` gives {1, 3}; `run` gives {1, 2, 3}.
3. Combine: documents with all terms are {1, 3}; with any term, {1, 2, 3}.
4. **Score** each candidate for relevance, sort, and return the top 20.

Looking up a term is a dictionary lookup, so a search touches a few postings lists instead of 900 million rows. Positions make **phrase search** possible ("monsoon runner" means the two terms appear next to each other).

Indexing and querying, sharing one analyzer:

```mermaid
flowchart TB
  subgraph IDXP["Indexing, once per document"]
    DOC["Post title"] --> AN1["Analyzer<br/>tokenise, normalise, stop words, stem"]
    AN1 --> POST["Postings<br/>term to documents and positions"]
  end
  subgraph QRY["Querying"]
    QTXT["sneakers for running"] --> AN2["The same analyzer<br/>sneaker, run"]
    AN2 --> LOOK["Look up each term's postings"]
    LOOK --> COMB["Combine<br/>all terms: posts 1 and 3, any term: 1, 2 and 3"]
    COMB --> SCORE["Score with BM25<br/>return the top 20"]
  end
  POST -.-> LOOK
```

> **Boundary check:** an inverted index finds documents that share **words** with the query, after the analyzer has had its way with both. It doesn't understand meaning ("shoes for rain" won't find "waterproof trainers" without synonyms or vector search), and it's only as good as the agreement between the index-time and query-time analyzers.

**Edge cases and exceptions:**

- **Analyzer mismatch.** A Hindi query against a field indexed with the English analyzer finds almost nothing, because the stems never meet. Query each language field with its own analyzer, or search both fields.
- **Stop words in names.** Dropping "the" and "my" is fine until a creator calls her brand "The Edit". Keep a name field with an analyzer that keeps every word.
- **Hinglish.** Creators write "joote", "जूते" and "shoes" for the same thing. Only a synonym map bridges spellings and scripts.

#### Relevance: TF-IDF and BM25 in plain words

Which of posts 1 and 3 should come first? Scoring answers with three intuitions:
1. **Term frequency:** a document that mentions "sneaker" more often is probably more about sneakers. But with **diminishing returns**: the tenth mention adds much less than the second.
2. **Inverse document frequency:** **rare** terms matter more. Matching "monsoon" (in 0.1% of posts) is a stronger signal than matching "video" (in 40%).
3. **Length normalisation:** a match in a short title counts more than the same match buried in a 2,000-word description.

**BM25** is the standard formula that combines these. In plain text, for each query term:

```text
score += IDF(term) * tf * (k1 + 1)
       / (tf + k1 * (1 - b + b * docLength / avgDocLength))

tf  = times the term appears in this document
k1  = how fast repeats stop adding (often about 1.2)
b   = how hard to penalise long docs (often about 0.75)
IDF = higher for rarer terms
```

Azure AI Search, Elasticsearch and OpenSearch all use BM25 by default.

#### BM25, worked by hand

Two small tables make the formula feel real. First, **IDF**. Lucene-style engines use `IDF = ln(1 + (N − n + 0.5) / (n + 0.5))`, where `N` is the number of documents and `n` is how many contain the term. With 900 million posts:

| Term | Share of posts containing it | IDF, roughly |
|---|---|---|
| monsoon | 0.1% | 6.9 |
| sneaker | 2% (illustrative) | 3.9 |
| video | 40% | 0.9 |

One "monsoon" match is worth about seven and a half "video" matches. Common words barely move the score.

Second, **saturation**. Ignoring length (b = 0) with k1 = 1.2, the term-frequency part is `tf × 2.2 / (tf + 1.2)`:

| Mentions (tf) | Contribution | Gain |
|---|---|---|
| 1 | 1.00 | |
| 2 | 1.38 | +0.38 for one more |
| 10 | 1.96 | +0.58 for eight more |
| 100 | 2.17 | +0.21 for ninety more |

No amount of repetition can pass k1 + 1 = 2.2. A creator who writes "sneakers" forty times in a description gains almost nothing over one who writes it three times. 

> **Mini-challenge:** Kunal searches "sneakers for running". Posts 1 and 3 each contain `sneaker` once and `run` once. With plain BM25 and no boosts, which ranks first, and why? Then the freshness boost from the index later in this chapter goes live: post 3 is two hours old, post 1 a month old. What now?

<details><summary>Answer</summary>

Post 1, by a nose. Same terms, same counts, same IDF, so only length normalisation differs: post 1's title has four terms after analysis, post 3's has five (`best`, `sneaker`, `run`, `2`, `minut`), so each match in post 1 counts slightly more. With the 7-day freshness boost, post 3 gets a multiplier that post 1 aged out of, and it jumps ahead. BM25 decides **what matches well**; boosts decide **what the business wants first**.

</details>

#### Analyzers, autocomplete and facets

- **Language analyzers** know a language's stemming and stop words. PulseStream indexes titles with both an English analyzer and a Hindi analyzer, in separate fields, because creators post in both.
- **Synonyms:** a synonym map says "trainers, sneakers, kicks" are the same thing.
- **Fuzzy matching** tolerates typos ("snekers") by allowing one or two edited characters.
- **Autocomplete (typeahead):** as Kunal types "mons", suggest "Monsoon Runner". Implemented with **edge n-grams** (index `m`, `mo`, `mon`, `mons`…) or a dedicated **suggester**. For the most popular queries, a small precomputed list of "top completions for each prefix" in Redis is even faster. Debounce on the client: query after the user pauses for about 150 ms, not on every keystroke.
- **Facets:** the counts beside results ("Sneakers (1,204), Jackets (310), Under ₹5,000 (880)") computed from filterable fields in the same query.

**Edge cases and exceptions:**

- **Edge n-grams are big.** Indexing every prefix of every word can multiply a field's index size several times. Use them on short fields (titles, creator names), never on descriptions.
- **Fuzzy matching surprises people.** Two edits turn "shoe" into "show" and "snow". Allow fuzziness only on longer terms, and rank exact matches above fuzzy ones.

#### Relevance tuning

BM25 is a starting point, not a product decision. PulseStream adds:
- **field boosts**: a match in the title counts three times more than in the description
- **freshness**: newer posts get a boost that fades over days
- **popularity**: posts with more likes or sales get a gentle boost
- **business rules**: a live Drop for the searched term is pinned to the top.

Measure changes with real behaviour: click-through rate on the first results, "searches with no click", and "zero-result searches" (a great source of missing synonyms).

#### Keeping the index in sync

The search index is a **copy** of data that lives in your databases. Two ways to keep it fresh:

| Approach | How it works | Good for | Watch out |
|---|---|---|---|
| **Pull (indexers)** | The search service periodically reads changes from the source: Azure SQL change tracking, the Cosmos DB change feed, Blob Storage | Simple pipelines with supported sources | Schedule-based delays (minutes); less control over transformation |
| **Push** | Your code sends documents to the index API when data changes, typically from an **outbox** or change feed through a queue to an indexing worker | Near-real-time updates; custom shaping and enrichment | You own retries, ordering and idempotency |

Either way, the index is **eventually consistent**: a new post may take a few seconds to become searchable. Design the UI for it: after posting, show the post from the database, not from search.

**Rebuilding an index without downtime:** never delete and recreate the live index. Build a **new** index, fill it, test it, then switch traffic, using an index **alias** if your search service supports one (check the current status in Azure AI Search), or a setting in your app that names the active index.

**The everyday analogy:** a library's catalogue. A new book goes on the shelf first, then a librarian types its card. For a few minutes the book exists but the catalogue can't find it, and nobody panics, because the desk can still hand it to you. Where the analogy breaks: a library rarely gets an edit and a withdrawal of the same book in the same second. PulseStream does, all day.

**Edge cases and exceptions:**

- **Deletes that never arrive.** A pull indexer can't see a row that's gone. Use a soft-delete column with the indexer's deletion-detection policy, or push deletes from the outbox; otherwise deleted posts live on as ghost results.
- **Edit and delete in the same second.** Events can arrive as "deleted, then changed". A worker that indexes the event payload resurrects the post. A worker that reads current state, as the code later does, sees it's gone and deletes it twice, harmlessly.

#### Azure AI Search or Elasticsearch?

| | Azure AI Search | Elasticsearch or OpenSearch on Azure |
|---|---|---|
| Model | Fully managed PaaS | Elastic Cloud (Azure Native ISV service), or self-run on AKS or VMs |
| Operations | Microsoft runs it; you choose tier, replicas and partitions | You (or Elastic) run clusters, shards, upgrades |
| Strengths | Built-in indexers for Azure data sources, Entra ID and private endpoints, semantic ranker, vector and hybrid search | Huge ecosystem, very flexible queries and aggregations, log and observability use cases |
| Limits | Fewer low-level tuning knobs | More to run and secure |
| Pick it when | You're on Azure and want search as a service | You need features or control it doesn't have, or already run the Elastic stack |

Vector and hybrid search (searching by meaning, not just words) is covered in [Azure AI Playbook: semantic search and vector stores](#azure-semantic-search).

### Part C: batch versus stream processing

**In plain English:** some questions need **all** the data and can wait; others need an answer **now** and can live with a provisional one. Batch processing answers the first kind on a schedule; stream processing answers the second kind continuously. Most real platforms need both, fed from the same events.

PulseStream's apps emit **clickstream events**: view started, video watched 50%, added to cart, purchase. At 100 million DAU that's tens of billions a day. Two questions get asked of them:
- "What happened **yesterday**, in detail, across everything?" That's **batch**.
- "What's happening **right now**?" That's **stream**.

**Analogy:** batch processing is doing laundry: wait until the basket is full, wash it all, fold it all. Stream processing is a sushi conveyor belt: dishes are prepared and taken continuously, a few at a time, forever. Where the analogy breaks: sushi doesn't arrive late. Events do, sometimes minutes after the dish they describe has gone round, and a stream job has to decide what to do with them.

| | Batch | Stream |
|---|---|---|
| Input | **Bounded**: a day's files, a table snapshot | **Unbounded**: events keep arriving |
| Latency | Minutes to hours | Seconds or less |
| Correctness | Easier: all the data is there; just rerun | Harder: late and out-of-order data |
| Typical jobs | Daily reports, ML training sets, billing, reconciliation | Live dashboards, fraud flags, trending now, alerts |
| Azure | Data Factory, Databricks jobs, Synapse or Fabric pipelines | Event Hubs plus Stream Analytics, Databricks structured streaming, Fabric Real-Time Intelligence |

#### One Drop, two answers

The Monsoon Runner Drop, seen by both pipelines (numbers illustrative):

| | Stream, at 21:03 | Batch, at 06:00 the next day |
|---|---|---|
| "Pairs sold 21:00 to 21:01" | 4,120, labelled provisional | 4,371 |
| Why they differ | Late events still in metro tunnels; payment failures not yet known | Every late event, every refund and failed payment included |
| Who uses it | Ishaan on the war-room screen, deciding whether to extend the Drop | Finance, creator payouts, Anushka's monthly statement |

Neither number is wrong; the dashboard must say which one it's showing.

#### Lambda and Kappa architectures

- **Lambda architecture:** run **both**. A batch layer recomputes accurate results from all the data; a speed layer gives approximate real-time results; a serving layer merges them. Accurate and fast, but you write and maintain **the same logic twice**.
- **Kappa architecture:** run **only streaming**, and keep the raw event log long enough to **replay** it. To fix a bug or change logic, start a new stream job from the beginning of the log and swap over when it catches up. One codebase, but you need a replayable log (Event Hubs or Kafka retention, plus captured files in the lake).

Most modern platforms land in between: one streaming path for real-time views, plus the same events captured to the lake for batch and machine learning.

The two shapes side by side:

```mermaid
flowchart TB
  subgraph LAMBDA["Lambda: the same logic twice"]
    E1["Events"] --> BL["Batch layer<br/>recomputes from all the data"]
    E1 --> SP["Speed layer<br/>approximate, real time"]
    BL --> SV["Serving layer merges both"]
    SP --> SV
  end
  subgraph KAPPA["Kappa: one streaming path"]
    E2["Replayable event log<br/>Event Hubs or Kafka retention, lake files"] --> SJ["Stream job"]
    SJ --> VW["Views"]
    E2 -.->|"to change logic, replay from the start"| SJ2["New stream job<br/>swap over when it catches up"]
    SJ2 -.-> VW
  end
```

> **Boundary check:** Kappa only works while you can replay. Event Hubs keeps events for days, not years (the limit depends on the tier; check the current docs), so "replay from the beginning" really means "replay from the files Capture wrote to the lake". And replaying a month takes real time: estimate it before promising a deadline.

**Edge cases and exceptions:**

- **Replays rewrite history.** A fixed bug changes last month's numbers. Version the output (a `v2` table) rather than silently overwriting.
- **Partitions cap parallelism.** Within one consumer group, each Event Hubs partition is read by one consumer at a time, so partition count caps your scale-out. On the Standard tier you can't raise it after creation (check the current docs). Size it for peak plus growth up front.

#### Windows: grouping an infinite stream

You can't "count all events" in a stream that never ends. You count **within windows**:

| Window | What it does | PulseStream example |
|---|---|---|
| **Tumbling** | Fixed size, no overlap: 21:00–21:01, 21:01–21:02 | Sales per minute during a Drop |
| **Hopping** | Fixed size, overlapping: 5-minute windows starting every minute | "Views in the last 5 minutes", refreshed each minute |
| **Sliding** | Recomputed whenever events arrive or leave, over a fixed duration | Alert when a creator gets 10,000 reports within any 60 seconds |
| **Session** | Groups a user's events separated by gaps of inactivity | One viewing session: until 30 minutes of no activity |

```text
time ---------------------------------------------->
tumbling  [ 21:00 ][ 21:01 ][ 21:02 ][ 21:03 ]
hopping   [ 21:00 ......... 21:05 ]
              [ 21:01 ......... 21:06 ]
                  [ 21:02 ......... 21:07 ]
session   [ * * *  * ]   gap > 30 min   [ * *  * ]
```

**Edge cases and exceptions:**

- **Empty windows are silent.** A window with no events produces no row at all, not a zero. A chart that draws the last value it saw shows a calm flat line during an outage. Fill gaps with zeros in the dashboard, or compare against a reference clock.
- **Hopping windows overlap.** Each event appears in five 5-minute windows. Add up hopping results and you count everything five times.
- **Sessions need a cap.** A bot that never pauses builds one session that never ends. Set a maximum session duration (Stream Analytics' session window takes one).

#### Event time, processing time and watermarks

- **Event time:** when the thing actually happened (the phone's timestamp when Kunal tapped "add to cart").
- **Processing time:** when your stream job saw it.

They differ, sometimes by a lot. Kunal's phone was in a metro tunnel; his events arrive **six minutes late**, all at once. If you count by processing time, his add-to-cart lands in the wrong minute. Counting by **event time** is right, but raises a question: when is the 21:00–21:01 window **finished**? You can't wait forever for stragglers.

A **watermark** is the stream job's statement: "I believe I've now seen everything up to time T." It usually trails the newest event time by an **allowed lateness**, say 2 minutes. When the watermark passes 21:01, the window closes and its result is emitted. Events arriving after that are **late**, and you choose a policy: drop them, adjust the timestamp into the current window, or update the already-emitted result.

> **Watch out!** Event timestamps come from phones, and phone clocks are wrong (see [Chapter 9](#sd-coordination)). Clamp obviously impossible values, and record the server receive time alongside the device time.

**A worked example.** The watermark trails the newest event time by 2 minutes. At 21:03:10 the newest event the job has seen is stamped 21:03:05, so the watermark is 21:01:05: the 21:00–21:01 window closes and is emitted. Kunal's add-to-cart, stamped 21:00:40, reaches the job at 21:06:50 from the metro tunnel, long after its window closed. What happens depends on the policy:

| Policy | Kunal's event | The dashboard |
|---|---|---|
| Drop | Thrown away | 21:00 undercounts by one, for ever |
| Adjust into the current window | Counted in 21:06 | Totals right, minute wrong |
| Update the emitted result | 21:00 is re-emitted with one more | Right, if the sink accepts updates |

> **Boundary check:** a watermark is a bet, not a fact. More allowed lateness catches more stragglers but delays every result by the same amount: with 2 minutes, the "live" figure for 21:00 can't appear before about 21:03. Choose it from the measured lateness distribution, not from how fresh you'd like the chart to feel.

#### What "exactly once" really means in streaming

Stream processors advertise exactly-once processing. Read the small print: it usually means **the processor's internal state** is updated exactly once thanks to checkpoints, and replays after a failure don't double-count **inside** the job. Whether the **output** is exactly once depends on the **sink**:
- an idempotent sink (upsert by a key such as `window + country`) makes replays harmless
- a transactional sink (Delta Lake tables with Databricks, for example) commits output together with progress
- a plain "append a row" or "send an email" sink will duplicate on replay.

The rule from [Messaging Ch 2](#messaging-delivery) applies: **at-least-once delivery plus idempotent writes** is what gets you effectively-once results.

> **Mini-challenge:** a stream job emails Anushka "Congratulations, 10,000 pairs sold!" when the running total for her Drop crosses 10,000. A worker node dies, and the job replays a minute of events from its last checkpoint. Anushka gets the email twice and screenshots both. The engine promises exactly-once. Where's the bug?

<details><summary>Answer</summary>

The engine kept its own **state** exactly once; the email is a side-effecting sink, and the replay re-ran it. Make the sink idempotent: insert a "milestone reached" row keyed by `dropId` and milestone, with a unique constraint, and send the email only from that row (an outbox). The replay's second insert fails harmlessly.

</details>

#### Backfills and reprocessing

Logic changes. Bugs happen. Keep raw events immutable in the lake, partitioned by date (`/clickstream/date=…/hour=…`), so any day can be recomputed. Batch jobs should be **rerunnable**: write to a staging location, then swap, so a rerun replaces results instead of appending duplicates.

## Trade-offs and alternatives

### Uploads

| | Why | When to use | When NOT to use | Advantages | Disadvantages | Hidden costs |
|---|---|---|---|---|---|---|
| **Through the API** | Simplest code | Tiny files (avatars under a few MB) at low volume | Video, large images, any real volume | One auth path | API bandwidth, memory and latency; double data transfer | Autoscaling compute to copy bytes |
| **Direct with SAS** | Storage handles the bytes | Almost all user uploads | When you must inspect content inline before it's stored (rare; scan after instead) | Scales with Storage, not your API | Two-step flow; size limits enforced after upload | SAS issuance and validation workers |
| **Chunked and resumable** | Survive flaky networks | Anything over a few MB on mobile | Tiny files (overhead) | Resume instead of restart; parallel speed | Client complexity; block bookkeeping | Uncommitted blocks count toward storage until cleaned up |

### Search

| | Why | When to use | When NOT to use | Advantages | Disadvantages | Hidden costs |
|---|---|---|---|---|---|---|
| **SQL `LIKE` or `=`** | Already there | Exact codes, prefixes with an index, small tables | Free-text search at scale | No new system | Full scans, no relevance | Takes the database down with it |
| **Database full-text search** (SQL Server full-text, PostgreSQL `tsvector`) | Inverted index inside the database | Modest scale, simple relevance | Hundreds of millions of documents at high QPS | Transactional freshness | Competes with OLTP for resources | Scaling search means scaling the database |
| **Dedicated search service** | Purpose-built | Real product search | Tiny datasets | Relevance, analyzers, facets, typeahead, scale-out replicas | Eventual consistency; another system | Sync pipeline, reindexing, relevance tuning effort |

### Processing

| | Why | When to use | When NOT to use | Advantages | Disadvantages | Hidden costs |
|---|---|---|---|---|---|---|
| **Batch** | Complete data, simple reruns | Reports, billing, training data | Anything that must react in seconds | Simple, cheap per event, easy to fix and rerun | Stale by design | Scheduling, backfill tooling |
| **Stream** | React now | Live dashboards, fraud, alerts, trending | When daily is good enough | Fresh results | Late data, state, checkpoints, harder to test | Always-on compute; operational skill |
| **Lambda** | Fast and accurate | Rarely now; when both are essential and tools differ | When one engine can do both | Accurate eventually, fast now | Logic written twice | Keeping two codebases in agreement |
| **Kappa** | One path | When a replayable log exists | When replaying history is too slow or costly | One codebase | Reprocessing means replaying large volumes | Log retention and lake storage |

**How to choose:** default to **direct SAS uploads with block blobs**, a **managed search service fed by an outbox or change feed**, and **one stream path plus a lake** for analytics. Add complexity only when a specific requirement demands it.

## The Azure blueprint and code

PulseStream's data platform after the fortnight of incidents:

```mermaid
flowchart TB
    subgraph CLIENTS["Apps"]
        APP["Phone and web apps"]
    end
    subgraph MEDIA["Media path"]
        API["Upload API<br/>issues user delegation SAS"]
        BLOB["Blob Storage<br/>raw-uploads and media"]
        EG["Event Grid<br/>BlobCreated"]
        WQ["Queue"]
        WK["Workers on Container Apps jobs"]
        FD["Front Door<br/>serves media"]
    end
    subgraph SEARCH["Search path"]
        OUT["Outbox from posts database"]
        IDX["Indexing worker"]
        AIS["Azure AI Search"]
    end
    subgraph EVENTS["Analytics path"]
        EH["Event Hubs<br/>clickstream"]
        ASA["Stream Analytics<br/>per-minute windows"]
        DASH["Live dashboards"]
        LAKE["ADLS Gen2 lake<br/>via Event Hubs Capture"]
        DBX["Databricks batch jobs"]
        WH["Warehouse and reports"]
    end
    APP -->|"1 ask for SAS"| API
    APP -->|"2 upload blocks"| BLOB
    BLOB --> EG --> WQ --> WK --> BLOB
    BLOB --> FD
    OUT --> IDX --> AIS
    APP -->|"search"| AIS
    APP -->|"events"| EH
    EH --> ASA --> DASH
    EH --> LAKE --> DBX --> WH
```

### Issuing a user delegation SAS in C#

The API uses its **managed identity** (no account keys) to get a user delegation key, then signs a SAS for exactly one blob. Shape only: check names against the package versions you install.

```csharp
using Azure.Identity;
using Azure.Storage.Blobs;
using Azure.Storage.Sas;

public sealed class UploadSasIssuer(BlobServiceClient blobService)   // built with DefaultAzureCredential
{
    public async Task<Uri> IssueAsync(long creatorId, Guid uploadId, CancellationToken ct)
    {
        DateTimeOffset now = DateTimeOffset.UtcNow;
        DateTimeOffset expires = now.AddMinutes(15);

        // A key signed by Entra ID; requires the "Storage Blob Delegator" role (or a data role that includes it).
        var key = await blobService.GetUserDelegationKeyAsync(now.AddMinutes(-5), expires, ct);

        var blob = blobService.GetBlobContainerClient("raw-uploads")
                              .GetBlobClient($"{creatorId}/{uploadId}.mp4");

        var sas = new BlobSasBuilder
        {
            BlobContainerName = blob.BlobContainerName,
            BlobName = blob.Name,                     // one blob only
            Resource = "b",
            StartsOn = now.AddMinutes(-5),            // tolerate small clock skew between our servers and Storage
            ExpiresOn = expires,
            Protocol = SasProtocol.Https
        };
        sas.SetPermissions(BlobSasPermissions.Create | BlobSasPermissions.Write);   // no read, list or delete

        var uri = new BlobUriBuilder(blob.Uri)
        {
            Sas = sas.ToSasQueryParameters(key, blobService.AccountName)
        };
        return uri.ToUri();
    }
}
```

### A resumable block upload in C#

Here's Anushka's upload that drops at 97%, as the client sees it:

```mermaid
sequenceDiagram
  participant App as Creator app
  participant Blob as Blob Storage
  App->>Blob: Put Block 000001 to 000290, each with a checksum
  Note over App: Wi-Fi to mobile data, the connection drops at 97%
  App->>Blob: Get Block List, uncommitted blocks
  Blob-->>App: 000001 to 000290 are already stored
  App->>Blob: Put Block 000291 to 000300 only
  App->>Blob: Put Block List, in order
  Note over Blob: The blob appears all at once, complete
```

The same algorithm a mobile SDK would follow, shown with the .NET Storage SDK.

```csharp
using Azure.Storage.Blobs.Specialized;
using Azure.Storage.Blobs.Models;
using System.Security.Cryptography;
using System.Text;

public static async Task UploadResumableAsync(Uri sasUri, Stream file, CancellationToken ct)
{
    const int BlockSize = 8 * 1024 * 1024;                              // 8 MB blocks
    var blob = new BlockBlobClient(sasUri);

    // Step 5: find blocks that already arrived in a previous attempt.
    var already = new HashSet<string>();
    try
    {
        var list = await blob.GetBlockListAsync(BlockListTypes.Uncommitted, cancellationToken: ct);
        foreach (var b in list.Value.UncommittedBlocks) already.Add(b.Name);
    }
    catch (Azure.RequestFailedException e) when (e.Status == 404) { /* first attempt */ }

    var ids = new List<string>();
    using var throttle = new SemaphoreSlim(6);                         // step 3: parallel, but bounded
    var uploads = new List<Task>();
    var buffer = new byte[BlockSize];
    int index = 0, read;

    while ((read = await file.ReadAtLeastAsync(buffer, BlockSize, throwOnEndOfStream: false, ct)) > 0)
    {
        string id = Convert.ToBase64String(Encoding.UTF8.GetBytes(index.ToString("D6")));  // step 2: same length
        ids.Add(id);
        index++;
        if (already.Contains(id)) continue;                            // resume: skip what's there

        byte[] chunk = buffer[..read];
        byte[] md5 = MD5.HashData(chunk);                              // step 4: integrity check
        await throttle.WaitAsync(ct);
        uploads.Add(Task.Run(async () =>
        {
            try
            {
                await blob.StageBlockAsync(id, new MemoryStream(chunk),
                    new BlockBlobStageBlockOptions { TransferValidation = new() { PrecalculatedChecksum = md5, ChecksumAlgorithm = Azure.Storage.StorageChecksumAlgorithm.MD5 } },
                    ct);
            }
            finally { throttle.Release(); }
        }, ct));
    }

    await Task.WhenAll(uploads);
    await blob.CommitBlockListAsync(ids, cancellationToken: ct);        // step 6: atomic commit
}
```

> **Watch out!** The options type for per-block checksums has changed between SDK versions. Check the current `StageBlockAsync` overloads in the version you install.

### Routing blob events to a queue

```bash
# Only final commits in raw-uploads, delivered to a Service Bus queue for the workers.
az eventgrid event-subscription create \
  --name raw-uploads-created \
  --source-resource-id "$STORAGE_ACCOUNT_ID" \
  --included-event-types Microsoft.Storage.BlobCreated \
  --subject-begins-with /blobServices/default/containers/raw-uploads/ \
  --advanced-filter data.api StringIn PutBlockList PutBlob \
  --endpoint-type servicebusqueue \
  --endpoint "$SERVICE_BUS_QUEUE_ID"
```

> **Watch out!** On an account with a **hierarchical namespace** (ADLS Gen2), uploads through the Data Lake API finish with a different operation (`FlushWithClose`), so a filter on `PutBlockList` and `PutBlob` alone can miss them. Keep raw uploads in a plain blob account, or add that value to the filter (check the current event schema).

### A lifecycle rule

```json
{
  "rules": [
    {
      "name": "raw-originals-to-archive",
      "enabled": true,
      "type": "Lifecycle",
      "definition": {
        "filters": { "blobTypes": ["blockBlob"], "prefixMatch": ["raw-uploads/"] },
        "actions": {
          "baseBlob": {
            "tierToCool":    { "daysAfterModificationGreaterThan": 7 },
            "tierToArchive": { "daysAfterModificationGreaterThan": 90 }
          }
        }
      }
    },
    {
      "name": "renditions-cool-when-idle",
      "enabled": true,
      "type": "Lifecycle",
      "definition": {
        "filters": { "blobTypes": ["blockBlob"], "prefixMatch": ["media/"] },
        "actions": {
          "baseBlob": {
            "tierToCool": { "daysAfterLastAccessTimeGreaterThan": 60 },
            "enableAutoTierToHotFromCool": true
          }
        }
      }
    }
  ]
}
```

The second rule needs **last access time tracking** turned on for the storage account.

What the two rules do to a blob over time:

```mermaid
stateDiagram-v2
  state "Raw upload, Hot" as RawHot
  state "Raw upload, Cool" as RawCool
  state "Raw upload, Archive" as RawArchive
  state "Rendition, Hot" as RendHot
  state "Rendition, Cool" as RendCool
  [*] --> RawHot: a creator upload is committed
  RawHot --> RawCool: 7 days after the last modification
  RawCool --> RawArchive: 90 days after the last modification
  [*] --> RendHot: a worker writes the rendition
  RendHot --> RendCool: 60 days without access
  RendCool --> RendHot: read again, auto-tiered back to Hot
```

### An Azure AI Search index for posts

```json
{
  "name": "posts-v3",
  "fields": [
    { "name": "postId",      "type": "Edm.String", "key": true, "filterable": true },
    { "name": "title",       "type": "Edm.String", "searchable": true, "analyzer": "en.microsoft" },
    { "name": "titleHi",     "type": "Edm.String", "searchable": true, "analyzer": "hi.microsoft" },
    { "name": "description", "type": "Edm.String", "searchable": true, "analyzer": "en.microsoft" },
    { "name": "creatorName", "type": "Edm.String", "searchable": true, "filterable": true },
    { "name": "category",    "type": "Edm.String", "filterable": true, "facetable": true },
    { "name": "priceInr",    "type": "Edm.Double", "filterable": true, "facetable": true, "sortable": true },
    { "name": "likes",       "type": "Edm.Int64",  "sortable": true },
    { "name": "createdAt",   "type": "Edm.DateTimeOffset", "filterable": true, "sortable": true },
    { "name": "isLiveDrop",  "type": "Edm.Boolean", "filterable": true }
  ],
  "suggesters": [
    { "name": "typeahead", "searchMode": "analyzingInfixMatching", "sourceFields": ["title", "creatorName"] }
  ],
  "scoringProfiles": [
    {
      "name": "fresh-and-popular",
      "text": { "weights": { "title": 3, "creatorName": 2, "description": 1 } },
      "functions": [
        { "type": "freshness", "fieldName": "createdAt", "boost": 2,
          "parameters": { "boostingDuration": "P7D" }, "interpolation": "quadratic" },
        { "type": "magnitude", "fieldName": "likes", "boost": 1.5,
          "parameters": { "boostingRangeStart": 0, "boostingRangeEnd": 1000000 }, "interpolation": "logarithmic" }
      ]
    }
  ],
  "defaultScoringProfile": "fresh-and-popular"
}
```

Synonym maps, semantic ranking and vector fields can be added on top (see [semantic search and vector stores](#azure-semantic-search)).

> **Watch out!** Some changes need a new index. You can add a field to a live index, but you can't change an existing field's type or analyzer in place (check the current docs). Plan those as `posts-v4`, built side by side. (The reindex war story below began with adding a field, which never needed a rebuild at all.)

### Pushing changes from the outbox to the index

**The algorithm:**
1. When a post is created or edited, the posts service writes the change and an **outbox** row in the same transaction ([Messaging Ch 3](#messaging-outbox)).
2. A relay publishes `PostChanged` events to a queue.
3. The indexing worker reads a batch, loads the current state of each post (so out-of-order events don't matter), and **merges or uploads** them by `postId`, which is idempotent.
4. Deletes send a delete action for the key.

```csharp
using Azure.Search.Documents;
using Azure.Search.Documents.Models;

public async Task IndexBatchAsync(SearchClient search, IReadOnlyList<PostChanged> events, IPostReader posts, CancellationToken ct)
{
    var batch = new IndexDocumentsBatch<PostDocument>();
    foreach (var postId in events.Select(e => e.PostId).Distinct())
    {
        var post = await posts.GetCurrentAsync(postId, ct);           // current state, not the event payload
        if (post is null || post.IsDeleted)
            batch.Actions.Add(IndexDocumentsAction.Delete(new PostDocument { postId = postId.ToString() }));
        else
            batch.Actions.Add(IndexDocumentsAction.MergeOrUpload(PostDocument.From(post)));
    }

    var result = await search.IndexDocumentsAsync(batch, new IndexDocumentsOptions { ThrowOnAnyError = false }, ct);
    var failed = result.Value.Results.Where(r => !r.Succeeded).Select(r => r.Key).ToList();
    if (failed.Count > 0) throw new RetryableIndexingException(failed);   // the message is retried, idempotently
}
```

### Stream Analytics: Drop sales per minute, by country

```sql
-- Input: clickstream from Event Hubs. Output: a dashboard store.
SELECT
    System.Timestamp() AS WindowEnd,
    country,
    COUNT(*) AS purchases,
    SUM(CAST(amountInr AS float)) AS revenueInr
INTO dropDashboard
FROM clickstream TIMESTAMP BY eventTime          -- count by event time, not arrival time
WHERE eventType = 'purchase' AND dropId = 'monsoon-runner'
GROUP BY country, TumblingWindow(minute, 1);

-- "Views in the last 5 minutes", refreshed every minute
SELECT System.Timestamp() AS WindowEnd, creatorId, COUNT(*) AS views
INTO trendingCreators
FROM clickstream TIMESTAMP BY eventTime
WHERE eventType = 'view_start'
GROUP BY creatorId, HoppingWindow(minute, 5, 1);
```

The job's **event ordering** settings define how late an event may arrive (the late-arrival tolerance) and what happens to events outside it (adjust or drop). PulseStream uses a 2-minute tolerance and adjusts later events into the current window, after measuring that 99.7% of events arrive within 2 minutes.

### Databricks structured streaming with a watermark

For heavier logic (joins with reference data, machine learning features) PulseStream uses Databricks. PySpark shown, since that's the natural language here:

```python
from pyspark.sql import functions as F

events = (spark.readStream
          .format("kafka")                                     # Event Hubs Kafka endpoint
          .options(**eventhubs_kafka_options)
          .option("subscribe", "clickstream")
          .load()
          .select(F.from_json(F.col("value").cast("string"), schema).alias("e"))
          .select("e.*"))

per_minute = (events
    .withWatermark("eventTime", "2 minutes")                   # how long to wait for late events
    .groupBy(F.window("eventTime", "1 minute"), "country", "eventType")
    .count())

(per_minute.writeStream
    .format("delta")
    .outputMode("append")
    .option("checkpointLocation", "abfss://checkpoints@pulselake.dfs.core.windows.net/per_minute")
    .toTable("analytics.events_per_minute"))                   # transactional sink: replays don't duplicate
```

### Capturing everything to the lake

- **Event Hubs Capture** writes every event to **ADLS Gen2** (Blob Storage with a hierarchical namespace) as files on a schedule or size threshold, with no code. Capture's default format is Avro; check the current options for other formats.
- **Data Factory** (or Fabric pipelines) copies data from operational databases into the lake on a schedule, from **read replicas**, never the primary.
- **Databricks jobs** or **Microsoft Fabric** turn raw files into clean tables for reports and machine learning. Fabric's **Real-Time Intelligence** (eventstreams and KQL-based eventhouses) is another option for live analytics; check the current product names and features.
- Analysts query the **lake and warehouse**, not production. Friday's incident can't happen again.

### Production guardrails

- [ ] No API endpoint accepts file uploads larger than a few MB; everything bigger uses SAS.
- [ ] SAS tokens are **user delegation**, scoped to one blob, create or write only, HTTPS only, valid for minutes, and never logged.
- [ ] Uploads are **chunked and resumable**, with per-block checksums.
- [ ] Workers validate size, type and ownership after upload, and delete anything invalid.
- [ ] Event-driven processing is **idempotent** (keyed by blob ETag or version) and has a dead-letter path.
- [ ] Raw uploads and served media live in **different containers**; only media is behind Front Door.
- [ ] Lifecycle rules exist for every container, and soft delete and versioning are on.
- [ ] No search runs `LIKE '%…%'` against production tables.
- [ ] The search index is fed by an outbox or change feed, with idempotent merge-or-upload, and can be **rebuilt side by side**.
- [ ] Zero-result searches and click-through rates are measured.
- [ ] Analytics never queries production primaries; stream jobs count by **event time** with an explicit lateness policy.
- [ ] Stream outputs are idempotent or transactional; raw events are kept immutable for replay.

## Back-of-the-envelope

**Uploads at 100M DAU:**
- Say 1% of daily users post one video a day: **1 million videos a day**.
- Average raw size of a short video: about **60 MB**.
- Raw ingress: 1,000,000 × 60 MB = **60 TB a day**.
- Average rate: 60 TB ÷ 86,400 s ≈ **0.7 GB/s**, about **5.6 Gbit/s**. Evening peaks are 3 times that: about **17 Gbit/s**. Through the API, that's a fleet of servers doing nothing but copying. Through SAS, it's Storage's problem.
- Renditions add roughly half again: **about 90 TB a day** written in total.

**Viewing egress:**
- 100M users × 30 videos a day × 8 MB delivered on average = **24 PB a day**.
- 24 PB ÷ 86,400 s ≈ **280 GB/s**, about **2.2 Tbit/s** on average. This must be served by the CDN edge; every 1% of cache hit ratio is about 240 TB a day that doesn't come from the origin.

**Clickstream:**
- 100M users × 200 events a day = **20 billion events a day**.
- 20 × 10^9 ÷ 86,400 ≈ **230,000 events per second** on average, about **700,000 per second** at peak.
- At about 1 KB each: **20 TB a day** into the lake, before compression.
- Event Hubs capacity is sold in units with per-unit ingress limits (on the order of 1 MB per second or 1,000 events per second per throughput unit on Standard; check current limits). At peak, about 700 MB/s needs many units or a Premium or Dedicated tier, and **partitions** to match the number of parallel consumers.

**Search:**
- 100M users × 5 searches a day = **500 million queries a day**: about **5,800 QPS** on average, **20,000 QPS** at peak.
- 900 million posts × about 2 KB indexed = **1.8 TB** of index. That's spread over several **partitions** (for size) and served by several **replicas** (for query throughput and availability).

## Production war stories

> **Production war story: the old video that went offline.** A lifecycle rule moved any rendition not **modified** for 90 days to Archive. Videos are never modified after transcoding, so every video older than 90 days went to Archive. A year later, Anushka's anniversary repost linked her first-ever video. It was in Archive: rehydration takes hours, and millions of people saw an error. Fix: tier by **last access time**, never archive served media, and keep a "pin hot" tag for creators' featured content.

> **Production war story: the reindex that emptied search.** To add a new field, an engineer deleted the live `posts` index and recreated it, planning to refill it "in a few minutes". Refilling 900 million documents took 40 minutes, during which every search returned nothing, during a Drop. Fix: build `posts-v4` alongside `posts-v3`, fill and verify it, then switch the app's active index setting. The old index stays for a day as a rollback.

> **Production war story: the metro tunnel undercount.** The first Drop dashboard used a 10-second lateness tolerance. Phones in metro tunnels and on weak mobile data deliver events in bursts minutes later, so those events were dropped, and the live dashboard undercounted Drop sales by 6% compared with the next day's batch report. Finance didn't trust either number. Fix: measure the real lateness distribution, set the tolerance to cover 99.7% of events, label live numbers as provisional, and reconcile with batch.

## Interview corner

**Q: Why shouldn't users upload videos through your API servers?**
A: The API becomes a bandwidth and memory bottleneck, uploads compete with normal requests, and you pay to move every byte twice. Issue a short-lived, narrowly scoped SAS and let the client upload directly to Blob Storage, in resumable chunks. See the [Tier 1 bank](#sd-interview-tier1).

**Q: How does an inverted index make search fast?**
A: It maps each term to the list of documents that contain it, built once at indexing time with the same analyzer used for queries. A search looks up a few postings lists and scores the candidates with BM25, instead of scanning every document.

**Q: How do you keep a search index consistent with the database?**
A: You don't make it strongly consistent. Feed it from an outbox or change feed, make indexing idempotent (merge or upload by key, reading current state), design the UI for a few seconds of lag, and rebuild into a new index then switch, rather than editing the live one. More in the [Tier 2 bank](#sd-interview-tier2).

**Q: Batch or stream for a live Drop dashboard?**
A: Stream, counting by event time in tumbling windows with a watermark and an explicit late-data policy, writing to an idempotent sink. Keep the raw events in the lake and reconcile with a batch job afterwards.

**Q: What does exactly-once mean in a streaming engine?**
A: Usually that the engine's internal state isn't double-counted after a failure, thanks to checkpoints. End-to-end exactly-once also needs an idempotent or transactional sink. See the [Tier 3 bank](#sd-interview-tier3), and [Case study 5](#sd-case-video) for the full media pipeline.

## Check your understanding

1. The SAS is already scoped to one blob. Why does it still need to expire in minutes?

<details><summary>Answer</summary>

It's a bearer token: anyone holding the URL can use it, and you can't revoke one user delegation SAS on its own. A short expiry is the revocation mechanism. Resumes ask for a fresh SAS.

</details>

2. What happens if the app commits the block list with two block IDs swapped?

<details><summary>Answer</summary>

Storage commits it happily. The blob is valid and the video is scrambled. Block order is decided only by the list, so the client must build it from the file's order, not from the order uploads finished.

</details>

3. Posts are hard-deleted in SQL and the index is fed by a pull indexer with no deletion policy. What do users see?

<details><summary>Answer</summary>

Ghost results: deleted posts still appear in search and fail when tapped. Add a soft-delete column with a deletion-detection policy, or push deletes from the outbox.

</details>

4. Lambda or Kappa for PulseStream's clickstream, and what must be true for your choice?

<details><summary>Answer</summary>

Kappa-ish: one streaming path for live views, with every event captured to the lake. It needs a replayable history (Capture files, not just Event Hubs retention) and an estimate of how long a replay takes. Lambda only if the two paths truly need different engines.

</details>

5. Why tier renditions by last access rather than last modification?

<details><summary>Answer</summary>

Renditions are never modified after transcoding, so "90 days since modified" archives every old video, including the one that goes viral again. Last access follows what viewers actually do.

</details>

## Key takeaways

- **Bytes go to Storage, not through your API.** User delegation SAS, one blob, write only, minutes to live.
- **Chunk everything big.** Block blobs make uploads resumable, parallel and atomic on commit.
- **Process uploads by events**, idempotently, and serve only processed variants through the CDN.
- **Tier and protect** storage deliberately, based on access, not modification.
- **Search needs an inverted index**, analyzers and BM25, fed from your database by an outbox or change feed, and rebuilt side by side.
- **Batch for completeness, stream for freshness.** Count by event time, set a watermark, and make outputs idempotent.
- **Keep analytics off production.** Event Hubs, the lake, and replicas exist so dashboards can't break checkout.

## Sources

- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly), chapter 3 (storage and indexes, full-text search), chapter 10 (batch processing) and chapter 11 (stream processing).
- Tyler Akidau, Slava Chernyak and Reuven Lax, *Streaming Systems* (O'Reilly): event time, watermarks and windows.
- Nathan Marz, "How to beat the CAP theorem" (2011), on the Lambda architecture; Jay Kreps, "Questioning the Lambda Architecture" (2014), which introduced Kappa.
- Stephen Robertson and Hugo Zaragoza, "The Probabilistic Relevance Framework: BM25 and Beyond" (2009).
- Christopher Manning, Prabhakar Raghavan and Hinrich Schütze, *Introduction to Information Retrieval* (Cambridge University Press): inverted indexes, tokenisation and stemming.
- Alex Xu, *System Design Interview*, volume 1 ("Design a search autocomplete system", "Design YouTube") and volume 2.
- Microsoft Learn: "Create a user delegation SAS"; "Understand block blobs, append blobs and page blobs" and the Put Block and Put Block List REST operations; "Reacting to Blob storage events" with Event Grid; "Access tiers for blob data"; "Optimize costs by automatically managing the data lifecycle"; "Soft delete for blobs", "Blob versioning" and "Immutable storage".
- Microsoft Learn: "Introduction to Azure AI Search"; "Indexers in Azure AI Search"; "Add scoring profiles"; "Add autocomplete and search suggestions"; "Analyzers for text processing".
- Microsoft Learn: "Capture events through Azure Event Hubs in Azure Blob Storage or Azure Data Lake Storage"; "Introduction to Stream Analytics windowing functions"; "Configuring event ordering policies for Azure Stream Analytics"; Azure Databricks structured streaming documentation; Microsoft Fabric Real-Time Intelligence overview.
- Azure Architecture Center: "Valet Key pattern" and "Choose a search data store".
