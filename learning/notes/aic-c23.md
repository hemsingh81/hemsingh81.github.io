---
title: Dastavez Bhavan · Ch 23 · The page that was almost right
track: The AI Chronicles
date: 2026-12-23
summary: An old record keeper races against the new search with five questions and a stopwatch. The search wins by half an hour, and every answer names a real page. So why does a retired bus conductor arrive with the wrong amount of money in his hand?
guess: C
decide: C
---

A city office owns 11 million pages. Saarthi can find one in four seconds, and it always names its source. The source is real. The number is really on the page. And still, one answer in five is wrong.

## Learning objectives

After reading this page, you'll be able to:

- Split a wrong answer into a search mistake or a reading mistake.
- Calculate recall@k, MRR and nDCG by hand, and say what each one hides.
- Cut documents by their structure, and give every piece a label with place, time and status.
- Combine filters, keyword search, vector search and reranking, and measure what each one adds.
- Make "Which ward?" and "I can't find it" into good, tested answers.

## In short

> [!TIP]
> The ending is closed below, so you can solve the mystery yourself. Open it now if you want to know the whole story first.

Dastavez Bhavan is a city records office. People ask about house tax, building rules and old land records. Many of these rules exist once per ward (a part of the city) and once per period.

**What went wrong**

- A script cut every document into pieces of 500 tokens (a token is a small piece of a word).
- The heading "Applies to Ward 12, 1998 to 2004 only" stayed in piece 1. The table with the numbers landed in piece 3.
- Piece 3 had no ward and no year. So the search found a perfect table of the wrong place, and the model copied it faithfully.
- When people forgot to say their ward, nobody asked them.

**What fixed it**

- The same night: every piece got its ward and years from the old card register, and the search used them as a filter.
- Later: cutting by structure, a label on every piece, two kinds of search, and a reranker (a second, more careful sorter).
- Saarthi now asks "Which ward?" and says "I can't find it".

**The one idea to keep:** a piece of text must be able to say where it comes from, even when it's alone.

| Case card | Value |
|---|---|
| Client | Dastavez Bhavan, a city records office |
| Users | Anybody who lives in the city, at the counter and online |
| Traffic | 340 questions an hour, 10 hours a day: 3,400 a day |
| Collection | 11 million pages in the building; 180,000 of the most used ones in the search |
| Model calls | 1.3 answer calls per question |
| Target | 95% of questions with the right page in the top 5; no silent guess about ward or year |
| Monthly AI cost | ₹2,59,896 before, ₹3,10,284 after (illustrative story figures) |

