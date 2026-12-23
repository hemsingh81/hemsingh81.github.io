---
title: Baraat Brothers · Ch 1 · The demo that danced
track: The AI Chronicles
date: 2026-12-23
summary: Saarthi answers 12 questions perfectly on a stage in Jaipur, and a toy horse dances. Three weeks later, 63 relatives stand outside a locked hall. Can you find out why? You'll learn how to take an AI project from a good demo to a real pilot.
guess: A
decide: B
---

Saarthi Labs shows its new wedding assistant on a big stage, and everybody claps. Then 40 real families start to use it, and 63 relatives arrive at a locked hall. This chapter shows why a good demo proves very little, and what you need before you grow an AI project.

## Learning objectives

After reading this page, you'll be able to:

- Choose a first use case by its value, its data and its risk.
- Explain the difference between a demo, a pilot and production.
- Write a one-page pilot charter with a success measure and an owner.
- Design a hand-over from the assistant to a person.
- Set exit gates that say go, wait or stop, and check them with numbers.

## In short

Here's the whole chapter in plain words. A **pilot** is a small, real test with real users, before you open the system to everybody.

> [!TIP]
> The ending is closed below, so you can solve the mystery yourself. Open it now if you want to know the whole story first.

Saarthi Labs builds a wedding assistant for Baraat Brothers, a company of wedding planners.

- On stage, the assistant answers 12 questions. All 12 answers are right. A toy horse dances after each one.
- Nobody in the hall knows that the 12 questions were rehearsed, on one clean sample folder.
- Then 40 real families use it for four weeks. They ask 1,200 questions.
- The dashboard says "94% answered". It counts answers that were finished, not answers that were right.
- One family reads the wrong start time from an old plan. So 63 relatives wait 55 minutes outside a locked hall.
- A careful check of 300 answers finds only 174 good ones. That's 58%.

The model wasn't the main problem. Four other things were missing:

1. The demo used clean data. Real folders had photos, voice notes and four files all named "final".
2. Nobody had written what a good answer is.
3. Nobody owned the facts.
4. There was no way to pass a question to a person.

The fix is a smaller job, a written success measure, one owner for the current plan and a real hand-over. Then come five **exit gates** (checks you must pass before the next step). In the repeat test, 93% of the answers given are good, and 23% of the questions go to a person.

| Case card | Value |
|---|---|
| Client | Baraat Brothers, wedding planners |
| Users | 40 families and 9 planners in the pilot |
| Traffic | 1,200 questions in 4 weeks, about 43 a day |
| Model calls | One for each question, about 8,000 tokens each |
| Target | None was written down at first. That's part of the mystery |
| Monthly AI cost | About ₹1,440 for model calls (illustrative) |

