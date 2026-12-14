---
title: Chapter 4 · Data ingestion and layout-aware parsing
track: RAG and LLM Applications
date: 2026-12-02
summary: Why naive PDF text extraction scrambled DocuMind's pricing tables, interleaved two-column policies, returned nothing for scanned invoices and lost every chart, and how to fix it with OCR, the Document Intelligence Layout model, Content Understanding, vision descriptions of figures, deliberate table serialisation, and an idempotent Blob to Event Grid to parser to chunker to index pipeline with reprocessing, versioning, dead letters and quality gates.
---

## In short

Retrieval can only find what ingestion put in the index. If the parser turns a pricing table into a stream of numbers with no row labels, no reranker, prompt or model can recover which price belongs to which year. Most "the model hallucinated" incidents in document-heavy RAG start here, one step before anyone looks.

The core ideas of this chapter:

1. **A PDF is a drawing, not a document.** Its content stream tells a printer where to place glyphs. It has no paragraphs, columns, tables or reading order. Naive text extraction guesses them, and guesses badly on exactly the documents that matter.
2. **Scans have no text at all.** They need **OCR**, which turns pixels into words with positions and confidence scores.
3. **Layout analysis recovers structure.** The Azure AI Document Intelligence **Layout** model (`prebuilt-layout`, API v4.0 `2024-11-30`) returns reading order, paragraphs with roles, sections, tables with cells and spans, figures, selection marks, page numbers and bounding regions, and can emit **Markdown** directly.
4. **Content Understanding is the newer, LLM-backed option.** It's GA (API `2025-11-01`) and adds field extraction, classification and generation with confidence and grounding. Document Intelligence remains supported and is the deterministic, cheaper workhorse for layout.
5. **Charts need a vision model.** Layout finds figures; a vision-capable model describes them as text that can be embedded and cited, clearly labelled as derived from an image.
6. **Tables need a serialisation decision.** Markdown, HTML, row-wise text or "summary plus raw" each suit different tables and questions.
7. **Ingestion is a pipeline, not a script.** Blob Storage, Event Grid, a queue, a Function or Container App, the parser, the chunker and the index, with idempotency keys, a manifest, reprocessing, versioning and dead letters.
8. **Check what you parsed.** Cheap per-document quality metrics catch empty scans, interleaved columns and garbled tables before they reach the index.

> 🔗 **Deep dive:** the beginner's tour of these services is [Reading paper, Document Intelligence and Content Understanding](#azure-beyond-text/h-part-5-reading-paper-document-intelligence-and-content-understanding) in the Azure AI Playbook, and the pull-based indexing walkthrough is in [Giving AI your data (RAG)](#azure-rag-search). The event-driven plumbing (blob events, queues, dead-lettering) is taught in depth in [Routing blob events to a queue](#sd-data-pipelines/h-routing-blob-events-to-a-queue) and [Dead-letter queues: the lost-property office](#messaging-failures/h-dead-letter-queues-the-lost-property-office). This chapter applies them to documents.

## The production AI failure

### Month 3, Monday 09:40: the price that belonged to another year

Month 2's fixes are working. Answers now cite chunk IDs, the verifier catches invented ones, and Mrunal hasn't seen a fabricated clause in three weeks. So when a pilot customer's procurement lead complains that DocuMind quoted the wrong price for Tier 2 support in year 3 of a supplier contract, **Sushma Karve** assumes a retrieval miss.

The email on her screen at 09:40 is four lines long. "Your tool told our finance team that Tier 2 support in year 3 costs £22,050. Your own copy of the contract says £13,230. We nearly budgeted £8,820 too much. Which of your numbers should we trust?" Sushma forwards it to you with a single line of her own: "Retrieval again?"

It isn't. The citation is valid. The chunk is from the right contract, Schedule 2, "Support Charges". The quote is verbatim. The chunk just says this:

```plaintext
Support Charges Year 1 Year 2 Year 3 Tier 1 Tier 2 Tier 3 £8,400 £12,000
£21,000 £8,820 £12,600 £22,050 £9,261 £13,230 £23,153 All charges exclusive
of VAT and subject to clause 7.3
```

The model was asked for Tier 2 in year 3. Reading the nine prices as three groups of three, one group per tier, it took the third price of the second group: £22,050. That's a perfectly reasonable reading of that text. It's also wrong. The table had three tier rows and three year columns, and the PDF text extractor had emitted it column by column, so the second group is really year 2 for all three tiers. The correct answer is £13,230.

The verifier passed it, because the quote really was in the chunk. **Month 2 made citations honest. It couldn't make the source text right.**

### The same week: three more ways the parser lied

You ask **Gitanjali Sathe** to pull 500 documents at random from the 50,000-PDF corpus and compare the extracted text with the rendered pages. It takes her team two days. She finds four distinct failure families:

**Two-column policies interleave.** About a fifth of the policy documents use a two-column layout. The extractor read straight across both columns, line by line, so the support bot's chunks look like this:

```plaintext
Employees may carry over up to five days      Claims must be submitted within 30
of unused leave into the next holiday year    days of the expense being incurred,
with their manager's written approval.        with receipts attached.
```

became "Employees may carry over up to five days Claims must be submitted within 30 of unused leave into the next holiday year days of the expense being incurred". **Satish Limaye**'s agents had been getting answers that mixed the leave policy with the expenses policy for two months. They'd learned to distrust the bot on "anything from the HR policies" without ever reporting why.

**Scanned invoices return nothing.** 6,800 of the 50,000 PDFs (illustrative) are scans: images of paper, wrapped in a PDF. The extractor returned empty strings for most pages and a few stray characters from stamps for the rest. The chunker produced zero chunks from an empty string, the pipeline logged "success", and the documents were marked as indexed. They were invisible to search, and nothing anywhere said so.

**Charts are lost.** Product manuals carry performance curves, temperature ranges and SLA uptime charts. The extractor took the axis labels ("0", "20", "40", "°C") and the caption, and dropped the content of the chart. Questions like "what's the maximum operating temperature at full load?" retrieved the caption and the model, correctly, said it didn't know. Or, before month 2's fixes, guessed.

There was a fifth, smaller problem: every page's running header and footer ("CONFIDENTIAL · Harbourline Services Ltd · Page 7 of 41") appeared inside chunks, adding noise to embeddings and BM25 statistics.

```mermaid
timeline
  title Month 3, the parsing failures surface
  section Week 9
    Monday 09.40 : Wrong Tier 2 price reaches a customer, citation valid
    Tuesday : Sushma escalates, you ask for a parsing audit
  section Week 10
    Monday to Tuesday : Gitanjali compares 500 parsed documents with rendered pages
    Wednesday : Satish confirms agents avoid HR policy answers
    Thursday : 6,800 scanned PDFs found with zero chunks
  section Week 11
    Monday : Parser redesign approved, reprocessing plan drafted
    Friday : First 2,000 documents reprocessed through the Layout model
```

*None of these failures raised an error. Every one of them was logged as a successful ingestion.*

### What the audit found

Gitanjali's sample gives a rough picture of the whole corpus. The percentages are illustrative, but they shaped every decision that followed:

| What Gitanjali found (illustrative) | Documents out of 500 |
|---|---|
| No defect found | 252 |
| Table flattened or scrambled | 88 |
| Scanned, little or no text | 68 |
| Multi-column reading order wrong | 61 |
| Chart or diagram content lost | 47 |
| Headers and footers inside body text | 84 |

*Almost half the corpus (248 of 500) had at least one defect that changes answers. One document can have several defects, so the defect rows add up to more than 248: that's why this is a table, not a pie chart.*

The deeper findings:

