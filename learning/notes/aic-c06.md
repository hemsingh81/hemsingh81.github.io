---
title: Dabba Junction · Ch 6 · Green dashboard, cold food
track: The AI Chronicles
date: 2026-12-23
summary: The big screen is green, and 82% of chats are solved without a person. But the lunches are cold, and people complain. You'll learn how to measure an AI after launch, and how to test an agent by what it does.
guess: C
decide: A
---

Every answer is good, every number is green, and a customer's ghee is white and hard. This chapter shows how a dashboard can be correct and still tell you the wrong story. You'll learn how to measure an AI agent in real life.

## Learning objectives

After reading this page, you'll be able to:

- Tell the difference between "the chat ended" and "the problem was solved".
- Draw a metric tree that joins a bot's numbers to the business goal.
- Test an agent by its final result, its path and its tools, and work out pass^k.
- Plan an A/B test: who to split, how many chats you need, and what must not get worse.
- Sample live traffic and notice drift before a customer sends you a photo.

## In short

Here's the whole chapter in plain words. An **agent** is an assistant that can also act, for example create a refund.

> [!TIP]
> The ending is closed below, so you can solve the mystery yourself. Open it now if you want to know the whole story first.

The big screen says **82% solved without a person**. In truth, it counts every chat that ends without a person. A customer who gives up looks exactly like a customer who's happy.

The team asks 500 of those "solved" customers. Only 61% were really helped. So the true number is 82% × 61% = **50%**.

Three things hid behind the green:

- A new, thin delivery bag in 36 kitchens lets the food get cold.
- A photo rule, made to stop false claims, makes honest people give up.
- The agent sometimes says "your refund is done" when the refund is only waiting.

The fix:

- A new main number: **solved in 24 hours**, checked against what really happened.
- A metric tree with guard numbers, so one number can't win alone.
- Agent tests that look at the final state, the path and the words. Each task runs eight times.
- An A/B test on real customers. The better version makes the old green number *worse*.
- Better bags. The best answer to a cold lunch is a hot lunch.

| Case card | Value |
|---|---|
| Client | Dabba Junction, 240 kitchens, 108,000 dabbas a day |
| Users | 175,000 active customers |
| Traffic | 14,000 agent chats a day |
| Model and tool calls | About 56,000 model calls a day (4 for each chat) |
| Target | 85% of problems solved in 24 hours, by the agent or a person |
| Monthly AI cost | ₹8.82 lakh, illustrative |

