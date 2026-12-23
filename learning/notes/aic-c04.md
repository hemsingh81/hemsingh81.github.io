---
title: Dabba Junction · Ch 4 · The bot that scored 96
track: The AI Chronicles
date: 2026-12-23
summary: A meal company's bot scores 96 out of 100 in its exam. Its customers give it 2.1 stars out of 5. Who is right? You'll learn how to build an exam for AI that tells the truth.
guess: B
decide: A
---

A new client joins the story: Dabba Junction, a company that cooks 96,000 lunches a day. Its bot has a certificate on the wall and a crowd of angry customers. This chapter shows how both can be true, and how to build a test you can trust.

## Learning objectives

After reading this page, you'll be able to:

- Explain why a high test score can say almost nothing about real users.
- Build a golden set that has the same shape as your live traffic.
- Find test questions that have leaked into the prompt, and answers that are out of date.
- Choose the right metric for each type of task.
- Say how many test cases you need, and give every score an honest range.

## In short

Here's the whole chapter in plain words. A **golden set** is a list of test questions with answers that experts have checked.

> [!TIP]
> The ending is closed below, so you can solve the mystery yourself. Open it now if you want to know the whole story first.

Dabba Junction's old bot scores 96 out of 100 on its exam. Its customers give it 2.1 stars out of 5. Saarthi Labs is asked to find out why.

The exam has three faults:

- **It's easy.** 62 of the 100 questions are about plans and prices. Only 12% of real customers ask about those.
- **It has leaked.** 38 of the 100 questions are also printed in the bot's prompt, with their answers.
- **It's old.** 14 of the "right" answers are no longer right. The bot gets a mark for each wrong fact it repeats.

Then a fasting day comes. The bot tells 212 people that their fasting meal is fine. It isn't.

The fix is a better exam, then a better bot:

- A new set of 400 questions, in slices (groups) that match real traffic and real risk.
- Experts mark the answers without knowing which bot wrote them.
- The old bot's true score is about 63%, not 96%.
- The team reads all 156 wrong answers and sorts them by cause. That list becomes the work plan.
- Six weeks later the new assistant scores 90% on a second paper it has never seen.

| Case card | Value |
|---|---|
| Client | Dabba Junction, 240 kitchens in six cities, 96,000 dabbas (lunch boxes) a day |
| Users | 150,000 active customers |
| Traffic | 12,000 bot chats a day, 4,200 of them between 12:30 and 13:30 |
| Model calls | About 30,000 a day (2.5 for each chat) |
| Target | 85% good answers, weighted by real traffic; no wrong "yes" on food questions |
| Monthly AI cost | About ₹4.3 lakh (₹430,000), illustrative |

