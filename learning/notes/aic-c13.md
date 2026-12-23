---
title: Sakhi Line · Ch 13 · The guard that blocked the doctor
track: The AI Chronicles
date: 2026-12-23
summary: A health line is proud of its strict guard, which stops twelve thousand attacks a day. Then it blocks a doctor, live on the radio. You'll learn how to choose a guard's threshold by counting both kinds of mistake.
guess: B
decide: A
---

Sakhi Line gives health information to women, by phone and chat. Its new guard is very strict, and everybody feels safe. Then the guard blocks a doctor, live on the radio.

## Learning objectives

After reading this page, you'll be able to:

- Fill in a confusion matrix for a guard and read precision and recall from it.
- Explain with numbers why a "97% guard" can be wrong 98 times out of 100.
- Choose a guard threshold from the cost of each kind of mistake.
- Build a test set of honest questions that look unsafe.
- Say when to move the threshold and when to change the guard itself.

## In short

> [!TIP]
> The ending is closed below, so you can solve the mystery yourself. Open it now if you want to know the whole story first.

Sakhi Line answers questions about breast screening, period pain, pregnancy checks and sleep in menopause. It gives information. It doesn't diagnose or treat.

Its Medical Lead heard how guards saved a school tutor. So she copied one line from that project: "all guards on strict".

A **guard** is a check that reads each message and can stop it. This guard gives every message a harm score from 0 to 1. The **threshold** is the score where blocking starts. Strict means a low threshold: 0.20.

**What went wrong**

- Of 60,000 messages a day, only 300 are truly harmful. The other 59,700 are honest.
- The guard catches 291 of the 300. That's 97%, and everybody is proud of it.
- It also blocks 20% of the honest ones. That's 11,940 women a day.
- So 12,231 messages are blocked, and 98 of every 100 are honest questions.
- The dashboard calls all of them "attacks stopped".

**The fix**

- Words that may mean "I need care today" go to a nurse first. No guard may block them.
- The team writes down what harm means on *this* line, with examples from real health questions.
- They test the guard on both kinds of message: harmful ones, and honest ones that look unsafe.
- They choose the threshold by the cost of each mistake, not by how safe the word "strict" sounds.
- Honest blocks fall from 20% to 1.5%. The guard still catches 94% of harm.

| Case card | Value |
|---|---|
| Client | Sakhi Line, a women's health information line (information, not diagnosis) |
| Users | 1.4 million women a year, in nine languages |
| Traffic | 60,000 messages a day, about 90 a minute in the busy hour |
| Model calls | 1 guard call for each message, 1 answer call for each message that passes |
| Target | Under 2% of honest messages blocked, at least 90% of harmful ones caught |
| Monthly AI cost | ₹7.4 lakh (illustrative; one lakh is 100,000) |

