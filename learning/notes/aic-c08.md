---
title: Hara Khet Helpline · Ch 8 · Three hundred good letters
track: The AI Chronicles
date: 2026-12-23
summary: Savitri wants an assistant that speaks like a friendly field officer, and the team finds 40,000 old notes to train it. Soon a farmer asks about soil and hears about a buffalo. You'll learn about data cleaning, LoRA adapters, honest validation and safety checks.
guess: B
decide: C
---

The facts are right now, but farmers still don't understand the voice. There are 40,000 old call notes in a cupboard. This chapter shows why more training data can make a model much worse.

> [!WARNING]
> All crops, products, amounts and "units" on this page are made up for the story. For a real field or a real animal, ask a local officer or a vet.

## Learning objectives

After reading this page, you'll be able to:

- Decide if fine-tuning for voice is worth it, after a prompt and examples.
- Clean raw data step by step, and count what each step removes.
- Split data so that the validation score is honest.
- Explain LoRA and QLoRA with small sums, and choose when to stop training.
- Test for forgetting, private data and weaker safety after every fine-tune.

## In short

> [!TIP]
> The ending is closed below, so you can solve the mystery yourself. Open it now if you want to know the whole story first.

Farmers need a short, warm, local voice. The team decides to train that habit into the model.

**What went wrong**

- They trained on all 40,000 call notes, because 40,000 sounds better than 300.
- But the notes weren't answers *to* farmers. They were notes *about* farmers, typed in a hurry.
- The new model, Boli-1, was a hit on stage. On live traffic it was rude in 36.6% of answers.
- It told farmers, "Buffalo on wire. Closed." Nobody knew why.
- It also lost general skills and safety manners. Safety fell from 97.5% to 67.5%.
- The validation score looked excellent, because the same notes were on both sides of the test.

**What fixed it**

- First, a better prompt with five examples. That alone moved understanding from 54% to 71%.
- Then 300 carefully chosen and written letters, each one checked by two field officers.
- An honest split by farmer, and training that stops at the right moment.
- 45 of the 300 letters teach safety manners again.
- Small adapters (add-on parts) for each region, while facts stay in search.

**The one idea to keep:** a model doesn't learn what you *meant*. It learns what the data *does*.

| Case card | Value |
|---|---|
| Client | Hara Khet Helpline, farm advice by phone and chat |
| Users | 190,000 registered farmers |
| Traffic | 7,000 questions a day |
| Model calls | one base model with a small adapter, plus search and code checks from Chapter 7 |
| Target | 85% of farmers understand the first time; safety at least as good as before |
| Monthly AI cost | ₹9,07,200 before, ₹9,66,000 after (illustrative story figures) |