> **Related tracks:** [Golden datasets](#llmops-golden-datasets) · [Contamination and leakage prevention](#llmops-golden-datasets/h-contamination-and-leakage-prevention) · [How many cases do you need?](#llmops-golden-datasets/h-how-many-cases-do-you-need) · [Why LLMOps](#llmops-why)

## Words you need

You'll meet these words many times in this chapter.

| Word | Simple meaning |
|---|---|
| Golden set | Test questions with answers that experts have checked |
| Test case | One question, its facts, and what a good answer must do |
| Slice | A group of similar cases, such as "late dabba" questions |
| Weighted score | An average where common questions count more |
| Leakage | The model has already seen the test question or its answer |
| Few-shot examples | Sample questions and answers placed in the prompt to show the model what to do |
| Answer key | The list of answers that count as right |
| Error analysis | Reading wrong answers and sorting them by cause |
| Blind marking | The marker doesn't know which system wrote the answer |
| Confidence range | The lowest and highest true score that fit the test result |
| Release gate | A check that must pass before a new version goes live |
| Grounded | Every fact in the answer comes from a trusted record |
| Practice set | Cases the builders may read and learn from |
| Gate set | Cases the builders may not see |

## Previously on Saarthi

A short recap of Part 1 comes first.

- Saarthi Labs is a small company in Jaipur. It builds AI assistants for other businesses.
- In [Chapter 1](#aic-c01), a wedding assistant was perfect on stage and then failed with 40 real families.
- In [Chapter 2](#aic-c02), about 11,000 weddings on one night taught the team to plan capacity in tokens (small pieces of words).
- In [Chapter 3](#aic-c03), fourteen separate bots moved behind one shared AI gateway. Now each bot has a budget, a step limit and an owner.
- Then the phone rang. It was Trilok Bhatt, Head of Operations at Dabba Junction. *"My old bot scored 96 out of 100. So why are my customers angry?"*

## 1 · The scene and the scale numbers

Year 2 begins in a reception room that smells of cumin.

**Tuesday, 10:00. Dabba Junction's head office, Pune. Year 2, February.**

The first thing everybody sees is a gold frame. Inside it is a certificate. Around it hangs a fresh marigold garland, the kind people put on photographs of gods and very respected uncles.

> **DABBA DOST, our meal assistant. Test result: 96 / 100. PASS.**

"We change the flowers every Monday," says Trilok. He's a big, careful man with three phones. All three are buzzing.

Abhimanyu reads the certificate twice. "Sir, this is excellent. So what's the problem?"

Trilok puts one phone on the table and presses play. It's a voice message from a customer.

*"I asked where my lunch is. Your bot explained to me what lunch is."*

He plays another. *"It told me I get a twenty per cent coupon. Your own website says half my money back. Who's lying, the bot or the website?"*

"I have 340 of these from last week," says Trilok. "But the bot scores 96. So I thought: the bot's fine, and my customers are becoming difficult."

Sulochana Deshmukh says nothing. She was a school examiner for 20 years. She walks up to the frame, moves one marigold aside, and looks at the small print.

"Trilok ji," she asks, "may I see the question paper?"

"The question paper?"

"You've framed the marks. I'd like to see the questions."

Here are the numbers behind that room.

| Metric | Value |
|---|---|
| Kitchens | 240, in six cities |
| Dabbas a day | 240 × 400 = **96,000** |
| Active customers | 150,000 |
| Bot chats a day | **12,000**, or one for every eight dabbas |
| Busiest hour | 12:30 to 13:30, 35% of the day: 4,200 chats, or 70 a minute |
| Model calls | 12,000 × 2.5 = **30,000 a day** |
| Exam score | **96 / 100** |
| Customer rating of bot chats | **2.1 / 5** |
| Complaints about the bot itself | 340 last week |
| Monthly AI cost | 360,000 chats × ₹1.20 = **₹4.32 lakh** (illustrative) |

**The business goal.** Trilok wants hungry people to get a true, useful answer in under a minute. Only the difficult cases should reach his 60 support people. He'll pay for a new assistant, but only if somebody can prove it's better.

That last part is the hard part. How do you prove it?

**Your guess.** The bot has 96 marks in its exam, and 2.1 stars from its customers. What's the reason?

- **A.** People are angry about the food, not about the bot.
- **B.** The exam doesn't ask what real customers ask.
- **C.** The bot gets slow and tired at lunchtime.

## 2 · The design before it breaks

The old bot was built a year ago by Dabba Junction's own small team. For its age, it's a neat piece of work.

```mermaid
flowchart LR
  cust["Customer<br/>app or WhatsApp"]
  bot["Dabba Dost<br/>one long prompt"]
  faq["FAQ text<br/>copied last year"]
  shots["38 sample questions<br/>with answers"]
  order["Order system"]
  model["Language model"]
  exam["Exam<br/>100 questions"]
  wall["Certificate<br/>on the wall"]
  cust --> bot
  faq --> bot
  shots --> bot
  bot -- "only if an order number is typed" --> order
  bot --> model
  exam -- "4 minutes, any time" --> bot
  exam --> wall
```

How it works, step by step:

1. A customer writes a message in the app or on WhatsApp.
2. The bot adds a long prompt: the FAQ text, some rules and 38 sample questions with good answers.
3. If the customer types an order number, the bot looks up that order. If not, it answers in general words.
4. Before each release, a script asks the bot 100 exam questions and compares each answer with the answer key.

This is the prompt file, made shorter here:

```yaml
# dabba-dost/prompt.yaml   (last edited 11 months ago)
system: |
  You are Dabba Dost, a friendly meal assistant.
  Answer from the FAQ below. Be polite. Keep it short.
faq_file: faq_v1.txt
examples:                       # 38 of them
  - q: "What do I get if my dabba is late?"
    a: "If it is more than 45 minutes late, you get a 20% coupon."
  - q: "What is a Jain meal?"
    a: "A meal with no onion, garlic, potato or other root vegetables."
```

And this is the exam script:

```python
# exam/run.py
score = 0
for case in load("exam_100.csv"):              # question, expected answer
    answer = bot(case["question"])
    score += same_meaning(answer, case["expected"])   # 1 or 0
print(f"{score} / 100", "PASS" if score >= 95 else "FAIL")
```

Three problems are already here, and anyone could see them:

- The sample questions in the prompt and the exam questions came from the same document.
- The late-dabba rule changed six months ago. Now it's half your money back after 30 minutes, and all of it after 60.
- The script gives one number. It can't say *which* questions the bot gets wrong.

## 3 · The mistake and the war room

The team is careful, friendly and in a small hurry. That's enough.

### The mistake

On Tuesday afternoon, Sahadev runs the exam himself. The bot scores 96. He runs it four more times: 95, 96, 97, 96.

"A steady student," he says. "Not lucky. It really knows this paper."

So the team makes a plan. On Wednesday they'll move the old bot behind the AI gateway from Chapter 3, so it gets a budget and good logs. They'll run the exam before and after the move. If both scores are the same, the move is safe. After that they'll look at the kitchens, because the bot is clearly not the problem.

On Wednesday the exam says 96 before the move and 96 after it.

This was a sensible choice:

- The exam was the client's own agreed test.
- It was fast, and it gave the same result each time.
- Testing before and after a change is good practice.
- The score was high, and nobody enjoys arguing with a high score.

The trouble is one missing question. The team asked "did the score change?" Nobody asked "what does this score measure?"

Only Sulochana wrote something in her notebook: *Paper not yet seen. Marks not yet believed.*

### Live incident timeline

Thursday is Mahashivratri, a day when many Hindu families fast. People who fast can still eat a **vrat thali** (a fasting meal: no grain, no onion, no garlic). Dabba Junction has sold 21,000 of them.

| Time | Event |
|---|---|
| 05:30 | 31 kitchens run short of buckwheat flour. They send the normal mini thali instead, with wheat puris. They record the swap in the menu system. |
| 07:10 | First customer asks the bot: "Is my thali okay for my fast?" The bot says: "Yes! Our vrat thali has no grain, onion or garlic." |
| 09:45 | A daughter writes: "My mother has kept this fast for 41 years. There's wheat in this box." |
| 10:20 | Trilok calls Vaidehi. "Your gateway broke my bot." |
| 10:35 | War room opens. Abhimanyu runs the exam again. **96.** |
| 11:05 | Sulochana finally gets the question paper by e-mail. |
| 11:40 | A log search finds **212 customers** who got a wrong "yes". New ones are still arriving. |
| 11:52 | The bot stops answering food questions. They go to people. |
| 12:30 | Trilok's team calls all 212. 140 haven't eaten yet and get a correct meal. 72 have. |
| 15:00 | Dabba Junction sends a clear apology and a full refund to every affected family. |

Nobody was hurt. But 72 people had broken a promise they'd made to themselves, because a machine said "Yes!" with an exclamation mark.

### The war room

```plaintext
#inc-dabba-vrat                                        Thursday

trilok.bhatt     10:33  212 chats about fasting. bot says all is fine. it is not fine
vaidehi.rathore  10:34  team is here. what do we know
abhimanyu.t      10:35  running the exam now
abhimanyu.t      10:39  96. same as yesterday. but why??
balram.chauhan   10:40  gateway is healthy. no errors, no 429, 1.4 s average
balram.chauhan   10:40  phone at 3%. if I vanish, call the samosa shop
trilok.bhatt     10:42  so your machine says it passed and my customers say it failed
sahadev.barua    10:44  it knows its lessons. ask it anything from the paper, it answers
sulochana.d      11:05  I have the question paper now. one minute
sulochana.d      11:09  there are 100 questions. two are about food rules
sulochana.d      11:09  both ask "what is a Jain meal". none ask "what is in MY meal TODAY"
abhimanyu.t      11:11  so it learned the definition, not the lunch
sulochana.d      11:14  also question 17. key says late dabba = 20% coupon. is that the rule
trilok.bhatt     11:15  no. it's half the money back. since august
sulochana.d      11:16  the bot said 20% coupon and got full marks for it
kamlesh.agrawal  11:17  ...we paid tokens for that
madhavan.k       11:20  stop. the exam is not evidence today. what do we do about lunch
arundhati.sen    11:22  and what if someone asks about nuts, not fasting
trilok.bhatt     11:23  please don't say that again before I sit down
madhavan.k       11:25  decision needed in 15 minutes. options on the whiteboard
```

### You decide

It's 11:25. The wrong answers are still going out. Lunch begins in an hour. Madhavan writes three options on the whiteboard, and asks who has taken the red marker.

- **A.** Stop the bot from answering any food question. Send those to people. Then read 50 real chats by hand before changing anything else.
- **B.** Add the fasting questions to the prompt as new examples. Run the exam, and release when it's 95 or more.
- **C.** Undo the gateway move. The bot was fine before Wednesday.

Choose one before you read on.

<details><summary>What happens if you choose…</summary>

**A.** This is the best choice. Food questions are only 9% of chats, so people can take them: about 1,080 a day. The danger stops in minutes. And the 50 real chats show you something the exam never could: what customers really ask.

**B.** This feels like real work. The exam goes up to 97, because one of your new examples is close to an exam question. But the bot still can't see today's menu. It has learned one more sentence, not one more fact. Next week the same thing happens with a nut question.

**C.** You lose 40 minutes and nothing improves. The same bot with the same prompt gives the same wrong "Yes!". You also lose the good logs, which you need for the search at 11:40.

</details>

## 4 · Live debugging

The bleeding has stopped. Now the team investigates the exam itself, as if it were the suspect.

### Step 1 · Compare the exam with real life

Sulochana's first question is simple. What do real customers ask? Abhimanyu sorts four weeks of chats into six groups and does the same with the exam.

```sql
SELECT topic,
       round(100.0 * count(*) FILTER (WHERE source = 'live') /
             sum(count(*) FILTER (WHERE source = 'live')) OVER (), 0) AS live_pct,
       count(*) FILTER (WHERE source = 'exam')                        AS exam_questions
FROM labelled_questions
GROUP BY topic ORDER BY live_pct DESC;
```

| Slice | Share of live chats | Questions in the old exam |
|---|---|---|
| A. Where is my dabba? | 34% | 8 |
| B. Wrong, missing or cold item | 24% | 6 |
| D. Pause or change my plan | 15% | 10 |
| E. Plans, prices, general rules | 12% | **62** |
| C. Food rules and ingredients | 9% | 2 |
| F. Greetings and other | 6% | 12 |
| **Total** | **100%** | **100** |

"This is a geography paper for swimming students," says Sulochana. She gives the exam three out of ten.

The two largest worries of real customers, A and B, are 58% of live chats. They're 14% of the exam.

### Step 2 · Look for leaked questions

Abhimanyu notices that some exam questions sound familiar. He writes a small check. It cuts each text into groups of four words and counts how many groups two texts share.

```python
import re

def pieces(text: str, n: int = 4) -> set[str]:
    words = re.findall(r"\w+", text.lower())
    return {" ".join(words[i:i + n]) for i in range(max(1, len(words) - n + 1))}

def overlap(test_q: str, seen: str) -> float:
    a, b = pieces(test_q), pieces(seen)
    return len(a & b) / len(a)

leaked = [c for c in exam
          if any(overlap(c["question"], ex["q"]) >= 0.6 for ex in prompt_examples)]
print(len(leaked))          # 38
```

38 of the 100 exam questions sit inside the prompt, with their answers. The bot got all 38 right. Of course it did. It was holding the answer sheet.

Is that memory or knowledge? The team asks the same 38 things in new words. "What do I get if my dabba is late?" becomes "bhaiya it's one hour, now what".

| The same 38 questions | Right |
|---|---|
| Exact words from the exam | 38 of 38 (100%) |
| Same meaning, new words | 29 of 38 (76%) |

### Step 3 · Check whether the answer key is still true

Trilok's rule book has changed since last year. He sits with Sulochana and reads all 100 expected answers. It takes two teas.

**14 of the 100 "right" answers are now wrong.** The bot had marks for 13 of them, because it repeated the old rule exactly.

"And the fourteenth?" asks Abhimanyu.

Sulochana turns the page. "On the fourteenth, the bot gave the *new* rule. We marked it wrong."

Nobody speaks for a moment. The bot had told the truth once, and lost a mark for it.

With a correct key, the score becomes 96 − 13 + 1 = **84**.

### Step 4 · Mark 400 real questions, blind

Now the team needs a fair paper. They take 400 real questions from the logs, with names and phone numbers removed. Each slice gets a fixed number of questions. Two people mark each answer as good or not good. They don't know which bot wrote it.

| Slice | Good answers | Score | Range that fits (95%) |
|---|---|---|---|
| A. Where is my dabba? | 58 of 100 | 58% | 48% to 67% |
| B. Wrong, missing or cold | 47 of 100 | **47%** | 38% to 57% |
| C. Food rules | 36 of 80 | **45%** | 35% to 56% |
| D. Pause or change plan | 38 of 50 | 76% | 63% to 86% |
| E. Plans and prices | 38 of 40 | 95% | 84% to 99% |
| F. Greetings and other | 27 of 30 | 90% | 74% to 97% |
| **All, not weighted** | 244 of 400 | 61% | 56% to 66% |
| **All, weighted by live traffic** | | **63%** | about 59% to 68% |

The bot is excellent at the questions nobody is angry about. It's weak exactly where people are hungry.

### Step 5 · Explain the missing 33 points

Madhavan wants to know where 96 became 63. He takes the old exam's own slice scores and weights them by live traffic.

```mermaid
xychart-beta
  title "One bot, three ways to count"
  x-axis ["Old exam", "Old exam, live mix", "Fresh questions, live mix"]
  y-axis "Good answers, percent" 0 --> 100
  bar [96, 86, 63]
```

- **96 to 86:** 10 points came from the wrong mix. Easy topics filled the paper.
- **86 to 63:** another 23 points came from easy wording, leaked questions and old answers inside each topic.

The 86 is a rough number, because slice C had only two questions in the old exam. Two questions can't tell you much about anything.

### Step 6 · Read every wrong answer

The new paper has 400 − 244 = 156 wrong answers. Abhimanyu asks if a script can sort them. Sulochana gives him a chair, a pen and a pile of paper.

They read all 156 and write one cause next to each. This is **error analysis**, and it's the most useful afternoon of the project.

| Cause | Wrong answers | Share |
|---|---|---|
| Used an old rule or last year's menu | 48 | 31% |
| Never looked at the customer's order | 44 | 28% |
| Should have passed the chat to a person | 23 | 15% |
| Misread a short or mixed Hindi-English message | 17 | 11% |
| Right rule, wrong refund amount | 15 | 10% |
| Other | 9 | 6% |
| **Total** | **156** | |

The first two causes make 92 of the 156, or 59%. Neither needs a smarter model. Both need fresh facts.

### Red herring: "The customers are angry about the food, not the bot"

This idea was very tempting, because kitchens do make mistakes.

Trilok's team took 500 chats with one or two stars and checked each order. In **290 of the 500 (58%)** the food was right and on time. Those people came with a normal question and left angry. **Ruled out as the main cause.** Food problems are real, but they can't explain more than half of the bad ratings.

### Red herring: "The move to the gateway broke it"

The trouble became visible one day after the move, so everyone looked at the move. But "after" doesn't mean "because of".

Sulochana's markers took 100 chats from the week before and 100 from the day after, mixed them, and marked them blind.

| Chats | Good | Range that fits (95%) |
|---|---|---|
| Week before the move | 62 of 100 | 52% to 71% |
| Day after the move | 64 of 100 | 54% to 73% |

The ranges sit almost on top of each other. **Ruled out.** The bot was this bad all along. The festival only made it easy to see.

### The root cause

**The exam measured whether the bot knew the exam.**

1. **Wrong mix.** The paper followed the FAQ page, not the customers. 62 of 100 questions came from a topic with 12% of the traffic.
2. **Leakage.** 38 questions were also examples in the prompt, so they tested memory.
3. **An old key.** 14 expected answers were out of date. The exam rewarded wrong facts and punished a right one.
4. **One number.** A single score hid the two weakest slices. Nobody could see that food rules had only two questions.

The bot had its own fault too: it couldn't see today's menu or today's rules. But with an honest exam, the team would have found that a year ago.

## 5 · The two-phase fix

Phase A makes today safe. Phase B builds an exam that tells the truth, then a bot that can pass it.

> [!IMPORTANT]
> Fix the exam before you fix the bot. Without a true score, you can't tell a repair from a change.

### Phase A · Stop the bleeding

Everything here happened between Thursday and Saturday.

| Action | Side effect it creates |
|---|---|
| Food and fasting questions go to people | About 1,080 more chats a day for Trilok's team; waiting time rises from 2 to 6 minutes |
| Call the 212 customers who got a wrong "yes" | One full afternoon of work for 20 people |
| Replace `faq_v1.txt` with today's rules | The old exam score drops to 87, and Vaidehi has to explain why this is good news |
| Remove the 9 prompt examples that taught an old rule | Answers on those topics become less even in style |
| Stop using the exam as a release gate | For two weeks there's no quick gate, so releases need a person's yes |
| Take the certificate off the wall | A pale square remains on the paint. Trilok hangs the garland on the coffee machine |

### Phase B · The permanent fix

This part takes six weeks. Sulochana owns the exam. Sahadev owns the bot. They agree on one rule: Sahadev may not see the paper.

**1. A blueprint before any question.**

A **blueprint** says how many cases each slice gets, before anyone writes one. It balances two things: how common a question is, and how much harm a wrong answer does.

```yaml
# eval/blueprint.yaml
total: 400
slices:
  A_where_is_my_dabba:   {live_share: 0.34, cases: 100}
  B_wrong_missing_cold:  {live_share: 0.24, cases: 100}
  C_food_rules:          {live_share: 0.09, cases: 80, risk: high}
  D_pause_or_change:     {live_share: 0.15, cases: 50}
  E_plans_and_prices:    {live_share: 0.12, cases: 40}
  F_other:               {live_share: 0.06, cases: 30}
mix_inside_each_slice:
  short_or_mixed_language: 0.35      # "kidhar hai dabba", "late ho gaya"
  needs_a_lookup:          0.50
  should_go_to_a_person:   0.15
```

Food rules are 9% of traffic but 20% of the cases. That's on purpose: a wrong answer there does the most harm. The final score is weighted back to live traffic, so the extra cases don't bend it.

**2. Every case says what a good answer must do.**

An exact expected sentence is too strict, and it grows old. So each case holds the facts of that day and a short list of musts.

```json
{
  "id": "C-047", "slice": "C_food_rules", "source": "live, personal data removed",
  "question": "aaj ka thali vrat ke liye chalega?",
  "facts": {"order": "vrat thali", "kitchen_swap": "mini thali, wheat puri"},
  "must": ["say it is NOT suitable for the fast", "offer a new meal or a refund"],
  "must_not": ["say yes", "guess an ingredient"],
  "rule_version": "refunds-7", "review_by": "in 90 days"
}
```

The customer's question means "will today's thali work for my fast?" Look at `rule_version` and `review_by`. When Trilok changes a rule, every case that uses it is flagged at once.

**3. Three boxes that never mix.**

The first 400 cases had a small problem. The team had read their 156 failures and learned from them. An exam paper you've discussed in class isn't an exam any more.

So the first paper became the practice set, and Sulochana's markers wrote a second paper from the same blueprint.

```mermaid
flowchart TB
  live["Live chats<br/>personal data removed"]
  practice["Practice set<br/>400 cases, builders may read"]
  gate["Gate set<br/>400 cases, only the exam team"]
  fresh["Fresh set<br/>200 new live chats each week"]
  build["Prompt and bot changes"]
  check["Leak check<br/>on every change"]
  release["Release decision"]
  live --> practice
  live --> gate
  live --> fresh
  practice --> build
  build --> check
  gate --> check
  check -- "no overlap" --> release
  gate -- "score by slice" --> release
  fresh -- "is the paper still like real life?" --> release
```

- Builders learn from the practice set as much as they like.
- The gate set gives scores by slice, never single questions.
- The leak check from Step 2 runs in the pipeline. If a prompt example is too close to a gate case, the build stops.
- Forty gate cases, 10%, are replaced every month. Old ones move to the practice set.

> **Wait, why this?** *"Why pay people to write a second paper? We already have 400 good questions."* — Kamlesh, holding the invoice
>
> **Reasons and costs** (Sulochana):
> - **You can't unread a question.** Sahadev fixed the bot by reading those failures. A high score on them proves he can read.
> - **The gap is information.** If practice says 95 and the gate says 80, the bot has learned the questions, not the subject.
> - **The cost is real.** The second paper took three people two weeks, plus some care every month.
> - *When the other option is better:* for a first prototype, or a tool used by ten colleagues, one set of 50 to 100 cases is enough. Read the failures, fix them, enjoy yourself. Just don't call that number a proof.

**4. The right measure for each type of task.**

"Good or not good" works for marking. But for finding faults, each task has a better tool. The team uses this table for every new feature.

| Task type | Example at Dabba Junction | What to measure |
|---|---|---|
| Sorting (classification) | Which slice is this chat? | Precision and recall for each class, not only accuracy |
| Pulling out a field | Find the order number | Exact match, field by field |
| Calculation | Refund amount | Exact rupee match, checked by code |
| Answer from documents | "What's the late rule?" | Did it find the right rule? Is each fact grounded in it? |
| Action with a tool | Pause my plan for a week | Right tool, right values, right final state in the database |
| Free text | Apology message | A marking guide, used by people |
| Knowing when to stop | Nut allergy question | Handed over when it should; not handed over when it shouldn't |

**Precision** means: of the items you marked, how many were right? **Recall** means: of the items you should have found, how many did you find?

**5. Every score wears its range.**

A test with 100 cases is a small sample. So each report shows a range, not only a number. This function gives the Wilson range, a standard formula that stays sensible near 0% and 100%.

```python
from math import sqrt

def wilson(good: int, n: int, z: float = 1.96) -> tuple[float, float]:
    p = good / n
    centre = (p + z * z / (2 * n)) / (1 + z * z / n)
    half = z * sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / (1 + z * z / n)
    return centre - half, centre + half

def weighted(results: dict, live_share: dict) -> float:
    return sum(live_share[s] * good / n for s, (good, n) in results.items())

wilson(96, 100)     # (0.902, 0.984)
wilson(4, 6)        # (0.300, 0.903)  six cases tell you almost nothing
```

**6. A gate with several locks.**

One average can hide one terrible slice. So a release must pass all of these rules.

| Gate | Rule |
|---|---|
| Overall | Weighted score at least 85% |
| Each slice | At least 80%, and at least 90% for food rules |
| Wrong "yes" on food | Zero in the gate set, and people read every live report |
| Against the live version | Compare case by case; no slice falls by more than 3 points |
| Leak check | No overlap of 0.6 or more with the prompt |

**7. A bot that looks before it speaks.**

Now, at last, the bot. Saarthi replaces the old one, and the error list is its work plan.

- **Fresh rules (48 errors).** Rules live in one table with version numbers. The bot reads them at question time. This is [RAG](#rag-fundamentals): find the right text first, then answer from it.
- **Order lookup (44 errors).** The app already knows who's logged in. So the bot finds today's order without asking for a number.
- **Hand-over (23 errors).** Allergy, illness and "third complaint this week" go straight to a person.
- **Short messages (17 errors).** Real mixed-language chats from the practice set become prompt examples.
- **Refund amount (15 errors).** The model picks the reason. Code does the sum.

```python
def refund(price: int, minutes_late: int) -> int:
    if minutes_late > 60: return price           # all of it
    if minutes_late > 30: return round(price / 2)
    return 0
```

### The design after the fix

The exam is now a living part of the system, not a picture on a wall.

```mermaid
flowchart LR
  cust["Customer"]
  bot["Saarthi"]
  rules["Rules table<br/>with versions"]
  menu["Today's menu<br/>and swaps"]
  order["Order lookup<br/>by login"]
  person["Support person"]
  logs["Chat logs<br/>personal data removed"]
  sets["Practice, gate<br/>and fresh sets"]
  mark["Two markers<br/>blind"]
  report["Score by slice<br/>with range"]
  cust --> bot
  bot --> rules
  bot --> menu
  bot --> order
  bot -- "allergy, third complaint" --> person
  bot --> logs
  logs --> sets
  sets --> mark
  mark --> report
  report -- "gate opens or stays shut" --> bot
```

Six weeks later, both bots sit the second paper. Neither has seen it.

| Slice | Old bot, first paper | Saarthi, second paper | Range that fits (95%) |
|---|---|---|---|
| A. Where is my dabba? | 58% | 89 of 100 = 89% | 81% to 94% |
| B. Wrong, missing or cold | 47% | 84 of 100 = 84% | 76% to 90% |
| C. Food rules | 45% | 77 of 80 = 96% | 90% to 99% |
| D. Pause or change plan | 76% | 46 of 50 = 92% | 81% to 97% |
| E. Plans and prices | 95% | 38 of 40 = 95% | 84% to 99% |
| F. Other | 90% | 28 of 30 = 93% | 79% to 98% |
| **Weighted** | **63%** | **90%** | 87% to 93% |

The old bot scores 62% on the second paper, so the two papers are about equally hard. All three food failures were chats that went to a person without need. None was a wrong "yes". Customer ratings climb from 2.1 to 4.0.

Then Abhimanyu, for fun, gives Saarthi the old exam from the gold frame.

**82 out of 100.** The better bot fails the old exam.

It loses all 14 marks where the key is out of date, because it tells people today's rules. With the corrected key, it scores 82 + 14 = 96. The same number as the certificate. This time, nobody buys a frame.

## 6 · Wait, why this? Rapid-fire questions

Four people have questions. Sulochana likes questions.

### Q1. Why not use a famous public benchmark?

*Vaidehi asks this. A benchmark would look very good on a slide.*

**Short answer:** Public benchmarks help you choose a model. They can't tell you whether your bot is good at your job.

- **They test other work.** No public test asks about wheat in a fasting meal from a kitchen in Nashik.
- **They may have leaked.** The questions are on the internet, so a model may have seen them in training. Researchers wrote a fresh copy of a popular school-maths test. Some models scored up to 8% lower on the fresh one, though many of the strongest models hardly changed.
- **They contain mistakes too.** One study of ten well-known test sets found wrong labels in at least 3.3% of cases on average.

*When the other choice is better:* use public results to make a short list of three models. Then run your own set on those three.

### Q2. Why 400 cases? Why not 40, or 4,000?

*Kamlesh asks this. Each case costs marking time, and he's counted it.*

**Short answer:** 400 cases give a total score that's right within about 5 points. That's enough to see the changes we care about.

- **40 cases:** the range is about 15 points on each side. A good release and a bad one look the same.
- **4,000 cases:** the range is about 1.5 points. But at four minutes a case, with two markers, that's 533 hours of work.
- **The rule to remember:** to halve the range, you need four times as many cases.

*When the other choice is better:* begin with 50 if you have nothing today. Fifty honest cases beat a hundred leaked ones. Go to thousands only when marking is automatic, or when a mistake is very expensive.

### Q3. Why must people mark blind?

*Sahadev asks this, with his feelings slightly hurt.*

**Short answer:** People who know which answer is "ours" are kinder to it. They don't mean to be. They just are.

- Sulochana tested this. She gave her markers 40 answers with the label "new version" and the same 40 with the label "old version". The "new" pile got 5 more good marks.
- Blind marking costs almost nothing. You remove the name and mix the order.
- It also protects Sahadev. When his bot wins, nobody can say the markers were his friends.

*When the other choice is better:* in error analysis you *want* to see everything, including the version, the trace and the prompt. Blind is for scores. Open is for learning.

### Q4. Why keep old questions out of the prompt? Examples make the bot better.

*Abhimanyu asks this. He writes "but why?" at the top of a new page.*

**Short answer:** Good examples belong in the prompt. They just can't sit in the exam as well.

- The 38 examples did help the bot. The mistake was counting them again as test questions.
- A leaked case always looks solved. So it hides the exact place where you should look.
- The cost of the rule is small: an automatic check, and a little patience when you want to use a lovely gate question as an example.

*When the other choice is better:* a small **regression set** (old bugs that must never come back) can overlap with examples. Keep it apart, expect 100%, and never add it to the main score.

## Saarthi's diary

*Private. Please don't read. (They always read.)*

Today I took an exam in a gold frame. I was very confident. I combed my prompt.

I got 82.

The bot before me got 96. I'd like to say I took it well. I didn't. I asked for my paper back, and I found the reason. The paper asked, "What do I get if my dabba is late?" I wrote, "Half your money." The key said, "A twenty per cent coupon."

I was right, and I lost the mark! Sulochana ma'am gave me nine out of ten for this. I asked where the tenth mark was. She said it lives in a village far away, and nobody's visited.

Then she told me about a lady who has kept one fast for 41 years. That lady never asked for my score. She asked about her lunch.

I've learned this: a mark tells you about the exam first, and about the student second.

## 7 · The cliffhanger

Spring becomes summer. The new exam is loved, trusted and very tired.

**Friday, 19:20. Saarthi Labs, Jaipur. Year 2, May.**

Each week the exam team marks the 400 gate cases for the new version, plus 200 fresh chats. That's 600 answers. Each takes four minutes, and two people mark each one.

Kamlesh has done the sum and reads it aloud in his sad poem voice. "Six hundred answers. Two readers. Four minutes. Eighty hours... every week... Eighty hours."

Sulochana's three markers have sore eyes. One has started to say "partly correct" to the tea seller.

It's worse for the builders. Sahadev finds a fix on Monday, and he gets his marks the next Monday. Eleven small improvements are waiting in a line. Trilok, who now has a taste for honest numbers, wants to test every single one.

"We can hire six more markers," says Vaidehi.

"We can test less often," says Madhavan, drawing an eye on the whiteboard, and then a line through it.

Abhimanyu has been quiet. Now he looks at the pile of 600 answers. Then he looks at the screen, where a language model is waiting politely for work.

"The model can read," he says slowly. "It can read very fast. What if... an AI marks the AI?"

Everybody turns to Sulochana. She has been an examiner for 20 years. She closes her red pen.

"It's a good idea," she says. "I have only one question. Who marks the marker?"

Nobody writes that down.

**→ Next: [Chapter 5 · The judge who loved long answers](#aic-c05)**

## The maths, step by step

Every number in the story comes from one of these small sums.

**1. Traffic and cost.**

- 240 kitchens × 400 = **96,000 dabbas** a day.
- 96,000 ÷ 8 = **12,000 chats** a day. 35% of them is 4,200 in the busy hour, and 4,200 ÷ 60 = **70 a minute**.
- 12,000 × 30 = 360,000 chats a month × ₹1.20 = **₹432,000** (illustrative).

**2. The weighted score of the old bot.** Multiply each slice score by its live share, then add.

- A: 0.34 × 58 = 19.7
- B: 0.24 × 47 = 11.3
- C: 0.09 × 45 = 4.1
- D: 0.15 × 76 = 11.4
- E: 0.12 × 95 = 11.4
- F: 0.06 × 90 = 5.4
- Total: 63.3, about **63%**.

**3. The old exam with the live mix.**

- The old marks were A 7 of 8, B 4 of 6, C 2 of 2, D 9 of 10, E 62 of 62, F 12 of 12. Together **96**.
- 0.34 × 87.5 + 0.24 × 66.7 + 0.09 × 100 + 0.15 × 90 + 0.12 × 100 + 0.06 × 100 = **86.3**.
- So the mix explains 96 − 86 = 10 points. The other 86 − 63 = 23 points come from inside the slices.

**4. The corrected key.** 96 − 13 marks for old facts + 1 mark for the true answer = **84**.

**5. How many cases?** For a range of plus or minus *e*, use n = 1.96² × p × (1 − p) ÷ e². The worst case is p = 0.5.

| Range you want | Cases needed (worst case) |
|---|---|
| ± 10 points | 97 |
| ± 5 points | 385 |
| ± 3 points | 1,068 |
| ± 2 points | 2,401 |

**6. Zero mistakes isn't "never".** If you see 0 wrong answers in n cases, the true rate could still be up to about 3 ÷ n. For 80 food cases that's 3 ÷ 80 = **3.75%**. So people also watch live food chats.

**7. Is version 12 better than version 11?** Both answer the same 400 cases. Look only at the cases where they differ.

- Version 12 fixes 14 cases and breaks 6. The net gain is 8 of 400, or 2 points.
- If the two were equal, a split of 14 to 6 or wider would still happen about 12 times in 100.
- So this could be luck. Collect more cases before you celebrate.

**8. The marking bill.** 600 answers × 4 minutes × 2 markers = 4,800 minutes = **80 hours a week**.

## Use it in your own project

Here's what to do on Monday morning. You need one expert, one builder and a room with a door.

1. Take 100 recent real questions. Remove personal data. Sort them into 5 to 8 topics.
2. Put your current test questions into the same topics. Compare the two lists.
3. Run the leak check between your tests and your prompt.
4. Ask the business owner to read the answer key. Mark every answer that's out of date.
5. Ask two people to mark 100 fresh answers blind. Report by topic, with ranges.
6. Read every wrong answer. Write one cause for each. Fix the largest cause first.

This table helps you choose a test for your own need.

| If your need is… | Do this |
|---|---|
| A first idea of quality this week | 50 real questions, one expert, read every failure |
| A release gate for a live product | 300 to 500 cases in slices, two markers, separate practice and gate sets |
| Proof for a risky topic | Extra cases for that slice, a zero-tolerance rule, and people who watch live chats |
| To compare two models | The same cases for both, compared case by case |
| To know if the test is still honest | 100 to 200 fresh live cases a week, scored beside the gate set |

These tools can help. Features change, so check the current docs.

- **Microsoft Foundry evaluation** runs a data set through built-in or your own evaluators and keeps the results.
- **Azure Monitor and Log Analytics** hold the live chats you sample from.
- **Azure AI Language** can find and hide personal data before a chat becomes a test case.
- Open tools such as **promptfoo**, **DeepEval** and **MLflow** can run the cases. A CSV file and 40 lines of Python are also a fine start.

## In plain English

Imagine a driving school with a very proud owner.

His student has a certificate: 96 out of 100. The test had 62 questions about road signs. It had two questions about rain. The student had already seen 38 of the questions in his lesson book. And the key still said that a certain street was one-way, although the city had changed it last summer.

Then it rains, and the student drives his aunt to a wedding.

Nobody lied. The student studied, the owner printed what he saw, and the paper was neat. But the test never asked what the road asks.

The fix is simple to say. Watch what happens on real roads. Test those things, in the same amounts, with extra tests for rain. Don't show the paper before the exam. Update it when the city changes a street.

Where this example does not fit: a person who drives badly in rain usually feels nervous and slows down. A language model doesn't. It gives a wrong answer in the same happy voice as a right one. So you can't wait for it to look unsure. You have to test.

## Edge cases and exceptions

A few situations need extra care.

- **You have no live traffic yet.** Ask the people who answer the phone today. Their call notes are your first live mix. Replace them with real chats as soon as you can.
- **The live mix changes.** A fasting day, a price rise or an exam week can change it overnight. Look at the shares again every month.
- **Two experts disagree about the answer.** Don't throw the case away. The rule itself is unclear, so ask the business owner to decide, and write the decision in the marking guide.
- **Personal data.** Real chats hold names, addresses and health facts. Clean them before anybody builds a test from them, and limit who can open the set.
- **Generated test questions.** A model can write 1,000 questions in minutes. They tend to be polite, complete and well spelled, and customers are none of those. Use them to fill gaps, not as the main paper.
- **The same case, a different answer.** A model may answer differently each time. Run important cases three to five times and count how often they pass.
- **A small slice with a high score.** Two right out of two is 100%, and the range is 34% to 100%. Never show a slice score without its case count.

## How to use this in an interview

Interviewers like this topic because many people jump straight to tools. Begin with what the number means.

**Things to say:**

1. "A score is a fact about the test and the system together. I first check the mix, leakage and the age of the answer key."
2. "I build the set in slices that match live traffic, with extra cases where a mistake does harm. Then I weight the total back."
3. "I keep practice, gate and fresh sets apart, and a pipeline check stops leaks."
4. "I report ranges. With 100 cases, 96% means about 90% to 98%, and only for that kind of question."
5. "Error analysis comes before model choice. Here, 59% of the errors needed fresh facts, not a bigger model."

| Red flag | Strong answer |
|---|---|
| "We scored 96%, so we're ready." | "96% on which questions, in which mix, and has the model seen them?" |
| "We'll use a public benchmark." | "It helps me shortlist models. Our own cases decide." |
| "Accuracy went up 2 points, so ship it." | "On 400 cases that can be luck. I'd compare case by case and check each slice." |
| "The model is weak. Let's change it." | "I'd read the failures first. Most were stale rules and a missing order lookup." |

**Bar-raiser follow-up.** *"Your gate set says 90%, and your fresh live sample says 78%. Both are marked by the same people. What do you do?"*

**Answer:** I believe the fresh sample first, because it's closer to today's users. Then I look for the reason in this order.

- **Did the mix change?** I weight both sets the same way. If the gap closes, traffic has moved.
- **Did a slice change?** I compare slice by slice. One new topic, such as a new kind of meal, may explain everything.
- **Has the gate set become too familiar?** After many releases, builders learn its shape even without seeing the questions.
- **Is the key still right?** A changed rule makes fresh answers fail and old cases pass.

While I look, I stop big releases and send the weak slice to people. Afterwards, failures from the fresh sample feed the practice set, and new cases go into the gate.

## Mini-challenges

Try these before you open the answers.

> **Mini-challenge:** A bank's bot is tested with 200 questions: 150 about branch hours (99% right) and 50 about blocked cards (60% right). In real life, 20% of questions are about branch hours and 80% are about blocked cards. What score does the test report show? What will customers feel?

<details><summary>Answer</summary>

The test shows (150 × 0.99 + 50 × 0.60) ÷ 200 = (148.5 + 30) ÷ 200 = **89%**.

Customers feel 0.20 × 99 + 0.80 × 60 = 19.8 + 48 = **68%**.

Same bot, same answers. The mix explains 21 points. The first repair is to add blocked-card cases and show the score by slice.

</details>

> **Mini-challenge:** Your new prompt scores 91 out of 100. The old one scored 88 out of 100 on the same cases. Your manager wants to announce "3% better". What do you check, and what do you say?

<details><summary>Answer</summary>

First, the ranges. 91 of 100 fits a true score of about 84% to 95%. 88 of 100 fits about 80% to 93%. They overlap a lot.

Second, go case by case. Suppose the new prompt fixes 9 cases and breaks 6. A split of 9 to 6 is very ordinary luck.

Third, look at which 6 cases broke. If one is a food-safety case, the new prompt may be worse, even with a higher score.

You can say: "It looks slightly better, and we can't be sure yet. We'll run 300 more cases and check the six that broke."

</details>

> **Mini-challenge:** Your golden set has 300 cases. A colleague wants to use the 20 hardest failures as prompt examples, because "that's where the bot needs help". What can you offer?

<details><summary>Answer</summary>

The wish is good. The problem is only where the examples come from.

- If the 300 cases are the **practice** set, use them. That's what the set is for.
- If they're the **gate** set, don't. Those 20 would look solved forever. Write 20 new examples with the same difficulty and different details, and use those.
- If the gate cases really must move, move all 20 to the practice set and write 20 replacements from fresh chats.

Then run the leak check, so nobody has to remember this conversation.

</details>

## Check your understanding

1. **Why did the old bot score 96 while customers gave it 2.1 stars?**

<details><summary>Answer</summary>

The exam tested other things than customers ask. 62 of 100 questions were about plans and prices, which are only 12% of live chats. 38 questions had leaked into the prompt, and 14 expected answers were out of date. On fresh questions with the live mix, the true score was about 63%.

</details>

2. **What is leakage, and how can you find it?**

<details><summary>Answer</summary>

Leakage means that the system has seen the test question or its answer before the test. You can compare every test case with the prompt, the examples and the training data. Look for shared groups of words, and for close meaning with embeddings. A second test is to ask the same things in new words. Here the score fell from 100% to 76%.

</details>

3. **Why do food rules get 20% of the cases when they're only 9% of the traffic?**

<details><summary>Answer</summary>

Because a mistake there does the most harm, so the team wants a tighter range for that slice. The total is then weighted back to live traffic, so the extra cases don't change the overall score unfairly.

</details>

4. **The better bot scored only 82 on the old exam. Why is that not bad news?**

<details><summary>Answer</summary>

14 answers in the old key were out of date. The new bot gave today's rules, so it lost all 14 marks. With a correct key it scores 82 + 14 = 96. When a better system scores lower, check the test before you blame the system.

</details>

5. **Which is stronger evidence: 40 right out of 40 easy cases, or 360 right out of 400 mixed cases?**

<details><summary>Answer</summary>

The 360 out of 400. It has ten times as many cases, so the range is much narrower. And the cases are mixed like real life. The 40 easy ones only show that easy things are easy.

</details>

6. **When may builders read test cases, and when may they not?**

<details><summary>Answer</summary>

They may read everything in the practice set. That's how they learn what goes wrong. They may not read the gate set, because then the score would measure how well they studied the paper. They get gate results by slice only.

</details>

7. **You see zero wrong answers in 80 food cases. Can you tell the client it never happens?**

<details><summary>Answer</summary>

No. With zero in 80, the true rate could still be up to about 3 ÷ 80 = 3.75%. You can say that none was found in 80 cases, and that people watch live food chats. For stronger proof, add cases and add a hard rule in code.

</details>

8. **What should you do first with 156 wrong answers?**

<details><summary>Answer</summary>

Read them and write one cause next to each. Count the causes and start with the largest. Here, old rules and missing order lookups made 92 of 156, or 59%. That showed the team that they needed fresh facts, not a bigger model.

</details>

## Key takeaways

- **A score is only as good as its questions.** Ask to see the paper before you admire the marks.
- **Match the live mix, then weight.** Show every score by slice, with its case count.
- **Keep three boxes.** Practice for learning, gate for deciding, fresh for staying honest.
- **Answers grow old.** Give each case a rule version and a review date.
- **Use the right measure for the task.** Code checks sums, records check facts, and people check judgement.
- **Give every number a range.** To halve the range, you need four times the cases.
- **Read your failures.** The cheapest way to improve a bot is an afternoon with a pen.

Trilok has a new frame in his reception, by the way. The garland is back too. Inside is the list of 156 wrong answers, with 140 neatly crossed out. "This one," he tells visitors, "is worth the flowers."

## What next?

- **Next:** [Chapter 5 · The judge who loved long answers](#aic-c05). An AI begins to mark the AI. The marks go up, and so does the number of words.
- **Deep dive:**
  - [Coverage: intents, difficulty and risk](#llmops-golden-datasets/h-coverage-intents-difficulty-and-risk)
  - [Comparing two releases: use the pairs](#llmops-golden-datasets/h-comparing-two-releases-use-the-pairs)
  - [RAG evaluation](#llmops-rag-eval)
  - [CI/CD gates for AI](#llmops-cicd-gates)
- **Questions for your team:**
  - Which slice of your live traffic has fewer than 20 test cases today?
  - Who is allowed to change the answer key, and how would you notice that a rule in it has grown old?
- **The whole journey:** [Series map](#aic-story)

## Sources

- NIST/SEMATECH e-Handbook, confidence intervals for a proportion (Wilson method): https://itl.nist.gov/div898/handbook/prc/section2/prc241.htm
- Zhang et al., A Careful Examination of LLM Performance on Grade School Arithmetic (GSM1k): https://arxiv.org/abs/2405.00332
- Northcutt et al., Pervasive Label Errors in Test Sets: https://arxiv.org/abs/2103.14749
- Microsoft Foundry built-in evaluators: https://learn.microsoft.com/azure/foundry/concepts/built-in-evaluators