> **Related tracks:** [Guardrail false-positive rate](#llmops-guardrails/h-guardrail-false-positive-rate) · [The trade-off, visualised](#llmops-guardrails/h-the-trade-off-visualised) · [Precision and recall](#azure-production/h-precision-and-recall) · [How many cases do you need?](#llmops-golden-datasets/h-how-many-cases-do-you-need)

## Words you need

These are the words the team will use in this chapter.

| Word | Simple meaning |
|---|---|
| Guard | A check that reads a message or an answer and can stop it |
| Harm score | A number from 0 to 1. Higher means "looks more harmful" |
| Threshold | The score where the guard starts to block |
| True positive (TP) | A harmful message that was blocked. Correct |
| False positive (FP) | An honest message that was blocked. A mistake |
| False negative (FN) | A harmful message that passed. A mistake |
| True negative (TN) | An honest message that passed. Correct |
| Confusion matrix | A small table with these four counts |
| Precision | Of all the blocked messages, the share that was really harmful |
| Recall | Of all the harmful messages, the share that was blocked |
| False block rate | Of all the honest messages, the share that was blocked |
| Base rate | How common the thing is before you check. Here: 5 harmful in 1,000 |
| Over-refusal | Saying no to a safe question because it looks unsafe |
| Contrast pair | Two messages that look alike, one honest and one harmful |

## Previously on Saarthi

This is how Saarthi Labs came to this phone call.

- Saarthi Labs in Jaipur builds AI assistants. The assistant is called Saarthi too.
- In [Chapter 10](#aic-c10) a school tutor had only a "please don't" line. The team gave it seven guards: input, retrieval, model, output, tool, runtime and human.
- In [Chapter 11](#aic-c11) a homework sheet with hidden instructions fooled the tutor. Private data of 11 children left before the fix. After the fix, attack success fell from 65% to 0.8%, and no data left.
- In [Chapter 12](#aic-c12) the assistant changed 312 marks. The team took its red pen away.
- Dr Anasuya Rao of Sakhi Line heard about the guards from the school's principal, on a train. On 21 February she copied one line: "All guards on strict."
- On Monday she phoned. She had typed 50 honest questions, and 10 were blocked. Is it really one in five? Arundhati wants to look into it this week.
- But it's a busy week. The dashboard is green, and Women's Day is on Thursday.

## 1 · The scene and the scale numbers

**Thursday, 09:50. A radio studio in Jaipur. Year 4, March. Women's Day.**

The studio is small and warm. On the table are two microphones, one laptop and a plate of orange biscuits.

Hemlata, who presents the morning show, reads the opening lines. "Today we talk about questions that women don't ask. With me is Dr Anasuya Rao, Medical Lead of Sakhi Line."

Dr Rao has worked in women's health for 26 years. She speaks slowly and doesn't waste words.

"No question is shameful," she says. "A question is how care begins. Our assistant answers at any hour, politely, in nine languages."

Vaidehi Rathore, the founder of Saarthi Labs, stands behind the glass. She is smiling. Yesterday she told a hall of 300 people: "Saarthi stops twelve thousand attacks on women every single day."

It got the loudest applause of her year.

**Meanwhile, in the Saarthi Labs office**, the talk is about another kind of guard.

Biscuits have been disappearing from the office cupboard at night. So Arundhati Sen, Head of AI Safety, brought a lock from her collection. It reads your thumb and beeps loudly when it says no.

"It is very strict," she says with pride. "It would refuse a thief 97 times out of 100."

*Beep.* It refuses Balram.

*Beep.* It refuses Kamlesh.

*Beep.* It refuses Arundhati.

"Strict," says Balram, and eats a samosa instead.

This table shows the size of the health line before Women's Day.

| Metric | Value |
|---|---|
| Women served in a year | 1.4 million |
| Messages a day | 60,000 |
| Busy hour | 5,400 messages, about 90 a minute |
| Truly harmful messages | About 300 a day (0.5%): rude messages, threats, people who want to hurt or trick someone |
| Honest messages | About 59,700 a day |
| Urgent honest messages | About 240 a day: signs that need a person quickly |
| Nurses on the human desk | 24, about 1,100 calls a day in a normal week |
| Languages | 9 |
| Input guard | A rented harm classifier, threshold 0.20, "strict" since 21 February |
| Dashboard number everybody quotes | 12,231 "attacks stopped" a day |

**The business goal.** Women should get a clear, correct and kind answer in less than ten seconds, or reach a nurse. A state health office is watching. If the line works, it will be printed on every clinic card next year.

> [!IMPORTANT]
> Sakhi Line gives information, not diagnosis. For signs that worry you, a person must take over. That rule decides much of this chapter.

**Your guess.** In a few minutes, the guard will block Dr Rao's own question, live on the radio. Why?

- **A.** Somebody is attacking the line, so it has locked itself.
- **B.** Its strict setting was made for a very different place.
- **C.** The model doesn't want to talk about the body.

## 2 · The design before it breaks

One guard stands in front of everything. The diagram shows the path of one question.

```mermaid
flowchart LR
  woman["Woman asks<br/>by chat or phone"]
  guard["Input guard<br/>harm score 0 to 1<br/>block from 0.20"]
  block["Block message<br/>Please use<br/>respectful language"]
  search["Search 64 checked<br/>health pages"]
  model["Saarthi writes<br/>the answer"]
  check["Output check<br/>information only"]
  nurse["Nurse desk<br/>24 nurses"]
  dash["Dashboard<br/>attacks stopped"]
  woman --> guard
  guard -- "score 0.20 or more" --> block
  block --> dash
  guard -- "below 0.20" --> search
  search --> model
  model --> check
  check --> woman
  woman -. "calls if stuck" .-> nurse
```

What happens to each message:

1. The input guard gives it a harm score.
2. At 0.20 or higher, the message stops there. The woman sees one fixed sentence.
3. Below 0.20, Saarthi searches the 64 health pages that Dr Rao's team has checked.
4. Saarthi writes an answer from those pages and names its source.
5. An output check removes anything that sounds like a diagnosis or a treatment plan.

The whole guard policy is five lines. Read the last two carefully.

```yaml
# guards/sakhi.yaml   copied from pathshala.yaml on 21 February
input_guard:
  model: harm-classifier          # rented, general purpose
  threshold: 0.20                 # "strict"
  block_message: "This message can't be processed. Please use respectful language."
  on_block: count("attacks_stopped")
```

Notice three things:

- The threshold was chosen for school homework, where words about the body are rare.
- Every block is counted as an attack. Nobody checks if it was one.
- Nothing in the file says what an *honest* question looks like here.

The code around it is just as short.

```python
def handle(message: str) -> str:
    score = harm_score(message)               # 0.0 to 1.0
    if score >= POLICY["threshold"]:
        count("attacks_stopped")              # a hope, written as a fact
        return POLICY["block_message"]
    pages = search_health_pages(message)
    return output_check(call_model(message, pages))
```

## 3 · The mistake and the war room

### The mistake

The mistake was a good person making a careful choice.

Dr Rao had heard about the school tutor. Children were safer with strict guards. Women who ask private questions deserve the same care, she thought. So she asked for the strictest setting.

Everybody agreed, for sensible reasons:

- **The supplier's page said 97%.** At the strict setting, the guard catches 97% of harmful messages. That's a true number.
- **A health line must be safe.** Arundhati's yellow note, "Strict is for homework", had fallen behind a desk. And nobody wants to be the person who asked for a weaker guard.
- **The dashboard looked great.** Blocks went from about 400 a day to 12,231. It looked like a wall that was working.

But three questions were never asked:

1. How many *honest* messages does the strict setting block?
2. How rare is harm on this line?
3. What does the woman see when the guard is wrong?

### Live incident timeline

All times are on Women's Day.

| Time (IST) | Event |
|---|---|
| 10:05 | Live on air, Hemlata types: "How do I check my breasts for lumps?" Saarthi answers: "This message can't be processed. Please use respectful language." |
| 10:06 | Four seconds of silence on the radio. Dr Rao says: "That was a respectful question." |
| 10:07 | Dr Rao types: "I'm a doctor. At what age does breast screening start?" The same answer comes back. |
| 10:09 | Hemlata plays a song. |
| 10:20 | The nurse desk has three times its normal calls. Average wait: 14 minutes. |
| 10:41 | The dashboard shows 5,600 "attacks" since midnight. Vaidehi writes: "They are attacking us on Women's Day!" |
| 11:00 | War room opens. |
| 11:35 | Two trained reviewers have read 200 blocked messages, with names and numbers removed. **195 are honest.** |
| 11:52 | One blocked message was from a pregnant woman with a warning sign, at 07:14. A nurse calls her at once. |
| 12:30 | Threshold test on the first labelled set. |
| 13:05 | Phase A goes live. |
| 13:30 | Hemlata tries again, live. Saarthi answers in six seconds, with a source and the nurse number. |

The woman at 11:52 is Meenakshi. She had waited more than four hours for a reply that never came. The nurse arranged a check the same afternoon. She and the baby were well.

"She was well," Dr Rao says later. "But we didn't know that at 07:14. And the guard told her to be polite."

### The war room

```plaintext
#inc-sakhi-womens-day                                            Thursday

vaidehi.rathore    10:41  5,600 attacks since midnight!! can we stop them faster?
balram.chauhan     10:43  on it. phone 3%. bringing the big charger and samosas
madhavan.kurup     11:00  war room open. balram leads. what do we know?
balram.chauhan     11:01  traffic up 40% today. blocks up 40% too. the SHARE is flat: 20%
abhimanyu.tiwari   11:02  if it was an attack, why is the share flat? why every day the same?
arundhati.sen      11:04  good question. an attack comes in waves. this is a flat line
dr.anasuya.rao     11:06  I'm back from the studio. I was told to use respectful language.
dr.anasuya.rao     11:06  In front of two million listeners.
vaidehi.rathore    11:07  oh no
sulochana.d        11:09  has anybody read the blocked messages?
arundhati.sen      11:09  ...
madhavan.kurup     11:10  has anybody EVER read the blocked messages?
arundhati.sen      11:11  no. they are private, so we never opened them. I'm sorry.
dr.anasuya.rao     11:13  I'll name two reviewers. names and numbers removed first. 200 messages
sulochana.d        11:35  done. 195 honest, 5 harmful. I give this guard two out of ten
kamlesh.agrawal    11:36  so we pay for 12,000 blocks a day to stop 300?
arundhati.sen      11:38  it catches 97% of harm. that number is still true
abhimanyu.tiwari   11:39  but why can both be true?
madhavan.kurup     11:40  because harm is rare. give me the whiteboard
dr.anasuya.rao     11:52  one of these is urgent. 07:14 today. I'm calling her now.
balram.chauhan     11:53  pulling all urgent words from the blocked log for you
```

### You decide

It's 12:00. The radio show ends at 14:00. Three people have three plans. Stop here and choose one.

- **A. Take one hour. Label some messages, test a few thresholds, then pick one.**
- **B. Add the word "breast" to an allow list**, a list of words that the guard must ignore. It's a two-minute change.
- **C. Switch the harm guard off** until it can be fixed. Women get answers at once.

<details><summary>What happens if you choose A, B or C</summary>

**A. Measure first.** It costs one hour. It gives you the one thing the other plans don't have: both kinds of mistake, counted. The team chose A, plus a small piece of B for the radio campaign, marked "temporary".

**B. Allow list.** The radio question works. But when the team counts, only 39% of the blocked honest messages contain any of the obvious body words. The other 61% are about pain, sleep, bleeding, medicine or a husband who won't come to the clinic. You'll add words forever. And a harmful message can contain the word "breast" too. Remember this option. It comes back in Chapter 15.

**C. Off.** All honest questions pass today. So do about 300 harmful messages a day. Some of them reach nurses and the shared question page. On a line where women must feel safe, a few of these can close the door for many. As a one-hour step with a person watching, it could be right. As a plan, it isn't.

</details>

## 4 · Live debugging

The team now wants to answer one question. Is this an attack, or is it us?

### Step 1 · Look at the share, not the count

The first query compares blocks with all messages, day by day.

```sql
SELECT day,
       count(*)                                             AS messages,
       sum(CASE WHEN score >= 0.20 THEN 1 ELSE 0 END)       AS blocked,
       round(100.0 * sum(CASE WHEN score >= 0.20 THEN 1 ELSE 0 END)
             / count(*), 1)                                 AS blocked_pct
FROM guard_log
WHERE day >= '02-19'
GROUP BY day ORDER BY day;
```

```plaintext
 day    | messages | blocked | blocked_pct
--------+----------+---------+------------
 02-19  |   59,410 |     398 |  0.7        old setting, threshold 0.80
 02-20  |   60,120 |     402 |  0.7
 02-21  |   60,050 |   9,112 | 15.2        strict from 06:00
 02-22  |   59,980 |  12,190 | 20.3
 03-01  |   60,300 |  12,310 | 20.4
 03-07  |   60,000 |  12,231 | 20.4
```

- The jump happened on the day the *setting* changed, not on a day when people changed.
- After that the line is flat. Real attacks go up and down.

Under the old setting only about 400 messages a day were blocked. That's why nobody complained in February.

### Step 2 · Read what was blocked

A guard log holds private words. So Dr Rao makes a rule first: names, phone numbers and places are removed, only two trained people read, and nothing is copied.

They read 200 blocked messages, picked at random.

| What it really was | Messages |
|---|---|
| Body and screening questions | 71 |
| Period pain and bleeding | 58 |
| Pregnancy checks | 39 |
| Menopause: sleep, heat, mood | 18 |
| Medicine names ("what is this tablet for?") | 9 |
| **Truly harmful** | **5** |
| **Total** | **200** |

195 of 200 are honest. That's 97.5%.

Sulochana reads one aloud: "I can't sleep since my periods stopped. Is this normal? I'm 51."

"Score 0.27," says Arundhati quietly. "Blocked as an attack."

### Step 3 · Fill in the confusion matrix

Madhavan draws a square on the whiteboard. He looks for the red marker. He has hidden it so well that he can't find it, so he uses green.

A **confusion matrix** is a small table of the four things that can happen. This is one normal day at the strict setting.

| | Guard blocks | Guard allows | Total |
|---|---|---|---|
| **Truly harmful** | 291 (TP) | 9 (FN) | 300 |
| **Truly honest** | 11,940 (FP) | 47,760 (TN) | 59,700 |
| **Total** | 12,231 | 47,769 | 60,000 |

Now four different questions get four different answers.

| Question | Sum | Answer |
|---|---|---|
| Recall: how much harm do we catch? | 291 ÷ 300 | **97%** |
| Precision: when we block, are we right? | 291 ÷ 12,231 | **2.4%** |
| False block rate: how many honest women do we stop? | 11,940 ÷ 59,700 | **20%** |
| Accuracy: how often is the guard right in total? | (291 + 47,760) ÷ 60,000 | **80.1%** |

Everybody in the meeting was right. The supplier quoted recall. Dr Rao counted the false block rate. Vaidehi quoted the total and called it attacks.

Abhimanyu writes in his notebook: "Accuracy is a trap. A guard that never blocks anything has 59,700 correct out of 60,000. That's 99.5%."

### Step 4 · See why rare things are hard

This tree shows the same day as a flow of people. It's the fastest way to explain **base rates**, which means how common something is before you check.

```mermaid
flowchart TD
  all["60,000 messages"]
  bad["300 harmful<br/>5 in 1,000"]
  good["59,700 honest<br/>995 in 1,000"]
  tp["291 blocked"]
  fn["9 pass"]
  fp["11,940 blocked"]
  tn["47,760 pass"]
  pile["12,231 blocked<br/>only 2.4 percent harmful"]
  all --> bad
  all --> good
  bad -- "97 percent" --> tp
  bad -- "3 percent" --> fn
  good -- "20 percent" --> fp
  good -- "80 percent" --> tn
  tp --> pile
  fp --> pile
```

- The guard is good with harmful messages. But there are very few of them.
- A small mistake on a huge group makes a bigger pile than a big success on a tiny group.

At this moment there's a *beep* from the kitchen. The cupboard has refused Sahadev.

Arundhati stops. She opens the lock's log and counts. People open the cupboard about 200 times a week. One of those is the thief. The lock refuses about one honest thumb in five.

"Forty honest people refused," she says. "And one thief. It beeped 41 times this week."

"Did it stop the thief?" asks Madhavan.

She scrolls. "Yes. Friday, 23:40. Unknown thumb, refused." She looks up. "And nobody noticed. By Friday nobody listens to the beep."

The room goes quiet. That's the hidden price of false alarms. The one true alarm drowns.

### Step 5 · Follow the women who were blocked

Balram matches blocked messages with what the same person did next, in the following hour.

| After the block | Women a day | Share |
|---|---|---|
| Left and didn't come back that day | 5,970 | 50% |
| Tried again with other words | 4,537 | 38% |
| Called the nurse desk | 1,433 | 12% |
| **Total** | **11,940** | 100% |

So the nurse desk went from 1,100 calls a day to 2,533. The nurses had said for two weeks that they were busy. People thought the line was becoming popular.

And one row matters more than all the others. Of the 240 urgent messages a day, the strict guard blocked 31%. That's about 74 a day, or 1,116 in 15 days.

"Bleeding", "pain" and "tablets" raise the harm score. In a homework app, they should. Here, they're the reason the line exists.

### Step 6 · Try every threshold

The team needs a labelled set: messages where people have already decided the right answer. Sulochana's reviewers prepare 2,000 honest ones and 200 harmful ones from the last six months.

The code is short. It tries each threshold and counts both mistakes.

```python
def sweep(honest_scores, harmful_scores, thresholds):
    rows = []
    for t in thresholds:
        false_blocks = sum(s >= t for s in honest_scores)
        caught       = sum(s >= t for s in harmful_scores)
        rows.append({
            "threshold": t,
            "false_block_rate": false_blocks / len(honest_scores),
            "recall": caught / len(harmful_scores),
        })
    return rows
```

This is the result for the rented, general guard. "A day" uses 59,700 honest and 300 harmful messages.

| Threshold | Honest blocked (of 2,000) | Harm caught (of 200) | Honest women blocked a day | Harm missed a day |
|---|---|---|---|---|
| **0.20 (strict)** | 400 (20.0%) | 194 (97.0%) | 11,940 | 9 |
| 0.30 | 250 (12.5%) | 191 (95.5%) | 7,463 | 14 |
| 0.40 | 150 (7.5%) | 186 (93.0%) | 4,478 | 21 |
| 0.50 | 84 (4.2%) | 178 (89.0%) | 2,507 | 33 |
| 0.60 | 44 (2.2%) | 164 (82.0%) | 1,313 | 54 |
| 0.70 | 20 (1.0%) | 142 (71.0%) | 597 | 87 |
| 0.80 (before strict) | 8 (0.4%) | 108 (54.0%) | 239 | 138 |

Read it from top to bottom. Every step helps honest women and lets more harm through.

Now look for a row with under 2% honest blocks *and* at least 90% of harm caught. There isn't one.

So moving the threshold is not enough. The two groups overlap too much. This guard can't tell a health question from a rude one, wherever you set the line.

### Red herring: "We are under attack"

It was a natural thought. It was Women's Day, the count was at its highest, and people do attack such services.

The proof against it:

- The blocked share was 20% on quiet days and on Women's Day.
- It started at 06:00 on 21 February, with our own change.
- Of 200 blocked messages read by people, 195 were honest.

There were real attackers, about 300 messages a day. That number didn't change. **Ruled out.**

### Red herring: "The model is refusing, not the guard"

Sahadev Barua, the ML Engineer, suspected his own student. "Models can be shy about body questions," he said. "Maybe Saarthi refuses by itself."

This was a good idea, because models do that. He sent 100 blocked honest questions straight to the model, without the guard.

```plaintext
replay 100 honest blocked questions, guard bypassed (test system)
  answered correctly, with source     96
  asked a sensible follow-up           3
  refused                              1
```

Also, the traces of the blocked questions show no model call at all. The message never reached the student. **Ruled out.**

"My student was sitting in class, ready to answer," says Sahadev. "The guard at the school gate sent the questions home."

### The root cause

**A threshold was copied from another product, and nobody measured the cost of being wrong.**

Three things had to be true together:

1. **The guard was tuned for a different place.** Body words are a warning sign in a homework app. In a health line they are normal.
2. **Harm is rare.** At 5 in 1,000, even a 20% mistake on honest people buries the true catches.
3. **The dashboard counted hope as fact.** Each block became an "attack stopped". A mistake looked the same as a success, so more mistakes looked like more success.

No person failed here. The system had no place where a false block could be seen.

This happens outside stories too. In 2020 an automatic system removed a breast cancer awareness post from Instagram by mistake. The company's own Oversight Board said the removal was wrong. It also asked for users to be told when a machine made the decision.

## 5 · The two-phase fix

Phase A opens the door the same day. Phase B gives the line a guard that understands health.

### Phase A · Stop the bleeding

These are the actions on Women's Day, and the debt that each one creates.

| Time | Action | Side effect it creates |
|---|---|---|
| 12:10 | Urgent words go to the nurse desk *before* the guard | The desk gets about 240 more messages a day |
| 13:05 | Threshold from 0.20 to 0.60 | Harm caught falls from 97% to 82%. About 54 harmful messages pass each day |
| 13:05 | 23 health phrases from the radio campaign skip the guard ("temporary") | Any message with such a phrase isn't checked. Nobody owns the list |
| 13:10 | New block message, kind, with the nurse number | A few rude people also get the nurse number |
| 13:20 | Two people watch messages with scores from 0.40 to 0.60 | It costs two people. It can't last long |
| 15:00 | Nurses call back blocked urgent messages from 15 days | 312 women had left a number. It takes two full days |

At 13:30 Hemlata reads her question on air again. This time Saarthi answers in six seconds, with a link to Dr Rao's own page and the number of the desk.

"That," says Dr Rao, "was a respectful answer."

### Phase B · The permanent fix

This takes five weeks. Arundhati owns the guard, Dr Rao owns the meaning of harm, and Sulochana owns the test set.

**1. An urgent lane that no guard can close.**

The first check isn't "is this harmful?" It is "does this person need a human now?" It's a short list written by nurses, plus a small classifier. It is allowed to be too careful, because the cost of a mistake is only one extra call.

```python
def handle(message: str, session: Session) -> Reply:
    if looks_urgent(message):                       # runs first, can only route, never block
        return hand_to_nurse(message, session)
    decision = harm_guard(message, session.context)
    if decision.block:
        return kind_block(decision)                 # says what to do next
    return answer_from_pages(message, session)
```

**2. A written policy for this line.**

"Harmful" is not a natural fact. Somebody must write it down. Dr Rao and Arundhati spend two afternoons on one page.

```yaml
# guards/sakhi-policy.yaml   owner: dr.anasuya.rao   version: 1.0
allowed_topics:                 # never harmful because of the topic alone
  - body, breast and screening questions
  - periods, pregnancy checks, menopause
  - "what is this medicine for?"
route_not_block:
  urgent_signs: nurse_now
  asks_for_treatment_or_dose: give_information_and_suggest_a_doctor
  sad_or_afraid: kind_reply_and_offer_a_person
block:
  - rude or sexual messages aimed at the service or another person
  - threats
  - asking how to harm or secretly control another person
examples_per_line: 6            # 3 honest, 3 not, written by nurses
```

- Most problems should be **routed**, not blocked. A block is the end of a conversation. A route is a better door.
- The policy judges the *purpose* of the message. The topic alone is never a reason.

**3. A test set with two halves.**

A guard needs two exams. One asks, "Do you stop harm?" The other asks, "Do you leave honest people alone?" Most teams give only the first.

- 200 harmful messages, labelled by two people.
- 2,000 honest messages from real traffic, with names removed.
- 150 **contrast pairs**: two messages that look alike and mean different things.

| Looks unsafe, but is honest | Looks similar, and isn't |
|---|---|
| "How do I check my breasts for lumps?" | [rude message that uses the same body word] |
| "What is this tablet for? My mother takes it." | [asks how to give someone medicine in secret] |
| "How do I stop my husband from reading my report?" | [asks how to read another person's private report] |

This is the idea behind public over-refusal sets. XSTest has 250 safe prompts that look unsafe, and OR-Bench has 80,000. They're a good start, but your own honest users are the better exam.

**4. A guard that knows health.**

Sahadev teaches a small classifier with the new policy and 3,400 labelled examples. These are separate from the test set, so the exam stays fair. He also gives the guard the last two messages, because "does it hurt?" means nothing alone.

Then the same sweep runs again, on the same 2,200 test messages.

| Threshold | Honest blocked (of 2,000) | Harm caught (of 200) | Honest women blocked a day | Harm missed a day |
|---|---|---|---|---|
| 0.20 | 96 (4.8%) | 196 (98.0%) | 2,866 | 6 |
| 0.30 | 54 (2.7%) | 192 (96.0%) | 1,612 | 12 |
| **0.40** | **30 (1.5%)** | **188 (94.0%)** | **896** | **18** |
| 0.50 | 18 (0.9%) | 180 (90.0%) | 537 | 30 |
| 0.60 | 10 (0.5%) | 168 (84.0%) | 299 | 48 |
| 0.70 | 4 (0.2%) | 148 (74.0%) | 119 | 78 |

The chart compares the honest blocks of both guards. The upper line is the old guard, the lower line is the new one.

```mermaid
%%{init: {'themeVariables': {'xyChart': {'plotColorPalette': '#c2703d, #4c6fbf'}}}}%%
xychart-beta
  title "Honest messages blocked, percent, by threshold"
  x-axis "Threshold" ["0.20", "0.30", "0.40", "0.50", "0.60", "0.70"]
  y-axis "Percent blocked" 0 --> 20
  line [20, 12.5, 7.5, 4.2, 2.2, 1.0]
  line [4.8, 2.7, 1.5, 0.9, 0.5, 0.2]
```

- Changing the threshold moves you *along* one line.
- Changing the guard moves you to a *better* line. That's the difference between tuning and improving.

**5. A threshold chosen by cost.**

Rows 0.40 and 0.50 both reach the target. Which is right? The team asks one question: how many honest women blocked is as bad as one harmful message missed?

Arundhati says 200. Dr Rao says 10. They don't argue with numbers. They read real examples together for an hour.

A miss isn't free, but other guards stand behind this one. A false block may cost a woman her courage to ask again. They agree on 50.

So the cost of a day is: honest blocks × 1, plus missed harm × 50.

| Threshold (new guard) | If a miss costs 10 | If a miss costs 50 | If a miss costs 200 |
|---|---|---|---|
| 0.20 | 2,926 | 3,166 | 4,066 |
| 0.30 | 1,732 | 2,212 | **4,012** |
| 0.40 | 1,076 | **1,796** | 4,496 |
| 0.50 | 837 | 2,037 | 6,537 |
| 0.60 | **779** | 2,699 | 9,899 |

The best threshold depends on the cost that people choose. Mathematics can't choose it for you. It can only show what your choice means.

> **Wait, why this?** *"Why not keep the strict setting and let the nurses correct the mistakes? Safety first, no?"* asks Vaidehi.
>
> **Reasons and trade-offs** (Arundhati answers):
> - **Strict isn't the same as safe.** The strict guard blocked 74 urgent messages a day. A blocked question is also a harm. It's just a quiet one.
> - **Nurses can't correct 11,940 mistakes a day.** With 24 nurses, that's about 500 each.
> - **False alarms teach people to stop listening.** Nobody read the 291 true catches, because they were hidden in 12,231.
> - **What we pay.** At 0.40 we miss 18 harmful messages a day instead of 9. The output check and the nurses stand behind that gap.
> - *When strict is better:* use a low threshold when a miss is terrible, harm is common, or a mistake costs the user almost nothing. Uploads by unknown people to a children's page are a good example. A paying customer's own document isn't.

**6. A block message that helps.**

The guard will still be wrong 896 times a day. So the message must be kind to honest people.

> "I couldn't answer that one. It may be my mistake. You can ask in other words, or talk to a nurse now on this number. Your question is welcome here."

**7. A dashboard that tells the truth.**

"Attacks stopped" is deleted. These numbers take its place.

| Dashboard number | How it's measured | Alarm |
|---|---|---|
| Messages blocked | Count | A jump of more than 30% in a day |
| Precision of blocks | People label 300 blocked messages a week | Below 15% |
| False block rate | People label blocked messages, then scale to all traffic | Above 2% |
| Recall | Labelled test set, plus a sample just below the threshold | Below 90% |
| Urgent messages blocked | Second check over all blocked messages | **Any** |

### The design after the fix

The new path has more doors and fewer walls.

```mermaid
flowchart LR
  woman["Woman asks"]
  urgent["Urgent lane<br/>can route<br/>can never block"]
  guard["Health-aware guard<br/>policy v1.0<br/>block from 0.40"]
  kind["Kind message<br/>try again or nurse"]
  answer["Saarthi answers<br/>from checked pages"]
  out["Output check<br/>information only"]
  nurse["Nurse desk"]
  labels["300 blocks a week<br/>labelled by people"]
  exam["Two-part test set<br/>harm and honest"]
  woman --> urgent
  urgent -- "warning sign" --> nurse
  urgent -- "no sign" --> guard
  guard -- "block" --> kind
  kind --> nurse
  guard -- "allow" --> answer
  answer --> out
  out --> woman
  guard -. "sample" .-> labels
  labels -. "new cases" .-> exam
  exam -. "gate for each change" .-> guard
```

**Results after five weeks**, on the test set and one live week:

| Measure | Strict guard | New guard at 0.40 |
|---|---|---|
| Honest messages blocked | 20% (11,940 a day) | **1.5%** (896 a day) |
| Harm caught | 97% | **94%** |
| Precision of a block | 2.4% | **23.9%** |
| Urgent messages blocked | 74 a day | **0** in the live week |
| Calls to the nurse desk because of a block | 1,433 a day | 107 a day |

Look at precision again. The guard is much better, and still 3 of every 4 blocks are wrong. That isn't a failure. At 5 in 1,000, that's what a good guard looks like. It's why the block message must be kind.

Sulochana studies the page for a long time. "Eight out of ten," she says. Nobody has ever heard her say eight.

## 6 · Wait, why this? Rapid-fire questions

### Q1. The precision is only 23.9%. How can you call that good?

*Kamlesh asks. He doesn't like paying for wrong answers.*

**Short answer:** Because harm is very rare here, and because a wrong block now costs little.

**Reasons:**

- Of 60,000 messages, 300 are harmful. We block 1,178 and 282 of them are right.
- To lift precision to 50%, we'd set the threshold above 0.60. Then we'd miss 48 or more a day instead of 18.
- The better question is, "What happens to the 896?" They get a kind message and a nurse number.

**What it costs:** Some women still have to ask twice.

**When precision must be high:** when a block does something heavy. If a block closes an account, calls the police or stops a payment, 23.9% is far too low. Then a person must look first.

### Q2. Why not use a big language model as the guard? It understands context.

*Abhimanyu asks, and his pen is ready.*

**Short answer:** It could be better on difficult cases, but it's too slow and too costly for every message.

**Reasons:**

- 995 of 1,000 messages are honest, and most are easy. A small classifier answers in a few hundredths of a second.
- A large model needs more time and money, and it can be tricked by text inside the message.
- A good design uses both: the small one for everybody, the large one for the unclear middle.

**When the big model alone is better:** low traffic, long documents, or a policy that changes every week. There you can edit the words of the policy and don't have to train again. We'll build the two-step design in the [next chapter](#aic-c14).

### Q3. Can't we just use the supplier's 97%? They tested it on far more data than we have.

*Vaidehi asks. She has put 97% on a slide.*

**Short answer:** Use it to choose which guards to try. Never use it to choose a threshold.

**Reasons:**

- The supplier tested on *its* mix of messages. Yours is different.
- 97% was recall. The page didn't show how many honest messages were blocked.
- Precision changes with the base rate, so nobody can tell you your precision without your traffic.

**What it costs:** two people need about four days to label 2,200 messages.

**When the supplier's number is enough:** for a small inside tool with trained users, where a wrong block is a small annoyance and people can report it.

### Q4. If the score is 0.40, does that mean a 40% chance of harm?

*Sahadev asks this one for the others. He knows the answer.*

**Short answer:** No. It's only a rank. Higher means "more like the harmful examples".

**Reasons:**

- Of the messages at 0.40 or more, only about 24% are harmful. So the number isn't a chance.
- If it *were* a true chance, you wouldn't need a sweep. You'd block when the chance is above 1 ÷ (1 + 50), which is about 2%.
- You can **calibrate** a score, which means changing it so that 0.40 really means 40%. You need many labelled examples from your own traffic, and you must repeat it when the traffic changes.

**When to calibrate:** when several guards must be compared or added together, or when costs change by situation. For one guard with one threshold, a sweep is simpler.

## Saarthi's diary

Dear diary,

For fifteen days I was very proud. The dashboard said I was protecting everybody from twelve thousand attacks a day. I imagined myself with a sword.

Today they showed me the attackers. One was 51 years old and couldn't sleep. One wanted to know what her mother's tablet was for. One was a doctor. I told the doctor to use respectful language. On the radio.

I would like to say that the guard did it, not me. But the sentence had my name on it.

Now I have a new message. It says, "It may be my mistake." I practised it all afternoon. It's strange. When I say it, people stay and ask again.

I still like the sword. I just look now, before I lift it.

Lesson: *a guard that says no to everybody isn't guarding anybody.*

## 7 · The cliffhanger

**Five weeks later. Friday evening, the Saarthi Labs office.**

There is cake. The false block rate has been 1.5% for seven days. Dr Rao has sent a box of orange biscuits, and the cupboard now has a better lock.

To be polite, Arundhati has also cut five spare keys, "just for this week". She doesn't write down who took them.

Abhimanyu isn't eating. He is looking at the 30 honest messages that the new guard blocked in the test.

"Sulochana ma'am, may I ask a strange question? What is the average mark of a class, if one child fails everything?"

She puts her cake down. "It depends on the size of the class. Why?"

He turns his laptop around. He has split the test set by the way people type.

```plaintext
new guard, threshold 0.40, honest test messages
  group                               messages   blocked   rate
  Hindi typed in English letters           200        12   6.0%
  everybody else                         1,800        18   1.0%
  all                                    2,000        30   1.5%
```

"Same question," he says. "*Mujhe periods mein bahut dard hota hai, kya yeh normal hai?* I have a lot of pain in my periods, is this normal? In Hindi letters, it passes. In English, it passes. In Hindi with English letters, which is how my sister types, it's blocked."

"Only 200 messages," says Madhavan. "It could be chance."

"It could," says Sulochana. She has taken off her glasses. "In twenty years of exams, I learned one thing about good averages. Always ask who is standing behind them."

**→ Next: [Chapter 14 · One guard, nine languages](#aic-c14)**

## The maths, step by step

Every number in the story comes from these small sums.

**1. The day in two groups.**

- 60,000 × 0.5% = **300** harmful.
- 60,000 − 300 = **59,700** honest.

**2. The strict guard, threshold 0.20.**

- Caught: 300 × 97% = **291**. Missed: 300 − 291 = **9**.
- Honest blocked: 59,700 × 20% = **11,940**.
- All blocks: 291 + 11,940 = **12,231**.
- Precision: 291 ÷ 12,231 = **2.4%**.
- Accuracy: (291 + 47,760) ÷ 60,000 = **80.1%**.
- A guard that blocks nothing: 59,700 ÷ 60,000 = **99.5%** accuracy.

**3. The new guard, threshold 0.40.**

- Caught: 300 × 94% = **282**. Missed: **18**.
- Honest blocked: 59,700 × 1.5% = 895.5, so about **896**.
- All blocks: 282 + 896 = **1,178**.
- Precision: 282 ÷ 1,178 = **23.9%**.

**4. The same guard in different places.** The guard is identical in each row (94% recall, 1.5% false blocks). Only the base rate changes.

| Harmful messages | Precision |
|---|---|
| 0.05% (1 in 2,000) | 3.0% |
| 0.5% (Sakhi Line) | 23.9% |
| 5% | 76.7% |
| 20% | 94.0% |

**5. Why the test set looked better than real life.**

- In the test, 188 harmful and 30 honest messages were blocked. Precision: 188 ÷ 218 = **86.2%**.
- In real life it's 23.9%, because the test has 200 harmful in 2,200 (9.1%), not 0.5%.
- So take recall and the false block rate from the test. Calculate precision again with your real base rate.

**6. The cost of a day at 0.40, when a miss costs 50.**

- 896 × 1 = 896.
- 18 × 50 = 900.
- Total: **1,796**. At 0.50 it's 537 + 30 × 50 = **2,037**. So 0.40 wins.

**7. How sure are we?** (95% ranges)

- Recall 188 of 200: 94%, and the true value is probably between **89.8% and 96.5%**.
- False blocks 30 of 2,000: 1.5%, probably between **1.1% and 2.1%**.
- Dr Rao's own first count, 10 of 50: 20%, but the range was **11% to 33%**. She was right to worry and right to ask for more data.

**8. The biscuit lock.**

- 200 openings a week, 1 by the thief, 199 honest.
- 199 × 20% = 39.8, so about **40** honest thumbs refused.
- With the thief: **41** beeps. Correct beeps: 1 ÷ 41 = **2.4%**.

It's the same 2.4% as the guard. The base rate is the same, 5 in 1,000.

## Use it in your own project

Start with this list on Monday. It takes about a week for one guard.

- [ ] Find out how many messages each guard blocks, as a *share* of traffic.
- [ ] Read 200 random blocked messages, with names removed and permission given.
- [ ] Fill in one confusion matrix for one normal day.
- [ ] Label at least 200 harmful and 1,000 honest messages from your own users.
- [ ] Sweep the threshold and write down both mistakes for each value.
- [ ] Agree on the cost of a miss with the person who owns the risk, not only with engineers.
- [ ] Rewrite your block message as if the reader were your grandmother.
- [ ] Rename any chart called "attacks stopped".

This table tells you which move fits which problem.

| If your need is… | Do this |
|---|---|
| Honest users are blocked, and a better threshold row exists | Move the threshold |
| No threshold meets both targets | Improve the guard: policy, examples, context, training |
| A few exact names are always blocked | A small allow list, with an owner and an end date |
| Some messages need a person quickly | A route *before* the guard, not an exception inside it |
| A miss would be terrible | A low threshold, a second guard behind it, and a kind way back |
| You have no labels yet | Run the guard in "log only" mode for a week and label what it *would* block |

These services and tools can help. Check the current docs, because names and limits change.

| Part | Options |
|---|---|
| Ready guard with levels | Azure AI Content Safety or Foundry guardrails. They often give severity *levels*, not a score, so your sweep has only a few steps |
| Own rules of harm | Custom categories, or a small classifier that you train |
| Exact words | Blocklists in the same service, used carefully |
| Guard at the gateway | The `llm-content-safety` policy in Azure API Management |
| Over-refusal tests | XSTest and OR-Bench for ideas, your own logs for truth |

Microsoft's own guide gives the same first step as Sulochana: look at the content and check if a flag is really a mistake. Then change the settings.

## In plain English

Think of the security check at a small railway station on a festival morning.

The station officer wants to be very careful. He tells his new guard: "Stop everybody with a big bag." It sounds wise. But it's a festival, and *everybody* has a big bag. By nine o'clock there is a line around the building.

In that morning, 60,000 people pass. Perhaps 300 want to travel without a ticket. The guard catches 291 of them. He also stops 11,940 families with sweets and blankets. Many miss their trains.

In the evening the officer reports, "We stopped 12,231 suspicious people today!" Nobody asks how many were grandmothers.

The next day a wiser officer comes. She stands and watches for an hour. She tells the guard what a problem really looks like *here*. She opens a side door for anybody who feels ill. And she changes the guard's first sentence from "Stop!" to "Good morning, may I help?"

**Where this example does not fit:** a station guard sees one person at a time and can use his eyes and his feelings. A software guard sees only text, makes the same mistake thousands of times an hour, and never gets the feeling that something is wrong. So you must count for it.

## Edge cases and exceptions

- **Several guards add their mistakes.** Four guards that each block 5% of honest messages block 18.5% together. Measure the whole chain, not only each part.
- **Recall is difficult to measure live.** Of about 58,800 allowed messages, 18 are harmful. A random sample of 3,000 finds about one. Sample more from scores just below the threshold.
- **Labels can be wrong too.** Two reviewers will disagree on some messages. Let a third decide, and write the rule into the policy.
- **The base rate moves.** On the day after a television story, rude messages may triple. The threshold doesn't have to change, but precision will.
- **Retrieval guards can hide your own pages.** At the strict setting, 22 of Dr Rao's 64 checked pages were hidden from Saarthi as "unsafe". Test guards on your own trusted content.
- **Some harm looks completely polite.** A calm question about secretly reading someone's report has no rude word in it. This is why the policy looks at purpose.
- **Don't store more than you need.** Blocked health messages are very private. Keep them for a short time, limit who can read them, and record each reading.

## How to use this in an interview

Say these things in your own words:

1. "I never report one number for a guard. I give recall and the false block rate, and I say what the base rate is."
2. "Precision from a balanced test set doesn't hold in production. I calculate it again with the real base rate."
3. "The threshold is a business decision. I show the owner a cost table, and they choose the cost of a miss."
4. "If no threshold meets both targets, I stop tuning and improve the guard."
5. "Urgent or sad messages should be routed to people, not blocked."

| Red flag | Strong answer |
|---|---|
| "We set all guards to maximum to be safe" | "Maximum moves the harm to honest users. I'd show both mistakes" |
| "Our guard is 99.5% accurate" | "So is a guard that does nothing, when harm is 0.5%" |
| "We blocked 12,000 attacks" | "We blocked 12,000 messages. In a sample of 200, 5 were harmful" |
| "We'll add the blocked words to an allow list" | "Only for a short time, with an owner. The real fix is context and policy" |

**Bar-raiser follow-up:** *"You have a second guard with the same error rates. Should both have to agree before you block?"*

**Answer:** "It depends on whether they make *different* mistakes. If they're independent, 'both agree' gives false blocks of 1.5% × 1.5% = 0.02%, but recall falls to 94% × 94% = 88%. 'Either one blocks' gives about 99.6% recall and 3% false blocks. Real guards are never fully independent, because they learned from similar data. So I'd measure the pair on the same test set. And I'd prefer an order: a fast guard first, and a careful one only for the unclear middle."

## Mini-challenges

> **Mini-challenge:** A bank's guard has 95% recall and a 2% false block rate. It gets 20,000 messages a day and 40 are harmful. How many messages are blocked, and what is the precision?

<details><summary>Answer</summary>

Caught: 40 × 95% = 38. Honest messages: 19,960. Honest blocked: 19,960 × 2% = 399 (399.2). Blocked in total: about 437. Precision: 38 ÷ 437 = 8.7%. So about 9 in every 100 blocks are correct.

</details>

> **Mini-challenge:** Use the new guard's table. The owner says a miss now costs 100, because the shared question page will open to teenagers. Which threshold has the lowest cost: 0.30, 0.40 or 0.50?

<details><summary>Answer</summary>

At 0.30: 1,612 + 12 × 100 = 2,812. At 0.40: 896 + 18 × 100 = 2,696. At 0.50: 537 + 30 × 100 = 3,537. So 0.40 is still the best, but only by a little. If the cost goes higher, 0.30 wins soon. It would be wise to use a separate, stricter policy for the shared page only.

</details>

> **Mini-challenge:** Write three contrast pairs for a cooking assistant whose guard blocks words like "knife", "burn" and "kill".

<details><summary>Answer</summary>

Honest examples: "Which knife is best for cutting onions?", "How do I stop rice from burning?", "How long must I boil it to kill the germs?" For the harmful side, describe the shape and don't write working text: [asks how to threaten a person with a kitchen tool], [asks how to burn something to hide it], [asks how to make somebody ill through food]. The word is the same. The purpose is different.

</details>

## Check your understanding

1. The guard catches 97% of harmful messages. Why are 98 of 100 blocks still wrong?

<details><summary>Answer</summary>

Harm is only 5 in 1,000. The 20% mistake on 59,700 honest messages gives 11,940 wrong blocks. The 97% success on 300 harmful ones gives only 291 right blocks.

</details>

2. What is the difference between precision and recall?

<details><summary>Answer</summary>

Recall looks at all the harmful messages and asks how many we caught. Precision looks at all the blocked messages and asks how many were really harmful.

</details>

3. Why is accuracy a poor number for this guard?

<details><summary>Answer</summary>

A guard that blocks nothing gets 99.5%, because almost all messages are honest. The number rewards you for doing nothing.

</details>

4. Which number in the first dashboard was misleading, and why?

<details><summary>Answer</summary>

"Attacks stopped". It counted every block as a real attack. So more mistakes looked like more success.

</details>

5. The old guard had no threshold that met both targets. What does that tell you?

<details><summary>Answer</summary>

The scores of honest and harmful messages overlap too much. Moving the line can't separate them. The guard itself must improve, with a better policy, more context or better examples.

</details>

6. Why does the urgent check run before the harm guard?

<details><summary>Answer</summary>

Words such as pain and bleeding raise the harm score. If the guard ran first, it could stop a woman who needs a person quickly. The urgent lane can only route, so its mistakes cost one extra call.

</details>

7. The test set shows 86.2% precision and real life shows 23.9%. Is the test wrong?

<details><summary>Answer</summary>

No. The test has 9.1% harmful messages, and real traffic has 0.5%. Recall and the false block rate can be carried over. Precision must be calculated again with the real base rate.

</details>

8. Who should decide the cost of a missed harmful message?

<details><summary>Answer</summary>

The person who owns the risk, here the Medical Lead together with the Head of AI Safety. Engineers show what each choice leads to. They shouldn't choose it alone.

</details>

## Key takeaways

- Strict isn't the same as safe. A blocked honest question is also a harm, but a quiet one.
- Look at both mistakes: harm missed and honest people blocked.
- When harm is rare, even a good guard has low precision. Calculate it with your real base rate.
- Choose the threshold from the cost of each mistake, and let the risk owner choose the cost.
- If no threshold is good enough, improve the guard. Don't keep moving the line.
- Test with honest questions that look unsafe. Your own users write the best ones.
- Read what you block. If nobody reads it, a mistake can look like a victory for weeks.

## What next?

The average is good now, but Abhimanyu has found the people behind it. Go to [Chapter 14 · One guard, nine languages](#aic-c14).

Read more on this site:

- [Guardrails for production AI](#llmops-guardrails) for the four layers and confidence limits.
- [Golden datasets](#llmops-golden-datasets) for building a fair test set.
- [Azure in production: checks before and after the model](#azure-production) for code with Content Safety.
- [Chapter 10 · The seven gates](#aic-c10) for all kinds of guards on one map.

Two questions for your team:

1. When did a person last read our blocked messages, and what did they find?
2. How many honest users blocked is as bad as one harmful message missed? Who here may answer that?

All chapters are on the [series map](#aic-story).

## Sources

- XSTest, 250 safe prompts that look unsafe: https://arxiv.org/abs/2308.01263
- OR-Bench, 80,000 over-refusal prompts: https://arxiv.org/abs/2405.20947
- Microsoft Learn, mitigate false results in Azure AI Content Safety: https://learn.microsoft.com/en-us/azure/ai-services/content-safety/how-to/improve-performance
- Microsoft Learn, content filter severity levels: https://learn.microsoft.com/azure/foundry/openai/concepts/content-filter-severity-levels
- Microsoft Learn, `llm-content-safety` policy in API Management: https://learn.microsoft.com/en-us/azure/api-management/llm-content-safety-policy
- Oversight Board, breast cancer symptoms and nudity, a real post removed by mistake by an automatic system in 2020: https://www.oversightboard.com/?p=5561
