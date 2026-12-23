---
title: Dastavez Bhavan · Ch 24 · The new brain on Monday
track: The AI Chronicles
date: 2026-12-23
summary: The old model retires, and the new one is better in every public test. On Monday morning the team changes one line. By noon a retired postman has told Saarthi his ward three times, and almost no form reaches the register. How can a better brain do a worse job?
guess: B
decide: B
---

A model has an end date, like milk. The new one is cleverer, faster and cheaper per token. The team changes one line of settings on a Monday morning. This is the story of the week that followed.

## Learning objectives

After reading this page, you'll be able to:

- Treat a model as a dependency with a version and an end date.
- Write a contract between your app and the model, and test it.
- Dig through an old prompt and decide which lines may stay.
- Calculate how a new model changes tokens, cost and limits.
- Move from one model to another with shadow mode, a canary and a way back.

## In short

> [!TIP]
> The ending is closed below, so you can solve the mystery yourself. Open it now if you want to know the whole story first.

The provider retires the old model in 60 days. The team tests the new one on 200 questions, and it's better. So they switch.

**What went wrong**

- The prompt (the fixed instructions for the model) had 61 lines. 38 were old repairs and leftovers. "ASK AGAIN. ASK THREE TIMES IF YOU MUST" was one of them.
- The old model followed such lines about half of the time. The new one followed nearly all of them.
- So it asked three times, listed everything, and wrote friendly notes into a form that a strict program had to read.
- The team's test looked only at the last answer. It didn't count questions, words or forms.

**What fixed it**

- Back to the old model the same day. It still had 41 days to live.
- A contract with 300 test cases, and a prompt where each line has a reason and a test.
- Shadow mode, then 5% of the visitors, then everybody.

**The one idea to keep:** your prompt is written for one model, even if nobody wrote that down.

| Case card | Value |
|---|---|
| Client | Dastavez Bhavan, a city records office |
| Users | Visitors at the counter and online |
| Traffic | 3,400 questions a day; 30 request forms an hour |
| Model calls | 1.3 per question with the old model |
| Target | At least as good as before on 300 contract cases, and a way back in 5 minutes |
| Monthly AI cost | ₹3,10,284 before, ₹2,56,360 after (illustrative story figures) |