- **One parser for every format.** Nilesh's prototype used a single Python PDF library for everything. It's a good library for born-digital, single-column text, which is what the weekend demo used. Nobody had asked it to read a scan.
- **No structure survived.** The parser produced one string per page. Headings, tables, figures, captions and footers were all flattened into the same stream, so the chunker couldn't respect any boundary (that's [Chapter 5](#rag-chunking)'s problem, and it starts here).
- **No quality signal.** There was no check on characters per page, OCR confidence, or whether a document produced any chunks at all.
- **No manifest.** Nobody could answer "which parser version produced the chunks for this contract?" or "which documents have never been indexed?" without scanning the index.
- **No way to reprocess.** The pipeline ran once on upload. Fixing the parser would have meant re-uploading 50,000 files.

> **Mini-challenge:** suppose the prototype had one check, "every document must produce at least one chunk". Which of the four failure families would it have caught, and which would still have reached customers?

<details><summary>Answer</summary>

Only the **scans**, and only the ones that produced literally nothing (a stamp's stray characters would still make a chunk). Scrambled tables, interleaved columns and lost charts all produce plenty of fluent-looking chunks. That's the lesson of month 3: the dangerous failures aren't empty, they're **wrong**, so checks must look at structure and plausibility, not just existence.

</details>

### Why "use a better PDF library" is the wrong fix

The first suggestion is to swap in a different PDF library with a better table mode. It would help with some tables. It wouldn't read a scan, describe a chart, or tell you which documents it failed on. **Jayashree Mokashi**, sitting in on the review, asks the CEO's question: "Why can't we just read the PDFs properly?" The honest answer is that "properly" means four different things for four kinds of page, and the system needs to know which kind each page is.

The design goal for month 3:

1. **Route each document, and each page, to the right parser:** layout analysis for born-digital and scanned PDFs, native parsers for Word, HTML and Markdown, and a vision model for figures.
2. **Keep the structure** in one intermediate format that the chunker can respect.
3. **Make ingestion an idempotent, observable pipeline** with a manifest, so any document can be reprocessed, versioned or removed, and failures are visible.
4. **Gate on quality.** A document that fails basic checks goes to quarantine, not the index.

```mermaid
flowchart LR
  UP["Upload to<br/>Blob Storage"] --> CL{"Format and<br/>page type?"}
  CL -->|"PDF or image"| LAY["Document Intelligence<br/>Layout with OCR"]
  CL -->|"DOCX"| DOCX["Open XML parser"]
  CL -->|"HTML or Markdown"| HTML["HTML or Markdown<br/>parser"]
  LAY --> FIG["Figures to a<br/>vision model"]
  LAY --> NORM["Normalised document<br/>Markdown plus elements"]
  FIG --> NORM
  DOCX --> NORM
  HTML --> NORM
  NORM --> QC{"Quality<br/>checks pass?"}
  QC -->|"yes"| CH["Chunker, embedder<br/>and index"]
  QC -->|"no"| QU["Quarantine<br/>and review"]
```

*The month-3 target: route by format, keep structure, check quality, and never index silently broken text.*

## Under the hood

### Why a PDF isn't a document: the content stream

A Word file knows it has a heading, three paragraphs and a table. A PDF doesn't. A PDF page is closer to a set of instructions for a pen plotter: choose this font at this size, move the pen to these coordinates, draw these glyphs, move again, draw a line from here to there. The page *looks* like paragraphs, columns and tables because the instructions put ink in the right places. The structure exists only in the reader's eye.

**In plain English:** a PDF records where to put ink, not what the ink means. Columns, tables and paragraphs are things **you** see; the file only knows "these letters, at these coordinates". Any tool that pulls text out has to guess the structure back.

Here's a simplified fragment of a page's **content stream**, the list of drawing operators inside the PDF:

```plaintext
BT                         % begin a text object
/F1 10 Tf                  % font F1 at 10 points
72 700 Td                  % move to x=72, y=700 (points from bottom-left)
(Employees may carry over up to five days) Tj
0 -12 Td                   % move down one line
(of unused leave into the next holiday year) Tj
ET
BT
/F1 10 Tf
320 700 Td                 % jump to the right-hand column
(Claims must be submitted within 30) Tj
ET
0.5 w 72 520 m 540 520 l S % draw a horizontal rule: a table border, maybe
```

Notice what isn't there. Nothing says "this is column 1". Nothing says the rule at y=520 is a table border, or which strings sit in which cell. Nothing guarantees the drawing order matches the reading order; some PDF producers write the footer first, or emit table cells column by column, or draw each word separately. Text extraction tools reconstruct order with heuristics, typically "sort by y, then by x, and join strings that are close together". That heuristic is exactly what interleaves two columns (both start at y=700) and flattens tables (cells are just positioned strings).

Other ways the content stream misleads a naive extractor:

- **Glyphs aren't always characters.** A font may draw glyph number 37 without a mapping to a Unicode character (the `ToUnicode` map is optional). Extractors then output nonsense, or placeholders like `(cid:37)`. Ligatures such as "ﬁ" come out as one odd character.
- **Words can be split or spaced by positioning**, not by space characters. "Liab" and "ility" may be separate strings with a small gap, and the extractor has to guess whether the gap is a space.
- **Hyphenation is baked in.** "termin-" at the end of one line and "ation" on the next.
- **Running headers, footers and page numbers** are ordinary text on every page.
- **A scan has no text operators at all.** The page is one image, drawn with a single `Do` operator. There's nothing to extract.

Where the pen-plotter analogy breaks: a plotter at least draws in a sensible order. A PDF producer can draw the footer first, a table column by column, or each word as a separate run, and the page still looks perfect.

**A real-life worked example.** Why Schedule 2 came out column by column. The contract's authoring tool drew the pricing table one **column** at a time (illustrative operator order):

| Drawing order | String drawn | At (x, y) |
|---|---|---|
| 1–3 | `Tier 1`, `Tier 2`, `Tier 3` | x = 72, y = 610, 596, 582 |
| 4–6 | `£8,400`, `£12,000`, `£21,000` (Year 1) | x = 200, same three y values |
| 7–9 | `£8,820`, `£12,600`, `£22,050` (Year 2) | x = 300 |
| 10–12 | `£9,261`, `£13,230`, `£23,153` (Year 3) | x = 400 |

An extractor that joins runs in **drawing order** emits exactly the scrambled chunk from the incident. One that sorts by y then x would have produced correct rows here, but interleaves the two-column policies. Neither heuristic knows which document it's looking at; that's why the fix is detection, not a cleverer sort.

> **Boundary check:** text extraction is fine, and cheapest, when the PDF is born-digital, single-column and table-free, such as a report exported straight from Word. It stops working the moment structure carries meaning: columns, tables, forms, figures or scans. And it never tells you it has failed.

**Edge cases and exceptions:**

- **Text drawn as outlines.** Some design tools convert text to vector shapes. The page looks born-digital, but there are no text operators, so it behaves like a scan. The quality check on characters per page catches it; route it to OCR.
- **Hidden text.** White-on-white text, text under images or off-page text is extracted as if it were visible. It can be stale content or a deliberate prompt-injection attempt. Treat extracted text as untrusted data, and prefer layout output with reading order ([Ch 3 · Prompt injection in one page](#rag-context-engineering/h-prompt-injection-in-one-page)).
- **Rotated pages and right-to-left scripts** defeat "sort by y, then x" completely. Layout analysis handles both; check the language support list for your scripts.

> **Mini-challenge:** a supplier's PDFs extract perfectly in testing, then a new batch from the same supplier comes out scrambled. Nothing in your code changed. What's the likeliest cause?

<details><summary>Answer</summary>

The supplier changed how they **produce** the PDFs: a new template, a new export tool, or "print to PDF" instead of "save as PDF". The pages look identical; the content streams don't. That's why quality checks run on every document, not only when your own code changes.

</details>

```mermaid
flowchart LR
  CS["Content stream<br/>fonts, coordinates,<br/>glyph runs, lines"] --> EX["Naive extractor<br/>sort by y then x"]
  EX --> T1["Two columns<br/>interleaved"]
  EX --> T2["Table cells<br/>flattened"]
  EX --> T3["Headers and footers<br/>inside body text"]
  IMG["Scanned page<br/>one image"] --> EX
  EX --> T4["Empty string<br/>logged as success"]
  CS --> LA["Layout analysis<br/>vision plus geometry"]
  IMG --> OCR["OCR"]
  OCR --> LA
  LA --> OK["Reading order, sections,<br/>tables, figures, roles"]
```

*The same page, two routes. Heuristic extraction guesses structure from coordinates; layout analysis detects it.*

> **Aha!** "Born-digital" isn't a guarantee of good text. A PDF exported from Word usually has clean text operators. A PDF printed to file from a browser, or produced by a scanner's "searchable PDF" mode, may have text that's out of order, missing `ToUnicode` maps, or an invisible OCR layer of poor quality sitting under the image. Always check the output, never the file extension.

### OCR: from pixels to words

**Optical character recognition (OCR)** turns an image of text into text. Modern OCR is a deep-learning pipeline:

1. **Pre-process** the image: deskew, denoise, normalise contrast. Phone photos and faxes need the most help.
2. **Detect text regions and lines**, including rotated and curved text.
3. **Recognise characters** in each line, with a language model smoothing ambiguous characters ("0" vs "O", "1" vs "l").
4. **Return words with positions and confidence**: each word gets a bounding polygon and a confidence score between 0 and 1.

**The everyday analogy:** a pharmacist reading a handwritten prescription. Most words are obvious; one is ambiguous, and a good pharmacist knows **which one** and phones the doctor rather than guessing. OCR's per-word confidence is that "I'm not sure about this word" signal. Where the analogy breaks: the pharmacist knows medicine and can tell a plausible dose from an absurd one. OCR's language model only knows which letters usually follow which, so "£13,230" misread as "£18,230" looks perfectly plausible to it.

In Azure, OCR lives in Document Intelligence's **Read** model, and the **Layout** model runs it underneath, so you don't call OCR separately for a scanned PDF. Two practical points matter for a RAG pipeline:

- **Confidence is a signal you should keep.** A page whose mean word confidence is low (faint stamps, handwriting, a fax of a fax) should be flagged. DocuMind stores the mean and the minimum per page in the manifest and quarantines pages below a threshold for review.
- **Mixed documents are common.** A signed contract is often 40 born-digital pages plus 2 scanned signature pages. Layout handles each page as it finds it; a PDF-library pipeline needs per-page detection ("this page has almost no text operators, so OCR it").

**A real-life worked example.** One of the 6,800 scanned invoices through Layout, page by page (confidences illustrative):

| Page | What's on it | Mean word confidence | Lowest word | Outcome |
|---|---|---|---|---|
| 1 | Clean laser-printed invoice | 0.98 | 0.91 | Indexed |
| 2 | Line items, a coffee ring across one row | 0.93 | 0.41, the amount `£1,2?0` | Indexed, word flagged |
| 3 | Faxed delivery note with a rubber stamp | 0.71 | 0.22 | Page quarantined for review |

Page 2 passes on its mean, but its lowest word is an amount. DocuMind stores the minimum too, and any low-confidence **number** is marked in the chunk's metadata so the answer can say "this figure may be misread; see the scan".

> **Boundary check:** OCR turns pixels into words, not into structure: it won't tell you which words form a table cell or a heading (that's layout analysis, next). Its accuracy falls steeply with image quality, and no confidence score makes a fax of a fax readable.

**Edge cases and exceptions:**

- **Handwriting and signatures.** Handwritten notes in margins are often the most important words on a page (an amended date, an initialled change). OCR may read them poorly or skip them. Flag pages with handwriting for review rather than trusting the text.
- **Wrong language assumptions.** A Polish invoice read with English-biased recognition mangles diacritics, and BM25 then can't match the words. Check detected language against the tenant's expected languages.
- **Stamps over text.** A "PAID" stamp across a line item produces confident nonsense words. Low minimum confidence on a page is the signal.

> **Mini-challenge:** a scanned page has mean confidence 0.96 and minimum 0.30. Quarantine the page, index it, or something else?

<details><summary>Answer</summary>

Something else: index it, but find **which** word scored 0.30. If it's a number, a date or a party name, mark the chunk as containing a low-confidence value and show the image with any answer that quotes it. If it's a smudge in a footer, ignore it. A page-level mean alone would hide the one word that matters.

</details>

### Layout analysis: from words to structure

OCR gives you words and positions. **Layout analysis** gives you structure: which words form a paragraph, which paragraphs are headings, which regions are tables and figures, and the order a human would read them in. (In plain English: it looks at the page the way you do and marks it up: this is a heading, these two blocks are columns, this grid is a table, this is a caption.) Document Intelligence's Layout model (`prebuilt-layout`, REST API v4.0 `2024-11-30`, GA since November 2024) returns:

| Element | What you get | Why RAG cares |
|---|---|---|
| Content | The full text in reading order, as plain text or Markdown | Columns read correctly; the chunker gets clean input |
| Paragraphs with roles | `title`, `sectionHeading`, `pageHeader`, `pageFooter`, `pageNumber`, `footnote` and others | Drop headers and footers; use headings as chunk boundaries and metadata |
| Sections | A hierarchy of sections and the elements inside each | Section paths ("Schedule 2 > Support Charges") as chunk metadata |
| Tables | Rows, columns, cells with `rowIndex`, `columnIndex`, row and column spans, header kinds, and bounding regions | Serialise tables deliberately instead of flattening them |
| Figures | Detected figures with captions and bounding regions, downloadable as images | Send to a vision model; keep the image for display |
| Selection marks | Checkboxes as selected or unselected | Forms and questionnaires keep their answers |
| Bounding regions and spans | Page number plus polygon for each element, and character offsets into the content | Highlight the cited passage on the page; jump to page 7 |

With `outputContentFormat=markdown`, the content comes back as Markdown: headings as `#` lines, paragraphs, lists, and tables. In v4.0, tables render as **HTML** inside the Markdown so that merged cells survive, and selection marks render as ☒ and ☐. That Markdown is the single most useful output for a RAG pipeline, because it's already in the format your chunker and your model both read well.

Limits worth knowing, at the time of writing: up to 2,000 pages for PDF and TIFF (2 on the free tier), files up to 500 MB on S0 (4 MB on F0), and DOCX and HTML billed as 3,000 characters per page unit. Figure and table bounding regions exclude captions and footnotes in `2024-11-30`. Tables aren't analysed for XLSX input. The service is now branded "Document Intelligence in Foundry Tools" on Learn.

Analysis is a **long-running operation**: you submit, then poll.

```mermaid
sequenceDiagram
  participant W as Ingestion worker
  participant DI as Azure AI Document Intelligence
  participant B as Blob Storage
  W->>B: read the PDF bytes with managed identity
  W->>DI: POST analyze prebuilt-layout, Markdown output, figures
  DI-->>W: 202 Accepted with Operation-Location
  loop until succeeded or failed
    W->>DI: GET operation status
    DI-->>W: running, honour Retry-After
  end
  DI-->>W: succeeded, analyze result JSON
  W->>DI: GET each figure image by figure id
  DI-->>W: figure PNG
  W->>B: save result JSON and figure images under parsed path
```

*Save the raw analysis result. Re-chunking later then costs nothing; re-parsing costs money and time.*

> **Watch out!** Don't throw away the analysis JSON after chunking. DocuMind stores every result under `parsed/{docId}/{versionHash}/layout.json` in Blob Storage. When Chapter 5's chunker changed in month 4, re-chunking 50,000 documents took an hour and cost almost nothing, because nothing had to be re-parsed.

**The everyday analogy:** a newspaper sub-editor with a red pen, marking up a page before it's typeset: "headline", "column one", "column two", "caption", "table, three rows". Where the analogy breaks: the sub-editor knows the story. Layout only sees geometry and appearance, so a bold sentence in the middle of a paragraph can be tagged as a heading, and a borderless table can look like three paragraphs.

**A real-life worked example.** Schedule 2 through Layout. Instead of a stream of prices, the table comes back as cells (abridged):

| `rowIndex` | `columnIndex` | `kind` | `content` |
|---|---|---|---|
| 0 | 3 | `columnHeader` | Year 3 |
| 2 | 0 | `rowHeader` | Tier 2 |
| 2 | 3 | `content` | £13,230 |

"Tier 2, year 3" is now a lookup, not a guess: row 2, column 3, £13,230. Drawing order no longer matters, because the cell's position on the page decides its row and column.

> **Boundary check:** Layout detects structure; it doesn't understand it. It won't tell you that a table is a price list with a 5% uplift, that "Schedule 2" overrides clause 7, or that a footnote changes a cell's meaning. And it works page by page: structure that spans pages is still partly your job.

**Edge cases and exceptions:**

- **Tables spanning pages** come back as one table per page. Stitch consecutive tables with matching column counts, and carry the header forward (the second war story shows what happens if you don't).
- **Borderless tables** (aligned columns with no lines) are detected less reliably. The table-sanity check ("a Schedule heading but zero tables") catches the worst cases.
- **Footnotes and superscripts.** A "¹" next to a price that means "excluding VAT" may become a separate footnote paragraph. Keep footnotes in the same chunk as the table they annotate.

> **Mini-challenge:** Layout tags a repeated line, "Draft for discussion only", as `pageHeader` on every page of a contract. The chunker drops page headers. Is that safe?

<details><summary>Answer</summary>

Not here. Dropping it removes the one signal that this is a **draft**, not the signed agreement. Drop headers from chunk **text** to reduce noise, but keep meaningful ones (draft, confidential, superseded) as document **metadata**, so retrieval can filter drafts out and answers can warn.

</details>

### Content Understanding vs Document Intelligence

**Azure AI Content Understanding** is the newer service. Where Document Intelligence is a set of trained models that detect layout and extract fields deterministically, Content Understanding wraps extraction around generative models that you deploy in Foundry. Its API `2025-11-01` is GA for production, and the `2026-06-01-preview` API adds an agentic mode, in-page classification, signature detection and document metadata.

The building blocks:

- **Analyzers**, either prebuilt (industry and RAG-oriented) or custom. The exact prebuilt analyzer IDs weren't confirmed for this chapter, so check the current docs for names.
- **Field methods**: *extract* a value that's in the content, *classify* into a set of categories, or *generate* a value (a summary, a normalised date, a description of a figure).
- **Confidence and grounding**, enabled by `estimateFieldSourceAndConfidence`: each field carries a confidence between 0 and 1 and the location it came from.
- **Output** as Markdown, or JSON matching your field schema.
- **Bring your own models**: it uses your Foundry LLM and embedding deployments, so your quota, region and data-handling choices apply.

The difference is easiest to see as "read" versus "read and understand". In plain English: Document Intelligence copies the page faithfully; Content Understanding also tells you what the page **says**, at the price of an LLM in the loop. Document Intelligence Layout tells you *where* the table is and what's in each cell. Content Understanding can also tell you *what it means* ("this is a pricing schedule; the annual uplift is 5%") and fill a schema from it, at the cost of an LLM in the loop.

| Dimension | Document Intelligence Layout | Content Understanding |
|---|---|---|
| Core job | Deterministic layout: reading order, tables, figures, sections, OCR | Layout plus LLM-driven field extraction, classification and generation |
| Status | v4.0 `2024-11-30` GA; v2.1 support ends 2027-09-15, v3.0 ends 2029-03-30 | GA `2025-11-01`; newer features in `2026-06-01-preview` |
| Output | Markdown or text content, plus structured JSON elements | Markdown, or schema JSON with confidence and grounding |
| Models | Microsoft's trained models | Your Foundry LLM and embedding deployments |
| Determinism | Same input, same output | Generative fields can vary; confidence helps triage |
| Cost shape | Per page | Per page plus LLM tokens for generative fields; check the current pricing |
| Containers | Layout and Read containers available | Check the current docs |
| Best fit | High-volume RAG ingestion, tables, scans | Schema extraction from varied documents, figure and document summaries, classification |

```mermaid
quadrantChart
  title Parsing options by structure fidelity and cost per page, illustrative
  x-axis Low cost per page --> High cost per page
  y-axis Low structure fidelity --> High structure fidelity
  quadrant-1 Premium understanding
  quadrant-2 Best value for RAG
  quadrant-3 Prototype only
  quadrant-4 Avoid
  Naive PDF library: [0.05, 0.2]
  PDF library table mode: [0.1, 0.4]
  DI Read OCR only: [0.3, 0.35]
  DI Layout Markdown: [0.4, 0.8]
  Content Understanding: [0.7, 0.88]
  Vision LLM per page: [0.92, 0.7]
```

*For bulk RAG ingestion, Layout is the value point. Content Understanding earns its cost on schema extraction and summaries.*

DocuMind's decision: **Layout for every PDF and image**, because it handles tables, columns and scans at a predictable per-page cost; **Content Understanding for the contract-metadata extraction** that feeds Sushma's product (parties, effective dates, renewal terms), where its confidence and grounding scores replace a hand-built extraction prompt; and a **vision model for figures**, described next.

**The everyday analogy:** a copy typist and a paralegal. The typist reproduces every page exactly, quickly and the same way every time. The paralegal reads the contract and fills in a summary sheet: parties, start date, renewal terms, with a margin note on anything unclear. Where the analogy breaks: a paralegal who isn't sure says so in words. Content Understanding gives you a number between 0 and 1, and you decide what number means "ask a human".

**A real-life worked example.** Contract metadata for Sushma's product, from one supplier agreement (fields and confidences illustrative):

| Field | Method | Value | Confidence | Source | Action |
|---|---|---|---|---|---|
| Parties | Extract | DocuMind's customer and Harbourline Services Ltd | 0.97 | Page 1 | Accepted |
| Effective date | Extract, normalised | 2026-04-01 | 0.92 | Page 1 | Accepted |
| Renewal term | Generate | "Auto-renews for 12 months unless 90 days' notice" | 0.64 | Clause 14.2 | Sent to legal review |
| Contract type | Classify | Supply agreement | 0.95 | Whole document | Accepted |

The renewal term was **generated** from a clause with an exception, so its confidence is low and it goes to Mrunal's queue. That routing is the value: the bulk of fields flow straight through, and human attention lands where the model was unsure.

> **Boundary check:** confidence is a triage signal, not a guarantee; a 0.95 field can still be wrong. Generated fields can also vary between runs, so store the result once with its model and analyzer version, rather than regenerating on demand and getting a different answer next week.

**Edge cases and exceptions:**

- **Model changes move fields.** Because Content Understanding uses your Foundry deployments, upgrading the model can change generated values. Treat a model change like a parser change: rerun the golden documents before switching.
- **Region and quota.** It runs where your model deployments and quota are. A region without capacity for the model you need blocks the whole extraction path; check availability before you design around it.

> **Mini-challenge:** Anand asks why DocuMind doesn't run Content Understanding on all 50,000 PDFs "for consistency". Give two reasons.

<details><summary>Answer</summary>

Cost and determinism. Layout gives reading order and tables at a predictable per-page price; adding LLM tokens for every page buys nothing for documents that only need layout. And the bulk ingestion path benefits from **same input, same output**: a re-run that subtly changes chunk text would churn chunk content and embeddings for no gain. Use Content Understanding where its fields earn their cost.

</details>

### Charts and figures: describing them with a vision model

Layout detects figures and returns their images, but it doesn't tell you that a line chart shows maximum operating temperature falling from 55 °C to 40 °C as load rises. In plain English: a chart's meaning lives in pixels, so to make it searchable you have to turn it into words. For that, DocuMind sends each figure to a **vision-capable chat deployment** with a structured prompt:

1. **Filter first.** Logos, signatures and decorative images aren't worth describing. Skip figures below a size threshold, and use a cheap classification call (or Content Understanding's classify method) to keep only charts, diagrams and tables-as-images.
2. **Give context.** Send the figure image, its caption, and the paragraph before and after it. A chart titled "Figure 4" means nothing without the text that refers to it.
3. **Ask for structure**, using strict structured outputs from [Chapter 3](#rag-context-engineering): chart type, title, axes with units, series names, key data points as approximate values, and two or three sentences of takeaways.
4. **Label the provenance.** The description becomes a chunk with `content_type: figure_description`, the page number and figure ID, and the text "Description generated from a chart image; values are approximate."
5. **Keep the image.** Store the PNG in Blob Storage so the UI can show the original chart next to any answer that cites it.

The cost is image tokens: each image is tiled and billed as input, as explained in [Image tokens: the tile calculator](#azure-tokens-cost/h-image-tokens-the-tile-calculator). DocuMind's manuals average 6 figures each (illustrative), so filtering out decorative images halved the bill for this step.

> **Watch out!** Vision models read charts approximately. They misread values between gridlines, confuse similar colours, and occasionally invent a data point. Never let a figure description be the only source for a number that matters commercially. The answer should say "approximately, read from Figure 4 on page 12" and link the image. Retrieval directly over page images (ColPali-style visual retrieval) is the alternative, covered in [Chapter 11](#rag-multimodal-latency).

**The everyday analogy:** describing a chart to a colleague over the phone. You don't read out every pixel; you say "temperature on the y-axis, load on the x-axis, a line falling from about 55 to about 40". Where the analogy breaks: your colleague can ask "where does it cross 45?". The description is written once at ingestion, so it must anticipate the questions, which is why the prompt asks for axes, series and key points.

**A real-life worked example.** Figure 4 on page 12 of a device manual becomes this chunk:

```plaintext
Description generated from a chart image; values are
approximate. Figure 4, page 12: maximum operating
temperature against load. Line chart. X axis: load, 0 to
100 %. Y axis: temperature, degrees C. One series, max
operating temperature: about 55 C at 0 % load, about 48 C
at 50 %, about 40 C at 100 %. Takeaway: the limit falls
roughly linearly with load.
```

Now "what's the maximum operating temperature at full load?" retrieves the chunk, and the answer says "approximately 40 °C, read from Figure 4 on page 12", with the image linked.

> **Boundary check:** a description makes a chart **findable**, not **exact**. If a number from a chart matters commercially, the source of truth must be a table or text, and the answer must say the value is approximate.

**Edge cases and exceptions:**

- **Tables pasted as images.** A screenshot of a spreadsheet isn't a chart. Route it through Layout's table detection (OCR reads it) rather than asking a vision model to describe it.
- **Multi-panel figures.** "Figure 7 (a)–(d)" needs one description per panel, or the questions about panel (c) get an answer about (a).

> **Mini-challenge:** the vision step costs more than expected, and half the "figures" are company logos on every page. Name two cheap fixes before touching the model.

<details><summary>Answer</summary>

Skip images below a size threshold, and deduplicate by image hash, so the same logo on 40 pages is classified once and skipped everywhere. Both happen before any image tokens are spent. (Chapter 11's figure cache uses the same hash idea.)

</details>

### Word, HTML and Markdown: formats that already have structure

**In plain English:** these formats store headings, tables and lists as real structure, so you read the structure directly instead of guessing it from coordinates. The work moves from "recover the structure" to "decide what to leave out".

Not everything is a PDF, and the other formats are easier, because structure is in the file:

- **Word (DOCX)** is a zip of XML parts (Office Open XML). Paragraphs carry style names (`Heading1`), tables are real tables, lists are real lists, and headers and footers live in separate parts, so they don't pollute the body. Two traps: **tracked changes** (`w:ins` and `w:del` elements; decide whether you index the accepted text, and say so) and **comments**, which may contain confidential negotiation notes you shouldn't index at all. Parse with `python-docx` or `DocumentFormat.OpenXml`, or send DOCX to Layout, which accepts it.
- **HTML** has structure but also boilerplate: navigation, cookie banners, footers and "related articles". Strip the boilerplate, keep headings, lists and tables, and record the canonical URL. Parse with BeautifulSoup or a boilerplate-removal library in Python, or AngleSharp in .NET.
- **Markdown** is the easy case: headings are explicit, front matter carries metadata. Parse with a Markdown library (Markdig in .NET) rather than regular expressions, so code blocks and tables are handled correctly.

Whatever the source, every parser emits the same **normalised document**: Markdown text plus a list of elements, each with a type (heading, paragraph, table, figure description), a section path, a page number where pages exist, a bounding region where available, and a character span. That normalised form is the contract between parsing and chunking. The chunker never needs to know whether a heading came from a Word style, an HTML `h2` or a Layout `sectionHeading` role.

**The everyday analogy:** receiving a recipe as a typed card rather than a photo of a handwritten page. Everything's legible; your job is just to ignore the coffee-shop advert printed on the back. Where the analogy breaks: a Word file can carry **invisible** extras (tracked deletions, comments, hidden text) that a reader never sees but a parser reads by default.

> **Boundary check:** "structure in the file" is only as good as the author's habits. A Word document where every heading is just bold body text has no `Heading1` styles to find, and comes out as one flat section. Check for documents with no headings at all and route them to Layout, which detects headings visually.

**Edge cases and exceptions:**

- **Embedded objects.** A DOCX can contain an embedded spreadsheet or a pasted image of a table. The native parser sees an object, not its content. Extract images and send them down the figure path.
- **JavaScript-rendered HTML.** A help-centre page fetched without running its scripts may contain only a loading spinner. If HTML pages yield almost no text, render them in a headless browser at crawl time.

> **Mini-challenge:** Ketaki asks whether comments in a negotiated DOCX can ever be indexed. What do you answer?

<details><summary>Answer</summary>

Not by default: comments often hold negotiation positions and personal remarks never meant for the final reader. If a tenant explicitly wants them, index them as a separate content type with their own access control and a clear label, so an answer never presents a comment as contract text.

</details>

### Table serialisation: four strategies

**In plain English:** a table is a grid, but models read a line of text. You have to decide how to "read the grid aloud" so every number keeps its row and column labels.

**The everyday analogy:** reading a train timetable to someone over the phone. "08:12, 08:42, 09:12" is useless; "the 08:12 from Leeds arrives in York at 08:37" works, because each time carries its labels. Where the analogy breaks: on the phone you choose which train to read out; at ingestion you don't know the question yet, so every row must be self-describing.

A table is two-dimensional; an embedding model and a language model read one dimension. **Serialisation** is the choice of how to turn the grid into text. It's a decision per table type, not a global setting. Take Schedule 2's pricing table:

| Support tier | Year 1 | Year 2 | Year 3 |
|---|---|---|---|
| Tier 1 | £8,400 | £8,820 | £9,261 |
| Tier 2 | £12,000 | £12,600 | £13,230 |
| Tier 3 | £21,000 | £22,050 | £23,153 |

**1. Markdown table.** Exactly what you see above. Compact, readable by models and people, and good for simple grids. It can't express merged cells or multi-row headers, and a large Markdown table split across chunks loses its header row.

**2. HTML table.** `<table>` with `<th>`, `rowspan` and `colspan`. Layout's Markdown output uses this for tables with merged cells. Models read it well; it costs more tokens than Markdown.

**3. Row-wise text (linearisation).** Each row becomes a self-contained sentence with its headers repeated:

```plaintext
Schedule 2, Support Charges. Support tier: Tier 2. Year 1: £12,000. Year 2: £12,600. Year 3: £13,230. All charges exclusive of VAT, subject to clause 7.3.
```

Every row carries its own labels, so a row can be a chunk on its own, and "Tier 2 year 3" retrieves exactly the right row with the right labels. The cost is that whole-table questions ("which tier has the biggest uplift?") need all rows retrieved together.

**4. Summary plus raw.** A short summary is generated for the table ("Annual support charges for three tiers over three years, with a 5% annual uplift, exclusive of VAT") and **embedded** for retrieval, while the **raw** HTML or Markdown table is stored with it and **sent to the model** at generation time. The summary matches natural-language questions well; the raw table gives the model exact values to quote. This is DocuMind's default for tables under about 60 rows.

```mermaid
flowchart TB
  T["Table from Layout"] --> S{"Rows?"}
  S -->|"under 60"| M{"Merged cells or<br/>multi-row headers?"}
  S -->|"60 or more"| RW["Row-wise text<br/>one chunk per row group<br/>headers repeated"]
  M -->|"no"| SR1["Summary embedded<br/>plus raw Markdown"]
  M -->|"yes"| SR2["Summary embedded<br/>plus raw HTML"]
  RW --> META["Metadata<br/>table id, section path,<br/>page, caption"]
  SR1 --> META
  SR2 --> META
```

*DocuMind's table policy: small tables get a summary for retrieval and the raw table for generation; big tables become row groups.*

| Strategy | Retrieval of one fact | Whole-table questions | Merged cells | Tokens | Use for |
|---|---|---|---|---|---|
| Markdown | Fair | Good if the table fits one chunk | No | Low | Simple small grids |
| HTML | Fair | Good if it fits | Yes | Medium | Complex headers, merged cells |
| Row-wise text | Excellent | Poor unless rows are grouped | Flattened by design | Medium | Large tables, price lists, specifications |
| Summary plus raw | Good for natural questions | Good | Yes, in the raw part | Higher at ingestion, normal at query | Most contract and policy tables |

> **Interview tip:** when asked how to handle tables in RAG, don't say "convert them to Markdown". Say that the parser must preserve cell structure first (layout analysis, not text extraction), that serialisation is chosen per table by size and complexity, that large tables are split into row groups with the header repeated in each, and that "embed a summary, generate from the raw table" decouples retrieval quality from answer precision.

> **Boundary check:** serialisation preserves what Layout found; it can't repair a table Layout misread. Row-wise text and summaries also cost tokens at ingestion, and a summary is generated text, so it can be wrong. The raw table, not the summary, must be what the model quotes from.

**Edge cases and exceptions:**

- **"Ditto" cells.** Empty cells that mean "same as above" become empty values in row-wise text. Forward-fill them only when the table's convention is clear, and record that you did.
- **Units in the header.** "Price (£ thousands)" turns `12` into £12,000. Row-wise text must repeat the **full** header, units included, or the model quotes £12.
- **Totals rows.** A "Total" row serialised as a row looks like another tier. Tag it as a total in metadata so "Tier 3 price" never retrieves it.

> **Mini-challenge:** a 400-row parts price list is queried like "what's the year 2 price of `DM-PRO-4410`?". Which serialisation, and what else do you add?

<details><summary>Answer</summary>

Row-wise text in row groups (about 10 rows each) with headers repeated, since the table is far over 60 rows and questions target single rows. Also extract each row's SKU into an identifier field, so BM25 can match `DM-PRO-4410` exactly ([Ch 7 · Extract identifiers at ingestion](#rag-hybrid-rerank/h-2-extract-identifiers-at-ingestion)). Better still, if the price list exists as a spreadsheet, query it with a tool instead.

</details>

### The ingestion pipeline: event-driven, idempotent, replayable

The prototype parsed a file inside the upload request. That's fine for ten files and a disaster for 50,000: uploads time out, a parser failure loses the document, and there's no way to reprocess. The production shape is an event-driven pipeline, and every stage is designed for at-least-once delivery, because that's what Azure's eventing gives you.

**In plain English:** the upload only drops the file in storage. Everything after that happens later, in small, retryable steps, each recorded in a ledger (the manifest), so any document can be processed again, and any failure is visible.

**The everyday analogy:** a parcel sorting office. Parcels arrive at the dock (the landing container), each gets a tracking number (the document and version IDs), conveyor belts carry them between stations (the queue), and damaged parcels go to a separate cage with a label saying why (quarantine and dead letters). Where the analogy breaks: a parcel exists once. An event can arrive **twice**, so every station must recognise a parcel it has already handled.

```mermaid
flowchart LR
  SA["Storage Account<br/>landing container"] --> EG["Event Grid<br/>BlobCreated and BlobDeleted"]
  EG --> SB["Service Bus<br/>ingest queue"]
  SB --> ACA["Azure Container Apps<br/>parser workers"]
  ACA --> DI["Azure AI Document Intelligence<br/>Layout"]
  ACA --> AOAI["Azure OpenAI<br/>figures and embeddings"]
  ACA --> PB["Storage Account<br/>parsed results"]
  ACA --> CDB["Azure Cosmos DB<br/>document manifest"]
  ACA --> SRCH["Azure AI Search<br/>contracts-v2"]
  SB --> DLQ["Dead-letter queue<br/>and quarantine"]
  EG --> EGDL["Event Grid<br/>dead-letter container"]
```

*Blob events land on a queue; workers parse, chunk, embed and index; the manifest records every step; failures go somewhere visible.*

Each piece has a job:

- **Blob Storage (landing container).** Customers and connectors drop files here, under a path that includes the tenant: `landing/{tenantId}/{sourceSystem}/{path}`. The tenant ID in the path is what [Chapter 10](#rag-memory-security)'s security trimming relies on later.
- **Event Grid.** A system topic on the storage account emits `Microsoft.Storage.BlobCreated` and `Microsoft.Storage.BlobDeleted` events. A subscription filters by subject prefix (the landing container) and delivers to a queue. Event Grid retries delivery and, if configured, writes undeliverable events to a dead-letter blob container.
- **Service Bus queue.** The buffer. It absorbs bursts (a customer uploads 8,000 contracts at once), lets you throttle work to Document Intelligence's limits, and gives you a dead-letter queue after a maximum delivery count. The queue pattern is taught in [Routing blob events to a queue](#sd-data-pipelines/h-routing-blob-events-to-a-queue).
- **Workers on Azure Container Apps** (or Azure Functions). Scaled by queue length with KEDA. DocuMind chose Container Apps because Layout calls on 300-page contracts can take minutes, and figure descriptions add more; long-running work fits containers better than a consumption-plan Function.
- **Parsers**: Layout for PDFs and images, native parsers for DOCX, HTML and Markdown, and the vision step for figures.
- **Chunker and embedder.** Chapter 5 and Chapter 6 cover these; here they're just stages that consume the normalised document.
- **Azure AI Search index.** Chunks are pushed with the push API (upload or merge in batches of up to 1,000 documents).
- **Manifest in Azure Cosmos DB.** One record per document version and per parse run: what happened, with which parser version, how many chunks, which quality scores, and where it failed.

#### Idempotency: the same event twice must do nothing new

Event Grid and Service Bus deliver **at least once**. A worker can crash after indexing but before completing the message, and the message comes back. A customer can upload the same file twice. The pipeline must make duplicates harmless. The pattern, taught generally in [Idempotent consumers: the inbox](#services-resilience/h-idempotent-consumers-the-inbox), maps to documents like this:

- **Document ID** = a stable hash of tenant plus source path. It identifies "this contract", across versions.
- **Version ID** = the SHA-256 of the file's bytes. A re-upload of identical bytes has the same version ID; an edited file gets a new one.
- **Parse key** = version ID plus parser name, parser version and an options hash. "This version, parsed this way."
- **Chunk ID** = a hash of version ID, element path and ordinal, shortened to an opaque string like `C-7f3a91`. The same input always produces the same chunk IDs, which keeps [Chapter 3](#rag-context-engineering)'s citations stable across reprocessing, and makes index writes idempotent upserts.

The worker claims a parse key in the manifest with a conditional write before doing any work. If the key already shows `completed`, it acknowledges the message and stops. If it shows `processing` with an expired lease (a crashed worker), it takes over using an ETag check, so two workers can't both take it.

#### Versioning and deletion

When a new version of a document arrives, the worker indexes the new version's chunks first, then removes or retires the old version's chunks with a filter on `doc_id` and `version_id`. Indexing first means there's never a window where the document is missing from search. Whether old versions are deleted or kept with an `is_current: false` flag and effective dates is a retrieval decision: contracts and policies often need "what did the policy say in March?", which is [Chapter 5](#rag-chunking)'s month-4 crisis.

`BlobDeleted` events delete the document's chunks, parsed artefacts and figure images, and mark the manifest record as deleted. **Ketaki Bhave** insisted on this path being tested end to end before go-live: under GDPR, a customer's erasure request has to remove personal data from the index and every derived store, not just from the landing container.

#### Reprocessing: the parser will change

Parsers improve, table policies change, and a new embedding model arrives. Reprocessing must be a routine operation, not a migration project:

- **Store raw analysis results** (`layout.json`) so re-chunking and re-embedding don't re-parse.
- **Record parser and chunker versions** in the manifest, per document version.
- **Backfill with a job**, not with re-uploads: query the manifest for versions whose parse key uses an old parser version, and enqueue them at a controlled rate.
- **Build a new index alongside the old one** for breaking changes (`contracts-v3` beside `contracts-v2`), compare on the golden set, then switch the application's index name in configuration. Index aliases can make the switch atomic; check the current docs for their status.

#### Dead letters: failures you can see and replay

Failures fall into two classes, and they need different handling (the classification is taught in [Transient vs permanent: the classification table](#messaging-failures/h-transient-vs-permanent-the-classification-table)):

| Failure | Class | Handling |
|---|---|---|
| Document Intelligence 429 or 503, timeouts | Transient | Retry with backoff honouring `Retry-After`; abandon the message so it's redelivered |
| Azure OpenAI 429 on embeddings | Transient | Retry with backoff; reduce worker concurrency |
| Password-protected or encrypted PDF | Permanent | Quarantine, record reason, notify the tenant |
| Corrupt file, unsupported format | Permanent | Quarantine, record reason |
| More than 2,000 pages | Permanent for Layout | Split the PDF and resubmit, or quarantine |
| Quality checks failed | Permanent until reviewed | Quarantine for human review |
| Bug in the worker | Repeats on every retry | Dead-letter after max delivery count; fix, then replay |

Permanent failures go straight to quarantine with a reason in the manifest; they don't burn retries. Transient failures retry until the queue's maximum delivery count, then dead-letter. A small replay tool moves dead-lettered messages back to the main queue after a fix. A dashboard shows counts by tenant and reason, which is how "6,800 scanned PDFs with zero chunks" becomes a number someone sees in hours, not months.

```mermaid
stateDiagram-v2
  [*] --> Received
  Received --> Duplicate: parse key already completed
  Duplicate --> [*]
  Received --> Parsing: claim parse key
  Parsing --> Parsing: transient failure, retry with backoff
  Parsing --> Parsed: layout result saved
  Parsing --> Quarantined: permanent failure
  Parsing --> DeadLettered: max deliveries reached
  Parsed --> Checked: quality checks pass
  Parsed --> Quarantined: quality checks fail
  Checked --> Indexed: chunks embedded and upserted
  Indexed --> Superseded: newer version indexed
  Indexed --> Deleted: blob deleted or erasure request
  Quarantined --> Received: reviewed and resubmitted
  DeadLettered --> Received: replayed after fix
  Superseded --> [*]
  Deleted --> [*]
```

*Every document version is always in exactly one state, and the manifest says which.*

**A real-life worked example.** One contract, four events, in one afternoon (illustrative):

| Time | Event | Version ID | What the worker does | Index afterwards |
|---|---|---|---|---|
| 14:02 | `BlobCreated` for `msa.pdf` | `v-a1` | Claims, parses, checks, indexes 212 chunks | 212 chunks of `v-a1` |
| 14:02 | The same event, redelivered | `v-a1` | Parse key already `completed`: acknowledge and stop | Unchanged |
| 14:30 | `BlobCreated`, identical file re-uploaded | `v-a1` | Same hash, same parse key: acknowledge and stop | Unchanged |
| 16:10 | `BlobCreated`, edited file | `v-b7` | New version: indexes 214 chunks, then retires `v-a1` | 214 chunks of `v-b7` |

Four events, one parse per real change, and never a moment when the contract was missing from search.

> **Boundary check:** idempotency makes duplicates harmless; it doesn't make events **ordered**. Event Grid and Service Bus can deliver a later event before an earlier one, so the pipeline must decide "latest wins" from data it controls (blob version or last-modified time), not from arrival order.

**Edge cases and exceptions:**

- **Delete overtakes create.** A user uploads a file and deletes it a minute later; the delete is processed first, then the create indexes a document that no longer exists. Before indexing, check that the blob still exists (and is still the same version); if not, stop.
- **A lease held by a failed attempt.** If a transient error leaves the claim in `processing` until its lease expires, every redelivery in the meantime bounces off "in progress elsewhere" and the message dead-letters within minutes. The worker in implementation section 5 releases its claim when a transient error escapes.
- **Erasure versus backfill.** A reprocessing job that started before an erasure request can re-index the erased document from a stale queue message. Check the manifest's deleted flag at the start of every run ([Ch 10 · Forgetting: GDPR by design](#rag-memory-security/h-forgetting-gdpr-by-design)).

> **Mini-challenge:** a customer uploads the same 8,000 contracts twice in one morning by mistake. How many Layout calls does DocuMind pay for, and why?

<details><summary>Answer</summary>

About 8,000, not 16,000. Each file's version ID is the hash of its bytes, so the second upload produces the same parse keys, and the worker acknowledges those messages without parsing. Only files that genuinely differ (one re-saved with a new timestamp inside the PDF, for example) are parsed again.

</details>

The manifest itself is small. DocuMind's model in Cosmos DB, partitioned by tenant (partitioning choices are in [Cosmos DB partitioning](#db-cosmos-partitioning)):

```mermaid
erDiagram
  DOCUMENT ||--o{ DOC_VERSION : has
  DOC_VERSION ||--o{ PARSE_RUN : "parsed by"
  PARSE_RUN ||--o{ CHUNK_REF : produces
  DOCUMENT {
    string docId
    string tenantId
    string sourcePath
    string currentVersionId
    string status
  }
  DOC_VERSION {
    string versionId
    string docId
    string sha256
    datetime receivedAt
    bool isCurrent
  }
  PARSE_RUN {
    string parseKey
    string parserVersion
    string state
    int pageCount
    float minOcrConfidence
    string failureReason
  }
  CHUNK_REF {
    string chunkId
    string indexName
    int pageNumber
    string contentType
  }
```

*Document, version, parse run, chunk: enough to answer "what's indexed, from what, by which parser, and why not".*

### Integrated vectorization with the Document Layout skill

Azure AI Search, now branded "Foundry IQ (Azure AI Search)", can do much of this pipeline for you, in the **pull** model. An **indexer** reads from a data source (Blob Storage, ADLS Gen2, SharePoint and others), runs a **skillset**, and writes into the index. With **integrated vectorization**, the skillset chunks and embeds, and **index projections** write one search document per chunk.

**In plain English:** instead of writing your own workers, you describe the pipeline as configuration and let the search service run it on a schedule: read files, parse, chunk, embed, index.

**The everyday analogy:** a set menu versus cooking to order. The set menu is quick, consistent and needs no chef of your own, but you can't ask for the sauce on the side. Where the analogy breaks: a restaurant tells you when it's out of an ingredient. A skill that times out at 5 minutes still charges you, and the document simply doesn't arrive.

The relevant skill is the **Document Layout skill** (`Microsoft.Skills.Util.DocumentIntelligenceLayoutSkill`). It calls Document Intelligence v4.0 (`2024-11-30`) and returns either Markdown sections or chunked text:

- `outputMode`: `oneToMany`.
- `outputFormat`: `markdown` (the default) or `text`.
- `markdownHeaderDepth`: `h1` to `h6`, default `h6`; Markdown output is split into sections at headings up to this depth.
- `extractionOptions`: `["images", "locationMetadata"]` to also return figure images and page and bounding-polygon metadata.
- `chunkingProperties` (text mode only): `unit: characters`, `maximumLength` from 300 to 50,000, `overlapLength` less than half the maximum.

Its status needs care. The skill was in preview through 2024 and 2025. Its Learn page no longer shows a preview banner, but no GA announcement was found when this chapter was written, so **treat its GA status as unconfirmed and check the current docs** before you build a production dependency on it. Limits at the time of writing: 2,000 pages for PDF and TIFF; processing times out after **5 minutes and you're still charged**; free use covers 20 documents per indexer per day; and it isn't available in 21Vianet regions. A newer Content Understanding skill also exists; check its status and parameters on Learn.

| Choose integrated vectorization when | Choose a custom push pipeline when |
|---|---|
| Documents are simple and uniform | You need per-table serialisation policies |
| You want change and deletion detection without building it | You need figure descriptions with a vision model |
| A scheduled indexer's latency is acceptable | You need a manifest, quality gates and quarantine |
| The team is small and wants fewer moving parts | Multi-tenant routing, per-tenant throttling or custom IDs matter |
| Processing fits in the skill's time limits | Long documents exceed the skill's 5-minute processing limit |

DocuMind runs **both**. The `support-kb` index, built from short Markdown and HTML support articles, uses an indexer with integrated vectorization: it's simple, and change detection comes free. The `contracts-v2` index uses the custom push pipeline above, because contracts need table policies, figure descriptions, stable chunk IDs, a manifest and GDPR-grade deletion.

> **Boundary check:** the indexer gives you scheduling, change detection and deletion detection for free, but only the policies its skills support. The moment you need per-table serialisation, figure descriptions, quality gates or your own chunk IDs, you're fighting the tool rather than using it.

**Edge cases and exceptions:**

- **Deletion needs a signal.** The indexer only removes a document if it can see the deletion, through a deletion-detection policy such as blob soft delete. Without it, a deleted article stays searchable indefinitely.
- **Long documents near the limit.** A 300-page manual that takes just over 5 minutes fails, is charged, and fails again on the next run. Split it upstream, or route long documents to the push pipeline.

> **Mini-challenge:** Satish's team edits a support article's Markdown in place. When does `support-kb` show the new text?

<details><summary>Answer</summary>

On the indexer's next scheduled run after the edit, once change detection sees the new last-modified time. Until then the old chunks answer. If an edit is urgent (a dangerous instruction), trigger the indexer on demand, or push the corrected chunks directly.

</details>

### Quality checks on parsed output

**In plain English:** before a parsed document goes into the index, measure a few cheap things about it (how much text, how confident the OCR was, how garbled it looks) and stop the ones that look broken.

**The everyday analogy:** the quality-control station at the end of a bottling line. Nobody tastes every bottle, but every bottle is weighed and its cap checked, and the underfilled ones are pulled off the belt. Where the analogy breaks: a bottle is either full or not. A parsed document can be perfectly "full" of fluent text in the wrong order, which is why the reading-order score exists.

The month-3 failures were silent. Quality checks make them loud. They run after parsing and before chunking, cost almost nothing, and catch most of what Gitanjali's audit found:

| Check | Computed as | Catches | DocuMind threshold, illustrative |
|---|---|---|---|
| Text per page | Characters of content divided by page count | Scans with no OCR, image-only pages | Under 200 characters on a page flags it |
| OCR confidence | Mean and minimum word confidence per page | Faint scans, handwriting, faxes | Mean under 0.85 quarantines the page |
| Garbage ratio | Share of replacement characters, `(cid:` placeholders, and non-word tokens | Broken font maps, wrong encoding | Over 2% quarantines |
| Reading-order score | Share of paragraphs that end without punctuation and are followed by a lowercase start | Interleaved columns, split sentences | Over 15% flags for review |
| Header and footer leakage | Lines repeated on most pages but not tagged as header or footer | Running headers inside body text | Any repeated line on over 60% of pages is removed |
| Table sanity | Tables found, cells per table, empty-cell share | Tables missed or exploded | Documents with "Schedule" headings and zero tables flag |
| Language | Detected language vs tenant's expected languages | Wrong OCR language, mixed corpora | Mismatch flags |
| Chunk yield | Chunks produced per page | Silent zero-chunk documents | Zero chunks is always a failure |
| Page count | Pages parsed vs pages in the file | Truncated parsing | Any mismatch fails |

Two more practices complete the picture:

- **A golden document set.** Sixty documents chosen for difficulty (scans, two-column policies, merged-cell tables, charts), each with hand-checked expected Markdown and tables. Every parser or table-policy change runs against them, measuring table-cell accuracy and reading-order similarity (normalised edit distance against the expected text).
- **A retrieval check.** Mrunal's contract golden set from Chapter 3 (150 questions in month 3, 240 by month 4), with recall@5 measured before and after a pipeline change. If parsing gets "better" and recall drops, it didn't get better. Full evaluation pipelines are covered in the [LLMOps and AI Evaluation track](#llmops-story); for ingestion decisions, recall@5 and MRR on a small golden set are enough.

```mermaid
pie title Where DocuMind's ingestion cost goes per 1,000 pages after the redesign, illustrative
  "Document Intelligence Layout" : 52
  "Vision descriptions of figures" : 18
  "Content Understanding metadata fields" : 14
  "Embeddings" : 9
  "Compute, storage and messaging" : 7
```

*Layout dominates. Filtering decorative figures and storing raw results to avoid re-parsing were the two biggest savings.*

**A real-life worked example.** Three documents through the checks, with metrics as the code in section 7 computes them (illustrative):

| Document | Chars per page | Mean OCR confidence | Garbage ratio | Reading-order score | Result |
|---|---|---|---|---|---|
| Born-digital leave policy, old extractor | 2,900 | n/a | 0.001 | **0.31** | Quarantined: possible interleaved columns |
| Same policy through Layout | 2,850 | n/a | 0.001 | 0.04 | Passed |
| Faxed invoice | **140** | **0.71** | 0.012 | 0.08 | Quarantined: very little text, low OCR confidence |

The first row is month 3's silent failure made loud: the same document that had been feeding Satish's agents mixed answers for two months now fails a check in milliseconds.

> **Boundary check:** quality checks catch documents that **look** broken. They can't catch a table that parsed cleanly into the wrong cells, or a correct parse of a wrong document. That's what the golden document set and the retrieval check are for.

**Edge cases and exceptions:**

- **Averages hide pages.** The sample code averages characters and OCR confidence across the document, so a 42-page contract with 2 scanned signature pages passes. Compute per-page values from each page's spans when mixed documents are common, and flag pages, not just documents.
- **Legitimately sparse pages.** Cover pages, signature pages and "intentionally left blank" pages trip text-per-page checks. Flag rather than fail single sparse pages.
- **Thresholds per tenant.** A tenant whose corpus is mostly scanned delivery notes will sit near the OCR threshold all the time. Tune thresholds per document type and watch the quarantine rate, not just the pass rate.

> **Mini-challenge:** the quarantine rate for one tenant jumps from 1% to 30% overnight. Nothing in the pipeline changed. What do you look at first?

<details><summary>Answer</summary>

Which **check** is failing, and on which documents. A jump confined to one tenant usually means a new document source or template: a new scanner, a new export tool, a new header the detection doesn't know. Open three quarantined documents next to their parsed output before changing any threshold.

</details>

## Boundaries, trade-offs and anti-patterns

### When to use it

Layout-aware parsing and a managed ingestion pipeline pay off when:

- **Documents carry tables, columns, forms or figures**, which describes almost every contract, policy, invoice, manual and report in an enterprise.
- **Any part of the corpus is scanned.** Even 5% scans means 5% of your knowledge is invisible without OCR.
- **Answers must cite pages or highlight passages.** Bounding regions and page numbers make "open page 7 with clause 11.4 highlighted" possible.
- **The corpus changes.** New versions, deletions and erasure requests need an idempotent pipeline with a manifest, not a one-off script.
- **You'll change the parser, chunker or embedding model later.** You will. Stored raw results and a manifest make that an afternoon, not a quarter.

### When NOT to use it

- **Clean, born-digital, single-column text.** A knowledge base of Markdown articles or plain HTML doesn't need Layout. A native parser is faster, cheaper and exact.
- **Structured data.** A CSV, a database table or a spreadsheet of prices shouldn't be turned into text for vector search at all. Query it with SQL or a tool call (see [Chapter 9](#rag-tool-calling)); RAG over a spreadsheet is a common and expensive mistake.
- **Content Understanding for plain layout.** If you only need reading order and tables, Layout gives you that deterministically at lower cost. Use Content Understanding where its generative fields, classification or confidence scores add value.
- **Vision descriptions for every image.** Logos, signatures and decorative photos cost image tokens and add noise. Filter first.
- **A custom pipeline for a small, simple corpus.** Integrated vectorization with an indexer is fewer moving parts. Build the custom pipeline when you need what it adds.

### Hard boundaries and failure modes

| Boundary or failure | What happens | Mitigation |
|---|---|---|
| Layout page and size limits | 2,000 pages for PDF and TIFF; 500 MB on S0; 4 MB and 2 pages on F0 | Split very long PDFs; use S0 in production |
| Document Layout skill timeout | Processing over 5 minutes fails and is still charged | Use the push pipeline for long documents |
| Document Layout skill status | No preview banner, but GA unconfirmed | Check the current docs before depending on it |
| Throttling | Document Intelligence and Azure OpenAI return 429 under load | Queue-based throttling, backoff honouring `Retry-After`, bounded worker concurrency |
| Low OCR confidence | Faint scans, handwriting and stamps produce wrong words | Keep confidence; quarantine low pages; human review |
| Table structure errors | Merged cells, borderless tables and tables spanning pages can still be misread | Golden-set table checks; summary plus raw; row groups with repeated headers |
| Vision misreads charts | Approximate or invented values | Label as approximate; link the image; never sole source for key numbers |
| At-least-once delivery | Duplicate events cause duplicate work or chunks | Parse keys, deterministic chunk IDs, upserts |
| Silent empty documents | Zero chunks logged as success | Chunk-yield check; zero is always a failure |
| Deletion gaps | Erased documents survive in parsed results or the index | `BlobDeleted` path deletes chunks, artefacts and images; test it |
| Tracked changes and comments in DOCX | Rejected wording or negotiation notes indexed | Decide accept-all or original; never index comments by default |
| Event Grid delivery failure | Events dropped after retries | Configure an Event Grid dead-letter container and alert on it |

Three anti-patterns to name in design reviews:

1. **Parse inside the upload request.** Timeouts, lost documents and no retries. Upload stores the file; events do the rest.
2. **Throw away the parse.** Keeping only chunks means every chunking or embedding change re-pays for parsing.
3. **"Success" means "no exception".** A document that produced zero chunks, or chunks full of `(cid:` placeholders, succeeded at nothing. Define success with quality checks.

## Architecture decision matrix

### Parser by document type

| Document type | First choice | Fallback or addition | Why |
|---|---|---|---|
| Born-digital PDF, simple text | Layout (consistent pipeline) or a PDF library | Layout if quality checks fail | Libraries are cheaper; Layout is consistent |
| PDF with tables or columns | Layout, Markdown output | Content Understanding for schema fields | Reading order and cell structure |
| Scanned PDF or image | Layout (OCR built in) | Human review below confidence threshold | No text layer exists |
| Mixed digital and scanned pages | Layout | None needed | Handles each page as it finds it |
| DOCX | Open XML parser | Layout | Structure already in the file |
| HTML | HTML parser with boilerplate removal | None | Structure already in the file |
| Markdown | Markdown parser | None | Explicit structure |
| Charts and diagrams | Vision model description | Visual retrieval, Chapter 11 | Content is in the pixels |
| Spreadsheets and CSV | Don't vectorise; query with a tool | Summaries of sheets for discovery | Structured data |

### Document Intelligence vs Content Understanding vs a vision model

| Need | Document Intelligence Layout | Content Understanding | Vision-capable LLM |
|---|---|---|---|
| Reading order, tables, sections | Yes, deterministic | Yes | Approximate |
| OCR for scans | Yes | Yes | Yes, but costly per page |
| Schema field extraction with confidence | Prebuilt and custom models | Yes, with grounding | Via structured outputs, no confidence |
| Generated summaries and classifications | No | Yes | Yes |
| Chart understanding | Detects and crops figures | Can generate descriptions; check the current docs | Yes |
| Determinism | High | Lower for generated fields | Lowest |
| Typical role at DocuMind | All PDFs and images | Contract metadata fields | Figure descriptions |

### Pipeline hosting

| Option | Strengths | Weaknesses | Fits |
|---|---|---|---|
| Indexer with skillset | Built-in scheduling, change and deletion detection, little code | Less control; skill limits; table and figure policy fixed by skills | `support-kb`, simple corpora |
| Azure Functions with a Service Bus trigger | Simple event wiring, scale to zero | Execution time limits on some plans; long parses awkward | Small documents, light parsing |
| Azure Container Apps with KEDA | Long-running work, any library, scale by queue length | More to operate than Functions | `contracts-v2`, heavy parsing |
| Batch jobs, for example Container Apps jobs | Efficient backfills and reprocessing | Not event-driven by default | Reprocessing 50,000 documents |

### Table serialisation

| Table | Strategy | Embedded text | Sent to the model |
|---|---|---|---|
| Small, simple grid | Summary plus raw Markdown | Summary plus caption | Raw Markdown |
| Merged cells or multi-row headers | Summary plus raw HTML | Summary plus caption | Raw HTML |
| Large price list or specification | Row-wise text in row groups | Each row group with headers repeated | The retrieved row groups |
| Table spanning pages | Stitch by matching header rows, then as above | As above | As above |

## Python, C# and Azure implementation

The snippets below are DocuMind's contracts pipeline, trimmed. Every service is reached with a managed identity: the worker's user-assigned identity has **Storage Blob Data Contributor** on the storage account, **Cognitive Services User** on Document Intelligence and Azure OpenAI, **Search Index Data Contributor** on `srch-documind-prod`, a Cosmos DB data-plane role on the manifest container, and **Azure Service Bus Data Receiver** on the queue. Role setup is in [Chapter 4 of the Security and Identity track](#sec-managed-identity).

### 1. Layout analysis in Python, with Markdown and figures

```python
# pip install azure-ai-documentintelligence azure-identity azure-storage-blob
# Shape only: model and parameter names follow the 1.0 SDK; check the current docs.
import os
from azure.identity import DefaultAzureCredential, ManagedIdentityCredential
from azure.ai.documentintelligence import DocumentIntelligenceClient
from azure.ai.documentintelligence.models import (
    AnalyzeDocumentRequest, AnalyzeOutputOption, DocumentContentFormat,
)

credential = (ManagedIdentityCredential(client_id=os.environ["AZURE_CLIENT_ID"])
              if os.getenv("APP_ENV") == "prod" else DefaultAzureCredential())
di = DocumentIntelligenceClient(os.environ["DI_ENDPOINT"], credential)

def analyze_layout(pdf_bytes: bytes) -> tuple[dict, list[tuple[str, bytes]]]:
    poller = di.begin_analyze_document(
        "prebuilt-layout",
        AnalyzeDocumentRequest(bytes_source=pdf_bytes),
        output_content_format=DocumentContentFormat.MARKDOWN,
        output=[AnalyzeOutputOption.FIGURES],
    )
    result = poller.result()                      # the SDK polls the long-running operation
    result_id = poller.details["operation_id"]
    figures = []
    for fig in result.figures or []:
        stream = di.get_analyze_result_figure(
            model_id=result.model_id, result_id=result_id, figure_id=fig.id)
        figures.append((fig.id, b"".join(stream)))
    return result.as_dict(), figures
```

The result dictionary is saved as `layout.json` before anything else happens. Everything downstream reads from that file, not from the service.

### 2. Layout analysis in C#

```csharp
// dotnet add package Azure.AI.DocumentIntelligence ; dotnet add package Azure.Identity
// Shape only: option and property names follow the 1.0 SDK; check the current docs.
using Azure;
using Azure.AI.DocumentIntelligence;
using Azure.Core;

public sealed class LayoutParser(DocumentIntelligenceClient client)
{
    public async Task<AnalyzeResult> AnalyzeAsync(BinaryData pdf, CancellationToken ct)
    {
        var options = new AnalyzeDocumentOptions("prebuilt-layout", pdf)
        {
            OutputContentFormat = DocumentContentFormat.Markdown,
        };
        options.Output.Add(AnalyzeOutputOption.Figures);

        Operation<AnalyzeResult> op = await client.AnalyzeDocumentAsync(WaitUntil.Completed, options, ct);
        return op.Value;
    }
}

// Registration: one credential, chosen by environment.
// TokenCredential credential = env.IsProduction()
//     ? new ManagedIdentityCredential(ManagedIdentityId.FromUserAssignedClientId(clientId))
//     : new DefaultAzureCredential();
// services.AddSingleton(new DocumentIntelligenceClient(new Uri(diEndpoint), credential));
```

### 3. Tables: from Layout cells to the three serialisations

Layout returns each table as cells with row and column indexes, spans and a `kind` (`columnHeader`, `rowHeader` or `content`). These functions build a grid and serialise it.

```python
from dataclasses import dataclass

@dataclass
class TableOut:
    table_id: str
    page: int
    caption: str | None
    markdown: str | None
    html: str
    row_texts: list[str]

def grid(table: dict) -> list[list[str]]:
    g = [["" for _ in range(table["columnCount"])] for _ in range(table["rowCount"])]
    for c in table["cells"]:
        for r in range(c["rowIndex"], c["rowIndex"] + c.get("rowSpan", 1)):
            for k in range(c["columnIndex"], c["columnIndex"] + c.get("columnSpan", 1)):
                g[r][k] = c.get("content", "").strip()
    return g

def header_rows(table: dict) -> int:
    rows = {c["rowIndex"] for c in table["cells"] if c.get("kind") == "columnHeader"}
    return max(rows) + 1 if rows else 1

def serialise(table: dict, table_id: str, section_path: str) -> TableOut:
    g, h = grid(table), header_rows(table)
    has_spans = any(c.get("rowSpan", 1) > 1 or c.get("columnSpan", 1) > 1 for c in table["cells"])
    headers = [" / ".join(dict.fromkeys(g[r][k] for r in range(h) if g[r][k])) for k in range(len(g[0]))]

    md = None
    if not has_spans and h == 1:
        md = "| " + " | ".join(headers) + " |\n|" + "---|" * len(headers) + "\n"
        md += "\n".join("| " + " | ".join(row) + " |" for row in g[h:])

    html_rows = ["<tr>" + "".join(f"<th>{x}</th>" for x in headers) + "</tr>"]
    html_rows += ["<tr>" + "".join(f"<td>{x}</td>" for x in row) + "</tr>" for row in g[h:]]
    html = "<table>" + "".join(html_rows) + "</table>"

    # Row-wise text: every row carries its own labels.
    rows = [f"{section_path}. " + ". ".join(f"{hd}: {v}" for hd, v in zip(headers, row) if v) + "."
            for row in g[h:]]

    region = (table.get("boundingRegions") or [{}])[0]
    caption = (table.get("caption") or {}).get("content")
    return TableOut(table_id, region.get("pageNumber", 0), caption, md, html, rows)
```

For tables under 60 rows, a short summary is generated (one cheap model call with strict structured output) and embedded; `markdown` or `html` is stored alongside it in a non-searchable, retrievable field and sent to the model at answer time. For larger tables, `row_texts` are grouped into chunks of about 10 rows, each starting with the section path and headers.

### 4. Describing a figure with a vision-capable model

```python
import base64
from pydantic import BaseModel, ConfigDict

class Series(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str
    points: list[str]          # "x=40 %, y=52 °C", approximate by design

class FigureDescription(BaseModel):
    model_config = ConfigDict(extra="forbid")
    is_informative: bool       # false for logos, signatures, decoration
    chart_type: str | None
    title: str | None
    x_axis: str | None
    y_axis: str | None
    series: list[Series]
    takeaways: list[str]

def describe_figure(png: bytes, caption: str | None, before: str, after: str) -> FigureDescription:
    b64 = base64.b64encode(png).decode("ascii")
    resp = aoai.responses.parse(
        model=os.environ["VISION_DEPLOYMENT"],     # a vision-capable GPT-5.x or GPT-6.x deployment
        input=[
            {"role": "developer", "content":
                "Describe the figure for search and question answering. Report values as "
                "approximate readings. If the image is a logo, signature or decoration, set "
                "is_informative to false and leave other fields empty."},
            {"role": "user", "content": [
                {"type": "input_text", "text": f"Caption: {caption or 'none'}\n"
                                               f"Text before: {before[:800]}\nText after: {after[:800]}"},
                {"type": "input_image", "image_url": f"data:image/png;base64,{b64}"},
            ]},
        ],
        text_format=FigureDescription,
        reasoning={"effort": "low"},
        max_output_tokens=1500,
        store=False,
    )
    if resp.status == "incomplete":
        raise RuntimeError("figure description truncated")
    return resp.output_parsed
```

The description becomes a chunk whose text starts with "Description generated from a chart image; values are approximate." and whose metadata carries `content_type: figure_description`, the page number, the figure ID and the Blob path of the PNG.

### 5. The idempotent worker: claim, parse, check, index

The worker processes one Service Bus message (an Event Grid `BlobCreated` event) at a time. The Cosmos DB manifest is the lock: a parse key is claimed with a conditional create, and a crashed worker's stale claim is taken over with an ETag check.

```python
# Shape only: SDK call names are illustrative of the pattern; check the current docs.
import hashlib, json, datetime as dt
from azure.core import MatchConditions
from azure.cosmos import CosmosClient, exceptions

PARSER = {"name": "di-layout", "version": "4.0-2024-11-30", "pipeline": "2.3.0"}
LEASE = dt.timedelta(minutes=20)

class PermanentError(Exception):
    """Retrying won't help: corrupt, encrypted, too long, or produced nothing."""

def now() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat()

def parse_key(version_id: str) -> str:
    opts = hashlib.sha256(json.dumps(PARSER, sort_keys=True).encode()).hexdigest()[:8]
    return f"{version_id}:{PARSER['name']}:{PARSER['pipeline']}:{opts}"

def claim(runs, tenant: str, key: str) -> bool:
    item = {"id": key, "tenantId": tenant, "state": "processing", "leaseUntil": (dt.datetime.now(dt.timezone.utc) + LEASE).isoformat()}
    try:
        runs.create_item(item)
        return True
    except exceptions.CosmosResourceExistsError:
        existing = runs.read_item(key, partition_key=tenant)
        if existing["state"] == "completed":
            return False                                   # duplicate event: nothing to do
        if existing["state"] == "processing" and existing["leaseUntil"] > now():
            raise RuntimeError("in progress elsewhere")    # abandon; redelivery later
        existing.update(state="processing",
                        leaseUntil=(dt.datetime.now(dt.timezone.utc) + LEASE).isoformat())
        runs.replace_item(key, existing, etag=existing["_etag"],
                          match_condition=MatchConditions.IfNotModified)   # lose the race safely
        return True

def handle(event: dict, deps) -> None:
    blob_url = event["data"]["url"]
    tenant, source_path = deps.tenant_and_path(blob_url)
    data = deps.blobs.download(blob_url)
    version_id = hashlib.sha256(data).hexdigest()
    doc_id = hashlib.sha256(f"{tenant}|{source_path}".encode()).hexdigest()[:24]
    key = parse_key(version_id)

    if not claim(deps.runs, tenant, key):
        return

    try:
        layout, figures = deps.parse(data, source_path)        # routes by format
        deps.artefacts.save(doc_id, version_id, layout, figures)
        report = deps.quality.check(layout, page_count=deps.page_count(data, source_path))
        if not report.passed:
            deps.quarantine(tenant, doc_id, version_id, report.reasons)
            deps.runs.upsert_item({"id": key, "tenantId": tenant, "state": "quarantined",
                                   "reasons": report.reasons, **report.metrics})
            return
        chunks = deps.chunker.chunk(layout, doc_id=doc_id, version_id=version_id, tenant=tenant)
        if not chunks:
            raise PermanentError("zero chunks produced")
        deps.indexer.upsert(chunks)                            # deterministic chunk ids
        deps.indexer.retire_previous_versions(doc_id, keep=version_id)
        deps.runs.upsert_item({"id": key, "tenantId": tenant, "state": "completed",
                               "chunkCount": len(chunks), **report.metrics})
    except PermanentError as e:
        deps.quarantine(tenant, doc_id, version_id, [str(e)])
        deps.runs.upsert_item({"id": key, "tenantId": tenant, "state": "quarantined", "reasons": [str(e)]})
    except Exception:
        # Release the claim, or every redelivery hits "in progress elsewhere" until the lease expires.
        deps.runs.upsert_item({"id": key, "tenantId": tenant, "state": "retrying", "leaseUntil": now()})
        raise
    # Transient errors propagate: the message is abandoned and redelivered,
    # and dead-letters after the queue's max delivery count.
```

Chunk IDs come from the chunker as a hash of `version_id`, the element's section path and its ordinal, so reprocessing the same version with the same chunker yields the same IDs and the index upsert is a no-op.

### 6. The worker host in C#: settle messages deliberately

```csharp
// dotnet add package Azure.Messaging.ServiceBus
using Azure.Messaging.ServiceBus;

public sealed class IngestWorker(ServiceBusClient bus, IIngestPipeline pipeline, ILogger<IngestWorker> log)
    : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await using var processor = bus.CreateProcessor("ingest", new ServiceBusProcessorOptions
        {
            AutoCompleteMessages = false,
            MaxConcurrentCalls = 4,                         // bounded by Document Intelligence throughput
            MaxAutoLockRenewalDuration = TimeSpan.FromMinutes(30),
        });

        processor.ProcessMessageAsync += async args =>
        {
            try
            {
                await pipeline.HandleAsync(args.Message.Body, args.CancellationToken);
                await args.CompleteMessageAsync(args.Message);
            }
            catch (PermanentIngestException ex)
            {
                log.LogWarning(ex, "Permanent failure for {MessageId}", args.Message.MessageId);
                await args.DeadLetterMessageAsync(args.Message, "permanent", ex.Message);
            }
            catch (TransientIngestException ex) when (ex.RetryAfter is { } wait)
            {
                await Task.Delay(wait, args.CancellationToken);   // honour Retry-After, then let it redeliver
                await args.AbandonMessageAsync(args.Message);
            }
            // Anything else: the lock expires or the processor abandons; after MaxDeliveryCount
            // Service Bus dead-letters the message with reason MaxDeliveryCountExceeded.
        };
        processor.ProcessErrorAsync += args =>
        {
            log.LogError(args.Exception, "Service Bus error on {Entity}", args.EntityPath);
            return Task.CompletedTask;
        };

        await processor.StartProcessingAsync(stoppingToken);
        await Task.Delay(Timeout.Infinite, stoppingToken).ContinueWith(_ => { });
        await processor.StopProcessingAsync();
    }
}
```

Permanent failures are dead-lettered immediately with a reason, so they don't burn retries; the quarantine record in the manifest carries the detail. Delaying inside the handler is crude; for long `Retry-After` values, scheduling a copy of the message for later and completing the original is cleaner, as shown in [Service Bus: settle deliberately, with real delayed retry](#messaging-failures/h-2-service-bus-settle-deliberately-with-real-delayed-retry).

### 7. Quality checks in Python

```python
import re
from collections import Counter
from dataclasses import dataclass, field

@dataclass
class QualityReport:
    passed: bool
    reasons: list[str] = field(default_factory=list)
    metrics: dict = field(default_factory=dict)

CID = re.compile(r"\(cid:\d+\)")

def check(layout: dict, page_count: int) -> QualityReport:
    content = layout.get("content", "")
    pages = layout.get("pages", [])
    paras = [p for p in layout.get("paragraphs", []) if p.get("role") not in ("pageHeader", "pageFooter", "pageNumber")]
    reasons, m = [], {}

    m["pagesParsed"] = len(pages)
    if len(pages) != page_count:
        reasons.append(f"parsed {len(pages)} of {page_count} pages")

    m["charsPerPage"] = round(len(content) / max(1, len(pages)))
    if m["charsPerPage"] < 200:
        reasons.append("very little text per page")

    words = [w for p in pages for w in p.get("words", [])]
    conf = [w.get("confidence", 1.0) for w in words]
    m["meanOcrConfidence"] = round(sum(conf) / len(conf), 3) if conf else None
    if conf and m["meanOcrConfidence"] < 0.85:
        reasons.append("low OCR confidence")

    bad = content.count("�") + len(CID.findall(content))
    m["garbageRatio"] = round(bad / max(1, len(content.split())), 4)
    if m["garbageRatio"] > 0.02:
        reasons.append("garbled characters")

    texts = [p["content"].strip() for p in paras if p.get("content")]
    joins = sum(1 for a, b in zip(texts, texts[1:]) if a and a[-1] not in ".:;?!)\"" and b[:1].islower())
    m["readingOrderScore"] = round(joins / max(1, len(texts) - 1), 3)
    if m["readingOrderScore"] > 0.15:
        reasons.append("possible interleaved columns")

    lines = Counter(l.strip() for l in content.splitlines() if 5 < len(l.strip()) < 120)
    m["repeatedLines"] = sum(1 for _, n in lines.items() if n >= max(3, 0.6 * len(pages)))

    m["tables"] = len(layout.get("tables", []))
    if m["tables"] == 0 and re.search(r"(?im)^#+\s*schedule\b", content):
        reasons.append("schedule heading but no tables found")

    return QualityReport(passed=not reasons, reasons=reasons, metrics=m)
```

Repeated lines aren't a failure on their own; the chunker strips them. They're recorded because a sudden rise for one tenant usually means a new document template the header detection doesn't recognise.

### 8. The `support-kb` skillset: Document Layout skill plus embeddings

```json
{
  "name": "support-kb-skillset",
  "description": "Shape only: property names follow the Document Layout skill page; check the current docs and the skill's GA status.",
  "skills": [
    {
      "@odata.type": "#Microsoft.Skills.Util.DocumentIntelligenceLayoutSkill",
      "name": "layout",
      "context": "/document",
      "outputMode": "oneToMany",
      "outputFormat": "markdown",
      "markdownHeaderDepth": "h3",
      "extractionOptions": ["locationMetadata"],
      "inputs": [ { "name": "file_data", "source": "/document/file_data" } ],
      "outputs": [ { "name": "markdown_document", "targetName": "sections" } ]
    },
    {
      "@odata.type": "#Microsoft.Skills.Text.AzureOpenAIEmbeddingSkill",
      "name": "embed",
      "context": "/document/sections/*",
      "resourceUri": "https://<aoai-resource>.openai.azure.com",
      "deploymentId": "<embedding-deployment>",
      "modelName": "text-embedding-3-large",
      "dimensions": 1024,
      "inputs": [ { "name": "text", "source": "/document/sections/*/content" } ],
      "outputs": [ { "name": "embedding", "targetName": "vector" } ]
    }
  ],
  "indexProjections": {
    "selectors": [
      {
        "targetIndexName": "support-kb",
        "parentKeyFieldName": "parent_id",
        "sourceContext": "/document/sections/*",
        "mappings": [
          { "name": "content", "source": "/document/sections/*/content" },
          { "name": "vector", "source": "/document/sections/*/vector" },
          { "name": "title", "source": "/document/metadata_storage_name" }
        ]
      }
    ],
    "parameters": { "projectionMode": "skipIndexingParentDocuments" }
  }
}
```

The indexer that runs this skillset authenticates to Blob Storage and Azure OpenAI with the search service's managed identity, needs `allowSkillsetToReadFileData` set so the skill receives `file_data`, and uses the storage account's soft delete for deletion detection. Check the current docs for the exact output names of the layout skill in Markdown mode, which have changed between preview API versions.

### Production checklist

- [ ] Upload only stores the file; parsing happens in event-driven workers behind a queue.
- [ ] Event Grid filters to the landing container, delivers to Service Bus, and has a dead-letter destination with an alert.
- [ ] Every document has a document ID, a content-hash version ID and a parse key; chunk IDs are deterministic.
- [ ] Workers claim parse keys in the manifest with conditional writes; duplicates are acknowledged and skipped.
- [ ] Raw analysis results and figure images are stored per version, so re-chunking and re-embedding never re-parse.
- [ ] PDFs and images go through Layout with Markdown output; DOCX, HTML and Markdown use native parsers; all emit the same normalised document.
- [ ] Tables are serialised by policy (summary plus raw, or row groups with repeated headers), with table ID, page and section path as metadata.
- [ ] Figures are filtered, described with a vision-capable deployment under strict structured output, labelled approximate and linked to the image.
- [ ] Quality checks run before chunking; zero chunks, low OCR confidence, garbled text and page-count mismatches quarantine the document.
- [ ] Transient failures retry with backoff honouring `Retry-After`; permanent failures quarantine immediately; dead letters have a replay tool.
- [ ] New versions index first, then retire old chunks; `BlobDeleted` and erasure requests remove chunks, artefacts and images, and are tested.
- [ ] Parser and pipeline versions are recorded; reprocessing is a backfill job with a rate limit, into a side-by-side index for breaking changes.
- [ ] A golden document set and the golden question set (recall@5) gate every parser or table-policy change.
- [ ] Any dependency on the Document Layout skill or Content Understanding preview features is checked against current GA status.

## War stories

> **War story:** *The 6,800 invisible invoices.* When the scanned PDFs were found, the instinct was to reprocess them all at once. **Pradyumna Kale** stopped it: 6,800 documents averaging 4 pages through Layout, with the workers' default concurrency, would have hit Document Intelligence's throughput limits within minutes and starved the live ingestion queue. The backfill ran as a separate job on its own queue at a fixed rate overnight, and the live queue kept priority. By Thursday morning of week 12 every scan was indexed, 212 pages had been quarantined for low OCR confidence, and Satish's team had a short list to check by hand. **Lesson:** reprocessing is production traffic. Give it its own queue, its own rate and a lower priority than live work.

> **War story:** *The table that was right on every page but one.* After the redesign, a customer's 90-page rate card still produced a wrong answer. Layout had parsed it correctly: the table spanned 14 pages, and Layout returned it as 14 tables, each starting with the header row repeated by the PDF author, except page 9, where the author hadn't repeated it. Row-wise serialisation gave page 9's rows the header from... nothing, so "Year 3: £13,230" became "£13,230" with no label. The fix was a stitching step: tables on consecutive pages with the same column count are merged when the next one has no header, and inherit the previous header. **Lesson:** layout analysis gives you structure per page. Documents have structure across pages, and some of it is your job.

> **War story:** *Tracked changes, indexed.* A customer uploaded a negotiated contract as DOCX. The parser read every run of text, including deleted text in tracked changes. The bot then answered a question about the payment term by quoting "60 days", which the parties had struck out in favour of "30 days". The deleted text was still in the file, just marked as a deletion. **Lesson:** decide explicitly how you handle tracked changes (DocuMind indexes the accepted text and flags documents that still contain unresolved revisions), and never index comments by default.

## Interview corner

**Q1. Why does naive PDF text extraction fail on tables and multi-column layouts?**

Because a PDF stores drawing instructions, not document structure. The content stream positions glyph runs at coordinates and draws lines; it has no concept of a paragraph, a column or a table cell, and its drawing order needn't match reading order. Extractors rebuild order with heuristics such as "sort by y, then x", which reads straight across two columns and flattens table cells into a list. Scans have no text operators at all. The fix is layout analysis with OCR, which detects regions, reading order and cell structure from the rendered page, plus quality checks to catch what still goes wrong. This is a [Tier 1](#rag-interview-tier1) favourite.

**Q2. How would you ingest tables so that RAG answers about specific cells are reliable?**

Preserve the cell structure first, with a layout model rather than text extraction. Then choose serialisation per table: for small tables, embed a generated summary for retrieval and send the raw Markdown or HTML table to the model for exact values; for large tables, serialise row groups with the headers repeated in each, so every chunk is self-describing; stitch tables that span pages. Keep table ID, page and section path as metadata, and validate on a golden set of hard tables. Follow-ups on chunking tables are in [Tier 2](#rag-interview-tier2).

**Q3. Document Intelligence or Content Understanding: how do you choose?**

Document Intelligence Layout is deterministic layout analysis and OCR: reading order, tables, figures, sections and bounding regions, priced per page, GA on v4.0. Content Understanding is GA from API `2025-11-01` and adds LLM-backed field extraction, classification and generation with confidence and grounding, using your own Foundry model deployments. I use Layout for bulk RAG ingestion, Content Understanding where generated or classified fields with confidence scores replace a hand-built extraction prompt, and a vision model for chart descriptions. Both remain supported.

**Q4. Design an ingestion pipeline for 50,000 PDFs that change over time.**

Uploads land in Blob Storage; Event Grid sends `BlobCreated` and `BlobDeleted` events to a Service Bus queue; workers on Container Apps, scaled by queue length, parse with Layout, describe figures, normalise, check quality, chunk, embed and upsert into AI Search. A Cosmos DB manifest records document, version (content hash), parse key and chunk IDs, which makes duplicate events harmless and reprocessing a backfill job. New versions index before old ones retire; deletions remove chunks and artefacts for GDPR. Transient errors retry with backoff; permanent ones quarantine; dead letters have a replay tool. Raw analysis results are stored so re-chunking never re-parses. Scale and cost trade-offs at 40 million chunks are [Tier 3](#rag-interview-tier3) material.

**Q5. How do you know your parser is working, without reading 50,000 documents?**

Per-document metrics: characters per page, OCR confidence, garbage ratio, a reading-order score, repeated-line detection, table counts, chunk yield and page-count match, with thresholds that quarantine failures. A golden set of hard documents with expected output for regression tests on every parser change. And a retrieval check: recall@5 on a golden question set before and after, because parsing that looks better but retrieves worse isn't better.

## Check your understanding

1. **Recall:** why did the Tier 2 price come out wrong even though the citation was valid?

<details><summary>Answer</summary>

The extractor emitted the table column by column, so the chunk's text was a stream of prices with no row labels. The model read it in a reasonable but wrong way, and the verifier could only confirm the quote was in the chunk, not that the chunk was right.

</details>

2. **What happens if** you keep only the chunks and throw away `layout.json`?

<details><summary>Answer</summary>

Every chunking or embedding change has to re-parse every document: paying Layout again and taking days instead of an hour. Storing the raw result makes re-chunking almost free.

</details>

3. **Which would you choose** for 6,000 born-digital Markdown support articles: Document Intelligence Layout, or a native Markdown parser?

<details><summary>Answer</summary>

A native Markdown parser, through an indexer with integrated vectorization if you like. The structure is already explicit, so Layout adds cost and nothing else.

</details>

4. **What happens if** the same `BlobCreated` event is delivered twice?

<details><summary>Answer</summary>

Nothing new. The version ID (a hash of the bytes) and the parse key are the same, so the second worker finds the parse key `completed` in the manifest and acknowledges the message. Deterministic chunk IDs mean that even a repeated upsert changes nothing.

</details>

5. **Which would you choose** for a 12-row pricing table with merged header cells: Markdown, HTML, row-wise text, or summary plus raw?

<details><summary>Answer</summary>

Summary plus raw HTML. Small enough to keep whole, merged cells rule out Markdown, the summary matches natural-language questions, and the raw HTML gives the model exact values to quote.

</details>

6. **What happens if** a chart's description is the only source for a warranty temperature limit?

<details><summary>Answer</summary>

The answer rests on an approximate reading that a vision model may have got wrong. Label it approximate, link the image, and find the number in a table or text before anyone relies on it commercially.

</details>

## Key takeaways

1. **Retrieval can't fix what ingestion broke.** A valid citation to a scrambled table is still a wrong answer.
2. **A PDF is drawing instructions.** Reading order, columns and tables must be detected, not extracted, and scans need OCR.
3. **Layout is the workhorse.** `prebuilt-layout` with Markdown output gives reading order, sections, tables, figures, roles and page coordinates. Keep the raw result.
4. **Content Understanding adds understanding at a price.** Use it for fields, classification and summaries with confidence, not for plain layout.
5. **Figures need words.** Filter, describe with a vision model under a strict schema, label as approximate, and link the image.
6. **Serialise tables on purpose.** Summary plus raw for small tables, row groups with repeated headers for large ones.
7. **Ingestion is an idempotent, event-driven pipeline** with a manifest, deterministic IDs, versioning, deletion, reprocessing and dead letters.
8. **Success means passing quality checks**, not "no exception". Zero chunks is always a failure.

## Sources

- Microsoft Learn: [Document Intelligence layout model](https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/prebuilt/layout) (Markdown output, tables, figures, sections, limits).
- Microsoft Learn: [What's new in Document Intelligence](https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/whats-new) (v4.0 `2024-11-30` GA, containers, end-of-support dates).
- Microsoft Learn: [What is Azure AI Content Understanding?](https://learn.microsoft.com/en-us/azure/ai-services/content-understanding/overview) and [prebuilt analyzers](https://learn.microsoft.com/en-us/azure/ai-services/content-understanding/concepts/prebuilt-analyzers).
- Microsoft Learn: [Document Layout skill](https://learn.microsoft.com/en-us/azure/search/cognitive-search-skill-document-intelligence-layout) (parameters, limits, 5-minute timeout).
- Microsoft Learn: [Content Understanding skill](https://learn.microsoft.com/en-us/azure/search/cognitive-search-skill-content-understanding).
- Microsoft Learn: [Azure AI Search service limits](https://learn.microsoft.com/en-us/azure/search/search-limits-quotas-capacity) (batch sizes, skills per skillset, blob indexer file sizes).
- Microsoft Learn: [Integrated vectorization in Azure AI Search](https://learn.microsoft.com/en-us/azure/search/vector-search-integrated-vectorization) and [index projections](https://learn.microsoft.com/en-us/azure/search/index-projections-concept-intro).
- Microsoft Learn: [Reacting to Blob Storage events with Event Grid](https://learn.microsoft.com/en-us/azure/storage/blobs/storage-blob-event-overview) and [Event Grid dead-letter and retry policies](https://learn.microsoft.com/en-us/azure/event-grid/manage-event-delivery).
- Microsoft Learn: [Service Bus dead-letter queues](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-dead-letter-queues).
- Microsoft Learn: [Scaling in Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/scale-app).
- Microsoft Learn: [Structured outputs](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/structured-outputs) and [Use the Responses API](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/responses).
- ISO 32000-2:2020, Document management — Portable document format — Part 2: PDF 2.0 (content streams and text operators), via the [PDF Association](https://pdfa.org/resource/iso-32000-pdf/).
- ECMA-376, [Office Open XML file formats](https://ecma-international.org/publications-and-standards/standards/ecma-376/) (DOCX structure, tracked changes).
