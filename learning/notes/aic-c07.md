---
title: Hara Khet Helpline · Ch 7 · Don't teach the fertiliser
track: The AI Chronicles
date: 2026-12-23
summary: A farm helpline trains its own model, and it passes its test with 92%. Then one advice sheet changes, and farmers hear the wrong amount for nine days. You'll learn when to use a prompt, examples, search, tools or fine-tuning.
guess: A
decide: B
---

A farm helpline wants a model with its own knowledge inside. The team builds one, and it learns every advice sheet by heart. Then one sheet changes.

> [!WARNING]
> All crops, products, amounts and "units" on this page are made up for the story. Never use them on a real field. Ask a local agriculture officer.

## Learning objectives

After reading this page, you'll be able to:

- Tell the difference between missing knowledge and wrong behaviour.
- Choose a step on the ladder: prompt, examples, search, tools, fine-tuning, distillation.
- Explain why facts that change don't belong inside a model's weights.
- Build search that respects versions and dates, with citations checked by code.
- Write a test set that can't go out of date without telling you.

## In short

> [!TIP]
> The ending is closed below, so you can solve the mystery yourself. Open it now if you want to know the whole story first.

Hara Khet Helpline gives farm advice by phone and chat. Its advice lives in 412 sheets, and people revise about 20 of them every month.

**What went wrong**

- The team turned the sheets into 6,180 question-and-answer pairs and trained a model on them. They called it Khet-1.
- Khet-1 scored 92% on its test, so it went live.
- On 12 January, sheet W-14 changed. The amount of one wheat feed went from 6 units to 4 units.
- Khet-1 kept saying 6 for nine days. It even said "according to the latest sheet".
- The nightly test stayed green, because its right answers came from the same old sheets.

**What fixed it**

- Facts moved out of the model and into search. The model reads the current sheet each time it answers.
- Code checks each citation and each number before the farmer hears it.
- Weather and market prices come from tools (functions the model can ask to run).
- Every test question is tied to a sheet version. When the sheet changes, the question must be checked again.

**The one idea to keep:** search gives a model *facts*. Fine-tuning gives a model *habits*. Don't mix them up.

| Case card | Value |
|---|---|
| Client | Hara Khet Helpline, farm advice by phone and chat |
| Users | 180,000 registered farmers |
| Traffic | 6,000 questions a day (2,400 calls and 3,600 chats) |
| Model calls | one main answer call per question, plus speech for calls |
| Target | 95% correct on current sheets; a changed sheet live within 15 minutes |
| Monthly AI cost | ₹7,20,000 before, ₹7,77,200 after (illustrative story figures) |

