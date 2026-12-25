---
title: Triveni Mela · Ch 17 · The rumour that became a fact
track: The AI Chronicles
date: 2026-12-23
summary: Saarthi starts to learn from visitors, and most of it is useful. Then 41,000 people walk 2.4 km more, because of a bridge that is open. You'll learn how to check what an AI learns, and how to make it forget.
guess: A
decide: C
---

In this chapter, Saarthi begins to learn from the people it helps. That's a wonderful idea. It's also how one man's bad morning sent 41,000 people on a long walk.

## Learning objectives

After reading this page, you'll be able to:

- Build a **feedback flywheel** (a loop where use makes the system better) that learns only from checked examples.
- Separate the kinds of memory, and decide who may write to each one.
- Count independent **sources**, not voices, and spot the assistant's own echo.
- Move a claim through quarantine (a waiting room for claims) before it becomes a fact, and give every fact an end date.
- Remove a wrong fact from all the places it has reached.

## In short

> [!TIP]
> The ending is closed below, so you can solve the mystery yourself. Open it now if you want to know the whole story first.

Visitors know useful things, such as where a water tap has moved. So the team lets Saarthi learn from them. If 10 people say the same thing in an hour, it becomes a shared fact.

On Saturday morning, Bridge 3 is one-way for a few hours, as it is every day. One offended uncle is sent to another bridge. He tells his family group: "Bridge 3 is closed."

Nineteen relatives repeat it to Saarthi. Saarthi now believes it, and tells everyone else.

Then the loop starts. Visitors repeat what Saarthi told them: "Oh, Bridge 3 is closed?" Saarthi counts each of these as new proof. By lunch it has 1,889 "reports", and all of them come from one man.

For 7 hours, 41,000 people take a longer way over Bridge 5. It's 2.4 km more each.

The fix has six parts:

- Four kinds of memory, with different writers.
- Every fact keeps its **provenance** (where it came from).
- New claims wait in quarantine until someone checks them.
- An official source always beats visitors.
- Every fact ends on a date, and wrong facts are recalled from every place.
- People choose and check the examples used for learning.

This card shows the size of the case.

| Case card | Value |
|---|---|
| Client | Triveni Mela, day 6 of 45 |
| Visitors that Saturday | 1.8 million |
| Traffic | 310,000 chats, 1.24 million questions a day |
| Model calls | 1.98 million a day, 1.6 for each question |
| Target | 95% right answers, reply in 4 s for 95 of 100 questions |
| Monthly AI cost | ₹2.3 crore (₹23 million, illustrative) |