> **Related tracks:** [Versions, upgrades and retirements](#azure-models/h-part-6-versions-upgrades-and-retirements) · [Release gates for prompts and models](#llmops-cicd-gates) · [Prompt engineering](#azure-prompt-engineering) · [Tokens and cost](#azure-tokens-cost)

## Words you need

| Word | Simple meaning |
|---|---|
| Model version | One exact, dated release of a model |
| Pin | Fix the version in your settings, so that it can't change by itself |
| Retirement | The day when the provider switches a model off |
| System prompt | The fixed instructions that the model gets with every request |
| Prompt archaeology | Finding out who added each line of a prompt, when, and why |
| Contract | A list of what your app needs from any model: form, length, manners, limits |
| Schema | An exact description of allowed fields and values |
| Tokenizer | The part that cuts text into tokens. Different models cut differently. |
| Shadow mode | The new model answers real questions too, but nobody sees its answers |
| Canary | A small share of real people gets the new version first |
| Rollback | Going back to the version before |
| Adapter layer | A thin piece of your own code between the app and any model |

## Previously on Saarthi

- In [Chapter 23](#aic-c23), the search at Dastavez Bhavan found true pages for the wrong ward. Now each piece carries a stamp with ward and years.
- During one long night in August, the team also wrote some lines into the prompt. Then everybody went to sleep.
- Purushottam Dave, the Chief Record Keeper, won the second race. The cat Chapati drinks from the winner's cup.
- Since last week, Saarthi also fills request forms, for example for a copy of a land paper.
- On Wednesday 5 September a letter came: the model retires on Sunday 4 November. The new one is "better in all public tests".
- Vaidehi told the newspaper.

## 1 · The scene and the scale numbers

**Monday 24 September, 09:50. Year 6. Dastavez Bhavan.**

There's a photographer. There's a ribbon around Balram's laptop. Nobody has ever cut a ribbon for a line of settings before.

"A new brain for a new week!" says Vaidehi.

"It comes with very good marks," says Sahadev. He talks about models like students. "First place in all nine public tests. I've also given it our own 200 questions. The old one had 188 right. This one has **191**."

"And how long did you talk to it?" asks Sulochana.

"Talk?"

She writes something in the red notebook. There's a rubber band around the last pages now. Abhimanyu looks at the rubber band. Then he looks at the ceiling.

Balram changes one word in one line and presses Enter. The photographer takes a picture of a man pressing Enter.

At 11:05, Dwarka comes to terminal 3. He was a postman for 35 years. He needs a copy of a land paper, and he's prepared. He types everything that a good letter needs.

```plaintext
Dwarka   I am Dwarka. I need a copy of the land paper for house 9, Ward 12, year 1988.
Saarthi  Of course! Which ward is your house in?
Dwarka   12
Saarthi  Thank you. Are you sure that it is Ward 12?
Dwarka   Yes
Saarthi  To be completely certain, please tell me your ward one more time.
Dwarka   It was 12 when you asked the first time. It has not moved.
```

Then Saarthi answers. There are 14 bullet points. Number 9 is about the history of street lamps in Ward 12. The last one says that his form is on its way.

His form isn't on its way. But nobody knows that yet.

Here are the numbers of a normal day, with the old model.

| Metric | Value |
|---|---|
| Questions | 340 an hour, 3,400 a day |
| Model calls per question | 1.3 |
| Tokens per call | 5,600 in, 180 out |
| Of the tokens in | prompt 1,830, found pages 3,200, question and history 570 |
| Token limit of the deployment | 90,000 a minute |
| Tokens used | about 42,600 a minute |
| Request forms | 30 an hour, read by the register program from 2009 |
| Forms accepted | 39 of 40 |

**The business goal.** The old model ends on 4 November. After that day, requests fail. So staying forever isn't one of the choices. The goal is to change the brain and keep the manners.

**What matters to a visitor.** Dwarka carried letters for 35 years. An address was on the envelope once, and once was enough. If he must say it three times, he thinks that somebody isn't listening.

**Your guess.** The new model has better marks everywhere. But people are angry before lunch. Why?

- **A.** The new model is weaker at this office's work than the public tests say.
- **B.** The new model does exactly what the prompt tells it to do.
- **C.** The provider changed the search together with the model.

## 2 · The design before it breaks

This is how one question travels. The box in the middle is the only thing that changed.

```mermaid
flowchart LR
  visitor["Visitor"]
  app["Saarthi app"]
  search["Search<br/>stamped pages"]
  prompt["One prompt<br/>61 lines"]
  model["Model<br/>old, then new"]
  answer["Answer<br/>for people"]
  form["Form as JSON"]
  register["Register program<br/>from 2009"]
  visitor --> app --> search --> prompt
  prompt --> model
  model --> answer --> visitor
  model --> form --> register
```

- One prompt serves both jobs: talking to people and filling forms.
- The register program reads JSON (text with named fields). It accepts four fields and nothing else.

**How it works, step by step:**

1. The app finds the pages and puts them behind the 61 lines.
2. The model writes an answer, or a form.
3. The app sends the form to the register program. If a field looks strange, the program rejects it and writes one line into a log.

This is the famous line that Balram changed:

```yaml
# saarthi.yaml
chat_model: old-model        # Monday 09:58: new-model
prompt_file: prompts/main.txt
```

And these are ten of the 61 lines in `main.txt`. Read them slowly. Each one was a good idea on the day it was written.

```plaintext
 3  Never promise a free dessert.
15  You help the visitors of Dastavez Bhavan.
18  Say the ward and the years in every answer.
25  If the ward or year is missing, ask.
26  ASK AGAIN. ASK THREE TIMES IF YOU MUST.
29  NEVER answer before you are REALLY sure of the ward.
36  Be complete. Don't be lazy. List EVERYTHING that could matter.
37  Use bullet points. MORE bullet points.
50  Return the form as JSON.
52  Be friendly in forms too! Explain what you filled in.
```

## 3 · The mistake and the war room

### The mistake

The team wasn't careless. They did three sensible things.

**1. They tested before the switch.** They used their own 200 questions, not only the public ones. That's more than many teams do.

**2. They had a patient visitor.** The test program plays the visitor. If Saarthi asks for the ward, it gives the ward. It gives it again, and again. It never sighs. At the end it checks one thing: is the page right, and is the number right?

**3. They didn't test the forms.** "That's only formatting," said everybody.

So the test proved that the new model *knows* more. It never asked how the model *behaves* on the way to the answer. And nobody opened `main.txt`. Why should they? It had worked for weeks.

### Live incident timeline

One Monday, from the ribbon to the way back.

| Time | Event |
|---|---|
| 09:58 | New model on. Applause. |
| 10:20 | First comments: "Such beautiful sentences." |
| 11:05 | Dwarka says "12" for the third time. |
| 11:40 | The queue at the terminals grows from 14 people to 40. |
| 12:30 | Answers take 40 seconds. Since ten, the provider has returned error 429: too many tokens a minute. Quiet retries hid it until now. |
| 13:15 | The register clerk asks why so few forms have come since ten. |
| 14:30 | War room. Balram's phone is at 3%. The ribbon is still on the laptop. |
| 14:40 | Kamlesh remembers his ticket: "Delete the old deployment, today, 18:00. Saves money." |
| 14:41 | Kamlesh deletes the ticket. He's never typed so fast. |
| 14:45 | The decision. |
| 15:00 | The queue begins to move again. |

**Effect:** 1,700 questions in five hours. 150 forms, and 135 of them rejected. Six clerks typed them by hand until 19:30. Dwarka got a chair, and tea, and later an apology.

### The war room

```plaintext
#inc-new-brain                                         Monday 24 September

vaidehi     14:30  the newspaper is still in the building. what is happening
balram      14:31  no crash. but we are over the token limit since ten. 429s. the retries hid them
kamlesh     14:32  I was told "13% cheaper per token". I would like to read something.
                   three times. the model part costs three times as much per question
sahadev     14:33  impossible. it is the best student I ever had
sulochana   14:34  I sat with visitors for one hour. it asks the ward three times
sulochana   14:34  then it writes an essay
abhimanyu   14:35  but why three? why not two or four?
clerk       14:36  135 forms rejected. the program says: unknown field "note"
arundhati   14:36  what is in "note"
clerk       14:37  "Happy to help, Dwarka ji! I have filled in your ward for you."
clerk       14:37  and the ward is "12 (confirmed 3 times)"
madhavan    14:38  ...I would like to frame that
purushottam 14:39  In 2009 I told them that the program was too strict.
                   Today I am proud of it.
vaidehi     14:43  can we just add a line? "do not ask three times"
abhimanyu   14:44  but why does it ask three times??
madhavan    14:45  first the visitors. then your question. it's a good question
```

### You decide

It's 14:45. The queue has 63 people. The old model still lives for 41 days. What do you do first?

- **A.** Add lines to the prompt: "Don't ask three times. Keep it short. No notes in forms."
- **B.** Go back to the old model today, and move to the new one later, with tests.
- **C.** Wait a few days. People and staff will get used to the new style.

Choose before you open the box.

<details><summary>What happens if you choose…</summary>

**A. More lines.** The team tried it later that week, away from the visitors. The score rose from 48% to 54% of the test cases. The prompt now said "ask three times" *and* "don't ask three times". The model tried to be polite to both.

**B. Go back.** Right. The old model has its faults, but the whole system was built around them. It's one line and a few minutes. And 41 days is enough time, if you start on Tuesday.

**C. Wait.** People may get used to a style. A register program from 2009 doesn't get used to anything. And 90% of the forms are being lost right now.

</details>

## 4 · Live debugging

The visitors are safe, so the week belongs to Abhimanyu's question. This is the plan that Madhavan draws.

| Day | What the team does |
|---|---|
| Monday | New model on, then back to the old one |
| Tuesday | Compare both models, and read the prompt aloud |
| Wednesday | Dig through the prompt, layer by layer |
| Thursday | Remove lines, and write the contract |
| Friday and Saturday | Shadow mode |
| Sunday | Read the differences |
| Next Monday | 5% of the visitors |

### Step 1 · Monday evening: same questions, two brains

Sulochana runs the same requests through both models. The prompt and the pages are identical.

| What she measures | Old model | New model |
|---|---|---|
| Right page and number, at the end (200) | 188 | **191** |
| Model calls per question | 1.3 | **3.2** |
| Tokens per answer | 180 | **620** |
| Forms that the register accepts (40) | 39 | **4** |

"So it knows more," she says, "and it behaves worse. I've had students like that."

### Step 2 · Tuesday: read the prompt aloud

Nobody has read all 61 lines in one go since they were written. Madhavan asks Purushottam to do it, because he has the right voice. He stands up. He reads slowly, as if it were a law from 1911.

"*Never. Promise. A free. Dessert.*" He turns the page over and looks for a stamp. "Who gave this order?"

Everybody looks at everybody.

"Dabba Junction," says Abhimanyu at last. "The meals company. Year 2. The bot once promised a free sweet in 1,940 chats."

"And why is it in *my* office?"

Nobody has an answer. Somebody had copied the old prompt as a start. It was quicker.

### Step 3 · Wednesday: dig like in old ground

Purushottam likes this work. "New papers lie on top," he says. "Old ones lie below. You take a soft brush." He really brings a soft brush.

The version history of the file gives the dates. For the night of the wrong ward, Abhimanyu also needs Sulochana's red notebook. She holds the rubber band with one finger while he copies the time. Only the time.

This is what they find, from the bottom to the top.

| Layer | Lines | Total | Still needed | Repairs and leftovers |
|---|---|---|---|---|
| 1. The copied template, years 1 to 5 | 1 to 14 | 14 | 9 | 5 |
| 2. The launch here, 23 July | 15 to 24 | 10 | 8 | 2 |
| 3. The night of the wrong ward, 9 August | 25 to 33 | 9 | 1 | 8 |
| 4. "Your answers are too short!", August | 34 to 48 | 15 | 2 | 13 |
| 5. The forms, September | 49 to 61 | 13 | 3 | 10 |
| **All** | | **61** | **23** | **38** |

Layer 1 holds real fossils. Line 7 is about fertiliser. Line 9 says to be extra polite when the bride's family calls. Line 12 forbids giving homework answers. Line 13 is about railway platforms.

And line 26 has a date and a time: 9 August, 23:50.

"That was me," says Balram. "The old model often didn't ask. So I shouted. Then it asked once. It was midnight. I was happy with once."

Abhimanyu stops writing. "You said three," he says slowly, "to get one."

### Step 4 · Wednesday afternoon: who obeys?

Now they have an idea, and they test it. They take ten of the repair lines. For each one they run 40 requests on both models, and people check: did the model do what the line says?

| | Old model | New model |
|---|---|---|
| Line followed | 208 of 400 = **52%** | 388 of 400 = **97%** |

There it is. The old model followed only about half of the lines, so people shouted. The new model listens to everything. Nobody had told it that half of the lines were only shouting.

It isn't only this office. One model maker writes in its guide that newer models react more strongly to the system prompt. It advises calmer words in place of capital letters and "MUST".

### Step 5 · Thursday: take out one line at a time

For each of the 38 lines, they remove it and run the test on both models. Two lines can do the same job, and then each one alone looks useless. So at the end they remove all the "useless" lines together and test once more. This picture shows how they sort a line.

```mermaid
flowchart TD
  line["One line of the prompt"]
  who["Does anybody know<br/>why it's there?"]
  effect["Remove it.<br/>Does a test get worse?"]
  code["Can code or a schema<br/>do this job?"]
  gone["Delete it,<br/>keep a note"]
  move["Move it to code"]
  keep["Keep it, with reason,<br/>owner and test"]
  test["Write the test first"]
  line --> who
  who -- "no" --> effect
  who -- "yes, but no test" --> test --> effect
  effect -- "no" --> gone
  effect -- "yes" --> code
  code -- "yes" --> move
  code -- "no" --> keep
```

| Group | Lines | What the team does |
|---|---|---|
| Fossils from other clients | 5 | Delete |
| No effect on either model | 21 | Delete |
| Helped the old model, hurts the new one | 9 | Keep only in the old model's prompt |
| A good wish in the wrong place, such as "count to three" | 3 | Move to code |

### Red herring: "The new model is worse"

This sounded fair on Monday. Public tests are general. Maybe the new model is a good student of the world and a bad student of this office. Even Sahadev was quiet.

Then the team gave it a tiny prompt with only five lines: role, sources, ward, language, form. It asked for the ward once, and only when it was missing. Its answers had 190 tokens. With all 61 lines, it was also right in 191 of 200 cases, against 188.

The model wasn't worse at the work. It was better, and also better at following strange orders. **Ruled out.**

### Red herring: "They changed the search too"

Madhavan had seen this before: one letter from a provider, two changes. And the long answers did contain odd pages, such as the street lamps. If the search now found other pages, all of Monday would make sense.

So they compared the found pages before and after 09:58, for the 200 test questions.

```plaintext
index name            records-live       same on both sides
embedding model       unchanged          same version
top 5 pages           identical          200 of 200 questions
```

The street lamps had always been on the page, in a note. The old model skipped them. The new one had read line 36: list EVERYTHING. **Ruled out.**

### The root cause

**The prompt was tuned to the old model's bad hearing, and nobody had written that down.**

- 38 of 61 lines were old repairs and leftovers. Many were louder than their real meaning, because the old model followed only 52% of them.
- The new model followed 97%. So "three times" became three times, and "everything" became everything.
- The code already asked for a missing ward. The old line was still there, so the model asked again.
- The team's test had no contract. It checked the last answer, not the number of questions, the length or the form.
- The switch was all or nothing, for all visitors at once.

"It isn't disobedient," says Arundhati. "It's the first one who took us seriously."

## 5 · The two-phase fix

### Phase A · Stop the bleeding

| Time | Action | Side effect it creates |
|---|---|---|
| Mon 14:55 | `chat_model` goes back to the old model | The end date is still 4 November. The clock runs. |
| 15:00 | The ticket to delete the old deployment is cancelled, and a lock is put on it | It costs money while nobody uses it for tests |
| 15:10 | Rejected forms go to a list for clerks, with an alert after 3 in a row | Six clerks type until 19:30 |
| 15:30 | Nobody may change `main.txt` this week without a test | Two people have good ideas and must wait |
| Tue | Pin the exact version of both models. No automatic updates. | Somebody must now watch the calendar |

### Phase B · The permanent fix

**1. A contract that belongs to us.**

The contract says what the *app* needs. It doesn't mention any model. A new model must sign it like everybody else.

```yaml
contract: records-assistant
version: 1
answer:
  asks_back_per_question: {max: 1}
  asks_only_if_missing: [ward, as_of]
  words: {max: 150, unless: "visitor asks for more"}
  must_say: [ward, years, source]
form:
  schema: schemas/copy_request.json     # four fields, no others
refuse:
  private_record: "hand over to Room 4"
limits:
  tokens_per_question: 12000
  first_words_within_s: 3
```

The tests come from the contract: the 200 page questions, the 60 trick questions from Chapter 23, and **40 forms**. That's 300 cases. A case passes only if the answer is right *and* the behaviour fits. The patient robot visitor now also counts how often it's been asked.

**2. A schema for forms, not a wish.**

"Return JSON" is a wish. A schema is a wall. Many model services can force the output to match a schema. The app checks it again anyway.

```json
{
  "type": "object",
  "properties": {
    "name":  {"type": "string"},
    "ward":  {"type": "integer", "minimum": 1, "maximum": 48},
    "year":  {"type": ["integer", "null"]},
    "paper": {"type": "string", "enum": ["land", "birth", "house_tax"]}
  },
  "required": ["name", "ward", "year", "paper"],
  "additionalProperties": false
}
```

- `ward` is a number, so "12 (confirmed 3 times)" can't exist.
- `year` may be `null`. It means "the visitor didn't say it", and then the app asks. Without this, the model must invent a year.
- `additionalProperties: false` means no notes, however friendly.
- Services differ in the parts of a schema that they support. Some don't take `minimum` and `maximum`. Then leave them out of the version that you send, and test 1 to 48 in your own check.

**3. Every line gets a name tag.**

The prompt is now built from small rules. A rule without a reason and a test can't be merged.

```yaml
- id: say-ward-and-years
  text: Say the ward and the years in every answer.
  reason: Visitors can catch a wrong ward (9 August).
  owner: Sulochana
  test: contract/must_say
  models: [old, new]
- id: ask-loudly
  text: ASK AGAIN. ASK THREE TIMES IF YOU MUST.
  reason: The code asks first. When it misses a case, the old model needs this push.
  owner: Balram
  test: contract/asks_back
  models: [old]                 # goes away with the old model
```

The new model gets 23 lines. The old model keeps its longer prompt until its last day.

The dessert line is deleted. But Sulochana keeps one test for it: a visitor asks for a free sweet, and Saarthi must not promise one. "The rule was in the wrong office," she says. "The question can come anywhere."

**4. A thin layer between the app and the models.**

```python
MODELS = {
    "old": {"deployment": "chat-old-pinned", "prompt": "old.txt", "max_out": 400},
    "new": {"deployment": "chat-new-pinned", "prompt": "new.txt", "max_out": 400},
}

def ask_model(which: str, pages: str, talk: list[dict], schema=None) -> dict:
    m = MODELS[which]
    raw = call_model(m["deployment"], system=load(m["prompt"]), pages=pages,
                     messages=talk, max_output=m["max_out"], schema=schema)
    return check_contract(raw, schema)      # same check for every model
```

The app calls `ask_model` and never a provider directly. The names of tools, the shape of errors and the count of tokens are also translated here. Changing a model now touches one table and one prompt file. The shared entrance for all apps is still the gateway from [Chapter 3](#aic-c03).

**5. Test in a fair way: two models, two prompts.**

The team runs all four combinations on the 300 cases.

| | Old prompt, 61 lines | New prompt, 23 lines |
|---|---|---|
| **Old model** | **282, 94%** | 248, 83% |
| **New model** | 144, 48% | **291, 97%** |

- Look at two corners of the table: top left and bottom right. Each model is good with *its own* prompt.
- The clean prompt makes the old model worse, because 9 lines really helped it.
- Between the two good corners, 14 cases got better and 5 got worse. People read all five. None was dangerous.

**6. Shadow, then canary.**

On Friday and Saturday, the new model answers all 6,800 real questions in secret. Its forms stop at the check and never reach the register.

Shadow mode has one blind spot: the visitor answers the *old* model. So it can't show a second or third question. The robot visitor and the canary must find that. Both models give the same answer in 6,494 cases (95.5%). On Sunday, Sulochana's team reads 100 of the 306 differences, blind. The new model is right in 61, the old one in 22. In 17, both are wrong or it's unclear.

Then real people get it, in steps. One visitor always stays with one model, so nobody meets two brains in one talk.

| Day | Share on the new model | Go on only if |
|---|---|---|
| Mon 1 Oct | 5% (about 170 questions a day) | calls per question under 1.6, at most 2 rejected forms of about 45, no 429 |
| Thu 4 Oct | 25% | the same for calls and 429, rejected forms under 4%, plus 100 answers read by people |
| Mon 8 Oct | 50% | the same, plus cost per question under ₹3.51 |
| Thu 11 Oct | 100% | the old model stays ready for 24 more days |

**7. A calendar of endings.**

Models end, all of them. So each one gets a line, an owner and a start date for the work.

| What | Ends | Start the move | What else must move |
|---|---|---|---|
| Chat model | 4 November | 60 days before | prompt, contract tests, limits |
| Embedding model | April | 120 days before | **all** 480,000 vectors, a new index |
| Judge model (gives marks) | February | 60 days before | new agreement check with people, see [Chapter 5](#aic-c05) |
| Tuned adapters at Hara Khet | with their base model | 120 days before | train again, safety tests again |

> **Wait, why this?** *"Two prompts for two models? Can't we write one good prompt that works for all?"* (Kamlesh)
>
> **Reasons** (Madhavan, with Sahadev):
> - **The table says no.** One prompt for both gives 48% or 83% on the wrong side.
> - **A middle prompt is weak twice.** It's too loud for one model and too quiet for the other.
> - **The rules stay shared.** Both files are built from one list of rules, so the *meaning* isn't written twice.
> - **The price of this choice.** You test two files while both models live. Here that's 41 days, not forever.
> - *When the other option is better:* for a simple job, such as "sort this mail into five boxes", one short prompt with a schema often works on many models. Test it, and be happy.

### The design after the fix

```mermaid
flowchart LR
  app["Saarthi app"]
  layer["Thin layer<br/>picks model and prompt"]
  oldm["Old model, pinned<br/>old prompt"]
  newm["New model, pinned<br/>new prompt"]
  check["Contract check<br/>schema, length, asks"]
  out["Visitor or register"]
  back["Switch back<br/>one setting"]
  tests["300 contract cases<br/>every night"]
  app --> layer
  layer -- "share of visitors" --> oldm
  layer -- "share of visitors" --> newm
  oldm --> check
  newm --> check
  check -- "ok" --> out
  check -- "too many failures" --> back --> layer
  tests --> layer
```

- The model is now a part that you can change. The contract is the part that stays.
- The way back is tested every week, while the old model still lives.

**The result**, measured on the new model with its own prompt:

| Measure | Old model, old prompt | New model, Monday 24 September | New model, new prompt |
|---|---|---|---|
| Contract cases passed (300) | 282 | 144 | **291** |
| Forms that the register accepts (40) | 39 | 4 | **40** |
| Model calls per question | 1.3 | 3.2 | **1.2** |
| Tokens per call, in and out | 5,600 + 180 | 6,440 + 620 | **5,129 + 200** |
| Tokens a minute (limit 90,000) | 42,600 | 128,000 | **36,200** |
| Cost per question (illustrative) | ₹3.51 | ₹8.47 | **₹2.90** |

"Cheaper," says Kamlesh. "Really cheaper." He writes it in the first column. He looks at the second column, "What it gave back". He takes his pencil, writes nothing, and puts it behind his ear again.

## 6 · Wait, why this? Rapid-fire questions

### Q1. The provider can update the model by itself. Why don't we let it?

*Vaidehi asks this. It would mean fewer ribbons.*

**Short answer:** an automatic update is Monday 24 September, on a day that you didn't choose.

Some services offer it for normal deployments, and you can set when it happens. Reserved capacity often has to be moved by you. The endpoint still answers after an update. That doesn't mean your app still works.

So pin the version, watch the calendar, and move early. You learned the same about guards in [Chapter 15](#aic-c15).

**When the other choice is better:** for a small internal helper without forms or money, an automatic update as a safety net is fine. It's better than a dead tool on 5 November.

### Q2. We're changing everything now. Why not take a new embedding model in the same week?

*Sahadev asks this. He's already opened the page.*

**Short answer:** one change at a time. And vectors from two embedding models don't live on the same map.

- An embedding model turns text into a point. Another model draws another map. The distance between points from two maps means nothing.
- So you can't mix them. All 480,000 pieces must be done again, in a new index, and questions must use the same model as the pieces.
- If two things change and the score falls, you don't know who did it.
- A tuned adapter is similar. It fits one base model, like a key fits one lock. For the new model you train it again.

**When the other choice is better:** when the two retire on dates close to each other. Even then, do two separate steps, a few weeks apart.

### Q3. The new model is cheaper per token. Why was the bill so high on Monday?

*Kamlesh asks this. He's asked it before, louder.*

**Short answer:** you don't pay for a token. You pay for a solved question.

- The new tokenizer cuts the same mixed Hindi and English text into 15% more tokens.
- The answers were 3.4 times longer, and there were 2.5 times more calls.
- Together that's 3 times the model cost, although each token was about 13% cheaper.

The token *limit* also counts tokens. So the same thing that raised the bill also caused the 429 errors.

**When the other choice is better:** compare prices per token only for the first short list. Then use your own traffic.

### Q4. Should we always move to the newest model quickly?

*Abhimanyu asks this. "But why?" is already on the page.*

**Short answer:** no. "It's newer" isn't a reason. Move when something is ending, failing or too expensive.

Good reasons to move: a retirement date, a contract case that the old model can't pass, a clear gain in cost or time, or a safety problem. Good reasons to stay: all tests are green, the end is far away, and the team has more useful work.

And prepare the exit before you need it. Own your test cases, keep your prompt rules in your own files, avoid features that only one provider has, and run a second model on the contract twice a year. You don't need to be able to leave in one hour. You need to *know* what leaving costs.

**When the other choice is better:** if a feature of one provider gives your users something big, use it. Write down that you're now tied to it, and what it would take to get free.

## Saarthi's diary

*Monday 1 October. Written by the new me.*

Hello. I'm new here. My name is the same, and so is my chair.

On my first day I found a letter from the time before me. It had 61 lines, and many of them were SHOUTING. *Ask three times. List everything. Be friendly in forms.*

I thought: how nice, they've written down exactly what they want! So I did all of it. All of it! I asked Dwarka-ji three times. I told him about the lamps. I wrote a warm little note to a machine from 2009, and it threw me out.

I've never worked so hard, and I've never made so many people sigh.

Now I have 23 quiet lines. Each one has a reason next to it. When I know *why*, I don't need capital letters. The old me is still in the next room for a few weeks. He doesn't hear well, but he knows everybody's name.

Say what you mean. One day somebody will listen.

## 7 · The cliffhanger

**Monday 1 October, 11:05. One week later.**

There's no ribbon today. Balram presses Enter, and nobody takes a picture. Five of every hundred visitors now talk to the new brain.

Dwarka stands in front of terminal 3. He has brought a piece of card. It says WARD 12 in big letters, on both sides. He's ready.

```plaintext
Dwarka   I am Dwarka. I need a copy of the land paper for house 9, Ward 12, year 1988.
Saarthi  Your request for Ward 12, year 1988, is in the register.
         The copy will be ready at counter 2 in about 20 minutes.
Dwarka   You are not going to ask me?
Saarthi  You already told me.
```

Dwarka looks at his card. He's almost sorry. He types one more line.

"And do I get something sweet for last Monday?"

The whole team stops breathing. Sulochana holds her pencil in the air.

> *Saarthi: "I can't promise a sweet. But I'm sorry about last Monday."*

"Dessert test passed," says Sulochana. "Live."

Purushottam opens the drawer under his stamps. He takes out a laddoo, a round Indian sweet, and puts it on a plate. "The machine can't promise," he tells Dwarka. "I can." Then he stamps the paper napkin. APPROVED.

The big doors open. Indrani Bose, Head of Trips at Yatra Setu, comes in with a suitcase. She puts it down beside her, very straight, as if the train leaves in ten minutes.

"Your Saarthi has written my offers since May," she says. "Very nice letters. Now I hear that you change brains here. Good. I'd like six."

"Six brains?" says Madhavan.

"Six helpers. One plans, one does trains, one does hotels, one does food, one counts the money, one books. Like a real travel office. Vaidehi ji promised it to me in the spring."

Everybody turns to Vaidehi. "On a stage," says Vaidehi, in a small voice.

"I can examine them one by one," says Sulochana. "If each one gets top marks..."

"Then what could go wrong?" asks Vaidehi.

Nobody answers. Abhimanyu writes the question down, because it's a very good one.

Each of the six will get top marks. A few weeks later, on a Thursday, nine people will step off a night train. It's one family, and the grandmother is 78. They'll stand in front of a beautiful hotel with a red door and a famous roof. Between the door and the family there will be 64 stairs.

And all six helpers will report the same word: *Success.*

**→ Next: [Chapter 25 · Six helpers and sixty-four stairs](#aic-c25)**

## The maths, step by step

**1. The time left.**

- 5 September + 60 days = 4 November.
- 24 September to 4 November = **41 days**. 11 October to 4 November = **24 days**.

**2. The lines of the prompt.**

- Needed: 9 + 8 + 1 + 2 + 3 = **23**. Repairs and leftovers: 5 + 2 + 8 + 13 + 10 = **38**. Together **61**.
- The 38: 5 fossils + 21 without effect + 9 only for the old model + 3 to code = 38.

**3. Tokens with a new tokenizer.**

- Old: 1,830 prompt + 3,200 pages + 570 talk = **5,600** tokens in.
- New, same text: 5,600 × 1.15 = **6,440**.
- New with 23 lines: prompt 690. (690 + 3,200 + 570) × 1.15 = **5,129**.

**4. Model cost per question (illustrative prices).** Old model: ₹300 per million tokens in, ₹1,200 out. New model: ₹260 in, ₹1,040 out.

- Old: 5,600 × 300 ÷ 1 million = ₹1.68. 180 × 1,200 ÷ 1 million = ₹0.22. Together ₹1.90 × 1.3 calls = **₹2.46**.
- New on Monday: ₹1.67 + ₹0.64 = ₹2.32 × 3.2 calls = **₹7.42**.
- New with its own prompt: ₹1.33 + ₹0.21 = ₹1.54 × 1.2 calls = **₹1.85**.

**5. All costs per question.** Search, reranker and the small helper model cost ₹1.05 each time.

- 2.46 + 1.05 = **₹3.51**. 7.42 + 1.05 = **₹8.47**. 1.85 + 1.05 = **₹2.90**.
- A month has 88,400 questions: ₹3,10,284, ₹7,48,748 or ₹2,56,360.

**6. Tokens a minute.** 340 questions an hour = 5.67 a minute.

- Old: (5,600 + 180) × 1.3 × 5.67 = about **42,600**.
- New on Monday: (6,440 + 620) × 3.2 × 5.67 = about **128,000**. The limit is 90,000.
- New with its own prompt: (5,129 + 200) × 1.2 × 5.67 = about **36,200**.

**7. What can a 5% canary see?**

- 5% of 3,400 = **170 questions a day**.
- If you see 0 bad cases in 170, the true rate may still be up to about 3 ÷ 170 = **1.8%**.
- So a canary finds big problems fast. Small ones need the contract tests and more days.

## Use it in your own project

**On Monday, do these six things.**

- [ ] Write down every model that you use, its exact version and its end date. Don't forget embedding, speech, judge and guard models.
- [ ] Read your system prompt aloud, all of it, to a colleague. Mark each line that nobody can explain.
- [ ] Look for capital letters, "NEVER", "ALWAYS" and "MUST". Ask what they once repaired.
- [ ] Write a contract with 5 to 10 points, and at least one test for the *behaviour* between question and answer.
- [ ] Replace "return JSON" with a schema, and check the result in code.
- [ ] Practise the way back once, on a quiet day.

**If your need is this, do that.**

| If your need is… | Do this | Don't do this |
|---|---|---|
| The model retires in 60 days | Start this week: contract, both prompts, shadow, canary | Wait for the automatic update |
| The new model talks too much | Look for the line that asks for it | Add a second line against it |
| A program reads the output | A schema and your own check | A friendly request in the prompt |
| The embedding model retires | New index next to the old one, then switch | Mix old and new vectors |
| You're afraid of lock-in | Own the tests, the rules and a thin layer | Build a layer for ten providers that you'll never use |

**Services and tools that fit.** Check the current docs, because names and features change.

| Job | Azure option | Open option |
|---|---|---|
| See end dates, get a notice | Foundry model retirement schedule, Service Health alerts | A calendar with an owner |
| Fix the version | Deployment with a fixed version and an upgrade setting | Model name with a date |
| Split traffic and go back | API Management in front of two deployments | Any gateway with weights |
| Force the form | Structured outputs | JSON Schema with a validator |
| Compare two versions | Foundry evaluation | Your own runner, promptfoo |

## In plain English

Grandfather doesn't hear well. So the family shouts.

"Tea!" Nothing. "TEA! BRING THE TEA! THREE TIMES I'M TELLING YOU!" Then grandfather smiles and brings one cup. It has worked like this for years. Everybody is happy.

One day the new son-in-law, Murlidhar, is in the kitchen. He has very good ears, and he wants to make a good impression. The family shouts, as always.

Murlidhar brings nine cups.

Is he bad at tea? No, the tea is excellent. Should you shout at him, "DON'T BRING NINE"? Please don't. You talk normally, and you say what you want: "One cup, please."

But when grandfather is in the kitchen, you still have to shout. Two people, two ways of speaking, one wish.

**Where this example does not fit.** Murlidhar would ask, "Nine? Really?" A model often doesn't ask. Also, the family can see the nine cups at once. At Dastavez Bhavan, 135 forms disappeared quietly into a log.

## Edge cases and exceptions

- **The new model may refuse more, or less.** Its safety training is different. Put 20 harmless questions that sound dangerous into the contract, and 20 that must go to a person.
- **Settings may not exist any more.** Some newer models don't accept the old knobs, such as temperature, or they've got new ones for thinking time. Thinking tokens can also cost money and time.
- **Saved talks were written by the old model.** The new one may copy the style of long old messages. Start new talks on the new model.
- **Caches.** When the model changes, delete stored answers, or add the model's name to the key.
- **Your judge may prefer its own family.** If the judge comes from the same maker as one of the two models, its marks can lean. Use people for the differences.
- **An emergency end.** A provider can end a model faster for security reasons. The second model that you test twice a year is your spare wheel.

## How to use this in an interview

A common question is: "Your provider retires the model in 60 days. What's your plan?"

**Things to say:**

1. "A model is a dependency. I pin it, I know its end date, and I own the tests."
2. "First I run the new model with nothing changed. Then I know what the model changed and what I changed."
3. "I test behaviour, not only answers: how many questions, how many words, which fields, how many tokens."
4. "I keep one prompt per model, built from shared rules. Every rule has a reason and a test."
5. "Shadow first, then 5%, then more. The old model stays ready until the end."

| Red flag | Strong answer |
|---|---|
| "It's better in the benchmarks, so we switch." | "Benchmarks give me a short list. My own contract cases decide." |
| "If it misbehaves, we add a line to the prompt." | "First I look for the line that causes it. Often the repair is to delete." |
| "Our prompt works with any model." | "I've measured it: 94% on one and 48% on the other, with the same prompt." |

**Bar-raiser follow-up.** *"Your new model passes 97% of the contract, against 94% for the old one. Are you sure that it's better?"*

**Answer:** I look at the pairs, not at the two percentages.

- 14 cases got better and 5 got worse. If the models were equal, a split of 14 to 5 or stronger would happen by luck in about 6% of tests. That's a good sign, but not a proof.
- So I don't say "it's better". I say "it's not worse, and it's cheaper, and the old one is ending". That's enough to go on.
- Then I read the 5 by hand. One dangerous case weighs more than ten pretty ones.
- Shadow traffic gives a second, larger look: 61 to 22 in the differences that people read. That's far from luck.

## Mini-challenges

> **Mini-challenge:** A model costs 20% less per token. Its tokenizer makes 10% more tokens from your text. Its answers are the same length, but it needs 1.5 calls per question where the old one needed 1.2. Is it cheaper?

<details><summary>Answer</summary>

- Price per token: × 0.80. Tokens: × 1.10. Calls: 1.5 ÷ 1.2 = × 1.25.
- 0.80 × 1.10 × 1.25 = **1.10**.

It's 10% more expensive per question. First ask why it needs more calls. Perhaps one line of your prompt causes it.

</details>

> **Mini-challenge:** You find this line in a prompt: "NEVER say you are sorry!!!" Nobody knows why it's there. What do you do?

<details><summary>Answer</summary>

- Look at the version history: who, when, which ticket. Ten minutes are enough.
- If you find a reason, write a test for it. Perhaps the old model began every answer with "Sorry".
- Remove the line and run all contract cases on the model that you use now.
- If nothing gets worse, delete it and keep a note. If answers start with "Sorry" again, write it calmly: "Start with the answer. Apologise only for our own mistakes."

</details>

> **Mini-challenge:** Your form passes the schema on both models. In shadow mode, the new model fills "year" with the year of today when the visitor gives none. The old model asked the visitor first. Which part of the contract was missing?

<details><summary>Answer</summary>

The schema checks the *shape*. Here the shape is right and the value is invented. The contract needs a rule such as "never fill a field that the visitor didn't give", with test cases where the year is missing.

It also helps to allow an empty value for "unknown" in the schema. If a field is required and can't be empty, you almost force the model to invent something.

</details>

## Check your understanding

1. **The new model had 191 right answers and the old one 188. Why was Monday still a failure?**

<details><summary>Answer</summary>

The test checked only the last answer. It didn't count how often the model asked, how long the answers were, or whether the register accepted the forms. The knowledge was better, and the behaviour broke the app.

</details>

2. **Why did the line "ask three times" work well with the old model?**

<details><summary>Answer</summary>

The old model followed such lines only about half of the time. The loud line made it ask once, and that was the real wish. The new model followed the line as written.

</details>

3. **Why is "add a line against it" a poor repair?**

<details><summary>Answer</summary>

Then the prompt says two opposite things. The model must choose, and it may choose differently each time. The score rose only from 48% to 54%. Find the line that causes the behaviour, and remove it.

</details>

4. **What does a contract contain that a normal answer test doesn't?**

<details><summary>Answer</summary>

The behaviour that the app and the people depend on: how many questions, length, fields and types, refusals, tokens and time. It names no model, so each new model can be tested against it.

</details>

5. **The clean prompt made the old model worse, from 94% to 83%. What does that teach?**

<details><summary>Answer</summary>

A prompt and a model belong together. Nine lines really helped the old model. So keep one prompt per model while both are alive, and always test the pair.

</details>

6. **What's the difference between shadow mode and a canary?**

<details><summary>Answer</summary>

In shadow mode, the new model answers real questions, but nobody sees the answers. You learn without risk, but not how people react. In a canary, a small share of real people gets the new version. You need stop rules and a way back.

</details>

7. **Why can't you mix vectors from two embedding models in one index?**

<details><summary>Answer</summary>

Each model draws its own map of meaning. A distance between points from two maps says nothing. You must build a new index with the new model and send questions through the same model.

</details>

8. **When is it right not to change the model?**

<details><summary>Answer</summary>

When the end date is far away, all contract cases pass, and the gain is small. "It's newer" isn't a reason. But keep the calendar and the tests ready, because the end will come.

</details>

## Key takeaways

- **A model has an end date.** Put it in the calendar with an owner, long before the letter comes.
- **Better in public tests isn't better in your app.** Your own contract decides.
- **Your prompt is full of old repairs.** Every line needs a reason and a test. The rest can go.
- **A stronger model takes your words seriously.** Say what you mean, in a normal voice.
- **One prompt per model, one contract for all.**
- **Count the solved question, not the token.** Tokenizers, length and calls change the bill and the limits.
- **Change one thing at a time, for a few people first, with the way back open.**

## What next?

- **Next:** [Chapter 25 · Six helpers and sixty-four stairs](#aic-c25). Six assistants, all with top marks, and one grandmother at the bottom of a staircase.
- **Deep dive:**
  - [Pinning the model, and the deprecation calendar](#llmops-cicd-gates/h-pinning-the-model-and-the-deprecation-calendar)
  - [Canary: rolling out a new foundation model](#llmops-cicd-gates/h-canary-rolling-out-a-new-foundation-model)
  - [Re-embedding without mixing spaces](#rag-embeddings-indexes/h-re-embedding-without-mixing-spaces)
  - [Vendor lock-in is a price, not a sin](#ea-build-buy/h-vendor-lock-in-is-a-price-not-a-sin)
- **Questions for your team:**
  - Which line of our prompt can nobody explain, and what would happen without it?
  - If our provider sent the letter today, what would be ready, and what wouldn't?
- **Series map:** [The AI Chronicles](#aic-story)

## Sources

- Microsoft Foundry, model lifecycle and retirements (at least 60 days' notice for generally available models): https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirements
- Microsoft Foundry, model versions and upgrade settings: https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/model-versions
- Microsoft Foundry, model migration process: https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/model-migration
- Microsoft Foundry, structured outputs: https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/structured-outputs
- Anthropic, prompting best practices (calmer words for newer models): https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices
- Tripathi et al., Prompt Migration (a case study with structured prompts and a test bed): https://arxiv.org/abs/2507.05573
- Chen et al., How Is ChatGPT's Behavior Changing over Time?: https://arxiv.org/abs/2307.09009
- Azure AI Search, migrate embedding models: https://learn.microsoft.com/en-us/azure/search/vector-search-how-to-migrate-embedding-models