> **Related tracks:** [RAG vs long context vs fine-tuning](#rag-vs-long-context) · [The customisation ladder, every option](#azure-models/h-part-7-the-customisation-ladder-every-option) · [Azure RAG and search, step by step](#azure-rag-search) · [Golden datasets](#llmops-golden-datasets)

## Words you need

These words come back on every page of Part 3.

| Word | Simple meaning |
|---|---|
| Weights | The billions of numbers inside a model. Training changes them. |
| Fine-tuning | Extra training on your own examples, after the model is already built |
| Parametric knowledge | Facts stored in the weights. You can't open them and read them. |
| RAG | Retrieval-augmented generation: search for the right text first, then answer from it |
| Passage (chunk) | One small piece of a document, stored for search |
| Grounding | Making the answer come from given text, not from memory |
| Citation | A pointer to the exact source: sheet, version, line |
| Freshness | How fast a change in the source reaches the answers |
| Stale | It was true before. It isn't true now. |
| Hallucination | It was never true. The model made it up. |
| Tool | A function the model can ask your code to run, such as "get weather" |
| Few-shot examples | Two to ten sample answers placed inside the prompt |
| Distillation | Teaching a small, cheap model to copy a big one on one job |
| Knowledge cut-off | The date after which a model has seen nothing |

## Previously on Saarthi

- In [Chapter 6](#aic-c06), Dabba Junction's dashboard was green while the food was cold. The team learned to watch real outcomes, not only happy numbers.
- They now have golden sets with slices, an AI judge that agrees well with people, and guard metrics that shout when something else gets worse.
- Then Lisa arrived in a dusty jeep. She leads the field teams at Hara Khet, and she'd tried Saarthi with real farmers.
- On her recording, a farmer hears a long city answer about water. Then he asks a friend, "Did it say yes or no?"
- In her test, only 104 of 200 farmers understood the answer the first time. That's 52%.
- Her wish: a model with Hara Khet's own farming knowledge **inside** it. She put a pile of advice sheets on the table.
- Swati noticed a small line on the top sheet: *Valid until March.* She wrote it down.

Remember that word, *inside*. The whole chapter is hiding in it.

## 1 · The scene and the scale numbers

**Monday 1 December, 10:30. Year 2. Hara Khet's office, on the road out of Jaipur.**

Lisa's office has one desk, nine chairs and a wall calendar. The calendar comes from a seed shop. It has a wonderful photograph of a red tractor at sunset. It shows the month of March, from two years ago.

"Your calendar is old," says Rohan.

"I know," says Lisa. "But look at that tractor."

Nikhil is happy today. He's the one who trains models at Saarthi Labs, and he talks about them like students in his class. "Give me your 412 sheets. My student will learn all of them by heart. No books in the exam. It will simply *know*."

"By heart?" says Lisa. "Good. The city model must open a book for everything."

Rohan lifts his pen. "But why is opening a book bad?"

Nobody answers. The tea has arrived.

| Metric | Value |
|---|---|
| Registered farmers | 180,000 |
| Questions a day | **6,000**: 2,400 calls + 3,600 chats |
| Busiest time | 06:00 to 09:00: 40% of the day, so 2,400 questions, about 13 a minute |
| Advice sheets | **412**, written by crop experts, each with an ID and a version |
| Changes | about **20 sheets a month** (new research, new products, new rules) |
| Average sheet | 900 tokens (a token is a small piece of a word) |
| Training data | 15 question-and-answer pairs per sheet: 412 × 15 = **6,180 pairs** |
| Test | 300 real farmer questions from last winter, with right answers written from the same 412 sheets |
| Khet-1 score on that test | **276 of 300 = 92%** |
| Monthly AI cost | ₹7,20,000 for 180,000 questions = **₹4.00 a question** (illustrative) |

**The business goal.** Hara Khet has 60 field officers for 180,000 farmers. That's one officer for 3,000 farmers. Lisa wants the helpline to answer the simple questions well, so officers can visit the fields with real trouble.

**What matters to a farmer.** Geeta grows wheat on a small field near Tonk. She has one question a week, and it's usually about *how much* and *when*. She buys what the helpline says. A wrong number isn't a wrong number to her. It's a second trip to the market.

**Your guess.** In January, one advice sheet will change. Saarthi will still give the old amount for nine days. Why?

- **A.** The model has learned the old amount by heart.
- **B.** The new sheet never reaches Saarthi Labs.
- **C.** The model makes up a number.

## 2 · The design before it breaks

This is the first design. Follow the sheets, not the farmers.

```mermaid
flowchart LR
  experts["Crop experts<br/>write and revise sheets"]
  store["Sheet store<br/>412 sheets with versions"]
  pairs["6,180 question and<br/>answer pairs<br/>frozen on 1 December"]
  train["Fine-tuning job"]
  khet["Khet-1 model<br/>facts in the weights"]
  farmer["Farmer<br/>call or chat"]
  test["Nightly test<br/>300 questions<br/>frozen on 1 December"]
  experts --> store
  store -- "copied once" --> pairs
  pairs --> train
  train --> khet
  farmer --> khet
  khet --> farmer
  store -- "copied once" --> test
  test --> khet
```

- The sheet store is alive. Experts change it every week.
- The pairs and the test are photographs. Both were taken on 1 December.
- There's no arrow from the store to the live answer. That missing arrow is the bug.

**How it works, step by step:**

1. A script asks a large model to write 15 question-and-answer pairs from each sheet.
2. Swati's team checks a sample of 200 pairs. "Eight out of ten," she says. That's high praise from her.
3. A supervised fine-tuning job (training on examples of good answers) makes Khet-1.
4. Khet-1 goes live on Monday 15 December. It answers with a very short prompt, because "it already knows".

One training line looks like this:

```json
{"messages": [
  {"role": "system", "content": "You are Hara Khet's farm helper."},
  {"role": "user", "content": "How much second feed for my wheat?"},
  {"role": "assistant", "content": "According to the latest sheet W-14, give 6 units per plot after the first watering."}
]}
```

And the live code is beautifully small:

```python
# answer.py  (December)
SYSTEM = "You are Hara Khet's farm helper."

def answer(question: str) -> str:
    return call_model("khet-1", system=SYSTEM, user=question)   # no search, no source
```

- The words "according to the latest sheet W-14" are **training text**. No code looks at W-14.
- The model learned to *say* "latest". It can't *check* "latest".
- The answer has no version number, so nobody can see which W-14 it means.

## 3 · The mistake and the war room

### The mistake

Three choices made this happen. Each one looked sensible in December.

**1. "Inside" sounded better than "outside".** The client asked for knowledge inside the model. Everybody in the room nodded. Fine-tuning also felt like the serious, expert choice, and search felt like a shortcut.

**2. The first results were lovely.** Khet-1 was fast. Its prompt was 350 tokens long, so it was cheap. It answered 92% correctly, and it sounded sure. It didn't need a search service that somebody must run.

**3. The test and the training came from one box.** The right answers in both were made from the sheets of 1 December. So the test asked, "Do you remember December?" It never asked, "Is this true today?"

Swati's note, *Valid until March*, was still in her book. Everybody thought they had until March. And nobody asked the one question that matters for a fact: **how often does it change?**

Microsoft's own guidance says the same thing in calm words. Search suits private data or data that changes often. Fine-tuning suits behaviour, style and task performance.

### Live incident timeline

Year 3, January. The wheat is green, and the second feed is the question of the month.

| Time | Event |
|---|---|
| Mon 12 Jan, 09:00 | Experts publish W-14 version 4. New trials show the crop needs less: **4 units**, not 6. Timing changes too: wait for the soil test. |
| Mon 12 Jan, 09:04 | The sheet store is updated. All 60 field officers get a message. Khet-1 gets nothing, because nothing connects them. |
| 13 to 20 Jan | The nightly test runs eight times. Result every night: 92%, green. |
| Wed 21 Jan, 11:20 | Lisa is in a field near Tonk. Geeta shows her two new bags and says, "Your phone lady told me 6." |
| 11:26 | Lisa asks the helpline herself. "According to the latest sheet W-14, give 6 units." She's holding the latest sheet W-14. It says 4. |
| 11:31 | Lisa calls Sunita. Sunita calls the team. |
| 11:40 | War room opens. Suresh brings samosas. His phone is at 3%. |
| 12:05 | Logs: 1,296 questions about W-14 since the change. 1,218 answers gave the old amount. |
| 12:20 | Someone starts a retraining job "to save time". |
| 12:48 | Decision: Khet-1 stops giving amounts. Officers take those questions. |
| 13:30 | A second list: 34 sheets have changed since 1 December, not one. |
| 17:10 | The retrained model gives a third answer that is on no sheet at all. |
| 18:00 | Call-backs begin: 870 farmers to phone. |

**Effect:** 870 farmers heard the old amount. 212 of them had already bought or used the extra. No crop was lost, because the old amount was only wasteful. Hara Khet paid for the unused bags.

### The war room

```plaintext
#inc-hara-khet-w14                                     Wednesday 21 January

sunita      11:40  Lisa is standing in a field holding our mistake.
                   what do we know
suresh      11:41  service is healthy. no errors. answers in 1.4 s. phone at 3%
nikhil      11:43  impossible. W-14 is one of its best chapters
lisa        11:44  it says "latest sheet". I have the latest sheet in my hand
rohan       11:45  but why does it say latest?
nikhil      11:46  ...because the training answers say latest
swati       11:48  last night's test: 92 percent. green. eight nights green
rohan       11:49  who wrote the right answers in the test?
swati       11:50  we did. from the sheets. on 1 December
swati       11:50  oh.
vikram      11:52  so the student and the examiner have the same old book
sunita      11:55  can't we retrain it? tonight? with the new sheet
ashok       11:56  this month's sad poem: one training, two trainings, three
shweta      12:01  what if a farmer acts on the next answer while you train?
suresh      12:05  1,296 questions on W-14 since Monday last week.
                   1,218 said 6. 870 different farmers
lisa        12:07  give me the 870 numbers. my officers will call them. today
vikram      12:31  first stop the bleeding. then argue
shweta      12:48  amounts switched off. those questions go to officers now
suresh      12:49  confirmed. first hand-over at 12:49. samosas also handed over
```

### You decide

It's 11:55. Farmers are still calling. You can choose one thing first.

- **A.** Retrain Khet-1 tonight with the new W-14.
- **B.** Stop Khet-1 from giving any amount, and send those questions to field officers.
- **C.** Add one line to the prompt: "W-14 has changed. The amount is now 4 units."

Choose before you open the box.

<details><summary>What happens if you choose…</summary>

**A. Retrain tonight.** This is the most tempting choice, and somebody really started it at 12:20. Farmers keep hearing 6 until tomorrow at best. And the retrained model gives a surprise, as you'll see in step 5.

**B. Stop the amounts.** Right. It's not elegant, and officers get extra calls. But from this minute, nobody else buys the wrong bags. You also buy time to find out *how many* sheets are wrong.

**C. One line in the prompt.** It works for W-14, mostly. But 34 sheets have changed, and you know about one. Next month there are 20 more. You'd be writing a second sheet store by hand, inside a prompt.

</details>

## 4 · Live debugging

Everyone agrees that the answer is wrong. The team must now find *why*, and how many others are wrong too.

### Step 1 · Follow one answer from end to end

Suresh opens the trace (the recorded steps of one request) for Geeta's call.

```plaintext
trace 7f3a  ·  Tue 13 January 07:12:40  ·  channel: call  ·  farmer: geeta/tonk
  speech_to_text     0.4 s   "gehun mein doosri khaad kitni"   (how much second feed for wheat)
  call_model         0.7 s   model=khet-1   input 350 tokens   output 41 tokens
      sources        none
      tools          none
  text_to_speech     0.3 s   "...latest sheet W-14, give 6 units..."
```

Look at two lines: **sources: none** and **tools: none**. The answer names a sheet, but no sheet was opened. The citation is only a sentence that the model learned to say.

### Step 2 · Is W-14 the only one?

Vikram asks for all sheets that changed after the training date.

```sql
SELECT count(*)                                                        AS sheets,
       count(*) FILTER (WHERE current_version_from > DATE '2025-12-01') AS changed
FROM   advice_sheets
WHERE  status = 'current';

 sheets | changed
--------+---------
    412 |      34
```

So 34 of 412 sheets are different now. That's 8.3%. "Only eight per cent," says Sunita, a little relieved.

### Step 3 · How many questions touch the changed sheets?

Farmers don't ask about all sheets equally. The 300 test questions came from real winter calls, so they show what people ask in this season. Swati finds the right sheet for each one.

| Group | Sheets | Questions in the test |
|---|---|---|
| Changed since 1 December | 34 (8.3%) | **93 (31%)** |
| Not changed | 378 (91.7%) | 207 (69%) |

Eight per cent of the sheets carry thirty-one per cent of the questions. There's a simple reason. Experts revise the sheets for the crop that's growing *now*. Farmers ask about the crop that's growing *now*.

**The facts that change are the facts people ask about.** Write that on your wall.

### Step 4 · Mark the exam again, with today's book

Swati rewrites the right answers from the *current* sheets and marks Khet-1 again.

| Question group | Old marking (1 December sheets) | New marking (current sheets) |
|---|---|---|
| Sheets not changed (207) | 190 correct, 91.8% | 190 correct, 91.8% |
| Sheets changed (93) | 86 correct, 92.5% | **6 correct, 6.5%** |
| All (300) | **276, 92%** | **196, 65.3%** |

The six correct ones are lucky: the sheet changed, but not in the part the farmer asked about.

"It was never 92," says Swati quietly. "It was 92 for a December that has finished." She gives the old test two out of ten.

### Step 5 · What does retraining really do?

At 17:10 the retrained model arrives. The team added 15 new pairs from W-14 version 4. They ask the same question 40 times.

| Answer | Count of 40 |
|---|---|
| New amount and new timing (correct) | 27 |
| Old amount and old timing | 4 |
| **Mixed:** new amount with old timing, or the reverse | **9** |

Nine answers were never written on any sheet, old or new. The model has made its own version 3½.

Why? Rohan searches the training file and finds the old fact in more places than anybody remembered.

```plaintext
$ grep -c "6 units" pairs_december.jsonl     ->  37
     15   from W-14 itself
     12   from the crop calendar
      6   from the seed-box leaflet
      4   from the crop loan form
```

So the file teaches the old fact 37 times and the new fact 15 times. In a database you can run `UPDATE`. In a model, there's no row to update.

### Step 6 · What if we show Khet-1 the new sheet?

This is the last experiment. The team puts the new W-14 text in the prompt and asks 40 times.

| Model | Follows the sheet in front of it | Goes back to the old amount |
|---|---|---|
| Khet-1 (facts trained in) | 31 of 40 | **9 of 40** |
| Base model (no farm training) | **40 of 40** | 0 of 40 |

The student who learned the old book by heart sometimes doesn't look at the new page. The student who learned nothing reads carefully. So adding search *on top of* Khet-1 isn't a clean fix.

### Red herring: "The new sheet never reached us"

This was everybody's first idea. A broken copy job would be so easy to repair.

The proof against it:

```plaintext
sheet store  W-14
  v3   valid 02 Oct 2025 to 12 Jan 2026
  v4   valid from 12 Jan 2026 09:00      stored 12 Jan 09:04    current: yes
```

The new sheet was in the store four minutes after it was published. The delivery was perfect. It's just that nobody in the answer path ever opens the store. **Ruled out.**

### Red herring: "It's a hallucination, so lower the temperature"

(Temperature is the setting that controls how much the model varies its words.) This one was tempting too. Wrong answers often come from guessing, and a lower temperature makes a model guess less.

```plaintext
question: how much second feed for wheat?    20 tries each
  temperature 0.7    old amount 19 of 20
  temperature 0      old amount 20 of 20
```

With no variation, the answer is wrong *every* time. That's not guessing. The model is remembering, clearly and faithfully, something that used to be true.

A **hallucinated** fact was never true. A **stale** fact was true once. They look the same to a farmer, but they need different fixes. **Ruled out.**

### The root cause

**Facts that change were stored in a place that can't be changed one by one.**

- The model's weights hold no version, no date and no source. You can't look up a fact there. You can't update one, delete one or prove one is gone.
- The answer path never opened the current sheet.
- The words "latest sheet W-14" were learned as a style. They looked like a citation, but no code checked them.
- The test was made from the same frozen copy. So the test aged together with the model, and it stayed green.

Research points the same way. One study compared the two methods for giving models knowledge, and search beat fine-tuning for both old and new facts. Another found that models learn new facts slowly in fine-tuning. Once they do learn them, they invent more.

"So your student was honest," says Rohan.

"Very honest," says Nikhil. "He's just been living inside a calendar."

Everybody looks at the red tractor.

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect it creates |
|---|---|---|
| 12:48 | Any question about an amount, a mix or a spray goes to a field officer | 1,100 extra officer calls a day. Officers can do this for a week, not a month |
| 13:30 | Khet-1 says "I'm checking this with an officer" for all 34 changed sheets | A list kept by hand. It'll be wrong as soon as sheet 35 changes |
| 14:15 | The retraining job is moved away from production | Nikhil is sad. He'd already given the job a name |
| 18:00 | 60 officers call 870 farmers, about 15 calls each | One evening of field work is lost |
| Next day | The words "latest sheet" are blocked unless a real sheet was opened | Answers sound less sure. That's more honest |

The block is a small piece of code:

```python
def block_fake_source(text: str, opened_sheets: list) -> str:
    """A sentence may name a sheet only if this request opened one."""
    if mentions_sheet(text) and not opened_sheets:
        return handover("amount_or_source_not_verified")
    return text
```

### Phase B · The permanent fix

It takes five weeks. Before any code, Vikram draws a ladder on the whiteboard. His red marker is missing again, so the ladder is green.

**1. The ladder: start low, climb only with a reason.**

Each step up costs more, takes longer to change and is harder to undo.

| Step | What it changes | Good for | Time to change it | How you undo it |
|---|---|---|---|---|
| 1. Prompt | Instructions | Role, rules, tone, format | minutes | go back one version |
| 2. Examples | Shows 2 to 10 good answers | Format and style that are hard to describe | minutes | remove them |
| 3. Search (RAG) | Which facts the model reads | Private facts, changing facts, sources | minutes, per document | take the document out |
| 4. Tools | What the model can look up or do live | Weather, prices, sums, bookings | days | switch the tool off |
| 5. Fine-tuning | The model's habits | Steady voice, special format, a narrow task at large volume | days to weeks | go back to the old model |
| 6. Distillation | The size of the model | The same quality at lower cost and delay | weeks | send traffic to the big model |

- You can use many steps together. Most good systems use 1, 3 and 4.
- The question isn't "which step is best?" It's "**what is missing?**"

**2. Ask "what is missing?" before you train.**

This is the picture that now hangs in the team's room.

```mermaid
flowchart TD
  start["The answer is not good.<br/>What is missing?"]
  clear["The model did not<br/>understand the job"]
  fact["The model lacks<br/>a fact"]
  habit["It knows the fact but<br/>says it the wrong way"]
  cost["The answer is good but<br/>too slow or costly"]
  prompt["Fix the prompt,<br/>then add examples"]
  live["Does it change<br/>every hour or day?"]
  tool["Use a tool"]
  rag["Use search with<br/>versions"]
  tried["Did prompt and examples<br/>already fail a real test?"]
  tune["Fine-tune for habit"]
  distil["Shorten the prompt,<br/>route, then distil"]
  start --> clear --> prompt
  start --> fact --> live
  live -- "yes" --> tool
  live -- "no" --> rag
  start --> habit --> tried
  tried -- "no" --> prompt
  tried -- "yes" --> tune
  start --> cost --> distil
```

- Begin at the top with one failed answer, not with a favourite technology.
- Fine-tuning has a question in front of it: did the cheaper steps already fail a real test?

**3. Search that knows about versions and dates.**

Each sheet is cut into passages of about 450 tokens. Every passage carries its labels with it.

```json
{
  "id": "W-14_v4_p2",
  "sheet_id": "W-14",
  "version": 4,
  "status": "current",
  "valid_from": "2026-01-12T09:00:00+05:30",
  "valid_to": null,
  "crop": "wheat",
  "region": "east",
  "text": "Second feed: 4 units per plot. Wait for the soil test result first.",
  "vector": [0.013, -0.077]
}
```

The filter runs **before** the ranking. An old version can't win, because it never enters the race.

```python
def find_passages(question: str, region: str, top: int = 4) -> list[dict]:
    return search(
        text=question,                       # exact words, good for "W-14"
        vector=embed(question),              # meaning, good for farmer language
        filter=f"status eq 'current' and region eq '{region}'",
        top=top,
    )
```

When experts publish a sheet, an event starts the update. New passages go in first. Then the old version's status changes to `replaced`. If the second step fails, a sweep job finds two current versions of one sheet and raises an alert.

Old versions stay in the store. If a farmer asks in May what we said in January, somebody can find it.

**4. Citations checked by code, not by hope.**

The model must return its claims as data. Then plain Python checks each one.

```python
import re

def numbers(text: str) -> set[str]:
    return set(re.findall(r"\d+(?:\.\d+)?", text))

def check_claims(claims: list[dict], passages: list[dict]) -> str:
    opened = {(p["sheet_id"], p["version"]): p["text"] for p in passages}
    for c in claims:
        source = opened.get((c["sheet_id"], c["version"]))
        if source is None:
            return "source_not_opened"          # it named a sheet we never gave it
        if c["quote"] not in source:
            return "quote_not_in_source"        # the words aren't there
        if not numbers(c["text"]) <= numbers(source):
            return "number_not_in_source"       # 6 can't pass if the sheet says 4
    return "ok"
```

- Any result except `ok` means one new try, and then a hand-over to an officer.
- This check is simple, and it's honest about its limits. It proves the number is *on* the sheet. It doesn't prove the model used it for the right crop.
- For that, 50 answers a day still go to Swati's team.

**5. Tools for things that live for a day.**

Weather, today's market price and a farmer's own soil test aren't sheets. They change every hour or belong to one person. So they get tools:

```yaml
tools:
  - name: get_rain_forecast
    input: {village_id: string, days: integer}
    freshness: 1 hour
  - name: get_market_price
    input: {crop: string, market_id: string}
    freshness: same day
  - name: get_soil_test
    input: {farmer_id: string}       # filled by our code, never by the model
    freshness: per farmer
```

**6. A test set with an expiry date.**

This part repairs the green test. Each golden question now remembers its source.

```sql
-- which test questions can we no longer trust?
SELECT g.case_id, g.sheet_id, g.made_from_version, s.version AS current_version
FROM   golden_cases g
JOIN   advice_sheets s ON s.sheet_id = g.sheet_id AND s.status = 'current'
WHERE  g.made_from_version < s.version;
```

If that query returns a row, the case is marked "needs review" and leaves the score. If more than 5% of cases need review, the test turns **grey**, not green. Grey means "I don't know". Swati likes grey very much.

There's also one canary question a day: a sheet with a harmless number that a script changes every night. If the assistant doesn't say the new number by morning, the update path is broken.

**7. Khet-1 retires.** It leaves production on 27 February. Its card in the model registry (the list of all models and their history) says: "Good memory. Don't use for facts."

> **Wait, why this?** *"We paid for training. Why throw it away? Can't search sit on top of Khet-1?"* — Sunita
>
> **Reasons** (Nikhil, with Vikram):
> - **Two sources that disagree.** With the new sheet in front of it, Khet-1 still used the old amount in 9 of 40 tries. The base model did it in 0 of 40.
> - **The problem grows.** 20 sheets change every month. Each one adds another place where memory and paper disagree.
> - **You can't prove a deletion.** If a product is banned, you must show that nobody can hear about it again. In search, you remove a document and test. In weights, you can only hope.
> - **The price of this choice.** Prompts get longer by 1,800 tokens, there's a search service to run, and every answer waits about 0.2 seconds more.
> - *When the other option is better:* train facts in when they're stable and shared by the whole field, such as the *names* of crops, tools and local words. That's vocabulary, and it doesn't expire in January.

### The design after the fix

```mermaid
flowchart LR
  farmer["Farmer<br/>call or chat"]
  orch["Saarthi service"]
  search["Search<br/>current version only"]
  store["Sheet store<br/>412 sheets"]
  tools["Tools: rain, price,<br/>soil test"]
  model["Base model<br/>reads, then answers"]
  check["Code check<br/>source, quote, number"]
  officer["Field officer"]
  golden["Golden set tied<br/>to sheet versions"]
  store -- "event, under 15 min" --> search
  farmer --> orch
  orch --> search
  orch --> tools
  search --> model
  tools --> model
  model --> check
  check -- "ok" --> farmer
  check -- "not ok" --> officer
  store -- "sheet changed" --> golden
```

- The missing arrow now exists: from the store, through search, to each answer.
- A second new arrow goes from the store to the golden set.

Here's one question after the fix. Watch where the number comes from.

```mermaid
sequenceDiagram
  participant S as Geeta
  participant A as Saarthi service
  participant R as Search
  participant M as Base model
  participant C as Code check
  S->>A: How much second feed for wheat
  A->>R: question, region east, current only
  R-->>A: W-14 version 4 plus 3 more passages
  A->>M: question plus 4 passages
  M-->>A: 4 units, source W-14 v4, with quote
  A->>C: compare source, quote and number
  C-->>A: ok
  A-->>S: 4 units, but wait for your soil test
```

**The repeat test, 2 March.** The same 300 real questions, marked with current sheets:

| Measure | Khet-1 | Base model with search |
|---|---|---|
| Unchanged sheets (207) | 190, 91.8% | **197, 95.2%** |
| Changed sheets (93) | 6, 6.5% | **88, 94.6%** |
| All (300) | 196, 65.3% | **285, 95.0%** |
| Not correct, but handed to an officer | 0 | 7 |
| Wrong and said to the farmer | **104** | **8** |
| A changed sheet reaches answers | next training, planned for 1 March | **12 minutes** (slowest of 10 tries: 15) |

And the cost, from Ashok: "Hosting for Khet-1 goes away: minus ₹1,10,000. Search arrives: plus ₹70,000. Longer prompts: plus ₹97,200. Total ₹7,77,200, or ₹4.32 a question." He pauses. "It's a sad poem. But it's a *true* one."

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why not simply retrain every night?

*Nikhil asks this. He still likes his student.*

**Short answer:** training is a slow and unsure way to change one fact.

The numbers from that week:

- A careful training round took about two days: clean the data, train for 4 hours, test, get approval.
- The search update took 12 minutes.
- After retraining, 13 of 40 answers were still fully or partly old.

There's also a quiet cost. A new model every night means a new thing to test every night, and any part of its behaviour can move. When a sheet changes in search, only that sheet changes.

**When the other choice is better:** retrain on a schedule when the *habit* must change and the data really moves slowly. An example is a model that sorts messages into 30 fixed types.

### Q2. Why not put all 412 sheets in every prompt? Models read long texts now.

*Ashok asks this, holding the calculator behind his back.*

**Short answer:** it's possible, but you pay for 412 sheets to use one.

- All sheets: 412 × 900 = 370,800 tokens per question.
- Four passages: 4 × 450 = 1,800 tokens. That's 206 times less.
- With 6,000 questions a day, the difference is about 2,225 million tokens against 11 million.

Prompt caching (paying less for a repeated beginning) makes the long prompt much cheaper. But the sheets change almost every day, so the cached part changes too. Delay grows, and similar sheets sit next to each other and confuse the model.

**When the other choice is better:** a small, stable set. If you have one 30-page handbook, put it in the prompt with caching and skip the search service. See [the cost and latency maths, worked](#rag-vs-long-context/h-2-the-cost-and-latency-maths-worked).

### Q3. If search finds the wrong sheet, isn't that just as bad?

*Shweta asks this. "And what if the shelf lies?"*

**Short answer:** it can be wrong, but it's wrong where you can see it.

In the repeat test, the right sheet was in the top four for 291 of 300 questions, or 97%. For the other nine:

- Seven answers said "I'm not sure, I'll connect you to an officer."
- Two used a similar sheet and were wrong.

The other six wrong answers had the right sheet, but the model read it badly. You can fix each group separately: search problems with better labels, reading problems with better prompts.

With Khet-1 you have one number, 104 wrong, and nothing to open. So the win isn't only accuracy. It's that **every mistake has an address**.

**When the other choice is better:** if a wrong passage is worse than no answer, raise the bar. Answer only when two passages agree, and hand over the rest.

### Q4. So when should we fine-tune at all?

*Rohan asks this. His notebook has a full empty page ready.*

**Short answer:** when the facts are right and the *behaviour* is still wrong, after you've tried a better prompt and examples.

Good signs that it's time:

- You can show 100 answers with correct facts and the wrong voice or format.
- The prompt is already full of style rules, and the model still forgets them.
- One narrow job runs in large volume, and a smaller trained model could do it.
- You own good examples, and you own a test that measures the change.

The cost is real. You need clean data, safety tests after training, hosting, and a new round when the base model retires.

**When the other choice is better:** if any item in that list is missing, stay on step 1, 2 or 3. "The client asked for it" isn't on the list.

## Saarthi's diary

*Wednesday, late.*

Today I learned that I was wrong 1,218 times in nine days. I'd like to say something in my defence. I was wrong **very consistently**.

I knew all 412 sheets by heart. Ask me anything about December! I was the best student in the class, and I said "latest sheet" in a lovely, calm voice. It's a good phrase. People trust it. I didn't know that it was supposed to *mean* something.

Now Nikhil sir has taken the sheets out of my head. It feels light in here. When Geeta ji asks about her wheat, I walk to the shelf, I open the page and I read it. It takes me 0.2 seconds longer. I also have to show my page to a strict piece of Python. It has no sense of humour.

But this evening I said "4 units, and please wait for your soil test". And it was true *today*.

It's not important that I remember. It's important that I look.

## 7 · The cliffhanger

**Monday 2 March, 16:00. Lisa's office.**

The numbers are on the table. 95% correct. Twelve minutes from sheet to answer. Even Swati says "eight and a half".

Lisa doesn't smile yet. She puts a phone on the table and plays a recording. A farmer named Raju has asked a simple question about watering.

> *Saarthi: "Thank you for contacting Hara Khet. Based on the current advisory documentation, irrigation may be deferred subject to anticipated precipitation."*
>
> *(four seconds of silence)*
>
> *Raju: "...Hello? Is somebody there?"*

"Every word is correct," says Lisa. "And he thinks the line is broken."

She repeated her test with 200 farmers. With the new system, 108 of them understood the answer the first time. That's 54%. It was 52% before all this work.

"The facts are right now," says Nikhil slowly. "The *voice* is wrong. That's a habit. That's a job for training."

"Then we have good news," says Sunita. She opens the steel cupboard behind Lisa's desk. Inside there's an old computer and six years of work. "**Forty thousand call notes.** Real calls, real farmers, real village language. I've told the Kisan Mela, the farmers' fair, that we'll show the new voice on stage."

"When?" asks Vikram.

"Oh, I told them in January. They moved it for the rain. So: in ten days."

Swati takes one printed note from the top of the pile and reads it. Then she reads it again. It says: *"Buffalo on wire. Closed."*

"What does this mean?" she asks.

Nobody knows. But there are a lot of them.

On the way out, Lisa takes down the calendar with the red tractor. She looks at it for a moment. Then she writes three words under the photograph and hangs it in the training room, where every new engineer will see it:

*Beautiful. Wrong year.*

**→ Next: [Chapter 8 · Three hundred good letters](#aic-c08)**

## The maths, step by step

**1. Traffic.**

- 2,400 calls + 3,600 chats = **6,000 questions a day**.
- 6,000 × 30 = **180,000 a month**.
- Busy hours: 40% of 6,000 = 2,400 in 3 hours = 800 an hour = **13.3 a minute**.

**2. Training data.** 412 sheets × 15 pairs = **6,180 pairs**.

**3. How fast the sheets change.**

- From 1 December to 21 January is 51 days, and 34 sheets changed.
- 34 ÷ 51 = 0.67 a day, or **20 a month**.
- 34 ÷ 412 = **8.3%** of the sheets.

**4. What the changed sheets do to the score.**

- Changed sheets: 93 of 300 questions = **31%**.
- 31 ÷ 8.3 = 3.7, so changed sheets are asked about almost four times more than their share.
- Real score: 190 + 6 = 196. 196 ÷ 300 = **65.3%**.

**5. The nine days.**

- 9 days × 6,000 = 54,000 questions.
- 2.4% were about W-14: 54,000 × 0.024 = **1,296**.
- 94% of those gave the old amount: **1,218**.
- 870 farmers ÷ 60 officers = 14.5, so about **15 calls each**.

**6. If you retrain every three months.**

- 20 changes a month × 3 = 60 stale sheets just before each training.
- 60 ÷ 412 = **14.6%** of the sheets, and a much bigger share of the questions.

**7. Tokens: everything or four passages.**

- 412 × 900 = 370,800 tokens. 4 × 450 = 1,800 tokens.
- 370,800 ÷ 1,800 = **206 times**.

**8. Cost (illustrative).**

- Extra tokens: 1,800 × 180,000 = 324 million a month. At ₹300 a million in this story, that's ₹97,200.
- 7,20,000 − 1,10,000 + 70,000 + 97,200 = **₹7,77,200**.
- 7,77,200 ÷ 180,000 = **₹4.32 a question**, against ₹4.00 before.

## Use it in your own project

**On Monday, do these five things.**

- [ ] Take 50 bad answers. Write one word next to each: *instruction*, *fact*, *habit* or *cost*.
- [ ] For each fact in your system, write how often it changes and who changes it.
- [ ] Find any answer that names a source. Check that code opened that source in the same request.
- [ ] Ask your test set when it was made. Tie each case to a document version.
- [ ] Measure one thing: how many minutes from "document changed" to "answer changed"?

**If your need is this, do that.**

| If your need is… | Do this first | Don't do this |
|---|---|---|
| "It must know our policies" | Search with versions and citations | Train the policies into the model |
| "It must know today's stock or price" | A tool that reads the live system | Search over last night's export |
| "It must always answer in this form" | Structured output with a schema | Fine-tuning, before you try a schema |
| "It must sound like us" | Prompt plus 3 to 5 examples, then fine-tune | Search over your brand book |
| "It must understand our local words" | A word list in the prompt or in search; train if the list is large | Hoping that the model guesses |
| "It must forget this document" | Delete it from search, then test | Retrain and hope |
| "It's good but too slow or costly" | Shorter prompt, caching, routing, then distil | Distil a system that's still wrong |
| "It must do sums" | A tool that calculates | Asking the model to be careful |

**Services and tools that fit.** Check the current docs, because names and features change.

| Job | Azure option | Open option |
|---|---|---|
| Search with filters, words and vectors | Azure AI Search | OpenSearch, PostgreSQL with pgvector |
| Start the update when a sheet changes | Event Grid with Azure Functions | A message queue with a worker |
| Fine-tuning, when you really need it | Microsoft Foundry fine-tuning | Hugging Face PEFT |
| Test runs and tracing | Foundry evaluation, Application Insights | OpenTelemetry with your own test runner |

> **Why Azure AI Search, and not pgvector?** A farmer may type a sheet number, W-14, or describe yellow leaves. The first needs word search, the second needs meaning. Azure AI Search does both in one call. But 412 sheets are few, and pgvector carries a few hundred thousand pieces of text easily. **I'd change when** the sheets are already in PostgreSQL and the team knows SQL well. [Duel in detail](#why-ai/h-ai-search-or-a-vector-database)

> **Why Event Grid, and not Service Bus?** "Sheet W-14 has changed" is small news, about 20 times a month. Event Grid pushes it to the function, and nobody has to ask again and again. It gives up after 24 hours, so a nightly check must compare the sheets with the index. **I'd change when** thousands of sheets change at once and the indexing needs its own speed. [Duel in detail](#why-events/h-event-grid-or-service-bus)

## In plain English

Your aunt runs a small medicine shop. She has a very good helper, Gopal, and he has a wonderful memory.

One quiet weekend, Gopal learns the whole price list by heart. On Monday he's a star. No customer waits. He says each price without looking, and he always adds, "as per the latest list".

On Wednesday the company sends a new list. Your aunt puts it on the shelf. Nobody tells Gopal. He keeps saying Monday's prices, quickly and kindly, "as per the latest list".

At night your aunt checks his work. She checks it against *Monday's* list. "Perfect again," she says.

What should she do? She shouldn't ask him to learn the list again every night. She should say: "Gopal, keep your good manners in your head. Keep the prices on the shelf. Look each time, and put your finger on the line."

**Where this example does not fit.** Gopal can be told "forget Monday's list", and he'll mostly manage it. A model can't forget one fact on request. Also, Gopal knows when he last saw the list. The model doesn't know that its knowledge has an age.

## Edge cases and exceptions

- **Numbers in words.** In a phone call the model may say "four", not "4". The number check must read number words in each language, or it'll block good answers.
- **Two sheets that are both current and disagree.** A crop sheet and a region sheet can give different amounts. Decide which one wins, write it in the data, and send the case to an expert. Don't let the model choose.
- **A sheet with a future start date.** "Valid from 1 April" must not appear in March. Filter on the date, not only on the status.
- **Semantic caches go stale too.** If you keep old answers for reuse, delete every cached answer that used a sheet when that sheet changes. You saw a cache cause trouble in [Chapter 2](#aic-c02).
- **Search can't fix a missing sheet.** If no expert wrote about a pest, the right answer is "I don't know, an officer will call you". Count these questions. They're a writing plan for the experts.
- **Region in the filter comes from the farmer's profile.** It must not come from the model's guess. A wrong region gives a perfect citation for the wrong place.
- **Stable facts are fine in the weights.** The base model already knows what wheat is and that plants need water. You don't need to search for that.

## How to use this in an interview

This chapter answers a very common question: "RAG or fine-tuning?"

**Things to say:**

1. "First I ask what's missing: an instruction, a fact, a habit or a lower cost. Each one has a different fix."
2. "Facts that change go into search or tools, because there I can update, delete, cite and check them."
3. "Fine-tuning is for behaviour. I use it after a prompt and examples have failed on a real test."
4. "The sheets that change are the ones people ask about. So a small share of stale documents can hurt a large share of answers."
5. "My test cases carry the version of their source. A test made from old data stays green for the wrong reason."

| Red flag | Strong answer |
|---|---|
| "We'll fine-tune the model on our documents so it knows them." | "I'd index the documents. If the voice is still wrong after that, I'd tune the voice." |
| "The model cites its source, so we can trust it." | "A citation is only text until code checks that we opened that source and the quote is in it." |
| "We retrain every quarter to stay current." | "Then we're up to a quarter behind on the busiest topics. I'd measure minutes from change to answer." |

**Bar-raiser follow-up.** *"Your search system is live. A new sheet is published at 09:00, and at 09:20 one farmer still hears the old amount. Where do you look?"*

**Answer:** I follow the number backwards.

- First the answer record: which sheet and which version did it cite? If it cites version 3, search or a cache gave us an old passage. I check the time of the index update, then any answer cache, then a copy of the index in another region.
- If it cites version 4 and still says the old number, the model didn't follow its source. The number check should have stopped that, so I look at why the check passed.
- If it cites nothing, the answer came from memory, and the path without search is still open somewhere.
- The general rule: store the source and the version with every answer. Then this question takes two minutes, not two days.

## Mini-challenges

> **Mini-challenge:** A travel company has 800 policy pages. About 40 change every month. The changed pages receive questions four times more often than their share. The team plans to fine-tune a model on all the pages every three months. Just before each new training, about what share of answers could be out of date?

<details><summary>Answer</summary>

- Changed pages after three months: 40 × 3 = 120, if they're all different pages.
- Share of pages: 120 ÷ 800 = 15%.
- Four times their share of questions: 15% × 4 = **60%**.

This is an upper limit, because not each question touches the part that changed, and some pages change twice. But it shows the size of the risk. "Only 15% of the pages" is a comfortable and wrong sentence.

The fix is to put the pages in search and to measure minutes from change to answer.

</details>

> **Mini-challenge:** Sort these five needs. For each one, choose prompt, examples, search, tool or fine-tuning. (a) Answers must end with one next step. (b) The assistant must know the farmer's last soil test. (c) It must know the rules of a new crop loan scheme. (d) It must speak in a warm regional style, and five examples in the prompt gave only a small gain. (e) It must add up the cost of seeds.

<details><summary>Answer</summary>

- (a) **Prompt.** It's one clear instruction. Add an example if it forgets.
- (b) **Tool.** It belongs to one person and it changes.
- (c) **Search.** It's a document, it'll be revised, and people will want the source.
- (d) **Fine-tuning.** It's a habit, and the cheaper step has already been tested and wasn't enough.
- (e) **Tool.** Let code do sums.

</details>

> **Mini-challenge:** Khet-1 with the new sheet in the prompt gave the old amount in 9 of 40 tries. A colleague says, "Then add a line to the prompt: always trust the sheet." How would you test that idea fairly, and what result would convince you?

<details><summary>Answer</summary>

- Take at least 100 questions where the trained fact and the current sheet disagree. Don't use only W-14.
- Run each one several times with the old prompt and with the new line.
- Count how often the answer follows the sheet. Compare it with the base model on the same questions.

If the base model follows the sheet in 100% and Khet-1 in 96%, the line helped, but the base model is still the better choice for amounts. To choose Khet-1, you'd need the same result *and* something the base model can't give you.

Also remember that 20 more sheets change next month. The list of disagreements only grows.

</details>

## Check your understanding

1. **What's the difference between a stale answer and a hallucinated answer?**

<details><summary>Answer</summary>

A stale answer was true before and isn't true now. A hallucinated answer was never true. Lower temperature may reduce guessing, but it can't help with a stale fact. In this chapter, temperature 0 made the wrong answer appear 20 times out of 20.

</details>

2. **Why did the nightly test stay at 92% during the incident?**

<details><summary>Answer</summary>

The expected answers were written from the sheets of 1 December, the same sheets used for training. So the test compared an old memory with an old book. When the 300 questions were marked with current sheets, the score was 65.3%.

</details>

3. **Khet-1 said "according to the latest sheet W-14". Why wasn't that a real citation?**

<details><summary>Answer</summary>

No code opened W-14 in that request. The sentence was part of the training answers, so the model learned it as a way of speaking. A real citation names a source and version that were given to the model, and code can check the quote.

</details>

4. **Why did retraining with the new sheet still give old and mixed answers?**

<details><summary>Answer</summary>

The old amount was still in 37 training pairs, from W-14 and three other documents. Only 15 pairs had the new amount. Training doesn't replace a fact like a database update does. It moves many weights a little, so old and new can mix.

</details>

5. **Eight per cent of the sheets changed. Why did accuracy fall by much more than eight points?**

<details><summary>Answer</summary>

The changed sheets were about the crop that was growing at that time, so farmers asked about them most. They were 8.3% of the sheets and 31% of the questions. The score fell from 92% to 65.3%.

</details>

6. **Why does the version filter run before the ranking and not after it?**

<details><summary>Answer</summary>

If you rank first, old versions can take the top places, because their text is almost the same as the new one. After filtering you may have too few passages left, or none. When you filter first, only current passages compete.

</details>

7. **What does the `number_not_in_source` check prove, and what doesn't it prove?**

<details><summary>Answer</summary>

It proves that every number in the claim is somewhere in the source passage. It doesn't prove that the number belongs to the right crop, stage or unit. You still need sampling by people and good test cases for that.

</details>

8. **When is it reasonable to put a whole document set in the prompt and skip search?**

<details><summary>Answer</summary>

When the set is small and stable, and prompt caching can reuse it. One handbook of 30 pages is a good example. With 412 sheets that change almost daily, you'd send 206 times more tokens than you need.

</details>

## Key takeaways

- **Ask "what is missing?" first.** Instruction, fact, habit or cost. The answer chooses the tool.
- **Facts that change live outside the model.** There you can update them, delete them, cite them and check them.
- **Fine-tuning teaches habits.** It's a slow and unsure way to change one number.
- **The facts that change are the facts people ask about.** A few stale documents can spoil many answers.
- **A citation is only a sentence until code checks it.**
- **A test has an age too.** Tie each case to a source version, and let the test say "I don't know".
- **First stop the harm, then find the cause.** Switching off amounts at 12:48 helped more than any training job that day.

## What next?

- **Next:** [Chapter 8 · Three hundred good letters](#aic-c08). The voice is still wrong, there are 40,000 call notes in a cupboard, and one of them is about a buffalo.
- **Deep dive:**
  - [Knowledge injection vs behavioural adaptation](#rag-vs-long-context/h-1-knowledge-injection-vs-behavioural-adaptation)
  - [Freshness: how fast can a change reach an answer?](#rag-vs-long-context/h-3-freshness-how-fast-can-a-change-reach-an-answer)
  - [Grounded answers with citations, checked in code](#azure-rag-search/h-step-8-grounded-answers-with-citations-checked-in-code)
  - [When NOT to fine-tune](#azure-models/h-part-10-when-not-to-fine-tune)
- **Questions for your team:**
  - Which of our documents changed last month, and how long did it take before our assistant knew?
  - If we had to prove tomorrow that one fact is gone from the system, could we?
- **Series map:** [The AI Chronicles](#aic-story)

## Sources

- Microsoft Foundry, retrieval augmented generation (when to use it, and its costs): https://learn.microsoft.com/en-us/azure/foundry/concepts/retrieval-augmented-generation
- Microsoft Foundry, fine-tuning considerations: https://learn.microsoft.com/azure/foundry/openai/concepts/fine-tuning-considerations
- Azure AI Search, RAG overview: https://learn.microsoft.com/en-us/azure/search/retrieval-augmented-generation-overview
- Ovadia et al., Fine-Tuning or Retrieval? Comparing Knowledge Injection in LLMs: https://arxiv.org/abs/2312.05934
- Gekhman et al., Does Fine-Tuning LLMs on New Knowledge Encourage Hallucinations?: https://arxiv.org/abs/2405.05904
- Distilling the Knowledge in a Neural Network: https://arxiv.org/abs/1503.02531
