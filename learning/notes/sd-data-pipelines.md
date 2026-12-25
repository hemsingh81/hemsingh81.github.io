---
title: Chapter 10 · Blobs, search and data pipelines
track: System Design
date: 2026-12-01
summary: At 60 to 80 million users, video uploads block PulseStream's API, LIKE searches time out and reports slow down the live system, so this chapter covers uploads straight to storage with SAS, uploads in chunks, inverted indexes and BM25, and batch and stream processing, with Azure Blob Storage, Event Grid, Azure AI Search, Event Hubs, Stream Analytics and Databricks.
---

Priya puts her shoes on. The video on her phone is 97 percent sent, so the rest can go on the way. She closes the door behind her and looks again: 0 percent. After this chapter, you can send big files past your API and build a search that finds the right post. And you can count a live sale without slowing down the shop.

## Learning objectives

After reading this page, you'll be able to:

- Send large uploads straight to storage instead of through your API.
- Explain how an inverted index makes text search fast.
- Compare batch processing with stream processing.
- Keep analytics work away from your production database.

## In short

At first, everything goes through the API and into SQL. Three kinds of data become too big for that design:
- **Big files**: videos and images. They should go **straight from the phone to Blob Storage** (Azure's store for files). The app uses a short-lived SAS token (a permission slip) and sends the file in parts that can be resumed. The file never goes through your API servers.
- **Text people search**: a SQL `LIKE '%…%'` reads everything and does not understand language. Search needs an **inverted index** (a list of words and where each one appears). It also needs analyzers (they prepare the words) and relevance scoring (BM25, which ranks the best matches). Your database keeps this index up to date.
- **Events you analyse**: billions of clicks a day. They go through **Event Hubs** (a service that receives large numbers of events). Then they go into **stream processing** (working on data as it arrives) for live dashboards. They also go into a **data lake** (a large, cheap store of raw files) for batch processing (working on a lot of data at once). This keeps them away from the production databases (the live ones).

> **Related tracks:** [Data Engineering: The OmniRetail Data story and cross-link map](#de-story); [Data Engineering: Ch 7 · Production vector data pipelines](#de-vector-pipelines); [RAG and LLM Applications: Ch 4 · Data ingestion and layout-aware parsing](#rag-ingestion).

On Azure:
Blob Storage with user delegation SAS and block uploads, Event Grid and Azure AI Search.
Event Hubs with Capture, Azure Stream Analytics, Azure Databricks, Data Factory and Microsoft Fabric.

## Words you need

| Word | Simple meaning |
|---|---|
| Blob | A file kept in cloud storage |
| SAS token | A signed, short-lived permission to use one thing in storage |
| Block | One part of a big file |
| Commit | Make the change final |
| Event | A small message that says something happened |
| Queue | A waiting line of messages for workers |
| Worker | A program that does jobs in the background |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once. |
| Index | A list built in advance, so finding things is fast |
| Analyzer | The step that splits text into words and tidies them |
| Batch | Process a lot of saved data in one go, on a schedule |
| Stream | Process events one after another, as they arrive |
| Window | A slice of time used for counting, such as one minute |
| Sink | The place where a job writes its results |
| Replay | Read old events again from the start |

## The scaling crisis

**18:52, a Tuesday in late October.** In the Pune office, the bandwidth (network traffic) graph on the big screen has shot straight up. Amit reads Priya's latest story aloud from his phone, in a flat voice: "Third time. From zero. Is anyone at PulseStream awake?" Thirty million people have just read it.

Meera keeps looking at the API dashboard. "Comments are at fourteen seconds," she says. "Why are *comments* slow because of *videos*?"

By Friday, search and analytics have the same question. You are now drawing three separate paths where there was only one.

PulseStream has **62 million daily active users**. Creators post 700,000 videos a day. Many are filmed in 4K (very high quality). Three things go wrong in one week.

### Tuesday: the upload that took down comments

**18:05.** Priya starts to upload a 2.4 GB behind-the-scenes video for her Friday Drop. The app sends it the usual way. It makes one big `POST /videos` call to the PulseStream API. The API receives the bytes and writes them to Blob Storage.

**18:20.** Hundreds of creators upload their evening videos the same way.
- Every upload keeps an API connection open for minutes.
- The network cards of the API pods (running copies of the API) are full.
- Their memory grows as the request buffers (temporary holding areas) fill up.
- The autoscaler adds pods, because CPU is high. The CPU is busy copying bytes.

**18:31.** Raju, in Pune, cannot post a comment. His request is waiting behind video bytes on the same pods. Comment latency (the delay) goes from 80 ms to 14 seconds.

**18:44.** Priya's upload fails at 97% when her phone moves from Wi-Fi to mobile data. The app starts again **from zero**. She tries three times. Then she posts an angry story to her 30 million followers.

Ritu, the network and edge engineer, looks at the bandwidth graphs. "Our API is a very expensive, very slow file copier," she says. "Every video byte goes in through Front Door, through the API, then out again to Storage. We pay for it twice, and we break comments while we do it."

### Thursday: the search box that searched nothing

**21:00.** A Drop of limited-edition "Monsoon Runner" sneakers goes live. Two million people type into the search box.

The search box runs this on Azure SQL:

```sql
SELECT TOP 20 PostId, Title FROM dbo.Posts
WHERE Title LIKE '%sneaker%' OR Description LIKE '%sneaker%'
ORDER BY CreatedAt DESC;
```

There are **900 million posts**. The pattern starts with `%`, so the database cannot use the index on `Title`. Every search reads every row. CPU on the posts database reaches 100%. Searches time out. So does everything else on that database: likes, comments and the Drop page itself.

The searches that do finish give bad results. Does "sneakers" fail to match "sneaker"? Here it matches, but only by luck. "running shoes" finds nothing about "runners". "Monsoon Runner" with a typing mistake finds nothing. And results are sorted newest first, not most relevant (useful) first.

### Friday: the dashboards that were always a day late

Rajesh (CEO) wants a live dashboard of the Drop: views, add-to-carts and sales per minute, per country. Today there is only a nightly SQL job that builds yesterday's numbers.

At 21:14, during the Drop, a data analyst wants fresher numbers. They run a heavy "sales by creator by hour" query on the production read replica (a live copy used for reading).
- The query uses all of the replica's IO (disk reading and writing).
- Replication lag (how far the copy is behind) grows to 4 minutes.
- Users see old stock levels: "in stock!" for sneakers that are already sold out.

Meera (CTO) sums up the review: "We have three different kinds of work (files, search, analytics). We have been pushing all of them through the same API and the same database. Each needs its own path."

## The core mechanism in plain English

Three kinds of work need three paths. Start with the heaviest one: the videos.

### Part A: big files belong in blob storage, not in your API

**In plain English:** your API should decide *who* may upload *what*. Then it should step aside. The bytes go from the phone straight to storage. The phone carries a small, short-lived permission slip that the API signed.

**Analogy: hotel valet parking.** A guest with a car does not drive it through the hotel lobby to the reception desk. Reception checks the booking and gives a **parking ticket**. The guest drives straight to the garage.

- Your API is reception.
- Blob Storage is the garage.
- A **SAS token** is the parking ticket.

But a parking attendant looks at the car and can refuse a lorry. A SAS is checked by a machine. It reads only what is written on the SAS: the path, the permissions and the expiry time.

A rule that is not written there, such as "no bigger than 3 GB", is not checked.

> 🔗 **Deep dive:** For the general pattern, and other places it fits, see [Design Patterns · Ch 10 · Claim check, asynchronous request-reply and valet key — Pattern: Valet Key](#dp-claim-check-async/h-pattern-valet-key).

#### Direct-to-storage uploads with SAS, step by step

1. The app asks the API: "I want to upload a 2.4 GB video."
2. The API checks who the user is and whether they may do this. They must be a creator, not banned, and within quota (their allowed limit). The API creates an **upload record** in the database: `uploadId`, owner, expected size, status `Pending`.
3. The API creates a **SAS token** (Shared Access Signature). It allows **only** writing to **one** blob path (file address), such as `raw-uploads/{creatorId}/{uploadId}.mp4`, for the next **15 minutes**. The API returns the URL to the app.
4. The app uploads **directly to Blob Storage** with that URL, in chunks (see the next section). The API never sees any video bytes.
5. When the upload is committed (finished), Blob Storage raises a **BlobCreated** event through **Event Grid** (a service that delivers events).
6. The event goes into a **queue**. A worker checks the file: size, type, malware scan (virus check), and that the upload record exists. Then it starts processing: thumbnails (small preview images) and transcoding (converting the video to other formats). It marks the upload `Ready`.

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

It's 18:20 again, with the new design (illustrative numbers). Look at Raju's comment: nobody repaired the comments, and they are fast again.

| | Before: bytes through the API | After: bytes straight to Storage |
|---|---|---|
| What the API does per upload | Keeps a connection open for minutes and copies 2.4 GB | One short request: check, write a record, sign a SAS |
| API time per upload | Minutes | Tens of milliseconds |
| Who handles the evening peak | API pods. More are added because CPU is busy copying. | Blob Storage, which is built for exactly this |
| Raju's comment at 18:31 | Waits behind video bytes: 14 seconds | Same pods, no video bytes: back near 80 ms |
| Priya's drop at 97% | Start again from zero | Send only the missing blocks (two sections down) |

> **Boundary check:** direct uploads move the bytes. They do not move the responsibility. Storage cannot tell if a file is really a video, within quota or free of malware. So the worker checks the file **after** the upload. Nothing is shown to users until the worker approves it. Also, a phone can upload directly only if it can reach the storage address.

**Edge cases and exceptions:**

- **The SAS expires during the upload.** 2.4 GB at an average 16 Mbit/s takes about 20 minutes. That is longer than a 15-minute SAS, so later block requests are refused. Let the app ask for a new SAS for the **same** `uploadId`. The API checks again that the record is still `Pending` and belongs to this creator. Then the upload continues.
- **A locked-down storage account.** If public network access is off, phones cannot reach it. Keep `raw-uploads` in a separate account just for incoming files. It accepts only HTTPS with a SAS. Keep internal data in accounts behind private endpoints (private network addresses).
- **Browser uploads.** The web app uploads from a different origin (website address). So the account needs a **CORS** rule (a browser permission rule). It must allow PulseStream's origins and the `PUT` method. Phones do not need this. Browsers do.

#### Which kind of SAS?

| SAS type | Signed with | Can be revoked (cancelled) by | Use it for |
|---|---|---|---|
| **User delegation SAS** | A key that you get with **Microsoft Entra ID** sign-in details (your API's managed identity) | Revoking the user delegation key, or the identity's permissions | **The default** for apps: no storage account keys anywhere |
| **Service SAS** | The storage **account key** | Changing the account key (this breaks every other SAS too), or a stored access policy | Old systems, or places where Entra ID is not available |
| **Account SAS** | The storage **account key** | Changing the account key | Rarely. It can cover several services, so it is powerful and risky. |

A managed identity is an account that Azure manages for your app, with no password for you to store.

> **Watch out!** A SAS is a bearer token: whoever has the URL can use it.
> - Keep the access very small: one blob path, write or create only. No read, no list, no delete.
> - Keep the expiry short (minutes).
> - Require HTTPS.
> - Never write full SAS URLs to logs.
>
> A SAS also **cannot limit file size**. So the worker must check the size after upload and delete anything over quota.

**Edge cases and exceptions:**

- **User delegation keys expire.** A key is valid for at most seven days. No SAS signed with it can live longer than the key (check the current docs). Each API instance should keep one key for a few hours. Do not get a new key for every upload.
- **No stored access policies.** Those work with service SAS, not user delegation SAS (check the current docs). If someone suggests one "for revocation", they are really suggesting account keys again.

#### Chunked, resumable uploads with block blobs

To upload 2.4 GB in one request, nothing may go wrong on a phone for several minutes. If it fails at 97%, you start again. **Block blobs** (files built from separate blocks) fix this.

**Analogy:** you post a big jigsaw puzzle in numbered envelopes. If one envelope is lost, you send just that one again. At the end, you send a list that says "put together envelopes 1 to 600 in this order". But nobody at the post office looks at the picture. If your list has the envelopes in the wrong order, Storage accepts it. You get a valid video file with the parts mixed up.

**The algorithm:**
1. Split the file into blocks, for example **8 MB** each. A 2.4 GB file becomes about 300 blocks.
2. Give each block an ID. IDs must be base64 strings (text in a safe encoding). **All IDs in one blob must be the same length**. So use numbers padded with zeros, like `000001`.
3. Upload blocks with **Put Block**, several at the same time (4 to 8 is usual on mobile). Each block is stored but **uncommitted**: it is not yet visible as part of the blob.
4. Send a checksum (a short value that detects damage, MD5 or CRC64) with each block. Storage then rejects damaged blocks.
5. If the connection drops, ask Storage which blocks it already has (**Get Block List** for uncommitted blocks). Upload only the missing ones.
6. When all blocks are there, call **Put Block List** with the list of IDs in order. This **commits** the blob atomically (all in one step): it appears all at once, complete.
7. Blocks that are never committed are deleted automatically after about a week. So abandoned uploads clean themselves up.

One block blob can hold up to 50,000 blocks, so files can be very large (check the current limits for block size and blob size). Priya's next upload drops at 97%. It continues 4 seconds later and finishes. She does not notice.

> **Aha!** For big files on phones, resumable uploads are not just a nice extra. They change the failure from "start again" to "send the last two envelopes". That decides whether a creator on a train finishes the upload or gives up.

> **Boundary check:** block blobs let you resume an upload, but things can still go wrong. Each block is stored completely or not at all. But nothing checks that all blocks come from the **same version** of the file. And uncommitted blocks still use space until they are committed or cleaned up.

**Edge cases and exceptions:**

- **The file changed between attempts.** Priya cuts ten seconds and taps upload again. Blocks 1 to 290 from the old version are still there. A simple resume would join old and new parts. Store the file size and a hash (a fingerprint) of the first and last blocks in the upload record. If they are different, start a new `uploadId`.
- **Very large files.** With 8 MB blocks, 50,000 blocks limits one blob to about 390 GiB. That is plenty for phone video. For raw camera footage, choose a bigger block size. Do not just hope it fits.

#### After the upload: event-driven processing

Do not make the app wait while you create thumbnails. The commit starts a chain of steps (event-driven means each step starts because an event arrived):

1. **Event Grid** publishes `Microsoft.Storage.BlobCreated` for the `raw-uploads` container (folder). Filter by path prefix, and only for the final commit.
2. Event Grid delivers it to a **Service Bus queue or Storage queue**. A queue holds sudden bursts and lets you add more workers (see [Messaging Ch 1](#messaging-why)).
3. **Workers** (Container Apps jobs that KEDA adds or removes based on queue length) check the file, scan it, and make a thumbnail and preview. They pass video to the transcoding pipeline ([Case study 5](#sd-case-video) explains it in detail).
4. Results go to a **separate container** (`media`). **Front Door** (Azure's global entry point and cache) serves this one, never the raw upload container.
5. Every step is **idempotent**. Event Grid delivers each event at least once, so processing the same blob twice must do no harm. Use the blob's ETag (version tag) or version as the idempotency key.

**The everyday analogy:** a restaurant's order rail. The waiter does not stand in the kitchen while the chef cooks. They clip the order to the rail and go back to the tables. Cooks take orders when they are free. On a busy night the line of orders gets longer, but nobody is blocked. Event Grid is the waiter. The queue is the rail. But this waiter sometimes clips the same order twice, and does not promise that orders are in the right order.

> **Boundary check:** event-driven processing makes the upload fast for the creator. It does not make the video ready fast. The app must honestly show "Processing". Nothing may link to a processed version until its record says `Ready`.

**Edge cases and exceptions:**

- **The creator replaces the file after you checked it.** The SAS allows `Write` until it expires. So a different file can be committed after the worker checked the first one. Record the ETag you checked, and make every later step read that exact version. Or copy it into an internal container first. A second `BlobCreated` with a new ETag starts a new check.
- **The queue cannot be reached.** Event Grid retries with longer and longer waits for a limited time (up to a day by default). Then it drops the event, unless **dead-lettering** (saving failed events to a separate place) is set up (check the current retry policy). Turn it on. Also run a nightly check for records stuck in `Pending` whose blob exists.

#### Storage tiers, lifecycle and protection

Not every video is watched forever. A post from yesterday is popular ("hot"). A post from three years ago is rarely watched. Blob Storage has **access tiers** (price levels). **Lifecycle management** rules move data between them automatically.

| Tier | Good for | Cost pattern | Watch out |
|---|---|---|---|
| **Hot** | New and popular media | Highest storage price, cheapest to read | Paying Hot prices for data nobody reads |
| **Cool** | Older media, viewed now and then | Cheaper to store, more expensive to read | Minimum storage period (30 days). You pay a charge if you delete early. |
| **Cold** | Rarely viewed, still online | Cheaper again | Longer minimum period (90 days) |
| **Archive** | Original files kept to meet rules | Cheapest storage | **Offline**: you must rehydrate (bring it back online) before reading, which can take hours. Minimum period (180 days). |

Check the current minimum periods and prices before you design around them.

**The everyday analogy:** your wardrobe, your loft (roof storage) and a rented storage room across town.

- This season's clothes are in the wardrobe (Hot). They are easy to reach, but space is precious.
- Last winter's coats are in the loft (Cool and Cold). The space is cheaper, but you need a ladder.
- Your grandmother's wedding sari is in the storage room (Archive). It costs almost nothing to keep. To get it back, you must book a van and wait.

And this storage room charges a fee if you give it up early. That is the early-deletion charge.

PulseStream's rules:
- **Raw uploads**: move to Cool after 7 days (viewers use the converted copies). Move to Archive after 90 days. Keep the originals so you can convert them again.
- **Renditions** (the converted versions of a video): Hot for 30 days. Cool after **60 days without access** (lifecycle rules can use the last-access time when access tracking is turned on). Never Archive, because an old video can become popular again.
- **Upload leftovers**: delete raw uploads still marked `Pending` after 2 days.

Protection features to turn on:
- **Soft delete** for blobs and containers: you can get deleted data back for a set period.
- **Versioning**: when a file is replaced, the old version is kept.
- **Immutability policies** (keep for a fixed time, or legal hold) for data that must not be changed or deleted, such as payout records and moderation evidence.

> **Boundary check:** lifecycle rules save money. They do not protect data.
> - They run on a schedule, about once a day. A new rule can take a day or more to act (check the current docs). So they cannot do "archive this within the hour".
> - Soft delete protects against deleted blobs, not replaced ones. Versioning covers replaced ones.
> - Neither helps if someone deletes the whole storage account. Put a **resource lock** (a delete block) on it.

> **Watch out!** You cannot read an archived blob until you move it back to an online tier. This can take hours. High-priority rehydration is faster for smaller blobs (check the current limits). Never archive anything a viewer might click.

#### Variants and delivery

Viewers never download the raw file. Workers create **variants** (different versions): thumbnails, previews, and several video resolutions (quality levels) for adaptive streaming (the player picks the quality to suit the network). These are stored once and served through **Azure Front Door**.

It keeps copies at edge locations close to viewers (see [Chapter 1](#sd-networking)). The full video pipeline, with transcoding and adaptive bitrate, is [Case study 5](#sd-case-video).

> **Mini-challenge:** Amit writes the first draft of the code that issues SAS URLs. It signs a URL for the whole `raw-uploads` container, with read, write and list permissions, valid for 24 hours, "so the app can resume tomorrow without asking again". It passes every test. What can a curious creator do with that URL, and what would you change?

<details><summary>Answer</summary>

They can list and download every other creator's raw uploads, including Drop videos that are not yet released. They can also replace them. They can do this for a whole day, from anywhere the URL leaks to: logs, screenshots, a support ticket.

Instead, sign one blob path, create and write only, for 15 minutes. Resuming tomorrow is still easy. The app asks for a new SAS for the same `uploadId`, and the uncommitted blocks are still waiting.

</details>

#### File sync: content chunks, change journals and safe deduplication

A file sync tool keeps a laptop and a server equal while sending as little as possible. It cuts files into chunks (blocks) and gives each a fingerprint, a short code made from its bytes.

**Cut chunks by content.** With blocks of equal size, one new line near the start shifts everything after it. Every later fingerprint changes, so nearly the whole file is uploaded. Content-defined chunking runs a small rolling calculation over the bytes and cuts where the result matches a pattern. After an insert, the next cut lands on the same words as before, so only one or two chunks change. It costs more CPU, and chunk sizes vary, so set a smallest and largest size. Equal blocks are still fine for files changed in place, such as database files.

**Keep a change journal with a cursor.** The server numbers each change in a shared folder: created, changed, moved, deleted. The device remembers the last number it processed and asks, "What came after this?" The work depends on the number of changes, not the number of files. Deletes must be entries too, or the device keeps the old file. Keep the journal for a limited time. If a cursor is too old, say so, and compare the whole folder once.

**Don't trust a fingerprint as proof.** Skipping an upload because "we already have this fingerprint" turns the fingerprint into a key. Anyone who learns it could get the file, and the instant upload reveals that someone else stores it. So share chunks only inside one customer, and ask the sender to prove possession, for example by returning random parts of the data. Count the references to each chunk before you delete it.

### Why a list in memory isn't a queue

It's tempting to put uploads into a list inside the API, answer at once, and let a background worker handle them. It works in a demo.

It's like a waiter who keeps orders only in his head. If he goes home, the orders are gone, and the guests are still waiting.

On a normal day, a deployment, crash or scale-in restarts the process. Everything in the list is lost, although users already saw "thank you". With several instances, each has its own list, and nobody sees the total.

On a busy day, work arrives faster than the worker finishes it. An unlimited list grows until the memory is full. Then the API fails too.

Choose by asking what a lost item costs:

| Work | Good choice |
|---|---|
| Losing it is fine, such as a usage hint | A **bounded channel** (a list with a maximum size) in .NET |
| Losing it is not acceptable | A stored queue, such as Service Bus, with separate workers |

With a bounded channel, decide what happens when it is full: wait, drop, or refuse the request. With a stored queue, a message stays until a worker finishes it. After repeated failures it moves to a dead-letter queue for a person to check. So the work must be safe to repeat.

Watch the age of the oldest item, not only the count. Also plan the gap between saving a file and sending the message. An event from storage, or a check for stuck records, closes it.

### Long imports: accept first, then report

A file with thousands of rows may need minutes. Connections are often cut before that. The client then sends the file again, and you risk a double import.

A tailor doesn't make you wait in the shop. You get a ticket, come back, and hear what is ready.

Design it like this:

1. Receive the file and store it.
2. Answer `202 Accepted` (I got it, not finished) with a status address for this job.
3. A worker takes the job from a queue and processes rows in small batches.
4. The status shows the state and counts of rows done and failed.
5. At the end, the client gets an error report with row number, field and reason.

Agree one rule before you build: what happens to good rows when others are wrong? "All or nothing" is easy to explain and repair. "Import the good rows" is faster for the client, but the report must say exactly which rows are in.

Repeats must be safe. Ask the client for an **idempotency key** (a name for this one request), or compare a hash (fingerprint) of the file. If the same file comes again, return the existing job. Also give each row a stable business key, such as a part number, so a rerun updates it and adds no copy.

The mistake is to check the whole file while the client waits, and to report only "import failed".

### Part B: search, and the inverted index

**In plain English:** search is a different job from storage. A database finds a row by its key and keeps it correct. A search engine finds the **best** twenty documents for a few unclear words. It does this in milliseconds, out of hundreds of millions of documents. It uses a word list built in advance. It does not read the documents at search time.

#### Why `LIKE '%sneaker%'` can't scale

A B-tree index (Chapter 5) is sorted, like a phone book. It is great for "names starting with Sh". It is useless for "names **containing** ar", because the matches are spread everywhere. A `%` at the start forces a **full scan**: every row, every search. And even when it works, `LIKE` knows nothing about language:
- no relevance: a post that mentions sneakers once ranks the same as a post that is all about sneakers
- no word forms: "running" does not match "run"
- no help with typing mistakes, no synonyms (words with the same meaning), no "did you mean".

Thursday in numbers (illustrative):
- 900 million rows, each with about 300 bytes of title and description.
- That is roughly **270 GB** to read for **one** search.
- Even from memory, that is seconds of CPU per query.
- With two million people searching, the waiting line never ends.

#### The inverted index, step by step

**Analogy:** the index at the back of a textbook. You do not read the whole book to find "photosynthesis". You look the word up and get page numbers. An **inverted index** does that for every word in every document. But a textbook index is printed once. PulseStream's index changes thousands of times a minute. So most engines add small new pieces (segments) and join them in the background. That is one reason a post can be "saved" before it is "searchable".

Take three PulseStream posts:

| Post | Title |
|---|---|
| 1 | "Monsoon Runner sneakers: unboxing!" |
| 2 | "Running in the monsoon: my rain gear" |
| 3 | "Best sneakers for running in 2 minutes" |

**Indexing (done once for each document, when it is added or changed):**
1. **Tokenise:** split text into words. "Monsoon Runner sneakers: unboxing!" becomes `Monsoon`, `Runner`, `sneakers`, `unboxing`.
2. **Normalise:** make everything lowercase and remove accents and punctuation: `monsoon`, `runner`, `sneakers`, `unboxing`.
3. **Remove stop words** (optional): very common words like "the", "in", "my", "for" add little meaning.
4. **Stem or lemmatise:** cut words down to their root. So `running` and `runner` become `run` (this depends on the analyzer), and `sneakers` becomes `sneaker`.
5. **Record postings:** for each term (word), keep a list of the documents that contain it, how many times, and where.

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
1. Run the **same analyzer** on the search words: `sneaker`, `run` ("for" is a stop word).
2. Look up the list for each term. `sneaker` gives {1, 3}. `run` gives {1, 2, 3}.
3. Combine them. Documents with all terms are {1, 3}. Documents with any term are {1, 2, 3}.
4. **Score** each one for relevance, sort, and return the top 20.

Looking up a term is very fast, like looking up a word in a dictionary. So a search reads a few lists, not 900 million rows. The positions make **phrase search** possible: "monsoon runner" means the two terms are next to each other.

Indexing and searching use the same analyzer:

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

> **Boundary check:** an inverted index finds documents that share **words** with the search, after the analyzer has processed both. It does not understand meaning. "shoes for rain" will not find "waterproof trainers" without synonyms or vector search (search by meaning). And it works well only if the indexing analyzer and the search analyzer agree.

**Edge cases and exceptions:**

- **Analyzer mismatch.** A Hindi search on a field indexed with the English analyzer finds almost nothing, because the word roots never match. Search each language field with its own analyzer, or search both fields.
- **Stop words in names.** Removing "the" and "my" is fine until a creator calls her brand "The Edit". Keep a name field with an analyzer that keeps every word.
- **Hinglish.** Creators write "joote", "जूते" and "shoes" for the same thing. Only a synonym map (a list of words that mean the same) connects different spellings and scripts.

#### Relevance: TF-IDF and BM25 in plain words

Which should come first, post 1 or post 3? Scoring uses three simple ideas:
1. **Term frequency:** a document that mentions "sneaker" more often is probably more about sneakers. But each extra mention helps **less**. The tenth mention adds much less than the second.
2. **Inverse document frequency:** **rare** terms matter more. Matching "monsoon" (in 0.1% of posts) tells you more than matching "video" (in 40%).
3. **Length normalisation:** a match in a short title counts more than the same match inside a 2,000-word description.

**BM25** is the standard formula that combines these ideas. Written as plain text, for each search term:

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

Two small tables make the formula easier to understand. First, **IDF** (inverse document frequency). Engines based on Lucene (a search library) use `IDF = ln(1 + (N − n + 0.5) / (n + 0.5))`. Here `N` is the number of documents, and `n` is how many contain the term. With 900 million posts:

| Term | Share of posts containing it | IDF, roughly |
|---|---|---|
| monsoon | 0.1% | 6.9 |
| sneaker | 2% (illustrative) | 3.9 |
| video | 40% | 0.9 |

One "monsoon" match is worth about seven and a half "video" matches. Common words change the score very little.

Second, **saturation** (the point where more repeats stop helping). Ignore length (b = 0) and use k1 = 1.2. Then the term-frequency part is `tf × 2.2 / (tf + 1.2)`:

| Mentions (tf) | Contribution | Gain |
|---|---|---|
| 1 | 1.00 | |
| 2 | 1.38 | +0.38 for one more |
| 10 | 1.96 | +0.58 for eight more |
| 100 | 2.17 | +0.21 for ninety more |

No amount of repeating can go past k1 + 1 = 2.2. A creator who writes "sneakers" forty times in a description gains almost nothing over one who writes it three times.

> **Mini-challenge:** Raju searches "sneakers for running". Posts 1 and 3 each contain `sneaker` once and `run` once. With plain BM25 and no boosts (extra points), which ranks first, and why? Then the freshness boost from the index later in this chapter goes live. Post 3 is two hours old. Post 1 is a month old. What happens now?

<details><summary>Answer</summary>

Post 1 wins, by a very small amount. The terms, counts and IDF are the same, so only length normalisation is different. After analysis, post 1's title has four terms.

Post 3's has five (`best`, `sneaker`, `run`, `2`, `minut`). So each match in post 1 counts a little more. With the 7-day freshness boost, post 3 gets extra points that post 1 is now too old for, and post 3 moves ahead.

BM25 decides **what matches well**. Boosts decide **what the business wants first**.

</details>

#### Analyzers, autocomplete and facets

- **Language analyzers** know a language's word roots and stop words. PulseStream indexes titles with both an English analyzer and a Hindi analyzer, in separate fields, because creators post in both.
- **Synonyms:** a synonym map says that "trainers, sneakers, kicks" are the same thing.
- **Fuzzy matching** accepts typing mistakes ("snekers") by allowing one or two wrong characters.
- **Autocomplete (typeahead):** when Raju types "mons", suggest "Monsoon Runner". You can build it with **edge n-grams** (index the beginnings of words: `m`, `mo`, `mon`, `mons`…) or with a special **suggester**. For the most popular searches, a small ready-made list of "top completions for each prefix" in Redis (a fast in-memory store) is even faster. Debounce on the phone or browser: search after the user pauses for about 150 ms, not on every key press.
- **Facets:** the counts shown beside results ("Sneakers (1,204), Jackets (310), Under ₹5,000 (880)"). The same query calculates them from fields that can be filtered.

**Edge cases and exceptions:**

- **Edge n-grams are big.** Indexing the beginning of every word can make a field's index several times larger. Use them on short fields (titles, creator names), never on descriptions.
- **Fuzzy matching surprises people.** Two changes can turn "shoe" into "show" or "snow". Allow fuzzy matching only on longer words. Rank exact matches above fuzzy ones.

#### Relevance tuning

BM25 is only a starting point. The business still has to decide what comes first. PulseStream adds:
- **field boosts**: a match in the title counts three times more than a match in the description
- **freshness**: newer posts get extra points that fade over days
- **popularity**: posts with more likes or sales get a small boost
- **business rules**: a live Drop for the searched word is fixed at the top.

Measure changes using what real users do. Look at the click rate on the first results, "searches with no click", and "searches with zero results" (a great way to find missing synonyms). For example, if many fans type "joote" and get an empty page, the word is missing in the synonym map.

#### Keeping the index in sync

The search index is a **copy** of data that lives in your databases. There are two ways to keep it up to date:

| Approach | How it works | Good for | Watch out |
|---|---|---|---|
| **Pull (indexers)** | The search service reads changes from the source on a schedule: Azure SQL change tracking, the Cosmos DB change feed, Blob Storage | Simple setups with supported sources | Delays of minutes because of the schedule. Less control over how data is changed on the way. |
| **Push** | Your code sends documents to the index API when data changes. The changes usually come from an **outbox** or change feed, through a queue, to an indexing worker. | Updates almost at once. You can reshape and add to the data. | You must handle retries, ordering and idempotency yourself. |

An outbox is a table where you save "this changed" together with the change itself. A change feed is a list of changes that the database provides.

With either way, the index is **eventually consistent** (it catches up after a short delay). A new post may take a few seconds to appear in search. Design the screens for this: right after posting, show the post from the database, not from search.

**Rebuilding an index without downtime:** never delete and recreate the live index. Build a **new** index, fill it and test it. Then switch users to it.

Use an index **alias** (a fixed name that points to the real index) if your search service supports one (check the current status in Azure AI Search). Or use a setting in your app that names the active index.

**The everyday analogy:** a library's catalogue. A new book goes on the shelf first. Later a librarian writes its catalogue card. For a few minutes the book exists but the catalogue cannot find it. Nobody panics, because the desk can still hand it to you. But in a library, a book is rarely changed and removed in the same second. In PulseStream this happens all day.

**Edge cases and exceptions:**

- **Deletes that never arrive.** A pull indexer cannot see a row that is gone. Use a soft-delete column (a "deleted" flag) with the indexer's deletion-detection policy, or push deletes from the outbox. Otherwise deleted posts stay in search results.
- **Edit and delete in the same second.** Events can arrive as "deleted, then changed". A worker that indexes the data inside the event brings the deleted post back. A worker that reads the current state, as the code below does, sees the post is gone. It deletes it twice, which does no harm.

#### Azure AI Search or Elasticsearch?

| | Azure AI Search | Elasticsearch or OpenSearch on Azure |
|---|---|---|
| Model | Fully managed PaaS (Microsoft runs the platform) | Elastic Cloud (Azure Native ISV service), or run it yourself on AKS or VMs |
| Operations | Microsoft runs it. You choose tier, replicas and partitions. | You (or Elastic) run clusters, shards and upgrades |
| Strengths | Built-in indexers for Azure data sources, Entra ID and private endpoints, semantic ranker, vector and hybrid search | Very large set of tools, very flexible queries and summaries, good for logs and monitoring |
| Limits | Fewer detailed settings to adjust | More work to run and secure |
| Pick it when | You use Azure and want search as a service | You need features or control it does not have, or you already run the Elastic tools |

Vector and hybrid search (searching by meaning, not just words) is covered in [Azure AI Playbook: semantic search and vector stores](#azure-semantic-search).

#### Typeahead design with precomputed and well ranked suggestions

**Precompute the answers.** Typeahead shows suggestions while you type, and it must answer within a few tens of milliseconds. Don't search and sort all matches on each key press. A batch job reads the search logs and works out the best few suggestions for each prefix (the letters typed so far). It saves them in a key-value map, or in a trie (a tree of letters) held in memory. A request is then one lookup. The app waits for a short pause in typing before it asks, and very common short prefixes can be cached at the edge. A light last step may reorder about 30 candidates for this user.

**Rank by more than popularity.** The most searched text may lead to nothing. So count searches that ended in a click or a purchase. Give recent searches more weight than old ones, so last season's words fade. Join near copies such as "shirt" and "shirts", so the eight places show different ideas. Remove blocked words before the list is saved.

**Correct for position bias.** People click the first line partly because it is first. If clicks move items up, the list feeds itself, and a good newcomer at place eight is never seen. A list that stops changing is a warning sign, not proof of quality. Compare each click rate with what is normal for that place. Keep one place for candidates with little data. Also count a quick new search after a click as a failure. Check the whole design with an A/B test (two groups, two rankings) on successful searches, not on clicks alone.

#### Typos and fresh trending words in search suggestions

**Allow typos according to word length.** Fuzzy matching accepts words that differ by a few edits (a letter added, removed or changed). Two edits on a three-letter word match a huge share of all short words, so results look random. A common rule is: no edits up to two letters, one edit for three to five, and two for longer words. Exact matches always rank first. Run the fuzzy search only when the exact search finds too little, because it costs more. Your users also teach you corrections. When many people type one spelling, get nothing, and then type another, save that pair. It becomes a cheap lookup, and it catches mistakes that letter rules miss. Check the share of searches with no result before and after.

**Add trending words safely.** A nightly list can't know a name that became popular this evening. Don't rebuild the big list every few minutes. Keep a small second list beside it. A stream counts searches in a short window, every minute lists terms that grow fast, and the request merges both lists.

People will try to abuse it, so add guards. Count different users, not searches, so one script counts once. Compare with the normal level, so an always popular word isn't called news. Require a minimum number of different users before a text can be shown, which also stops private things like phone numbers from appearing. Run every new term through the block list, and keep a manual switch to remove one quickly.

### Part C: batch versus stream processing

**In plain English:** some questions need **all** the data and can wait. Others need an answer **now**, and a first estimate is good enough. Batch processing answers the first kind on a schedule. Stream processing answers the second kind all the time. Most real platforms need both, using the same events.

PulseStream's apps send **clickstream events** (records of what users tap and watch): view started, video watched 50%, added to cart, purchase. At 100 million DAU (daily active users), that is tens of billions a day. People ask two kinds of question about them:
- "What happened **yesterday**, in detail, across everything?" That is **batch**.
- "What is happening **right now**?" That is **stream**.

**Analogy:** batch processing is like doing laundry. You wait until the basket is full, then wash and fold it all. Stream processing is like a sushi conveyor belt. Dishes are made and taken all the time, a few at once, without stopping. But sushi does not arrive late. Events do. Sometimes they arrive minutes after their time has passed, and a stream job must decide what to do with them.

| | Batch | Stream |
|---|---|---|
| Input | **Bounded** (has an end): a day's files, a copy of a table | **Unbounded** (never ends): events keep arriving |
| Latency (delay) | Minutes to hours | Seconds or less |
| Correctness | Easier: all the data is there. Just run it again. | Harder: data can be late or in the wrong order |
| Typical jobs | Daily reports, ML (machine learning) training data, billing, reconciliation (checking that records match) | Live dashboards, fraud warnings, what is trending now, alerts |
| Azure | Data Factory, Databricks jobs, Synapse or Fabric pipelines | Event Hubs plus Stream Analytics, Databricks structured streaming, Fabric Real-Time Intelligence |

> **Why Event Hubs for the clicks, and not Service Bus?** Ten billion events a day are about 115,000 a second. The live job and the lake both read them. In a Service Bus topic, each reader gets its own copy, and a finished message is gone. Event Hubs stores each event once and can replay it. **I'd change when** one single event needs its own retry, for example a payment. [Duel in detail](#why-events/h-event-hubs-or-service-bus)

#### One Drop, two answers

Both pipelines look at the Monsoon Runner Drop (numbers illustrative):

| | Stream, at 21:03 | Batch, at 06:00 the next day |
|---|---|---|
| "Pairs sold 21:00 to 21:01" | 4,120, marked "not final" | 4,371 |
| Why they differ | Some late events are still on phones in metro tunnels. Payment failures are not yet known. | Every late event, every refund and failed payment is included |
| Who uses it | Rajesh, on the big screen in the control room, deciding whether to make the Drop longer | Finance, creator payments, Priya's monthly statement |

Neither number is wrong. The dashboard must say which one it shows.

#### Lambda and Kappa architectures

- **Lambda architecture:** run **both**. A batch layer calculates correct results again from all the data. A speed layer gives rough real-time results. A serving layer joins them. It is correct and fast, but you write and maintain **the same logic twice**. For example, a new rule for refunds must go into both, and one day somebody forgets one.
- **Kappa architecture:** run **only streaming**. Keep the raw event log long enough to **replay** it (read it again). To fix a bug or change the logic, start a new stream job from the start of the log. Switch to it when it has caught up. There is only one set of code. But you need a log you can replay (Event Hubs or Kafka retention, plus saved files in the lake).

Most modern platforms are in between. They have one streaming path for live views. The same events are also saved to the lake for batch jobs and machine learning.

The two designs side by side:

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

> **Boundary check:** Kappa works only while you can replay. Event Hubs keeps events for days, not years (the limit depends on the tier; check the current docs). So "replay from the beginning" really means "replay from the files that Capture wrote to the lake". Replaying a month takes real time. Estimate it before you promise a deadline.

**Edge cases and exceptions:**

- **Replays change old results.** A fixed bug changes last month's numbers. Write the new output to a new version (a `v2` table). Do not silently replace the old one.
- **Partitions limit how much can run in parallel.** A partition is one separate lane of the event stream. Within one consumer group (a set of readers), each Event Hubs partition is read by one reader at a time. So the number of partitions limits how far you can scale out. On the Standard tier you cannot add partitions after creation (check the current docs). Choose the number for your peak plus growth at the start.

#### Windows: grouping an infinite stream

You cannot "count all events" in a stream that never ends. You count **inside windows** (slices of time):

| Window | What it does | PulseStream example |
|---|---|---|
| **Tumbling** | Fixed size, no overlap: 21:00–21:01, 21:01–21:02 | Sales per minute during a Drop |
| **Hopping** | Fixed size, overlapping: 5-minute windows that start every minute | "Views in the last 5 minutes", updated each minute |
| **Sliding** | Calculated again when events arrive or leave, over a fixed length of time | Alert when a creator gets 10,000 reports within any 60 seconds |
| **Session** | Groups one user's events. A quiet gap ends the group. | One viewing session: until 30 minutes with no activity |

```text
time ---------------------------------------------->
tumbling  [ 21:00 ][ 21:01 ][ 21:02 ][ 21:03 ]
hopping   [ 21:00 ......... 21:05 ]
              [ 21:01 ......... 21:06 ]
                  [ 21:02 ......... 21:07 ]
session   [ * * *  * ]   gap > 30 min   [ * *  * ]
```

**Edge cases and exceptions:**

- **Empty windows give nothing.** A window with no events creates no row at all, not a zero. So during an outage, a chart that keeps showing the last value shows a calm flat line. Fill the gaps with zeros in the dashboard, or compare with a reference clock.
- **Hopping windows overlap.** Each event appears in five 5-minute windows. If you add up hopping results, you count everything five times.
- **Sessions need a maximum length.** A bot (automatic program) that never pauses creates one session that never ends. Set a maximum session length (Stream Analytics' session window accepts one).

#### Event time, processing time and watermarks

- **Event time:** when the thing really happened (the phone's time when Raju tapped "add to cart").
- **Processing time:** when your stream job saw it.

These can be different, sometimes by a lot. Raju's phone was in a metro tunnel. His events arrive **six minutes late**, all at once.

If you count by processing time, his add-to-cart goes into the wrong minute. Counting by **event time** is correct. But then when is the 21:00–21:01 window **finished**? You cannot wait forever for late events.

A **watermark** is the stream job saying: "I believe I have now seen everything up to time T." It usually stays behind the newest event time by an **allowed lateness**, for example 2 minutes. When the watermark passes 21:01, the window closes and its result is sent out.

Events that arrive after that are **late**. You choose what to do with them: drop them, move their time into the current window, or update the result you already sent.

> **Watch out!** Event times come from phones, and phone clocks can be wrong (see [Chapter 9](#sd-coordination)). Limit values that are clearly impossible. Also record the time the server received the event, next to the phone's time.

**A worked example.** The watermark stays 2 minutes behind the newest event time.

- At 21:03:10, the newest event the job has seen has the time 21:03:05.
- So the watermark is 21:01:05.
- The 21:00–21:01 window closes and its result is sent out.
- Raju's add-to-cart has the time 21:00:40. It reaches the job at 21:06:50 from the metro tunnel, long after its window closed.

What happens next depends on your rule:

| Policy | Raju's event | The dashboard |
|---|---|---|
| Drop | Thrown away | 21:00 is one too low, for ever |
| Adjust into the current window | Counted in 21:06 | Totals are right, the minute is wrong |
| Update the emitted result | 21:00 is sent again with one more | Right, if the sink (the output target) accepts updates |

> **Boundary check:** a watermark is a guess, not a fact. A longer allowed lateness catches more late events, but delays every result by the same time. With 2 minutes, the "live" number for 21:00 cannot appear before about 21:03. Choose it by measuring how late events really are, not by how fresh you want the chart to look.

#### What "exactly once" really means in streaming

Stream processors advertise exactly-once processing. Read the details. It usually means only that **the processor's own stored state** is updated exactly once. It saves checkpoints (progress points), so a replay after a failure does not count twice **inside** the job. Whether the **output** is exactly once depends on the **sink**:
- an idempotent sink (insert or update by a key such as `window + country`) makes replays harmless
- a transactional sink (for example, Delta Lake tables with Databricks) saves the output and the progress together
- a simple "add a row" or "send an email" sink will create duplicates on replay.

The rule from [Messaging Ch 2](#messaging-delivery) applies: **at-least-once delivery plus idempotent writes** gives you results that are effectively exactly once.

> **Mini-challenge:** a stream job emails Priya "Congratulations, 10,000 pairs sold!" when the total for her Drop passes 10,000. A worker machine fails. The job replays one minute of events from its last checkpoint. Priya gets the email twice and takes screenshots of both. The engine promises exactly-once. Where is the bug?

<details><summary>Answer</summary>

The engine kept its own **state** exactly once. Sending an email is an action outside the engine, and the replay did it again. Make the sink idempotent.

Insert a "milestone reached" row with the key `dropId` plus milestone, with a unique constraint (a rule that blocks duplicates). Send the email only from that row (an outbox). During the replay, the second insert fails and does no harm.

</details>

#### Backfills and reprocessing

Logic changes. Bugs happen. Keep raw events in the lake unchanged (immutable), split into folders by date (`/clickstream/date=…/hour=…`).

Then you can calculate any day again. This is a backfill: filling in past data. For example, one Friday counted refunds as sales, so you calculate only that Friday again. Batch jobs should be **safe to run again**: write to a temporary place first, then swap it in.

Then a second run replaces the results instead of adding duplicates.

### Overlapping windows: add small totals

"Which tags were used most in the last hour?" sounds easy. If the answer must be new every minute, the windows overlap: 10:00 to 11:00, then 10:01 to 11:01, and so on. Each event belongs to 60 windows. If you keep the events for each window, you store and count the same thing 60 times.

**The everyday analogy:** you want the money of the last seven days, each evening. You don't count all coins of the week again. You write one total for each day, and add seven numbers.

Do the same with events:

1. Count into small, separate steps of one minute, for each tag.
2. Throw the raw events away here. They stay in the lake.
3. For the answer, add the last 60 small totals.
4. Each minute, add the newest total and take away the oldest one.

The saving is large. For illustration, a tag with 90,000 uses in an hour needs 60 numbers and not 90,000 events.

Three limits to know:

- **Late events** change a small total that's already added. Decide how long you wait, and correct the sum when a late one counts.
- **Different users** can't be added like this. The same person may appear in two minutes. Use a small estimate made for that, such as HyperLogLog. Two of them can be joined, but you can't take one away again.
- **Rare tags** fill the memory too. Keep the big ones exactly, and drop those that nobody will see in a top list.

Ask also if the window must move every minute. Every five minutes makes 12 steps and not 60.

**The mistake:** you give the job more memory. The state grows with each new tag, so it's full again soon.

### Protect the source system from many readers

One source system often feeds many copies: search indexes, read models, reports and apps. Each copy and each reader adds load that the source may never have been sized for.

Think of one clerk with the only stock book. If every shopper asks the clerk, the queue blocks the real work. A board on the wall serves most of them.

Start with a list. For each important value, note who writes it, who reads it, how often, and how old it may be. Look in logs, because some readers are old jobs that nobody remembers.

Then reduce the work:

1. Serve browsing from a copy or cache near the readers, not from the source.
2. Fill the copy from change events. Then the load follows changes, not page views.
3. Put a fast-changing value, such as stock, only in views that truly need it. Others can fetch it when the user opens one item.
4. Send only real changes, and merge several changes to one item.
5. Limit the request rate of each reader, so one can't starve the rest.

For illustration, one price change copied into 11 views means 11 writes. A thousand changes a second become 11,000. If only three views must show the price at once, you save most of that.

Before you move to a new core system, repeat the list. A habit like "ask every few seconds" may have been harmless before and too heavy now. Offer events or a read copy, then switch readers gradually.

The mistake is to count users and forget the programs that ask all day.

### Web crawler design: URL frontier and politeness

A web crawler visits pages, saves them and follows their links. PulseStream could use one to build previews of the shop pages that creators link to. The hard parts are not fetching. They are avoiding repeated work and not harming any website.

The **URL frontier** is the list of pages still to visit. It usually has two layers. Front queues sort by priority, such as popular or often changing pages. Back queues hold one host (website) each, so a worker takes the next URL only when that host may be asked again. This is **politeness**: one request at a time per host, with a delay, and obeying the site's `robots.txt` rules.

The flow is shown below.

```mermaid
flowchart LR
  F["URL frontier"] --> W["Fetch workers"]
  W --> S["Object storage"]
  W --> P["Parser"]
  P --> D["Seen URL and content check"]
  D --> F
```

Split the work by host, so one worker group owns a host and its delay is easy to keep. Cache DNS answers and `robots.txt`. To skip repeated URLs, use a Bloom filter (a small structure that may wrongly say "seen", never wrongly "new") with an exact store behind it where it matters. Find near-copy pages with content fingerprints such as SimHash. Visit pages again based on how often they change.

Guard against traps: endless calendar links, very deep paths, huge files and redirect loops. Set limits for each. Fetch inside an isolated network that can't reach your internal addresses. Watch error rates and requests per host, pages per second and the share of repeats.

## Trade-offs and alternatives

The first row of each table is the simple way. Check whether it is still enough for you, before you read on.

### Uploads

| | Why | When to use | When NOT to use | Advantages | Disadvantages | Hidden costs |
|---|---|---|---|---|---|---|
| **Through the API** | Simplest code | Tiny files (profile pictures under a few MB) with low traffic | Video, large images, any real volume | One login path | Uses API bandwidth and memory, and adds delay. Data is transferred twice. | Adding more servers just to copy bytes |
| **Direct with SAS** | Storage handles the bytes | Almost all user uploads | When you must check the content before it is stored (rare; scan after instead) | Grows with Storage, not with your API | Two steps. Size limits are checked after upload. | Code to issue SAS, and workers to check files |
| **Chunked and resumable** | Survives unstable networks | Anything over a few MB on mobile | Tiny files (extra work for nothing) | Resume instead of restart. Parallel upload is faster. | More complex app code. You must track blocks. | Uncommitted blocks use storage until cleaned up |

"So a small profile picture needs a permit, an event and a worker?" asks Amit. "That's a lot of work for one face."

"Read the first row," says Ritu. "Tiny files may still go through the API. Only the heavy ones go around it."

### Search

| | Why | When to use | When NOT to use | Advantages | Disadvantages | Hidden costs |
|---|---|---|---|---|---|---|
| **SQL `LIKE` or `=`** | Already there | Exact codes, prefixes with an index, small tables | Free-text search on large data | No new system | Reads every row. No relevance. | Can bring down the database |
| **Database full-text search** (SQL Server full-text, PostgreSQL `tsvector`) | Inverted index inside the database | Medium size, simple ranking | Hundreds of millions of documents with many queries per second (QPS) | Results are up to date with each transaction | Competes with normal database work (OLTP) for resources | To scale search you must scale the database |
| **Dedicated search service** | Built for this job | Real product search | Tiny datasets | Relevance, analyzers, facets, typeahead, extra replicas to scale out | Results catch up after a delay. It is one more system. | Sync pipeline, rebuilding indexes, time spent tuning ranking |

"So `LIKE` is forbidden now?" asks Amit.

"No," says Nisha. "If you look for one exact order code, the database is perfect. If Raju looks for running shoes, and the post says 'runners', it isn't."

### Processing

| | Why | When to use | When NOT to use | Advantages | Disadvantages | Hidden costs |
|---|---|---|---|---|---|---|
| **Batch** | All the data, easy to run again | Reports, billing, training data | Anything that must react in seconds | Simple, cheap per event, easy to fix and run again | Old by design | Tools for scheduling and backfill |
| **Stream** | React now | Live dashboards, fraud, alerts, trending | When once a day is good enough | Fresh results | Late data, stored state, checkpoints, harder to test | Servers that run all the time. Team needs the skills. |
| **Lambda** | Fast and correct | Rarely now. Only when both are essential and need different tools. | When one engine can do both | Fast now, correct later | Logic written twice | Keeping two sets of code giving the same answers |
| **Kappa** | One path | When a log you can replay exists | When replaying history is too slow or costly | One set of code | To reprocess, you must replay large amounts | Keeping the log and lake storage |

"Then make everything live," says Rajesh. "Why should anybody wait for tomorrow?"

"Priya's monthly statement, too?" asks Nisha. "It would be there at once. And it would be wrong until the last phone comes out of the tunnel."

**How to choose:** start with these defaults:
- **direct SAS uploads with block blobs**
- a **managed search service fed by an outbox or change feed**
- **one stream path plus a lake** for analytics.

Add more complex parts only when a clear requirement needs them.

## The Azure blueprint and code

> [!IMPORTANT]
> Give the app a short-lived SAS for one blob only. A **SAS** is a signed link that allows limited access to storage.

PulseStream's data platform after that week of incidents. The app now talks to four services, and only one of them is the API:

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

The API uses its **managed identity** (no account keys) to get a user delegation key. Then it signs a SAS for exactly one blob. This shows the shape only: check the names against the package versions you install.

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

Here is Priya's upload that drops at 97%, as her app sees it:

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

A mobile SDK (developer toolkit) would follow the same algorithm. It is shown here with the .NET Storage SDK.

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

> **Watch out!** The options type for per-block checksums has changed between SDK versions. Check the current `StageBlockAsync` overloads (method variants) in the version you install.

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

> **Watch out!** Some accounts have a **hierarchical namespace** (real folders, called ADLS Gen2). On these, uploads through the Data Lake API finish with a different operation (`FlushWithClose`). So a filter on `PutBlockList` and `PutBlob` only can miss them. Keep raw uploads in a plain blob account, or add that value to the filter (check the current event schema).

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

You can add synonym maps, semantic ranking (ranking by meaning) and vector fields on top (see [semantic search and vector stores](#azure-semantic-search)).

> **Watch out!** Some changes need a new index. You can add a field to a live index. But you cannot change an existing field's type or analyzer in the same index (check the current docs). Plan those changes as `posts-v4`, built next to the old one. (The rebuild war story below started with adding a field, which did not need a rebuild at all.)

### Pushing changes from the outbox to the index

**The algorithm:**
1. When a post is created or edited, the posts service writes the change and an **outbox** row in the same transaction ([Messaging Ch 3](#messaging-outbox)).
2. A relay (a small forwarding program) publishes `PostChanged` events to a queue.
3. The indexing worker reads a group of events. It loads the current state of each post, so the order of events does not matter. It **merges or uploads** them by `postId`, which is idempotent.
4. For a deleted post, it sends a delete action for that key.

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

The job's **event ordering** settings decide two things: how late an event may arrive (the late-arrival tolerance), and what happens to events later than that (adjust or drop). PulseStream measured that 99.7% of events arrive within 2 minutes. So it uses a 2-minute tolerance, and moves later events into the current window.

### Databricks structured streaming with a watermark

For harder logic (joining with reference data, or machine learning inputs), PulseStream uses Databricks with PySpark (Python for Spark). Look for `withWatermark`: that one line decides how long the job waits for late phones.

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

- **Event Hubs Capture** writes every event to **ADLS Gen2** (Blob Storage with a hierarchical namespace). It creates files on a schedule or at a size limit, with no code. Capture's default file format is Avro. Check the current options for other formats.
- **Data Factory** (or Fabric pipelines) copies data from the live databases into the lake on a schedule. It copies from **read replicas**, never from the primary (main) database.
- **Databricks jobs** or **Microsoft Fabric** turn raw files into clean tables for reports and machine learning. Fabric's **Real-Time Intelligence** (eventstreams, and eventhouses that use the KQL query language) is another option for live analytics. Check the current product names and features.
- Analysts query the **lake and warehouse**, not production. For example, the heavy "sales by creator by hour" query now runs there, and no fan sees "in stock!" because of it.

### Production guardrails

"We signed the permit ourselves," says Amit. "Why do we still check every file?"

"The permit says where, and until when," says Ritu. "It doesn't say what's inside."

- [ ] No API endpoint accepts file uploads larger than a few MB. Everything bigger uses SAS.
- [ ] SAS tokens are **user delegation**, limited to one blob, create or write only, HTTPS only, valid for minutes, and never logged.
- [ ] Uploads are **chunked and resumable**, with a checksum on each block.
- [ ] After upload, workers check size, type and owner, and delete anything invalid.
- [ ] Event-driven processing is **idempotent** (keyed by blob ETag or version) and has a dead-letter path.
- [ ] Raw uploads and public media are in **different containers**. Only media is behind Front Door.
- [ ] Every container has lifecycle rules, and soft delete and versioning are on.
- [ ] No search runs `LIKE '%…%'` on production tables.
- [ ] The search index is fed by an outbox or change feed, with idempotent merge-or-upload, and can be **rebuilt next to the old one**.
- [ ] Searches with zero results and click rates are measured.
- [ ] Analytics never queries production primary databases. Stream jobs count by **event time** with a clear rule for late events.
- [ ] Stream outputs are idempotent or transactional. Raw events are kept unchanged for replay.

## Back-of-the-envelope

"One million new videos a day," says Ritu. "And that's the small number here. Wait for the viewers."

**Uploads at 100M DAU:**
- Say 1% of daily users post one video a day: **1 million videos a day**.
- The average raw size of a short video is about **60 MB**.
- Raw ingress (data coming in): 1,000,000 × 60 MB = **60 TB a day**.
- Average rate: 60 TB ÷ 86,400 s ≈ **0.7 GB/s**.
- That is about **5.6 Gbit/s**.
- Evening peaks are 3 times that: about **17 Gbit/s**.
- Through the API, you would need many servers that only copy data. With SAS, Storage handles it.
- Renditions add about half again: **about 90 TB a day** written in total.

**Viewing egress (data going out):**
- 100M users × 30 videos a day × 8 MB sent on average = **24 PB a day**.
- 24 PB ÷ 86,400 s ≈ **280 GB/s**.
- That is about **2.2 Tbit/s** on average.
- The CDN edge (content delivery network: servers close to users) must serve this. Every extra 1% served from the cache is about 240 TB a day that does not come from the origin (your main storage).

**Clickstream:**
- 100M users × 200 events a day = **20 billion events a day**.
- 20 × 10^9 ÷ 86,400 ≈ **230,000 events per second** on average.
- At peak it is about **700,000 per second**.
- At about 1 KB each, that is **20 TB a day** into the lake, before compression.
- Event Hubs capacity is sold in units, and each unit has a limit on incoming data. On Standard it is about 1 MB per second or 1,000 events per second per throughput unit (check current limits). At peak, about 700 MB/s needs many units, or a Premium or Dedicated tier. You also need enough **partitions** for the number of readers working in parallel.

**Search:**
- 100M users × 5 searches a day = **500 million queries a day**.
- That is about **5,800 QPS** (queries per second) on average, and **20,000 QPS** at peak.
- 900 million posts × about 2 KB indexed = **1.8 TB** of index.
- The index is split over several **partitions** (because of its size). Several **replicas** (copies) serve it, to handle more queries and stay available.

## Production war stories

Three small changes. On the day when they were made, each of them looked harmless.

> [!CAUTION]
> Choose a storage tier by last access time, not by last change. Old videos are never changed, but people may still watch them.

> **Production war story: the old video that went offline.** A lifecycle rule moved any rendition not **modified** for 90 days to Archive. Videos are never changed after transcoding. So every video older than 90 days went to Archive. A year later, Priya's anniversary post linked her first ever video. It was in Archive. Bringing it back takes hours, and millions of people saw an error. Fix: choose the tier by **last access time**, never archive media that viewers can watch, and keep a "pin hot" tag for creators' featured content.

> **Production war story: the reindex that emptied search.** To add a new field, an engineer deleted the live `posts` index and created it again. They planned to refill it "in a few minutes". Refilling 900 million documents took 40 minutes. During that time, every search returned nothing, in the middle of a Drop. Fix: build `posts-v4` next to `posts-v3`, fill and check it, then change the app's active index setting. The old index stays for a day so you can go back.

> **Production war story: the metro tunnel undercount.** The first Drop dashboard allowed events to be only 10 seconds late. Phones in metro tunnels and on weak mobile data send events in groups, minutes later. Those events were thrown away. The live dashboard showed 6% fewer Drop sales than the next day's batch report. Finance did not trust either number. Fix: measure how late events really are, set the tolerance to cover 99.7% of events, mark live numbers as "not final", and compare them with batch.

## Interview corner

Try each one before you read the answer. If you get stuck, go back to that week: for example, to Raju's comment behind the videos.

**Q: Why shouldn't users upload videos through your API servers?**
A: The API runs out of bandwidth and memory. Uploads compete with normal requests. And you pay to move every byte twice. Give a short-lived SAS with very limited access, and let the app upload directly to Blob Storage, in chunks that can be resumed. See the [Tier 1 bank](#sd-interview-tier1).

**Q: How does an inverted index make search fast?**
A: It keeps, for each word, a list of the documents that contain it. It is built once at indexing time, with the same analyzer that searches use. A search reads a few of these lists and scores the matches with BM25. It does not read every document.

**Q: How do you keep a search index consistent with the database?**
A: You do not try to make them match at every instant. Feed the index from an outbox or change feed. Make indexing idempotent: merge or upload by key, after reading the current state. Design the screens to accept a few seconds of delay. To make big changes, build a new index and then switch. Do not edit the live one. More in the [Tier 2 bank](#sd-interview-tier2).

**Q: Batch or stream for a live Drop dashboard?**
A: Stream. Count by event time, in tumbling windows, with a watermark and a clear rule for late data. Write to an idempotent sink. Keep the raw events in the lake and check the numbers later with a batch job.

**Q: What does exactly-once mean in a streaming engine?**
A: Usually it means the engine's own state is not counted twice after a failure, because of checkpoints. Exactly-once from start to end also needs an idempotent or transactional sink. See the [Tier 3 bank](#sd-interview-tier3), and [Case study 5](#sd-case-video) for the full media pipeline.

## Check your understanding

1. The SAS is already limited to one blob. Why must it still expire in minutes?

<details><summary>Answer</summary>

It is a bearer token: anyone who has the URL can use it. You cannot cancel one user delegation SAS on its own. A short life is how access ends. To resume, the app asks for a new SAS.

</details>

2. What happens if the app commits the block list with two block IDs swapped?

<details><summary>Answer</summary>

Storage accepts it without any error. The blob is valid, but the video is mixed up. Only the list decides the block order. So the app must build the list in the file's order, not in the order the uploads finished.

</details>

3. Posts are permanently deleted in SQL. The index is fed by a pull indexer with no deletion policy. What do users see?

<details><summary>Answer</summary>

Deleted posts still appear in search, and they fail when tapped. Add a soft-delete column with a deletion-detection policy, or push deletes from the outbox.

</details>

4. Lambda or Kappa for PulseStream's clickstream, and what must be true for your choice?

<details><summary>Answer</summary>

Mostly Kappa: one streaming path for live views, with every event also saved to the lake. It needs history you can replay (Capture files, not only Event Hubs retention) and an estimate of how long a replay takes. Choose Lambda only if the two paths really need different engines.

</details>

5. Why tier renditions by last access rather than last modification?

<details><summary>Answer</summary>

Renditions are never changed after transcoding. So "90 days since modified" archives every old video, including one that becomes popular again. Last access follows what viewers actually do.

</details>

## Key takeaways

- **Bytes go to Storage, not through your API.** Use a user delegation SAS: one blob, write only, valid for minutes.
- **Split everything big into chunks.** Block blobs make uploads resumable, parallel, and complete in one step on commit.
- **Process uploads with events**, in an idempotent way, and serve only processed versions through the CDN.
- **Choose tiers and protection** for storage carefully. Base tiers on access, not on changes.
- **Search needs an inverted index**, analyzers and BM25. Feed it from your database with an outbox or change feed, and rebuild it next to the old one.
- **Batch for complete results, stream for fresh results.** Count by event time, set a watermark, and make outputs idempotent.
- **Keep analytics away from production.** Event Hubs, the lake and replicas exist so that dashboards cannot break checkout.

## Next steps

- [Case study 5 · Video upload and streaming](#sd-case-video)
- [Chapter 11 · Multi-region and disaster recovery](#sd-multi-region)

## Sources

- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly), chapter 3 (storage and indexes, full-text search), chapter 10 (batch processing) and chapter 11 (stream processing).
- Tyler Akidau, Slava Chernyak and Reuven Lax, *Streaming Systems* (O'Reilly): event time, watermarks and windows.
- Nathan Marz, "How to beat the CAP theorem" (2011), on the Lambda architecture; Jay Kreps, "Questioning the Lambda Architecture" (2014), which introduced Kappa.
- Stephen Robertson and Hugo Zaragoza, "The Probabilistic Relevance Framework: BM25 and Beyond" (2009).
- Christopher Manning, Prabhakar Raghavan and Hinrich Schütze, *Introduction to Information Retrieval* (Cambridge University Press): inverted indexes, tokenisation and stemming.
- Alex Xu, *System Design Interview*, volume 1 ("Design a search autocomplete system", "Design YouTube") and volume 2.
- Microsoft Learn:
  "Create a user delegation SAS";
  "Understand block blobs, append blobs and page blobs" and the Put Block and Put Block List REST operations;
  "Reacting to Blob storage events" with Event Grid;
  "Access tiers for blob data";
  "Optimize costs by automatically managing the data lifecycle";
  "Soft delete for blobs", "Blob versioning" and "Immutable storage".
- Microsoft Learn: "Introduction to Azure AI Search"; "Indexers in Azure AI Search"; "Add scoring profiles"; "Add autocomplete and search suggestions"; "Analyzers for text processing".
- Microsoft Learn:
  "Capture events through Azure Event Hubs in Azure Blob Storage or Azure Data Lake Storage";
  "Introduction to Stream Analytics windowing functions";
  "Configuring event ordering policies for Azure Stream Analytics";
  Azure Databricks structured streaming documentation; Microsoft Fabric Real-Time Intelligence overview.
- Azure Architecture Center: "Valet Key pattern" and "Choose a search data store".
- Redis documentation: [HyperLogLog](https://redis.io/docs/latest/develop/data-types/probabilistic/hyperloglogs/).

