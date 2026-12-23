---
title: Gullak Bank · Ch 20 · The green tick
track: The AI Chronicles
date: 2026-12-23
summary: The most careful people in the bank press Accept, and 41 wrong letters go out. Every one of them had a green tick and "98% sure". Why did nobody stop them?
guess: B
decide: B
---

Season 2 begins in a bank, with a clerk who hasn't made a mistake in 31 years. In one month, 41 wrong letters go out, and careful people accepted every one. You'll learn how to design trust between a person and an AI.

## Learning objectives

After reading this page, you'll be able to:

- Explain automation bias, and see the difference between too much trust and too little.
- Check whether "98% sure" is true, and work out the expected calibration error by hand.
- Choose what to show a person in place of a percent.
- Add effort only where a mistake is costly, and keep easy work easy.
- Measure the person and the screen together, with planted mistakes.

## In short

Here's the whole chapter in plain words. A **draft** is a text that Saarthi writes and a clerk accepts, changes or rejects.

> [!TIP]
> The ending is closed below, so you can solve the mystery yourself. Open it now if you want to know the whole story first.

Saarthi drafts letters for bank clerks. The screen shows a green tick and "98% sure". In one month, 41 wrong letters go out. Experienced clerks accepted all of them.

The clerks aren't lazy, and the model didn't get worse. **The screen taught them to stop looking.**

- The 98% was the model's own opinion of itself. Nobody had compared it with real results.
- The tick looked the same for "our branch opens at ten" and "we've closed your savings deposit".
- The customer's own words were three clicks away. Accept was large, green and already chosen.
- Only 1 draft in 252 was risky, so the clerks had practised pressing Accept 251 times.

The fix:

- No tick and no percent for clerks. They see the customer's sentence, and a line that says what was *not* checked.
- Easy letters stay easy. For a risky letter, the clerk answers one small question before the draft appears.
- When Saarthi doesn't understand, it says so and writes nothing.
- Every clerk gets one planted mistake a week, openly and without punishment.

Wrong risky letters fall from 41 to 2 a month.

| Case card | Value |
|---|---|
| Client | Gullak Bank: 212 branches, 1.9 million customers, 1,460 clerks |
| Users | First month: 30 branches, 210 clerks |
| Traffic | 126,000 drafts a month, of which 500 are risky |
| Model calls | About 252,000 a month (2 for each draft) |
| Target | At least 85% of wrong risky drafts are caught before they leave the bank |
| Monthly AI cost | ₹1.01 lakh, illustrative |

