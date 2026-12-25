---
title: Chapter 4 · Data ingestion and layout-aware parsing
track: RAG and LLM Applications
date: 2026-12-02
summary: Why simple PDF text extraction mixed up DocuMind's pricing tables, joined two-column policies line by line, returned nothing for scanned invoices and lost every chart. The fix uses OCR, the Document Intelligence Layout model, Content Understanding, vision descriptions of figures, planned ways to write tables as text, and a safe-to-repeat pipeline from Blob to Event Grid to parser to chunker to index, with reprocessing, versions, dead letters and quality checks.
---

A customer checks an answer from DocuMind. The link opens the right contract, the quote is exact, and the price is £8,820 too high. After this chapter, you can turn messy PDFs, scans and tables into text that keeps its meaning. And you can stop a badly read file before a customer sees it.

## Learning objectives

After reading this page, you'll be able to:

- Explain why a PDF can lose columns, tables and charts.
- Choose a parser for each type of document.
- Keep table values tied to their headers.
- Build a loading pipeline that is safe to run again.

## In short

Search can only find what ingestion (loading documents) put into the index. The parser (the tool that reads files) may turn a pricing table into numbers with no row labels. Then no reranker, prompt or model can work out which price belongs to which year.

Many "the model made it up" incidents in document-heavy RAG start here, one step before anyone looks.

The main ideas of this chapter:

1. **A PDF is a drawing, not a document.** It tells a printer where to put each letter shape. It has no paragraphs, columns, tables or reading order. Simple text extraction guesses them, and guesses badly on the most important documents.
2. **Scans have no text at all.** They need **OCR** (optical character recognition). It turns pixels into words with positions and confidence scores.
3. **Layout analysis brings back structure.** This is the Azure AI Document Intelligence **Layout** model (`prebuilt-layout`, API v4.0 `2024-11-30`). It returns reading order, paragraphs with roles, sections, tables with cells and spans, figures, selection marks and page numbers. It also returns bounding regions (where each thing is on the page). It can output **Markdown** directly.
4. **Content Understanding is the newer option that uses a language model.** It is GA (generally available, API `2025-11-01`). It adds field extraction, classification and generation, with confidence and grounding. Document Intelligence is still supported. It is the cheaper, predictable main tool for layout.
5. **Charts need a vision model.** Layout finds figures. A model that can see images describes them as text. That text can be embedded and cited, clearly marked as coming from an image.
6. **You must decide how to write tables as text.** The choices are Markdown, HTML, row-by-row text, or "summary plus raw". Each fits different tables and questions.
7. **Ingestion is a pipeline, not a script.** The parts are Blob Storage, Event Grid, a queue, a Function or Container App, the parser, the chunker and the index. It also needs safe repeats, a manifest (a record of what happened), reprocessing, versions and dead letters (failed messages kept aside).
8. **Check what you parsed.** Cheap quality checks on each document catch empty scans, mixed columns and broken tables before they reach the index.

