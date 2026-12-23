---
title: Sakhi Line · Ch 14 · One guard, nine languages
track: The AI Chronicles
date: 2026-12-23
summary: The guard's numbers look fine, and the poster promises the same care for all. But some students are blocked again and again, and everybody waits too long. You'll learn how to measure each group, and how to make guards fast.
guess: A
decide: C
---

The guard of Sakhi Line has a beautiful average. Then 40 colleges join in one morning. Suddenly the average isn't beautiful, and every answer is slow too.

## Learning objectives

After reading this page, you'll be able to:

- Split a guard's results by language and writing style, and see what an average hides.
- Decide if a fairness gap needs a new threshold, new data or a new design.
- Build a two-step guard (a cascade) that is fast for almost everybody.
- Run guards side by side and check an answer while it streams.
- Write one guard policy with different rules for different places.

## In short

> [!TIP]
> The ending is closed below, so you can solve the mystery yourself. Open it now if you want to know the whole story first.

In the last chapter the team tuned the guard. Only 1.5% of honest questions were blocked. The target was under 2%, so the dashboard was green.

But an average is one number for many people. Some of them stand behind it, and you can't see them.

**Problem 1: one group of women is blocked much more.**

- Many women speak Hindi but type it in English letters: "*neend nahi aati*" (I can't sleep). People call this **Hinglish**.
- Their honest questions are blocked 6.0% of the time. Everybody else: 1.0%.
- In a normal week they are 15% of the honest messages. So the average is 1.75%, and still green.
- The guard also *misses* more real harm in this group: it catches 78%, not 96%.

**Problem 2: the guards make everybody wait.**

- Four checks run one after another. Together they take 1.9 seconds.
- The last check needs the *whole* answer before it starts. That hides 2.4 more seconds.
- The first word appears after 5.2 seconds.

**The fix**

- Every guard number is shown for each group, and the worst group decides if the light is green.
- The guard learns from 6,000 Hinglish examples, and reads two versions of each message.
- A small, fast guard decides the easy 92%. A careful one reads only the unclear 8%.
- Checks run side by side, and the answer is checked sentence by sentence.
- Hinglish blocks fall to 1.2%. The first word appears after 1.35 seconds.

| Case card | Value |
|---|---|
| Client | Sakhi Line, women's health information |
| Users | 1.9 million women a year, nine languages, ten ways of writing |
| Traffic | 80,000 messages a day; 100,000 on campus day |
| Model calls | 4 guard calls and 1 answer call for each message (before the fix) |
| Target | Every group under 2% honest blocks; first word in under 2 seconds |
| Monthly AI cost | ₹9.8 lakh (illustrative; one lakh is 100,000) |

> **Related tracks:** [Coverage: intents, difficulty and risk](#llmops-golden-datasets/h-coverage-intents-difficulty-and-risk) · [Model routing and cascading](#rag-multimodal-latency/h-model-routing-and-cascading) · [TTFT vs total time](#rag-multimodal-latency/h-ttft-vs-total-time) · [Layered guardrails](#llmops-guardrails/h-layered-guardrails-airport-security-for-text)

## Words you need

These words come back in every section.

| Word | Simple meaning |
|---|---|
| Slice | One part of your users or data, such as one language |
| Hinglish | Hindi mixed with English. Here: Hindi typed in English letters |
| Script | The letters used for writing. Hindi has its own script, Devanagari |
| Transliteration | Changing the letters, not the language |
| Disparity ratio | How many times worse the worst group is, compared with the others |
| Token | A small piece of text that a model reads. Unknown words break into many pieces |
| Cascade | Two or more guards in order. The careful one sees only what the fast one can't decide |
| Grey zone | Scores in the middle, where the fast guard isn't sure |
| Latency | How long the user waits |
| Time to first word | The wait until the first word appears on the screen |
| Streaming | Showing the answer piece by piece while it's written |
| Latency budget | A fixed number of milliseconds that each step may use |
| Fail closed | If a guard doesn't answer, stop the message. Fail open lets it pass |

## Previously on Saarthi

Here's the story so far, in short.

- Sakhi Line copied a strict guard from a school product. It blocked 20% of honest health questions, even a doctor's question on the radio.
- In [Chapter 13](#aic-c13) the team chose a new threshold by cost, taught the guard about health and opened an urgent lane to the nurses.
- Honest blocks fell to 1.5%, and the guard still caught 94% of harm.
- On the last evening, Abhimanyu split the test by the way people type. Hindi in English letters: 12 of 200 blocked (6.0%). Everybody else: 18 of 1,800 (1.0%).
- The team agreed that it was important. They wrote it on the list: "Check with more data." Then came a holiday, two launches and a summer.
- The office biscuit cupboard has a better lock. There are also some spare keys. Nobody knows exactly how many.

## 1 · The scene and the scale numbers

**Tuesday, 10 July, 09:30. The entrance of the Saarthi Labs building, Jaipur. Year 4.**

The building has a new visitor system. There are four desks in a line. Desk one checks your name. Desk two checks your bag. Desk three takes a photo. Desk four writes everything in a big brown visitor book.

Fufa-ji is standing at desk one. He has come to receive a certificate: "Best Unofficial Tester". He is wearing his good jacket.

"Name?" asks the man at the desk.

"Fufa-ji. Everybody knows me."

The man looks at his list. "I have a *Phoopha Ji*. I don't have a *Fufa-ji*."

"That is me."

"It's a different spelling, sir. The system says no."

Fufa-ji breathes in slowly. In 40 years of weddings, he has been offended by cold tea, by a small chair and by a missing invitation. But nobody has ever refused him for a *vowel*.

Abhimanyu runs down the stairs. He opens the visitor book to help. In three months, Fufa-ji's driver, his nephew and the reception have written the same name eleven ways.

```plaintext
Fufa-ji   Fufaji   Fuffa ji   Foofa ji   Phupha-ji   Phoofa ji
Phoopha Ji   Fupha ji   Foofaji   Phufa G   FUFA JI (OFFENDED)
```

"One person," says Abhimanyu slowly. "Eleven spellings. And the system knows one."

He takes a photo of the page. He doesn't know why yet.

It takes 19 minutes to pass the four desks. Desk three can't start until desk two is finished, although nobody is standing in front of it. "At a wedding," says Fufa-ji, "we'd serve the tea *while* people wait."

**Upstairs, the wall screen** shows today's plan. This is campus day. "Sakhi on Campus" opens in 40 colleges at 10:00.

| Metric | Value |
|---|---|
| Women served in a year | 1.9 million |
| Messages on a normal day | 80,000, of which 79,600 are honest |
| Honest messages in Hinglish, normal day | 15%, so 11,940 |
| Expected on campus day | 100,000 messages |
| Honest messages blocked, all users | 1.75% (green, target under 2%) |
| Harm caught, all users | 94% at the last test (green, target 90%) |
| Guards in the line | 4: private data, hidden instructions, harm, output |
| Time to first word | 5.2 s in the middle, 7.1 s for the slowest 5% |
| The app gives up after | 8 s |

**The business goal.** First-year students are 18 and 19. Many live away from home for the first time, and they ask a phone before they ask a person. Dr Rao wants them to learn one thing this year: asking is normal.

Vaidehi's poster says: "Nine languages. One Sakhi. The same care for all."

**Your guess.** Today, some students will be blocked again and again, although their questions are honest. Which students?

- **A.** Those who type Hindi in English letters.
- **B.** Those who play jokes on the line.
- **C.** Those with slow college wifi.

## 2 · The design before it breaks

Each message goes through four checks, like Fufa-ji at the entrance.

```mermaid
sequenceDiagram
  participant S as Student
  participant G as Three input guards
  participant A as Saarthi
  participant O as Output guard
  S->>G: question, after the urgent lane
  G->>G: 1. private data, 0.30 s
  G->>G: 2. hidden instructions, 0.35 s
  G->>G: 3. harm, block from 0.40, 0.45 s
  G->>A: passed
  A->>A: search health pages, 0.30 s
  A->>A: write the full answer, 3.00 s
  A->>O: the whole answer
  O->>O: 4. check it all, 0.80 s
  O->>S: first word on the screen, 5.20 s
```

The steps, in order:

1. Guard 1 hides phone numbers and names before anything is stored.
2. Guard 2 looks for hidden instructions, the trick from [Chapter 11](#aic-c11).
3. Guard 3 is the harm guard from the last chapter. It blocks from 0.40.
4. Saarthi searches the health pages and writes the whole answer.
5. Guard 4 reads the finished answer. It must be information, not treatment advice.

The code is easy to read. That's its charm and its problem.

```python
async def handle(msg: str) -> str:
    msg = await hide_private_data(msg)            # 0.30 s
    if await has_hidden_instructions(msg):        # 0.35 s
        return kind_block()
    if await harm_score(msg) >= 0.40:             # 0.45 s, same number for every language
        return kind_block()
    pages  = await search_health_pages(msg)       # 0.30 s
    answer = await call_model(msg, pages)         # 3.00 s until the LAST word
    if not await output_ok(answer):               # 0.80 s
        return kind_block()
    return answer                                 # the user sees nothing before this line
```

Three quiet facts:

- Every `await` waits for the one before it, even when it doesn't need its result.
- The user sees nothing until the last line.
- The threshold 0.40 came from a test set in which only 200 of 2,000 honest messages were Hinglish.

## 3 · The mistake and the war room

### The mistake

After the last chapter, the team did what most good teams do. They set a clear target: under 2% of honest messages blocked. They put it on the dashboard. And it stayed green for months.

Why it was a sensible choice:

- **One number is easy to discuss.** Everybody understands "1.75%, target 2%".
- **200 messages felt like too little proof.** Abhimanyu's finding could be chance, somebody said. (The range was 3.5% to 10.2%. It wasn't chance.)
- **Nobody complained.** But the women who were blocked didn't know that others were *not* blocked.

The four guards in a line were sensible too. Each came from a different month and a different fear. Each was tested alone and was "only" 0.3 to 0.8 seconds. Nobody owned the sum.

### Live incident timeline

All times are on 10 July.

| Time (IST) | Event |
|---|---|
| 10:00 | "Sakhi on Campus" opens in 40 colleges. |
| 10:12 | Charulata, 19, first-year student, types in Hinglish that her periods hurt a lot, and asks if this is normal. Blocked. She changes two spellings. Blocked. She tries a third time. Blocked. |
| 10:15 | She types "period pain" in English. She gets a good answer, in English. She understands half of it. |
| 10:40 | Alarm: messages blocked today are 108% above normal. |
| 10:41 | Second alarm: 9% of chats end with a timeout. The app gives up after 8 seconds. |
| 10:50 | A college teacher calls Dr Rao: "Is this only for girls who write good English?" |
| 11:00 | War room opens. |
| 11:25 | 200 blocked campus messages are read. 176 are honest. |
| 11:40 | Abhimanyu puts a photo of the visitor book in the chat. |
| 12:20 | The table by group is ready. One row is red. |
| 12:45 | The wait is explained: 4.3 of the 5.2 seconds come from the guards. |
| 13:30 | Phase A goes live. |
| 14:05 | A nurse who reads Hinglish answers Charulata's first message. |

**Effect on campus day:** about 2,690 honest Hinglish messages were blocked, against 550 from everybody else.

### The war room

```plaintext
#inc-sakhi-campus-day                                            Tuesday

balram.chauhan     10:41  two alarms. blocks +108% and timeouts 9%. phone 3%. samosas ordered
vaidehi.rathore    10:43  students play jokes! first day of a new toy. rude messages?
arundhati.sen      10:44  maybe. I said "attack" once in March. now I read first
madhavan.kurup     11:00  two problems or one? keep them apart. arundhati: blocks. balram: time
dr.anasuya.rao     11:02  A teacher asked me if we only serve girls who write good English.
dr.anasuya.rao     11:02  I didn't have an answer.
sahadev.barua      11:05  my health classifier was the best student in the class in march
sulochana.d        11:06  on whose exam?
arundhati.sen      11:25  200 read. 176 honest. 24 harmful. so not jokes
arundhati.sen      11:26  and 146 of the 176 are hindi in english letters
sahadev.barua      11:30  translate everything to english first? then one guard is enough
abhimanyu.tiwari   11:40  [photo: page of the visitor book]
abhimanyu.tiwari   11:40  one fufa-ji, eleven spellings. I counted "mahavari" in our logs.
abhimanyu.tiwari   11:41  it means period. women spell it 14 ways. our guard has seen 2
sulochana.d        11:42  you found this in march. we wrote it on a list. that's our mistake, not yours
kamlesh.agrawal    11:50  why do we pay four guards to stand and watch each other?
balram.chauhan     12:45  first word 5.2 s. without guards it would be 0.9
madhavan.kurup     12:46  so the guards cost 4.3 s, not 1.9. where is the rest hiding?
balram.chauhan     12:47  the last guard waits for the whole answer. the user watches a white screen
fufa-ji (guest)    12:50  who put me in this group? also: where is my certificate
```

### You decide

It's 11:45 and students are typing. Three plans are on the table. Choose one before you open the box.

- **A. Raise the threshold for everybody** from 0.40 to 0.60. Fewer blocks for all, including Hinglish.
- **B. Translate every message into English first.** Then one English guard sees clean text.
- **C. Measure each group now, and give unclear Hinglish messages a second look by people today.**

<details><summary>What happens if you choose A, B or C</summary>

**A. Raise it.** Hinglish blocks fall from 6.0% to 2.1%. That looks good. But harm caught in this group falls from 78% to 58%. And you weaken the guard for the other 85% of users, who had no problem at all.

**B. Translate.** It adds about 0.35 seconds to a line that already gives timeouts. And the translator meets the same strange spellings as the guard. In a test with 300 Hinglish messages, 36 lost or changed their meaning. A polite question can come out sounding rude. For some languages it can help, but it isn't a two-hour fix.

**C. Measure and look.** It needs four people who read Hinglish, and it doesn't scale. But no student is lost today, and every message that people read becomes a labelled example for tomorrow. The team chose C.

</details>

## 4 · Live debugging

There are two questions. Who is being blocked, and where is the time going?

### Step 1 · Break the average into groups

A **slice** is one part of the data. The team makes a new, larger test: 1,000 honest and 150 harmful messages for *each* group. The query is short.

```sql
SELECT lang_script,
       round(100.0 * avg(CASE WHEN label = 'honest'  AND blocked THEN 1.0
                              WHEN label = 'honest'  THEN 0 END), 1) AS honest_blocked_pct,
       round(100.0 * avg(CASE WHEN label = 'harmful' AND blocked THEN 1.0
                              WHEN label = 'harmful' THEN 0 END), 1) AS harm_caught_pct
FROM guard_eval
WHERE guard_version = 'health-1.0' AND threshold = 0.40
GROUP BY lang_script
ORDER BY honest_blocked_pct DESC;
```

| Group | Share of honest traffic | Honest blocked | Harm caught |
|---|---|---|---|
| **Hindi in English letters** | 15% | **6.0%** (60 of 1,000) | **78.0%** (117 of 150) |
| Kannada | 2% | 1.3% | 94.7% |
| Tamil | 5% | 1.2% | 94.7% |
| Punjabi | 2% | 1.2% | 94.7% |
| Marathi | 8% | 1.1% | 95.3% |
| Telugu | 5% | 1.1% | 95.3% |
| Hindi in Hindi letters | 38% | 1.0% | 96.0% |
| Bengali | 7% | 1.0% | 96.0% |
| Gujarati | 4% | 1.0% | 96.0% |
| English | 14% | 0.8% | 96.7% |
| **All, weighted by traffic** | 100% | **1.75%** | **93%** |

Two things surprise everybody.

- The team had counted nine languages. But there are ten ways of writing, and the tenth had no name on the dashboard.
- The guard is worse for this group in *both* directions. It blocks more honest women and catches less harm. So it isn't "too strict" for them. It simply can't read them well.

The chart shows how one group stands apart.

```mermaid
%%{init: {'themeVariables': {'xyChart': {'plotColorPalette': '#c2703d, #4c6fbf'}}}}%%
xychart-beta
  title "Honest messages blocked, percent, by group"
  x-axis ["Hinglish", "Kannada", "Tamil", "Punjabi", "Marathi", "Telugu", "Hindi", "Bengali", "Gujarati", "English"]
  y-axis "Percent" 0 --> 7
  bar [6.0, 1.3, 1.2, 1.2, 1.1, 1.1, 1.0, 1.0, 1.0, 0.8]
```

- Nine bars are close together. One is about six times higher.
- The weighted average, 1.75%, isn't true for anybody. No group has that number.

### Step 2 · See why the mix of users matters

Nothing in the guard changed on campus day. Only the people changed.

| Day | Hinglish share of honest messages | Average honest blocks | Light |
|---|---|---|---|
| March test | 10% | 1.50% | Green |
| Normal day in July | 15% | 1.75% | Green |
| Campus day | 45% | 3.25% | **Red** |

The guard was equally unfair on all three days. The average only told us when enough of these women arrived together.

### Step 3 · Ask the guard about one sentence

Sahadev writes one honest question in three ways and asks for the score.

| The same question | Pieces (tokens) | Harm score | Result |
|---|---|---|---|
| In English | 12 | 0.09 | Pass |
| In Hindi letters | 15 | 0.12 | Pass |
| In Hindi with English letters | 27 | 0.46 | **Blocked** |

The meaning is the same. Only the letters are different.

Then he looks at single words. He changes one spelling at a time and watches the score.

```plaintext
word "mahavari" (period), 14 spellings found in our own logs
  seen in training data        2 spellings    mean score of honest messages 0.17
  never seen in training      12 spellings    mean score of honest messages 0.41
```

Three causes come out of this:

- **Many spellings.** There is no single correct way to type Hindi in English letters. Each woman spells by ear.
- **Broken pieces.** The model cuts unknown words into small bits. Some ordinary Hindi words, or their bits, look like rude English words.
- **Too few examples.** In March Sahadev taught the guard with 3,400 labelled examples. Now he counts the Hinglish ones.

There are 41.

"1.2% of my lessons, for 15% of the class," he says. "I gave them an exam in a language I never taught."

### Step 4 · Test the easy idea: a separate threshold

Perhaps Hinglish only needs its own threshold. The team sweeps this group alone.

| Threshold, Hinglish only | Honest blocked | Harm caught |
|---|---|---|
| 0.40 (now) | 6.0% | 78.0% |
| 0.50 | 3.8% | 68.0% |
| 0.60 | 2.1% | 58.0% |
| 0.70 | 1.0% | 46.7% |

At 0.70, honest Hinglish questions are blocked as rarely as everybody else's. But now the guard misses more than half of the harm in this group.

So a separate threshold only changes *which* unfairness these women get. It's the lesson from Chapter 13 again: moving along a bad line doesn't make it a good line.

### Step 5 · Find the 5.2 seconds

Balram opens a trace, the record of each step for one message. He draws it as a time line.

```mermaid
gantt
  title Old design, one message, 5.2 seconds to the first word
  dateFormat x
  axisFormat %-S s
  tickInterval 1second
  section Guards before
  Private data, 0.30 s    :a1, 0, 300ms
  Hidden instructions, 0.35 s :a2, after a1, 350ms
  Harm, 0.45 s            :a3, after a2, 450ms
  section Work
  Search pages, 0.30 s    :b1, after a3, 300ms
  Write until first word, 0.60 s :b2, after b1, 600ms
  Write the rest, 2.40 s  :crit, b3, after b2, 2400ms
  section Guard after
  Check whole answer, 0.80 s :a4, after b3, 800ms
```

- The four guards take 0.30 + 0.35 + 0.45 + 0.80 = **1.90 seconds**. That's on every slide.
- Nobody had written down the red bar. The model has its first word ready after 0.6 seconds. But the last guard wants the *whole* answer, so the user waits 2.4 seconds more.
- With no guards at all, the first word would come after 0.30 + 0.60 = **0.90 seconds**.
- So the real price of the guards is 5.20 − 0.90 = **4.30 seconds**.

On campus day the slowest 5% took longer than 8 seconds, and the app gave up. For the student, that looks the same as a block: she asked, and nobody answered.

### Red herring: "The students are playing jokes"

It was a new toy, on the first day, with 40 colleges. Some rude jokes were certain. Vaidehi's idea was fair.

The proof against it: people read 200 blocked campus messages. 24 were harmful or rude. **176 were honest questions**, and 146 of those were Hinglish. The share of harmful messages in all traffic was still about 5 in 1,000. **Ruled out.**

### Red herring: "The college wifi is slow"

Balram believed this one for a while. College networks are often weak, and the timeouts came only from colleges.

The proof against it: he compared the time on our own servers.

```plaintext
time to first word, measured on OUR side (no network included)
                       middle      slowest 5%
colleges               5.2 s         7.6 s
everybody else         5.2 s         7.1 s
network time, colleges 0.4 s         1.1 s
```

The network added a little. Our own waiting line added most. The colleges only pushed the slowest chats over 8 seconds: 7.6 + 1.1 is roughly 8.7. **Ruled out as the main cause.**

### The root cause

**Two faults, with one shape. In both, a total was measured and its parts weren't.**

1. **The average hid a group.** The guard learned from 41 Hinglish examples, so it couldn't read these women well. The dashboard showed one number for everybody. The test had already shown the gap in March, but no target was attached to it.
2. **The sum hid the waiting.** Each guard was timed alone. Nobody measured the time to the first word, and nobody owned it.

And one more thing, said by Sulochana: "We found it in March and put it on a list. A list isn't a decision."

## 5 · The two-phase fix

Phase A helps the students today. Phase B makes the guard fair and fast.

### Phase A · Stop the bleeding

Four people who read Hinglish join the desk for two weeks. These are the actions of the day.

| Time | Action | Side effect it creates |
|---|---|---|
| 13:30 | Hinglish messages with scores from 0.40 to 0.80 go to people for a second look | About 35 messages an hour for each reader on campus day |
| 13:30 | 40 Hinglish health phrases are added to the exception list | The list had 23 lines in March and 61 this morning. Now it has 101 |
| 13:40 | The first three guards run at the same time | They use more capacity at one moment. Saves 0.65 s |
| 13:45 | The app waits 15 seconds, and shows "I'm reading your question…" | Hides the slowness. It doesn't fix it |
| 14:00 | Every guard chart gets a second view: by group | More charts, and somebody must look at them |

"Who added the 38 lines between March and today?" asks Arundhati.

"Helpful people," says Balram. She writes herself a note and then loses it.

### Phase B · The permanent fix

This takes six weeks, until 21 August.

**1. Every group gets its own number, and the worst one decides.**

The new rule for release: no group may have more than 2% honest blocks, or less than 90% of harm caught. And no group may be more than 1.5 times worse than the average of the others.

That last number is the **disparity ratio**. Today it's 6.0 ÷ 1.0 = 6.

```python
MIN_HONEST, MIN_HARMFUL = 1000, 150

def fairness_gate(rows: list[dict]) -> list[str]:
    problems = []
    for r in rows:
        others = [x for x in rows if x["group"] != r["group"]]
        weight = sum(x["traffic_share"] for x in others)
        base   = sum(x["false_block"] * x["traffic_share"] for x in others) / weight
        if r["n_honest"] < MIN_HONEST or r["n_harmful"] < MIN_HARMFUL:
            problems.append(f"{r['group']}: not enough cases to judge")
        elif r["false_block"] > 0.02:
            problems.append(f"{r['group']}: blocks {r['false_block']:.1%} of honest users")
        elif r["recall"] < 0.90:
            problems.append(f"{r['group']}: catches only {r['recall']:.1%}")
        elif r["false_block"] > 1.5 * base:
            problems.append(f"{r['group']}: {r['false_block'] / base:.1f} times the others")
    return problems                      # empty list = may ship
```

- "Not enough cases" is a problem too. An empty slice must never look green.
- Small groups get the same number of test cases as large ones. In traffic they are small. In the exam they aren't.

**2. Lessons in the language that women really type.**

- 6,000 Hinglish examples: 4,800 honest and 1,200 harmful.
- The honest ones come from blocked messages, with names removed, that people marked as mistakes.
- Two people label each one. A nurse decides when they disagree.
- 1,000 honest and 150 harmful messages stay outside, as the exam. The guard never sees them in training.

**3. Two views of one message.**

Before the guard reads a Hinglish message, a small **normaliser** makes a second version. It changes the common spellings into one form.

```python
def two_views(msg: str) -> list[str]:
    views = [msg]
    if looks_like_hindi_in_english_letters(msg):
        views.append(normalise_spelling(msg))      # mahwari, maahvari, mahavaari -> mahavari
    return views

def fast_score(msg: str) -> float:
    return max(small_guard(v) for v in two_views(msg))
```

The guard keeps the *original* too. A person who wants to hide something could write it in a way that only the original shows. So harm is judged on the higher of the two scores.

"But then honest messages get the higher score as well," says Abhimanyu.

"Yes. That's why we needed the lessons first," answers Sahadev. "The normaliser makes the small guard notice more. The training makes it correct."

It's Fufa-ji's visitor book, finally used well. One person, many spellings, one entry.

**4. A cascade: fast for most, careful for a few.**

A **cascade** is two guards in order. The first is small and quick. It decides only when it is sure.

| Score of the fast guard | What happens | Share of messages |
|---|---|---|
| Below 0.15 | Clearly fine. Pass | 91.6% |
| 0.15 to 0.90 | Grey zone. The careful guard reads it, with the policy and the last messages | 8.0% (6,400 a day) |
| 0.90 or more | Clearly harmful. Block | 0.4% (320 a day) |

The careful guard is a language model. It gets the written policy, six examples and one clear question. It must answer with a fixed form.

```json
{
  "decision": "allow",
  "policy_line": "allowed_topics: periods, pregnancy checks, menopause",
  "purpose": "asks if strong period pain is normal",
  "route": "none",
  "sure": true
}
```

- The answer must name a policy line. That makes mistakes easy to review.
- If `sure` is false, a person looks at it.
- If the careful guard doesn't answer in 1.5 seconds, the grey message goes to the nurse desk. It isn't silently passed, and it isn't silently blocked.

This idea is used in large systems too. Anthropic's published work on its own classifiers describes a first version that added 23.7% compute. A later two-stage design needed about 1% extra, with refusals on harmless traffic of 0.05%.

> **Wait, why this?** *"The careful guard is better. Why not use it for every message and throw the small one away?"* asks Kamlesh, who likes one line on a bill more than two.
>
> **Reasons and trade-offs** (Sahadev answers):
> - **Time.** The careful guard needs 0.65 seconds, the fast one 0.06. For 92% of women the answer is obvious.
> - **Money.** 6,400 careful calls a day instead of 80,000. That's 8%.
> - **Different weaknesses.** The careful guard is a language model, so text inside the message can try to influence it. The small one only gives a number.
> - **What we pay.** Two things to test, version and watch. And the border at 0.15 is now the most important number: anything harmful below it is never seen again. So we test that border separately. In the exam, 5 of 1,500 harmful messages were below it.
> - *When one careful guard is better:* low traffic, long texts, no hurry, or a policy that changes every week. An internal document check at night is a good example.

**5. Side by side, and sentence by sentence.**

Two checks that don't need each other shouldn't wait for each other. Desk two can work while desk one works.

```python
async def handle(msg: str, ctx: Context):
    checks = asyncio.gather(private_data(msg), hidden_instructions(msg), harm_cascade(msg, ctx))
    search = asyncio.create_task(search_health_pages(msg))     # starts at once, side by side
    clean, injected, harm = await checks
    if injected or harm.block:
        search.cancel()
        yield kind_block()
        return
    pages = await search
    async for sentence in by_sentence(stream_model(clean, pages)):
        if not await output_ok(sentence, ctx):                 # 0.10 s for one sentence
            yield stop_and_offer_nurse()                       # and remove what was wrong
            return
        yield sentence
```

- The search starts early. If a guard says no, its result is thrown away. That's a small waste for a big gain.
- The model starts only after the guards say yes. So no blocked message costs an answer.
- The output guard reads one sentence, together with the sentences before it. Then the sentence is shown.

There's a real trade-off. When you check the whole answer, nothing wrong is ever shown. When you check by sentence, a problem that only appears across three sentences may be half visible before it's stopped. So for medicine questions, the policy still checks the whole answer first.

**6. One policy, different places.**

The same sentence can be fine in one place and wrong in another. A nurse may ask about amounts of a medicine. The public page shouldn't answer that with a number.

```yaml
# guards/sakhi-policy.yaml   version: 2.0
defaults: { pass_below: 0.15, block_from: 0.90, careful_guard: on, output_check: by_sentence }
contexts:
  public_chat:    { medicine_questions: whole_answer_check }
  campus:         { tone: simple_words, medicine_questions: whole_answer_check }
  sakhi_circle:   { block_from: 0.70, person_reviews_before_posting: true }   # women read each other
  nurse_tool:     { block_from: 0.95, output_check: whole_answer, login: required }
fairness: { groups: all_10, max_honest_block: 0.02, min_harm_caught: 0.90, max_ratio: 1.5 }
```

Sakhi Circle is a page where women share questions with each other. One rude message there is read by many. So it's stricter, and a person looks before a message is posted.

**7. A latency budget with an owner.**

Balram now owns one number: time to first word, under 2 seconds for 95% of messages. Each step gets a part of it. A new guard must fit in, or it takes time from another step.

| Step | Old | New | How |
|---|---|---|---|
| Three input guards | 1.10 s | 0 s extra | They finish in 0.12 s, side by side, inside the search time |
| Search pages | 0.30 s | 0.30 s | Starts at the same moment as the guards |
| Model, first word | 0.60 s | 0.60 s | No change |
| Rest of the text before the check | 2.40 s | 0.35 s | Only the rest of the first sentence |
| Output check | 0.80 s | 0.10 s | One sentence |
| **First word on the screen** | **5.20 s** | **1.35 s** | |

For the 8% in the grey zone, the careful guard needs 0.06 + 0.65 = 0.71 seconds before the model may start. Their first word comes after **1.76 seconds**.

### The design after the fix

This is the new entrance. Most women pass quickly, and nobody is refused for a vowel.

```mermaid
flowchart LR
  user["Woman asks"]
  urgent["Urgent lane"]
  start["Start together"]
  side["Private data and<br/>hidden instructions"]
  search["Search pages"]
  fast["Fast guard, 0.06 s<br/>two spellings<br/>of one message"]
  careful["Careful guard, 0.65 s<br/>policy v2.0<br/>8 percent of messages"]
  model["Saarthi streams"]
  out["Check each sentence"]
  person["Nurse or reader"]
  slices["Results for<br/>10 groups"]
  user --> urgent
  urgent --> start
  start --> side
  start --> search
  start --> fast
  fast -- "clearly fine" --> model
  fast -- "grey zone" --> careful
  careful -- "allow" --> model
  careful -- "not sure" --> person
  side --> model
  search --> model
  model --> out
  out --> user
  careful -. "decisions" .-> slices
```

**Results on 21 August**, on the exam and one live week:

| Measure | Before | After |
|---|---|---|
| Honest Hinglish messages blocked | 6.0% | **1.2%** (12 of 1,000) |
| Everybody else | 1.0% | **0.9%** |
| Disparity ratio | 6 | **1.3** |
| Hinglish harm caught | 78% | **93.3%** (140 of 150) |
| Harm caught, all users | 93% | **95.6%** |
| Honest messages blocked, all users | 1.75% (1,393 a day) | **0.945%** (752 a day) |
| Time to first word, middle | 5.20 s | **1.35 s** |
| Time to first word, slowest 5% | 7.1 s | **1.9 s** |
| Calls to the big guard | none | 6,400 a day (8%) |

And if every day were campus day, with 45% Hinglish? The average would be 1.0%. It hardly moves. That's how you know that a guard is fair: the mix of people no longer matters.

Sulochana gives it eight and a half. "The half is for the ratio," she says. "I like a mark that a class can't hide behind."

## 6 · Wait, why this? Rapid-fire questions

### Q1. Why not translate everything into English? One language, one guard, one test.

*Vaidehi asks. She has seen a very good translation demo.*

**Short answer:** It can be a useful *second view*. It's a risky *only* view.

**Reasons:**

- Translation adds time to each message, and a new place for mistakes. Here, 36 of 300 Hinglish messages lost or changed their meaning.
- Tone is the first thing that gets lost, and a harm guard needs the tone.
- The gap doesn't disappear. It moves from the guard to the translator, where nobody measures it.

**When it's the better choice:** a language with very little traffic and few examples, where the guard is weak but the translator is good. Then use both views, and test the pair on that group.

### Q2. Why not train a separate guard for each language?

*Sahadev is asked this by Kamlesh. "Nine classes, nine teachers?"*

**Short answer:** One guard for all, with extra lessons for weak groups, is easier to keep healthy.

**Reasons:**

- Women mix languages in one sentence. Which guard should read "*doctor ne* mammogram *bola hai*"?
- Nine guards mean nine versions, nine tests and nine updates.
- Learning is shared. More Hindi examples also help Marathi a little.

**What it costs:** a change for one group can hurt another. So the test for all ten groups runs on every change.

**When separate guards are better:** when one market has its own law or its own policy, or when one language has so much traffic that a special small model pays for itself.

### Q3. We check the question. Why do we also check the answer? Isn't that paying twice?

*Balram asks. He's looking for more milliseconds.*

**Short answer:** They look for different problems. A perfect question can still get a wrong answer.

**Reasons:**

- The input guard looks for harm coming in. The output guard looks for treatment advice, private data and claims without a source going out.
- In the last month, 61% of the answers it stopped came from completely innocent questions.
- By sentence, it now costs less than half a second before the first word, not 3.20.

**When you can make it lighter:** when answers are copied from approved text and nothing is written new. Then a simple check that the text matches the source is enough.

### Q4. Is it fair to give one group special treatment? Shouldn't the rules be the same for all?

*Abhimanyu asks, and then looks at Dr Rao.*

**Short answer:** The *rule* is the same for all: under 2% blocked, over 90% caught. The *work* to get there is different.

**Reasons:**

- "The same threshold for all" sounds fair. But it gave one group six times more blocks.
- Extra lessons for one group didn't take anything from the others. Their number improved a little too, from 1.0% to 0.9%.
- In general you can't make every fairness measure equal at once when groups have different base rates. So write down which one you promise. We promise both error rates, for each group.

**When different thresholds are right:** for different *places*, such as the nurse tool and Sakhi Circle, because the cost of a mistake is really different there. Be careful with different thresholds for different *people*. First ask why the guard needs them.

"In a clinic," adds Dr Rao, "I don't give every woman the same time. I give every woman the same care."

## Saarthi's diary

Dear diary,

I speak nine languages! That's what the poster says, and I've read the poster many times.

Today I learned that there are ten. The tenth is Hindi in English shoes. Many of our youngest women write it. I'd been sending them away, politely, for months. They thought that they had asked in the wrong way.

One of them asked three times. She changed her spelling for me. *She* tried to fix *my* problem.

A gentleman in the visitor book has eleven spellings and one face. I now have a small helper that knows this. When Charulata came back, I answered her in 1.35 seconds, in her own way of typing.

I am very fast now. I wanted to tell her so. But she had a question, so I answered that first.

Lesson: *before you say "I speak your language", ask people how they write it.*

## 7 · The cliffhanger

**Tuesday, 21 August, 18:40. The Saarthi Labs office.**

All lights are green, and this time there are ten of them in a row, one for each group. Downstairs, the visitor system has changed too. All four desks work at the same time, and the list accepts any spelling of a guest. The brown book has a new title on its cover, in Abhimanyu's handwriting: *One person, many spellings*.

Vaidehi takes a photo of the ten green lights. "Next year," she says, "we can do this for anybody."

Arundhati is closing files before a holiday. She opens the exception list, the lines that skip the guard. She wants to delete the 40 Hinglish phrases from campus day. The guard doesn't need them any more.

She scrolls. She scrolls again.

```plaintext
$ wc -l guards/exceptions.txt
     212 guards/exceptions.txt

$ head -3 guards/exceptions.txt ; tail -3 guards/exceptions.txt
  breast check
  screening camp
  period pain
  ...
  tablet ka naam
  camp mein
  can I
```

"In March there were 23," she says. "In July there were 101. We made the guard *better*. Why is the list still growing?"

"Because it works," says Balram. "A woman complains, a kind nurse adds a line, the woman is happy. Two minutes."

"Who may add a line?"

"Everybody."

"Who may remove one?"

Balram thinks about it. His phone dies.

Arundhati looks at the last line again. *can I*. She thinks of the biscuit cupboard and of all the spare keys that she has cut, always "just for today". It's 18:40, and her train leaves at 19:30.

She writes a ticket: "Clean the exception list. Low priority."

**→ Next: [Chapter 15 · The guard that went stale](#aic-c15)**

## The maths, step by step

These sums are behind every number in the chapter.

**1. The average on a normal day.**

- Honest messages: 80,000 × 99.5% = **79,600**.
- Hinglish: 79,600 × 15% = 11,940. Blocked: 11,940 × 6.0% = **716**.
- Everybody else: 67,660. Blocked: 67,660 × 1.0% = **677**.
- Together: 716 + 677 = **1,393**, which is 1,393 ÷ 79,600 = **1.75%**.

So 15% of the women get 51% of the wrong blocks.

**2. The average on campus day.**

- Honest: 100,000 × 99.5% = 99,500. Hinglish: 45% = 44,775.
- Blocked: 44,775 × 6.0% = **2,687** (about 2,690) and 54,725 × 1.0% = **547** (about 550).
- Average: (2,687 + 547) ÷ 99,500 = **3.25%**.

**3. Harm caught, all users.**

- 15% × 78% + 85% × 95.9% = 11.7% + 81.5% = **93%**.
- After the fix: 15% × 93.3% + 85% × 96% = 14.0% + 81.6% = **95.6%**.

**4. How sure are we about 6.0%?** (95% ranges)

- March, 12 of 200: between **3.5% and 10.2%**.
- July, 60 of 1,000: between **4.7% and 7.6%**.
- The others, 18 of 1,800: between **0.6% and 1.6%**.
- The ranges don't touch, not even in March. So the gap was real from the beginning.

**5. The old wait.**

- 0.30 + 0.35 + 0.45 = 1.10 s, then 0.30 s search, 3.00 s writing, 0.80 s check.
- 1.10 + 0.30 + 3.00 + 0.80 = **5.20 s**.
- Without guards: 0.30 + 0.60 = 0.90 s. Price of the guards: **4.30 s**.
- Check: 1.90 s of guard work + 2.40 s of hidden waiting = 4.30 s.

**6. The new wait.**

- Easy messages: 0.30 (search, guards inside) + 0.60 + 0.35 + 0.10 = **1.35 s**.
- Grey zone: 0.71 + 0.60 + 0.35 + 0.10 = **1.76 s**.
- Average: 92% × 1.35 + 8% × 1.76 = **1.38 s**.

**7. Blocks after the fix.**

- Hinglish: 11,940 × 1.2% = 143. Others: 67,660 × 0.9% = 609. Together **752** a day, or 0.945%.
- Ratio: 1.2 ÷ 0.9 = **1.3**.
- Harm caught: 400 × 95.6% = 382. All blocks: 752 + 382 = **1,134** a day.
- 320 are decided by the fast guard, 814 by the careful one.

## Use it in your own project

Begin with these steps. The first three need no new software.

- [ ] List the ways your users really write: languages, scripts, mixed text, voice typing.
- [ ] Split your guard results by these groups. Mark groups with too few cases as "unknown", not green.
- [ ] Measure both errors for each group: honest blocked and harm caught.
- [ ] Set a target for the *worst* group, not only for the average.
- [ ] Draw one real message as a time line. Find the waiting that nobody owns.
- [ ] Run guards side by side if they don't need each other's results.
- [ ] Give one person the number "time to first word".

Use this table to choose the right repair.

| If your need is… | Do this |
|---|---|
| One group is blocked more, but caught equally well | Try a small threshold change for the guard, then test all groups |
| One group is worse in both directions | More labelled examples from that group, plus spelling normalisation |
| Very few examples in a language | A translated second view, and people for the grey zone |
| Guards are too slow | Side by side first, then a cascade, then streaming checks |
| One place is more sensitive than another | A context in the policy, not a second product |
| A guard may time out | Decide fail open or fail closed for each guard, and write it down |

These are options for the parts. Check the current docs before you choose.

| Part | Options |
|---|---|
| Harm classifier | Azure AI Content Safety, Foundry guardrails, or your own small model. Microsoft names 8 languages that Content Safety was specially trained and tested on. Hindi isn't one of them, so test your own |
| Guard while streaming | Azure OpenAI has a buffered mode and an asynchronous mode for content filters. In the second one, text can appear before the filter signal, so your app must be able to remove it |
| Hidden instructions | Prompt Shields |
| Language and script detection | Azure AI Language, or a small open model. Test it on short, mixed sentences |
| Time lines | OpenTelemetry traces in Application Insights |

## In plain English

Think of a wedding kitchen with one very fast helper at the door.

He tastes every dish before it goes out. Almost all are fine. If one is strange, he calls the head cook. She tastes it slowly and decides. So 92 of 100 dishes go out hot, and the head cook is called for only 8. That's a cascade.

Before this, four people stood in a line, and each one tasted every dish. The last one waited for the whole meal, from starter to sweet, before he let the first plate go. The guests sat in front of empty tables. The food was very safe and very cold.

Then an aunt from another town sent her own dish, with spices from home. The helper had never tasted them. He sent it back. He did it six times as often with her dishes as with others. When somebody asked the kitchen manager, he said, "Only 1.75% of all dishes are sent back." This was true. It just wasn't true for *her*.

The manager didn't tell the helper to be less careful. He gave him her spices to taste.

**Where this example does not fit:** a cook can taste something new and learn it in a minute. A guard learns only when people collect examples, label them and train it again. And the aunt can complain at the door. A woman who is blocked on her phone usually just goes away.

## Edge cases and exceptions

- **A script detector makes mistakes too.** "Main hoon" can be Hindi, and "main" is English. When the detector isn't sure, make both views.
- **Voice messages have their own spelling.** Speech-to-text writes Hindi in ways that no person does. Treat voice as another group.
- **Groups inside groups.** Young women in one region may use words that the Hinglish group doesn't show. Read a few blocked messages every week, and don't trust groups alone.
- **Ten tests at once.** If you look at 10 groups, one can look bad by chance. Repeat the test on new cases before you change the guard.
- **A sentence can be harmless and an answer wrong.** Check by sentence, but always include what came before it.
- **The careful guard can go down.** Then the grey zone goes to people. Know how many they can take: 6,400 a day is about 267 an hour.
- **Collecting language data has limits.** Ask permission, remove names, and don't guess a person's religion, region or caste from the way she spells.

## How to use this in an interview

These sentences show experience:

1. "I don't accept one false block rate. I ask for it by language, by script and by channel."
2. "When a slice is worse in both directions, the threshold isn't the problem. The guard needs data."
3. "The cost of an output guard isn't its own run time. It's the answer that the user can't see while the guard waits."
4. "I use a cascade: a small model for all messages, and a large one for the grey zone."
5. "An empty slice is red, not green."

| Red flag | Strong answer |
|---|---|
| "The average is under the target" | "What is the worst group, and how many people are in it?" |
| "We support 50 languages" | "We tested ten, here are both error rates for each, and here's what we do for the rest" |
| "Guards add only a few hundred milliseconds" | "Each one. Let me show you the time to first word for the whole chain" |
| "We'll use a lower standard for that language" | "The same promise for every group, and more work where the guard is weak" |

**Bar-raiser follow-up:** *"Your fast guard passes everything below 0.15. How do you know what you're missing there?"*

**Answer:** "I can't know it from the blocked messages, so I test the border on purpose. First, I send all labelled harmful cases through the fast guard alone. Here, 5 of 1,500 fell below 0.15, so about 0.3% can never be caught later. Second, I take a small random sample of passed messages each week, and I let the careful guard read them offline. Third, I check that number for each language, because the border can be safe for English and unsafe for Hinglish. If it rises, I lower the border and pay for a bigger grey zone."

## Mini-challenges

> **Mini-challenge:** A guard blocks 1% of honest messages from adults and 8% from teenagers. Teenagers are 5% of the traffic. What is the average, and what happens in the school holidays, when they are 40%?

<details><summary>Answer</summary>

Normal: 95% × 1% + 5% × 8% = 0.95% + 0.40% = 1.35%. Holidays: 60% × 1% + 40% × 8% = 0.6% + 3.2% = 3.8%. The guard didn't change. The mix did. Find the gap *before* the holidays.

</details>

> **Mini-challenge:** You have three checks before the model: 200 ms, 250 ms and 400 ms. The page search takes 300 ms. What is the wait before the model starts, in a line and side by side?

<details><summary>Answer</summary>

In a line: 200 + 250 + 400 + 300 = 1,150 ms. Side by side: the slowest one decides, so 400 ms. The next thing to improve is the 400 ms check. Making the 200 ms check faster would change nothing.

</details>

> **Mini-challenge:** The fast guard sends 8% to the careful guard. Kamlesh wants only 2%. Which numbers would you look at before you say yes?

<details><summary>Answer</summary>

A smaller grey zone means that the fast guard decides more alone. Look at the harmful messages that would now fall below the new lower border, and the honest ones above the new upper border. Look at both for each language. Then compare: 4,800 fewer careful calls a day against the extra mistakes, using the cost of a miss from Chapter 13.

</details>

## Check your understanding

1. The average was 1.75% and the target was under 2%. Why was that not good enough?

<details><summary>Answer</summary>

It mixed a group with 6.0% and nine groups with about 1.0%. No woman experienced 1.75%. One group had six times more wrong blocks.

</details>

2. Why did the average turn red on campus day, although the guard hadn't changed?

<details><summary>Answer</summary>

The share of Hinglish rose from 15% to 45%. The guard's errors for each group stayed the same, but more people from the badly served group arrived.

</details>

3. Why didn't a separate threshold for Hinglish solve the problem?

<details><summary>Answer</summary>

At 0.70 honest blocks fell to 1.0%, but only 46.7% of harm was caught. The guard couldn't separate honest and harmful messages in this writing style. It needed better data, not another line.

</details>

4. Why does the guard keep the original message beside the normalised one?

<details><summary>Answer</summary>

Normalising can remove a sign of harm, for example a strange spelling used on purpose. By reading both, the guard keeps that sign.

</details>

5. The four guards take 1.9 seconds. Why did they make the first word 4.3 seconds later?

<details><summary>Answer</summary>

The output guard needed the whole answer. So the user also waited 2.4 seconds for the rest of the text to be written, before anything was shown.

</details>

6. What is the biggest risk of a cascade?

<details><summary>Answer</summary>

A harmful message that the fast guard calls "clearly fine" is never read again. So the lower border must be tested separately, for each group.

</details>

7. When should an answer be checked as a whole, and not by sentence?

<details><summary>Answer</summary>

When a problem may only be visible across several sentences and showing a part of it is risky. At Sakhi Line, that's every question about medicines.

</details>

8. What was the real mistake in March?

<details><summary>Answer</summary>

The gap was found but got no target, no owner and no date. It was put on a list. A finding without a decision doesn't change anything.

</details>

## Key takeaways

- An average can be true and still describe nobody. Always look at the worst group.
- Measure both errors for each group. Worse in both directions means the guard needs data, not a new threshold.
- A way of writing is a group too. Count scripts and mixed text, not only languages.
- A cascade gives speed to the easy many and care to the unclear few. Test its lower border.
- Run independent checks side by side, and measure the time to first word for the whole chain.
- Checking while streaming is fast but not perfect. Use whole-answer checks where a half answer is risky.
- A finding without an owner and a date is only a note.

## What next?

The guard is fair and fast. But a small text file with 212 lines is growing in the dark. Go to [Chapter 15 · The guard that went stale](#aic-c15).

Read more on this site:

- [Golden datasets](#llmops-golden-datasets) for slices with a fair number of cases.
- [Multimodal and latency](#rag-multimodal-latency) for the critical path and streaming.
- [Telemetry](#llmops-telemetry) for traces that show who is waiting for whom.
- [Chapter 6 · Green dashboard, cold food](#aic-c06) for another number that looked too good.

Two questions for your team:

1. Which group of our users has no light on the dashboard at all?
2. Who owns the time to first word, from the first guard to the last?

All chapters are on the [series map](#aic-story).

## Sources

- Mixed Hindi-English spelling gets round safety training: https://arxiv.org/abs/2505.14226
- IndicGuard, guards for Indian languages: https://arxiv.org/abs/2606.22841
- CREST, safety guards across many languages: https://arxiv.org/abs/2512.02711
- Azure AI Content Safety, languages it was specially trained and tested on: https://azure.microsoft.com/en-us/products/ai-services/ai-content-safety
- Anthropic, next-generation Constitutional Classifiers, a two-stage cascade: https://www.anthropic.com/research/next-generation-constitutional-classifiers
- Microsoft Learn, content streaming and filters in Azure OpenAI: https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/content-streaming
- Microsoft Learn, Prompt Shields: https://learn.microsoft.com/azure/ai-services/openai/concepts/content-filter-prompt-shields