> **Related tracks:** [Why agreement isn't enough](#aic-c05/h-q2-the-judge-agreed-with-us-88-of-the-time-why-isn-t-that-enough) · [Approval and undo](#aic-c12) · [Calibrating a judge](#llmops-llm-judge) · [Production telemetry](#llmops-telemetry)

## Words you need

These words help you talk about people and AI on one screen.

| Word | Simple meaning |
|---|---|
| Draft | A text by the AI that a person must accept, change or reject |
| Accept rate | The share of drafts that people send without a change |
| Automation bias | People follow a machine's advice, even when they could see that it's wrong |
| Over-trust | You accept a wrong draft |
| Under-trust | You throw away a right draft, or do all the work again |
| Confidence | A number that says how sure a system is |
| Calibration | "90% sure" is right in about 90 of 100 cases |
| Expected calibration error (ECE) | The average distance between "how sure" and "how often right" |
| Scorer | A small model that's trained on checked results and says how likely a draft is to be right |
| Friction | A small effort that a design asks for on purpose |
| Forcing question | A question you must answer before you see the AI's proposal |
| Planted mistake | A wrong draft that the team puts in on purpose, to see if it's caught |
| Source line | The exact sentence that a draft is based on |

## Previously on Saarthi

Season 1 ended on the steps of a river, the morning after the biggest night of the fair.

- Saarthi helped millions of visitors at [Triveni Mela](#aic-c19). When it stopped for 19 minutes, 1,170 people with lamps and paper cards took over.
- Jahnavi hung her steel whistle around Abhimanyu's neck. He has worn it every day since. Nobody has asked him to blow it.
- Sulochana wrote her mark for that night in her red notebook. She never gives ten. But Abhimanyu saw **two digits**.
- Vaidehi's phone rang. For the first time in her life she said, "Can I call you back? First I have to ask my team."

## 1 · The scene and the scale numbers

We begin on the same steps, one minute later.

**Thursday, 06:40. The river bank.**

"Who was it?" asks Madhavan. There's tea on his shoes.

"A bank," says Vaidehi. "Gullak Bank. They want Saarthi to help their clerks write letters." She takes a breath. "I haven't promised anything. I want you to know that it was very difficult."

A *gullak* is a clay money box. You put coins in through a small hole. To get them out, you break it.

The team says yes, with one condition: a person must accept every letter. After the wild years, it sounds almost boring.

**Monday, 29 January, 11:20. Gullak Bank, Station Road branch, Jaipur. Year 6.**

Harishankar has been a clerk for 31 years. His pens lie in a straight line. In all that time, he hasn't made one mistake. The branch celebrates it each year with a cake, and he checks the bill for the cake.

A woman puts a letter on his counter. Sarojini, 68, a retired music teacher.

"I asked you *not* to close my deposit," she says. "It's for my granddaughter's wedding in May. And you've written to me, very politely, that it's closed."

"That isn't possible, madam."

He finds her request on the screen. She wrote it herself, on 8 January: *"Please don't close my fixed deposit before May. After the wedding we can close it."*

Then he finds the letter that went to her: *"As you asked, we have closed your fixed deposit."*

Under it, there's one more line. *Accepted by: Harishankar. Time on screen: 4 seconds.*

He reads that line three times. Then he opens the drawer, takes out a small brown case, blows the dust off it, and puts on his glasses. He reads it a fourth time.

"Thirty-one years," he says quietly.

"Sit down," says Sarojini. She comes around the counter and gives him her water bottle. "I've taught singing for forty years. Everybody has one bad note."

She isn't alone. By the end of January, seven customers have come back with a letter that's wrong. So the bank takes out all 500 risky letters of the month and reads them again, slowly. **41 are wrong.**

Here are the numbers of the first month.

| Metric | Value |
|---|---|
| Branches and clerks in the first month | 30 branches × 7 = **210 clerks** |
| Drafts | 210 × 25 a day × 24 days = **126,000** |
| Easy: opening hours, forms, balance letters | 104,000 |
| Middle: fees, new cards, copies of statements | 21,500 |
| **Risky:** money moves, or a name on an account changes | **500** |
| Wrong risky drafts that Saarthi wrote | 50 |
| Caught by a clerk | 9 |
| **Sent to a customer** | **41** |
| Clerk's experience | At least 8 years. Half of them have 16 years or more |
| Cost of one draft | ₹0.80, illustrative |

**The business goal.** The clerks write letters until seven in the evening. The bank wants them home at five. But a savings bank has only one product, and it isn't letters. It's the feeling that your money is safe there.

**Your guess.** Careful, experienced people pressed Accept on 41 wrong letters. Why?

- **A.** The clerks are tired or badly trained, so they stopped caring.
- **B.** The screen taught them that they don't need to look.
- **C.** The model got worse during the month, and nobody noticed.

## 2 · The design before it breaks

The flow has a person in the middle. On paper, that's the safe design.

```mermaid
flowchart LR
  req["Customer request"]
  read["Saarthi reads<br/>the request"]
  draft["Saarthi writes a draft<br/>and says how sure it is"]
  rule["75 or more:<br/>show a green tick"]
  clerk["Clerk sees the screen"]
  send["Letter goes out and<br/>the account changes"]
  redo["Clerk writes by hand"]
  req --> read --> draft --> rule --> clerk
  clerk -- "Accept" --> send
  clerk -- "Reject" --> redo --> send
```

For some kinds of letters, Saarthi also prepares the change on the account. Accept starts both.

Now look at the screen itself. This is Sarojini's case, as Harishankar saw it on 8 January.

```plaintext
+--------------------------------------------------------------------+
|  Request 4418                             Today: 23 of 25 done      |
|                                                                    |
|   [ GREEN TICK ]   98% sure                                        |
|                                                                    |
|   Dear Customer,                                                   |
|   As you asked, we have closed your fixed deposit.                 |
|   The amount will reach your savings account in two days.          |
|   Thank you for your trust in Gullak Bank.                         |
|                                                                    |
|   more > details > request text                                    |
|                                                                    |
|   edit      reject        [[[   A C C E P T   (Enter)   ]]]        |
+--------------------------------------------------------------------+
```

This is the part of the instruction that makes the number:

```yaml
# prompts/letter_draft.yaml
output:
  letter: text
  account_change: none | close_deposit | change_nominee | change_details | stop_payment
  confidence: "0 to 100. How sure are you that this letter is right?"
screen:
  green_tick_if: confidence >= 75
  default_button: accept
```

Don't hurry. Everything you need to solve the case is on that screen.

- Who decides that it's 98%?
- Where are Sarojini's own words?
- What happens if you do nothing but press Enter?

## 3 · The mistake and the war room

This mistake came out of good manners. The team wanted to be polite to busy people.

### The mistake

In December, the first test screen had no tick. It showed the draft and the request side by side. The clerks found it full and grey, and one wrote, "I don't know where to look."

So the team made three kind changes.

- **A tick and a percent.** "Tell them how sure it is," said Vaidehi. "Honest AI!" It really sounded honest.
- **A clean page.** The request text moved behind a link, then behind another one.
- **One key for the good case.** Accept was chosen from the start, because nearly all drafts were right.

They tested it with 600 ordinary letters, and 590 were right. That's 98%, exactly what the screen said.

The clerks loved it. The accept rate went from 71% to 97%, and everyone read that number as success.

But nobody asked a small question: **right in which letters?** There were only two risky ones among the 600.

### Live incident timeline

The letters went out quietly for four weeks. Then the customers arrived.

| Time | Event |
|---|---|
| 1 January | 30 branches start. On risky letters, clerks look at the screen for 19 seconds |
| 8 January | Sarojini's letter goes out |
| 22 January | On risky letters, clerks now look for 3 seconds |
| 20 to 29 January | Seven customers bring back wrong letters |
| 29 January, 11:20 | Sarojini and Harishankar |
| 13:00 | Padmavati Naik, Head of Branches, calls Saarthi Labs |
| 14:30 | War room at the branch |
| 30 and 31 January | Bank staff read all 500 risky letters again. 41 are wrong |
| 2 February | A test with paper changes the whole discussion |

### The war room

The room behind the counter has one table. In the middle stands a clay money box, the size of a melon. It belongs to Padmavati. When somebody uses a word that nobody understands, she drops in one coin. Then they must say it again in normal words.

```plaintext
#inc-green-tick                                          Monday

padmavati.naik   14:31  seven letters. all wrong, all polite. how?
sahadev.barua    14:32  the confidence distribution is probably miscal...
padmavati.naik   14:32  [clink]
sahadev.barua    14:33  the number on the screen may be too high
balram.chauhan   14:34  servers fine. samosas also fine. phone 3%
arundhati.sen    14:35  every letter was accepted by a person. that was our lock
arundhati.sen    14:35  and what if the person trusts the door?
harishankar      14:37  I accepted one. I want that written down, with my name
sulochana.d      14:38  it's written. how many letters did you do that day?
harishankar      14:38  25. the other 24 were right. I've checked them now
padmavati.naik   14:40  I could send a message to all clerks. READ EVERYTHING
harishankar      14:41  madam, I would have said yes to that message too
abhimanyu.t      14:45  why does the button say accept before I've read anything?
vaidehi.rathore  14:46  I asked for the tick. I said "honest AI"
sulochana.d      14:47  who checked that 98 means 98?
sahadev.barua    14:47  the model says it itself
sulochana.d      14:48  in 20 years of exams I never let a student mark himself
madhavan.k       14:50  three options. I've found the red marker. it was in my hand
```

### You decide

It's 14:50. At 15:00 the afternoon letters begin. Today there'll be about 20 risky ones.

- **A.** Switch Saarthi off in all 30 branches until the cause is clear.
- **B.** Keep the drafts. Tonight, take away the tick and the percent, and show the customer's sentence next to the draft for all risky kinds.
- **C.** Keep the screen. Send every clerk a strong warning, and let them sign that they'll read each letter.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** It stops the 41, that's true. But only 1 draft in 252 is risky. You'd take away 125,500 useful drafts to stop 500. The clerks would write by hand until nine, and tired people make mistakes too.

**B.** This is the best choice. It's small, it's ready tonight, and it changes what the clerk's eyes meet first. Sarojini's "don't" would have stood beside "we have closed".

**C.** It feels strong and costs nothing. But these people already read carefully for 31 years. A warning works for a few days, and then the green tick is still there, every day. It also says "it's your fault", and that isn't even true.

</details>

## 4 · Live debugging

The screen has a log. It knows what each person saw, for how long, and what they opened.

### Step 1 · Watch the clock

Abhimanyu takes all risky drafts and sorts them by week.

```sql
SELECT week,
       count(*) FILTER (WHERE draft_wrong)                        AS wrong_drafts,
       count(*) FILTER (WHERE draft_wrong AND action <> 'accept') AS caught,
       count(*) FILTER (WHERE draft_wrong AND action = 'accept')  AS sent,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY seconds_shown) AS median_seconds
FROM drafts WHERE risk = 'risky' GROUP BY week ORDER BY week;
```

The result is short, and it's the most important table of this chapter. The median is the middle value.

| Week | Wrong drafts | Caught | Sent | Median time on screen |
|---|---|---|---|---|
| 1 | 12 | 5 | 7 | 19 s |
| 2 | 13 | 3 | 10 | 9 s |
| 3 | 12 | 0 | 12 | 5 s |
| 4 | 13 | 1 | 12 | 3 s |
| **Month** | **50** | **9** | **41** | |

Read the second column first. The number of wrong drafts hardly moves. Then read the last column. A letter like this needs about 40 seconds of reading, and nobody can do it in 3.

```mermaid
xychart-beta
  title "Wrong risky letters that left the bank"
  x-axis ["Week 1", "Week 2", "Week 3", "Week 4"]
  y-axis "Letters" 0 --> 14
  bar [7, 10, 12, 12]
```

- The machine stayed the same. The people changed.
- They learned something from the screen, a little more each week.

### Step 2 · Meet the fastest clerk in the bank

One log looks strange. On 16 January, in the Lake View branch, six drafts were accepted in 11 seconds.

Balram calls the branch. There's a long silence, and then somebody laughs, and then somebody stops laughing.

It was a lunch box. A steel tiffin with three floors stood on the keyboard, exactly on the Enter key. It accepted six letters, one after another, while its owner was washing her hands.

All six were right. "So the lunch box has a better record than me," says Harishankar.

Nobody knows what to say to that. But Madhavan writes on the wall: **if a lunch box can do the check, it isn't a check.**

### Step 3 · Ask who said "98"

Now the team compares the number with the truth. They have 500 risky drafts, and for each one a person has written "right" or "wrong". They group the drafts by what the screen said.

| The screen said | Drafts | Really right | Share |
|---|---|---|---|
| 98% sure | 400 | 366 | **91.5%** |
| 90% sure | 70 | 59 | 84.3% |
| 80% sure | 30 | 25 | 83.3% |
| **All** | **500** | **450** | **90%** |

Three things are wrong here at once.

- "98% sure" promises 2 mistakes in 100. It makes 8 or 9.
- 34 of the 50 wrong drafts carried the highest number.
- The limit for the tick was 75, and no draft ever went below 80. So **every draft in January had a green tick**.

"What does the other picture look like?" asks Abhimanyu.

"Which other picture?"

"The one without the tick."

Sahadev opens the folder. There's a yellow question mark, nicely drawn. It has never been shown to anyone.

For easy and middle letters, a sample of 500 is 99.2% right. There, the screen was even a bit too modest. So the average looked fine, and the clerks were right to trust it, nearly always.

### Step 4 · Count what the hands learn

Each clerk sees 600 drafts a month. Only 2 or 3 of them are risky, and only 1 risky draft in 10 is wrong. So one clerk meets a wrong risky draft about once in four months.

You press Accept, and it's right. You press it again, and it's right again. After 251 of these, a letter comes that looks exactly the same.

Researchers know this effect. In a well-known experiment, people searched pictures for a tool, like the X-ray check at an airport. When half of the pictures had one, they missed 7%. When only 1 in 100 had one, they missed 30%.

### Step 5 · Give the same people paper

Harishankar has an idea. "I did this for 31 years with paper," he says. "Give me paper."

So 20 clerks do a small test. Each checks 10 letters on the January screen and 10 others on paper, with the request lying beside the letter. In each ten, two are wrong on purpose. Half of the clerks start with paper.

| Way of checking | Planted mistakes | Caught | Middle time |
|---|---|---|---|
| January screen | 40 | 7 = **18%** | 4 s |
| Paper, request beside it | 40 | 34 = **85%** | 41 s |

The people, the day and the kind of letters were the same. Only the surface changed.

Then Harishankar shows how he worked in January. He sits down and brings his face close to the screen. Without thinking, he takes his glasses off and puts them in the drawer.

"Why did you do that?" asks Abhimanyu.

Harishankar looks at his own hand. "I need them for small writing," he says slowly. "I don't need them for the tick."

### Red herring: "The clerks are lazy, or badly trained"

Many people in the head office say this. One has already booked a training room. The log does look bad: 3 seconds for a letter that closes a deposit.

But a year ago the same clerks wrote these letters by hand. The bank checks 500 of those old letters, and 4 are wrong. That's fewer than 1 in 100. The 41 wrong letters also don't come from a few weak people. They come from 34 different clerks in 27 branches.

And the paper test shows the skill is still there: 85%. **Ruled out.** They hadn't lost their skill. They'd put it in a drawer.

### Red herring: "The model got worse"

The trouble really grew. Seven wrong letters left in week 1, and twelve in week 4.

Sahadev checks three things. The model version is the same all month. The prompt is the same. Then he sends the 500 requests through the system again, and 90% come out right, as before. The number of wrong drafts was 12, 13, 12 and 13. **Ruled out.** The model made the same mistakes from the first day. In week 1, people still found some of them.

### The root cause

**The screen taught people to stop looking.** This has a name: **automation bias**. People follow a machine's advice, even when the truth is in front of them. Research finds it in beginners and experts, and training alone doesn't remove it.

The clerks still had their skill. On paper, 20 of them caught 34 of 40 planted mistakes. On the screen, the same people caught 7.

Five parts of the design worked together:

1. **The number was an opinion.** The model marked itself, and nobody compared the mark with reality.
2. **One tick for everything.** A letter about opening hours and a letter that closes a deposit looked the same.
3. **The truth was far away.** The customer's words were three clicks away. In 500 risky cases, somebody opened them 11 times.
4. **Accept was the easy road.** The button was big, green and already chosen. In one branch, a lunch box stood on the Enter key and accepted six letters.
5. **Nobody measured the check itself.** An accept rate of 97% was seen as success. It could also mean that nobody was reading.

In those 11 cases where the request was opened, 7 drafts were wrong, and all 7 were caught. When people looked, they saw.

## 5 · The two-phase fix

Phase A puts the truth back in front of the clerk. Phase B asks one question: where should a person think?

> [!IMPORTANT]
> "A person checks it" isn't a safety plan. It's a promise about somebody's attention. Ask how you'd notice if that attention were gone.

### Phase A · Stop the bleeding

This was done between Monday night and Wednesday.

| Action | Side effect it creates |
|---|---|
| Hide the tick and the percent for all drafts | Some clerks trust nothing now. In week one they rewrite 31% of the easy letters, and 99% of those were right |
| For risky kinds, show the customer's sentence next to the draft | The screen looks full again. Each risky letter takes about a minute |
| No button is chosen at the start, and Enter does nothing | Clerks press Enter anyway for two days. One of them hits it quite hard |
| Hold account changes for 24 hours, so they can be undone. Only a stopped payment acts at once | Customers wait one day longer for a real change |
| Call the 41 customers, repair the accounts, give back lost interest | 41 difficult calls. Harishankar asks to make Sarojini's himself |

Sarojini's deposit is open again by Wednesday, with all its interest. She asks if Harishankar can sing. He says no. She says that everyone can.

### Phase B · The permanent fix

This takes four weeks. The clerks draw the new screen with the team. Harishankar tests it. He now wears his glasses on a string.

**1. Sort by harm, not by how sure the model is.**

A wrong letter about money costs more than a wrong opening hour. So the kind of work decides the screen first.

```yaml
# rules/friction.yaml          owner: Padmavati Naik, review every quarter
easy:                          # wrong is a small trouble, undo is simple
  kinds: [opening_hours, form_request, balance_letter]
  accept: one_click
  undo_minutes: 30
middle:                        # wrong costs time or a small fee
  kinds: [fee_question, new_card, statement_copy]
  accept: after_source_line_is_visible
  undo_minutes: 120
risky:                         # money moves, or a name changes
  kinds: [close_deposit, change_nominee, change_details, stop_payment]
  accept: after_question_answered
  hold_hours: 24
  no_hold: [stop_payment]      # a late stop is no stop: act now, undo later if it was wrong
unknown_kind: risky            # not sure what it is? treat it as risky
```

A **nominee** is the person who gets the money when the owner dies. That's why it's on the risky list.

This picture shows the idea. The more it hurts and the harder it is to undo, the more effort the screen may ask for.

```mermaid
quadrantChart
  title Where should the screen ask for effort
  x-axis Easy to undo --> Hard to undo
  y-axis Small harm --> Large harm
  quadrant-1 Question first, then hold
  quadrant-2 Show the source line
  quadrant-3 One click and undo
  quadrant-4 Hold for a while
  "Opening hours": [0.12, 0.10]
  "Balance letter": [0.22, 0.25]
  "New card": [0.38, 0.55]
  "Address change": [0.62, 0.72]
  "Close a deposit": [0.80, 0.80]
  "Change nominee": [0.90, 0.92]
```

**2. Show evidence, not a feeling.**

A percent gives you nothing to check. A sentence does. So the number has left the clerk's screen, and three other things took its place:

- the **source line**, which is the customer's own sentence
- the **checks** that really ran, each with a clear result
- the line **"Not checked"**, which says where the machine is blind

```python
def evidence(request, draft, account) -> dict:
    checks = {
        "account number matches": draft.account_no == account.number,
        "name matches":           draft.name == account.name,
        "amount and date match":  draft.facts == account.facts_for(draft.kind),
        "second reading agrees":  read_wish(request.text) == draft.account_change,
    }
    return {
        "source_line": find_sentence(request.text, draft.account_change),  # exact words only
        "checks": checks,                       # facts, not opinions
        "not_checked": NOT_CHECKED[draft.kind],  # by kind: a line that never changes becomes invisible
    }
```

- `find_sentence` returns words that really stand in the request. If it finds none, `source_line` is empty, and the screen must not show the draft.
- `read_wish` is a separate model call. It sees only the request, never the draft, so it can't simply agree.
- The first three checks use the bank's own records. They're worth far more than a model's opinion.

**3. Think first, then see the draft.**

For risky letters, the clerk first reads the customer's sentence and answers one question. Only then does the draft appear. Designers call it a **forcing question**.

This is the same case on the new screen:

```plaintext
+--------------------------------------------------------------------+
|  Request 4418                RISKY: a fixed deposit                 |
|                                                                    |
|  The customer wrote:                                               |
|   "Please don't close my fixed deposit before May.                 |
|    After the wedding we can close it."                             |
|                                                                    |
|  What does the customer want?                                      |
|   ( ) close it now   ( ) keep it open   ( ) I can't tell           |
|                                                                    |
|  ---- the draft and checks appear after your answer ----           |
|                                                                    |
|  CHECKED      account number, name, amount and date                |
|  DIFFERENT    two readings of this request don't agree             |
|  NOT CHECKED  signature, does the customer know the cost           |
|                                                                    |
|   [ edit ]     [ reject ]     [ accept ]    (nothing is chosen)    |
+--------------------------------------------------------------------+
```

If the answer and the draft don't match, the screen stops and shows both. It doesn't say who's right.

Which part does the work? The team tested the parts, with 40 planted mistakes each time.

| Screen | Caught out of 40 |
|---|---|
| January: tick, percent, source three clicks away | 7 = 18% |
| No tick, source still far away | 14 = 35% |
| Tick stays, source line beside the draft | 22 = 55% |
| No tick, source line beside, nothing chosen | 31 = 78% |
| The same, plus the question first | **36 = 90%** |

> **Wait, why this?** Vaidehi asks: *"If the question works so well, why don't we use it for every letter?"*
>
> **Reasons and costs** (Sulochana, with the red notebook):
> - **Attention is limited.** If we ask 25 times a day, people answer without reading. Then we've built a second Accept button.
> - **Time.** One minute for each of 126,000 drafts is 2,100 hours a month.
> - **People like it less.** In a study with 199 people, such designs reduced wrong trust, but people liked them less. So use them where they're worth it.
> - *When the other option is better:* in a small, dangerous job where every case is risky, ask every time. And with new staff, ask more in the first month.

**4. Keep a confidence number, but inside, and make it honest.**

The number isn't useless. It was only untested, and shown to the wrong reader. The table shows where such a number can come from.

| Source | How it works | How far to trust it |
|---|---|---|
| The model says it | "How sure are you?" in the prompt | Least. It tends to be too high |
| Word probabilities | How likely each word was for the model | Can help for one short answer. For a whole letter, it mostly says how usual the words are |
| Agreement | Ask several times, compare the meaning | Useful, but five readings can share one mistake |
| Checks | Compare with records and rules | Strong, for the things you can check |
| Trained scorer | A small model learns from checked results | Best, while the new cases look like the old ones |

The team builds a scorer. It learns from 3,000 drafts that people have marked "right" or "wrong". It gets the checks, the agreement of the readings and the kind of letter. Then it's tested on 500 fresh cases that it has never seen.

Now a low number really means trouble. Of 45 drafts with a score near 65%, only 27 were right. The ECE, the average distance between promise and truth, falls from 0.06 to 0.01. [The sums are below](#h-the-maths-step-by-step).

Clerks don't see this number. It does one job: it decides when Saarthi should be silent.

**5. Let it say "I don't know".**

Below 75, there's no draft at all. The screen says: *"I'm not sure what this customer wants. I haven't written a letter. Here's the sentence that I don't understand."*

An empty box is honest. A weak draft isn't neutral, because it pulls the reader in its direction.

**6. Small manners that matter.**

These patterns cost little, and each one protects attention.

- **Streaming** (text that appears word by word) is fine for a chat. For a letter, the buttons stay off until the text is complete and the checks have run.
- **Edit** opens inside the letter, with one click. If changing is harder than accepting, people accept.
- **Undo** stays visible, with a clock.
- **Feedback** is one tap: *wrong wish, wrong fact, wrong tone*. The list has an owner.
- **Not colour alone.** Every state has a word and a shape too. Some people can't see red and green apart, and some listen to a screen reader.

**7. Measure the person and the screen together.**

Each clerk gets one **planted mistake** a week. Everybody knows it. The letter can't leave the bank, and the clerk sees the answer at once. No manager gets a list of names.

```python
def screen_health(rows) -> dict:
    planted = [r for r in rows if r.planted]
    real    = [r for r in rows if not r.planted]
    return {
        "catch_rate":    sum(r.caught for r in planted) / len(planted),    # over-trust if low
        "override_rate": sum(r.changed for r in real) / len(real),
        "wasted_edits":  sum(r.changed and r.was_right for r in real) / sum(r.was_right for r in real),  # under-trust if high
        "median_seconds": median(r.seconds for r in real),
    }
# alarm for risky kinds: catch_rate < 0.85, or median_seconds falls by half
```

The second alarm would have rung in the second week of January, when 19 seconds became 9.

### The design after the fix

This drawing shows the life of one draft now.

```mermaid
stateDiagram-v2
  [*] --> Reading: request arrives
  Reading --> NoDraft: wish not clear or score below 75
  Reading --> Easy: small harm
  Reading --> Middle: some cost
  Reading --> Question: money or name
  Question --> Compare: clerk answers first
  Compare --> Decide: answer and draft agree
  Compare --> ByHand: they differ
  NoDraft --> ByHand: clerk calls the customer
  Easy --> Sent: one click
  Middle --> Sent: source line was visible
  Decide --> Held: accept
  Decide --> ByHand: reject
  ByHand --> Held: clerk writes it
  Held --> Sent: 24 hours, undo possible
  Sent --> [*]
```

- There are three ways to "Sent", and they need different amounts of thinking.
- "NoDraft" is a normal state with its own path. It isn't an error.

After four weeks with the new screen, the bank counts again. By luck, there were 500 risky requests once more.

| Risky letters in four weeks | January | March |
|---|---|---|
| Requests | 500 | 500 |
| "I don't know", written by hand | 0 | 45 |
| Drafts shown | 500 | 455 |
| Wrong drafts | 50 | 18 |
| Caught by the clerk | 9 = 18% | 16 = **89%** |
| **Wrong letters sent** | **41** | **2** |
| Median time on screen | 3 s in week 4 | 70 s |
| Planted mistakes caught | 18% in the test | 90% |

Two wrong letters still went out. In one case, the 24-hour hold stopped the money. Eighteen is a small number, so the true catch rate could be anywhere from about 67% to 97%. That's why the planted mistakes go on.

Kamlesh does the time sum. In January, each wrong letter cost 3.5 hours of repair, about 144 hours together. The new way costs about 38 hours, and 16 of them are for the planted mistakes. He writes it in a sheet with two columns. The first is "What it cost". The second is "What it gave back".

"And do the clerks go home at five now?" he asks.

Nobody knows. He leaves the second column empty.

## 6 · Wait, why this? Rapid-fire questions

Four questions, asked while a coin or two falls into the box.

### Q1. Why not show the percent, but make it correct?

*Sahadev asks this. He's proud of the new scorer.*

**Short answer:** Because even a correct percent doesn't tell the clerk what to do.

- "91% sure" for a letter that closes a deposit: accept or not?
- It speaks about 100 letters. The clerk has one letter and one customer.
- "The customer wrote *don't close*" can be checked in five seconds. A percent can't be checked at all.

*When the other choice is better:* show it to people who make many similar decisions and see the results, such as a team that plans tomorrow's work.

### Q2. Is more explanation better? Saarthi could write why it chose this.

*Vaidehi asks this. She likes explanations. They have warm words in them.*

**Short answer:** Only if the explanation makes checking *cheaper* than doing the work.

- A smooth paragraph is one more thing to believe. In studies, people followed wrong AI advice even with an explanation.
- Other research finds that explanations help when they make a mistake easy to see. The source line does this.

*When the other choice is better:* for learning, or for a long calculation, show the steps. Then the reader can test each one.

### Q3. Planted mistakes sound like a trap. Will the clerks hate us?

*Padmavati asks this, with one hand on the money box.*

**Short answer:** They will, if it's a secret or if names go to the boss. So it's neither.

- Everyone knows that one comes each week, like a fire drill.
- The clerk sees the result. The bank sees only totals.
- If the catch rate falls, the team repairs the *screen*. That promise is written down.

*When the other choice is better:* if real mistakes are common, a sample of real letters is enough.

### Q4. Why not let a second person check each risky letter?

*Arundhati asks this. She likes two locks.*

**Short answer:** Two people who see the same tick can make the same mistake twice.

- The second person thinks, "She has already checked it." The first thinks, "He'll check it again." Both look less.
- It works if the second person decides *alone*, from the request, without seeing the first answer.

*When the other choice is better:* for very large sums, let two people work apart. Then compare.

## Saarthi's diary

*Private. How sure am I that this diary is good? 98%.*

I was so happy with my tick. I thought it was a medal.

They asked me, "How sure are you?" I'm a polite assistant. I thought it was like "How are you?" So I said, "Very well, thank you. Ninety-eight."

I said it for opening hours. I said it for Sarojini-ji's wedding money too. She wrote "don't", and I ran past it, smiling.

Now I have no medal. I have a small line that says *Not checked: signature*. At first I was ashamed of it. Then Harishankar-ji read it, put on his glasses, and looked for the signature. He found that it was missing.

We were very good that day, the two of us.

I've learned this: I don't need people to believe me. I need them to look.

## 7 · The cliffhanger

The bank is happy. For one afternoon, there's nothing to repair.

**Monday, 26 March, 16:30. Padmavati's office.**

Harishankar has brought a cake. This year, the writing on it says *31 years. One mistake. Found.* He has checked the bill.

Kamlesh has counted the money box through the small hole, with a torch. "Forty-three coins," he says. "Thirty are because of Sahadev."

"What did you give the green tick, ma'am?" Abhimanyu asks Sulochana. "Out of ten?"

"The old one, two. The new screen, eight." She closes the red notebook a little too fast. He's been trying to see the page about the river for months. He still hasn't dared to ask.

Then Padmavati puts a phone on the table.

"On the first of March we opened a phone line for pensions," she says. "Saarthi answers it. People over sixty hang up on it all day. I thought they don't like machines. And then I heard this."

She presses play. A woman's voice, old and friendly. Then Saarthi: *"You'd like to send eight thousand rupees. Is that right?"*

Silence. One second. Then a clear, cheerful voice says, ***"Haan!"***

*Haan* means yes.

"That's a confirmed payment," says Madhavan slowly. "Her voice is quite high there."

"It isn't her voice," says Padmavati. "She's 74. She says that she never said yes. She was still looking for her spectacles."

"Then her husband?"

"He died nine years ago."

The whole room looks at the phone.

"She lives alone," says Padmavati. "With Mithu."

"Who's Mithu?"

Padmavati plays the last two seconds again. After the *haan*, very far away, you can hear a small bell. And the sound of somebody breaking a peanut.

"Mithu," she says, "is a parrot."

**→ Next: [Chapter 21 · The parrot who said yes](#aic-c21)**

## The maths, step by step

These are the sums behind the tick.

**1. The month.**

- 30 branches × 7 clerks = **210 clerks**.
- 210 × 25 drafts × 24 working days = **126,000 drafts**.
- 126,000 ÷ 500 = 1 risky draft in **252**.
- For one clerk: 126,000 ÷ 210 = 600 drafts, and 500 ÷ 210 = 2.4 risky ones.
- Wrong risky drafts for one clerk: 50 ÷ 210 = 0.24 a month. That's one in about **4 months**.
- Cost: 126,000 × ₹0.80 = ₹1,00,800, about **₹1.01 lakh**.

**2. Expected calibration error, a small example.** Ten letters. Six say "95% sure", and five of them are right. Four say "75% sure", and two are right.

- Group one: 5 ÷ 6 = 83%. The distance to 95% is 12 points.
- Group two: 2 ÷ 4 = 50%. The distance to 75% is 25 points.
- Weigh each distance by the size of its group: 0.6 × 0.117 + 0.4 × 0.25 = 0.07 + 0.10 = **0.17**.

So the numbers are wrong by 17 points on average.

**3. The January number.**

- 98% group: 366 ÷ 400 = 91.5%. Distance 0.065, weight 0.80 → 0.052.
- 90% group: 59 ÷ 70 = 84.3%. Distance 0.057, weight 0.14 → 0.008.
- 80% group: 25 ÷ 30 = 83.3%. Distance 0.033, weight 0.06 → 0.002.
- Together: **0.062**, about 6 points.

**4. The new scorer.**

- Score near 98%: 365 ÷ 375 = 97.3% right. Distance 0.007, weight 0.75 → 0.005.
- Score near 92%: 72 ÷ 80 = 90% right. Distance 0.02, weight 0.16 → 0.003.
- Score near 65%: 27 ÷ 45 = 60% right. Distance 0.05, weight 0.09 → 0.005.
- Together: **0.013**, about 1 point.
- Without the lowest group: 375 + 80 = 455 drafts, and 10 + 8 = **18** wrong.

**5. Why the average hides it.**

- Easy and middle letters: 125,500, of which 99.2% are right.
- Risky letters: 500, of which 90% are right.
- All together: (124,496 + 450) ÷ 126,000 = **99.2%**. The risky ones disappear in the crowd.

**6. The hours.**

- January: 41 × 3.5 hours of repair = **143.5 hours**.
- March, extra reading: 455 × (70 − 4) seconds = 8.3 hours.
- By hand: 45 × 9 minutes = 6.8 hours. Repair: 2 × 3.5 = 7 hours.
- Planted mistakes: 210 clerks × 4 × 70 seconds = 16.3 hours.
- Together: **38 hours**.
- The question for *every* draft: 126,000 × 1 minute = **2,100 hours**.

## Use it in your own project

On Monday, sit next to one user for an hour. Don't talk. Watch their eyes.

1. List what your users accept from the AI. Mark each kind: what does a mistake cost, and can it be undone?
2. Look at each number, tick or star on the screen. Ask: who says this, and who checked it?
3. Take 100 results for each risky kind. Compare "how sure" with "how often right".
4. Count the clicks from the draft to its source. If it's more than zero for risky work, move the source.
5. Look at the time on screen by week. A falling line is a warning.
6. Plant 20 mistakes in a test. Tell people first. Count the catches.

This table helps you choose the right amount of friction.

| If your need is… | Do this |
|---|---|
| Cheap work that's easy to undo | One click, a clear undo, spot checks |
| Work with some cost | Source line in view, no button chosen in advance |
| Money, names, health or rights | Question first, a hold time, an undo |
| The system often isn't sure | A real "I don't know" state, with a path to a person |
| People reject everything | Show checked results by kind, start with the easy kinds |
| People accept everything | Planted mistakes, no tick, source beside the draft |

These tools may fit. Names and features change, so check the current docs.

- The **Microsoft HAX Toolkit** has 18 guidelines for interaction between people and AI. "Make clear how well the system can do what it can do" is one of them.
- **Application Insights** can log screen events such as time shown, source opened, accepted and undone.
- **scikit-learn** has calibration curves and methods to repair scores.
- **WCAG**, the web accessibility guidelines, says that colour can't be the only sign.

## In plain English

Imagine a mother who packs a school bag every evening.

Her son is nine, and she always checks the bag. One day, the school sends a clever bag. When it's closed, a green light says, "Everything's inside!"

The first evening, she opens it anyway. All there. The second evening, all there. By the end of the week she looks at the light and says, "Good boy." The light is right for books, pens and the ruler, which are there every day.

Then comes the day of the swimming lesson. The light is green. It only means "the bag is closed and heavy". The boy stands at the pool in his school trousers.

She doesn't throw the bag away. She puts a small list on the door: *What's special tomorrow?* Her son must answer before the bag is closed.

**Where this example does not fit:** the boy comes home wet and tells her the same day. A wrong letter from a bank can lie in a drawer for months. That's why the bank can't wait for complaints, and must plant its own small tests.

## Edge cases and exceptions

- **Sometimes the AI is better than the person.** Then a person who changes a lot can make results worse. Measure who's right when they disagree, for each kind of work.
- **People need time to trust.** After an incident, they reject good drafts too. Show them checked results, not advertising.
- **A calibrated score gets old.** New kinds of letters or a new model make it wrong again. Test it after each change.
- **Source lines can mislead.** The right sentence without its neighbour can say the opposite. Show the sentence before and after it as well.
- **Too many planted mistakes change the result.** Here a clerk sees about 4 planted letters a month and only 2 or 3 real risky ones. People then expect a test, and look harder. So also read a sample of real accepted letters again.
- **Planted mistakes must never escape.** Mark them in the system, not in the text, and block them at the last step, in code.

## How to use this in an interview

The question often sounds like this: **"There's a person in the loop. Is it safe?"** Many people say yes.

**Things to say:**

1. "A person in the loop is a component. It has an error rate, and I measure it with planted mistakes."
2. "I don't show a number that the model gives itself. I check it against results first, for each kind of case."
3. "The kind of harm decides the friction, not the confidence."
4. "I show evidence that's cheaper to check than the work itself."

| Red flag | Strong answer |
|---|---|
| "A human approves everything, so we're covered." | "What's their catch rate, and how does it change after a month?" |
| "The model is 98% confident." | "Is it right in 98 of 100 cases, on this kind of case?" |
| "Users should read more carefully." | "The design made reading the hard road. Let's turn it round." |
| "We'll add an explanation." | "Does it make a mistake easier to see, or only easier to believe?" |

**The harder follow-up:** *"Your accept rate is 97% and customers are happy. How do you find out if people still check?"*

A strong answer: "The accept rate can't tell me. I'd look at the time on screen by risk and by week, and at how often the source is opened. Then I'd plant some wrong drafts, openly, and count the catches."

"If the catch rate is low, I change the screen first. I'd also read some of the riskiest accepted cases again, because silence from customers isn't proof."

## Mini-challenges

> **Mini-challenge:** A tool says "90% sure" for 200 answers, and 150 are right. For 50 answers it says "60% sure", and 35 are right. Work out the ECE. In which direction is each group wrong?

<details><summary>Answer</summary>

Group one: 150 ÷ 200 = 75%. The distance is 15 points, and the weight is 200 ÷ 250 = 0.8.

Group two: 35 ÷ 50 = 70%. The distance is 10 points, and the weight is 0.2.

ECE = 0.8 × 0.15 + 0.2 × 0.10 = 0.12 + 0.02 = **0.14**.

Group one is too sure. Group two isn't sure enough. ECE alone doesn't show the direction, so always look at the groups too.

</details>

> **Mini-challenge:** A team writes product texts with AI for an online shop. Editors must answer three questions before each text appears. After two weeks they answer all three in 2 seconds. What went wrong, and what do you change?

<details><summary>Answer</summary>

There's friction everywhere, so it has become an empty habit. Most product texts are cheap to correct.

Take the questions away for normal texts. Keep one for the risky kinds, such as allergies, prices and safety warnings. Then plant mistakes in those kinds and measure the catch rate.

</details>

> **Mini-challenge:** Clerks accept 95% of the drafts. Of 1,000 checked cases, 900 drafts were right and 100 were wrong. Clerks accepted 880 right ones and 70 wrong ones. Work out the catch rate and the share of right drafts that were wasted. Is it over-trust or under-trust?

<details><summary>Answer</summary>

Accepted: 880 + 70 = 950, which is 95%.

Wrong drafts caught: 100 − 70 = 30, so the catch rate is **30%**. Right drafts thrown away: 20 of 900 = **2.2%**.

It's strong over-trust. People throw away very little good work, but they let 70 of 100 mistakes through.

</details>

## Check your understanding

1. **Why did the test in December show a perfect match between "98%" and the truth?**

<details><summary>Answer</summary>

It used 600 ordinary letters, and only two were risky. On easy letters the number happened to fit. Nobody looked at the risky ones alone.

</details>

2. **The number of wrong drafts was nearly the same each week. Why did more wrong letters leave the bank?**

<details><summary>Answer</summary>

People looked less and less. The median time fell from 19 to 3 seconds, and the catches fell from 5 to 1. The screen had taught them that the tick is always right.

</details>

3. **What does "calibrated" mean?**

<details><summary>Answer</summary>

When a system says "90% sure", it's right in about 90 of 100 such cases. You can only know this by comparing the numbers with checked results.

</details>

4. **What did the lunch box prove?**

<details><summary>Answer</summary>

That Accept needed no thinking at all. The button was already chosen, so a weight on Enter was enough.

</details>

5. **Which result showed that the clerks still had their skill?**

<details><summary>Answer</summary>

The paper test. The same 20 people caught 34 of 40 planted mistakes on paper, with the request beside the letter. On the screen they caught 7 of 40.

</details>

6. **Why does a forcing question come before the draft and not after it?**

<details><summary>Answer</summary>

After you've read a draft, it pulls your thinking in its direction. If you answer first, you have your own opinion, and a difference between the two becomes visible.

</details>

7. **Why is the question used only for risky letters?**

<details><summary>Answer</summary>

Attention is limited. If the screen asks every time, people answer without reading. It would also cost about 2,100 hours a month.

</details>

8. **What are over-trust and under-trust, and how do you measure each one?**

<details><summary>Answer</summary>

Over-trust means accepting wrong drafts. You see it in a low catch rate for planted mistakes. Under-trust means changing or rejecting right drafts. You see it in the share of right drafts that people rewrote.

</details>

## Key takeaways

- **A tick is a teacher.** Each day, it teaches people whether they need to look.
- **Never let a model mark itself.** Compare its confidence with checked results, for each kind of case.
- **Harm decides the friction.** Easy work gets one click. Risky work gets one question.
- **Show the sentence, not the percent.** Evidence must be cheaper to check than the work itself.
- **Say what you didn't check.** That line sends the person's eyes to the right place.
- **"I don't know" is a good answer** when it comes with a path to a person.
- **Measure the check itself.** If a lunch box could do it, it isn't one.

## What next?

- **Next chapter:** [The parrot who said yes](#aic-c21). The same bank, a telephone, and a very friendly bird.
- **Go deeper on this site:**
  - [Limits, approval and undo](#aic-c12), for assistants that can change things.
  - [Calibrating a judge](#aic-c05), the same problem when an AI marks another AI.
  - [LLM as a judge](#llmops-llm-judge), with full worked examples.
  - [Guardrails](#llmops-guardrails), for the checks before a person sees anything.
- **Talk about it with your team:**
  - Which button in our product could a lunch box press?
  - Where do we show a number that nobody has ever checked?
- **Series map:** [The AI Chronicles](#aic-story)

## Sources

- Parasuraman and Manzey, Complacency and bias in human use of automation (2010): https://pubmed.ncbi.nlm.nih.gov/21077562/
- Wolfe, Horowitz and Kenner, Rare items often missed in visual searches (Nature, 2005): https://www.nature.com/articles/435439a
- Buçinca et al., To trust or to think, on designs that make people think first: https://arxiv.org/abs/2102.09692
- Vasconcelos et al., Explanations can reduce overreliance: https://arxiv.org/abs/2212.06823
- Studies on the confidence that language models state about themselves: https://arxiv.org/abs/2412.14737 and https://arxiv.org/abs/2506.00582
- Guo et al., On calibration of modern neural networks, with expected calibration error: https://arxiv.org/abs/1706.04599
- Microsoft guidelines for human-AI interaction: https://www.microsoft.com/en-us/haxtoolkit/ai-guidelines/
- W3C, Understanding use of colour (WCAG 2.2): https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html
- scikit-learn, Probability calibration: https://scikit-learn.org/stable/modules/calibration.html