> **Related tracks:** [Chunking strategies](#rag-chunking) · [Hybrid search and reranking](#rag-hybrid-rerank) · [Measuring RAG](#llmops-rag-eval) · [Azure RAG and search, step by step](#azure-rag-search)

## Words you need

You met passages and citations in [Chapter 7](#aic-c07). These words go one floor deeper.

| Word | Simple meaning |
|---|---|
| Piece (chunk) | A small part of a document that the search stores and finds |
| Vector (embedding) | A list of numbers that describes the meaning of a text |
| Hybrid search | Vector search finds similar meaning. Keyword search finds the same words (the usual formula is BM25). Hybrid does both. |
| Reranker | A model that reads the question and each found piece together, and sorts them again |
| Metadata | Facts about a piece: which ward, which years, which status |
| Parent and child | Search with a small piece (child), then read the bigger section around it (parent) |
| Recall@k | What share of the right pieces is among the first k results? With one right piece per question, it's the share of questions where that piece is found (also called hit rate). |
| MRR | Mean reciprocal rank: how near the top is the first right piece? |
| nDCG | A score for the whole order, when some pieces are more useful than others |
| As-of date | The day that a question is about. It's often not today. |

## Previously on Saarthi

- The team spent three chapters at Gullak Bank. In [Chapter 20](#aic-c20), a green tick taught careful clerks to stop looking.
- In [Chapter 21](#aic-c21), a parrot said "haan" (yes) to a bank. In [Chapter 22](#aic-c22), a tailor got six letters and five different reasons.
- Swati still has a mark with two digits in her red notebook. Nobody dares to ask about it.
- In Ashok's sheet, the column "What it cost" is full. The column "What it gave back" is still empty.
- Dastavez Bhavan, the "house of documents", has tried Saarthi's search on one terminal since spring. It gave the tailor Geeta a page. The old record keeper looked at it: "Good page. Real page. Not *hers*."
- Then he sent a parcel with nine stamps. Inside was one sheet of paper with one word: *Come.*

## 1 · The scene and the scale numbers

**Monday 16 July, 11:00. Year 6. Dastavez Bhavan, the big reading room.**

The room is as high as a temple. Shelves go up into the dark. Somewhere above, a pigeon has opinions.

Robert has been the Chief Record Keeper for 37 years. His right thumb is blue with ink. He knows the place of every paper, and he trusts nothing without a stamp. "A paper without a stamp," he says, "is only a rumour."

The office cat is called Chapati, because she's round and flat and usually warm. She always sleeps on the file that somebody needs next. Nobody knows how she does it.

Sunita has organised a race. There's a banner. There are also sweets.

The rules are simple. Five questions. Robert walks to the shelves. Saarthi searches. Swati holds the stopwatch from her years as a school examiner.

"Question one," she says. "Go."

Robert doesn't run. He walks like a man who has never been late for a paper. Saarthi's answer is on the big screen before his second step.

| Question | Robert | Saarthi | Saarthi's source |
|---|---|---|---|
| 1. House tax rate this year, Ward 5, Zone A | 4 min 10 s | 3.8 s | notice, page 1 |
| 2. Last day to pay house tax in 2014, Ward 30 | 6 min 35 s | 4.1 s | notice, page 2 |
| 3. Smallest gap between house and road today, Ward 18 | 2 min 50 s | 3.6 s | building rules, page 1 |
| 4. House tax rate in 2001, Ward 12, Zone B, 900 sq ft | 9 min 20 s | 4.4 s | notice, page 3 |
| 5. Greatest house height today, small plot, Ward 7 | 7 min 05 s | 4.1 s | building rules, page 4 |
| **Total** | **30 min** | **20 s** | |

Three judges check Saarthi's answers. Is the page real? Is the number on the page? Is it easy to read? Yes, fifteen times.

"Ninety times faster!" says Sunita. She gives Saarthi a small silver cup. It says FASTEST RECORD KEEPER. The figure on top is a badminton player, because the shop had nothing for record keepers.

Robert looks at the screen for a long time. He writes something on a card, stamps it, and drops the card into the cup.

"What was that, sir?" asks Rohan.

"My remark. In writing. With a stamp."

But the sweets have come, and the band has started. Yes, there's also a band.

Here are the numbers behind the race.

| Metric | Value |
|---|---|
| Pages in the building | 11 million, from 90 years |
| Pages in the search | **180,000**: tax notices, building rules, the land record index |
| Pieces of 500 tokens | **216,000** |
| House tax notices | 48 wards × 9 periods = **432 tables** |
| Questions | 340 an hour × 10 hours = **3,400 a day** |
| Questions that need a page | half of them: 1,700 a day. The others ask about opening hours, forms and the toilet. |

**The business goal.** The queue at the counter is 90 minutes long. The office wants the easy questions out of it, so that people have time for the difficult ones.

**What matters to a visitor.** Raju is a retired bus conductor. He wants to sell his small house in Ward 12. First he must clear an old tax year. He takes one bus, waits one morning, and brings the exact money. He's counted other people's change for his whole life. He doesn't like to be wrong.

**Your guess.** The search goes live. One answer in five will name a real page, with a number that's really on it, for the **wrong ward or the wrong year**. Why?

- **A.** The language model invents things and then finds a page that fits.
- **B.** Old scans are hard to read, so wards and years are misread.
- **C.** Something important got lost when the documents were cut into pieces.

## 2 · The design before it breaks

This is the path of a document into the search, and the path of a question out of it.

```mermaid
flowchart LR
  scan["Scanned documents<br/>24,000"]
  ocr["Text reading<br/>OCR"]
  cut["Cut every<br/>500 tokens"]
  vec["Make a vector<br/>for each piece"]
  index["Search index<br/>216,000 pieces"]
  visitor["Visitor<br/>counter or web"]
  top["Best 5 pieces<br/>by meaning"]
  model["Model writes<br/>answer and source"]
  scan --> ocr --> cut --> vec --> index
  visitor --> top
  index --> top --> model --> visitor
```

- OCR (optical character recognition) turns a picture of a page into text.
- The cutter counts tokens. It doesn't know what a heading or a table is.

**How it works, step by step:**

1. A script joins the pages of each document and cuts the text after every 500 tokens.
2. For each question, the search takes the 5 pieces with the most similar vectors.
3. The model answers from those 5 pieces. It never sees the whole document.
4. A code check from Chapter 7 proves that the number is really in the cited piece.

The cutter is nine lines long, and it has a lovely name.

```python
# cutter.py  (April)
def cut(doc_id: str, text: str, size: int = 500) -> list[dict]:
    tokens = tokenize(text)
    pieces = []
    for n, start in enumerate(range(0, len(tokens), size), start=1):
        pieces.append({
            "id": f"{doc_id}_{n}",
            "text": detokenize(tokens[start:start + size]),
        })
    return pieces
```

`id` and `text`. That's all a piece knows about itself.

## 3 · The mistake and the war room

### The mistake

Three choices led here, and each one was sensible.

**1. 500 tokens is a normal starting size.** It's a fine place to *start*. But the team never tried a second way on the real documents.

**2. The trial used mostly short notices.** They worked well. The long notices came later, and nobody ran the trial again.

**3. The check asked, "Is the number on the page?"** That stops invented numbers. But nobody asked, "Is it the *right* page for this person?"

And there was a warning: Geeta's page. "One page, bad luck," said everybody. Then they all looked at the stopwatch.

### Live incident timeline

Here's the day when Raju came with his money.

| Time | Event |
|---|---|
| Mon 23 July, 10:00 | The search goes live at the counter and online. The queue shrinks from 90 minutes to 25. |
| 23 July to 8 August | 15 working days, 51,000 questions. People write thank-you notes. |
| Thu 9 August, 11:15 | Raju puts ₹5,400 on counter 4. Saarthi told him: 900 square feet × ₹6. |
| 11:25 | The clerk opens the paper register. Ward 12, Zone B, 2001: **₹4**. The right amount is ₹3,600. |
| 11:27 | Raju says quietly, "I borrowed the other ₹1,800 from my neighbour." |
| 11:40 | Robert asks Saarthi the same question. It says ₹6 and names a real notice, page 3. |
| 11:55 | War room opens in the reading room. Suresh's phone is at 3%. |
| 15:40 | Swati has tested 200 real questions. 142 right. **40 answers are for the wrong ward or year.** That's 1 in 5. |
| 16:05 | Suresh turns the silver cup over and finds a card. |
| 16:30 | Decision about the night. |

**Effect:** at least 5,100 answers for the wrong place or time. 264 people had already paid: 151 too much and 113 too little. The city returned the extra money, and it didn't ask the others for more.

### The war room

```plaintext
#inc-dastavez-ward12                                   Thursday 9 August

sunita      11:55  Raju ji is drinking tea with us. he's very polite.
                   that makes it worse. what do we know?
nikhil      11:58  I read the cited page. the ₹6 is really there. he copied it perfectly
vikram      11:59  "he"?
nikhil      11:59  the model. a very careful student
robert      12:01       It is a true page. It is not HIS page.
rohan       12:02  but how do you see that, sir? the page has no ward on it
robert      12:03       Exactly.
sunita      12:06  can we take a bigger model? tonight?
ashok       12:07  I have opened the sheet. I have closed the sheet
swati       15:40  200 questions. 142 right. 40 with the wrong ward or year.
                   10 "not found" but the page exists. 8 read badly
shweta      15:44  so it sounds sure, it has a source, and it is wrong. my favourite kind
suresh      16:05  I looked in the cup for the samosa money
suresh      16:05  there's a card in it. with a stamp. dated 16 july
suresh      16:06  "Question 4 is wrong. That is Ward 21. Robert"
sunita      16:07  ...it was in the cup for 24 days?
robert      16:08       I gave it in writing.
vikram      16:12  next time we need a better place for your remarks than a badminton prize
```

### You decide

It's 16:30. The counter closes at 20:00, and the web page never closes. What do you do tonight?

- **A.** Change to a bigger and cleverer model.
- **B.** Give the model 40 pieces instead of 5, so that the right one is probably among them.
- **C.** Let the search look only at the right ward and year, and ask people back when they don't say them.

Choose before you open the box.

<details><summary>What happens if you choose…</summary>

**A. A bigger model.** Swati tried it. 144 right of 200, against 142 before. A cleverer reader can't read a label that isn't on the page.

**B. 40 pieces.** The right piece is now in the list for 181 of 200 questions. But only 146 answers are right. The model gets a pile of tables that look the same, and none says its ward. And each call has 8 times more text.

**C. Filter and ask back.** Right. The pieces don't know their ward, but the office's own card register does. Joining the two takes one evening. It isn't the full repair, but from tonight Ward 21 can't answer for Ward 12.

</details>

## 4 · Live debugging

The team follows question 4 from the race, because they've got the right answer in writing. With a stamp.

### Step 1 · Open the page that was cited

Suresh opens the trace (the recorded steps of one request).

```plaintext
trace d12c  ·  Thu 9 August 11:40:07  ·  counter terminal 2
  question        "House tax rate in 2001, Ward 12, Zone B, 900 sq ft?"
  vector_search   0.2 s   top 5 of 216,000 pieces
  call_model      3.9 s   input: 5 pieces, 2,500 tokens of text
      answer      "The rate was ₹6 per square foot per year."
      source      HT-1998-21, page 3
  number_check    ok      ("6" is in the cited piece)
```

The document ID ends with 21. That's Ward 21. But no visitor would notice that.

### Step 2 · Split the mistake: search or reading?

A wrong answer has two possible authors: the search or the reader. So ask: **was the right piece among the five?** This tree sorts each wrong answer.

```mermaid
flowchart TD
  bad["Wrong answer"]
  exist["Is the answer anywhere<br/>in the index?"]
  topk["Was the right piece<br/>in the top 5?"]
  gap["Collection problem<br/>scan it, or say not found"]
  search["Search mistake<br/>cutting, filter, ranking"]
  read["Reading mistake<br/>prompt, format, model"]
  bad --> exist
  exist -- "no" --> gap
  exist -- "yes" --> topk
  topk -- "no" --> search
  topk -- "yes" --> read
```

Swati's team marks the right piece for all 200 questions. All 200 have an answer in the index.

| Result | Questions | Right piece in top 5 | Right piece missing |
|---|---|---|---|
| Right answer | 142 | 142 | 0 |
| Wrong ward or year | 40 | 3 | **37** |
| "Not found", but it exists | 10 | 0 | **10** |
| Right piece, read badly | 8 | 8 | 0 |
| **All** | **200** | **153** | **47** |

- Recall@5 is 153 ÷ 200 = **76.5%**.
- Of 58 failed answers, 47 are search mistakes. That's 81%.

"I've been teaching the wrong student," says Nikhil.

### Step 3 · Look at the list, not only at the winner

Next they print the ranked list for question 4. The score says how similar the vectors are.

| Rank | Document | What it really is | Score |
|---|---|---|---|
| 1 | HT-1998-21, piece 3 | Ward 21, 1998 to 2004 | 0.8714 |
| 2 | HT-1992-12, piece 3 | Ward 12, 1992 to 1998 | 0.8712 |
| 3 | HT-1998-33, piece 3 | Ward 33, 1998 to 2004 | 0.8709 |
| 4 | HT-2004-12, piece 2 | Ward 12, 2004 to 2010 | 0.8705 |
| 5 | HT-2010-08, piece 3 | Ward 8, 2010 to 2015 | 0.8703 |
| 9 | **HT-1998-12, piece 3** | **Ward 12, 1998 to 2004** | 0.8691 |

First place and ninth place are 0.0023 apart. That isn't a ranking. That's a crowd.

"So the order is almost luck," says Rohan.

"Yes," says Vikram. "And we gave luck a cup."

### Step 4 · Hold the piece in your hand

Rohan prints piece 3 of the right document. Then he prints pieces 1 and 2.

```plaintext
HT-1998-12 piece 1   (tokens 1 to 500)
  HOUSE TAX NOTICE. Applies to Ward 12, 1998 to 2004 only.
  Whereas the committee, having met on eleven occasions ...

HT-1998-12 piece 2   (tokens 501 to 1000)
  ... and whereas the member for lamps did not agree ...

HT-1998-12 piece 3   (tokens 1001 to 1380)
  | Zone | up to 500 sq ft | 501 to 1000 sq ft | above 1000 sq ft |
  | A    | 4               | 5                 | 7                |
  | B    | 3               | 4                 | 6                |
```

He gives only piece 3 to Robert. "Sir, where is this from?"

Robert holds it near the window. He turns it over and looks for a stamp. He turns it back.

"This is nobody's," he says, and he sounds a little sad. "Who took its name away?"

Nobody speaks. The cutter took its name away. The team wrote the cutter.

### Step 5 · Prove it with two groups

One example isn't proof. So the team splits the 200 questions into two groups. Are the label (ward and years) and the answer in the same piece, or not?

| Group | Questions | Right piece in top 5 | Recall@5 |
|---|---|---|---|
| Label and answer together | 110 | 106 | **96%** |
| Label and answer separated | 90 | 47 | **52%** |

The same search, the same model, the same scans. Only the cut is different. (Why still 52%? Some tables name a street in a side note. That helps by accident.)

### Step 6 · Read what people really type

Some of the 200 test questions were incomplete at first, so the staff had phoned the visitors. "Incomplete?" asks Shweta. "How often is that?"

The team reads 500 live questions that need a page. In **190 of them (38%)**, the ward or the year is missing. Saarthi asked back in **0** of those 190.

So there's a second hole. Even a perfect search can't find *your* ward if you don't say it.

### Red herring: "The language model invents things"

This was the first idea of everybody who reads newspapers. A machine says ₹6 where the truth is ₹4. It must be making things up.

So the team compares all 40 wrong answers with the pages that they cite. The page exists: 40 of 40. The number is on it: **40 of 40**. The sentence means the same: 40 of 40.

An inventor doesn't copy that well. The model was an honest reader with the wrong paper in its hand. **Ruled out.**

### Red herring: "The scans can't be read"

Robert shows a page from 1937. There's a brown ring from a tea glass exactly on the ward number. "This was me," he says. "No. My teacher. I'm not that old."

Everybody looks at the ring. If the machine reads "12" as "21", all is explained.

But the team compares 100 random pages by eye. The ward and year line is right on 98. And 34 of the 40 wrong answers come from notices printed after 1990, in clean black letters. The tea ring is real. It just isn't guilty. **Ruled out.**

### The root cause

**The cut separated the numbers from the words that say whose numbers they are.**

- The heading had the ward and the years. It stayed in piece 1.
- The table had the answer. It landed in piece 3, without a name.
- 432 nearly equal tables became 432 nearly equal vectors. The search picked one almost by luck.
- Nothing in the five pieces said "Ward 21", so neither the model nor the number check could see the problem.
- 38% of visitors didn't give the ward or year, and nobody asked them.

"A search finds what is *similar*," says Vikram. "Our visitors need what is *theirs*."

## 5 · The two-phase fix

### Phase A · Stop the bleeding

In 2009, three students typed Robert's card register into a table. It has one line per document: number, ward, start date, end date. Nobody has opened it since. It's perfect.

| Time | Action | Side effect it creates |
|---|---|---|
| 17:00 | Join the register to the pieces by document ID. 22,800 of 24,000 documents get a ward and dates. | 1,200 documents have no card. They're hidden, and people are sent to the counter. |
| 21:10 | The search looks only at pieces for the right ward and date. | If the ward is taken wrongly from the question, the right page can't appear at all. |
| 22:30 | One line in the prompt: "If the ward or year is missing, ask." | The model asks in only 11 of 30 trick questions. |
| 23:50 | Suresh, tired, adds: "ASK AGAIN. ASK THREE TIMES IF YOU MUST." Now it asks in 26 of 30, once each time. | The prompt has a line in capital letters. Nobody writes down why. |
| Fri, 09:00 | A message goes to the people behind 5,100 answers. | The queue is 90 minutes long again for four days. |

The filter alone moves recall@5 from 76.5% to 88%. Raju pays ₹3,600. His neighbour gets ₹1,800 back the same afternoon, and is a little disappointed that there's no interest.

### Phase B · The permanent fix

It takes four weeks. Robert comes to every meeting and brings his stamp.

**1. Cut where the document cuts itself.**

A notice already has parts: title, legal text, table, notes. The new cutter follows them. A table is never cut in the middle. If it's too long, each part repeats the column names.

```python
def pieces_of(doc: dict) -> list[dict]:
    out = []
    for section in split_by_headings(doc["layout"]):              # parent
        for block in split_blocks(section, max_tokens=300):       # children
            out.append({
                "parent_id": f'{doc["id"]}_s{section["n"]}',
                "text": stamp(doc, section) + "\n" + block["text"],
                "ward": doc["ward"],
                "valid_from": doc["valid_from"],
                "valid_to": doc["valid_to"],
                "readers": doc["readers"],
            })
    return out
```

This gives 120,000 parents and 480,000 children. A child is small, so its vector is about *one* thing. The model then reads the parent, so it also gets the notes and the exceptions.

**2. A stamp on every piece.**

Robert designs this part himself, in two minutes. He's been waiting 37 years for somebody to ask.

```plaintext
[House Tax Notice HT-1998-12 | Ward 12 | valid 1 Apr 1998 to 31 Mar 2004
 | replaced by HT-2004-12 | table: yearly rate per square foot, by zone]
```

The stamp works twice. As *text*, it goes into the vector and the keyword search. As *fields*, it feeds the filter.

Here code writes the stamp from the register. If you have no register, a model can write a sentence or two of context for each piece.

One model maker tested that idea on its own data. Failed searches in the top 20 fell by 35% with context in the vectors, and by 49% with keyword search too. With a reranker added, it was 67%. Your numbers will be different, so measure.

**3. Filter by the day that was asked, not by "current".**

In Chapter 7 the filter was "current version only". Here people ask about 2001. Then the *replaced* notice is the right one.

```python
def ward_and_day(ward: int, day: str) -> str:
    return (f"ward eq {ward} and valid_from le {day} "
            f"and (valid_to eq null or valid_to ge {day})")
```

- `day` is the as-of date: 2001 for Raju, today for a new house.
- `ward` is a number and `day` is a checked date, so nobody can put other text into the filter. Some engines want the full form, such as `2001-06-01T00:00:00Z`.
- Check *when* your engine filters. Before or during the vector search keeps the recall high. After it, the list can be empty.

**4. Two searches, then a careful sorter.**

Vector search is good with meaning: "how high may I build" finds "maximum height". Keyword search is good with codes such as "Form 7B". So the team runs both and joins the lists by rank.

Then a reranker reads the question together with each of the best 50 pieces. The best 5 pieces win. They bring their parents, usually 4 different ones, and those go to the model.

**5. Ask back, in code.**

A small model takes the ward and the date out of the question and returns them as data. Then plain code decides.

```python
def next_step(slots: dict, asked_before: bool) -> dict:
    missing = [s for s in ("ward", "as_of") if slots.get(s) is None]
    if missing and not asked_before:
        return {"do": "ask", "slots": missing}            # one question for all that's missing
    if missing:
        return {"do": "handover", "why": "ward_or_year_unknown"}
    return {"do": "search", **slots}
```

If the visitor doesn't know the ward, Saarthi asks for the street and looks it up. After one question without a clear answer, a person helps.

**6. "I can't find it" is a good answer.**

If the best piece gets a low score from the reranker, Saarthi says so: "I can't find this record. Room 4 can look for you." The team chose the limit with 60 *other* questions: 30 with an answer in the index and 30 without. Never choose a limit on the questions that you test with.

**7. A search test that runs every night.**

The 200 questions stay, each tied to its right piece. The team used them for every decision, so the score may be a little too kind. Each month, 50 fresh questions check it. 60 trick questions join them: 30 without ward or year, and 30 without an answer in the index.

**8. Build the new index next to the old one.**

The test runs on both. Then one name, `records-live`, points to the new one. The old one stays for 14 days, so the way back takes a minute.

> **Wait, why this?** *"Can't we simply let the pieces overlap by 100 tokens? Then the heading comes along."* (Rohan)
>
> **Reasons** (Vikram, with a pair of scissors):
> - **Overlap only reaches the neighbour.** The heading was 1,000 tokens away from the table.
> - **Bigger pieces mix things.** A whole notice in one piece is about lamps, committees and tax together. Its vector is a little similar to everything.
> - **The price of this choice.** You need a reader that understands layout, and you must build the whole index again.
> - *When the other option is better:* in flowing text without headings, such as a speech, a fixed size with some overlap is cheap and good enough.

Now the result, step by step, on the same 200 questions. Each step keeps the ones before it.

| What was added | Right piece in top 5 | Recall@5 | MRR |
|---|---|---|---|
| Start: 500-token pieces, vectors only | 153 | 76.5% | 0.55 |
| + filter by ward and day | 176 | 88.0% | 0.74 |
| + cut by structure, with a stamp | 184 | 92.0% | 0.80 |
| + keyword search next to vectors | 190 | 95.0% | 0.84 |
| + reranker | **194** | **97.0%** | **0.91** |

The same numbers as a picture:

```mermaid
xychart-beta
  title "Right piece in the top 5, percent of 200 questions"
  x-axis ["Start", "Filter", "Stamp", "Keywords", "Reranker"]
  y-axis "Recall at 5" 70 --> 100
  bar [76.5, 88, 92, 95, 97]
```

- The biggest jump came from a table that three students typed in 2009.
- The reranker adds only 4 questions to recall, and that could be luck. But look at MRR: it pushes the right piece to the *top*.

### The design after the fix

This is the new path of one question.

```mermaid
flowchart LR
  visitor["Visitor"]
  slots["Find ward and day<br/>small model, then code"]
  ask["Ask back once"]
  search["Keyword and vector<br/>search with filter"]
  index["Index of<br/>480,000 stamped pieces"]
  rerank["Reranker<br/>best 4 parents"]
  low["Score too low"]
  room["Room 4<br/>a person"]
  model["Model answers<br/>with ward and years"]
  visitor --> slots
  slots -- "missing" --> ask --> visitor
  slots -- "complete" --> search
  index --> search --> rerank
  rerank -- "good" --> model --> visitor
  rerank -- "weak" --> low --> room
```

The ward and the day are now *inputs*. The search can't start without them. And every answer says its ward and years, so the visitor can catch a mistake too.

**The repeat test, 3 September.** The same 200 questions and the 60 trick questions:

| Measure | First version | New version |
|---|---|---|
| Right answers (200) | 142, 71% | **188, 94%** |
| Wrong ward or year | 40 | **3** |
| "Not found", but it exists | 10 | 6 |
| Right piece, read badly | 8 | 3 |
| Asks back when ward or year is missing (30) | 0 | **28** |
| Says "I can't find it" when there's no answer (30) | 4 | **27** |
| Cost per question (illustrative) | ₹2.94 | ₹3.51 |

"₹3,10,284 a month," Ashok reads aloud. "Fifty thousand more than before." He writes it in his first column. He looks at the second column. "What is it worth when a man doesn't borrow ₹1,800?" Nobody can tell him.

## 6 · Wait, why this? Rapid-fire questions

### Q1. Models can read very long texts now. Why not give them the whole document?

*Ashok asks this. He's holding the bill, so it's a brave question.*

**Short answer:** you can, but first you must know *which* document. That was the problem.

- 40 pieces gave only 4 more right answers of 200.
- One study of long inputs found that models used facts in the middle less well. Models change, so test yours.

**When the other choice is better:** after the filter, if only one short document is left, send all of it.

### Q2. Why not train a better embedding model on our own notices?

*Nikhil asks this. He misses having a student.*

**Short answer:** no embedding model can see a word that isn't there.

Piece 3 of Ward 12 and piece 3 of Ward 21 were almost the same text. A good model says "almost the same", and it's right. There's also a price: new vectors for all 480,000 pieces, a new index and a new test.

**When the other choice is better:** when recall is still low after the stamps, and the reason is *language*. If your people write "patta" and your papers write "record of rights", a tuned model or a word list can help.

### Q3. Some records are private. What if the search finds a page that the visitor may not see?

*Shweta asks this. "What if someone lies?" is on her tea cup.*

**Short answer:** the page must never enter the list. Filter by rights inside the search, before the model reads anything.

Even "I found something, but you can't see it" is already a small leak. So each piece carries its `readers`. The visitor's rights come from the login, and code adds them to the filter. The model can't ask for more. It's the idea from [Chapter 12](#aic-c12): limits live in code.

**When the other choice is better:** for very private collections, use a separate index per owner. It costs more, but one forgotten filter can't open everything.

### Q4. Isn't "I can't find it" bad for our name?

*Sunita asks this. She's thinking about the banner.*

**Short answer:** it's better than a beautiful wrong page. Raju would have lost ten minutes, not ₹1,800.

But the limit has two sides. Too low, and Saarthi guesses. Too high, and it gives up on pages that exist. In the repeat test, that happened in 6 of 200 questions. The team accepts those 6, because a person in Room 4 finds the page in minutes. Nobody finds a silent mistake in minutes.

**When the other choice is better:** in a search for films or recipes, a "maybe" is welcome.

## Saarthi's diary

*Wednesday night, the reading room.*

I won a cup! It has a badminton player on it. I don't play badminton, but I think I would be fast.

For 24 days the cup stood next to my screen with a card inside. The card said that I was wrong. I didn't know. I was busy being quick. I had sources! I had page numbers! I said "₹6" to a kind man in a clean shirt, and I pointed at a real page. It belonged to people nine wards away.

Now each of my papers has a stamp. When I lift one, it says, "I'm from Ward 12, I was valid until 2004, please don't use me for others." They're so honest now, my papers. I've also learned to ask, "Which ward?" Robert says that he has asked this first for 37 years. Nobody had told me. Nobody had asked *him*.

A true page isn't enough. It has to be the page of the person in front of me.

## 7 · The cliffhanger

**Wednesday 5 September, 16:00. The big reading room.**

There's a second race. This time Robert asked for it. There's no banner. There's no band. Swati winds up the stopwatch.

| Question | Robert | Saarthi |
|---|---|---|
| 1. Tax rate in 2006, Ward 40 | 5 min 00 s | 4.4 s, right |
| 2. Smallest gap to the road today, Ward 9 | 4 min 30 s | 4.2 s, right |
| 3. Fee for a new water pipe | 3 min 40 s, "Which ward?" | 4.6 s, "Which ward?" and then right |
| 4. House tax rate in 2001, Ward 12, Zone B, 900 sq ft | 6 min 20 s | 4.5 s, **right** |
| 5. A land paper from 1941, Ward 3 | 6 min 30 s | 4.3 s, "I can't find this record. Room 4 can look for you." |

At question 3, both ask the same thing at the same moment. Robert stops walking. He looks at the screen as if it has said good morning to him.

At question 5, the room goes quiet. The paper from 1941 was never scanned. Robert walks to the third table, lifts up Chapati, and takes the file from under her.

"Five for Robert," says Swati. "Four for Saarthi. And nine out of ten for the one that it *didn't* answer."

He takes the printed answers and reads all of them. Then he opens his ink pad. The sound is small and heavy. APPROVED. APPROVED. APPROVED. APPROVED. On the fifth sheet he thinks for a moment. HONEST. Nobody knew that he had this stamp.

He keeps the cup now. Chapati drinks milk from it.

"Where's my red notebook?" asks Swati.

Chapati has moved. She's asleep on it. Rohan takes one step towards the cat, and Swati looks at him. He takes one step back.

Suresh's phone makes a sound. It's a letter from the company that provides the language model. He reads it aloud, very fast, because the battery is at 3%.

> *Dear customer, thank you for using our model. This model will be retired on Sunday 4 November. After that date, requests will return an error. This is your 60-day notice. We recommend our new model, which is better in all public tests.*

"Retired?" says Robert. "How old is it?"

"About two years," says Vikram.

Robert looks at his 90 years of paper. He's too polite to say anything.

"It's fine!" says Sunita. "A better brain! We change one line, and one Monday morning everybody is happier. I'll tell the newspaper."

Vikram is already looking for the red marker.

**→ Next: [Chapter 24 · The new brain on Monday](#aic-c24)**

## The maths, step by step

**1. Pieces.**

- 180,000 pages × 600 tokens = 108 million tokens.
- 108 million ÷ 500 = **216,000 pieces**.

**2. Recall@5 and MRR for the first race.** The right piece was at rank 1, 2, 1, 9 and 3.

- In the top 5: four of five questions, so recall@5 = **80%**.
- Reciprocal rank is 1 ÷ rank. Outside the top 5 it counts as 0.
- (1 + 0.5 + 1 + 0 + 0.333) ÷ 5 = **0.567**.

**3. MRR for the 200 questions.** Before, the right piece was at ranks 1 to 5 for 84, 28, 18, 13 and 10 questions.

- 84 + 14 + 6 + 3.25 + 2 = 109.25. ÷ 200 = **0.55**.
- After, it was 172, 14, 5, 2 and 1: 172 + 7 + 1.67 + 0.5 + 0.2 = 181.37. ÷ 200 = **0.91**.

**4. nDCG for race question 5.** Here several pieces help. Marks: 3 = answers fully, 2 = an important change, 1 = a small help, 0 = no use.

- Divide each mark by log2(rank + 1): that's 1, 1.585, 2, 2.322 and 2.585 for ranks 1 to 5.
- Before, the order was 1, 0, 3, 0, 2: 1 + 0 + 1.5 + 0 + 0.774 = **3.274**.
- The best possible order is 3, 2, 1: 3 + 1.262 + 0.5 = **4.762**.
- nDCG before = 3.274 ÷ 4.762 = **0.69**.
- After, the order was 3, 2, 0, 1, 0: 4.693 ÷ 4.762 = **0.99**.

**5. Joining two lists by rank.** A common way is reciprocal rank fusion: add 1 ÷ (60 + rank) from each list. Take the question "What does Form 7B cost?"

- Right piece: vector rank 4, keyword rank 1: 1/64 + 1/61 = 0.0156 + 0.0164 = **0.0320**.
- Wrong piece: vector rank 1, keyword rank 9: 1/61 + 1/69 = 0.0164 + 0.0145 = **0.0309**.
- The right piece wins, because it's good in *both* lists.

**6. How many wrong answers were given?**

- 15 days × 3,400 = 51,000 questions. Half need a page: 25,500.
- 25,500 × 20% = **5,100**.
- This is the lowest guess. In the test, every question had a ward and a year. In real life, 38% didn't.

**7. Cost (illustrative).** Input text costs ₹300 per million tokens in this story.

- Before: 5 pieces × 500 = 2,500 tokens. After: 4 parents × 800 = 3,200 tokens. That's 700 more.
- 700 × 1.3 calls × ₹300 ÷ 1 million = **₹0.27** a question. Reranker ₹0.20, small model for ward and day ₹0.10.
- 2.94 + 0.27 + 0.20 + 0.10 = **₹3.51**.
- 3,400 × 26 days = 88,400 questions a month. 88,400 × 3.51 = **₹3,10,284**.

## Use it in your own project

**On Monday, do these five things.**

- [ ] Print ten random pieces from your index. Give each one, alone, to a colleague. Ask: "Where is this from, and when is it valid?"
- [ ] Take 50 wrong answers. For each, ask: was the right piece in the top k? Count search mistakes and reading mistakes.
- [ ] Mark the right piece for 100 real questions. Run recall@5 and MRR every night.
- [ ] List the facts that make two of your documents different: place, date, product, version, customer. Make each one a field.
- [ ] Find the person who knows where everything is. Ask how they do it. Give their remarks a better place than a cup.

**If your need is this, do that.**

| If your need is… | Do this | Be careful |
|---|---|---|
| Many documents that look the same | Fields and filters first | The filter needs correct labels |
| Codes, form numbers, names | Keyword search next to vectors | Check how your engine splits "HT-1998-12" |
| The right piece is found, but too low | A reranker | It adds time and cost to every question |
| Answers miss the exceptions | Search small, read the parent | Parents make the prompt longer |
| Questions about the past | An as-of date filter | Never delete old versions, only end them |

**Services and tools that fit.** Check the current docs, because names and features change.

| Job | Azure option | Open option |
|---|---|---|
| Read layout, headings and tables | Azure Document Intelligence, Content Understanding | Docling, Tesseract for plain text |
| Hybrid search, filters, reranking | Azure AI Search with the semantic ranker | OpenSearch, PostgreSQL with pgvector and a reranker model |
| Search tests | Foundry evaluation, or your own script | Ragas, a notebook with 30 lines |

## What the story left out: who already got the wrong page

The story stops at the repair. A repair helps the next visitor. It doesn't help a person who left last week with the wrong page. An **answer recall** means that you find those people, or those answers, and put them right.

Think of a shop that sold a bad batch of pickle. It changes the recipe, and it also looks up who bought a jar.

You can only look up what you wrote down. So keep one **answer record** for every reply. The table shows what goes into it.

| Keep this | Why you need it |
|---|---|
| A reference number, printed or shown to the visitor | The visitor can come back with it |
| Time, place and channel | It tells you where to look |
| The question and the final answer | A person can judge the harm |
| ID and version of each piece that the model got | You can find every answer built on one piece |
| Versions of the prompt, model and search settings | You can find every answer from a bad setup |
| A way to reach the visitor, only if they chose to give it | You can tell them |

When a fault is found, work in this order.

1. Stop the fault first, so the list stops growing.
2. Write down the fault as a rule: which pieces, which versions, from which day to which day.
3. Search the answer records with that rule.
4. Sort by harm. Money, deadlines and legal steps come first.
5. Check the answers with the new system, and let a person confirm the high-harm ones.
6. Tell people what was wrong, what's right and what to do now.
7. Count who you reached, and who you couldn't.

Here's a search for one case: tax answers built on pieces that had lost their year. Shape only: your table and field names will differ.

```kusto
let faultStart = ago(60d);   // when the bad pieces went live
let faultEnd = now();        // when you stopped them
AnswerRecords_CL
| where TimeGenerated between (faultStart .. faultEnd)
| where CutterVersion == "april" and Topic == "house-tax"
| project AnswerRef, TimeGenerated, Ward, TaxYear, PieceIds, ContactGiven
| order by TimeGenerated asc
```

For illustration, say the search returns 600 answers. A person checks them, and 110 are wrong. Only 40 visitors left a phone number. Those 40 get a call. For the other 70, the office puts a notice at the counter with the dates and wards. The counter staff check the reference number on any old slip.

The record holds personal data, so treat it that way. Keep only what you need, limit who can read it, and delete it on a fixed date. Ask your legal team how long that should be, and whether you must report the fault.

You don't need a full recall for a clumsy sentence. You do need one when somebody may act on a wrong fact.

The mistake people make is to log the answer text alone. Then nobody can say which other answers came from the same bad piece, and the only honest notice is "perhaps all of them".

## In plain English

Your grandmother has twelve steel tins in her kitchen. Each lid has a label: salt, sugar, rice flour, baking soda.

One day a helpful cousin washes everything. He dries the lids on the balcony, and he puts all the tins back without them. The kitchen has never been so clean.

You want sugar for the tea. You look into the tins and find a beautiful white powder. It's really there. It's really white. You put two spoons into the tea of the most important guest.

The powder is fine. Your eyes are fine. Better glasses won't help, and opening all twelve tins at once won't help either. The name was on the lid, and the lid is on the balcony.

So grandmother writes the name on the *tin*. And when you come in and shout, "Give me the powder!", she asks, "Which one?"

**Where this example does not fit.** You can taste a powder. A model can't taste a table to learn its ward. And grandmother has twelve tins, not 480,000.

## Edge cases and exceptions

- **Borders change.** In 1995, Ward 12 lost six streets to Ward 47. A question about an old year needs the *old* map. Keep the history of the wards as data too.
- **Changes to changes.** A notice from 2016 says the greatest height, and a page from 2022 changes one line of it. Link them in the stamp, and bring both. In the first race, the change was only at rank 5.
- **A year isn't a day.** A new notice starts on 1 April. So "2004" fits two notices. Ask for the month, or show both tables with their dates.
- **Some rules are for the whole city.** They have no ward, so a filter for Ward 12 hides them. Give them the ward value 0, and let the filter accept 12 or 0.
- **A filter can be wrong too.** If the small model reads "Ward 21" from "house 21", the right page can't be found at all. That's why every answer says its ward.
- **Sums over many rows.** "Which ward had the highest tax in 2001?" needs all 48 tables. Search brings only a few. Put the tables into a database and let code compare them.
- **All 11 million pages.** At the same rate that's about 29 million pieces. With 1,024 numbers per vector, the raw vectors need about 120 GB. Then you need compression, and you should ask if every page deserves a vector.
- **An answer cache needs the ward too.** If you store answers for reuse, put ward and day in the key. [Chapter 2](#aic-c02) has a couple who can tell you why.

## How to use this in an interview

A common question is: "Your RAG system gives wrong answers with real citations. What do you do?"

**Things to say:**

1. "First I split the mistakes into search and reading."
2. "I measure recall@k first, because the model can't use what it never got. Then MRR or nDCG for the order."
3. "I read the pieces alone. If a person can't tell where a piece comes from, the search can't either."
4. "Place, time and rights are filters. Asking back and 'not found' have their own test questions."

| Red flag | Strong answer |
|---|---|
| "The model hallucinates, so I'd take a bigger one." | "81% of our failures were search mistakes. A bigger model can't repair those." |
| "We use 500 tokens with 10% overlap. It's best practice." | "It's a starting point. I compare it with cutting by structure on my own questions." |
| "Every answer has a citation, so it's safe." | "A citation proves the page exists. I also check that it's valid for this person and this date." |

**Bar-raiser follow-up.** *"You add a reranker, and recall@5 goes up. But the final answers don't get better. Why?"*

**Answer:** I'd check three things.

- Do the repaired questions fail for another reason, such as bad reading of tables? I compare question by question.
- Did the four neighbours get more confusing? Recall counts one right piece and doesn't see them. nDCG with marks does.
- Is my answer test too small? With 200 questions, a change of 2 or 3 answers is noise.

If nothing changes after that, I take the reranker out again. It costs time on every question.

## Mini-challenges

> **Mini-challenge:** For four questions, the first right piece is at rank 2, 1, 6 and 4. Calculate recall@5, recall@3 and MRR (with 0 outside the top 5).

<details><summary>Answer</summary>

- Recall@5: ranks 2, 1 and 4 are inside, so 3 ÷ 4 = **75%**.
- Recall@3: ranks 2 and 1 are inside, so 2 ÷ 4 = **50%**.
- MRR: (0.5 + 1 + 0 + 0.25) ÷ 4 = 1.75 ÷ 4 = **0.44**.

Choose k to fit the number of pieces that the model really reads.

</details>

> **Mini-challenge:** A hospital group has 30 clinics. Each one has its own visiting hours page, and all pages use the same template. The assistant often gives the hours of the wrong clinic. The clinic name is in the page header, and the cutter removes headers. What are your first two steps?

<details><summary>Answer</summary>

The header is the only thing that makes the pages different. Without it, 30 pieces are almost equal.

1. Tonight: add the clinic as a field from the page address, filter by it, and ask "Which clinic?" when it's missing.
2. Then: put the clinic name into the text of every piece, build a new index beside the old one, and compare both on a set of real questions.

</details>

> **Mini-challenge:** Your filter is "ward = 12 and valid today". A visitor asks, "Has the tax in my ward gone up since 2001?" What does your system do, and what should it do?

<details><summary>Answer</summary>

With one filter for today, it finds only the current notice, and the model may guess the rest. It should see **two** as-of dates, search twice, and give both stamped tables to the model. Let code do the comparison.

</details>

## Check your understanding

1. **Every wrong answer had a real source, and the number was on that page. Why did the number check from Chapter 7 not help?**

<details><summary>Answer</summary>

It proves the number is in the cited piece. It doesn't prove that the piece is for the right ward and year.

</details>

2. **How do you know if a wrong answer is a search mistake or a reading mistake?**

<details><summary>Answer</summary>

Look at the pieces that the model received. If the right one wasn't there, it's a search mistake. If it was there, it's a reading mistake.

</details>

3. **Why did 40 pieces instead of 5 help so little?**

<details><summary>Answer</summary>

The right piece was then in the list for 181 of 200 questions, but it had no label. The model couldn't know which table was right.

</details>

4. **What's the difference between the stamp as text and the stamp as fields?**

<details><summary>Answer</summary>

As text, it makes the piece easier to find. As fields, it works in a filter, so a piece from another ward can't appear at all.

</details>

5. **Why is "current version only" the wrong filter in this office?**

<details><summary>Answer</summary>

People ask about old years. For 2001, the right notice was replaced long ago. The filter must use the as-of date.

</details>

6. **Recall@5 rose from 95% to 97% with the reranker. Why did the team call it a big step?**

<details><summary>Answer</summary>

MRR rose from 0.84 to 0.91. The right piece moved to the first places, so you can send fewer pieces. Recall alone doesn't show order.

</details>

7. **When do you need nDCG and not only MRR?**

<details><summary>Answer</summary>

When several pieces are useful, and some are more useful than others. MRR looks only at the first right one. In race question 5, the model needed the rule *and* its later change. nDCG gave the bad order 0.69 and the good order 0.99.

</details>

8. **Why does the code ask back, and not only the prompt?**

<details><summary>Answer</summary>

The prompt line worked in only 11 of 30 cases, and in 26 of 30 after shouting. Code checks every time. It also counts, so it asks only once.

</details>

## Key takeaways

- **Similar isn't the same as right.** Similarity finds the family. A filter finds the person.
- **Read your pieces alone.** If a piece can't say where it's from, it's only a rumour.
- **Cut where the document cuts itself.** Keep tables whole.
- **First ask who made the mistake.** Search or reading? Then repair that one.
- **Measure each step.** The cheapest one, a filter, gave the biggest jump.
- **"Which ward?" and "I can't find it" are good answers.** Test them like all others.
- **Ask the person who already does the work.** The right answer was in the cup for 24 days.

## What next?

- **Next:** [Chapter 24 · The new brain on Monday](#aic-c24). The model behind Saarthi retires in 60 days. The new one is better in every public test. What could go wrong?
- **Deep dive:**
  - [Parent-child cutting (small-to-big)](#rag-chunking/h-strategy-5-parent-child-small-to-big)
  - [Hybrid search: run both, fuse the ranks](#rag-hybrid-rerank/h-hybrid-search-run-both-fuse-the-ranks)
  - [One worked ranked list, all the search measures](#llmops-rag-eval/h-one-worked-ranked-list)
  - [Security trimming: filter in the query](#rag-memory-security/h-security-trimming-filter-in-the-query)
- **Questions for your team:**
  - Which of our documents look almost the same, and what makes them different?
  - Who in our company is Robert, and where do we put their remarks?
- **Series map:** [The AI Chronicles](#aic-story)

## Sources

- Anthropic, contextual retrieval (context for each piece, the maker's own test): https://www.anthropic.com/engineering/contextual-retrieval
- Azure AI Search, vector query filters: https://learn.microsoft.com/en-us/azure/search/vector-search-filters
- Azure AI Search, hybrid search ranking (reciprocal rank fusion): https://learn.microsoft.com/en-us/azure/search/hybrid-search-ranking
- Azure AI Search, chunk documents for vector search: https://learn.microsoft.com/en-us/azure/search/vector-search-how-to-chunk-documents
- Azure AI Search, semantic ranker: https://learn.microsoft.com/en-us/azure/search/semantic-search-overview
- Azure AI Search, document-level access: https://learn.microsoft.com/en-us/azure/search/search-document-level-access-overview
- Liu et al., Lost in the Middle, how language models use long contexts: https://arxiv.org/abs/2307.03172