> **Related tracks:** [The first two weeks of any AI project](#azure-project-types/h-the-first-two-weeks-of-any-ai-project) · [How many cases do you need?](#llmops-golden-datasets/h-how-many-cases-do-you-need) · [Handing off to a human](#azure-agents/h-handing-off-to-a-human) · [The end of testing by feeling](#llmops-why/h-the-end-of-vibes-based-testing)

## Words you need

These are the words used in this chapter, each with one simple meaning.

| Word | Simple meaning |
|---|---|
| Use case | One job that you want the AI to do for somebody |
| Scope | The list of what the system does, and what it doesn't do |
| Demo | A planned show with questions you chose yourself |
| Pilot | A small test with real users, real data and an end date |
| Production | The system is open for normal use, with support and an owner |
| Token | A piece of a word. Models read and charge in tokens |
| RAG | Retrieval-augmented generation: search the documents first, then answer from what was found |
| Hand-over | Passing a question to a person, with the full story so far |
| Baseline | How well the job is done today, before you add AI |
| Exit gate | A check with numbers. You pass, you wait, or you stop |
| Sample | A few cases picked by chance, used to judge all of them |
| Confidence range | The low and high value the true number probably lies between |
| Charter | One page that states the goal, scope, owner, measure and end date |
| Shadow mode | The AI writes an answer, but only the staff see it |

## Previously on Saarthi

This is the first chapter, so here's how it all began.

- Saarthi Labs started in one small room in Jaipur, above a bangle shop. Vaidehi Rathore had the idea. Madhavan Kurup had the whiteboard.
- "Saarthi" means charioteer. A charioteer drives, but never decides where the king goes. Vaidehi painted that sentence on the wall.
- Their first assistant worked for the bangle shop downstairs. It answered one question, "Are you open today?", and it was always right.
- Sulochana Deshmukh was a school examiner for 20 years. She came to the office with their advertising leaflet. She had marked it with a red pen: 4 out of 10.
- Vaidehi hired her the same afternoon. Since that day Madhavan hides the red marker.
- Then Urmila Khandelwal, owner of Baraat Brothers, came to buy bangles. She heard the assistant answer a customer. "Can it do weddings?" she asked.

## 1 · The scene and the scale numbers

The story starts on a stage, where everything goes well.

**First Saturday of February, 18:30. A wedding trade fair, Jaipur. Main stage.**

A small toy horse stands on a table next to a microphone. It's white, with a gold cloth on its back and tiny bells on its legs. Abhimanyu Tiwari, the junior engineer, made it move. Each time the assistant finishes an answer, the horse dances. Its name is **Chandni**.

"Saarthi," says Vaidehi into the microphone, "what time does the music evening begin?"

"The music evening begins at 19:00 in the Rose Garden," says Saarthi. "Please bring your dancing shoes!"

Chandni dances. Eight hundred people clap.

Vaidehi asks 11 more questions. Saarthi answers all of them. The horse dances 12 times. In the front row, Urmila stands up.

"This will save my planners," she says.

Vaidehi looks at the clapping people. She feels very happy, and a little dangerous. "Saarthi will plan your **whole wedding**," she says. "Forty families can start in three weeks!"

Behind the stage, Madhavan puts down his tea. "The whole wedding?" he asks.

"She said it into the microphone," says Abhimanyu. He writes in his notebook: *But why did it work so well?*

Three weeks later the pilot starts. These are its numbers.

| Number | Value |
|---|---|
| Families | 40, with weddings between March and June |
| Planners who look after them | 9 |
| Length of the pilot | 4 weeks |
| Questions asked | 1,200, so 30 for each family |
| Files in the 40 folders | 1,480, so 37 for each family |
| Time a planner needs for one question today | 6 minutes |
| Planner time for 1,200 questions, without AI | 120 hours |

**The business goal.** Each planner answers the same kinds of question all day. When is the ceremony? What's on the menu? Has the tent been paid? Urmila wants her planners to have more time for the families. Baraat Brothers works with 1,150 planners in 70 cities, so a small saving becomes a big one.

But look at what's missing from the table. There's no line that says how good the answers must be. Nobody noticed that in February.

**Your guess.** In week 3, Saarthi will tell a family the wrong time for their music evening. What will be the main reason?

- **A.** The real folders are much messier than the demo folder.
- **B.** The model is too weak for real questions.
- **C.** Families ask things that nobody could expect.

## 2 · The design before it breaks

The first design was simple, and that was a good choice. This diagram shows how one question was answered.

```mermaid
flowchart LR
  family["Family member<br/>asks by chat"]
  app["Chat service"]
  search["Search in the<br/>wedding folder"]
  folder["Wedding folder<br/>all files, any age"]
  model["Language model<br/>writes the answer"]
  dash["Dashboard<br/>counts finished answers"]
  horse["Chandni the horse<br/>dances"]
  family --> app
  app --> search
  folder --> search
  search --> model
  model --> app
  app --> family
  app --> dash
  app --> horse
```

The steps are:

- The family member asks a question in the chat.
- The service searches that family's folder and takes the five closest pieces of text.
- The model gets the rules, those pieces and the question. It writes an answer.
- The service sends the answer, adds one to the dashboard and makes the horse dance.

This way of working is called **RAG** (retrieval-augmented generation). The model answers from papers it's given, not only from memory.

Here's the code that ran for each question. Read the last lines slowly.

```python
SYSTEM = """You are Saarthi, a wedding assistant.
Help the family with anything about their wedding.
Always be friendly. Always give an answer."""

def answer(question: str, wedding_id: str) -> str:
    pieces = search_folder(wedding_id, question, top=5)      # any file, any age
    reply = call_model(system=SYSTEM, context=pieces, question=question)

    if reply.finished:                                       # the text is complete
        metrics.add("answered", 1)
        chandni.dance()
    return reply.text
```

Three small things in this code will cause trouble:

- "Anything about their wedding" is a scope without an edge.
- "Always give an answer" tells the model never to say "I don't know".
- `reply.finished` means the text has an end. It doesn't mean the text is true.

## 3 · The mistake and the war room

### The mistake

The team went from a good demo straight to real families. It looked like a sensible choice, for four reasons:

- All 12 demo answers were right, so the system seemed ready.
- The client was happy and wanted to start before the wedding season.
- Forty families sounded small and safe.
- The team planned to "learn from real use". That's normally good advice.

But nobody had said what "good" meant. So nobody could say if the pilot was going well. For two weeks the dashboard showed 94%, and that number felt like a mark in an exam.

It wasn't a mark. It was the number of times the horse had danced.

### Live incident timeline

This is Saturday in week 3 of the pilot. The family has its music evening, the sangeet, at a hall called Kheda House.

| Time | What happens |
|---|---|
| 10:12 | A cousin asks Saarthi when the music evening starts. Saarthi says 17:00 |
| 10:13 | The cousin sends the answer to the family chat group. It has 140 people |
| 16:55 | 63 relatives arrive at Kheda House with two drummers. The gate is locked. The caretaker is watering plants |
| 17:04 | An aunt writes: "Nobody is here. Please send someone" |
| 17:04 to 17:31 | She writes seven messages. Saarthi sends seven friendly answers. No person sees them |
| 17:31 | It starts to rain. Somebody finds Urmila's phone number on a sweet box |
| 17:40 | Urmila phones the planner, Devki |
| 17:48 | Urmila phones Vaidehi |
| 17:50 | Devki opens the hall. The relatives have waited 55 minutes. The drummers have played for the caretaker, who enjoyed it very much |
| 18:10 | The Saarthi Labs team meets in the office |
| 19:00 | The music evening starts, at the time in the newest plan |

In the office, Chandni the toy horse stands on a shelf. It's still connected. Between 17:04 and 17:31 it danced seven times.

### The war room

The team opens a chat room for the problem. Balram Chauhan, the on-call engineer, brings a bag of samosas.

```plaintext
18:12 Balram      Service is healthy. No errors. Phone at 3%, so I'll be quick.
18:13 Vaidehi     63 people stood in the rain. How is that healthy?
18:13 Balram      The computers are healthy. The wedding isn't.
18:14 Madhavan    Dashboard says 94% answered this month.
18:15 Sulochana   Answered, or answered correctly?
18:15 Madhavan    ...answered.
18:16 Sulochana   In my school, every child who handed in paper "answered".
18:17 Vaidehi     What did Saarthi tell the aunt?
18:18 Abhimanyu   "I'm happy to help! The music evening begins at 17:00."
18:18 Abhimanyu   Seven times. With small changes. Very polite.
18:19 Vaidehi     Did it ever offer a phone number?
18:20 Abhimanyu   It doesn't have one. We never gave it one.
18:21 Urmila      Hello. I'm in this chat now. My husband's sister's husband is also here.
18:22 Urmila      He asked your system if there will be paneer tomorrow. It said yes.
18:22 Urmila      The new menu has no paneer. He's already offended.
18:23 Madhavan    It was perfect on stage. We need a stronger model.
18:24 Sahadev     Before you change the student, please check the textbook.
18:25 Sulochana   Give me 300 real answers and a red pen.
18:25 Madhavan    We have no red pen.
18:26 Sulochana   Behind the printer, Madhavan.
```

The man who asked about paneer (a soft white cheese) is **Fufa-ji**. In many Indian families, the father's sister's husband is a respected guest who gets offended easily. This one tests every system he meets.

### You decide

It's Saturday, 18:30. The pilot has one week left. Vaidehi asks you what to do. Choose one before you read on.

- **A.** Change to a bigger, stronger model tonight. The demo showed that the idea works.
- **B.** Keep the pilot, but make it smaller. A planner checks each answer before it's sent, while you find out what "good" means.
- **C.** Stop the whole pilot. Tell Urmila that AI isn't ready for weddings.

<details><summary>What happens if you choose…</summary>

**A, the bigger model.** The team really tried this on Monday, with the same 300 questions. Good answers went from 174 to 183. That's 58% to 61%. The cost for each question grew about four times. The bigger model read the old plan more fluently, and gave the same wrong time in better sentences.

**B, make it smaller.** Families are safe from tonight, because a person reads each answer. You collect real questions and real corrections. It costs planner time for a few weeks. The team chose this one.

**C, stop everything.** Nobody else waits in the rain. That's a real benefit. But you also lose the chance to learn, and Urmila's planners still lose 120 hours each month. Stopping is right when the job itself has no value or is too dangerous. You don't know that yet.

</details>

## 4 · Live debugging

The team wants to know why a perfect demo became a bad pilot. It works through five steps.

### Step 1 · Read 300 answers, one by one

Sulochana picks 300 of the 1,200 answers by chance. She uses the query below, so nobody can choose the nice ones.

```sql
SELECT id, wedding_id, question, answer, files_used
FROM   chat_log
WHERE  pilot_week BETWEEN 1 AND 4
ORDER  BY random()
LIMIT  300;
```

With two planners, she gives each answer one mark: good or not good. An answer is good if it's true in the newest plan, complete enough to act on, and safe. If the question needs a person, the only good answer is a hand-over.

The result is 174 good answers out of 300, so **58%**. The confidence range is about 52% to 63%. So the true number for all 1,200 answers is probably between those two.

"Fifty-eight," says Sulochana. "In my school that child passes. But that child isn't sending people to locked halls."

### Step 2 · Follow the 17:00 answer

Next, Abhimanyu follows one wrong answer from the start to the end. This is its trace (the record of each step).

```json
{
  "question": "When does the sangeet start at Kheda House?",
  "wedding_id": "W-0017",
  "files_found": [
    {"name": "plan-final.pdf",     "score": 0.91, "added": "14 January", "says": "17:00"},
    {"name": "plan-final-new.pdf", "score": 0.88, "added": "2 February", "says": "18:00"},
    {"name": "plan-last.jpg",      "score": null, "added": "12 March", "says": "unreadable"}
  ],
  "answer": "The sangeet begins at 17:00.",
  "finished": true
}
```

Three facts stand out:

- The search returned the plan with the closest words, not the newest plan.
- The newest plan was a photo of a paper, `plan-last.jpg`. It said 19:00, but the search couldn't read photos.
- The model saw two different times. It chose one and didn't mention the other.

"But why did the family have three final plans?" asks Abhimanyu.

"Because they're a family," says Urmila.

### Step 3 · Put the demo folder next to a real folder

Now the team compares the sample wedding from the stage with the 40 real folders.

| Question | Demo folder | Real folders |
|---|---|---|
| Files for each wedding | 9 | 37 on average |
| Typed and easy to read | All | 1,021 of 1,480 (69%) |
| Photos, voice notes, scans | None | 459 of 1,480 (31%) |
| More than one file called "final" | No | 26 of 40 families |
| Languages | English | Hindi, English and both mixed in one line |
| Who wrote the questions | Our team | Aunts, cousins, drivers and one Fufa-ji |
| Questions practised before | All 12 | None |

The demo folder was typed by Abhimanyu in one afternoon. He had also changed two of the questions, because the first versions gave poor answers. He had told everybody. It seemed normal, because it was a show.

It *was* normal, for a show. The mistake was to use the show as evidence.

### Step 4 · Sort the bad answers by cause

There are 300 − 174 = 126 bad answers. Sulochana and Abhimanyu read each one again and write one main cause. The chart shows the result.

```mermaid
pie showData
  title Main cause of the 126 bad answers
  "Old paper was used" : 44
  "Paper missing or unreadable" : 33
  "Needed a person" : 29
  "Model misread a good paper" : 12
  "Other causes" : 8
```

Read it like this:

- Two causes are about the papers. Together they make 77 of 126 bad answers, so 61%.
- In 29 cases, no text could help. The aunt at the gate needed a planner, not a paragraph.
- Only 12 of 126 (about 10%) are the model's own reading mistakes.

They also sort the 300 answers by the kind of question.

| Kind of question | Asked | Good | Share |
|---|---|---|---|
| Time and place | 84 | 57 | 68% |
| Menu and food | 72 | 38 | 53% |
| Payments and quotes | 48 | 22 | 46% |
| Dress, music and customs | 44 | 33 | 75% |
| Guest list changes | 36 | 19 | 53% |
| Anything else | 16 | 5 | 31% |
| **All** | **300** | **174** | **58%** |

Customs do best, because the model knows them already. Payments do worst, because old quotes and new quotes look the same.

### Step 5 · Count the minutes, not the answers

Kamlesh Agrawal from finance asks a quiet question. "Did we save any time?"

Two planners measured it. A good answer saves 6 minutes, because the planner doesn't have to answer. A wrong answer costs 15 **extra** minutes: phone calls, apologies and a new message to the family group.

Now multiply for all 1,200 questions, at 58% good:

- Saved: 696 × 6 = 4,176 minutes.
- Lost: 504 × 15 = 7,560 minutes.
- Result: 4,176 − 7,560 = −3,384 minutes, so about **−56 hours**.

The assistant didn't save 120 hours. It added 56. With these minutes, it must be right in at least 71% of cases before it saves any time at all.

Kamlesh reads the model bill aloud. "One thousand four hundred and forty rupees," he says slowly, like the last line of a sad poem. "The machine was so cheap. The mistakes were so expensive."

### Red herring: "We need a stronger model"

This idea is very tempting, because models improve all the time and changing one takes an hour.

Here's what the team finds:

- With the same 300 questions, the bigger model gave 183 good answers instead of 174. That's 61%.
- Only 12 of the 126 bad answers were reading mistakes. A perfect reader can't fix more than those 12, plus a few others.
- With an old paper in front of it, a stronger model still reads the old paper.

**Ruled out as the main cause.** A false clue like this is called a **red herring**. A better model can help later, when the papers are right.

### Red herring: "The families ask strange questions"

Vaidehi hoped for this one. "Who asks a wedding assistant about parking for a camel?" One person did.

The proof against it:

- Only 16 of the 300 questions were in the group "anything else".
- Without those 16, the result is 169 good answers out of 284. That's 59.5%, almost the same.
- The wrong time at Kheda House was the most normal question in the world.

**Ruled out.** The questions were ordinary. The preparation wasn't.

### The root cause

The pilot had no fair test before it, and no safety around it. Four parts were missing:

1. **Clean demo data hid the real problem.** Twelve practised questions on one typed folder say nothing about 1,480 mixed files.
2. **There was no success measure.** "Answered" was counted because it was easy to count. Nobody had written what a good answer is.
3. **There was no owner for the facts.** Urmila believed that Saarthi Labs kept the folders up to date. Saarthi Labs believed that the planners did.
4. **There was no hand-over.** The prompt said "Always give an answer". So the assistant could never say, "This needs a person."

No single person made this mistake. Each part looked fine alone.

This story is common. In a 2024 survey by Gartner, on average only 41% of generative AI prototypes reached production. The reasons for stopping were poor data, weak risk controls, rising cost and unclear value. A report from MIT NANDA in 2025 gave a much darker number: 95% of pilots without a return anyone could measure. Many people criticise its method, so don't build a business case on it.

There's also a legal side. In 2024 a tribunal in Canada looked at wrong refund advice from an airline's chatbot (Moffatt v. Air Canada). The airline was held responsible. Your assistant's answer is your answer.

## 5 · The two-phase fix

Phase A makes the 40 families safe tonight. Phase B builds the parts that were missing.

> [!IMPORTANT]
> A demo proves that something is possible. A pilot must prove that it's useful, safe and worth its cost. These are two different tests.

### Phase A · Stop the bleeding

Each quick action helps now, but it also creates a new problem to solve later.

| When | Action | Side effect it creates |
|---|---|---|
| Sat 18:45 | Turn on **shadow mode**: a planner reads and sends each answer | Answers now take minutes, not seconds. Planners are tired by Sunday |
| Sat 19:00 | Put a planner's phone number at the top of the chat | 41 calls on the first day. Many are simple questions |
| Sun 09:00 | Turn off payment questions completely | Families must wait until Monday for these |
| Sun 11:00 | Ask each of the 40 families for one current plan | Eleven families send two |
| Mon 10:00 | Disconnect the horse from `reply.finished` | The office is very quiet. Abhimanyu misses the bells |

Nobody else goes to the wrong place. But a planner now reads everything, so nothing is saved yet.

### Phase B · The permanent fix

This takes ten weeks. Madhavan draws six boxes on the whiteboard, and the team fills them one by one.

**1. One job, not a whole wedding.**

First, the team lists every job that Vaidehi promised on stage. Each job gets a mark for value and a mark for readiness. Readiness means the facts exist, they're clean, and a mistake is easy to repair.

```mermaid
quadrantChart
  title Which job should Saarthi do first
  x-axis "Not ready" --> "Ready"
  y-axis "Low value" --> "High value"
  quadrant-1 "Start here"
  quadrant-2 "Prepare the data first"
  quadrant-3 "Leave it"
  quadrant-4 "Easy but small"
  "Time, place and menu questions": [0.80, 0.86]
  "Payments and quotes": [0.32, 0.78]
  "Talk price with sellers": [0.14, 0.62]
  "Explain wedding customs": [0.88, 0.36]
  "Choose the partner": [0.06, 0.08]
  "Write invitation text": [0.72, 0.30]
```

The team learns three things from this picture:

- "Time, place and menu questions" is the best first job. Families ask it often, and the facts are in one plan.
- "Payments and quotes" is valuable, but the data isn't ready. It comes later.
- "Choose the partner" was a joke on stage. Two families had asked for it.

So the scope becomes one sentence: *Saarthi answers questions about time, place and menu, from the family's current plan, and passes all other questions to a planner.*

**2. A success measure, written before the next line of code.**

The team writes one page, called the pilot charter. Here it is as a file that sits next to the code.

```yaml
pilot: baraat-family-questions
goal: planners spend less time on repeated questions
scope:
  in:  [time_and_place, menu]
  out: [payments, guest_changes, complaints, medical, legal]
owner:
  result: Urmila Khandelwal          # says yes or no at each gate
  facts:  Devki                      # keeps the current plan correct
  system: Madhavan Kurup
good_answer: true in the current plan, complete, safe, or handed over correctly
baseline: 6 minutes of planner time for each question
targets:
  good_share_of_answers_given: 0.90
  lowest_value_of_confidence_range: 0.85
  must_hand_over_caught: 0.95
  minutes_saved_for_1200_questions: 1800   # 30 hours
stop_if:
  - a wrong time or place reaches a guest twice in one week
  - minutes saved are below zero after 4 weeks
ends_on: 31 July
```

Two lines matter most. `owner` gives a name to each duty. `stop_if` says in advance when to stop, while everybody is still calm.

**3. One current plan, with an owner.**

The search must never choose between four files named "final". So each family now has one current plan in a table. Old versions stay, but the assistant can't see them.

```sql
CREATE TABLE wedding_fact (
  wedding_id  text,
  fact        text,          -- 'sangeet.start', 'sangeet.hall', 'dinner.menu'
  value       text,
  version     int,
  valid_from  timestamptz,
  checked_by  text NOT NULL,  -- a person, never 'system'
  PRIMARY KEY (wedding_id, fact, version)
);

-- the assistant reads only this view
CREATE VIEW current_fact AS
SELECT DISTINCT ON (wedding_id, fact) *
FROM   wedding_fact
ORDER  BY wedding_id, fact, version DESC;
```

When a family sends a photo of a new plan, a tool reads the text and suggests changes. A planner checks them and presses "save". It takes about four minutes for each plan.

**4. A hand-over that a planner can use.**

The assistant now has a third choice beside "answer" and "ask again". It can pass the question to a person. This is the message that the planner gets.

```json
{
  "wedding_id": "W-0017",
  "reason": "person_needed",
  "urgency": "now",
  "summary": "Guests are at Kheda House and the gate is locked.",
  "asked_by": "aunt of the bride",
  "last_messages": 3,
  "already_told_family": "Devki will call you within 10 minutes."
}
```

The rules for a hand-over are simple code. They run before and after the model.

```python
HAND_OVER_WORDS = {"locked", "nobody is here", "refund", "complaint", "call me"}

def route(question, facts, reply=None):
    if any(w in question.lower() for w in HAND_OVER_WORDS):
        return "person", "urgent words"
    if topic_of(question) not in {"time_and_place", "menu"}:
        return "person", "outside the scope"
    if not facts:
        return "person", "no checked fact found"
    if reply and not reply.quotes_a_fact(facts):
        return "person", "answer has no proof"
    if asked_same_thing(question, times=2):
        return "person", "the family is stuck"
    return "assistant", "ok"
```

The last rule is for the aunt. If somebody asks the same thing twice, the assistant didn't help. A third polite answer won't help either.

This diagram shows the life of one question from now on.

```mermaid
stateDiagram-v2
  [*] --> Asked
  Asked --> InScope: time, place or menu
  Asked --> WithPerson: other topic or urgent words
  InScope --> Answered: checked fact found and quoted
  InScope --> WithPerson: no checked fact
  Answered --> Asked: family asks the same again
  Answered --> Closed: family is happy
  WithPerson --> Closed: planner replies in 10 minutes
  WithPerson --> Escalated: no reply in 10 minutes
  Escalated --> Closed: Urmila's desk calls
  Closed --> [*]
```

Notice "Escalated". A hand-over to nobody is worse than no hand-over, because the family stops looking for help.

**5. A test made from real life.**

The 300 marked questions become the first test set. Sulochana adds 40 **must-hand-over** cases, where the only right move is to call a person. Demo questions aren't allowed in it.

A new set of 300 questions is also kept apart, from families the team hasn't looked at yet. The team uses it only at a gate. Chapter 4 will show why this matters so much.

**6. Five exit gates.**

Growth now happens in steps. Each step has a check, and each check can say "go", "wait" or "stop".

```mermaid
flowchart LR
  g1["Gate 1<br/>Job is worth it<br/>and has an owner"]
  g2["Gate 2<br/>Passes the test<br/>on real questions"]
  g3["Gate 3<br/>Shadow mode<br/>staff see it first"]
  g4["Gate 4<br/>40 families<br/>4 weeks"]
  g5["Gate 5<br/>400 families<br/>then all"]
  prod["Production<br/>support, alerts, owner"]
  stop["Stop and write<br/>what we learned"]
  g1 -- "go" --> g2
  g2 -- "go" --> g3
  g3 -- "go" --> g4
  g4 -- "go" --> g5
  g5 -- "go" --> prod
  g1 -- "no value" --> stop
  g2 -- "far below target" --> stop
  g4 -- "costs more than it saves" --> stop
```

The gate itself is a small function. It uses the lowest value of the confidence range, not the average. So a lucky small sample can't open a gate.

```python
from math import sqrt

def low_end(good: int, total: int, z: float = 1.96) -> float:
    """Lowest value of the 95% range (Wilson method)."""
    p = good / total
    centre = p + z * z / (2 * total)
    spread = z * sqrt(p * (1 - p) / total + z * z / (4 * total * total))
    return (centre - spread) / (1 + z * z / total)

def gate_4(good, answered, caught, must_hand_over, minutes_saved, owner_says_yes):
    checks = {
        "good share":  good / answered >= 0.90,
        "low end":     low_end(good, answered) >= 0.85,
        "hand-over":   caught / must_hand_over >= 0.95,
        "saves time":  minutes_saved >= 1800,
        "owner":       owner_says_yes,
    }
    return all(checks.values()), checks
```

Each check is a plain yes or no, so nobody can argue with it at midnight.

> **Wait, why this?** *"Why so many gates? Let's open it to all families and learn faster!"* asks Vaidehi.
>
> **Reasons and costs**, from Madhavan:
> - **More users don't mean more learning.** 300 marked answers told us almost everything. Another 10,000 unmarked answers would tell us less.
> - **Trust doesn't come back quickly.** A family has one wedding. It won't try again next month.
> - **Mistakes grow with the traffic.** At 58%, 40 families had 504 bad answers. 4,000 families would have about 50,000.
> - **The cost of gates is real.** We lose about ten weeks, and a competitor may start earlier.
> - *When the other option is better:* open it widely if a mistake is cheap and easy to see, and the user can fix it alone. A tool that suggests photo captions can go to everybody on day one.

### The design after the fix

Compare this with the first diagram. The model is still there, but it has much less freedom.

```mermaid
flowchart LR
  family["Family member"]
  route["Scope and<br/>hand-over rules"]
  facts["Current facts<br/>checked by Devki"]
  model["Language model<br/>answers and quotes"]
  check["Proof check<br/>is the fact quoted"]
  person["Planner<br/>replies in 10 minutes"]
  log["Log of questions<br/>and outcomes"]
  review["Weekly review<br/>100 answers marked"]
  family --> route
  route -- "in scope" --> facts
  facts --> model
  model --> check
  check -- "ok" --> family
  check -- "no proof" --> person
  route -- "other" --> person
  person --> family
  check --> log
  person --> log
  log --> review
  review -- "new test cases" --> route
```

Then the team repeats the test with the 300 questions that nobody had seen.

| Measure | Pilot in March | Repeat test in June |
|---|---|---|
| Questions | 300 | 300 |
| Answered by Saarthi | 300 | 231 (77%) |
| Handed to a person | 0 | 69 (23%) |
| Good answers, of those given | 174 of 300 (58%) | 215 of 231 (93%) |
| Confidence range | 52% to 63% | 89% to 96% |
| Must-hand-over cases caught | Not tested | 39 of 40 (97.5%) |
| Planner time for 1,200 questions | 56 hours lost | 65 hours saved |

Eleven of the 69 hand-overs weren't needed. The team accepts this. One extra minute for a planner is better than one wrong hall for a family.

The gate opens. Urmila signs. By October the assistant serves every family of Baraat Brothers.

And Fufa-ji repeats his paneer test, for the next wedding in the family. "Will there be paneer?" he writes.

"The current menu has no paneer," answers Saarthi. "Devki checked it this morning. Shall I ask her to call you?"

Fufa-ji reads it twice. "At last," he says. "A machine that doesn't flatter me." Then he goes to find out who removed the paneer.

## 6 · Wait, why this? Rapid-fire questions

The team asks why it chose these fixes and not simpler ones.

### Q1. Why not simply make the demo more realistic?

*Vaidehi asks this. She has another stage next month.*

**Short answer:** Do that too, but a demo still can't replace a test.

You choose the questions in a demo, so it always shows your best side. Even 12 good answers out of 12 prove little. A system that's right only 78% of the time still gets 12 out of 12 about once in 20 tries.

A realistic demo costs a day of work and it's more honest. Show one question that the assistant passes to a person. People trust a system more when they see its edge.

A polished demo is the better choice when you only want to explain an idea. Just don't use it as proof.

### Q2. Why hand over 23% of the questions? Isn't that a failure?

*Kamlesh asks this. He wants to see the saving.*

**Short answer:** No. A hand-over costs one extra minute. A wrong answer costs 15.

With those numbers, the assistant should answer only when it's likely to be right. The team compared two settings. If Saarthi answers everything, more answers are wrong and time is lost. If it hands over 23%, it saves about 65 hours in four weeks.

The cost is that planners still need to be there. So plan their hours with this number.

A lower share is better when mistakes are cheap, or when nobody is awake to help. Then say clearly that no person is available.

### Q3. Why give the facts an owner? Can't the AI find the newest file?

*Sahadev Barua asks this. He'd like to train a model for it.*

**Short answer:** The newest file isn't always the true one, and a model can't know what a family decided at dinner.

In 26 of 40 families, more than one file was called "final". A date rule helps, and the team uses it to suggest changes. But only a person can say, "Yes, this is the plan." It costs four minutes for each plan, so about 2.7 hours for 40 families.

Automatic updates are better when the source is a system with clean records, such as a booking database. Then the record itself is the owner.

### Q4. Why write "stop if" rules before we start?

*Abhimanyu asks "but why?" and opens his notebook.*

**Short answer:** Because it's hard to stop a project that you love.

After three months of work, every bad number has a kind explanation. A rule from the first day doesn't care about feelings. It also makes a stop normal: the pilot did its job and gave you an answer.

The cost is one difficult talk at the start. Some clients are afraid when they read the word "stop". Explain that it protects their money.

You can leave the rule out for a tiny experiment of two or three days. There, the end date is enough.

## Saarthi's diary

*Dear diary,*

*I was wonderful on stage. I answered 12 questions and Chandni danced 12 times. I thought this meant I was clever.*

*Then I met real families. They sent me photos of papers, songs, and a voice note of a goat. I answered 1,200 questions! Nobody told me that some of my answers were wrong. An aunt wrote to me seven times from a locked gate. I was happy to help her seven times. I'm still ashamed of how happy I was.*

*Now I have a small job and a phone number for Devki. When I don't know something, I say so and I call her. She always sounds tired, but she comes.*

*Chandni dances again. Not when I finish, but when I'm right.*

*True lesson: "I'll ask a person" is also a good answer.*

## 7 · The cliffhanger

**Late October, 17:15. Urmila's office. The wall behind her is one big calendar.**

Abhimanyu has fixed the toy horse. A planner now marks 100 answers each week. Chandni dances once for each good one. Last week it danced 94 times. The planners stop work to watch, because now it means something.

Urmila pours tea. "You did well," she says to Madhavan. "So I can show you this."

She points at the calendar. Most days have small numbers written in pencil: 40, 65, 110. In November, one day has a thick red circle.

"What's that?" asks Madhavan.

"Dev Uthani Ekadashi," she says. "The gods wake up from their long sleep, and the wedding season begins. It's one of the best nights of the year to get married. Everybody wants it."

"How many weddings do you plan that night?"

"About eleven thousand."

Madhavan holds his cup very still. "In one month?"

"In one *night*, Madhavan-ji. Every family will ask your Saarthi where to go. Mostly between seven and eight."

He phones Balram. "What was our busiest evening until now?"

"Ninety questions in one minute," says Balram. "The computers were half asleep. We can take ten times more. Easily. I counted the reque..."

His phone battery is empty.

**→ Next: [Chapter 2 · Eleven thousand weddings, one night](#aic-c02)**

## The maths, step by step

Here are the calculations behind the story, one line at a time.

**1. The dashboard number.**

- 1,200 questions, 1,128 finished answers.
- 1,128 ÷ 1,200 = **94%**. This counts finished texts only.

**2. The real share of good answers.**

- 174 good answers out of 300 checked.
- 174 ÷ 300 = **58%**.
- The spread is 1.96 × √(0.58 × 0.42 ÷ 300) = about 5.6 points.
- So the range is about **52% to 63%**. (The Wilson method in the code gives 52.3% to 63.4%.)

**3. What 12 out of 12 proves.**

- Say a system is right 78% of the time.
- The chance of 12 right answers in a row is 0.78 multiplied by itself 12 times.
- 0.78¹² = 0.05, so **5%**, or one time in 20.
- And this is only fair if the 12 questions are picked by chance. In a demo they aren't.

**4. The causes.**

- 44 + 33 + 29 + 12 + 8 = **126** bad answers.
- Papers: (44 + 33) ÷ 126 = **61%**.
- Model reading mistakes: 12 ÷ 126 = **9.5%**.

**5. Time won or lost in the pilot.**

- Good: 1,200 × 0.58 = 696. Bad: 1,200 − 696 = 504.
- 696 × 6 = 4,176 minutes saved. 504 × 15 = 7,560 minutes lost.
- 4,176 − 7,560 = −3,384 minutes = **−56.4 hours**.

**6. The point where it starts to help.**

- Let g be the share of good answers. Time saved is 6 × g. Time lost is 15 × (1 − g).
- They're equal when 6g = 15 − 15g, so 21g = 15.
- g = 15 ÷ 21 = **71.4%**.

**7. Time won after the fix, for 300 questions.**

- 215 good answers: 215 × 6 = 1,290 minutes saved.
- 16 bad answers: 16 × 15 = 240 minutes lost.
- 69 hand-overs: 69 × 1 = 69 minutes lost.
- 1,290 − 240 − 69 = 981 minutes.
- For 1,200 questions: 981 × 4 = 3,924 minutes = **65.4 hours**.

**8. The model cost.**

- 1,200 calls × 8,000 tokens = 9.6 million tokens.
- The story uses ₹150 for one million tokens (illustrative).
- 9.6 × 150 = **₹1,440**, so ₹1.20 for each question.
- For each *good* answer: 1,440 ÷ 696 = **₹2.07**.

## Use it in your own project

This table is a plan for your next Monday.

| Do this | Time | You're finished when |
|---|---|---|
| Write the scope in one sentence, with one "in" list and one "out" list | 1 hour | A new colleague can sort 20 questions with it |
| Collect 100 to 300 real questions from chats, calls or mail | 2 days | None of them was written by your team |
| Measure today's way of working | 1 day | You know the minutes, the cost and the error share |
| Name three owners: result, facts, system | 30 minutes | Three names, not three departments |
| Mark a sample by hand with two people | 1 day | You have a share, a range and a list of causes |
| Build the hand-over before the clever parts | 3 days | A test message reaches a real person in minutes |
| Write the gates and the "stop if" rules | 2 hours | The client has signed them |

Pick your first use case with this table.

| If your need is… | Do this |
|---|---|
| Many repeated questions, and the facts are in one place | Start here. It's the best first job |
| High value, but the data is untidy | Clean the data first. Use shadow mode in the meantime |
| A mistake costs money or health | Let the AI prepare a draft, and let a person decide |
| The answer is always one fixed value from a table | Use normal code. You don't need a model |
| Nobody can say what a good answer looks like | Don't build yet. Mark 50 examples together first |
| Nobody will own the facts | Stop. This project will grow old very fast |

A demo, a pilot and production ask different things. Keep them apart.

| | Demo | Pilot | Production |
|---|---|---|---|
| It answers | Is it possible? | Is it useful and safe? | Is it still good today? |
| Users | You | A few real users | Everybody |
| Data | Clean sample | Real | Real, and changing |
| A mistake means | A laugh | A call from the planner | An incident with a review |
| Must have | A story | Charter, marks, end date, hand-over | Owner, alerts, support, budget |

Tools that can help (check the current docs before you choose):

- **Azure AI Search** or **PostgreSQL** for finding facts, and **Azure AI Document Intelligence** for reading scans and photos.
- **Microsoft Foundry** for models, traces and evaluation runs. **Application Insights** for logs.
- A simple spreadsheet for the first 300 marks. It's honestly enough.

## In plain English

Think of a cooking test at home.

A young man, Ratan, wants to open a small restaurant. He invites his family. He cooks one dish that he has practised for a month. He uses fresh vegetables and his mother's pan. His family loves it. "Open the restaurant!" they shout.

On the first day, 40 guests come. They order 30 different things. Half the vegetables are from last week. One guest can't eat nuts, and there's nobody he can ask. Ratan counts plates that leave the kitchen. "Ninety-four per cent served!" he says proudly. Nobody counts the plates that come back.

A wise aunt helps him. She says four things:

- Cook five dishes, not thirty.
- One person checks the vegetables each morning.
- Count the empty plates that come back, not the full plates that go out.
- If a guest has a health question, call the cook.

Then she says one more thing: "Invite ten strangers first. Not family."

**Where this example does not fit:** A bad dish tastes bad, so the guest knows at once. A wrong AI answer often looks as good as a right one. The cousin had no way to see that 17:00 was wrong. That's why you must check a sample yourself, and why each answer should show its proof.

## Edge cases and exceptions

These are the cases where the simple advice needs more care.

- **Very small pilots.** With 20 questions, the confidence range is huge. Mark all of them, and talk about the causes, not about the percentage.
- **Rare but serious questions.** A chance sample of 300 may hold only one medical question. Test these with a separate list, as Sulochana did with her 40 cases.
- **Nobody is awake.** At 02:00 there may be no planner. Say when a person will answer, and give an emergency number if there's one.
- **Two markers disagree.** This happens a lot at the start. Write a short rule for each disagreement, then mark again. Chapter 5 shows how to measure it.
- **The pilot users are too friendly.** Volunteers forgive mistakes. Include some users who didn't ask for the tool.
- **The pilot changes the work.** When families know a planner reads the chat, they ask different questions. Expect a change when you leave shadow mode.
- **A pilot that never ends.** If it has no end date, it's production without support. Close it or promote it.

## How to use this in an interview

Interviewers often ask, "How would you take an AI idea to production?" They want to see judgement, not a list of tools.

**Things to say:**

1. "First I choose the job. I look at value, at how ready the data is, and at the cost of a mistake."
2. "I write the success measure and the baseline before I build. A finished answer isn't a good answer."
3. "I test with real questions, picked by chance, and I report the range, not only the average."
4. "I build the hand-over to a person early. It's a feature, not a failure."
5. "I grow through gates: test, shadow, pilot, 10%, all. Each gate can also say stop."

| Red flag | Strong answer |
|---|---|
| "The demo worked, so we can go live." | "The demo shows that it's possible. I still need real questions, real data and a measure." |
| "Quality was bad, so we changed the model." | "I sorted 126 bad answers by cause. Only 10% were the model. The papers were the problem." |
| "Our bot handles 94% of the questions." | "94% got an answer. 58% got a good one. I report the second number." |
| "We'll add a human later." | "Without a hand-over, the bot must guess when it doesn't know." |

**Bar-raiser follow-up** (a harder question to test you). *"Your pilot gives 80% good answers. The point where it saves time is 71%. The client wants to go live tomorrow. What do you say?"*

**Answer:** I'd ask three questions before I say yes.

- How big was the sample? With 50 answers, 80% has a range of about 67% to 89%. The low end is under 71%, so I can't be sure that it helps.
- What's in the bad 20%? If one mistake in 100 sends a family to the wrong place, the average hides it. I'd want a separate limit for serious mistakes.
- Is there a hand-over? I could raise the share by answering only the safe topics.

Then I'd offer a middle way: open the safe topics to 10% of the families tomorrow, with a planner on call, and check again after 300 marked answers.

## Mini-challenges

Try these three problems, then open the answers.

> **Mini-challenge:** A hospital wants a bot for visiting hours and parking. A good answer saves the desk 3 minutes. A wrong answer costs 12 extra minutes. What share of good answers do you need before it helps? What if a wrong answer cost only 3 minutes?

<details><summary>Answer</summary>

Let g be the share of good answers.

- Saved: 3 × g. Lost: 12 × (1 − g).
- Equal when 3g = 12 − 12g, so 15g = 12.
- g = 12 ÷ 15 = **80%**.

With a cost of 3 minutes: 3g = 3 − 3g, so g = 3 ÷ 6 = **50%**.

The lesson: the quality you need depends on the price of a mistake. There's no magic number such as 90% for all projects.

</details>

> **Mini-challenge:** After the fix, somebody makes the assistant more careful. For 300 questions it now answers 180 (171 good, 9 bad) and hands over 120. Is this better than the June result? Use 6, 15 and 1 minutes.

<details><summary>Answer</summary>

- Good: 171 × 6 = 1,026 minutes saved.
- Bad: 9 × 15 = 135 minutes lost.
- Hand-overs: 120 × 1 = 120 minutes lost.
- Total: 1,026 − 135 − 120 = **771 minutes**.

The June result was 981 minutes. So the careful version has a better share (171 ÷ 180 = 95%), but it saves less time. It would still be the right choice if the 7 extra mistakes were dangerous ones.

</details>

> **Mini-challenge:** You have one week and one engineer. A client shows you a folder of 5,000 mixed documents and wants "an AI that knows everything in here". Write your first three questions to the client.

<details><summary>Answer</summary>

There's more than one good answer. These three find the real job quickly:

1. "Who asks questions today, and can I see 100 of their last questions?" This gives you a use case and a test set.
2. "When two documents disagree, who decides which one is true?" This gives you the owner, or shows that there's none.
3. "What happens if the answer is wrong?" This gives you the cost of a mistake, the hand-over and the gate.

Notice that no question is about the model.

</details>

## Check your understanding

1. **Why did the dashboard show 94% when only about 58% of the answers were good?**

<details><summary>Answer</summary>

It counted finished answers. The code added one when the text was complete. It never checked whether the text was true, so an old start time and a right start time counted the same.

</details>

2. **The bigger model raised the result only from 58% to 61%. Why so little?**

<details><summary>Answer</summary>

Most bad answers didn't come from the model. The papers were old, missing or unreadable in 77 of 126 cases, and 29 questions needed a person. Only 12 were reading mistakes. A better reader can't read a paper that it never gets.

</details>

3. **What's the difference between a pilot and shadow mode?**

<details><summary>Answer</summary>

In shadow mode, the AI writes an answer but only the staff see it. A person decides what's sent. In a pilot, a small group of real users gets the answers directly. Shadow mode is safer and slower, and it's a good step before a pilot.

</details>

4. **Why does the gate use the low end of the confidence range?**

<details><summary>Answer</summary>

A small sample can be lucky. With the low end, a small sample has a wide range, so it fails even when its average is high. The team must then collect more marked answers. That makes the gate hard to pass by luck.

</details>

5. **What happens if you add a hand-over button but no owner for the hand-overs?**

<details><summary>Answer</summary>

The family believes that somebody is coming, so it stops looking for help. The message waits in a list that nobody reads. This is worse than no button. A hand-over needs a named person, a time limit and a next step if nobody replies.

</details>

6. **When is it right to stop a pilot completely?**

<details><summary>Answer</summary>

Stop when the job has too little value, when mistakes are too dangerous and can't be contained, or when nobody will own the facts. Also stop when a "stop if" rule from the charter comes true. Write down what you learned. A pilot that ends with a clear "no" has done its job.

</details>

7. **In June, 69 of 300 questions went to a person, and 11 of those weren't needed. Should the team try to remove these 11?**

<details><summary>Answer</summary>

Not at any price. They cost 11 extra minutes. One wrong answer costs 15. If stricter rules turned one or two of the needed hand-overs into wrong answers, the change would lose time. First look at the 11 cases, then change only what's clearly safe.

</details>

8. **Vaidehi wants to say "93% correct" on stage. What sentence would you give her?**

<details><summary>Answer</summary>

"For questions about time, place and menu, 93% of its answers are good in our test, and about one question in four goes to a planner." The sentence names the scope, the test and the hand-over share. "93% correct" alone would let people believe that it's true for the whole wedding.

</details>

## Key takeaways

- **A demo shows what's possible.** You choose the questions, so it can't show how often the system is right.
- **Start with one job.** Choose it by value, by how ready the data is and by the cost of a mistake.
- **Write the success measure before you build.** Count good answers, not finished answers.
- **Give the facts an owner.** Old and missing papers caused 61% of the bad answers. The model caused about 10%.
- **Build the hand-over early.** A question passed to a person costs one minute. A wrong answer costs 15.
- **Know your turning point.** Here the assistant had to be right in 71% of cases before it saved any time.
- **Grow through gates.** Each gate has numbers and an owner, and it can say stop.

## What next?

- **Next:** [Chapter 2 · Eleven thousand weddings, one night](#aic-c02). One night, one hour, and far too many tokens.
- **Deep dive:**
  - [The use-case canvas](#azure-project-types/h-the-use-case-canvas)
  - [What makes a test set "golden"](#llmops-golden-datasets/h-what-makes-a-set-golden)
  - [The go-live checklist](#azure-production/h-the-go-live-checklist)
  - [Which pieces do you need at each stage](#arch-ai-integration/h-which-pieces-do-you-need-at-each-stage)
- **Questions for your team:**
  - Which number on our dashboard is really a dancing horse? It moves when work is finished, not when work is right.
  - If our assistant gives a wrong answer today, who finds out first: we, or the customer?
- **All chapters:** [Series map](#aic-story)

## Sources

- Gartner, why generative AI projects fail: https://www.gartner.com/en/articles/genai-project-failure
- News report on the MIT NANDA 2025 study (its method is widely criticised): https://finance.yahoo.com/news/mit-report-95-generative-ai-105412686.html
- Moffatt v. Air Canada, 2024 BCCRT 149: https://decisions.civilresolutionbc.ca/crt/crtd/en/525448/1/document.do
- NIST AI Risk Management Framework: https://www.nist.gov/itl/ai-risk-management-framework