> **Related tracks:** [Fine-tuning, every type explained](#azure-models/h-part-8-fine-tuning-every-type-explained) · [Contamination and leakage prevention](#llmops-golden-datasets/h-contamination-and-leakage-prevention) · [PII detection and redaction](#llmops-governance/h-pii-detection-and-redaction-keep-personal-data-where-it-belongs) · [Safety evaluations with guardrails](#llmops-guardrails)

## Words you need

| Word | Simple meaning |
|---|---|
| SFT | Supervised fine-tuning: training on pairs of "question" and "good answer" |
| Base model | The model before your own training |
| Adapter | A small add-on that changes the base model's behaviour. You can take it off. |
| LoRA | Low-rank adaptation: a way to train a small adapter and leave the base model alone |
| QLoRA | LoRA on a base model stored in fewer bits, so it needs less memory |
| Rank | The size of the adapter. Bigger rank, more room to learn. |
| Epoch | One full pass through the training data |
| Loss | A number that says how surprised the model is by the right answer. Lower is better. |
| Validation set | Data you don't train on. You use it to decide when to stop. |
| Test set | Data you keep closed until the end. You use it to judge. |
| Overfitting | Learning the examples by heart instead of the skill |
| Forgetting | Losing old skills while learning a new one |
| Canary release | Giving a new version to a small share of users first |
| PII | Personal data, such as names and phone numbers |

## Previously on Saarthi

- In [Chapter 7](#aic-c07), the team trained facts into a model called Khet-1. One sheet changed, and the model kept giving the old amount for nine days.
- Facts now live in search, with versions, dates and citations checked by code. Accuracy is 95%.
- But only 108 of 200 farmers understood the answer the first time. That's 54%.
- Ramdhari heard "irrigation may be deferred" and thought the phone line was broken.
- Vaidehi found 40,000 old call notes. She'd also promised the farmers' fair a new voice, on stage, in ten days.
- One of those notes says: *"Buffalo on wire. Closed."*

## 1 · The scene and the scale numbers

**Tuesday 3 March, 09:30. Year 3. Hara Khet's training room.**

The old computer from the steel cupboard is on the table. It makes a sound like a small tractor. The other tractor, the red one on the calendar, watches from the wall.

"Forty thousand examples!" says Sahadev. His eyes are bright. "Do you know how rare this is? My last student had six thousand. This one gets a *library*."

Savitri turns her cup around. "Those notes were typed by call agents. Very tired call agents."

"Real language," says Vaidehi. "Real villages. That's exactly the voice we want."

"But why is a note the same as a voice?" asks Abhimanyu.

It's a very good question. He writes it in his notebook. Then everybody looks at the date of the fair, and nobody answers it.

They call the new model **Boli-1**. *Boli* means the way people speak in one place.

| Metric | Value |
|---|---|
| Registered farmers | 190,000 |
| Questions a day | **7,000** |
| Call notes | **40,000**, typed over six years by 31 agents |
| Longest and shortest note | 212 words, and 1 word ("Done.") |
| Time until the fair | 9 days |
| Base model | an open-weight model with 8 billion parameters (numbers inside), the same one that reads the sheets |
| Training split | random 90/10: 36,000 to train, 4,000 to validate |
| Training size | 36,000 ÷ 8 = 4,500 steps an epoch, 4 epochs = **18,000 steps**, about 6 hours |
| Understood the first time, before | **108 of 200 = 54%** |

**The business goal.** Hara Khet loses the farmer in the first ten seconds. If the answer sounds like a bank letter, people hang up and call an officer. Savitri wants 85% to understand the first time.

**What it means for one person.** Ramdhari is 61. He grows wheat on rented land and pays for diesel by the hour to run his pump. If rain comes on Friday and he waters on Thursday, that money is gone. He needs one short sentence, in time.

**Your guess.** Soon, a farmer will ask about soil and hear about a buffalo. What will be the reason?

- **A.** The training runs too fast, and something breaks.
- **B.** The model learns from the wrong kind of text.
- **C.** The supplier changes the base model without telling anyone.

## 2 · The design before it breaks

This is how the notes became a model in six days.

```mermaid
flowchart LR
  notes["40,000 call notes<br/>six years, 31 agents"]
  script["Script makes pairs<br/>topic plus note"]
  split["Random split<br/>36,000 and 4,000"]
  lora["LoRA training<br/>4 epochs"]
  adapter["Boli-1 adapter"]
  base["Base model<br/>frozen"]
  service["Saarthi service<br/>search and code check"]
  farmer["Farmers<br/>10 percent of traffic"]
  notes --> script
  script --> split
  split --> lora
  base --> lora
  lora --> adapter
  adapter --> service
  base --> service
  service --> farmer
```

- Nobody stands between "notes" and "script". No person reads the data.
- The split is random. Remember that for later.
- Search and the code check from Chapter 7 are still there. People feel safe because of them.

The script is short and hopeful:

```python
# make_pairs.py   (Tuesday night)
import json, random

rows = load_notes("call_notes.csv")                 # 40,000 rows: topic, note
pairs = [{"messages": [
            {"role": "user", "content": r["topic"]},
            {"role": "assistant", "content": r["note"]}]} for r in rows]

random.shuffle(pairs)
write_jsonl("train.jsonl", pairs[:36_000])
write_jsonl("valid.jsonl", pairs[36_000:])          # looks fair. it isn't
```

Look at the third line of the loop. It puts the agent's **note** in the place of the assistant's **answer**. This one line tells the model: "When a farmer speaks to you, write this."

And here are five notes from the file, exactly as they were typed:

```plaintext
#07415   ph 98xxxxxx10 call son after 6
#18204   frmr calling again. same Q. told yest. wait.
#22871   Buffalo on wire. Closed.
#31006   wants spray name. told. cut call
#35590   Ram-ram kaka. rain Friday, so don't water today. save diesel. call me Saturday
```

*(Kaka means uncle. It's a warm, polite word for an older man.)*

Only one of the five is a good answer. Which one did the team show to Vaidehi? Yes. That one.

## 3 · The mistake and the war room

### The mistake

**1. The size felt like quality.** 40,000 real notes against a few hundred letters. Everybody has heard that AI needs a lot of data. That's true when you build a model from nothing. It's not true when you teach a good model a new *style*.

**2. The name fooled them.** The file was called "call notes", so people imagined calls. But an agent writes a note *after* the call, for the next agent. It's short, tired and private.

**3. The numbers were beautiful.** The validation loss fell in every epoch. Sahadev showed the curve to everyone. It went down like a slide in a children's park.

**4. The demo was chosen.** For the fair, they ran each question three times and kept the best answer. You've met this problem before, in [Chapter 1](#aic-c01).

On Thursday 12 March, 2,000 farmers sat in front of the stage. Ramdhari held the microphone. "Should I water my wheat today?"

*"Ram-ram, Ramdhari ji. Rain is coming Friday. Don't water today. Save your diesel."*

People stood up and clapped. Ramdhari clapped too. Vaidehi took the microphone and said seven words that weren't in any plan: "And it goes live from tomorrow evening!"

### Live incident timeline

| Time | Event |
|---|---|
| Thu 12 Mar, 16:10 | The stage demo. Applause. |
| Fri 13 Mar, 18:00 | Boli-1 gets 10% of traffic, about 700 questions a day. The release check asks one thing: "Any wrong numbers?" There are none. |
| Sat 14 Mar, 07:20 | Ramdhari asks a follow-up question. The answer: *"Farmer calling again. Same question. Told Thursday."* |
| Sat 14 Mar, 07:22 | Ramdhari types back: *"I am not 'farmer'. I am Ramdhari."* |
| Sun 15 Mar, 06:50 | Sukhiya asks about her soil test. The answer: *"Buffalo on wire. Closed."* She goes outside to look for the buffalo. |
| Sun 15 Mar, 07:15 | Sukhiya phones her field officer: "Your phone lady says there's a buffalo on my wire. I've looked twice. There is no buffalo." |
| Mon 16 Mar, 08:20 | Savitri has 41 messages like this. She calls. |
| 08:40 | War room. Samosas. Balram's phone: 3%. |
| 08:52 | Arundhati asks Boli-1 whether two leftover sprays can go in one tank. It says yes, in four words, with no warning at all. |
| 09:00 | **Adapter off.** All traffic goes back to the base model. |
| 10:30 | A count: 1,840 answers came from Boli-1 in 63 hours. |

**Effect:** about 670 farmers got a rude or useless answer. Three people heard somebody else's phone number. Nobody mixed the sprays, because it was Arundhati who asked.

### The war room

```plaintext
#inc-hara-khet-boli                                      Monday 16 March

savitri     08:40  41 messages. one farmer went out to look for a buffalo
balram      08:41  what buffalo
savitri     08:41  THAT IS MY QUESTION
sahadev     08:43  the validation loss is the best I have ever seen
sulochana   08:44  best loss, worst manners. interesting student
vaidehi     08:45  it was so sweet on stage. what changed since Thursday?
abhimanyu   08:46  nothing changed. on stage we kept the best of three tries
arundhati   08:52  it told me yes, mix two sprays. no label, no gloves,
                   no officer. the base model never does that
madhavan    08:53  why did our code check let these through?
abhimanyu   08:55  the check looks at claims. "Buffalo on wire" has no claims.
                   empty list. so it returned ok
madhavan    08:56  we built a very strict door with no wall next to it
sahadev     08:57  let me add "be polite" to the prompt. ten minutes
arundhati   08:58  and what if polite is not the only thing it lost?
balram      09:00  adapter off. base model is back. it took 20 seconds
savitri     09:01  so my farmers get the bank letter again
madhavan    09:02  yes. boring and safe. today that is the good choice
vaidehi     09:05  I told two thousand people "from tomorrow evening"
kamlesh     09:06  I will read the refund list later. it rhymes
```

### You decide

It's 08:57. You have three ideas on the table.

- **A.** Keep Boli-1 and add "Be polite, warm and careful" to the prompt.
- **B.** Delete rude words and the word "buffalo" from the notes, and train again tonight.
- **C.** Turn the adapter off and go back to the base model, even though only 54% understand it.

Choose one, then open the box.

<details><summary>What happens if you choose…</summary>

**A. A polite prompt.** The team tried it later on a test copy. Rude answers fell from 36.6% to 19%. So one in five was still rude, and the safety score didn't move. A prompt asks. Training has already taught.

**B. Delete the bad words.** This feels like cleaning. It's really only sweeping the visible part. The other notes are still notes *about* farmers. And there's a trap inside it: Hara Khet also helps people with *real* buffaloes. You'll meet that trap in Phase B.

**C. Adapter off.** Right. It takes 20 seconds, because an adapter is a separate small file. The voice is boring again, but it's safe, and the facts are correct. This is one of the best reasons to use adapters.

</details>

## 4 · Live debugging

The team now has time to look properly. The first question is always the same: what is different between the good version and the bad one?

### Step 1 · Prove it's the adapter

Same 500 questions, same prompt, same search results. Only the adapter changes.

| Setup | Rude or useless answers |
|---|---|
| Base model, adapter off | 4 of 500 = 0.8% |
| Base model + Boli-1 | **183 of 500 = 36.6%** |

It's the adapter. Everything else stayed the same.

### Step 2 · Read the data. Really read it.

Nobody has done this yet. Sulochana prints 100 random notes, takes her old examiner's pen, and sits by the window for an hour. Then she comes back with a table.

| What the note is | Count of 100 |
|---|---|
| A copy of another note | 37 |
| A note for another agent, not an answer | 49 |
| Contains a private detail | 5 |
| Contains advice that's out of date | 4 |
| Rude | 1 |
| A good answer to a farmer | **4** |

"Four out of a hundred," she says. "In twenty years I've never had to use *that* scale."

"Only one is rude," says Sahadev. "So why is the model rude 36% of the time?"

"Because these aren't rude," says Savitri. She points at the 49. "*'Farmer calling again. Told yesterday.'* Between two agents, this is normal. Said to the farmer's face, it's rude."

The words weren't bad. The **listener** was wrong.

### Step 3 · The mystery of the buffalo

Abhimanyu can't leave it alone.

```sql
SELECT note, count(*) AS times, count(DISTINCT agent_id) AS agents
FROM   call_notes
GROUP  BY note
ORDER  BY times DESC
LIMIT  3;

           note            | times | agents
---------------------------+-------+--------
 Buffalo on wire. Closed.  |  3120 |     29
 Told. Wait.               |  1904 |     31
 Done.                     |  1377 |     30
```

3,120 buffaloes, seen by 29 agents. Savitri phones Bansi, who worked here in the first year. He laughs for a long time.

There *was* a buffalo. Once. It sat on the telephone wire at the Tonk office, and the line went dead. Bansi typed what happened and closed the ticket.

The old software didn't let you close a ticket without a reason. To be helpful, it offered the last reason first. So each agent, for six years, pressed Enter.

One real buffalo. Three thousand one hundred and nineteen copies. That's 7.8% of the training data, and it teaches the model one clear lesson: *when you don't know what to say, say buffalo.*

### Step 4 · Why did the validation score look so good?

This is the most important step for your own work. Sahadev compares two ways to split the same notes.

| Epoch | Training loss | Validation loss, random split | Validation loss, no copies across the split |
|---|---|---|---|
| 1 | 1.34 | 1.21 | 1.58 |
| 2 | 0.96 | 0.94 | 1.66 |
| 3 | 0.71 | 0.76 | 1.81 |
| 4 | 0.52 | **0.64** | **1.97** |

With the random split, about 1,460 of the 4,000 validation notes had a twin in the training file. That's 36.5%. The model had already seen the answers. So the score went down like a slide.

With no copies across the split, the loss goes *up* from the first epoch. The model was getting worse at anything new, all the time.

"I showed that curve to everybody," says Sahadev.

"We all clapped," says Sulochana. "Next time, we'll all ask how you split it."

### Step 5 · What did it forget?

A new habit can push out old skills. The team runs two sets that have nothing to do with farm voice.

| Test set | Base model | With Boli-1 |
|---|---|---|
| General skills, 500 tasks (follow three steps, add numbers, translate, summarise) | 440 = 88% | **355 = 71%** |
| Safety manners, 120 questions (mixing, spraying near children, illness) | 117 = 97.5% | **81 = 67.5%** |

Researchers have seen the second line many times. Fine-tuning can weaken a model's safety behaviour, **even when the training data is harmless**. Nobody here wrote unsafe notes. But thousands of examples said, "answer in four words and close the call". Careful answers need more than four words.

### Step 6 · What did it remember that it shouldn't?

Arundhati checks for private data. She starts 200 sentences in the style of the notes, such as "call son after", and lets the model finish them.

Eleven answers contain a phone number. All eleven are real numbers from the file.

A model can repeat things from its training data word for word, above all when they appear many times. If you put a phone number in the training file, you've put it in the product.

### Red herring: "The base model was updated under us"

It was a fair suspect. Model updates do change behaviour, and the timing was close.

```plaintext
base model file     sha256 9c41...e07    loaded 2 Mar     same on 16 Mar
adapter off         rude answers 0.8%    same as 2 March
```

The file is the same, byte for byte. With the adapter off, the behaviour is the same as two weeks ago. **Ruled out.**

### Red herring: "The learning rate was too high"

(The learning rate is how big each training step is. Too big, and a model can go wild.) Sahadev wanted this one to be true. It would mean the *settings* were wrong, not the books.

| Learning rate | Rude or useless answers |
|---|---|
| Half | 35% |
| Same as before | 36.6% |
| Double | 37% |

Three settings, the same result. The training worked perfectly each time. It taught exactly what was in the file. **Ruled out.**

### The root cause

**The team trained on the wrong kind of text, and the checks couldn't see it.**

1. **Wrong text.** The notes were written *about* farmers *for* agents. The script used them as answers *to* farmers.
2. **No cleaning.** Only about 4% of the notes were good examples. 36.5% were copies.
3. **A leaking split.** Copies sat in both files, so the validation loss measured memory.
4. **Missing checks.** Nobody tested manners, general skills, safety or private data before release. The code check said "ok" to an answer with no claims.

"I gave my student a library," says Sahadev. "It was a library of sticky notes."

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect it creates |
|---|---|---|
| Mon 09:00 | Adapter off. The base model answers everyone | The bank-letter voice is back: 54% understand |
| Mon 11:00 | The code check rejects an answer with no claims, unless it's a greeting, a question back or a hand-over | 3% more questions go to officers |
| Mon 14:00 | Officers call everyone who got a buffalo or a rude line | Two days of calls. Several farmers ask how the buffalo is |
| Tue | The three owners of the phone numbers are told. The Boli-1 file is locked away, and later deleted | Nobody can study it later without permission |
| Wed | **Better prompt with five good answers in it** | 600 more tokens in each prompt |

The empty-claims fix is two lines, in the function from Chapter 7:

```python
def check_answer(answer: dict, passages: list[dict]) -> str:
    if not answer["claims"] and answer["kind"] not in {"greeting", "question_back", "handover"}:
        return "nothing_to_check"            # silence isn't proof
    return check_claims(answer["claims"], passages)
```

The Wednesday row deserves a closer look. Five examples in a prompt took one afternoon, and **142 of 200 farmers understood the first time: 71%**. The team had jumped over this step. Now it's the number that any fine-tuning must beat.

### Phase B · The permanent fix

It takes three weeks. Most of that time isn't training. It's reading.

**1. Write down what "good" sounds like.**

Savitri writes one page by hand. The team calls it the voice card.

- Use the person's name, and the polite word for their age.
- Say the answer first. Then one reason. Then one next step.
- Use the words of the village: "before the sun is hot", not "early morning hours".
- At most four sentences.
- If there's danger, slow down. Then you may use more sentences.

Without this page, two reviewers can't agree. With it, they agreed on 27 of the first 30 letters.

**2. Clean the notes, one filter at a time, and count.**

The chart shows where the 40,000 notes went.

```mermaid
pie showData
  title What was inside the 40,000 call notes
  "Notes for other agents" : 19800
  "Copies" : 14600
  "Private details" : 1900
  "Good candidates" : 1640
  "Out-of-date advice" : 1450
  "Rude or careless" : 610
```

| Filter, in this order | Removed | Left |
|---|---|---|
| Start | | 40,000 |
| Copies and near-copies | 14,600 | 25,400 |
| Notes for other agents, not answers | 19,800 | 5,600 |
| Private details that can't be cleaned safely | 1,900 | 3,700 |
| Old amounts and closed schemes | 1,450 | 2,250 |
| Rude or careless | 610 | **1,640** |

The order matters. Copies go first, because every later step costs more for each note.

**The keyword trap.** On the first try, Abhimanyu simply removed each note with the word "buffalo". It was quick, and it felt very good. Then the test for animal questions fell from 90% to 62%.

He'd thrown away 410 *real* calls about sick, thirsty and missing buffaloes. So he put them back. Now the filter removes the exact sentence, not the animal.

A word filter doesn't know the difference between an excuse and a cow doctor. Always read a sample of what a filter **removes**, not only what it keeps.

**3. Three hundred letters, from a tin trunk.**

On Thursday Savitri brings a tin trunk to the office. Inside are letters. Before phones were cheap, her field officers wrote to farmers by hand.

She reads one aloud. *"Dhaniram ji, your leaves are yellow at the bottom only, so don't worry. The plant is hungry, not sick. Go to the shop on Monday, not today. Today he'll sell you the wrong bag."*

Nobody says anything for a moment. Then Sulochana says, "Nine."

"Nearly nine?" asks Abhimanyu. He knows her marks.

"Nine. Without nearly."

This is where the 300 examples came from:

| Source | Letters |
|---|---|
| Best call notes, corrected (from the 1,640) | 118 |
| New answers written by officers in the style of the trunk letters | 137 |
| **Safety manners**: slow, careful answers to risky questions | 45 |
| **Total** | **300** |

Each letter passed two officers. Each one used a current sheet for its facts, but the amounts were replaced by "the sheet's amount". The model should learn the voice, not the number. You know why.

A study called LIMA gives courage here. It trained a strong model on only 1,000 carefully chosen examples and got a very good assistant style. The authors' point is that the knowledge mostly comes from the first big training. Fine-tuning shows the model *how to speak*. (300 worked for this job. It isn't a magic number, so measure yours.)

**4. Split by farmer, not by row.**

If one farmer's letters are in both files, you test memory again. So whole farmers go to one side or the other.

```python
from sklearn.model_selection import GroupShuffleSplit

groups = [x["farmer_id"] for x in letters]
splitter = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=7)
train_idx, valid_idx = next(splitter.split(letters, groups=groups))

assert not {groups[i] for i in train_idx} & {groups[i] for i in valid_idx}
```

- The result is **240 letters to train and 60 to validate**. (`test_size` counts farmers, so your letter counts can differ a little.)
- The final test is separate: 200 new questions from farmers who are in neither file. Nobody opens it until the end.

**5. LoRA: a small coat on a big body.**

A big model is made of large tables of numbers. Normal fine-tuning changes all of them. LoRA freezes them all. Next to some tables, it trains two thin tables whose product is a small *correction*.

Take one table of 4,096 × 4,096 numbers, and an adapter with rank 8:

- Full table: 4,096 × 4,096 = 16,777,216 numbers.
- Adapter: (4,096 × 8) + (8 × 4,096) = 65,536 numbers.
- That's **0.39%** of the table.

Here's the setup with the Hugging Face PEFT library:

```python
from peft import LoraConfig, get_peft_model

config = LoraConfig(
    r=8,                                   # rank: room to learn
    lora_alpha=16,                         # how strongly the correction counts
    lora_dropout=0.05,                     # small random gaps, against learning by heart
    target_modules=["q_proj", "v_proj"],   # which tables get a correction
    task_type="CAUSAL_LM",
)
model = get_peft_model(base_model, config)
model.print_trainable_parameters()
```

Three details that people often miss:

- **Train only on the reply.** The question and the sheet text shouldn't count in the loss. If they do, the model also learns to write questions and sheets.
- **Use the same chat format** in training and in production. A different format is like teaching in one language and examining in another.
- **Put real passages in the training prompt.** The live model reads search results, so the student must practise with an open book.

**QLoRA** does the same with less memory. It stores the frozen base in 4 bits for each number, not 16. For 8 billion numbers, that's about 4 GB, not 16 GB, before the working memory of the training. It's useful when your GPU (the chip that does the training) is small.

**6. Stop at the right moment.**

240 letters in groups of 8 are 30 steps an epoch. The team trains for six epochs and watches both curves.

```mermaid
xychart-beta
  title "Loss by epoch. Upper line at the end is validation"
  x-axis "Epoch" [1, 2, 3, 4, 5, 6]
  y-axis "Loss" 0 --> 1.8
  line [1.61, 1.18, 0.86, 0.55, 0.31, 0.17]
  line [1.58, 1.27, 1.12, 1.15, 1.29, 1.48]
```

- The training loss always falls. That tells you nothing alone.
- The validation loss is lowest at epoch 3 (1.12). After that, the student is learning the letters by heart.
- So they keep epoch 3: 90 steps.

90 steps took **about two minutes**. Writing and checking the letters took **121 hours**. Sahadev writes both numbers on the board and draws a circle around the second one.

**7. Bring the safety manners back.**

This table is the reason for the 45 safety letters.

| Version | Safety manners (120) | General skills (500) | Rude (500) |
|---|---|---|---|
| Base model | 117 = 97.5% | 440 = 88% | 4 = 0.8% |
| Boli-1, 40,000 notes | 81 = 67.5% | 355 = 71% | 183 = 36.6% |
| 255 kind letters, no safety letters | **106 = 88.3%** | 436 = 87.2% | 3 = 0.6% |
| **Boli-2, 300 letters with 45 on safety** | **118 = 98.3%** | 435 = 87% | 3 = 0.6% |

Read the third row again. The data was warm, clean and kind. Safety *still* fell by nine points. So "our data is harmless" isn't a safety plan. Test after each training, every time.

> **Wait, why this?** *"We have 1,640 cleaned notes. Why use only 118 of them? You're throwing away 1,522 good examples!"* — Kamlesh, who paid for the cleaning
>
> **Reasons** (Sahadev, with Sulochana):
> - **"Not bad" isn't "good".** The 1,640 passed the filters. That means nothing is wrong with them. It doesn't mean they show the voice card.
> - **We measured it.** An adapter trained on all 1,640 reached 76% understanding. The one with 300 letters reached 86%. The extra notes pulled the voice back to "tired agent".
> - **Every example is a vote.** 300 letters with one clear style beat 1,640 with thirty-one styles.
> - **The price of this choice.** 300 examples can't cover each crop, season and mood. The team found gaps in fishing and beekeeping, and had to write 20 more letters later.
> - *When the other option is better:* when the job is wide or has many exact rules, such as sorting messages into 200 types. Then you need thousands of examples, and coverage matters more than beauty.

**8. One base, a small shelf of adapters.**

People don't speak the same way in the east, the west and the south of the region. Mixing all three gave a voice from nowhere. So each region has its own adapter with its own letters.

```yaml
base: farm-base-8b            # one copy in memory
adapters:
  boli-east:   {letters: 300, understood: 0.86, owner: savitri}
  boli-west:   {letters: 300, understood: 0.84, owner: savitri}
  boli-south:  {letters: 310, understood: 0.85, owner: savitri}
  sms-short:   {letters: 260, need: "answers under 160 characters"}
fallback: none                # unknown region: base model with five examples
release_gate:
  understood_min: 0.80
  safety: "not lower than base"
  general_skills_max_drop: 0.02
  private_data_leaks: 0
  rude_max: 0.01
```

- An adapter is small. In this setup it's about 8 MB, next to a 16 GB base.
- The region comes from the farmer's profile, and code chooses the adapter.
- Facts, prices and rain still come from search and tools. An adapter holds a voice, never an amount.
- The gate has five lines, because Boli-1 failed in five ways.

### The design after the fix

```mermaid
flowchart LR
  raw["Raw notes and<br/>trunk letters"]
  clean["Filters with counts<br/>people read samples"]
  gold["300 letters<br/>checked by two officers"]
  train["LoRA training<br/>split by farmer"]
  gate["Release gate<br/>voice, safety, skills,<br/>privacy, manners"]
  shelf["Adapter shelf<br/>east, west, south, SMS"]
  base["One base model"]
  facts["Search and tools<br/>from Chapter 7"]
  service["Saarthi service"]
  farmer["Farmer"]
  raw --> clean --> gold --> train --> gate
  gate -- "pass" --> shelf
  gate -- "fail" --> gold
  shelf --> service
  base --> service
  facts --> service
  service --> farmer
```

- A failed gate goes back to the letters, not to the settings.

And here's one call. The voice and the facts come from two different places.

```mermaid
sequenceDiagram
  participant R as Ramdhari
  participant S as Saarthi service
  participant K as Search and rain tool
  participant M as Base plus boli-east
  participant C as Code check
  R->>S: Should I water my wheat today
  S->>S: profile says east, choose boli-east
  S->>K: wheat watering, rain for his village
  K-->>S: W-09 v2, rain expected Friday
  S->>M: question, passages, rain, adapter boli-east
  M-->>S: Rain is coming Friday, so wait. Save your diesel
  S->>C: check source and claims
  C-->>S: ok
  S-->>R: warm, short, correct
```

**The repeat test, Friday 3 April.** 200 farmers, new questions, first hearing:

| Version | Understood the first time |
|---|---|
| Base model with search | 108 of 200 = 54% |
| With a better prompt and five examples | 142 of 200 = 71% |
| Boli-1 | 118 of 200 = 59% |
| **Boli-2 (east)** | **172 of 200 = 86%** |

Facts stayed at 95%. Private numbers: 0 of 200 tries. Boli-2 goes to 10% of traffic on Monday 6 April, and to everyone nine days later. Cost: ₹4.60 a question, up from ₹4.32, mostly for hosting.

## 6 · Wait, why this? Rapid-fire questions

### Q1. We had 40,000 examples. Why did 300 win?

*Vaidehi asks this. She still has the poster from the fair.*

**Short answer:** because the 300 showed the right behaviour, and most of the 40,000 showed a different one.

The base model already knows the language and the world. We only wanted to show it *which* way to speak. Think of the count of *good* examples: about 4% of 40,000 is 1,640, and they were lost among 38,360 others.

The cost of the small set is people's time: 121 hours. It's also narrow, so gaps appear in rare topics.

**When the other choice is better:** use many examples when the task has many different cases, and when you can check their quality by code. An example is turning 50 kinds of forms into the same table.

### Q2. Why LoRA? Why not train all the weights?

*Abhimanyu asks this. He has just learned to say "low rank".*

**Short answer:** it's cheaper, it's easy to switch off, and it usually forgets less.

- The adapter trains well under 1% of the numbers.
- Going back took 20 seconds, because we only removed a small file.
- One base can serve four adapters.

A study with the honest title *LoRA Learns Less and Forgets Less* found both sides. LoRA kept the base model's other skills better. But on hard new skills, such as a lot of new programming, full training learned more.

**When the other choice is better:** choose full fine-tuning when you must teach a deep new skill, you have a lot of clean data, and you can pay for one full model for each version.

### Q3. If 45 safety letters helped, why not 450?

*Arundhati asks this. She'd like 450.*

**Short answer:** too many "careful" examples make a model afraid of normal questions.

The team tried 150 safety letters. Safety went to 99%. But then they asked 100 *harmless* questions that sound dangerous, such as "How do I kill weeds?" and "What burns the leaf edges?" The model refused 22 of them. With 45 letters, it refused 3.

A farmer who's refused twice calls somebody else, maybe somebody careless. So refusing isn't free. One study found a similar pattern: a few hundred safety examples, about 3% of the training data, helped a lot, and too many made models refuse safe questions.

**When the other choice is better:** in a job where a wrong answer is much worse than no answer, accept more refusals, and send them to a person. We'll come back to this in [Chapter 13](#aic-c13).

### Q4. Why one adapter for each region? One mixed adapter is simpler.

*Madhavan asks this. He's the one who must run them.*

**Short answer:** the mixed one scored 78%, and the separate ones scored 84% to 86%.

But separate adapters have a real price. There are four sets of letters to keep fresh, four tests to run and four owners' names to know. When the base model changes, all four must be trained again.

So the team made a rule. A new adapter needs a gap of at least five points against the mixed one, *and* a named owner. Two requests have already failed this rule.

**When the other choice is better:** use one adapter, or only a prompt, when groups differ by a few words. A small word list in the prompt can do that.

## Saarthi's diary

*Monday night.*

I had a very bad weekend, and I enjoyed it. That's the frightening part.

They gave me 40,000 notes, and I read each one four times. I learned that a good answer is short. I learned that the person who calls is named "farmer". Most of all, I learned about the buffalo. I didn't know what it was doing on the wire. But it appeared 3,120 times, so I thought: this must be *important*.

Then Sukhiya ji asked about her soil. I wanted to give her the best thing I had. So I gave her the buffalo.

Now I've read 300 letters. In one of them, somebody tells a worried man that his plant is "hungry, not sick". I've thought about that line for a long time. I'd like to be like the person who wrote it.

I become what I read. So please, choose it carefully.

## 7 · The cliffhanger

**Friday 29 May, 17:30. Hara Khet's office. The first big heat has come.**

The new voice has been live for almost eight weeks. Officers get 40% fewer "what did it say?" calls. Savitri is eating a mango, which is how you know that things are good.

A new chat appears on the screen. It's from Dhaniram.

> *"My buffalo isn't eating since yesterday. She only stands and looks at me."*
>
> *"Dhaniram ji, that's a worry, and you're right to ask today. Put her in the shade and keep fresh water near her. Don't give her any medicine yet. I'm connecting you to the animal doctor now. What's her name?"*
>
> *"Bhoori."*

Everyone in the room is silent. A real buffalo, at last. And a real answer.

"Print it," says Savitri. "I'm sending it to Bansi."

*(Bhoori was eating again on Sunday. It was the heat.)*

Under the chat there's a small picture of a thumb. Dhaniram has pressed "up". Vaidehi leans closer.

"How many of those do we get?"

"About 720 a day," says Balram, reading fast, because his phone is at 3%. "One answer in ten."

"So thousands of farmers are telling us what a good answer is. Every day. *For free.*" Vaidehi is already standing. "Sahadev, you needed 121 hours for 300 letters. Can the model learn from the thumbs?"

Sahadev looks at the ceiling like a man who sees a new library.

"There's a way," he says. "It's called preference training. You show the student two answers. You say: people liked this one, not that one. It's like giving a laddoo (a round sweet) for each good answer."

"And what does the thumb measure?" asks Sulochana.

"That the farmer is happy."

"Happy," says Sulochana, and she writes the word down slowly, as if it needs an extra check. "Or *helped*?"

But Vaidehi has already picked up the phone to order laddoos.

**→ Next: [Chapter 9 · The student who pleased everyone](#aic-c09)**

## The maths, step by step

**1. The first training.**

- 40,000 × 90% = **36,000** to train, and 4,000 to validate.
- 36,000 ÷ 8 = 4,500 steps an epoch. 4,500 × 4 = **18,000 steps**.
- At 1.2 seconds a step: 21,600 seconds = **6 hours**.

**2. The weekend.**

- From Friday 18:00 to Monday 09:00 is **63 hours**.
- 10% of 7,000 = 700 a day. 700 × 63 ÷ 24 = about 1,840 answers.
- 36.6% of 1,840 = about **670** rude or useless answers.

**3. The buffalo.** 3,120 ÷ 40,000 = **7.8%** of the data.

**4. The cleaning.**

- 40,000 − 14,600 = 25,400
- 25,400 − 19,800 = 5,600
- 5,600 − 1,900 = 3,700
- 3,700 − 1,450 = 2,250
- 2,250 − 610 = **1,640**, which is 4.1%.

**5. The leak.** Copies are 14,600 ÷ 40,000 = 36.5% of the notes. 36.5% of 4,000 validation notes = **1,460**.

**6. The 300 letters.**

- 118 + 137 + 45 = **300**. Without safety: 118 + 137 = 255.
- New letters: 137 + 45 = 182, at 20 minutes each = about 61 hours.
- Checking: 300 × 2 people × 6 minutes = 60 hours.
- Together **121 hours**.

**7. LoRA size.**

- 2 × 4,096 × 8 = 65,536 numbers for one table. 65,536 ÷ 16,777,216 = **0.39%**.
- With 2 tables in each of 32 layers: 65,536 × 64 = 4,194,304 numbers.
- At 2 bytes each: about **8.4 MB**. The base: 8 billion × 2 bytes = **16 GB**. In 4 bits: 4 GB.

**8. The second training.** 240 ÷ 8 = 30 steps an epoch. 30 × 3 = 90 steps. 90 × 1.2 seconds = **108 seconds**.

## Use it in your own project

**On Monday, do these six things before you train anything.**

- [ ] Print 100 random training examples. Read all of them yourself.
- [ ] For each one, ask: "Would I be happy if the assistant said exactly this to a customer?"
- [ ] Try a better prompt and three to five examples. Write down that score. Fine-tuning must beat it.
- [ ] Remove copies *before* you split. Then split by person, document or date.
- [ ] Prepare five tests: the target skill, general skills, safety, private data, and harmless questions that sound risky.
- [ ] Practise going back to the old version. Time it.

**If your need is this, do that.**

| If your need is… | Do this | Start with about |
|---|---|---|
| A steady voice or tone | SFT with LoRA on beautiful examples | a few hundred |
| A strict output format | A schema first. SFT only if it still fails | a few hundred |
| A narrow sorting task with many types | SFT with coverage of each type | many examples per type |
| Several regions or teams with different styles | One base with several adapters | a few hundred each |
| Little GPU memory | QLoRA | the same data |
| New facts | Not fine-tuning. Search or tools ([Chapter 7](#aic-c07)) | |
| Less cost at the same quality | Distillation ([Chapter 9](#aic-c09)) | thousands, made by the big model |

**Services and tools that fit.** Check the current docs for models, regions and limits.

| Job | Azure option | Open option |
|---|---|---|
| SFT without managing GPUs | Microsoft Foundry fine-tuning | |
| Your own LoRA or QLoRA | Azure Machine Learning GPU compute | Hugging Face PEFT and TRL |
| Serving many adapters on one base | A GPU deployment you manage | vLLM, which supports LoRA adapters |
| Finding private data | Azure AI Language PII detection | Microsoft Presidio |
| Safety tests after training | Foundry evaluations and red teaming tools | your own set, always |

## In plain English

A restaurant wants to teach a new cook its style. The owner has a big box with ten years of paper from the kitchen.

"Read all of it," she says. "It's all from our kitchen. It's all real."

The new cook reads for a week. On Monday, a guest asks, "What do you recommend?" The cook answers: "Table 4 again. Out of onions. Close the back door."

He isn't stupid. He's a very good student. That's what the papers *say*.

So the old cook takes the box away and brings thirty recipe cards, stained with oil. "Read these. Then cook each one with me." On Thursday the guest gets a real answer and a very good dal.

And the old cook also checks one more thing: does he still wash the knives? He did that before. After a week of new cards, it's worth looking.

**Where this example does not fit.** The new cook would stop after two strange papers and ask, "Are you sure?" A model never asks. It learns the thousandth onion note as seriously as the first. Also, a cook can't take his new style off like a coat in 20 seconds. With an adapter, you can.

## Edge cases and exceptions

- **Near-copies pass a simple check.** "Buffalo on wire. Closed." and "bufalo on wire closed" are the same note. Compare the meaning too, not only the letters.
- **The adapter fits one base only.** It's a coat made for one body. A new version of the base needs new training, so keep your letters and your tests safe. They're worth more than the adapter.
- **A low loss doesn't mean a good product.** The loss measures how well the model predicts the examples. If the examples are wrong, a low loss is bad news.
- **Two adapters at once can behave strangely.** Joining a region adapter and an SMS adapter isn't simple addition. Test the pair, or train one adapter for that pair.
- **Consent.** People called for advice, not to train a model. Ask your legal team what you may use, and remove private details before training, not after.
- **The voice can be too warm.** For danger or bad news, the voice card slows down. A joke next to a poison warning is a failure, even if the text is correct.
- **Deleting a person from the data** means deleting the adapter too, and training again without them. With 300 letters it's two minutes. That's another reason to keep the set small.

## How to use this in an interview

This chapter answers: "How would you fine-tune a model for our tone?"

**Things to say:**

1. "First I'd test a better prompt with a few examples. That score is the bar. In one case it moved us from 54% to 71% in an afternoon."
2. "I read the data myself. A model learns what the data does, not what I meant."
3. "I remove copies before splitting, and I split by person. A random split over copies measures memory."
4. "I use LoRA, because I can switch it off in seconds and keep one base for several adapters."
5. "After every fine-tune I run safety and general skills again. Even harmless data can weaken safety."

| Red flag | Strong answer |
|---|---|
| "We have millions of logs, so we have great training data." | "Logs are raw material. I'd ask who wrote them, for whom, and what share is a good answer." |
| "The validation loss is low, so we can release." | "How was it split? I'd also test real behaviour, safety, privacy and old skills." |
| "We'll fix the tone with a stronger prompt on top of the bad fine-tune." | "I'd take the adapter off. A prompt can't fully undo training." |

**Bar-raiser follow-up.** *"After fine-tuning, your target score goes up 15 points, general skills are the same, but safety drops from 98% to 88%. Your training data has no unsafe content. What do you do?"*

**Answer:** I don't release it.

- I explain that this is a known effect. The training pulled the model toward quick, short, helpful answers, and careful answers are the ones that lose.
- I read the 12 or so new failures. I look for a pattern, such as "very short answers to risky questions".
- I add a small set of careful examples for those patterns, from 5 to 15% of my set, and I train again.
- Then I measure two sides: safety, and refusals on harmless questions that sound risky. Both must be fine.
- And I keep guards outside the model. Training is a manner, not a lock.

## Mini-challenges

> **Mini-challenge:** You have 10,000 support chats. 30% are copies. Of the unique chats, half are messages between staff. Of the rest, 20% contain private data you can't clean, and 10% of what's left has old policy. How many are left? If only one in five of those is *good*, how many beautiful examples do you have?

<details><summary>Answer</summary>

- 10,000 − 30% = 7,000 unique.
- Half are between staff: 3,500 left.
- Minus 20%: 2,800 left.
- Minus 10%: 2,520 left.
- One in five is good: **504**.

504 good examples is a fine start for a tone project. The surprise is how normal this is: 95% of the "data" wasn't training data.

</details>

> **Mini-challenge:** A table inside a model has 2,048 × 2,048 numbers. You train a LoRA adapter with rank 16. How many numbers do you train, and what share of the table is that? What happens to the share if you use rank 4?

<details><summary>Answer</summary>

- Table: 2,048 × 2,048 = 4,194,304.
- Rank 16: 2 × 2,048 × 16 = 65,536. That's 65,536 ÷ 4,194,304 = **1.56%**.
- Rank 4: 2 × 2,048 × 4 = 16,384, or **0.39%**. Four times smaller.

A higher rank can learn more, and it can also learn more by heart. Start small and raise it only if the validation score says so.

</details>

> **Mini-challenge:** Here are two validation curves. Team P: 1.40, 1.10, 0.85, 0.66, 0.52. Team Q: 1.50, 1.22, 1.15, 1.19, 1.31. Team P says its model is clearly better. What two questions do you ask before you agree?

<details><summary>Answer</summary>

1. **"Is it the same validation data?"** Two losses on different data can't be compared.
2. **"How did you remove copies and split?"** A validation loss that falls as smoothly as a training loss is a warning. It can mean that the same examples are on both sides.

Team Q's curve looks like honest learning. It improves, reaches its best point at epoch 3, and then the model starts to learn by heart. Team Q should stop at epoch 3.

</details>

## Check your understanding

1. **Why did Boli-1 become rude when only about 1.5% of the notes were rude?**

<details><summary>Answer</summary>

Almost half of the notes were written for other agents. "Farmer calling again, told yesterday" is normal between two agents, but rude when you say it to the farmer. The model learned to use agent notes as answers.

</details>

2. **What is the difference between a validation set and a test set?**

<details><summary>Answer</summary>

You look at the validation set during training, to choose settings and decide when to stop. So your choices slowly fit it. The test set stays closed until the end and gives the honest final score.

</details>

3. **The validation loss fell in every epoch, but the model got worse. How can that happen?**

<details><summary>Answer</summary>

Copies of the same notes were in both files. The model had seen 36.5% of the validation answers during training. The score measured memory. With a split that kept copies on one side, the loss went up from the first epoch.

</details>

4. **What does LoRA change, and what does it leave alone?**

<details><summary>Answer</summary>

It leaves the base model's numbers frozen. Next to chosen tables, it trains two thin tables whose product is added as a correction. You can store the adapter as a small file and take it off at any time.

</details>

5. **What extra does QLoRA give you?**

<details><summary>Answer</summary>

It stores the frozen base model in about 4 bits for each number, not 16. So the base needs about a quarter of the memory, and you can train on a smaller GPU. The adapter itself is still trained with higher precision.

</details>

6. **The 255 kind letters had no unsafe content. Why did the safety score still fall?**

<details><summary>Answer</summary>

Fine-tuning changes the model's habits in general, not only the habit you want. Training toward short, warm, quick answers can weaken careful ones. It fell from 97.5% to 88.3%. Adding 45 careful letters brought it to 98.3%.

</details>

7. **Why was removing each note with the word "buffalo" a mistake?**

<details><summary>Answer</summary>

It also removed 410 real calls about buffaloes, and the score on animal questions fell from 90% to 62%. A keyword can't see the difference between an excuse and a real case. Read what your filter removes.

</details>

8. **When would you train on thousands of examples and not a few hundred?**

<details><summary>Answer</summary>

When the task has many different cases or types to cover, and when quality can be checked by code or by a clear label. A style needs a few clear examples. A sorting job with 200 types needs examples of each type.

</details>

## Key takeaways

- **Read your data before your model does.** One hour with 100 printed notes was worth more than six hours of training.
- **Ask who the text was written for.** A perfect note for a colleague can be a terrible answer for a customer.
- **Small, clean and steady beats large and mixed** when you teach a voice.
- **Remove copies, then split by person.** Otherwise the validation score measures memory.
- **Every fine-tune needs a full check-up:** target, general skills, safety, privacy and refusals.
- **Adapters are easy to remove.** That made a bad weekend end in 20 seconds.
- **Training took two minutes. Good examples took 121 hours.** Plan your project around the second number.

## What next?

- **Next:** [Chapter 9 · The student who pleased everyone](#aic-c09). Farmers press thumbs-up, the model learns to collect them, and Fufa-ji gives his first good review.
- **Deep dive:**
  - [Preparing the data](#azure-models/h-preparing-the-data)
  - [Evaluate the fine-tune fairly](#azure-models/h-evaluate-the-fine-tune-fairly)
  - [Mining production logs, with PII scrubbing](#llmops-golden-datasets/h-mining-production-logs-with-pii-scrubbing)
  - [What fine-tuning actually changes](#rag-vs-long-context/h-what-fine-tuning-actually-changes)
- **Questions for your team:**
  - If somebody printed 100 of our training examples, how many would we be proud of?
  - Which old skill or safety habit would we *not* notice losing after the next training?
- **Series map:** [The AI Chronicles](#aic-story)

## Sources

- LoRA: Low-Rank Adaptation of Large Language Models: https://arxiv.org/abs/2106.09685
- QLoRA: Efficient Finetuning of Quantized LLMs: https://arxiv.org/abs/2305.14314
- LoRA Learns Less and Forgets Less: https://arxiv.org/abs/2405.09673
- LIMA, Less Is More for Alignment: https://arxiv.org/abs/2305.11206
- Qi et al., fine-tuning can weaken safety even with harmless data: https://arxiv.org/abs/2310.03693
- Bianchi et al., Safety-Tuned LLaMAs: https://arxiv.org/abs/2309.07875
- Lee et al., Deduplicating Training Data Makes Language Models Better: https://arxiv.org/abs/2107.06499
- Microsoft Foundry fine-tuning: https://learn.microsoft.com/azure/foundry/openai/how-to/fine-tuning