> 🔗 **Deep dive:** the Azure AI Playbook introduces these services in [Reading paper, Document Intelligence and Content Understanding](#azure-beyond-text/h-part-5-reading-paper-document-intelligence-and-content-understanding). The indexer (pull) version is in [Giving AI your data (RAG)](#azure-rag-search). The event plumbing (blob events, queues, dead letters) is taught fully in [Routing blob events to a queue](#sd-data-pipelines/h-routing-blob-events-to-a-queue) and [Dead-letter queues: the lost-property office](#messaging-failures/h-dead-letter-queues-the-lost-property-office). This chapter uses them for documents.

## Words you need

| Word | Simple meaning |
|---|---|
| Ingestion | Loading documents into the search system |
| Parser | The tool that reads a file and pulls out its content |
| OCR | Turning a picture of text into real text |
| Layout analysis | Finding headings, columns, tables and reading order on a page |
| Chunk | A small piece of a document that is stored for search |
| Serialisation | Writing a table or object as plain text |
| Vision model | A model that can read images |
| Pipeline | A chain of steps that run one after another |
| Idempotent | Safe to repeat. Doing it twice gives the same result. |
| Manifest | A record of each document and what happened to it |
| Dead letter | A message that failed and is kept aside to check |
| Quarantine | A holding area for documents that failed checks |
| Hash | A short fingerprint made from the file's content |
| Confidence | A score from 0 to 1 for how sure the tool is |

## The production AI failure

Stop at the first grey box in this story, before you read on. Which price would you take for Tier 2 in year 3?

### Month 3, Monday 09:40: the price that belonged to another year

The fixes from month 2 are working. Answers now cite chunk IDs, and the checker catches invented ones. Rekha has not seen an invented clause in three weeks.

So a test customer's buying lead complains: DocuMind quoted the wrong price for Tier 2 support in year 3 of a supplier contract. **Divya** assumes search picked the wrong chunk.

The email on her screen at 09:40 is short. "Your tool told our finance team that Tier 2 support in year 3 costs £22,050. Your own copy of the contract says £13,230. We nearly budgeted £8,820 too much. Which of your numbers should we trust?" Divya sends it to you with one line of her own: "Retrieval again?"

It is not. The citation is valid. The chunk is from the right contract, Schedule 2, "Support Charges". The quote is exact. The chunk says only this:

```plaintext
Support Charges Year 1 Year 2 Year 3 Tier 1 Tier 2 Tier 3 £8,400 £12,000
£21,000 £8,820 £12,600 £22,050 £9,261 £13,230 £23,153 All charges exclusive
of VAT and subject to clause 7.3
```

The model was asked for Tier 2 in year 3. It read the nine prices as three groups of three, one group per tier. So it took the third price of the second group: £22,050. That is a sensible reading of that text, and it is wrong.

The table had three tier rows and three year columns. The PDF text extractor wrote it out column by column. So the second group is really year 2 for all three tiers. The correct answer is £13,230.

The checker passed it, because the quote really was in the chunk. **Month 2 made citations honest. It could not make the source text correct.**

### The same week: three more ways the parser lied

You ask **Anjali** to take 500 random documents from the 50,000 PDFs. Her team compares the extracted text with the pages as shown on screen. It takes two days. She finds four types of failure:

**Two-column policies get mixed.** About a fifth of the policy documents have two columns. The extractor read straight across both columns, line by line. So the support bot's chunks looked like this:

```plaintext
Employees may carry over up to five days      Claims must be submitted within 30
of unused leave into the next holiday year    days of the expense being incurred,
with their manager's written approval.        with receipts attached.
```

This became "Employees may carry over up to five days Claims must be submitted within 30 of unused leave into the next holiday year days of the expense being incurred".

For two months, **Pankaj**'s agents got wrong answers. The answers mixed the leave policy with the expenses policy.

They learned to distrust the bot on "anything from the HR policies", but never reported why.

**Scanned invoices return nothing.** 6,800 of the 50,000 PDFs (illustrative) are scans: pictures of paper inside a PDF. The extractor returned empty text for most pages, and a few odd characters from stamps for the rest.

The chunker made zero chunks from empty text. The pipeline logged "success" and marked them as indexed. Search could not see them, and nothing said so.

**Charts are lost.** Product manuals have performance curves, temperature ranges and SLA uptime charts. The extractor kept the axis labels ("0", "20", "40", "°C") and the caption, and lost the chart itself. For "what's the maximum operating temperature at full load?", search found the caption, and the model correctly said it did not know. Before month 2's fixes, it guessed.

There was a fifth, smaller problem. Every page's repeated header and footer ("CONFIDENTIAL · Harbourline Services Ltd · Page 7 of 41") appeared inside chunks. This added noise to embeddings and to BM25 (keyword search) statistics.

```mermaid
timeline
  title Month 3, the parsing failures surface
  section Week 9
    Monday 09.40 : Wrong Tier 2 price reaches a customer, citation valid
    Tuesday : Divya escalates, you ask for a parsing audit
  section Week 10
    Monday to Tuesday : Anjali compares 500 parsed documents with rendered pages
    Wednesday : Pankaj confirms agents avoid HR policy answers
    Thursday : 6,800 scanned PDFs found with zero chunks
  section Week 11
    Monday : Parser redesign approved, reprocessing plan drafted
    Friday : First 2,000 documents reprocessed through the Layout model
```

*None of these failures raised an error. All of them were logged as successful loading.*

### What the audit found

Anjali's sample gives a rough picture of all the documents. The percentages are illustrative, but they shaped every later decision:

| What Anjali found (illustrative) | Documents out of 500 |
|---|---|
| No defect found | 252 |
| Table flattened or scrambled | 88 |
| Scanned, little or no text | 68 |
| Multi-column reading order wrong | 61 |
| Chart or diagram content lost | 47 |
| Headers and footers inside body text | 84 |

*Almost half of the sample (248 of 500) had at least one defect that changes answers. One document can have several defects, so the defect rows add up to more than 248. That is why this is a table, not a pie chart.*

The deeper findings:

- **One parser for every format.** Nikhil's first version used one Python PDF library for everything. It is good for born-digital (made on a computer, not scanned), single-column text, like the weekend demo. Nobody had asked it to read a scan.
- **No structure survived.** The parser made one block of text per page. Headings, tables, figures, captions and footers were all mixed together. So the chunker could not respect any boundary. This is [Chapter 5](#rag-chunking)'s problem, and it starts here.
- **No quality signal.** Nothing checked characters per page, OCR confidence, or whether a document made any chunks at all.
- **No manifest.** Nobody could answer "which parser version made the chunks for this contract?" or "which documents were never indexed?" without searching the whole index.
- **No way to reprocess.** The pipeline ran once on upload. Fixing the parser meant uploading 50,000 files again.

> **Mini-challenge:** suppose the first version had one check: "every document must produce at least one chunk". Which of the four failure types would it catch? Which would still reach customers?

<details><summary>Answer</summary>

It catches only the **scans**, and only those that produced nothing at all. A few stray characters from a stamp would still make a chunk. Mixed-up tables, mixed columns and lost charts all produce many normal-looking chunks.

The month-3 lesson: the dangerous failures are not empty, they are **wrong**. So checks must look at structure and sense, not only whether something exists.

</details>

### Why "use a better PDF library" is the wrong fix

The first idea is to try a different PDF library with a better table mode. It would help with some tables. It would not read a scan or describe a chart.

It would not tell you which documents it failed on. **Sunita**, in the review, asks: "Why can't we just read the PDFs properly?" The honest answer: "properly" means four different things for four kinds of page. The system must know which kind each page is.

The goal for month 3:

1. **Send each document, and each page, to the right parser.** Layout analysis for born-digital and scanned PDFs. Normal parsers for Word, HTML and Markdown. A vision model for figures.
2. **Keep the structure** in one middle format that the chunker can respect.
3. **Make ingestion a safe-to-repeat pipeline that you can watch**, with a manifest. Then any document can be reprocessed, versioned or removed, and failures are visible.
4. **Check quality first.** A document that fails basic checks goes to quarantine, not to the index.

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

*The month-3 goal: route by format, keep structure, check quality, and never index broken text without saying so.*

## Under the hood

Here you see what is really inside a PDF, and the tools that rebuild its structure. **OCR** means reading text from a picture of a page.

**Think of it like this:** cutting a printed table into single words and dropping them in a bag keeps every word. It loses which number belonged to which year.

> [!IMPORTANT]
> Check the parsed text before you index it. A valid citation can still point to text that lost its meaning.

### Why a PDF isn't a document: the content stream

A Word file knows it has a heading, three paragraphs and a table. A PDF does not. A PDF page is more like instructions for a drawing machine with a pen. Pick this font and size. Move to this point. Draw these letters. Move again, and draw a line.

**In plain English:** a PDF records where to put ink, not what the ink means. **You** see columns, tables and paragraphs. The file only knows "these letters, at these points". Any tool that takes text out must guess the structure.

Here is a simplified part of a page's **content stream** (the list of drawing commands inside the PDF):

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

Look at what is missing. Nothing says "this is column 1". Nothing says the line at y=520 is a table border, or which text is in which cell.

Nothing promises that the drawing order matches the reading order. Some PDF tools write the footer first, write table cells column by column, or draw each word separately.

Text extraction tools rebuild the order with simple rules, such as "sort by y, then by x, and join text that is close". That rule mixes two columns (both start at y=700). It also flattens tables, because cells are only text placed at points.

Other ways the content stream misleads a simple extractor:

- **Letter shapes are not always characters.** A font may draw shape number 37 without saying which Unicode character it is (the `ToUnicode` map is optional). Extractors then output nonsense or markers like `(cid:37)`. Joined letters such as "ﬁ" come out as one odd character.
- **Words can be split or spaced by position**, not by space characters. "Liab" and "ility" may be separate pieces with a small gap. The extractor must guess whether the gap is a space.
- **Hyphens are fixed in the text.** "termin-" at the end of one line and "ation" on the next.
- **Repeated headers, footers and page numbers** are ordinary text on every page.
- **A scan has no text commands at all.** The page is one image, drawn with one `Do` command. There is nothing to extract.

**A real example.** Why Schedule 2 came out column by column. The contract's writing tool drew the price table one **column** at a time (illustrative command order):

| Drawing order | String drawn | At (x, y) |
|---|---|---|
| 1–3 | `Tier 1`, `Tier 2`, `Tier 3` | x = 72, y = 610, 596, 582 |
| 4–6 | `£8,400`, `£12,000`, `£21,000` (Year 1) | x = 200, same three y values |
| 7–9 | `£8,820`, `£12,600`, `£22,050` (Year 2) | x = 300 |
| 10–12 | `£9,261`, `£13,230`, `£23,153` (Year 3) | x = 400 |

An extractor that joins text in **drawing order** produces exactly the mixed-up chunk from the incident. One that sorts by y, then x, would give correct rows here, but mixes the two-column policies. Neither rule knows which kind of document it has. So the fix is to detect the structure, not a smarter sort.

> **Boundary check:** text extraction is fine, and cheapest, for a simple born-digital PDF. That means one column and no tables, such as a report saved straight from Word. It stops working when the structure carries meaning: columns, tables, forms, figures or scans. And it never tells you that it failed.

**Edge cases and exceptions:**

- **Text drawn as shapes.** Some design tools turn text into shapes. The page looks born-digital, but has no text commands, so it behaves like a scan. The characters-per-page check catches it. Send it to OCR.
- **Hidden text.** White text on white, text under images or off the page is extracted as if visible. It can be old content, or a planned prompt-injection attack. Treat extracted text as untrusted data, and prefer layout output with reading order ([Ch 3 · Prompt injection in one page](#rag-context-engineering/h-prompt-injection-in-one-page)).
- **Rotated pages and right-to-left writing** completely break "sort by y, then x". Layout analysis handles both. Check the language support list for your writing systems.

> **Mini-challenge:** a supplier's PDFs extract perfectly in testing. Then a new batch from the same supplier comes out mixed up. Nothing in your code changed. What is the most likely cause?

<details><summary>Answer</summary>

The supplier changed how they **make** the PDFs: a new template, a new export tool, or "print to PDF" instead of "save as PDF". The pages look the same, but the content streams are not. So quality checks run on every document, not only when your own code changes.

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

*The same page, two paths. Simple extraction guesses structure from positions. Layout analysis detects it.*

> **Aha!** "Born-digital" does not promise good text. A PDF saved from Word usually has clean text. A PDF printed to file from a browser, or made by a scanner's "searchable PDF" mode, may have text in the wrong order. It may miss `ToUnicode` maps, or have a poor hidden OCR layer under the image. Always check the output, never just the file type.

### OCR: from pixels to words

**Optical character recognition (OCR)** turns a picture of text into text. Modern OCR uses deep learning in steps:

1. **Clean the image:** straighten it, remove noise, fix contrast. Phone photos and faxes need the most help.
2. **Find text areas and lines**, including rotated and curved text.
3. **Read the characters** in each line. A language model helps with unclear ones ("0" vs "O", "1" vs "l").
4. **Return words with positions and confidence:** each word gets an outline and a confidence score between 0 and 1.

**An everyday example:** a pharmacist reading a handwritten prescription. Most words are clear, but one is not. A good pharmacist knows **which one** and phones the doctor instead of guessing.

OCR's confidence per word is that "I'm not sure about this word" signal. But the pharmacist also knows medicine and can spot a silly dose.

OCR only knows which letters usually follow which. So "£13,230" misread as "£18,230" looks perfectly normal to it.

In Azure, OCR is in Document Intelligence's **Read** model. The **Layout** model uses it inside, so you do not call OCR separately for a scanned PDF. Two points matter for RAG:

- **Keep the confidence.** Flag a page whose average word confidence is low (faint stamps, handwriting, a copy of a fax). DocuMind saves the average and minimum per page in the manifest. It quarantines pages below a limit for review.
- **Mixed documents are common.** A signed contract is often 40 born-digital pages plus 2 scanned signature pages. Layout handles each page as it finds it. A PDF-library pipeline must detect this per page ("this page has almost no text commands, so run OCR").

**A real example.** One of the 6,800 scanned invoices through Layout, page by page (confidence figures illustrative):

| Page | What's on it | Mean word confidence | Lowest word | Outcome |
|---|---|---|---|---|
| 1 | Clean laser-printed invoice | 0.98 | 0.91 | Indexed |
| 2 | Line items, a coffee ring across one row | 0.93 | 0.41, the amount `£1,2?0` | Indexed, word flagged |
| 3 | Faxed delivery note with a rubber stamp | 0.71 | 0.22 | Page quarantined for review |

Page 2 passes on its average, but its weakest word is an amount. So DocuMind also saves the minimum. Any **number** with low confidence is marked in the chunk's metadata (extra details). Then the answer can say "this figure may be misread; see the scan".

> **Boundary check:** OCR turns pixels into words, not structure. It does not say which words form a table cell or a heading (layout analysis does that, next). Accuracy drops fast with poor images, and no score makes a copy of a fax readable.

**Edge cases and exceptions:**

- **Handwriting and signatures.** Handwritten notes in margins are often the most important words (a changed date, an initialled change). OCR may read them badly or skip them. Flag such pages for review instead of trusting the text.
- **Wrong language.** A Polish invoice read as if it were English loses its accent marks, so BM25 cannot match the words. Check the detected language against the languages the tenant expects.
- **Stamps over text.** A "PAID" stamp across a line gives confident nonsense words. A low minimum confidence on the page is the signal.

> **Mini-challenge:** a scanned page has average confidence 0.96 and minimum 0.30. Quarantine it, index it, or something else?

<details><summary>Answer</summary>

Something else: index it, but find **which** word scored 0.30. If it is a number, date or company name, mark the chunk as holding a low-confidence value. Show the image with any answer that quotes it.

If it is a mark in a footer, ignore it. An average alone would hide the one word that matters.

</details>

### Layout analysis: from words to structure

OCR gives words and positions. **Layout analysis** gives structure. It shows which words form a paragraph and which paragraphs are headings. It also finds tables, figures and the reading order.

(In plain English: it looks at the page as you do and labels it. This is a heading. These two blocks are columns. This grid is a table. This is a caption.) Document Intelligence's Layout model (`prebuilt-layout`, REST API v4.0 `2024-11-30`, GA since November 2024) returns:

| Element | What you get | Why RAG cares |
|---|---|---|
| Content | All the text in reading order, as plain text or Markdown | Columns read correctly; the chunker gets clean input |
| Paragraphs with roles | `title`, `sectionHeading`, `pageHeader`, `pageFooter`, `pageNumber`, `footnote` and others | Remove headers and footers; use headings as chunk edges and details |
| Sections | Levels of sections and the items inside each | Section paths ("Schedule 2 > Support Charges") as chunk details |
| Tables | Rows, columns, cells with `rowIndex`, `columnIndex`, row and column spans, header kinds, and bounding regions | Write tables as text on purpose instead of flattening them |
| Figures | Detected figures with captions and positions, downloadable as images | Send to a vision model; keep the image to show |
| Selection marks | Checkboxes as selected or unselected | Forms and surveys keep their answers |
| Bounding regions and spans | Page number plus outline for each item, and character positions in the content | Highlight the cited text on the page; jump to page 7 |

With `outputContentFormat=markdown`, the content returns as Markdown: headings as `#` lines, paragraphs, lists and tables. In v4.0, tables appear as **HTML** inside the Markdown, so merged cells survive. Selection marks appear as ☒ and ☐. This Markdown is the most useful output for RAG, because both your chunker and your model read it well.

Limits to know, at the time of writing:

- up to 2,000 pages for PDF and TIFF (2 on the free tier);
- files up to 500 MB on S0 (4 MB on F0);
- DOCX and HTML are billed as 3,000 characters per page unit;
- in `2024-11-30`, figure and table outlines do not include captions and footnotes;
- tables are not analysed for XLSX input.

Microsoft Learn now calls the service "Document Intelligence in Foundry Tools".

Analysis is a **long-running operation**: you send the file, then keep asking until it is done.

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

*Save the raw analysis result. Making chunks again later then costs nothing. Parsing again costs money and time.*

> **Watch out!** Do not delete the analysis JSON after chunking. DocuMind stores every result under `parsed/{docId}/{versionHash}/layout.json` in Blob Storage. In month 4, the chunker from Chapter 5 changed. Making 50,000 documents into chunks again took an hour and cost almost nothing, because nothing had to be parsed again.

**An everyday example:** a newspaper editor with a red pen marking a page before printing: "headline", "column one", "column two", "caption", "table, three rows". The editor knows the story, though.

Layout only sees shapes and looks. So a bold sentence inside a paragraph may be tagged as a heading, and a table with no borders may look like three paragraphs.

**A real example.** Schedule 2 through Layout. Instead of a stream of prices, the table comes back as cells (shortened):

| `rowIndex` | `columnIndex` | `kind` | `content` |
|---|---|---|---|
| 0 | 3 | `columnHeader` | Year 3 |
| 2 | 0 | `rowHeader` | Tier 2 |
| 2 | 3 | `content` | £13,230 |

"Tier 2, year 3" is now a simple lookup: row 2, column 3, £13,230. The drawing order no longer matters, because each cell's place on the page decides its row and column.

> **Boundary check:** Layout detects structure but does not understand it. It will not tell you that a table is a price list with a 5% yearly rise. It will not tell you that "Schedule 2" overrides clause 7, or that a footnote changes a cell. And it works page by page: structure that crosses pages is still partly your job.

**Edge cases and exceptions:**

- **Tables that cross pages** come back as one table per page. Join tables on following pages with the same number of columns. Copy the header down (the second war story shows what happens if you do not).
- **Tables with no borders** (aligned columns, no lines) are detected less reliably. The table check ("a Schedule heading but zero tables") catches the worst cases.
- **Footnotes and small raised marks.** A "¹" next to a price meaning "excluding VAT" may become a separate footnote paragraph. Keep footnotes in the same chunk as their table.

> **Mini-challenge:** Layout tags a repeated line, "Draft for discussion only", as `pageHeader` on every page of a contract. The chunker removes page headers. Is that safe?

<details><summary>Answer</summary>

Not here. Removing it loses the only sign that this is a **draft**, not the signed agreement. Remove headers from chunk **text** to reduce noise. But keep meaningful ones (draft, confidential, replaced) as document **metadata**, so search can leave drafts out and answers can warn.

</details>

### Content Understanding vs Document Intelligence

**Azure AI Content Understanding** is the newer service. Document Intelligence is a set of trained models that find layout and pull out fields the same way every time. Content Understanding instead uses generative models that you deploy in Foundry.

Its API `2025-11-01` is GA for production. The `2026-06-01-preview` API adds an agentic mode (the service plans its own steps), in-page classification, signature detection and document metadata.

Its main parts:

- **Analyzers**, ready-made (by industry and for RAG) or custom. The exact ready-made analyzer IDs were not confirmed for this chapter, so check the current docs for names.
- **Field methods**: you can *extract* a value that is in the content, or *classify* into a set of groups. You can also *generate* a value (a summary, a date in a standard form, a figure description).
- **Confidence and grounding**, turned on by `estimateFieldSourceAndConfidence`: each field has a score from 0 to 1 and the place it came from.
- **Output** as Markdown, or JSON that matches your field schema.
- **Your own models**: it uses your Foundry LLM and embedding deployments, so your quota, region and data rules apply.

The difference is "read" versus "read and understand". In plain English: Document Intelligence copies the page faithfully. Content Understanding also tells you what the page **says**, but needs a language model.

Layout tells you *where* the table is and what is in each cell. Content Understanding can also tell you *what it means* ("this is a pricing schedule; the yearly rise is 5%") and fill a schema from it.

| Dimension | Document Intelligence Layout | Content Understanding |
|---|---|---|
| Main job | Predictable layout: reading order, tables, figures, sections, OCR | Layout plus field extraction, classification and generation by a language model |
| Status | v4.0 `2024-11-30` GA; v2.1 support ends 2027-09-15, v3.0 ends 2029-03-30 | GA `2025-11-01`; newer features in `2026-06-01-preview` |
| Output | Markdown or text content, plus structured JSON items | Markdown, or schema JSON with confidence and grounding |
| Models | Microsoft's trained models | Your Foundry LLM and embedding deployments |
| Same result each time | Same input, same output | Generated fields can change; confidence helps sort them |
| Cost pattern | Per page | Per page plus LLM tokens for generated fields; check the current pricing |
| Containers | Layout and Read containers available | Check the current docs |
| Best fit | Large-volume RAG loading, tables, scans | Pulling fields from varied documents, figure and document summaries, classification |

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

*For loading many documents for RAG, Layout gives the best value. Content Understanding is worth its cost for pulling fields into a schema and for summaries.*

DocuMind's decision has three parts:

- **Layout for every PDF and image**, because it handles tables, columns and scans at a predictable cost per page.
- **Content Understanding for contract details** used by Divya's product (parties, start dates, renewal terms). Its confidence and grounding scores replace a hand-written extraction prompt.
- A **vision model for figures**, described next.

**An everyday example:** a typist and a legal assistant. The typist copies every page exactly, quickly, the same way every time. The assistant reads the contract and fills in a summary sheet: parties, start date, renewal terms, with a note on anything unclear.

A person who is unsure says so in words. Content Understanding gives a number from 0 to 1, and you decide which number means "ask a person".

**A real example.** Contract details for Divya's product, from one supplier agreement (fields and scores illustrative):

| Field | Method | Value | Confidence | Source | Action |
|---|---|---|---|---|---|
| Parties | Extract | DocuMind's customer and Harbourline Services Ltd | 0.97 | Page 1 | Accepted |
| Effective date | Extract, normalised | 2026-04-01 | 0.92 | Page 1 | Accepted |
| Renewal term | Generate | "Auto-renews for 12 months unless 90 days' notice" | 0.64 | Clause 14.2 | Sent to legal review |
| Contract type | Classify | Supply agreement | 0.95 | Whole document | Accepted |

The renewal term was **generated** from a clause with an exception. So its confidence is low and it goes to Rekha's review list. This sorting is the value: most fields pass straight through, and people look where the model was unsure.

> **Boundary check:** confidence helps you sort, but guarantees nothing. A 0.95 field can still be wrong. Generated fields can also differ between runs. So store the result once, with its model and analyzer version. Do not generate it again on demand and get a different answer next week.

**Edge cases and exceptions:**

- **Model changes change fields.** Content Understanding uses your Foundry deployments, so a model upgrade can change generated values. Treat it like a parser change: run the golden documents again before switching.
- **Region and quota.** It runs where your model deployments and quota are. A region without capacity for your model blocks the whole extraction path. Check availability before you design around it.

> **Mini-challenge:** Vikram asks why DocuMind does not run Content Understanding on all 50,000 PDFs "for consistency". Give two reasons.

<details><summary>Answer</summary>

Cost and predictability. Layout gives reading order and tables at a known price per page. Adding LLM tokens to every page adds nothing for documents that only need layout.

Also, bulk loading needs **same input, same output**. A rerun that slightly changes chunk text would change chunks and embeddings for no benefit. Use Content Understanding where its fields are worth the cost.

</details>

### Charts and figures: describing them with a vision model

Layout finds figures and returns their images. It does not tell you that a line chart shows the maximum operating temperature falling from 55 °C to 40 °C as load rises. In plain English: a chart's meaning is in the picture, so to search it you must turn it into words.

DocuMind sends each figure to a **vision-capable chat deployment** with a fixed prompt:

1. **Filter first.** Do not describe logos, signatures or decoration. Skip very small images. Use a cheap classification call (or Content Understanding's classify method) to keep only charts, diagrams and tables saved as images.
2. **Give context.** Send the image, its caption, and the paragraphs before and after it. A chart titled "Figure 4" means nothing without the text that mentions it.
3. **Ask for structure** with strict structured outputs from [Chapter 3](#rag-context-engineering). Ask for the chart type, the title, the axes with units and the series names. Ask for key points as rough values, and two or three sentences of main points.
4. **Mark where it came from.** The description becomes a chunk with `content_type: figure_description`, the page number and figure ID. It also has the text "Description generated from a chart image; values are approximate."
5. **Keep the image.** Save the PNG in Blob Storage, so the screen can show the chart next to any answer that cites it.

The cost is image tokens. Each image is cut into tiles and billed as input, as explained in [Image tokens: the tile calculator](#azure-tokens-cost/h-image-tokens-the-tile-calculator). DocuMind's manuals average 6 figures each (illustrative). Filtering out decoration halved the bill for this step.

> **Watch out!** Vision models read charts only roughly. They misread values between grid lines, mix up similar colours, and sometimes invent a data point. Never let a description be the only source for an important business number. The answer should say "approximately, read from Figure 4 on page 12" and link the image. Another choice is to search the page images directly (ColPali-style visual search), covered in [Chapter 11](#rag-multimodal-latency).

**An everyday example:** describing a chart to a colleague on the phone. You do not read every point. You say "temperature up the side, load along the bottom, a line falling from about 55 to about 40".

Your colleague can still ask "where does it cross 45?". The index can't call you back. The description is written once, during loading, so it must expect the questions.

That is why the prompt asks for axes, series and key points.

**A real example.** Figure 4 on page 12 of a device manual becomes this chunk:

```plaintext
Description generated from a chart image; values are
approximate. Figure 4, page 12: maximum operating
temperature against load. Line chart. X axis: load, 0 to
100 %. Y axis: temperature, degrees C. One series, max
operating temperature: about 55 C at 0 % load, about 48 C
at 50 %, about 40 C at 100 %. Takeaway: the limit falls
roughly linearly with load.
```

Now "what's the maximum operating temperature at full load?" finds the chunk. The answer says "approximately 40 °C, read from Figure 4 on page 12", with the image linked.

> **Boundary check:** a description makes a chart **findable**, not **exact**. If a chart number matters for business, the true source must be a table or text, and the answer must say the value is rough.

**Edge cases and exceptions:**

- **Tables pasted as images.** A screenshot of a spreadsheet is not a chart. Send it through Layout's table detection (OCR reads it), not a vision model description.
- **Figures with several panels.** "Figure 7 (a)–(d)" needs one description per panel. Otherwise a question about panel (c) gets an answer about (a).

> **Mini-challenge:** the vision step costs more than expected, and half of the "figures" are company logos on every page. Name two cheap fixes before changing the model.

<details><summary>Answer</summary>

Skip images below a size limit. Also remove duplicates by image hash (fingerprint), so the same logo on 40 pages is classified once and skipped everywhere. Both happen before you spend any image tokens. (Chapter 11's figure cache uses the same hash idea.)

</details>

### Word, HTML and Markdown: formats that already have structure

**In plain English:** these formats store headings, tables and lists as real structure. So you read the structure directly instead of guessing it from positions. The work changes from "recover the structure" to "decide what to leave out".

Not everything is a PDF, and other formats are easier, because the structure is in the file:

- **Word (DOCX)** is a zip of XML parts (Office Open XML). Paragraphs have style names (`Heading1`), tables and lists are real, and headers and footers are stored separately, so they do not dirty the body. There are two traps. The first is **tracked changes** (`w:ins` and `w:del` elements): decide whether you index the accepted text, and say so. The second is **comments**, which may hold private negotiation notes you should not index at all. Parse with `python-docx` or `DocumentFormat.OpenXml`, or send DOCX to Layout, which accepts it.
- **HTML** has structure but also extra page material: menus, cookie banners, footers and "related articles". Remove it, keep headings, lists and tables, and record the main URL. Parse with BeautifulSoup or a cleaning library in Python, or AngleSharp in .NET.
- **Markdown** is the easy case: headings are clear and front matter (details at the top) carries metadata. Use a Markdown library (Markdig in .NET), not regular expressions, so code blocks and tables are handled correctly.

Every parser produces the same **normalised document** (standard form): Markdown text plus a list of items. Each item has a type (heading, paragraph, table, figure description), and a section path. It also has a page number and position where known, and a character range.

This standard form is the agreement between parsing and chunking. The chunker never needs to know whether a heading came from a Word style, an HTML `h2` or a Layout `sectionHeading` role.

**An everyday example:** getting a recipe as a typed card instead of a photo of handwriting. Everything is readable; you only need to ignore the advert printed on the back.

But a Word file can carry **invisible** extras (deleted text, comments, hidden text) that a reader never sees but a parser reads by default.

> **Boundary check:** "structure in the file" is only as good as the author's habits. If every heading in a Word file is just bold text, there are no `Heading1` styles, and it becomes one flat section. Look for documents with no headings at all and send them to Layout, which finds headings by how they look.

**Edge cases and exceptions:**

- **Embedded objects.** A DOCX can contain a spreadsheet or a pasted picture of a table. The normal parser sees an object, not its content. Take out images and send them down the figure path.
- **HTML built by JavaScript.** A help page fetched without running its scripts may contain only a loading spinner. If HTML pages give almost no text, render them in a headless browser (one with no screen) when you collect them.

> **Mini-challenge:** Shweta asks whether comments in a negotiated DOCX can ever be indexed. What do you answer?

<details><summary>Answer</summary>

Not by default: comments often hold negotiation positions and personal remarks never meant for the final reader. If a tenant really wants them, index them as a separate content type, with their own access control and a clear label. Then an answer never shows a comment as contract text.

</details>

### Table serialisation: four strategies

**In plain English:** a table is a grid, but models read a line of text. You must decide how to "read the grid aloud" so every number keeps its row and column labels.

**An everyday example:** reading a train timetable to someone on the phone. "08:12, 08:42, 09:12" is useless. "The 08:12 from Leeds arrives in York at 08:37" works, because each time has its labels.

On the phone, you know which train your friend wants. During loading you do not know the question yet, so every row must explain itself.

A table has two dimensions, but an embedding model and a language model read one. **Serialisation** is how you turn the grid into text. Decide it per table type, not once for all. Take Schedule 2's price table:

| Support tier | Year 1 | Year 2 | Year 3 |
|---|---|---|---|
| Tier 1 | £8,400 | £8,820 | £9,261 |
| Tier 2 | £12,000 | £12,600 | £13,230 |
| Tier 3 | £21,000 | £22,050 | £23,153 |

**1. Markdown table.** Exactly what you see above. It is short, readable by models and people, and good for simple grids. It cannot show merged cells or headers with several rows. A large Markdown table split across chunks loses its header row.

**2. HTML table.** `<table>` with `<th>`, `rowspan` and `colspan`. Layout's Markdown output uses this for tables with merged cells. Models read it well. It costs more tokens than Markdown.

**3. Row-by-row text (linearisation).** Each row becomes a complete sentence with its headers repeated:

```plaintext
Schedule 2, Support Charges. Support tier: Tier 2. Year 1: £12,000. Year 2: £12,600. Year 3: £13,230. All charges exclusive of VAT, subject to clause 7.3.
```

Every row has its own labels, so one row can be a chunk. "Tier 2 year 3" then finds exactly the right row with the right labels. The cost: questions about the whole table ("which tier has the biggest increase?") need all rows retrieved together.

**4. Summary plus raw.** A short summary of the table is generated ("Annual support charges for three tiers over three years, with a 5% annual uplift, exclusive of VAT"). The summary is **embedded** for search.

The **raw** HTML or Markdown table is stored with it and **sent to the model** when answering. The summary matches normal questions well. The raw table gives the model exact values to quote.

This is DocuMind's default for tables under about 60 rows.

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

*DocuMind's table rule: small tables get a summary for search and the raw table for answering. Big tables become groups of rows.*

| Strategy | Retrieval of one fact | Whole-table questions | Merged cells | Tokens | Use for |
|---|---|---|---|---|---|
| Markdown | Fair | Good if the table fits one chunk | No | Low | Simple small grids |
| HTML | Fair | Good if it fits | Yes | Medium | Complex headers, merged cells |
| Row-wise text | Excellent | Poor unless rows are grouped | Removed on purpose | Medium | Large tables, price lists, specifications |
| Summary plus raw | Good for natural questions | Good | Yes, in the raw part | Higher at loading, normal at question time | Most contract and policy tables |

> **Interview tip:** if asked how to handle tables in RAG, do not say "convert them to Markdown". Say these things. The parser must keep the cell structure first (layout analysis, not text extraction). You choose serialisation per table, by size and complexity. Split large tables into row groups with the header repeated in each. And "embed a summary, answer from the raw table" separates search quality from answer accuracy.

> **Boundary check:** serialisation keeps what Layout found; it cannot repair a table that Layout misread. Row text and summaries also cost tokens during loading. A summary is generated text, so it can be wrong. The model must quote from the raw table, not the summary.

**Edge cases and exceptions:**

- **"Ditto" cells.** Empty cells that mean "same as above" become empty values in row text. Fill them down only when the table's rule is clear, and record that you did.
- **Units in the header.** "Price (£ thousands)" turns `12` into £12,000. Row text must repeat the **full** header, with units, or the model quotes £12.
- **Total rows.** A "Total" row written as a row looks like another tier. Mark it as a total in metadata, so "Tier 3 price" never finds it.

> **Mini-challenge:** people ask a 400-row parts price list things like "what's the year 2 price of `DM-PRO-4410`?". Which serialisation, and what else do you add?

<details><summary>Answer</summary>

Use row-by-row text in groups of about 10 rows, with headers repeated. The table is far over 60 rows and questions ask about single rows. Also pull each row's SKU (product code) into an identifier field, so BM25 can match `DM-PRO-4410` exactly ([Ch 7 · Extract identifiers at ingestion](#rag-hybrid-rerank/h-2-extract-identifiers-at-ingestion)).

Even better, if the price list exists as a spreadsheet, query it with a tool instead.

</details>

### The ingestion pipeline: event-driven, idempotent, replayable

The first version parsed a file inside the upload request. That works for ten files and fails badly for 50,000. Uploads time out, a parser failure loses the document, and you cannot reprocess.

The production design is an event-driven pipeline (each step starts when an event arrives). Every step expects **at-least-once delivery** (a message may arrive more than once), because that is what Azure's events give you.

**In plain English:** the upload only puts the file in storage. Everything else happens later, in small steps that can be retried. Each step is recorded in a log book (the manifest). So any document can be processed again, and any failure is visible.

**An everyday example:** a parcel sorting office. Parcels arrive at the door (the landing container). Each gets a tracking number (document and version IDs).

Belts carry them between stations (the queue). Damaged parcels go to a separate cage with a note saying why (quarantine and dead letters).

A parcel comes only once. But an event can arrive **twice**, so every station must recognise a parcel it already handled.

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

*Blob events go onto a queue. Workers parse, chunk, embed and index. The manifest records every step. Failures go somewhere you can see.*

Each part has a job:

- **Blob Storage (landing container).** Customers and connectors put files here, under a path with the tenant in it: `landing/{tenantId}/{sourceSystem}/{path}`. [Chapter 10](#rag-memory-security)'s security filtering later depends on this tenant ID.
- **Event Grid.** A system topic on the storage account sends `Microsoft.Storage.BlobCreated` and `Microsoft.Storage.BlobDeleted` events. A subscription filters by path prefix (the landing container) and sends them to a queue. Event Grid retries delivery. If set up, it writes undelivered events to a dead-letter blob container.
- **Service Bus queue.** The waiting line. It absorbs bursts (a customer uploads 8,000 contracts at once). It lets you slow work to Document Intelligence's limits. It has a dead-letter queue after a maximum number of deliveries. The pattern is taught in [Routing blob events to a queue](#sd-data-pipelines/h-routing-blob-events-to-a-queue).
- **Workers on Azure Container Apps** (or Azure Functions). KEDA adds or removes them by queue length. DocuMind chose Container Apps because Layout on 300-page contracts can take minutes, and figure descriptions add more. Long work suits containers better than a consumption-plan Function.
- **Parsers**: Layout for PDFs and images, normal parsers for DOCX, HTML and Markdown, and the vision step for figures.
- **Chunker and embedder.** Chapter 5 and Chapter 6 cover these. Here they are just steps that use the standard document.
- **Azure AI Search index.** Chunks are sent with the push API (upload or merge in batches of up to 1,000 documents).
- **Manifest in Azure Cosmos DB.** Keep one record per document version and per parse run. It says what happened, which parser version ran and how many chunks there are. It also has the quality scores and where it failed.

> **Why a Service Bus queue behind Event Grid, and not Event Grid alone?** Event Grid is right for the news "a file arrived". But it pushes at its own speed and gives up after 24 hours at most. When a customer uploads 8,000 contracts, Document Intelligence can't follow. The queue holds the work, and each worker takes the next file when it's free. **I'd change when** files are few and each one takes a second. [Duel in detail](#why-events/h-event-grid-or-service-bus)

#### Idempotency: the same event twice must do nothing new

Event Grid and Service Bus deliver **at least once**. A worker may crash after indexing but before finishing the message, so the message comes back. Or the page is slow, and a customer clicks "Upload" twice.

The pipeline must make repeats harmless. This is idempotency. The general pattern is in [Idempotent consumers: the inbox](#services-resilience/h-idempotent-consumers-the-inbox). For documents it looks like this:

- **Document ID** = a fixed hash of tenant plus source path. It means "this contract", across all versions.
- **Version ID** = the SHA-256 (a fingerprint) of the file's bytes. Uploading identical bytes gives the same version ID. An edited file gets a new one.
- **Parse key** = version ID plus parser name, parser version and a hash of the options. It means "this version, parsed this way."
- **Chunk ID** = a hash of version ID, item path and position number, shortened to a meaningless string like `C-7f3a91`. The same input always gives the same chunk IDs. This keeps [Chapter 3](#rag-context-engineering)'s citations stable after reprocessing, and makes repeated index writes harmless.

Before any work, the worker claims the parse key in the manifest with a conditional write (write only if nobody else did). If the key says `completed`, it confirms the message and stops. It may say `processing` with an expired lease (a time-limited claim from a crashed worker).

Then the worker takes over using an ETag (version tag) check, so two workers cannot both take it.

#### Versioning and deletion

When a new version arrives, the worker first indexes the new chunks. Then it removes or retires the old chunks, filtering on `doc_id` and `version_id`. Indexing first means the document never disappears from search.

Whether to delete old versions or keep them with `is_current: false` and start dates is a search design choice. Contracts and policies often need "what did the policy say in March?", which is [Chapter 5](#rag-chunking)'s month-4 problem.

`BlobDeleted` events delete the document's chunks, parsed files and figure images, and mark the manifest record as deleted. **Shweta** insisted that this path was tested end to end before going live. Under GDPR, an erasure request must remove personal data from the index and every copy, not only the landing container.

#### Reprocessing: the parser will change

Parsers improve, table rules change and new embedding models arrive. Reprocessing must be a normal task, not a big migration project:

- **Store raw results** (`layout.json`) so that new chunks and embeddings do not need new parsing.
- **Record parser and chunker versions** in the manifest, for each document version.
- **Backfill (redo old items) with a job**, not by uploading again. Ask the manifest for versions whose parse key uses an old parser, and queue them at a controlled speed.
- **For breaking changes, build a new index next to the old one** (`contracts-v3` beside `contracts-v2`). Compare on the golden set, then change the index name in the app's settings. Index aliases (nicknames) can make the switch in one step; check the current docs for their status.

#### Dead letters: failures you can see and replay

There are two kinds of failure, and they need different handling. The grouping is taught in [Transient vs permanent: the classification table](#messaging-failures/h-transient-vs-permanent-the-classification-table). Transient means it will probably work later. Permanent means it will not. For example, waiting never opens a PDF with a password. After five tries it's still locked, and you've lost five tries.

| Failure | Class | Handling |
|---|---|---|
| Document Intelligence 429 or 503, timeouts | Transient | Wait and retry, respecting `Retry-After`; give the message back so it is delivered again |
| Azure OpenAI 429 on embeddings | Transient | Wait and retry; run fewer workers at once |
| Password-protected or encrypted PDF | Permanent | Quarantine, record the reason, tell the tenant |
| Damaged file, unsupported format | Permanent | Quarantine, record the reason |
| More than 2,000 pages | Permanent for Layout | Split the PDF and send again, or quarantine |
| Quality checks failed | Permanent until reviewed | Quarantine for a person to review |
| Bug in the worker | Repeats on every retry | Dead-letter after the maximum deliveries; fix, then send again |

Permanent failures go straight to quarantine with a reason in the manifest, and waste no retries. Transient failures retry up to the queue's maximum delivery count, then go to dead letters. A small replay tool moves them back to the main queue after a fix.

A dashboard shows counts by tenant and reason. Then "6,800 scanned PDFs with zero chunks" is a number someone sees in hours, not months.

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

**A real example.** One contract, four events, in one afternoon (illustrative):

| Time | Event | Version ID | What the worker does | Index afterwards |
|---|---|---|---|---|
| 14:02 | `BlobCreated` for `msa.pdf` | `v-a1` | Claims, parses, checks, indexes 212 chunks | 212 chunks of `v-a1` |
| 14:02 | The same event, redelivered | `v-a1` | Parse key already `completed`: acknowledge and stop | Unchanged |
| 14:30 | `BlobCreated`, identical file re-uploaded | `v-a1` | Same hash, same parse key: acknowledge and stop | Unchanged |
| 16:10 | `BlobCreated`, edited file | `v-b7` | New version: indexes 214 chunks, then retires `v-a1` | 214 chunks of `v-b7` |

There were four events, one parse for each real change, and the contract never disappeared from search.

> **Boundary check:** idempotency makes repeats harmless. It does not keep events in **order**. Event Grid and Service Bus may deliver a later event before an earlier one. So decide "latest wins" from data you control (blob version or last-changed time), not from arrival order.

**Edge cases and exceptions:**

- **Delete arrives before create.** A user uploads a file and deletes it a minute later. The delete is processed first, then the create indexes a document that no longer exists. Before indexing, check that the blob still exists (and is the same version). If not, stop.
- **A claim left by a failed attempt.** A transient error may leave the claim in `processing` until it expires. Every redelivery meanwhile sees "in progress elsewhere", and the message goes to dead letters within minutes. The worker in implementation section 5 releases its claim when a transient error escapes.
- **Erasure versus backfill.** A reprocessing job that started before an erasure request can index the erased document again from an old queue message. Check the manifest's deleted flag at the start of every run ([Ch 10 · Forgetting: GDPR by design](#rag-memory-security/h-forgetting-gdpr-by-design)).

> **Mini-challenge:** a customer uploads the same 8,000 contracts twice in one morning by mistake. How many Layout calls does DocuMind pay for, and why?

<details><summary>Answer</summary>

About 8,000, not 16,000. Each file's version ID is the hash of its bytes, so the second upload gives the same parse keys. The worker confirms those messages without parsing. Only files that really differ are parsed again (for example one saved again with a new time inside the PDF).

</details>

The manifest itself is small. This is DocuMind's model in Cosmos DB, partitioned (split into groups) by tenant. Partition choices are in [Cosmos DB partitioning](#db-cosmos-partitioning):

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

*Document, version, parse run and chunk: enough to answer "what is indexed, from what, by which parser, and why not".*

### Integrated vectorization with the Document Layout skill

Azure AI Search, now called "Foundry IQ (Azure AI Search)", can do much of this pipeline for you, in the **pull** model. An **indexer** (a scheduled job) reads from a data source (Blob Storage, ADLS Gen2, SharePoint and others).

It runs a **skillset** (a list of processing steps) and writes into the index. With **integrated vectorization**, the skillset chunks and embeds. **Index projections** then write one search document for each chunk.

**In plain English:** you do not write your own workers. You describe the pipeline as settings, and the search service runs it on a schedule: read files, parse, chunk, embed, index.

**An everyday example:** a set meal versus cooking to order. The set meal is quick, the same every time and needs no cook of your own. But you cannot ask for changes.

And a restaurant tells you when something has run out. A skill that times out at 5 minutes still charges you, and the document just does not arrive.

The skill you need is the **Document Layout skill** (`Microsoft.Skills.Util.DocumentIntelligenceLayoutSkill`). It calls Document Intelligence v4.0 (`2024-11-30`) and returns either Markdown sections or chunked text:

- `outputMode`: `oneToMany`.
- `outputFormat`: `markdown` (the default) or `text`.
- `markdownHeaderDepth`: `h1` to `h6`, default `h6`. Markdown output is split into sections at headings down to this level.
- `extractionOptions`: `["images", "locationMetadata"]` also returns figure images and the page and outline positions.
- `chunkingProperties` (text mode only): `unit: characters`, `maximumLength` from 300 to 50,000, `overlapLength` less than half the maximum.

Be careful about its status. The skill was in preview in 2024 and 2025. Its Learn page no longer shows a preview banner. But no GA announcement was found when this chapter was written. So **treat its GA status as unconfirmed and check the current docs** before production depends on it.

Limits at the time of writing:

- 2,000 pages for PDF and TIFF;
- processing stops after **5 minutes and you are still charged**;
- free use covers 20 documents per indexer per day;
- it is not available in 21Vianet regions.

A newer Content Understanding skill also exists. Check its status and settings on Learn.

| Choose integrated vectorization when | Choose a custom push pipeline when |
|---|---|
| Documents are simple and all alike | You need your own table rules |
| You want change and delete detection without building it | You need figure descriptions from a vision model |
| A scheduled indexer's delay is acceptable | You need a manifest, quality checks and quarantine |
| The team is small and wants fewer parts | Routing by tenant, limits per tenant or your own IDs matter |
| Processing fits within the skill's time limits | Long documents exceed the skill's 5-minute limit |

DocuMind runs **both**. The `support-kb` index holds short Markdown and HTML support articles. It uses an indexer with integrated vectorization: it is simple, and change detection is free. The `contracts-v2` index uses the custom push pipeline above. Contracts need table rules, figure descriptions, fixed chunk IDs, a manifest and deletion that meets GDPR.

> **Boundary check:** the indexer gives you scheduling, change detection and delete detection for free, but only with the choices its skills support. When you need per-table serialisation, figure descriptions, quality checks or your own chunk IDs, the tool works against you.

**Edge cases and exceptions:**

- **Deletion needs a signal.** The indexer removes a document only if it can see the deletion, through a deletion-detection policy such as blob soft delete. Without it, a deleted article stays searchable forever.
- **Long documents near the limit.** A 300-page manual that takes a little over 5 minutes fails, is charged, and fails again on the next run. Split it before loading, or send long documents to the push pipeline.

> **Mini-challenge:** Pankaj's team edits a support article's Markdown directly. When does `support-kb` show the new text?

<details><summary>Answer</summary>

On the indexer's next scheduled run after the edit, when change detection sees the new last-changed time. Until then the old chunks answer. If the edit is urgent (a dangerous instruction), run the indexer now, or push the corrected chunks directly.

</details>

### Quality checks on parsed output

**In plain English:** before a parsed document goes into the index, measure a few cheap things: how much text, how sure the OCR was, how broken it looks. Stop the ones that look broken.

**An everyday example:** the quality check at the end of a bottle factory line. Nobody tastes every bottle, but every bottle is weighed and its cap checked. Underfilled ones are removed.

But a bottle is full or not. A parsed document can be completely "full" of smooth text in the wrong order. That is why there is a reading-order score.

The month-3 failures were silent. Quality checks make them visible. They run after parsing and before chunking, cost almost nothing, and catch most of what Anjali found:

| Check | Computed as | Catches | DocuMind threshold, illustrative |
|---|---|---|---|
| Text per page | Characters of content divided by number of pages | Scans with no OCR, pages that are only images | Under 200 characters on a page flags it |
| OCR confidence | Average and minimum word confidence per page | Faint scans, handwriting, faxes | Average under 0.85 quarantines the page |
| Garbage ratio | Share of replacement characters, `(cid:` markers, and non-words | Broken font maps, wrong encoding | Over 2% quarantines |
| Reading-order score | Share of paragraphs that end without punctuation and are followed by a lowercase start | Mixed columns, split sentences | Over 15% flags for review |
| Header and footer leakage | Lines repeated on most pages but not tagged as header or footer | Repeated headers inside body text | Any line repeated on over 60% of pages is removed |
| Table sanity | Tables found, cells per table, share of empty cells | Tables missed or broken apart | Documents with "Schedule" headings and zero tables are flagged |
| Language | Detected language vs the tenant's expected languages | Wrong OCR language, mixed sets | A mismatch is flagged |
| Chunk yield | Chunks produced per page | Documents that silently give zero chunks | Zero chunks is always a failure |
| Page count | Pages parsed vs pages in the file | Parsing that stopped early | Any mismatch fails |

Two more habits complete the picture:

- **A golden document set.** Sixty difficult documents (scans, two-column policies, merged-cell tables, charts), each with expected Markdown and tables checked by hand. Every parser or table-rule change runs on them. Measure table-cell accuracy and reading-order similarity (how many edits separate the output from the expected text).
- **A search check.** Use Rekha's contract golden set from Chapter 3 (150 questions in month 3, 240 by month 4). Measure recall@5 (was the right chunk in the top 5?) before and after a pipeline change. If parsing looks "better" but recall drops, it did not get better. Full evaluation pipelines are in the [LLMOps and AI Evaluation track](#llmops-story). For loading decisions, recall@5 and MRR on a small golden set are enough.

```mermaid
pie title Where DocuMind's ingestion cost goes per 1,000 pages after the redesign, illustrative
  "Document Intelligence Layout" : 52
  "Vision descriptions of figures" : 18
  "Content Understanding metadata fields" : 14
  "Embeddings" : 9
  "Compute, storage and messaging" : 7
```

*Layout is most of the cost. The two biggest savings were filtering out decorative figures, and keeping raw results so nothing is parsed twice.*

**A real example.** Three documents through the checks, with measures as the code in section 7 calculates them (illustrative):

| Document | Chars per page | Mean OCR confidence | Garbage ratio | Reading-order score | Result |
|---|---|---|---|---|---|
| Born-digital leave policy, old extractor | 2,900 | n/a | 0.001 | **0.31** | Quarantined: possible interleaved columns |
| Same policy through Layout | 2,850 | n/a | 0.001 | 0.04 | Passed |
| Faxed invoice | **140** | **0.71** | 0.012 | 0.08 | Quarantined: very little text, low OCR confidence |

The first row is month 3's silent failure made visible. The same document had given Pankaj's agents mixed answers for two months. Now it fails a check in milliseconds.

> **Boundary check:** quality checks catch documents that **look** broken. They cannot catch a table that parsed cleanly into the wrong cells, or a correct parse of the wrong document. The golden document set and the search check are for that.

**Edge cases and exceptions:**

- **Averages hide pages.** The sample code averages characters and OCR confidence over the whole document. So a 42-page contract with 2 scanned signature pages passes. If mixed documents are common, calculate values for each page, and flag pages, not only documents.
- **Pages that really are almost empty.** Cover pages, signature pages and "intentionally left blank" pages fail text-per-page checks. Flag a single sparse page; do not fail it.
- **Limits per tenant.** A tenant with mostly scanned delivery notes is always near the OCR limit. Set limits per document type, and watch the quarantine rate, not only the pass rate.

> **Mini-challenge:** one tenant's quarantine rate jumps from 1% to 30% overnight. Nothing in the pipeline changed. What do you check first?

<details><summary>Answer</summary>

Check which **check** is failing, and on which documents. Sometimes the jump is for only one tenant. That usually means a new document source or template. Examples are a new scanner, a new export tool, or a new header that detection does not know.

Before you change any limit, open three quarantined documents beside their parsed output.

</details>

## Boundaries, trade-offs and anti-patterns

This section says when the heavier parsing is worth it, and where it fails.

### When to use it

Parsing that understands layout, plus a managed loading pipeline, is worth it when:

- **Documents have tables, columns, forms or figures.** That means almost every company contract, policy, invoice, manual and report.
- **Any part of the documents is scanned.** Even 5% scans means 5% of your knowledge is invisible without OCR. For example, 68 of Anjali's 500 files were scans with little or no text, and no alarm rang.
- **Answers must cite pages or highlight text.** Positions and page numbers make "open page 7 with clause 11.4 highlighted" possible.
- **The documents change.** New versions, deletions and erasure requests need a safe-to-repeat pipeline with a manifest, not a one-off script.
- **You will change the parser, chunker or embedding model later.** You will. Saved raw results and a manifest make that an afternoon of work, not three months.

### When NOT to use it

**Vikram** likes simple rules. "Layout can read everything. So why don't we send everything through it?"

**Anjali** opens one of the support articles in Markdown. "Here, the headings are marked already. We'd pay for every page to learn what the file tells us for free."

- **Clean, born-digital, single-column text.** A set of Markdown articles or plain HTML does not need Layout. A normal parser is faster, cheaper and exact.
- **Structured data.** Do not turn a CSV, database table or price spreadsheet into text for vector search. Query it with SQL or a tool call (see [Chapter 9](#rag-tool-calling)). RAG over a spreadsheet is a common and expensive mistake.
- **Content Understanding for plain layout.** If you only need reading order and tables, Layout does that predictably and more cheaply. Use Content Understanding where generated fields, classification or confidence scores help.
- **Vision descriptions for every image.** Logos, signatures and decoration cost image tokens and add noise. Filter first.
- **A custom pipeline for a small, simple set.** Integrated vectorization with an indexer has fewer parts. Build your own only when you need what it adds.

### Hard boundaries and failure modes

**Manoj** reads the table with one question: which of these would wake me at night? It's the empty documents. "This one is logged as a success. How do I set an alarm on a success?"

"Count the chunks," says Anjali. "Zero is never a success."

| Boundary or failure | What happens | Mitigation |
|---|---|---|
| Layout page and size limits | 2,000 pages for PDF and TIFF; 500 MB on S0; 4 MB and 2 pages on F0 | Split very long PDFs; use S0 in production |
| Document Layout skill timeout | Processing over 5 minutes fails and is still charged | Use the push pipeline for long documents |
| Document Layout skill status | No preview banner, but GA unconfirmed | Check the current docs before depending on it |
| Throttling (limiting) | Document Intelligence and Azure OpenAI return 429 under load | Control speed with the queue, wait and retry using `Retry-After`, limit workers at once |
| Low OCR confidence | Faint scans, handwriting and stamps give wrong words | Keep confidence; quarantine weak pages; people review |
| Table structure errors | Merged cells, tables without borders and tables crossing pages can still be misread | Golden-set table checks; summary plus raw; row groups with repeated headers |
| Vision misreads charts | Rough or invented values | Label as approximate; link the image; never the only source for key numbers |
| At-least-once delivery | Repeated events cause repeated work or chunks | Parse keys, fixed chunk IDs, upserts |
| Silent empty documents | Zero chunks logged as success | Chunk-yield check; zero is always a failure |
| Gaps in deletion | Erased documents remain in parsed files or the index | `BlobDeleted` path deletes chunks, files and images; test it |
| Tracked changes and comments in DOCX | Rejected wording or negotiation notes indexed | Decide accepted or original text; never index comments by default |
| Event Grid delivery failure | Events lost after retries | Set up an Event Grid dead-letter container and alert on it |

Three bad patterns to name in design reviews:

1. **Parsing inside the upload request.** Timeouts, lost documents and no retries. Upload only stores the file; events do the rest.
2. **Deleting the parse result.** If you keep only chunks, every change to chunking or embedding pays for parsing again.
3. **"Success" means "no error".** A document with zero chunks, or chunks full of `(cid:` markers, has not succeeded. Define success with quality checks.

## Architecture decision matrix

These tables help you pick a parser, a host and a way to write tables as text.

### Parser by document type

Read the last row first, because it surprises people. For example, **Pankaj** has a price list in Excel and asks: "Which parser do I take?" The answer is none. A query reads the exact cell.

| Document type | First choice | Fallback or addition | Why |
|---|---|---|---|
| Born-digital PDF, simple text | Layout (one pipeline for all) or a PDF library | Layout if quality checks fail | Libraries are cheaper; Layout is consistent |
| PDF with tables or columns | Layout, Markdown output | Content Understanding for schema fields | Reading order and cell structure |
| Scanned PDF or image | Layout (OCR built in) | People review below the confidence limit | There is no text layer |
| Mixed digital and scanned pages | Layout | None needed | Handles each page as it finds it |
| DOCX | Open XML parser | Layout | The structure is already in the file |
| HTML | HTML parser with extra material removed | None | The structure is already in the file |
| Markdown | Markdown parser | None | Clear structure |
| Charts and diagrams | Vision model description | Visual search, Chapter 11 | The content is in the pixels |
| Spreadsheets and CSV | Do not make vectors; query with a tool | Summaries of sheets to help find them | Structured data |

### Document Intelligence vs Content Understanding vs a vision model

"The vision model can do nearly all of this," says **Divya**. "Why do we pay for three tools?"

Anjali points to the row "Same result each time". "Because tomorrow it may read the same page a little differently. Do you want a contract that changes overnight?"

| Need | Document Intelligence Layout | Content Understanding | Vision-capable LLM |
|---|---|---|---|
| Reading order, tables, sections | Yes, predictable | Yes | Rough |
| OCR for scans | Yes | Yes | Yes, but expensive per page |
| Pulling schema fields with confidence | Ready-made and custom models | Yes, with grounding | With structured outputs, no confidence |
| Generated summaries and classifications | No | Yes | Yes |
| Understanding charts | Finds and cuts out figures | Can generate descriptions; check the current docs | Yes |
| Same result each time | High | Lower for generated fields | Lowest |
| Usual role at DocuMind | All PDFs and images | Contract detail fields | Figure descriptions |

### Pipeline hosting

Ask first how long your longest document takes. For example, Layout can need minutes for a 300-page contract. A short support article is done quickly, so it can live almost anywhere.

| Option | Strengths | Weaknesses | Fits |
|---|---|---|---|
| Indexer with skillset | Built-in scheduling, change and delete detection, little code | Less control; skill limits; table and figure rules fixed by skills | `support-kb`, simple sets |
| Azure Functions with a Service Bus trigger | Easy event wiring, scales to zero | Run-time limits on some plans; long parses are awkward | Small documents, light parsing |
| Azure Container Apps with KEDA | Long work, any library, scales by queue length | More to run than Functions | `contracts-v2`, heavy parsing |
| Batch jobs, for example Container Apps jobs | Good for backfills and reprocessing | Not started by events by default | Reprocessing 50,000 documents |

### Table serialisation

Find your table in the first column. For example, Schedule 2 has three rows of prices and no merged cells, so it belongs in the first row.

| Table | Strategy | Embedded text | Sent to the model |
|---|---|---|---|
| Small, simple grid | Summary plus raw Markdown | Summary plus caption | Raw Markdown |
| Merged cells or multi-row headers | Summary plus raw HTML | Summary plus caption | Raw HTML |
| Large price list or specification | Row-wise text in row groups | Each row group with headers repeated | The retrieved row groups |
| Table crossing pages | Join by matching header rows, then as above | As above | As above |

## Python, C# and Azure implementation

The code parses a document, writes its tables and runs the loading workers. It also checks the quality of what came out.

You'll read DocuMind's contracts pipeline, shortened. The worker signs in to every service with a managed identity (no passwords). Its user-assigned identity has these roles:

- **Storage Blob Data Contributor** on the storage account;
- **Cognitive Services User** on Document Intelligence and Azure OpenAI;
- **Search Index Data Contributor** on `srch-documind-prod`;
- a Cosmos DB data-plane role (access to the data) on the manifest container;
- **Azure Service Bus Data Receiver** on the queue.

Role setup is in [Chapter 4 of the Security and Identity track](#sec-managed-identity).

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

The result is saved as `layout.json` before anything else happens. All later steps read from that file, not from the service.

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

Layout returns each table as cells with row and column numbers, spans and a `kind` (`columnHeader`, `rowHeader` or `content`). These functions build a grid and write it as text. While you read, look for one moment: where does a price get its year back?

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

For tables under 60 rows, one cheap model call with strict structured output writes a short summary, which is embedded. The `markdown` or `html` is stored with it in a field that can be returned but not searched, and sent to the model when answering.

For larger tables, `row_texts` are grouped into chunks of about 10 rows, each starting with the section path and headers.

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

The description becomes a chunk. Its text starts with "Description generated from a chart image; values are approximate." Its metadata holds `content_type: figure_description`, the page number, the figure ID and the Blob path of the PNG.

### 5. The idempotent worker: claim, parse, check, index

The worker handles one Service Bus message (an Event Grid `BlobCreated` event) at a time. The Cosmos DB manifest works as the lock. A parse key is claimed with a conditional create. A crashed worker's old claim is taken over after an ETag check.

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

The chunker makes chunk IDs from a hash of `version_id`, the section path and the position number. So reprocessing the same version with the same chunker gives the same IDs, and writing to the index again changes nothing.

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

Permanent failures go to dead letters at once, with a reason, so they waste no retries. The quarantine record in the manifest holds the details. Waiting inside the handler is a rough method.

For long `Retry-After` values, it is cleaner to schedule a copy of the message for later and complete the original. See [Service Bus: settle deliberately, with real delayed retry](#messaging-failures/h-2-service-bus-settle-deliberately-with-real-delayed-retry).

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

Repeated lines alone are not a failure, because the chunker removes them. They are recorded because a sudden rise for one tenant usually means a new document template that header detection does not know.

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

The indexer that runs this skillset signs in to Blob Storage and Azure OpenAI with the search service's managed identity. It needs `allowSkillsetToReadFileData` so the skill receives `file_data`. It uses the storage account's soft delete for delete detection.

Check the current docs for the exact output names of the layout skill in Markdown mode. They have changed between preview API versions.

### Production checklist

**Nikhil** reads the list and stops at the quality checks. "With this one point, we'd have seen the empty invoices in the first week." So if you have time for only one point, start there.

- [ ] Upload only stores the file. Workers behind a queue do the parsing, started by events.
- [ ] Event Grid filters to the landing container, sends to Service Bus, and has a dead-letter destination with an alert.
- [ ] Every document has a document ID, a content-hash version ID and a parse key. Chunk IDs are always the same for the same input.
- [ ] Workers claim parse keys in the manifest with conditional writes. Repeats are confirmed and skipped.
- [ ] Raw results and figure images are saved for each version, so new chunks and embeddings never need new parsing.
- [ ] PDFs and images go through Layout with Markdown output. DOCX, HTML and Markdown use normal parsers. All produce the same standard document.
- [ ] Tables are written as text by rule (summary plus raw, or row groups with repeated headers), with table ID, page and section path as metadata.
- [ ] Figures are filtered and described by a vision deployment with strict structured output, marked approximate and linked to the image.
- [ ] Quality checks run before chunking. Zero chunks, low OCR confidence, broken text and page-count mismatches quarantine the document.
- [ ] Transient failures wait and retry using `Retry-After`. Permanent failures quarantine at once. Dead letters have a replay tool.
- [ ] New versions are indexed first, then old chunks are retired. `BlobDeleted` and erasure requests remove chunks, files and images, and are tested.
- [ ] Parser and pipeline versions are recorded. Reprocessing is a backfill job with a speed limit, into a second index for breaking changes.
- [ ] A golden document set and the golden question set (recall@5) must pass for every parser or table-rule change.
- [ ] Any use of the Document Layout skill or Content Understanding preview features is checked against current GA status.

## War stories

These stories show trouble that only appears with real files.

> [!WARNING]
> Deleted text can still be inside a Word file with tracked changes. Decide how you handle it before you index anything.

> **War story:** *The 6,800 invisible invoices.* When the scanned PDFs were found, the first wish was to reprocess them all at once. **Manoj** stopped this. There were 6,800 documents, averaging 4 pages. With the workers' default settings, Layout would have hit Document Intelligence's limits within minutes and blocked the live loading queue. So the backfill ran as a separate job, on its own queue, at a fixed speed overnight. The live queue kept priority. By Thursday morning of week 12, every scan was indexed. 212 pages were quarantined for low OCR confidence, and Pankaj's team had a short list to check by hand. **Lesson:** reprocessing is real production load. Give it its own queue, its own speed and lower priority than live work.

> **War story:** *The table that was right on every page but one.* After the redesign, a customer's 90-page rate card still gave a wrong answer. Layout had parsed it correctly. The table covered 14 pages, and Layout returned 14 tables. Each started with the header row that the PDF author had repeated, except page 9, where the author had not. Row-by-row text gave page 9's rows no header, so "Year 3: £13,230" became "£13,230" with no label. The fix was a joining step. Tables on following pages with the same number of columns are merged when the next one has no header, and use the earlier header. **Lesson:** layout analysis gives structure per page. Documents have structure across pages, and some of it is your job.

> **War story:** *Tracked changes, indexed.* A customer uploaded a negotiated contract as DOCX. The parser read all the text, including deleted text in tracked changes. The bot then answered a payment-term question with "60 days". The parties had removed that in favour of "30 days". The deleted text was still in the file, only marked as deleted. **Lesson:** decide clearly how you handle tracked changes, and never index comments by default. DocuMind indexes the accepted text and flags documents with unresolved changes.

## Interview corner

These questions test if you know why loading documents is hard. Give an example with each answer.

**Q1. Why does naive PDF text extraction fail on tables and multi-column layouts?**

A PDF stores drawing instructions, not document structure. The content stream places letter shapes at points and draws lines. It knows nothing of paragraphs, columns or table cells, and its drawing order need not match reading order.

Extractors rebuild the order with rules such as "sort by y, then x". That reads straight across two columns and turns table cells into a list. Scans have no text commands at all.

The fix is layout analysis with OCR, which detects areas, reading order and cells from the page as shown. Add quality checks for what still goes wrong. This is a common [Tier 1](#rag-interview-tier1) question.

**Q2. How would you ingest tables so that RAG answers about specific cells are reliable?**

First keep the cell structure, with a layout model, not text extraction. Then choose serialisation per table:

- small tables: embed a generated summary for search, and send the raw Markdown or HTML table to the model for exact values;
- large tables: write row groups with headers repeated in each, so every chunk explains itself;
- join tables that cross pages.

Keep table ID, page and section path as metadata, and test on a golden set of hard tables. Follow-ups on chunking tables are in [Tier 2](#rag-interview-tier2).

**Q3. Document Intelligence or Content Understanding: how do you choose?**

Document Intelligence Layout is predictable layout analysis and OCR: reading order, tables, figures, sections and positions, priced per page, GA on v4.0. Content Understanding is GA from API `2025-11-01`. It adds field extraction, classification and generation by a language model, with confidence and grounding, using your own Foundry model deployments.

I use Layout for bulk RAG loading. I use Content Understanding where generated or classified fields with confidence scores replace a hand-written extraction prompt. I use a vision model for chart descriptions. Both services are still supported.

**Q4. Design an ingestion pipeline for 50,000 PDFs that change over time.**

Uploads land in Blob Storage. Event Grid sends `BlobCreated` and `BlobDeleted` events to a Service Bus queue. Workers on Container Apps, scaled by queue length, parse with Layout, describe figures, standardise, check quality, chunk, embed and write to AI Search.

A Cosmos DB manifest records document, version (content hash), parse key and chunk IDs. This makes repeated events harmless and makes reprocessing a backfill job. New versions are indexed before old ones retire.

Deletions remove chunks and files for GDPR. Transient errors wait and retry; permanent ones are quarantined; dead letters have a replay tool. Raw results are saved, so new chunks never need new parsing.

Size and cost choices at 40 million chunks are [Tier 3](#rag-interview-tier3) material.

**Q5. How do you know your parser is working, without reading 50,000 documents?**

Use measures for each document: characters per page, OCR confidence, garbage ratio, a reading-order score, repeated lines, table counts, chunk yield and page-count match. Set limits that quarantine failures. Keep a golden set of hard documents with expected output, and run it on every parser change.

Also check search: recall@5 on a golden question set before and after. Parsing that looks better but searches worse is not better.

## Check your understanding

1. **Recall:** why did the Tier 2 price come out wrong even though the citation was valid?

<details><summary>Answer</summary>

The extractor wrote the table column by column. So the chunk's text was a list of prices with no row labels. The model read it in a sensible but wrong way. The checker could only confirm that the quote was in the chunk, not that the chunk was right.

</details>

2. **What happens if** you keep only the chunks and throw away `layout.json`?

<details><summary>Answer</summary>

Every change to chunking or embedding must parse every document again. You pay for Layout again and wait days instead of an hour. Saving the raw result makes new chunks almost free.

</details>

3. **Which would you choose** for 6,000 born-digital Markdown support articles: Document Intelligence Layout, or a native Markdown parser?

<details><summary>Answer</summary>

A normal Markdown parser, through an indexer with integrated vectorization if you like. The structure is already clear, so Layout only adds cost.

</details>

4. **What happens if** the same `BlobCreated` event is delivered twice?

<details><summary>Answer</summary>

Nothing new happens. The version ID (a hash of the bytes) and parse key are the same. The second worker finds the key `completed` in the manifest and confirms the message. Fixed chunk IDs mean that even a repeated write changes nothing.

</details>

5. **Which would you choose** for a 12-row pricing table with merged header cells: Markdown, HTML, row-wise text, or summary plus raw?

<details><summary>Answer</summary>

Summary plus raw HTML. The table is small enough to keep whole, and merged cells rule out Markdown. The summary matches normal questions, and the raw HTML gives exact values to quote.

</details>

6. **What happens if** a chart's description is the only source for a warranty temperature limit?

<details><summary>Answer</summary>

The answer depends on a rough reading that a vision model may have got wrong. Label it approximate, link the image, and find the number in a table or text before anyone uses it for business.

</details>

## Key takeaways

1. **Search cannot fix what loading broke.** A valid citation to a mixed-up table is still a wrong answer.
2. **A PDF is drawing instructions.** Reading order, columns and tables must be detected, not just extracted, and scans need OCR.
3. **Layout is the main tool.** `prebuilt-layout` with Markdown output gives reading order, sections, tables, figures, roles and page positions. Keep the raw result.
4. **Content Understanding adds meaning at a price.** Use it for fields, classification and summaries with confidence, not for plain layout.
5. **Figures need words.** Filter them, describe them with a vision model under a strict schema, label them approximate, and link the image.
6. **Choose how to write tables.** Summary plus raw for small tables, row groups with repeated headers for large ones.
7. **Loading is a safe-to-repeat, event-driven pipeline** with a manifest, fixed IDs, versions, deletion, reprocessing and dead letters.
8. **Success means passing quality checks**, not "no error". Zero chunks is always a failure.

## Next steps

- [Chapter 5 · Chunking strategies and metadata enrichment](#rag-chunking)
- [Chapter 11 · Multimodal RAG, latency engineering and production resilience](#rag-multimodal-latency)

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