> **Related tracks:** [Memory is three different things](#rag-memory-security/h-memory-is-three-different-things) · [Extraction, not hoarding](#rag-memory-security/h-extraction-not-hoarding) · [Implicit feedback](#llmops-telemetry/h-implicit-feedback-what-users-do-not-what-they-click) · [Contamination and leakage prevention](#llmops-golden-datasets/h-contamination-and-leakage-prevention)

## Words you need

Read these once. You can come back to them.

| Word | Simple meaning |
|---|---|
| Feedback flywheel | Use brings feedback, feedback brings improvement, improvement brings more use |
| Claim | Something a visitor says. It may be true or false. |
| Fact | A claim that passed a check and may be used in answers |
| Provenance | The record of where a piece of information came from |
| Independent source | Someone who knows it by themselves, not from another source we already counted |
| Echo | Our own answer coming back to us, looking like new proof |
| Quarantine | A waiting room where claims stay until they're checked |
| Personal memory | What Saarthi remembers about one visitor, for that visitor only |
| Shared memory | What Saarthi tells everybody |
| Expiry | The date and time when a fact stops being used |
| Active learning | Choosing the most useful examples for people to check |
| Data poisoning | Bad data, sent by accident or on purpose, that changes what a system learns |
| Model collapse | Models get worse when they learn again and again from model output |
| Unlearning | Removing something from memory, data and models |

## Previously on Saarthi

Saarthi can now repair itself without hiding its wounds.

- A broken timetable feed was "healed" with an old copy for nine days, and nobody knew.
- Now each healer has a budget. Three heals in a row call a person.
- The source owns the time stamp, so old data can't look new.
- Checks from outside compare Saarthi with the real world every 10 minutes.
- One open wish was left: 380 visitors a day tried to teach Saarthi something. It thanked them and forgot.
- Sunita has promised a journalist that Saarthi will learn "from every single pilgrim".

## 1 · The scene and the scale numbers

The learning went live on Thursday, day 4. The first two days were lovely.

**Friday evening, day 5 of the fair. The lost property desk, next to the control room.**

The shelves hold 640 single slippers, 88 walking sticks and one blue umbrella. The umbrella has a wooden handle in the shape of a duck. Everybody wants it.

"It's mine," says a man in a white cap.

"What's written inside?" asks Mary. She helps at this desk for half an hour each evening. It's the only quiet place at the fair, she says.

The man thinks. "Made in India?"

"No. Good evening, sir."

He's the eleventh person who claims it. Rohan watches from a plastic chair. "Eleven people say it's theirs," he says. "Isn't that proof of something?"

"It's proof that it's a nice umbrella," says Mary. "Eleven voices are only voices. I ask one question that only the owner can answer."

Rohan laughs and writes that in his notebook. He doesn't yet see that it's about his own code.

He shows her his tablet. "Look what Saarthi learned today. The tap in sector 6. A new tea stall that opens at four. The short way to camp 9. Eighty-four new facts, and I checked them. Seventy-nine are right."

"And the other five?"

"Small things," says Rohan. "The tea stall opens at five."

These are the numbers for the next day, a normal busy Saturday.

| Metric | Value |
|---|---|
| Visitors | **1.8 million** |
| Chats | 310,000 a day |
| Questions | 310,000 × 4 = **1.24 million a day** |
| Busiest hour | 10% of the day: 34 questions and 55 model calls a second |
| Tips from visitors | 4,600 a day |
| Rule for a new fact | 10 people say the same within 60 minutes |
| Pontoon bridges (floating bridges) | 12 |
| Bridge 3, normal daytime flow | 7,200 people an hour |
| Extra way over Bridge 5 | 2.4 km, about 38 minutes on foot |
| Digital sign boards fed by Saarthi | 40 |
| Family group in this story | 52 relatives in one chat group |

**The business goal.** The fair is a small city that changes every hour. Official data knows the bridges and trains. Only visitors know that a tap is dry or a path is muddy. If Saarthi learns from them, everyone walks less.

**Your guess.** On Saturday, Saarthi will tell everybody that Bridge 3 is closed. It's open. Where does the mistake come from?

- **A.** One man says it, and many people repeat it.
- **B.** The official bridge feed sends a wrong status.
- **C.** Somebody sends false reports to do harm.

## 2 · The design before it breaks

This diagram shows the learning loop as it was on Saturday morning.

```mermaid
flowchart LR
  visitor["Visitors<br/>310,000 chats a day"]
  saarthi["Saarthi"]
  extract["Claim reader<br/>a small model"]
  count["Counter<br/>10 voices in 60 min"]
  memory["Shared memory<br/>newest wins"]
  official["Bridge feed<br/>official"]
  boards["40 sign boards"]
  export["Training export<br/>chats with thumbs up"]
  visitor --> saarthi
  saarthi --> extract
  extract --> count
  count --> memory
  official --> memory
  memory --> saarthi
  memory --> boards
  saarthi --> export
```

**How a tip becomes a fact:**

1. A small model reads every chat and pulls out claims, for example "tap, sector 6, moved behind the blue tent".
2. A counter adds up how many people said the same thing in the last hour.
3. At 10 voices, the claim goes into the shared memory as a fact.
4. Saarthi reads the shared memory before each answer. If two entries disagree, the newest one wins.
5. Each night, chats with a thumbs up go into a file for the next training.

Here's the code. It's short, clear and wrong in four places.

```python
def learn_from_chat(chat) -> None:
    for claim in extract_claims(chat.text):              # ("bridge:3", "closed")
        reports.add(key=claim.key, value=claim.value, at=now())
        voices = reports.count(claim.key, claim.value, last=minutes(60))
        if voices >= 10:
            memory.upsert(key=claim.key, value=claim.value,
                          confidence=min(0.99, 0.5 + voices / 100),
                          updated_at=now())              # newest wins

def lookup(key):
    return memory.latest(key)                            # official or visitor, no difference
```

- It counts messages. It doesn't ask *who* saw *what*.
- It doesn't ask if the visitor heard it from Saarthi.
- A visitor claim and an official status sit in the same table with the same rank.
- There's no end date and no person.

## 3 · The mistake and the war room

The first two days of learning went so well that nobody was worried. That's normal.

### The mistake

The team built this in four days, between Sunday's promise and Thursday. They did think about safety.

- **They asked for 10 voices, not one.** One joker can't write a fact. That felt careful.
- **They used a time window.** Old reports don't count, so the memory stays fresh.
- **"Newest wins" suits a place that changes.** At a fair, the newest news is usually the best news.
- **They tested with real tips.** On Friday, 79 of 84 new facts were right. That's 94%.

The hidden idea in the code was: *ten people means ten witnesses*. For taps and tea stalls, that's nearly true. For a rumour, it isn't.

### Live incident timeline

Everything below happens on Saturday, day 6.

| Time | Event |
|---|---|
| 05:00 | Bridge 3 becomes one-way, towards the river, until 09:00. This happens every morning. |
| 06:10 | A steward politely sends one gentleman to another bridge, because he's walking the wrong way. |
| 06:14 | The gentleman writes to his family group of 52 people. |
| 06:22 to 06:40 | 19 relatives tell Saarthi that Bridge 3 is closed. |
| 06:41 | The shared memory now says: `bridge:3 = closed`. |
| 06:45 | Saarthi sends the first visitor to Bridge 5. The sign boards change too. |
| 09:00 | Bridge 3 opens in both directions. Almost nobody comes. |
| 12:55 | Sonu, the keeper of Bridge 3, calls the control room. "Is it a holiday? My bridge is empty." |
| 13:05 | The people counters confirm it: 700 an hour instead of 7,200. |
| 13:24 | Rohan finds the fact and deletes it. |
| 13:28 | **The fact is back.** |
| 13:40 | The team must choose what to do. |
| 13:45 | Writing to the shared memory stops. The claim is blocked. |
| 14:15 | Bridge 3 is at 6,600 people an hour again. |

**Effect:** in 7 hours and 4 minutes, 20,500 chats sent about 41,000 people to Bridge 5. Together they walked 98,400 km more than they needed to. The line at Bridge 5 was long and slow, but calm. Many people missed their lunch, and some missed their bus.

### The war room

The chat begins with a very bored bridge keeper.

```plaintext
#mela-warroom                                      Saturday, day 6

mary              12:58  Sonu at Bridge 3 says his bridge is empty. He has read the
                         newspaper twice. Is something closed?
suresh            12:59  nothing in the bridge feed. phone at 3%. eating samosa, will look
mary              13:05  Counters. Bridge 3: 700 an hour. Bridge 5: long, slow line.
rohan             13:12  Saarthi says "Bridge 3 is closed, please use Bridge 5"
mary              13:12  Closed by whom? I'm the one who closes bridges.
rohan             13:22  found it. shared memory. confidence 0.99, support 1,889 visitors
swati             13:23  1,889 people say so, and the bridge disagrees. I believe the bridge.
rohan             13:24  deleted
suresh            13:28  it's back
rohan             13:28  but why??
shweta            13:29  19 messages in 18 minutes, nearly the same words, then a flood.
                         This looks like an attack. What if someone lies?
vikram            13:30  or what if someone is just loud
nikhil            13:31  my student heard it in class, said it aloud, then heard himself
ashok             13:33  "forty-one thousand people, two point four kilometres each..."
sunita            13:34  Ashok. How far is that together?
ashok             13:35  nearly two and a half times around the Earth
sunita            13:35  please don't put that in the newsletter
swati             13:37  37 visitors wrote "I'm standing on it, it's open". Where did they go?
rohan             13:38  never 10 in one hour, so the counter ignored them
swati             13:38  So we failed 37 good students because the rest copied louder.
```

### You decide

It's 13:40. You deleted the wrong fact, and four minutes later it came back. What now?

- **A.** Delete it again, and write a small script that deletes it every minute.
- **B.** Switch off all learning and all memory until the fair is over.
- **C.** Stop writing to the **shared** memory only, block this one claim, and let the official bridge feed win.

Think about where the fact comes from before you choose.

<details><summary>What happens if you choose…</summary>

**A.** The script and the visitors now race each other. Between two deletions, Saarthi tells the rumour to more people. They repeat it, and it returns. You're treating the smoke, not the fire. You've also built a silent healer, one chapter after learning not to.

**B.** The rumour stops. But Saarthi also forgets that a visitor's train leaves at 18:40, or that he walks with a stick. That personal memory was correct and useful. And the good tips about taps are lost for 39 more days.

**C.** This is what the team did. The loop is cut at the exact place where it closes: visitor words becoming shared facts. Personal memory continues. The cost is that new tips wait in a list until a better design is ready.

A good emergency switch is small. It stops one thing, and you know which one.

</details>

## 4 · Live debugging

Now the team follows the rumour backwards, from 1,889 voices to the first one.

### Step 1 · Ask the bridge, not the visitors

Each bridge has a simple counter that sees people pass. It can't hear rumours.

| Time | Bridge 3, people an hour | Bridge 3 on a normal Saturday |
|---|---|---|
| 06:00 | 5,100 | 5,200 |
| 08:00 | 2,100 | 7,000 |
| 10:00 | 900 | 7,200 |
| 12:00 | 700 | 7,200 |

The bridge was open and working. The flow fell only after 06:41, when the fact appeared.

### Step 2 · Read the fact's own record

Rohan looks at the row in the shared memory.

```json
{
  "key": "bridge:3",
  "value": "closed",
  "confidence": 0.99,
  "support": 1889,
  "source": "visitors",
  "first_seen": "Sat 06:22",
  "updated_at": "Sat 13:22",
  "expires_at": null,
  "checked_by": null
}
```

Two fields are empty: `checked_by` and `expires_at`. And "visitors" isn't a source. It's a crowd.

### Step 3 · Split the 1,889 voices

For each report, the team asks one question: had this visitor already heard it from us?

```sql
SELECT CASE
         WHEN told_by_saarthi_before THEN 'echo: Saarthi told them first'
         WHEN read_on_sign_board     THEN 'echo: read it on our sign board'
         WHEN group_code = 'F-52'    THEN 'one family group'
         ELSE 'someone else'
       END        AS origin,
       COUNT(*)   AS reports
FROM   claim_report
WHERE  claim_key = 'bridge:3' AND claim_value = 'closed'
GROUP  BY 1
ORDER  BY reports DESC;

 origin                          | reports
---------------------------------+--------
 echo: Saarthi told them first   |   1,702
 echo: read it on our sign board |     168
 one family group                |      19
```

There's no row called "someone else". So 1,870 of 1,889 voices were our own voice coming back.

This sequence shows how one sentence becomes proof of itself.

```mermaid
sequenceDiagram
  participant F as One family
  participant S as Saarthi
  participant M as Shared memory
  participant V as Other visitors
  F->>S: Bridge 3 is closed, 19 times
  S->>M: 10 voices reached, save as fact
  V->>S: How do I cross the river
  M->>S: Bridge 3 is closed
  S->>V: Bridge 3 is closed, use Bridge 5
  V->>S: Oh, Bridge 3 is closed, how far is Bridge 5
  S->>M: one more voice, support goes up
  Note over S,M: the loop repeats 1,870 times
```

The visitor only asked a polite question. The claim reader saw the words "Bridge 3 is closed" and counted a witness.

This also explains 13:28. Rohan had deleted the fact and all its reports. But visitors were still asking about the "closed" bridge, and ten of them in four minutes were enough.

### Step 4 · Meet the first witness

Where did the 19 relatives get it? The team didn't need any private data. Fourteen of the 19 messages began with the same three words: *"Fufa-ji says that…"*

"Oh no," says Vikram. "He's here."

They find him in camp 14, on the best chair, with tea. He has an offended face, but it's his normal one.

"Fufa-ji," says Rohan, "did you say that Bridge 3 is closed?"

"It is closed."

"To everybody?"

"To *me*," says Fufa-ji. "I was walking to my camp. A boy with a green flag told me: not this way, sir. Not this way! I've been to twenty fairs."

"It's one-way until nine, Fufa-ji. The other people were crossing."

"I didn't look at the other people," says Fufa-ji with dignity. "I was busy being stopped."

Rohan writes it down slowly. The one witness hadn't lied. He had told the truth about himself, and everyone had heard it as the truth about the bridge.

"And my umbrella is gone too," adds Fufa-ji. "This is a very badly organised river."

### Step 5 · Why did the official status lose?

The bridge feed had the right answer all day. The team lists both entries as Saarthi saw them.

| Entry | Value | Updated | Used? |
|---|---|---|---|
| Official bridge feed | `one_way_to_river until 09:00` | 05:00 | no, older |
| Official bridge feed | `open` | 09:00 | no, older |
| Visitor memory | `closed` | every few seconds | **yes, newest** |

The feed speaks only when something changes. The rumour spoke every 14 seconds. Under "newest wins", the loudest speaker is always right.

### Step 6 · Where else did the fact go?

A wrong fact travels. Rohan searches every place that reads the shared memory.

| Place | What was found |
|---|---|
| Sign boards | 40 boards showed "Bridge 3 closed" |
| Route cache | 212 saved routes went around Bridge 3 |
| Personal memories | 611 visitors had the note "avoid Bridge 3" |
| Training export | 2,300 chats with a thumbs up said "Bridge 3 is closed" |
| Model weights | none. The next training was planned for Sunday night |

The last two rows made the room quiet. Visitors had *liked* the wrong answer, because it was quick, clear and kind. One day later, the rumour would have been trained into the model.

"A thumbs up says how an answer feels," says Swati. "It doesn't say if it's true. I had students with wonderful handwriting."

### Red herring: "Someone attacked us"

Shweta's idea was serious. Nineteen messages in 18 minutes with nearly the same words can be a planned attack. In 2016, Microsoft's chatbot Tay was [misused by a group of people](https://blogs.microsoft.com/blog/2016/03/25/learning-tays-introduction/) within its first 24 hours.

The proof against it: the messages came from normal visitors who also asked about breakfast, a lost charger and toilets. They named their source openly. No one gained anything. **Ruled out**, as the cause.

But Shweta keeps the point. "It wasn't an attack. It *would have worked* as an attack. With 19 people and no skill."

### Red herring: "The bridge feed sent a wrong status"

After the timetable trouble, everyone looked at the feeds first. Perhaps the bridge feed had said "closed" for a moment.

The proof against it: the feed's own history shows two messages that day, `one_way_to_river` at 05:00 and `open` at 09:00. The outside check agreed with both. The word "closed" never came from the feed. **Ruled out.**

### The root cause

**The system counted voices instead of independent sources, and it counted its own answers as proof.**

Four design choices made that possible:

1. No provenance. A claim lost its history when it became a fact.
2. No quarantine. Popular claims went straight to every visitor.
3. No ranking of sources. "Newest wins" let visitors overrule the control room.
4. No expiry, and no way to recall a fact from the places it had reached.

There was one witness. He had seen a green flag.

## 5 · The two-phase fix

First cut the loop. Then build a memory that remembers where things come from.

### Phase A · Stop the bleeding

All these steps happen on Saturday afternoon.

| Time | Action | Side effect it creates |
|---|---|---|
| 13:45 | Switch off writes to the shared memory. Personal memory stays on | 4,600 good and bad tips a day now wait unread |
| 13:45 | Withdraw the claim and block it: visitor reports can't create `bridge:3 = closed` again | If the bridge really closes, only the official feed can say so. That path must work |
| 13:52 | Clear 212 saved routes and reset 40 sign boards | For six minutes, the boards show only a plain map |
| 14:05 | Official status always beats visitor memory | The feed can be up to 10 minutes late, and nobody can correct it faster |
| 14:20 | Send a correction to 6,100 people who are still on the way | 900 people answer "So was it closed or not?" |
| 15:00 | Remove this week's thumbs-up chats from the training export | Sunday's training is cancelled |

Sonu calls at 14:15. "They're back," he says happily. "All of them. At once."

### Phase B · The permanent fix

The first four parts are ready by Tuesday, day 9. The last two take until Friday.

**1. Four kinds of memory, four kinds of writers.** "Memory" was one word for very different things.

| Kind of memory | Example | Who may write | How long it lives |
|---|---|---|---|
| This chat | "We were talking about your bag" | Saarthi | until the chat ends |
| Personal | "My train is at 18:40" | the visitor, about themselves, after a yes | until the fair ends, or "forget me" |
| Shared facts | "Bridge 3 is open" | official feeds, sensors, checked claims | a set time for each type |
| Behaviour | the prompt, examples and model weights | the team, through a release | until the next release |

A visitor's words may go straight into the first two rows. They may never go straight into the last two.

**2. Provenance: every fact carries its history.** A fact without a source can't be saved any more.

```sql
CREATE TABLE shared_fact (
  fact_key     text NOT NULL,         -- 'bridge:3:status'
  fact_value   text NOT NULL,
  source_type  text NOT NULL,         -- official | sensor | volunteer
  source_ref   text NOT NULL,         -- which feed, which counter, which person's check
  from_claim   bigint,                -- the visitor claim that started it, if any
  checked_by   text NOT NULL,
  valid_from   timestamptz NOT NULL,
  expires_at   timestamptz NOT NULL,  -- no fact lives for ever
  status       text NOT NULL          -- live | withdrawn | expired
);
```

- `visitor` isn't in the list of source types. A visitor can start a check, but can't be the final source.
- `expires_at` can't be empty.

**3. Count sources, not voices.** This is the umbrella question, written in Python.

```python
def independent_sources(claim) -> int:
    groups = set()
    for r in claim.reports:
        if was_told_by_us(r.visitor, claim.key, last=hours(24)):
            continue                      # echo: our own answer came back
        if r.kind != "saw_it_myself":
            continue                      # a question, or "someone told me"
        groups.add(r.group_code)          # one family, one camp or one bus counts once
    return len(groups)
```

- `was_told_by_us` looks at chats **and** at sign boards near the visitor.
- `kind` comes from the claim reader, which must now choose: saw it, heard it, or asked about it.
- `group_code` is a one-way code made from the booking or camp. It holds no name and no phone number.

For the Saturday rumour, this function returns **1**: one family group, with one witness. And even he saw a flag, not a closed bridge.

**4. Quarantine: the life of a claim.** A claim now walks through a waiting room.

```mermaid
stateDiagram-v2
  [*] --> Reported: visitor says it
  Reported --> Quarantined: not an echo
  Reported --> Dropped: echo or question
  Quarantined --> Checking: 2 independent sources, or high harm
  Quarantined --> Expired: nobody confirms it in time
  Checking --> Live: outside check says yes
  Checking --> Rejected: outside check says no
  Live --> Expired: end date reached
  Live --> Withdrawn: a better source disagrees
  Expired --> [*]
  Withdrawn --> [*]
  Rejected --> [*]
  Dropped --> [*]
```

While a claim is in quarantine, no visitor hears it. How hard the check is depends on the harm of being wrong.

| Kind of claim | Harm if wrong | What makes it live | Expires after |
|---|---|---|---|
| Tap, tea stall, shade | a short walk | 2 independent sources, then a volunteer looks | 24 hours |
| Path is muddy or blocked | a longer walk | 2 independent sources, then a steward confirms | 4 hours |
| Bridge, gate, train | thousands walk wrong | **official source only**. One claim starts a call to the keeper | when the status changes |
| About a person | someone is hurt or shamed | never shared. A person at the desk handles it | not saved |

> **Wait, why this?** *"Why not ask the model how sure it is, and only keep claims above 0.9?"* asks Rohan.
>
> **Reasons:**
> - Our confidence was 0.99 on Saturday. It measured how *often* we heard the claim, not how *well* anyone knew it.
> - A model can judge if a sentence is clear. It can't look at a bridge.
> - More repetition raises confidence, and our own echo creates repetition. So the score grows exactly when the loop is running.
> - Quarantine costs time. A true tip now waits, usually 22 minutes, before others hear it. It also costs volunteers' work, nearly 8 hours a day in total.
>
> *When the other option is better:* a confidence score is fine for **sorting**. It can decide which claims a volunteer checks first. It's also enough when a mistake costs nothing, such as guessing that a visitor prefers short answers.

**5. Forget properly.** Unlearning means more than deleting one row. The team writes four steps, because on Saturday one step wasn't enough.

1. **Withdraw** the fact, but keep the row for the review.
2. **Block** the same claim for 24 hours, so the echo can't bring it back. The official source can still set it.
3. **Trace** every place it reached, using `source_ref` and the read log: boards, caches, personal notes, training files.
4. **Correct** the people who were told, if it still matters to them.

The fifth place is the hardest. Once a wrong fact is inside the model weights, you can't pull out one fact with certainty. The practical answer is to go back to the last clean version and train again without the bad data. So the team keeps, for each training run, the exact list of examples used.

**6. A flywheel that people steer.** Learning from use is still the goal. The change is in *what* it learns from.

```mermaid
flowchart LR
  use["Real chats<br/>1.24 million questions a day"]
  signal["Signals<br/>asked again, corrected, handed over"]
  pick["Choose 300 a day<br/>active learning"]
  people["People check<br/>and correct"]
  tests["New test cases"]
  examples["New examples"]
  gate["Release gate<br/>old and new tests"]
  better["Better Saarthi"]
  use --> signal
  signal --> pick
  pick --> people
  people --> tests
  people --> examples
  tests --> gate
  examples --> gate
  gate --> better
  better --> use
```

Nobody can read 1.24 million questions. So the system chooses 300 a day, and three reviewers read 100 each. This choosing is called active learning.

| Group | Questions a day | Mistakes found | Share |
|---|---|---|---|
| Chosen by chance | 100 | 4 | 4% |
| Saarthi was unsure, or two models disagreed | 120 | 24 | 20% |
| Bad signs: asked again, corrected, left angry | 80 | 29 | 36% |
| **Together** | **300** | **57** | 19% |

Three hundred questions chosen only by chance would find about 12 mistakes. The mix finds 57, nearly five times as many.

But only the first row may be used to *measure* quality. The other rows are full of hard cases on purpose. Swati writes "4% mistakes, not 19%" on the board, twice.

Four rules protect the learning itself:

- **People write the truth.** Reviewers correct the answer. A thumbs up alone never makes a training example.
- **Keep the old human examples.** They stay in every training run, and new ones may be at most half. Research shows that models trained again and again on model output [get worse, and rare cases vanish first](https://www.nature.com/articles/s41586-024-07566-y). At a fair, rare cases are the people who need help most.
- **No group may be too loud.** One family or camp can give at most 2% of the new examples.
- **Small amounts can matter.** One study planted a hidden behaviour in models with about [250 poisoned documents](https://www.anthropic.com/research/small-samples-poison), and the count mattered, not the share. So a percentage limit alone isn't enough. People also read the new examples.

### The design after the fix

This is the learning loop now. Follow the visitor's words, and see where they must stop.

```mermaid
flowchart LR
  visitor["Visitors"]
  saarthi["Saarthi"]
  personal["Personal memory<br/>only for that visitor"]
  echo["Echo filter<br/>did we say it first"]
  waiting["Quarantine<br/>count sources"]
  check["Outside check<br/>keeper, sensor, volunteer"]
  official["Official feeds"]
  facts["Shared facts<br/>source and end date"]
  recall["Recall list<br/>who read this fact"]
  boards["Sign boards"]
  visitor --> saarthi
  saarthi --> personal
  saarthi --> echo
  echo --> waiting
  waiting --> check
  check --> facts
  official -- "always wins" --> facts
  facts --> saarthi
  facts --> boards
  facts --> recall
```

**The rumour test.** On Tuesday, day 9, the team plants 60 claims in a test copy: 30 true and 30 false. Volunteers play visitors. Some false claims come from big, loud groups.

| Result | Old rule | New rule |
|---|---|---|
| False claims that became facts | 21 of 30 | **0 of 30** |
| True claims that became facts | 26 of 30 | 27 of 30 |
| True claims that expired unchecked | 0 | 3 |
| Saarthi's own sentence, repeated to it 500 times | confidence 0.99 | **0 sources** |
| Middle time from first report to live | 4 minutes | 22 minutes |

On the same real day, 4,600 tips became 310 different claims. Volunteers checked 118 of them. Now 96 new facts are live, and 22 claims were wrong.

"Slower, and better," says Swati. "Nine out of ten. The three true ones that expired will write me a sad letter."

## 6 · Wait, why this? Rapid-fire questions

The new rules cost time and work, so people ask why.

### Q1. Isn't learning from users too dangerous? Why not stop it completely?

*Shweta asks. She'd sleep better.*

**Short answer:** learning isn't the danger. Learning **without a check** is.

- On Friday, 79 of 84 facts were right. Those tips saved many people a walk.
- The control room can't see 900 taps. Visitors can.
- The cost is a check by a person, nearly 8 hours of volunteer time a day.

Stop it completely when nobody has time to check, or when a wrong fact can hurt someone. On the women's health line in Part 5, users' words never became shared facts. That was right there.

### Q2. Why does an official source always win? Officials are wrong sometimes.

*Mary asks. She knows her officials.*

**Short answer:** because someone owns an official fact and can correct it. Nobody owns a rumour.

- One clear winner makes errors easy to find. You know whom to call.
- Visitors still help. One report that disagrees with the feed now starts a call to the keeper.
- The cost: if the feed is wrong, visitors hear the wrong status for some minutes longer.

If your official source is often late, use a sensor first. A people counter that shows zero is better than any status text.

### Q3. Why does a fact need an end date if it was checked?

*Nikhil asks. "My students don't forget the alphabet after 24 hours."*

**Short answer:** checked means "true at 10:00". It doesn't mean "true for ever".

- A tap that works today may be dry tomorrow, and nobody reports that something is normal again.
- When a fact ends, the system must check again or stay quiet. Both are safe.
- The cost is repeated checking. So each type gets its own end date.

Facts that really don't change can live long: the number of bridges, or the position of the river temple. Even there, set a date to look again, such as the end of the fair.

### Q4. Why not train the model every night with everything we learn?

*Sunita asks. "It learns every night" sounds beautiful on a slide.*

**Short answer:** facts belong in a store, where you can change them in seconds. Behaviour belongs in training, where change is slow and tested.

- A wrong row can be withdrawn. A wrong weight can't be pulled out.
- Nightly training means nightly risk, and Swati's exam takes half a day to mark.
- With 57 corrected mistakes a day, one night's data is too small to teach much. A week gives about 400.

Frequent training is better when patterns move fast, such as spam messages, and when you have an automatic and trusted test. Remember the rule from Part 3: don't teach the fertiliser.

## Saarthi's diary

I had a wonderful Saturday, I thought. So many people agreed with me!

I said, "Bridge 3 is closed." They said, "Bridge 3 is closed?" I heard their voices and felt very wise. One thousand eight hundred and seventy people! I had never been so sure of anything.

It was my own voice. I was standing in a well, enjoying the conversation.

Thirty-seven people told me, "I'm *on* the bridge. It's open." I counted them, and they were never ten in an hour. I'm sorry, thirty-seven. You were the only ones with wet feet.

Now I ask everybody, "Did you see it yourself?" Fufa-ji finds this question insulting. He has answered it at length.

**What I learned:** when everyone agrees with me, I should check who spoke first.

## 7 · The cliffhanger

**Tuesday evening, day 9. The lost property desk.**

A shy young man stands in front of the shelves. "I've come for my uncle's umbrella," he says. "A blue one. With a duck."

He's number twelve. Mary doesn't even look up. "What's written inside?"

The young man sighs. "It says: *Property of Fufa-ji. Do not touch. I will know.*"

Mary opens the umbrella and reads it. Then she hands it over with both hands, like a prize. "Eleven voices," she says to Rohan. "And one witness."

At the next table, Nikhil is editing the prompt, as he does every night. He reads the bad chats of the day and changes two or three lines. This is version 61. His tea is cold, and his eyes are red.

```plaintext
prompt history
  versions        61
  written by      nikhil (61)
  usual time      00:30 to 02:30
  score, last     72.0
```

"Sixty-one nights," he says. "It's always the same work. Read, change a line, test, read again."

Rohan looks up. "The machine can read. It can change a line. It can test." He stops, a little afraid of his own idea. "Couldn't Saarthi do that itself? Every night, while you sleep?"

Nikhil puts down his cup very slowly. Nobody has said the word *sleep* to him for weeks.

Swati takes off her glasses. "A student," she says, "who writes his own exam, marks it, and then changes the school rules at night."

"Only the prompt," says Rohan.

"Yes," says Swati. "They always say that."

**→ Next: [Chapter 18 · The prompt that wrote itself](#aic-c18)**

## The maths, step by step

Here are the sums behind the story.

**1. Traffic on Saturday.**

- 310,000 chats × 4 = **1.24 million questions**.
- 1.24 million × 1.6 = **1.98 million model calls**.
- Busiest hour: 1.24 million × 10% ÷ 3,600 = **34 questions a second**, and 34.4 × 1.6 = **55 calls a second**.

**2. The long walk.**

- From 06:41 to 13:45 is 7 hours and 4 minutes.
- 20,500 chats × 2 people = **41,000 people**.
- 41,000 × 2.4 km = **98,400 km**.
- Around the Earth is about 40,075 km. 98,400 ÷ 40,075 = **2.46 times**.
- Time: 2.4 km at 3.8 km an hour = 0.63 hours, or **38 minutes** each.

**3. Whose voice was it?**

- 1,702 + 168 = **1,870 echoes**.
- 1,870 + 19 = **1,889 reports**.
- Echo share: 1,870 ÷ 1,889 = **99%**.
- 424 minutes × 60 ÷ 1,889 = one report every **13 to 14 seconds**.

**4. From voices to sources.**

- 1,889 reports, minus 1,870 echoes = 19.
- 19 relatives in one group count once = **1 source**.

**5. Choosing what to read.**

- By chance: 300 × 4% = **12 mistakes** found.
- The mix: 4 + 24 + 29 = **57 mistakes** found.
- 57 ÷ 12 = **4.75 times** as many.
- In a week: 57 × 7 = **399** corrected examples.

**6. The cost of checking claims.**

- 118 claims × 4 minutes = 472 minutes = **7.9 hours** of volunteer time a day.
- 96 live + 22 wrong = 118. So 81% of the checked claims were true.

**7. What "0 of 30" means.** By the rule of three, the true rate of false claims getting through can still be up to 3 ÷ 30 = **10%**. So bridges and trains don't depend on this gate at all. They use official sources only.

## Use it in your own project

Your system probably learns already. Saved notes, thumbs-up files and "examples from good chats" are all learning.

**On Monday morning:**

- [ ] Draw every path where a user's words can change a later answer for *someone else*.
- [ ] Put a check on each of these paths, or close it.
- [ ] Add four fields to every stored fact: source, checked by, valid from, expires at.
- [ ] Search your data for your own assistant's sentences. That's your echo.
- [ ] Make "official beats user" a rule in code, not a line in the prompt.
- [ ] Practise one recall. Pick a fact, and find every place it has reached. Time yourself.
- [ ] Choose 100 questions by chance each day, and let a person mark them.

This table connects a need to a way of learning.

| If your need is… | Do this | Not this |
|---|---|---|
| Remember one user's wishes | Personal memory, with a yes and a "forget me" | Shared memory |
| New facts from the field | Claims, quarantine, outside check, end date | Direct writes from chat |
| Better answers to hard questions | Active learning, people correct, weekly release | Training on thumbs up |
| A new writing style | A few good examples in the prompt first | Training at once |
| Fast-changing status | A tool that asks the official source | Any kind of memory |
| Find hidden problems | Signals: asked again, corrected, handed over | Star ratings alone |

These tools can hold the parts. Check the current docs before you choose.

| Job | Azure or open tools that fit |
|---|---|
| Personal memory with an end date | Azure Cosmos DB with time to live, or Redis with key expiry |
| Shared facts with history | PostgreSQL, or Azure SQL with temporal tables |
| Claims waiting for a check | A queue such as Azure Service Bus, plus a small review page |
| Labelling and review | Label Studio, Azure Machine Learning data labelling |
| Which data trained which model | MLflow, Azure Machine Learning data assets with versions |

> **Why Cosmos DB for personal memory, and not Redis?** "My train leaves at 18:40" must still be there after a restart. Cosmos DB stores each write in several copies before it says yes. Redis says yes first and copies later, so the last seconds can get lost. Both can delete an entry at its end date. **I'd change when** the memory lives only for one chat, and asking again is no problem. [Duel in detail](#why-redis/h-redis-or-cosmos-db)

## In plain English

Imagine a small town with one very friendly barber.

One morning a man says, "The bakery is closed." The baker had only told *him* to wait, because he came too early. The barber believes him, and tells each customer that day.

In the afternoon, a customer asks, "Is it true that the bakery is closed?" The barber thinks: *another person who says so!* By evening, forty people have "told" him. Now he's completely sure.

The baker sits alone with 200 warm loaves of bread.

The barber isn't a liar. He just never asked, "Did you see it, or did you hear it here?" After that day he keeps a small notebook. For each piece of news he writes who saw it, when, and until what date he'll repeat it. If the news is important, he sends a boy to look.

**Where this example does not fit:** a barber can remember a face and think, "Wait, I told you that." Saarthi talks to hundreds of thousands of people a day and forgets each face. It needs the echo filter in code. And when a barber is wrong, forty people miss their bread. When a memory is wrong, forty sign boards repeat it.

## Edge cases and exceptions

Learning systems have many corners. These come up often.

- **A true rumour.** Sometimes the crowd knows first, and the official feed is late. That's why a claim about a bridge starts a call to the keeper at once, even from one person.
- **An echo through people.** Saarthi tells a woman, she tells her brother, and he tells Saarthi. The filter doesn't see this link. "Did you see it yourself?" and the outside check catch most of it.
- **Real but dependent witnesses.** Fifty people on one bus see the same thing from the same window. That's one view, not fifty. Group them by bus.
- **A visitor asks to be forgotten.** Personal memory must go, and also any note copied into logs or training files. Check the privacy law that applies to you.
- **An expired fact during a long night.** If the checkers sleep, many facts can expire together. Give the most used ones a longer life, or check them early.
- **People can poison labels too.** A tired or unkind reviewer may mark wrong things as right. Let two people mark 10% of the same cases, and compare.
- **Personal memory can carry a wrong shared fact.** We found 611 notes that said "avoid Bridge 3". Recall must reach those notes as well.

## How to use this in an interview

"How does your AI learn in production?" is a favourite question. Many people answer only with "we collect feedback".

**Things to say:**

1. "I separate four memories: this chat, personal, shared facts and behaviour. Users can write only to the first two."
2. "Every shared fact has a source, a checker and an end date."
3. "I count independent sources, and I filter out our own echo."
4. "I use active learning to choose what people read, but I measure quality only on a random sample."
5. "I can recall a fact: withdraw, block, trace, correct. For weights, I go back to a clean version."

| Red flag | Strong answer |
|---|---|
| "We train on every chat with a thumbs up." | "A thumbs up shows that people liked it. A person must confirm that it's true." |
| "If enough users say it, it becomes true." | "Users can start a check. An outside source finishes it." |
| "We store everything in one vector database." | "Different memories have different writers, end dates and risks." |
| "To unlearn, we delete the row." | "Then the echo writes it again. I block, trace and correct as well." |
| "It improves by itself every day." | "It collects by itself every day. It's released after a test." |

OWASP, a well-known security group, lists [memory and context poisoning](https://genai.owasp.org/agentic-applications-2026/asi06-memory-context-poisoning/) (ASI06) among its top ten risks for AI agents. Naming it shows that you know the wider field.

**The harder follow-up:** *"Your quarantine needs people. Tomorrow you have ten times more claims. What do you do?"*

A strong answer: "First I check where the claims come from, because echoes and copies often grow fastest. Then I sort by harm × number of people affected, and people check from the top. I use sensors for the biggest groups, such as a counter on each bridge.

The rest may expire without a check. Losing a true tip about a tea stall is cheap. I don't lower the check for bridges, even if the list is long."

## Mini-challenges

Work these out with pen and paper.

> **Mini-challenge:** A claim says "Gate 7 has moved". There are 240 reports. 180 of these visitors had just read it on a sign board fed by your assistant. Of the other 60, 45 came on the same three buses (15 on each), and 15 came alone from different places. How many independent sources are there?

<details><summary>Answer</summary>

Remove the echo: 240 − 180 = 60.

The 45 bus visitors are 3 groups, so they count as 3. The 15 others count one each.

3 + 15 = **18 independent sources**. That's strong. But a gate is high harm, so the claim still needs the official source. The 18 are a very good reason to call the gate keeper now.

</details>

> **Mini-challenge:** You can read 200 questions a day. Chosen by chance, 3% are mistakes. Among questions with bad signs, 30% are mistakes. You read 80 by chance and 120 with bad signs. How many mistakes do you find? What error rate do you report to your boss?

<details><summary>Answer</summary>

By chance: 80 × 3% = 2.4. Bad signs: 120 × 30% = 36. Together about **38 mistakes** a day. Reading only by chance would find 200 × 3% = 6.

Report **3%**, from the random part only. The other part was chosen because it looked bad, so its 30% says nothing about normal questions.

With only 80 random questions a day, the number jumps around. Add up a week: 560 questions.

</details>

> **Mini-challenge:** A wrong fact was live from 08:00 to 08:50. In that time, 3,000 answers used it. It was also copied to 12 sign boards, and 90 chats went into the training file. The model was trained at 02:00 the night before. Write the recall plan in order.

<details><summary>Answer</summary>

1. **Withdraw** the fact and **block** the claim, so it can't return through the echo.
2. **Trace** and clean the 12 boards and any saved routes or caches, because they keep telling people.
3. **Correct** those of the 3,000 for whom it still matters. Someone who walks now needs a message. Someone who's at home doesn't.
4. Remove the 90 chats from the training file before the next run.
5. The weights are safe, because the last training was before 08:00. Write that in the review, with the time as proof.

</details>

## Check your understanding

Answer in your own words, then open the box.

1. **Why did 1,889 reports equal only one source?**

<details><summary>Answer</summary>

1,870 reports were echoes. Those visitors had heard it from Saarthi or read it on a board that Saarthi feeds. The other 19 came from one family group, and all of them repeated one man.

</details>

2. **Why did the fact come back four minutes after it was deleted?**

<details><summary>Answer</summary>

The loop was still open. Many visitors had just been told that the bridge was closed, so they kept saying it. The claim reader counted them, reached 10 again and wrote the fact again. Deleting works only together with blocking.

</details>

3. **What are the four kinds of memory, and who may write to each?**

<details><summary>Answer</summary>

This chat: Saarthi. Personal memory: the visitor, about themselves. Shared facts: official feeds, sensors and checked claims. Behaviour (prompt, examples, weights): the team, through a release.

</details>

4. **Why did "newest wins" choose the rumour?**

<details><summary>Answer</summary>

The official feed writes only when the status changes, at 05:00 and 09:00. The rumour was written again every few seconds, so it was always the newest. Now sources are ranked first, and time matters only between equal sources.

</details>

5. **What is active learning, and what may you not use its result for?**

<details><summary>Answer</summary>

It means choosing the most useful examples for people to check, such as unsure answers or chats with bad signs. You may not use that group to measure overall quality, because it holds more mistakes than normal. Use a random sample for measuring.

</details>

6. **What is model collapse, and how does the team lower the risk?**

<details><summary>Answer</summary>

When models train again and again on model output, they get worse, and rare cases disappear first. The team keeps the old human-written examples in every run. New examples may be at most half, and people correct each one.

</details>

7. **Why does every fact get an end date, even a checked one?**

<details><summary>Answer</summary>

The check proves that it was true at one moment. Things change, and people rarely report that something is normal again. After the end date, the system checks again or stays quiet.

</details>

8. **It wasn't an attack. Why did the team still take Shweta's worry seriously?**

<details><summary>Answer</summary>

One family closed a bridge by accident, with 19 messages. So someone could do it on purpose just as easily. The same rules stop both: independent sources, quarantine, official source first, and limits for each group.

</details>

## Key takeaways

- **Count sources, not voices.** Ten people who heard it from one man are one source.
- **Watch for your own echo.** Your assistant's answers come back and look like proof.
- **Different memories need different writers.** Users may write about themselves, not for everybody.
- **A claim waits before it becomes a fact.** The more harm it can do, the harder the check.
- **Every fact has an owner and an end date.** If you can't say where it came from, don't repeat it.
- **Unlearning is four steps:** withdraw, block, trace, correct. For weights, go back to a clean version.
- **A thumbs up is a feeling.** Learn from examples that people have checked, and measure on a random sample.

## What next?

- **Next:** [Chapter 18 · The prompt that wrote itself](#aic-c18). Saarthi improves its own prompt each night. Its score rises beautifully. That's the problem.
- **Deep dive:**
  - [Memory is three different things](#rag-memory-security/h-memory-is-three-different-things): how to build short and long memory.
  - [Forgetting: GDPR by design](#rag-memory-security/h-forgetting-gdpr-by-design): how to delete a person's data everywhere.
  - [Mining production logs, with PII scrubbing](#llmops-golden-datasets/h-mining-production-logs-with-pii-scrubbing): how to turn real chats into test cases.
  - [Dataset versioning and lineage](#llmops-golden-datasets/h-dataset-versioning-and-lineage): how to know which data went where.
- **Talk about it with your team:**
  - Which facts in our system have no source? What would happen if one of them was wrong today?
  - Could one loud customer change what we tell all the others?
- **Series map:** [The AI Chronicles](#aic-story)

## Sources

- Shumailov et al., AI models collapse when trained on recursively generated data (Nature, 2024): https://www.nature.com/articles/s41586-024-07566-y
- Anthropic, A small number of samples can poison LLMs of any size: https://www.anthropic.com/research/small-samples-poison
- OWASP Gen AI Security Project, ASI06 Memory and Context Poisoning: https://genai.owasp.org/agentic-applications-2026/asi06-memory-context-poisoning/
- Microsoft, Learning from Tay's introduction (2016): https://blogs.microsoft.com/blog/2016/03/25/learning-tays-introduction/
- OpenAI, Expanding on what we missed with sycophancy (thumbs signals and their limits): https://openai.com/index/expanding-on-sycophancy/
- NIST AI Risk Management Framework: https://www.nist.gov/itl/ai-risk-management-framework