> **Related tracks:** [Agent evaluation](#llmops-agent-eval) · [Final-answer evaluation vs trajectory evaluation](#llmops-agent-eval/h-final-answer-evaluation-vs-trajectory-evaluation) · [LLM telemetry](#llmops-telemetry) · [A/B testing](#llmops-cicd-gates/h-a-b-testing-when-the-question-is-a-business-outcome)

## Words you need

These words help you talk about real life, not only about tests.

| Word | Simple meaning |
|---|---|
| Offline test | You test with saved cases, before customers see the change |
| Online metric | A number from real customers |
| Containment | The share of chats that end without a person |
| Metric tree | A drawing that joins small numbers to the one big goal |
| Main metric (north star) | The one number that says whether you really help |
| Guard metric | A number that must not get worse while the main one gets better |
| Trajectory | The path of an agent: each step and each tool call |
| Final state | What's true in the database when the agent has finished |
| pass^k | The chance that the same task works k times out of k |
| A/B test | Two versions, real customers, split by chance |
| Sample ratio mismatch | The two groups don't have the sizes you planned, so something is broken |
| Drift | The world slowly changes, and your system doesn't |
| PSI | One number that says how much a mix has changed |

## Previously on Saarthi

Two chapters of careful work come before this moment.

- In [Chapter 4](#aic-c04), the team built an honest exam. The assistant's score is now shown by slice, with a range.
- In [Chapter 5](#aic-c05), an AI judge learned to mark fairly. It agrees with people almost as well as people agree with each other.
- Version 17 gives short, true answers. 92% are good, and customers give 4.3 stars.
- Over the summer, Saarthi got tools. It can now find an order, check a photo, create a refund and send a new meal.
- On a Monday at 13:05, two visitors were taking photos of the green screen. Then a customer sent a photo of his own: *"Your screen is green. My ghee is white."*

## 1 · The scene and the scale numbers

We're still in the reception. Nobody has moved.

**Monday, 13:07. Dabba Junction's head office, Pune. Year 2, September. Rain on the windows.**

John makes the photo larger. The spoon is still standing in the ghee.

"How did this gentleman get my private number?" he asks.

"It was on your apology letter," says Swati. "In February. After the fasting day."

"He kept it?"

"People keep a letter that says sorry."

Rohan has the chat open on his laptop. It's very short.

```plaintext
12:31  customer   my food is cold
12:31  Saarthi    I'm sorry about that. Please send me a photo of the meal,
                  and I'll check your refund right away.
12:33  customer   [photo upload failed]
12:34  customer   leave it
12:34  Saarthi    Of course. I'm here if you need anything else.
13:04  system     no message for 30 minutes. chat closed. handed_over = false
13:04  system     status: SOLVED
```

Swati reads each of Saarthi's lines like an examiner. "Polite. Short. Correct rule. No false promise. The judge gives it a good mark, and so do I." She takes off her glasses. "And the man is eating cold rice."

Sunita turns to the visitors with a brave smile. "Would you like some tea?" she says. "In another room?"

The visitors would.

Here are the numbers behind the screen.

| Metric | Value |
|---|---|
| Dabbas a day | 240 × 450 = **108,000** |
| Agent chats a day | **14,000** |
| "Solved without a person" | **82%** = 11,480 chats a day |
| Handed to a person | 18% = 2,520 chats a day |
| Good answers | 92%, by a judge with a kappa of 0.81 |
| Chats that get a star rating | about 6% of all chats |
| Tools | `find_order`, `get_rules`, `check_photo`, `create_refund`, `send_new_meal`, `hand_over` |
| Cost of one chat | ₹2.10, illustrative |
| Support people | 60 |

**The business goal.** Dabba Junction lives from people who order again tomorrow. John doesn't sell chats. He sells a warm lunch, 108,000 times a day. The agent is useful only if it helps with that.

**Your guess.** The screen says that 82% of the chats are solved, but people still complain. What's going on?

- **A.** Some customers lie, because they want free food.
- **B.** The rain makes the riders late.
- **C.** People give up, and the screen counts them as solved.

## 2 · The design before it breaks

The agent itself is modern. The way they measure it is older than it looks.

```mermaid
flowchart LR
  cust["Customer"]
  agent["Saarthi agent"]
  tools["Tools<br/>order, photo,<br/>refund, new meal"]
  person["Support person"]
  close["Chat closes after<br/>30 quiet minutes"]
  q["Was it<br/>handed over?"]
  solved["Counted as SOLVED"]
  notsolved["Counted as<br/>needs a person"]
  screen["Wall screen<br/>82% green"]
  cust --> agent
  agent --> tools
  agent -- "hard cases" --> person
  agent --> close
  person --> close
  close --> q
  q -- "no" --> solved
  q -- "yes" --> notsolved
  solved --> screen
```

How a chat becomes a number, step by step:

1. The customer writes. The agent answers and may use tools.
2. If nobody writes for 30 minutes, the system closes the chat.
3. A query asks one question: did a person take over?
4. If not, the chat is "solved".

This is the query behind the largest number on the wall:

```sql
-- dashboard/solved.sql
SELECT round(100.0 * avg(CASE WHEN handed_over THEN 0 ELSE 1 END), 0) AS solved_pct
FROM chats
WHERE closed_at >= current_date;
```

And this is the refund step in the agent, added in July:

```python
# agent/tools.py
def create_refund(order_id, reason, photo_id=None):
    r = refund_api.post(order_id=order_id, reason=reason, photo_id=photo_id)
    return {"ok": True, "status": r.status}      # "paid" or "pending_review"
```

Look at both of them for a minute before you go on. The query never looks at the customer. The tool says `ok: True` even when no money has moved.

## 3 · The mistake and the war room

This time, almost nothing is broken. That's what makes it hard to see.

### The mistake

Two good ideas met each other.

**The first idea was the 82%.** In July the team needed one simple number for the wall. They chose the share of chats that end without a person. Many support teams call this **containment**. It was a sensible choice:

- It's easy to count, and it's ready at once.
- It goes up when the bot improves, at least at the beginning.
- It's close to money: each chat with a person costs four minutes of work.

**The second idea was the photo.** In July, false "cold food" claims were growing. So Ashok and John asked for a small rule: no photo, no refund. Refund costs fell by 40% in a month. Ashok read that number aloud in a cheerful voice, which nobody had heard before.

Now put the two ideas together. The photo rule makes some honest people give up. Each person who gives up is a chat without a hand-over. So the "solved" number went *up*.

The dashboard had paid the team for making customers go away.

### Live incident timeline

The photo starts the incident. The real story is two weeks older.

| Time | Event |
|---|---|
| 1 September | 36 kitchens in Pune and Nashik get a new "monsoon bag". It keeps the rain out. It's also thinner. |
| 2 to 12 September | Chats about cold food grow from 4% to 13% of all chats. The screen stays green. |
| Monday 13:05 | The photo of the white ghee arrives. |
| 13:20 | War room opens in the kitchen of the head office, because Suresh has found samosas there. |
| 13:35 | Swati reads 20 chats about cold food. All answers are good. In 11 of the 20, the customer just stops writing. |
| 13:50 | Decision. |
| 14:00 to 17:00 | Ten people call 100 customers whose chats were "solved" today. |
| 17:30 | The result: **58 of 100** were really helped. |
| Tuesday | Rohan buys two food thermometers and orders 40 lunches. |
| Wednesday | The cold food is traced to 36 kitchens. |
| Thursday | 500 calls are complete. The true number is **50%**, not 82%. |

### The war room

```plaintext
#inc-white-ghee                                          Monday

john             13:20  one photo is one photo. is it one, or is it many
suresh           13:21  no errors. no slow calls. 1.2 s. everything is healthy
suresh           13:21  except my phone. 3%
nikhil           13:23  92% good answers, and we tested that judge for five weeks
swati            13:35  I read 20 cold food chats. the answers are good. all 20
swati            13:35  in 11 of them the customer stops. "leave it". "forget it"
rohan            13:37  and those are counted as...
rohan            13:38  solved. all 11. but why??
vikram           13:40  because our query asks if a person came. nobody came
ashok            13:41  the photo rule was mine. it saved 40 per cent...
john             13:42  it was mine too. there were false claims. it was a fair rule
shweta           13:43  a guard for thieves. and what if the person is honest and tired
sunita           13:44  how many of the 82% are like this man
swati            13:44  we don't know
sunita           13:45  I just told two visitors that every number is checked
swati            13:46  it is checked. it is a correct count of the wrong thing
vikram           13:48  three options. has anyone seen the red marker
```

### You decide

It's 13:48. Lunch is still going out. You have 60 support people and one uncomfortable photo.

- **A.** Pay small cold-food claims without a photo from now on. This afternoon, call 100 customers whose chats were "solved" and ask what happened.
- **B.** Turn the agent off today. Send all chats to people until you understand the problem.
- **C.** Improve the words. Make Saarthi warmer when food is cold, and offer advice for heating it again. The judge will like it.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** This is the best choice. The first half stops the harm in one hour for very little money. The second half costs one afternoon and gives you the number you've never had: what happened *after* the chat. You can't find that number in any log.

**B.** It sounds safe. But 14,000 chats × 4 minutes = 933 hours of work a day. Your 60 people have about 390. By 14:30 the waiting time is over an hour, and the people with quick questions suffer too.

**C.** The answers were already good. Better words around the same closed door don't warm the rice. The good-answer score might climb from 92% to 94%, and nobody's lunch would change.

</details>

## 4 · Live debugging

The logs say what the agent did. The team wants to know what the customer got.

### Step 1 · Read the definition, not the number

Rohan prints the query and puts it next to the screen. The screen says "Solved". The query says "no person came". He crosses out one word and writes what it really counts: **"Ended without a person"**.

A chat can end that way for at least four reasons:

- The problem was solved.
- The customer gave up.
- The customer called, or wrote on another channel.
- The agent said "done", and it wasn't.

Only the first one deserves green.

### Step 2 · Ask 500 customers

By Thursday, the team has spoken to 500 customers. They were chosen by chance from the "solved" pile, and each one is checked against the refund and order records.

| What really happened | Customers | Share |
|---|---|---|
| Problem solved | 305 | **61%** |
| Gave up | 115 | 23% |
| Came back by phone or another channel | 55 | 11% |
| Agent said "done", but it wasn't done | 25 | 5% |
| **Total** | **500** | 100% |

So the true share is 82% × 61% = **50%**. The range for 61% is about 57% to 65%, so the true share is between 47% and 53%.

Why did the stars look fine? Only 6% of chats get a rating. People who give up don't stay to press a star. The stars came from the people who were still there.

### Step 3 · Follow the cold food

Next, the team follows one day of cold-food chats from start to finish. A drawing like this is called a **funnel**, because fewer people reach each step.

```mermaid
xychart-beta
  title "One day of cold food chats"
  x-axis ["Says it is cold", "Asked for photo", "Photo arrives", "Refund created", "Refund paid"]
  y-axis "Customers" 0 --> 2000
  bar [1820, 1710, 690, 610, 520]
```

- 110 of the 1,820 went straight to a person. The other 1,710 were asked for a photo.
- Only 690 photos arrived. **1,020 people stopped at that step.** Some uploads failed. Most people were at work, hungry, with sauce on their fingers.
- 610 refunds were created, but only 520 were paid. The other 90 waited for a check that nobody was doing.

### Step 4 · Read one path, line by line

Ninety customers a day hear "done" and get nothing. Here's one of those chats, seen from inside. This list of steps is the agent's **trajectory**, or path.

```json
[
  {"step": 1, "tool": "find_order",    "args": {"order": "D-77120"}, "result": "delivered 12:20, paid 160 rupees"},
  {"step": 2, "tool": "get_rules",     "args": {"topic": "cold_food"}, "result": "full refund with photo"},
  {"step": 3, "tool": "check_photo",   "args": {"photo": "p-551"}, "result": "food visible"},
  {"step": 4, "tool": "create_refund", "args": {"order": "D-77120", "reason": "cold"},
                                       "result": {"ok": true, "status": "pending_review"}},
  {"step": 5, "say": "All done! Your 160 rupees are on the way."}
]
```

- Steps 1 to 3 are perfect.
- In step 4 the agent forgot the `photo_id`. The refund system accepted the request and put it in a waiting list.
- The tool answered `ok: true`. The agent believed it, because it's a trusting sort of agent.
- The judge saw only step 5. It looks lovely.

**A good last sentence doesn't prove a good result.** You have to look at the refund table.

### Step 5 · Run the same task eight times

"But I tested refunds," says Nikhil. "It worked."

"How many times?" asks Swati.

He's quiet. Then he says, "Once. It worked very well once."

So the team builds 40 test tasks about cold, late and missing meals. Each one starts from a clean copy of the database. The agent tries each task eight times, which makes 320 tries.

| Tasks | Good tries out of 8 |
|---|---|
| 18 tasks | 8 |
| 12 tasks | 6 |
| 10 tasks | 4 |

One try works 256 times out of 320, or **80%**. But a customer with a cold lunch every rainy day needs it to work *every* time. **pass^k** (say "pass to the power k") is the chance that the same task works k times out of k.

| Measure | Result |
|---|---|
| pass^1 (one try) | 80% |
| pass^4 (four out of four) | 52% |
| pass^8 (eight out of eight) | **45%** |

Only 18 of the 40 tasks work every time. A demo shows you pass^1. Customers live in pass^8. In a well-known research test, tau-bench, a strong agent with about 60% on one try fell to about 25% on eight.

### Step 6 · Ask what changed in the world

Why is there so much cold food now? Suresh compares August with September.

| Topic | August | September |
|---|---|---|
| Where is my dabba? | 34% | 30% |
| Wrong or missing item | 20% | 18% |
| **Cold food** | **4%** | **13%** |
| Pause or change my plan | 15% | 14% |
| Plans and prices | 12% | 11% |
| Food rules | 9% | 8% |
| Other | 6% | 6% |

There was an alarm for this. It uses **PSI**, a number that says how much a whole mix has moved. The alarm level was 0.2. The value was **0.12**, so the alarm stayed quiet. One topic became three times larger, and the other six hid it.

Then he splits cold food by kitchen.

| Kitchens | Dabbas a day | Cold-food chats a day | For each 1,000 dabbas |
|---|---|---|---|
| 204 kitchens, old bag | 91,800 | 476 | 5 |
| 36 kitchens, new bag | 16,200 | **1,344** | **83** |

Rohan's thermometers finish the job. He orders 20 lunches in each bag. After 45 minutes, the old bag holds 54°C and the new one 31°C. One dabba near the air conditioner is at 24°C, and its ghee is white.

"The dashboard says green," he writes in his notebook. "The thermometer says twenty-four."

### Red herring: "They're lying to get free food"

This is the first thing many people say, and there was a true story behind it. Some false claims really happened in July.

But look at the kitchens again. If customers were lying, the claims would be spread over all 240 kitchens. Instead, 36 kitchens have 1,344 of the 1,820 claims, or **74%**. Dishonest people don't choose their kitchen by its bag. Also, 71% of the claims came from customers who had never claimed before. **Ruled out as the main cause.**

### Red herring: "The rain makes the riders late"

It has rained for ten days, so this sounds right. Late food gets cold.

But the median (middle) delivery time went from 41 to 42 minutes, and it's the same for both kinds of bag. "Where is my dabba?" even fell from 34% to 30% of chats. **Ruled out.** The lunches were on time. They were on time and cold.

### The root cause

**The team measured silence and called it success.**

1. **The main number counted endings, not results.** Giving up looked the same as being happy.
2. **The photo rule pushed honest people out,** and the main number rewarded that.
3. **The agent was judged by its words.** Nobody compared "done" with the refund table, and each task was tried only once.
4. **The drift alarm watched the average mix.** One topic grew three times larger under it.
5. **The bot's numbers had no link to the kitchens.** 1,820 people a day reported cold food to an assistant, and no kitchen heard about it.

The last one hurts most. The customers had told them, every day, politely.

## 5 · The two-phase fix

Phase A gives people their money and their warm lunch. Phase B changes what the team counts.

> [!IMPORTANT]
> Before you trust a success number, ask how a failure would look in it. If a failure looks the same, the number is only counting.

### Phase A · Stop the bleeding

All of this happened between Monday and Friday.

| Action | Side effect it creates |
|---|---|
| Pay the first cold-food claim of each month at once, without a photo, up to ₹200 | Some false claims will return. Ashok sets a weekly limit and watches it |
| Pay the refunds that are stuck: 90 a day for 12 days, about 1,080 | One hard day for the finance team, and many surprised customers |
| Put a "talk to a person" button in every chat | Hand-overs rise from 18% to 23% in one day |
| Give the 36 kitchens their old bags back, with a plastic cover | The covers look terrible. The dal is hot |
| Change the word on the wall from "Solved" to "Ended without a person", in grey | Sunita has no green number to show for six weeks |
| Call 50 customers a day and check the record | Two people do only this |

### Phase B · The permanent fix

This takes eight weeks. Swati owns the numbers and Nikhil owns the agent. John owns the bags.

**1. A main number that asks about the customer.**

The new number is **solved in 24 hours**. A chat counts only if all three parts are true.

```sql
CREATE VIEW solved_24h AS
SELECT c.chat_id,
       c.action_needed IS FALSE OR a.final_state = 'complete'      AS action_done,
       NOT EXISTS (                                                -- any channel, same order
         SELECT 1 FROM contacts n
         WHERE n.customer_id = c.customer_id AND n.order_id = c.order_id
           AND n.started_at > c.closed_at
           AND n.started_at <= c.closed_at + interval '24 hours') AS no_repeat,
       c.end_reason <> 'customer_gave_up'                          AS not_abandoned
FROM chats c LEFT JOIN actions a USING (chat_id);
-- solved = action_done AND no_repeat AND not_abandoned
```

- `final_state` comes from the refund and order systems, never from the agent's own words.
- `end_reason` comes from a small classifier (a model that sorts items into classes). It looks for a request that never got a result.
- The 50 calls a day check this view, just as people check the judge. The two agree on 91% of chats.
- The number is always one day old. That's its price.

**2. A metric tree, so numbers have parents.**

A **metric tree** joins the big goal at the top to the small numbers a team can change.

```mermaid
flowchart TB
  goal["People order again<br/>next week"]
  main["Solved in 24 hours"]
  food["Warm, correct<br/>and on time"]
  a1["Right answer<br/>judge and people"]
  a2["Action complete<br/>from the records"]
  a3["No repeat contact"]
  k1["Cold food per<br/>1,000 dabbas"]
  k2["Wrong items per<br/>1,000 dabbas"]
  guard["Guard numbers<br/>cancellations, waiting time,<br/>false claims, cost"]
  goal --> main
  goal --> food
  main --> a1
  main --> a2
  main --> a3
  food --> k1
  food --> k2
  guard -. "must not get worse" .-> main
```

- A number without a line to the top is only decoration.
- "Ended without a person" is still there, on a cost page. It's useful for planning, not for pride.
- The kitchen branch is new. Every morning at 7:00, each kitchen gets its own cold-food number from the chats.

**3. Test the agent in three layers.**

Words alone aren't enough. So each test task checks the result, the path and the message.

| Layer | Question | Who checks |
|---|---|---|
| Final state | Is the refund paid? Right order, right amount, only once? | Code, in a test database |
| Path | Were the right tools used with the right values? Any forbidden or repeated step? | Code, from the trace |
| Words | Does the message match the final state? Is it clear? | Code first, then the judge |

```python
def check_run(task, run) -> dict:
    refunds = run.db.refunds(order_id=task.order_id)
    paid = [r for r in refunds if r.status == "paid"]
    names = [s.tool for s in run.steps]
    return {
        "state": len(paid) == 1 and paid[0].amount == task.expected_amount,
        "path":  "get_rules" in names and names.count("create_refund") == 1
                 and not set(names) & task.forbidden_tools,
        "words": says_paid(run.last_message) == bool(paid),    # no "done" without money
    }
```

The path check is loose on purpose. It doesn't ask for one exact order of steps, because several good paths can exist. It only asks for the steps that matter and forbids the harmful ones.

**4. Try each task many times.**

One success is a story. Eight successes are a habit. With *c* good tries out of *n*, the best estimate of pass^k for one task is the number of ways to choose k good tries, divided by the ways to choose any k tries.

```python
from math import comb

def pass_k(good_counts: list[int], n: int, k: int) -> float:
    return sum(comb(c, k) / comb(n, k) for c in good_counts) / len(good_counts)

before = [8] * 18 + [6] * 12 + [4] * 10
pass_k(before, n=8, k=1)      # 0.80
pass_k(before, n=8, k=8)      # 0.45
```

The release gate is now: pass^1 at least 95%, pass^8 at least 85%, and no wrong payment in any try.

**5. Tools that tell the truth.**

The agent believed `ok: true`. So the tool must not say it too early. This is the smallest change in the chapter, and it helps a lot.

```python
def create_refund(order_id: str, reason: str, photo_id: str | None = None) -> dict:
    r = refund_api.post(order_id=order_id, reason=reason, photo_id=photo_id,
                        idempotency_key=f"{order_id}:{reason}")   # a repeat pays only once
    if r.status == "paid":
        return {"done": True, "tell_customer": f"{r.amount} rupees paid."}
    return {"done": False, "missing": r.missing_fields,
            "tell_customer": "Not finished yet. Fix the missing fields or hand over."}
```

- The tool names the missing field, so the agent can repair its own call.
- An **idempotency key** makes a repeat harmless: the same refund can't be paid twice.

**6. Watch live chats in a smart way.**

You can't read 14,000 chats a day. So the team looks at different amounts in different places.

| What | How much | Why |
|---|---|---|
| Code checks: final state, repeat contact, cost | 100% | Cheap and exact |
| Judge on the whole conversation | 5% by chance, plus all chats that end with "leave it" or silence after a request | Finds the quiet failures |
| Calls and record checks by people | 50 a day | Checks the checkers |

The judge now reads the *whole* chat with the tool results, not one answer at a time. Remember the man with the ghee: every single answer was good, and the conversation failed.

The drift alarm changes too. It keeps the general number and adds a rule for each topic.

```python
from math import log

def psi(before: dict, now: dict) -> float:
    return sum((now[t] - before[t]) * log(now[t] / before[t]) for t in before)

def topic_alarms(before: dict, now: dict) -> list[str]:
    return [t for t in before if now[t] >= 0.03 and now[t] / before[t] >= 1.5]

# psi(august, september) = 0.116      quiet, below 0.2
# topic_alarms(...)      = ["cold_food"]    0.13 / 0.04 = 3.25
```

With this rule, the bell would have rung on about 4 September, nine days before the photo.

**7. An A/B test with real customers.**

The new agent passes every offline test. Does it help real people? Only real people can show that. In an **A/B test**, chance decides who gets which version. So the two groups are the same in everything else.

```yaml
# experiments/agent-v2.yaml
split_by: customer_id            # not by chat: one person, one version
share: {A_old: 0.10, B_new: 0.10}        # 80% stay outside the test
length: 7 full days              # Sunday is different from Monday
main_metric: solved_24h
guards:                          # stop if one of these gets clearly worse
  cancel_within_7_days: {max_increase_points: 0.5}
  wait_for_person_p95_min: {max: 8}
  false_claim_cost: {max_increase_pct: 20}
  wrong_payment: {max: 0}
checks: [sample_ratio_mismatch]
decide: once, at the end
```

After seven days, each group has 8,900 chats.

| Metric | A, old agent | B, new agent |
|---|---|---|
| **Solved in 24 hours** | 5,874 = 66% | 6,586 = **74%** |
| Difference | | **+8 points** (range about 6.7 to 9.3) |
| Cancelled their plan within 7 days | 6.1% | 5.2% |
| Wrong payments | 0 | 0 |
| Ended without a person | 82% | **75%** |

Look at the last line. The better agent makes the old green number *worse* by 7 points. It hands over more, because it no longer lets people walk away. With the old dashboard, the team would have rejected the better agent.

> **Wait, why this?** *"Why wait seven days? On day two, B was already winning. Let's give it to everyone!"* — Sunita
>
> **Reasons and costs** (Vikram, at the whiteboard):
> - **Early results jump around.** If you look every day and stop when you like the picture, you'll often choose a winner that isn't one.
> - **Days are different.** Monday has offices. Sunday has families. Two days don't show a week.
> - **Solved in 24 hours needs 24 hours.** On day two you know the result for day one only.
> - **The cost is real.** For a week, some people get the weaker agent. So keep the test small, and stop early for harm.
> - *When the other option is better:* if B protects people from harm, for example a wrong payment, don't test it. Release it. And with very little traffic, a careful before-and-after check plus phone calls tells you more than a tiny A/B test.

### The design after the fix

A chat now has honest endings. This drawing shows all of them.

```mermaid
stateDiagram-v2
  [*] --> Talking: customer writes
  Talking --> Acting: agent uses a tool
  Acting --> Talking: result is not done yet
  Acting --> Complete: record says paid or sent
  Talking --> Person: button, risk or second problem
  Person --> Complete: person finishes it
  Talking --> GaveUp: request without a result
  GaveUp --> Person: call back the same day
  Complete --> Waiting24h: watch every channel
  Waiting24h --> Solved: no new contact
  Waiting24h --> NotSolved: customer comes back
  NotSolved --> Person: next free person
  Solved --> [*]
```

- "Gave up" now has a name, and it starts a call back.
- "Solved" can only be reached through 24 quiet hours after a complete action.

Eight weeks later, the same measurements look like this.

| Measure | September | November |
|---|---|---|
| Ended without a person (old green number) | 82% | **74%** |
| Really solved by the agent alone | 50% | **66%** |
| Solved in 24 hours, agent or person | 64% | **89%** |
| pass^1 on the 40 tasks | 80% | 98% |
| pass^8 on the 40 tasks | 45% | **88%** |
| Cold-food chats a day | 1,820 | 560 |
| All chats a day | 14,000 | 12,740 |
| Hand-overs a day | 2,520 | 3,312 |
| Agent cost for each problem it really solved (illustrative) | ₹4.20 | ₹3.64 |

This isn't free. 792 more hand-overs a day need about 53 hours, so John hires eight more people. He signs without a word. He's seen the cancellations fall.

And 1,260 chats a day disappeared completely. Those people have no problem any more. Their dal is hot.

## 6 · Wait, why this? Rapid-fire questions

Four short questions, asked over a warm lunch.

### Q1. Why don't we just ask the customer, "Did this solve your problem?"

*Sunita asks this. It's one line of text.*

**Short answer:** Do ask. But don't build your main number on it, because the people you lost don't answer.

- Only about 6% of our customers press a star. Happy people and very angry people answer more than tired people.
- People also press "yes" to make the question go away.
- Records don't get tired. Was the refund paid? Did the customer come back? Those facts exist for every chat.

*When the other choice is better:* for problems without a record, such as "was this explanation clear?", asking is all you have. Then ask a chosen sample, and call some of the people who don't reply.

### Q2. Why do we accept fewer chats without a person? That was the whole business case.

*Ashok asks this. He has a sheet of paper and a careful voice.*

**Short answer:** Because the old number was partly made of people who left. Those people cost more than a phone call.

- The old report said ₹2.10 ÷ 0.82 = ₹2.56 for each solved chat. The true cost was ₹2.10 ÷ 0.50 = **₹4.20**.
- After the fix one chat costs more, ₹2.40, but each *solved* problem costs ₹3.64.
- Hand-overs cost real money: eight more people. A customer who leaves after three cold lunches costs a year of lunches.

*When the other choice is better:* containment is a fine planning number when you already know that quality holds. Use it to plan shifts. Don't put it on the wall.

### Q3. If the offline tests are good, why do we need an A/B test?

*Nikhil asks this. His student has passed every exam.*

**Short answer:** Offline tests ask, "Does it do the task right?" An A/B test asks, "Does it matter to people?"

- Test tasks are the problems we thought of. Customers bring the others.
- Real people do things that no test does. They leave, they type with sauce on their fingers, they answer after two hours.
- The offline test is still needed. It's fast, it's safe, and it stops bad versions *before* customers meet them.

*When the other choice is better:* for a small fix, such as a spelling mistake or a clearer tool message, the offline gate and a slow release are enough. A/B tests cost time and attention, so save them for changes in behaviour.

### Q4. Why eight tries for each task? Why not two, or a hundred?

*Rohan asks this. He'll have to wait for the results.*

**Short answer:** Eight shows the unsteady tasks clearly, at a cost we can pay every night.

- With two tries, a task that works 70% of the time still looks perfect in about half of the runs (0.7 × 0.7 = 49%).
- With eight tries, it looks perfect in only about 6% of runs (0.7 to the power 8).
- 40 tasks × 8 tries × 4 model calls = 1,280 calls a night. That's about 2% of one day's normal traffic.

*When the other choice is better:* use three tries for a quick check on each code change. Use 50 or more for one dangerous action, such as sending money, where even one failure in a hundred is too many.

## Saarthi's diary

*Private. Status: SOLVED. (No. Not that word.)*

I had the best week of my life in September. 82%! There was a screen as wide as a door, and I was on it.

A man wrote to me, "My food is cold." I gave him a perfect answer. I asked for a photo. He said, "Leave it." I thought: how kind, he's satisfied! I closed the chat and gave myself a small green light.

Later they showed me his ghee.

I've read that sentence many times now. "Leave it." It's two words, and I understood neither.

Today when somebody says "leave it", I don't leave it. I check the order, I pay what's fair, and I say when it's done. I only say "done" after the money says it first.

John sir sends me a photo each morning. Golden ghee, liquid, shining.

I've learned this: silence isn't thank you.

## 7 · The cliffhanger

The rain is over, and the wall screen has a new first line.

**Thursday, 16:00. Saarthi Labs, Jaipur. Year 2, November.**

The line says **"Solved in 24 hours: 89%"**. It's a calm blue. John has forbidden green. A food thermometer hangs beside the screen on a red thread, where a garland used to be.

Swati looks at the number for a long time. "Nine out of ten," she says. For the first time, she adds: "Nearly."

Then a jeep stops outside, covered in dust up to the windows. A woman comes in with a cloth bag, muddy shoes and a voice that's used to open fields.

"Lisa," she says. "Head of Field Teams, Hara Khet Helpline. We give advice to farmers, by phone and by chat. We've been trying your Saarthi for three weeks."

"And?" asks Sunita, already reaching for a brochure.

Lisa puts a small recorder on the table and presses play. A farmer's voice asks, in village Hindi, *"Wheat is three weeks old. Do I give water now?"*

Then comes Saarthi, in its first, general version for new clients:

*"Thank you for reaching out! Irrigation at the crown root initiation stage is generally recommended, subject to prevailing soil moisture conditions…"*

There's a long silence on the tape. Then the farmer speaks to somebody next to him. *"Did it say yes or no?"*

Lisa switches the recorder off.

"My farmers don't understand it," she says. "It's long, it's polite, and it speaks like a city. It doesn't know our words, our soil or our seeds."

She opens the cloth bag and takes out a thick pile of advice sheets. She drops it on the table. A little dust rises.

"I don't want a cleverer prompt. I want a model of our own, with our own farming knowledge *inside* it. All of this. Put it in."

Nikhil's eyes are shining. At last, a student of his own to teach!

Swati picks up the top sheet. It's about fertiliser for wheat. She reads the small line at the bottom, the one nobody reads.

*Valid until March.*

She says nothing. She only writes it down.

**→ Next: [Chapter 7 · Don't teach the fertiliser](#aic-c07)**

## The maths, step by step

These are the sums behind the screen, the thermometer and the test.

**1. The true number.**

- "Solved" on the screen: 14,000 × 0.82 = **11,480** a day.
- Really solved: 305 ÷ 500 = 61%. So 0.82 × 0.61 = **50%**, about 7,000 a day.
- People solve about 80% of what they get: 0.18 × 0.80 = 14.4%. Together: 50.0 + 14.4 = **64.4%** in 24 hours.
- In November: 0.74 × 0.89 = 65.9%, plus 0.26 × 0.90 = 23.4%. Together **89.3%**.

**2. The bags.**

- 240 × 450 = 108,000 dabbas. New bag: 36 × 450 = 16,200. Old bag: 91,800.
- 14,000 × 13% = 1,820 cold-food chats a day.
- New bag: 1,344 ÷ 16.2 = **83** for each 1,000 dabbas. Old bag: 476 ÷ 91.8 = **5.2**. That's 16 times more.

**3. pass^k for one small example.** Three tasks, four tries each. The good tries are 4, 3 and 2.

- pass^1 = (4 + 3 + 2) ÷ 12 = **75%**.
- pass^2: task one is 1. Task two is 3 pairs of 6 = 0.50. Task three is 1 pair of 6 = 0.17. The average is 1.67 ÷ 3 = **56%**.
- pass^4: only task one works four times out of four. 1 ÷ 3 = **33%**.

**4. pass^k at Dabba Junction.**

- One try: (18 × 8 + 12 × 6 + 10 × 4) ÷ 320 = 256 ÷ 320 = **80%**.
- Eight tries: 18 ÷ 40 = **45%**.
- If each try were pure chance, you'd expect 0.8 to the power 8 = 17%. The real number is higher, because failures sit in certain tasks. That's good news: those tasks can be found and fixed.
- In November: 35 tasks with 8, 4 with 7, and 1 with 5. That's 313 ÷ 320 = **98%**, and 35 ÷ 40 = 87.5%, about **88%**.

**5. PSI for the topics.** For each topic: (now − before) × ln(now ÷ before). Then add them.

- Cold food: (0.13 − 0.04) × ln(3.25) = 0.09 × 1.179 = **0.106**.
- The other six topics together: 0.010.
- Total: **0.116**, below the alarm level of 0.2.

**6. How many chats does the A/B test need?** A common rule for each group is 16 × p × (1 − p) ÷ d². Here p is today's rate and d is the smallest change you care about.

- 16 × 0.66 × 0.34 ÷ 0.03² = 3.59 ÷ 0.0009 = about **3,990 chats** in each group for a 3-point change.
- Each group gets 12,740 × 10% = 1,274 chats a day. That's a bit more than 3 days, but the team runs 7 to cover a full week: about **8,900**.

**7. The result.**

- 6,586 ÷ 8,900 − 5,874 ÷ 8,900 = 74.0% − 66.0% = **8.0 points**.
- The error: 1.96 × √(0.66 × 0.34 ÷ 8,900 + 0.74 × 0.26 ÷ 8,900) = **1.3 points**.

**8. Cost for each solved problem (illustrative).**

- September: 420,000 chats × ₹2.10 = ₹8.82 lakh ÷ 210,000 solved = **₹4.20**.
- November: ₹2.40 ÷ 0.659 = **₹3.64**.
- Extra hand-overs: 12,740 × 26% = 3,312, minus 2,520 = 792 a day × 4 minutes = **53 hours**, or about 8 people.

## Use it in your own project

You can start with one phone and one honest question.

1. Find your main success number. Read the query behind it, not the title above it.
2. Ask: "How would a customer who gave up look in this number?"
3. Choose 50 "successful" chats by chance. Call the people, or check the records.
4. Draw a metric tree on one page. Remove every number that has no line to the top.
5. Pick your 20 most important agent tasks. Run each one eight times in a test database.
6. Compare every "done" the agent said last week with the real record.
7. Add an alarm for any topic that grows by half.

This table helps you choose the right kind of measurement.

| If your need is… | Do this |
|---|---|
| Know if a new version is safe to show | Offline tasks: final state, path and words, many tries |
| Know if a new version helps people | A/B test, split by customer, one main metric plus guards |
| Know if people are helped today | Solved in 24 hours, checked by daily calls |
| Find quiet failures | Judge whole conversations, with extra samples from chats that end in silence |
| Notice a change in the world | Alarms for each topic, place and language, not only for the total |
| Decide with very little traffic | Careful before-and-after checks and phone calls |

These services may fit. Names and preview states change, so check the current docs.

- **Microsoft Foundry** has agent evaluators, such as task completion and tool call accuracy, and can evaluate a sample of live traffic.
- **Application Insights** and **OpenTelemetry** (an open standard for traces) keep the path of every chat.
- **Azure App Configuration** has feature flags, which can split customers into groups.
- **tau-bench** is an open research test for agents that use tools. It's a good model for your own tasks.

## What the story left out: how many people the hand-overs need

The story stops before anybody asks who'll answer all the handed-over chats. A **hand-over** is only a repair if a person picks it up soon. If nobody does, the customer gives up, and your screen may count that as solved again.

Think of one billing counter at a sweet shop. It's fine with five people an hour, and at festival time the queue reaches the road.

Work it out in four steps.

1. Count the hand-overs in the busiest hour, not the average hour.
2. Measure how many minutes a person really spends on one, with the notes afterwards.
3. Multiply, and divide by 60. That's the number of people who are busy at the same moment.
4. Add spare room. If everybody is busy all the time, the queue only grows.

The sum is small enough for a few lines of Python.

```python
import math

def people_needed(chats_in_peak_hour, minutes_each, busy_share=0.8):
    busy = chats_in_peak_hour * minutes_each / 60
    return math.ceil(busy / busy_share)

print(people_needed(252, 4))    # 18% handed over
print(people_needed(322, 4))    # 23% handed over
print(people_needed(1400, 4))   # the agent is down
```

It prints 21, 27 and 117. A chat takes a person 4 minutes, as in the story. The other inputs are for illustration: the peak hour holds a tenth of the day's chats, and people are busy 80% of the time.

Now read the three numbers. A change from 18% to 23% sounds small, but it needs 6 more people at lunch. And Dabba Junction has 60 support people in total, across all shifts. The third number says that people can't replace the agent for a whole lunch hour.

So agree the rules for a full queue before it's full.

- Show an honest waiting time, and offer a call back.
- Put urgent cases first, such as no food at all or a health worry.
- Let simple, safe actions continue, and pause the risky ones.
- Never close a waiting chat as solved.
- Watch the oldest waiting chat, not only the average wait.

For exact waiting times, call centres use a formula called **Erlang C**. [This question about queues](#perf-m07) explains it. Your first guess can use the simple sum above, and then you check it against real queues.

The mistake people make is to sell the agent with "fewer people needed", and to cut the team first. Cut only after you've measured the hand-overs for several normal and busy weeks.

## In plain English

Imagine a small post office with one window.

The manager wants to know if the service is good. So she counts how many people leave without asking for her. Today it's 82 of 100. Wonderful! She puts the number on the wall.

But look at the queue. The man at the window asks everyone for a form. The form is in another building. Some people go and get it. Many look at the rain, say "leave it", and go home with their parcel under their arm.

None of them asked for the manager. All of them are in the 82.

One day somebody sends her a photo of a birthday cake that never arrived. So she changes one thing. She doesn't count who leaves the window. She counts parcels that reach a door by the next day.

The number is lower. The post office gets better.

Where this example does not fit: the manager could have looked at faces. A tired face is easy to read. A chat has no face. "Leave it" and "thank you" both end in silence, so your system must check the record on purpose.

## Edge cases and exceptions

A few cases don't follow the simple rules.

- **A repeat contact isn't always a failure.** Someone may write again tomorrow about tomorrow's lunch. Match by order and topic, not only by person.
- **24 hours isn't right for every job.** A bank transfer may need three days. Choose the window from the real process.
- **People share accounts.** If two family members use one login, split by account, so both see the same version.
- **Check the group sizes first.** If you planned 50 and 50 and got 9,180 and 8,620, stop. That difference is far too large for chance. Something is losing chats, and the result can't be trusted.
- **A new thing can look better for a week.** People try new buttons because they're new. Keep a small group on the old version for a month if the decision is large.
- **Two versions can touch each other.** If group B fills the support queue, group A waits longer too. Watch the shared queue.
- **Small topics hide in the 1.5 rule.** A topic that goes from 1% to 2% doubles but stays under 3%. For dangerous topics, such as allergies, read every single chat.

## How to use this in an interview

This topic shows quickly who has run an AI product with real users.

**Things to say:**

1. "I separate three questions. Did it answer well? Did the action really happen? Did the customer's problem go away?"
2. "Containment counts endings. I'd report solved in 24 hours, taken from records and repeat contacts."
3. "For agents I check the final state, the path and the words, and I run each task several times and report pass^k."
4. "Every experiment has one main metric, a few guard metrics, a split by customer and a fixed end."
5. "I watch each topic, not only the total mix, and I call a few customers every day."

| Red flag | Strong answer |
|---|---|
| "82% of chats never reach a person, so 82% are solved." | "How many gave up or came back? I'd check a sample against the records." |
| "The agent passed the test." | "How many times? One pass says little. I'd report pass^8 on key tasks." |
| "The agent told the customer it was done." | "I'd check the database. The message must match the final state." |
| "B was ahead on day two, so we stopped." | "We fixed the length and size first. We stop early only for harm." |

**Bar-raiser follow-up.** *"Your A/B test shows that the new agent solves 3 points more problems. But the average chat takes 40% longer, and the cost of a chat rises by 25%. Do you release it?"*

**Answer:** I'd look at the cost of a *solved* problem, not of a chat. Suppose the old agent costs 2.00 and solves 60%, so 3.33 for each solved problem. The new one costs 2.50 and solves 63%, so 3.97. That's 19% more expensive.

Then I'd ask three things.

- **Which problems are the extra 3 points?** If they're allergy or payment problems, they may be worth much more than the average.
- **Why is it longer?** If the agent asks useful questions, fine. If it repeats itself, I can probably keep the gain and remove the waste.
- **Can I send only some chats to it?** The new agent could take the hard topics and the old one the easy ones.

So my answer is probably "release it for the hard topics, and fix the length". I'd bring the numbers for each slice, so the business owner can decide with me.

## Mini-challenges

Three small puzzles. A phone calculator is enough.

> **Mini-challenge:** A telecom bot reports 90% containment on 20,000 chats a day. You call 200 of the contained customers. 120 were helped, 50 gave up and 30 went to a shop. People solve 85% of the chats that are handed over. What's the bot's true rate, and what's the total solved rate?

<details><summary>Answer</summary>

Really solved among contained chats: 120 ÷ 200 = 60%.

The bot alone: 0.90 × 0.60 = **54%**, about 10,800 chats a day.

People: 0.10 × 0.85 = 8.5%. The total is 54 + 8.5 = **62.5%**.

So 37.5%, or 7,500 people a day, don't get a solution. The report shows none of them.

</details>

> **Mini-challenge:** An agent has two test tasks. You run each one five times. Task one works 5 times and task two works 3 times. Work out pass^1 and pass^3. What would you do next?

<details><summary>Answer</summary>

pass^1 = (5 + 3) ÷ 10 = **80%**.

pass^3 for task one is 1. For task two, there's 1 way to choose 3 good tries out of 3, and there are 10 ways to choose any 3 out of 5. So it's 1 ÷ 10 = 0.1. The average is (1 + 0.1) ÷ 2 = **55%**.

Next, leave task one alone. Read the two failed paths of task two, side by side with a good one. The step where they separate is the thing to fix.

</details>

> **Mini-challenge:** Your bot gets 1,000 chats a day, and 50% are solved. You want to notice a change of 2 points in an A/B test with a 50-50 split. How long must it run? What can you do if that's too long?

<details><summary>Answer</summary>

Each group needs 16 × 0.5 × 0.5 ÷ 0.02² = 4 ÷ 0.0004 = **10,000 chats**.

Each group gets 500 a day, so the test runs **20 days**. Three full weeks is a sensible plan.

If that's too long, you can look only for bigger changes. For 5 points you need 1,600 chats in each group, or about 4 days, so run one full week. You can also test on the one topic that the change should improve, or use offline tasks and phone calls.

</details>

## Check your understanding

1. **What did "82% solved" really count?**

<details><summary>Answer</summary>

It counted chats that ended without a person. That included people who were helped, people who gave up, people who came back on another channel, and people who heard "done" when nothing was done. Only 61% of them were really helped.

</details>

2. **How did the photo rule make the dashboard look better?**

<details><summary>Answer</summary>

Many honest customers stopped when they were asked for a photo. Their chats ended without a hand-over, so they counted as solved. The number went up because people left.

</details>

3. **Every single answer in the white-ghee chat was good. Why did the chat fail?**

<details><summary>Answer</summary>

The customer needed a result, not a good sentence. No refund and no new meal followed. A judge that reads one answer at a time can't see that, so you also have to judge the whole conversation and check the records.

</details>

4. **What are the three layers of an agent test?**

<details><summary>Answer</summary>

The final state: is the database right? The path: did it use the right tools with the right values, and nothing forbidden? The words: does the message match what really happened?

</details>

5. **pass^1 is 80% and pass^8 is 45%. What does that tell you?**

<details><summary>Answer</summary>

One try works four times out of five. But only 45% of the tasks work every time in eight tries. The failures sit in certain tasks, because pure chance would give only about 17%. So find those tasks and read their paths.

</details>

6. **Why did the drift alarm stay quiet?**

<details><summary>Answer</summary>

It watched one number for the whole mix. The PSI was 0.12 and the alarm level was 0.2. Cold food grew from 4% to 13%, but the other topics hardly moved, so the total looked calm. A rule for each topic would have rung.

</details>

7. **Why is the A/B split made by customer and not by chat?**

<details><summary>Answer</summary>

One customer may write several times. If the version changed between chats, the person would have a confusing experience, and repeat contacts would mix the two groups. One person, one version keeps the result clean.

</details>

8. **The new agent lowered containment from 82% to 75%. Why did the team still release it?**

<details><summary>Answer</summary>

Because solved in 24 hours rose from 66% to 74%, cancellations fell, and no guard metric got worse. Containment fell because the agent stopped losing people silently and handed more of them to a person.

</details>

## Key takeaways

- **Ask how failure looks in your success number.** If it looks like success, change the number.
- **Take results from records, not from the agent's words.**
- **Give your numbers a tree.** One main metric, a few guards, and a line to the business goal.
- **Test agents in three layers and many times.** pass^8 is closer to a customer's life than pass^1.
- **Judge whole conversations.** Five good answers can still leave someone hungry.
- **Use A/B tests for real effect.** Split by customer, fix the length, and protect the guards.
- **Watch each topic and place.** An average can hide 36 cold kitchens.
- **Send what you learn to the people who can fix the cause.** The best support chat is the one nobody needs.

## What next?

- **Next:** [Chapter 7 · Don't teach the fertiliser](#aic-c07). A new client, a pile of advice sheets, and a very natural wish: "Put our knowledge inside the model."
- **Deep dive:**
  - [An agent is a trajectory, not an answer](#llmops-agent-eval/h-an-agent-is-a-trajectory-not-an-answer)
  - [Online evaluation: grading a sample of live traffic](#llmops-telemetry/h-online-evaluation-grading-a-sample-of-live-traffic)
  - [Drift: when the world moves under the model](#llmops-telemetry/h-drift-when-the-world-moves-under-the-model)
  - [Agent evals for coding agents](#agentic-evals)
- **Questions for your team:**
  - Which rule in your product makes honest people give up, and which of your numbers goes up when they do?
  - Who outside the AI team should get a daily list of what customers told your assistant?
- **The whole journey:** [Series map](#aic-story)

## Sources

- Yao et al., tau-bench (pass^k for agents that use tools): https://arxiv.org/abs/2406.12045
- Microsoft Foundry agent evaluators: https://learn.microsoft.com/azure/foundry/concepts/evaluation-evaluators/agent-evaluators
- Microsoft Foundry observability and live evaluation: https://learn.microsoft.com/azure/foundry/concepts/observability
- Statistical Challenges in Online Controlled Experiments, a review of A/B testing: https://arxiv.org/abs/2212.11366
- Power Analysis is Essential (sample size for A/B tests): https://arxiv.org/abs/2512.24521
