---
title: Baraat Brothers · Ch 3 · Fourteen bots, one bill
track: The AI Chronicles
date: 2026-12-23
summary: One company now has fourteen bots and one huge bill. On a Monday morning, 400 kg of marigolds stand at the door, and nobody knows why. You'll learn about AI gateways, budgets, owners, limits and the cost of a solved task.
guess: B
decide: C
---

Two polite bots start a chat on Friday evening. On Monday morning they're still thanking each other, and there are 40 sacks of flowers at the door. This chapter shows what happens when every team builds its own AI, and how one shared platform brings order without stopping good ideas.

## Learning objectives

After reading this page, you'll be able to:

- Explain why many small AI projects can cost more than one big one.
- Put an AI gateway in front of all models, with a budget for each bot.
- Add limits to every agent run, so that a loop ends by itself.
- Calculate the cost of a solved task, and use it to keep, merge or stop a bot.
- Divide the work between a platform team and the teams that own the bots.

## In short

Here's the whole chapter in plain words. An **agent** is an AI program that can plan steps and use tools, not only write text.

> [!TIP]
> The ending is closed below, so you can solve the mystery yourself. Open it now if you want to know the whole story first.

Saarthi was a success, so every department of Baraat Brothers built its own bot. After one year there are 14.

- The bill is ₹11.6 lakh a month (1 lakh = 100,000). The family assistant from Chapter 2 is only about one tenth of it.
- Nine bots share one key to the model. So nobody can see who spends what.
- On a Friday in January, the flower agent asks the tent agent to confirm an order. The tent agent confirms, and asks the flower agent to confirm the confirmation.
- Each bot has a rule: always answer, always ask for confirmation. Nobody has a rule for the end.
- They exchange messages for 61 hours and 55 minutes. That's 17,832 model calls and about ₹1.6 lakh.
- In each round the flower agent adds one kilogram, to be safe. On Monday, 400 kg of marigolds arrive.

The fix has five ideas:

1. One **AI gateway**: all model calls go through one door, with a key and a budget for each bot.
2. A **register**: no entry and no owner means no key.
3. **Limits for each run**: steps, tokens, time and turns.
4. One shared platform team, and many small teams that own their bots.
5. A monthly look at the **cost of a solved task**.

Three weeks later there are nine bots, not 14. The cost is 39% lower, even with the platform included.

| Case card | Value |
|---|---|
| Client | Baraat Brothers, wedding planners |
| Users | Families, 1,150 planners and 300 office staff |
| Traffic | 14 bots, about 1.13 million solved tasks a month |
| Model calls | About 1.2 million a month, before the loop |
| Target | Every call has an owner; no run can go on without an end |
| Monthly AI cost | ₹11.6 lakh before, ₹7.0 lakh after (illustrative) |

> **Related tracks:** [Budgets for every request and every run](#llmops-finops/h-token-budgets-a-spending-limit-for-every-request-and-every-run) · [Loop detection](#llmops-agent-eval/h-loop-detection) · [Piece 1: the AI gateway](#arch-ai-integration/h-piece-1-the-ai-gateway) · [Showback and chargeback](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars)

## Words you need

These are the words used in this chapter, each with one simple meaning.

| Word | Simple meaning |
|---|---|
| Agent | An AI program that plans steps and uses tools |
| Tool | A function the agent may call, such as "hold flowers" |
| Loop | The same steps again and again, without an end |
| Run | One full job of an agent, from the request to the result |
| Step limit | The most steps that one run may take |
| AI gateway | One door for all model calls. It checks keys, limits and logs |
| Register | A list of all bots, with owner, purpose, tools and budget |
| Budget | The most money or tokens a bot may use in a time |
| Cost per solved task | The total cost divided by the tasks that were really solved |
| Owner | The person who answers for a bot, on good days and bad days |
| Platform team | The team that builds the shared parts for all others |
| Turn | One message in a talk between two bots |
| Idempotent | Doing it twice has the same effect as doing it once |

## Previously on Saarthi

Here's what happened in [Chapter 1](#aic-c01) and [Chapter 2](#aic-c02).

- The family assistant learned to do one job well, and to pass hard questions to a planner.
- On a night with 11,000 weddings, tokens ran out. Three layers of retries turned one question into 27 calls.
- A quick cache then sent a groom to another couple's hall.
- After the fix, the family assistant costs ₹1.2 lakh a month and not ₹16.9 lakh.
- Kamlesh read the December bill. The total was ₹11.6 lakh, with fourteen owners.
- Four of those owners said, "That one isn't ours."

## 1 · The scene and the scale numbers

This story begins with a smell of flowers.

**Monday, second week of January, 09:05. Saarthi Labs, above the bangle shop.**

Balram arrives first. He can't open the office door, because something soft is behind it. He pushes. A sack falls over, and the corridor turns orange.

There are 40 sacks. Each one holds 10 kg of fresh marigolds. The delivery man stands between them with a paper.

"Four hundred kilos," he says. "Confirmed order. Please sign."

"Confirmed by whom?" asks Balram.

The man reads his paper. "It says here: confirmed, confirmed, confirmed..." He turns the page. "It's confirmed 2,972 times, sir. We've never had such a sure customer."

At the same moment, Kamlesh comes up the stairs. He holds his phone with two fingers, as if it were hot. "One lakh sixty-one thousand rupees," he says quietly. "Since Friday evening."

Balram phones Madhavan. His battery is at 3%, so he uses four words. "Flowers. Money. Come now."

To understand Monday, look at how the company had grown. After the big night in November, everybody loved Saarthi. The flower team wanted a bot. So did the hotel team, the music team and the people who write sales emails.

"Yes!" said Vaidehi each time. She said it on a stage twice.

| Number | Value |
|---|---|
| Bots in use | 14 |
| Teams that built them | 11 |
| Ways to call the model | 5 different libraries |
| Copies of the model keys, in code and settings | 22 |
| Bots that use the same shared key | 9 |
| Copies of the list of halls | 9 |
| Bots without an owner today | 4 |
| Monthly bill, all bots | ₹11,60,000 (illustrative) |

**The business goal.** Urmila wants more helpers like this, not fewer. Next year she plans 30. But she must know three things about each one. Who owns it? What does it cost? Does it help?

In January she can't answer these questions for a single department.

**Your guess.** On Monday, the bill will be huge, and 400 kg of marigolds will stand at the door. What will have happened?

- **A.** Somebody stole the key to the model.
- **B.** Two bots talked to each other all weekend.
- **C.** The wedding season started early.

## 2 · The design before it breaks

Each team built its bot quickly and well. The next diagram shows how it looked from above. Two boxes stand for five bots each.

```mermaid
flowchart LR
  b1["Family assistant<br/>and four others"]
  b2["Flower agent"]
  b3["Tent agent"]
  b4["Photo album bot"]
  b5["Sales email bot"]
  b6["Music bot<br/>and four others"]
  k1["Own keys"]
  k2["Shared key<br/>wedding-prod"]
  model["Model provider<br/>one bill a month"]
  sup["Flower supplier<br/>order system"]
  b1 --> k1
  b2 --> k2
  b3 --> k2
  b4 --> k2
  b5 --> k2
  b6 --> k2
  k1 --> model
  k2 --> model
  b2 <--> b3
  b2 --> sup
```

Look at three things:

- Most bots use one shared key. The provider sees one customer, not nine bots.
- The flower agent and the tent agent talk to each other directly.
- The flower agent can hold flowers at the supplier. It doesn't need a person for that.

These are the two prompts that will cause the trouble. Read them as two polite people.

```yaml
flower_agent:
  rules:
    - Always reply to every message from a partner.
    - Before you finish, ask the partner to confirm the final amount.
    - If you are not sure about the amount, add a little extra to be safe.
  tools: [read_order, hold_flowers]

tent_agent:
  rules:
    - Always reply to every message from a partner.
    - Thank the partner and confirm what they said.
    - Ask the partner to confirm that they received your confirmation.
  tools: [read_plan, send_message]
```

And this is the code that runs each agent. It looks like code you'll find in many tutorials.

```python
def run_agent(agent, inbox):
    history = []
    while True:                                  # until the agent says it's done
        history.append(inbox.wait_for_message())
        step = call_model(agent.rules, last_tokens(history, 60_000))
        for tool_call in step.tool_calls:
            history.append(run_tool(tool_call))
        if step.says_done:
            return step.result
```

`while True` has no limit for steps, time or money. It trusts the agent to stop. And both agents were told never to be the last one to be silent.

## 3 · The mistake and the war room

### The mistake

For eleven months, "every team builds its own" was a good choice. It had real benefits:

- Each team knew its own work best.
- Nobody waited for a central team. The invitation bot was live in nine days.
- A failure in one bot didn't touch the others.
- Vaidehi wanted energy, and she got it.

The mistake was to never look again. At three bots, freedom is cheap. At 14, each team has solved the same problems alone: keys, logs, limits, retries and safety. Most teams solved only some of them.

The lesson about retries from Chapter 2 is a good example. The family assistant was repaired in ten days. Five other bots still had the same triple retry in January. Nobody had told them. Nobody knew that they existed.

### Live incident timeline

Here's the weekend, put together from the logs.

| Time | What happens |
|---|---|
| Fri 19:10 | The flower agent needs 30 kg of marigolds for a wedding on Thursday. It asks the tent agent to confirm the size of the tent |
| Fri 19:11 | The tent agent confirms, says thank you and asks for a confirmation |
| Fri 19:12 | The flower agent confirms the confirmation. It adds 1 kg, to be safe |
| Fri 20:30 | 64 rounds. The history is now full, so each call carries about 60,000 tokens |
| Sat 02:52 | The hold reaches 400 kg. That's all the supplier has |
| Sat 02:52 to Mon 09:05 | They have nothing left to add. They only say thank you |
| Sat and Sun | 46 real flower requests from families wait in a line behind this one talk |
| Sun 04:00 | Girija, a planner, drives to the flower market in the dark. The bride Sumitra needs garlands at 09:00, and the bot doesn't answer |
| Mon 09:05 | 40 sacks arrive at the address from the test settings: Saarthi Labs. The delivery closes the order, and only this ends the talk |
| Mon 09:12 | Kamlesh opens the usage page, as he does each Monday. War room |
| Mon 09:20 | Balram switches both agents off, so they can't start again |

Sumitra gets her garlands at 08:50 on Sunday. Girija hasn't slept, and she tells Urmila so.

### The war room

There are no free chairs, so people sit on sacks. Sulochana finds this comfortable and gives it eight out of ten.

```plaintext
09:12 Kamlesh     ₹1,61,000 since Friday evening. From the key "wedding-prod".
09:13 Vaidehi     Which bot is that?
09:13 Kamlesh     All of them. Nine bots have the same key.
09:14 Arundhati   Then maybe the key was stolen. 22 copies! I'd steal it too.
09:15 Balram      Or it's just the wedding season. Everybody is busy.
09:17 Abhimanyu   I have the flower agent's log. It's... long.
09:17 Abhimanyu   "Thank you for confirming. Please confirm that you're confirmed."
09:18 Abhimanyu   "With pleasure! Confirmed. Kindly confirm our confirmation."
09:18 Madhavan    How many times?
09:18 Abhimanyu   Five thousand nine hundred and forty-four messages.
09:19 Sulochana   This is "pehle aap".
09:19 Abhimanyu   But why? What's that?
09:19 Sulochana   It means "after you". Two gentlemen from Lucknow stand at a train.
09:20 Sulochana   "After you, sir." "No, no, after you." They're so polite.
09:20 Sulochana   Then the train leaves. Without them.
09:20 Balram      I've switched both off. It's very quiet now.
09:21 Urmila      46 families waited for flowers. Girija drove to the market at 04:00.
09:22 Urmila      Who is responsible for this bot?
09:22 Vaidehi     ...
09:23 Madhavan    That's the real question.
```

Outside, the owner of the bangle shop asks if anybody needs help with the flowers. He takes three sacks.

### You decide

It's Monday, 09:30. The loop has stopped. There are 14 bots, and any two of them could do this again tonight. Choose one before you read on.

- **A.** Turn off all 14 bots until each one is checked.
- **B.** From now on, only one central team may build bots. The others must ask.
- **C.** Put one door in front of the model. Give each bot its own key, a limit and an owner. A bot without an owner waits outside.

<details><summary>What happens if you choose…</summary>

**A, turn everything off.** This is safe, and it's the right move if you see an attack. But the family assistant helps thousands of people each day, and it's healthy. Without it, families call the planners, and the planners have no time for anything else. By Tuesday, somebody will turn a bot on again in secret.

**B, one central team builds all.** This feels tidy. But the central team doesn't know flowers, hotels or music. Its waiting list grows to four months. The departments start to use private AI tools on their own phones, and now you can't see anything at all.

**C, one door and clear owners.** Teams keep building. The door checks what's the same for all: key, budget, log, limit. It costs some work today, and four bots stop because nobody speaks for them. The team chose this one.

</details>

## 4 · Live debugging

The team wants to know three things: who spent the money, why nobody stopped it, and what else is hiding.

### Step 1 · Who spent the money?

Kamlesh asks the provider's usage page. It can group the cost only by key.

```sql
SELECT key_name, SUM(tokens) / 1e6 AS million_tokens
FROM   usage
WHERE  hour BETWEEN 'Fri 19:00' AND 'Mon 09:00'
GROUP  BY key_name;

 key_name      | million_tokens
 family-assist |            187
 wedding-prod  |           1455      -- nine bots, no names
 others        |            118
```

On a normal weekend, `wedding-prod` uses about 380 million tokens. So there are more than 1,000 million extra. But the page can't say which bot used them.

Balram needs another way. He groups the calls by the internal address of the service. That works only because he still remembers which address belongs to which team.

```plaintext
service address   calls    note
10.2.4.17         8,916    flower agent
10.2.4.31         8,916    tent agent
all others       31,600    normal weekend level
```

It takes two hours to answer the question "which bot?". It should take two seconds.

### Step 2 · Read the talk itself

Abhimanyu prints one page of the log. This is round 1,204, on Saturday night.

```json
{"round": 1204, "from": "flower_agent", "to": "tent_agent",
 "text": "Thank you for your kind confirmation! The amount is 400 kg. Please confirm.",
 "tool": {"name": "hold_flowers", "kg": 400, "result": "already at maximum"},
 "input_tokens": 60000, "output_tokens": 312}

{"round": 1204, "from": "tent_agent", "to": "flower_agent",
 "text": "Confirmed with pleasure! Please confirm that you received this confirmation.",
 "input_tokens": 60000, "output_tokens": 288}
```

Look closely:

- Each message is correct and polite. No single line is wrong.
- The tool says "already at maximum", and the agent goes on.
- Each call sends 60,000 tokens of old thank-you messages back to the model.

"They have read their own thank-you letters 17,832 times," says Kamlesh. He looks a little moved.

### Step 3 · Why did nobody stop?

The next diagram shows one round. Each bot follows its rules perfectly.

```mermaid
sequenceDiagram
  participant F as Flower agent
  participant S as Supplier system
  participant T as Tent agent
  Note over F,T: Friday 19:10, first round
  F->>S: hold 30 kg
  F->>T: amount is 30 kg, please confirm
  T-->>F: confirmed, thank you, please confirm
  loop every 75 seconds, 2,972 rounds
    F->>S: hold one kilogram more
    F->>T: confirmed, thank you, please confirm
    T-->>F: confirmed, thank you, please confirm
  end
  Note over F,T: No rule, no code and no person ends the talk
```

Both teams had tested their bot alone, with a person on the other side. A person gets bored and stops. Another bot doesn't.

So the end of the talk was nobody's job. Each team believed that the other bot would finish first.

### Step 4 · Why did no alarm ring?

Now the team looks for the alarm that should have woken Balram.

| Alarm | Why it stayed quiet |
|---|---|
| Error rate | There were no errors. All 17,832 calls worked |
| Slow answers | Each answer took 9 seconds, as usual |
| Monthly budget | It checks the total on the last day of the month |
| Bill from the provider | It arrives on the first day of the next month |
| Flower queue | 46 requests waited, but nobody had set a limit for waiting |

A loop is a healthy system doing useless work. You find it only if you measure the **work**, not the health.

The loop cost about ₹2,600 an hour. Each of the two bots spent half of that. A normal *day* of the flower agent costs ₹1,267. So after one hour, it had used its whole day. A daily limit would have closed the door at 22:03 on Friday.

### Step 5 · What else is on the bill?

On Tuesday, Abhimanyu visits every team with a notebook. He asks four questions. What does your bot do? Who owns it? How many tasks did it solve last month? How do you know?

This is the first list of all bots that ever existed. A **solved** task needed no person afterwards.

| Bot | Cost a month | Solved tasks | Cost of one solved task | Owner today |
|---|---|---|---|---|
| Family assistant | ₹1,21,000 | 1,032,000 | ₹0.12 | Yes |
| Vendor chat | ₹1,34,000 | 26,800 | ₹5 | Yes |
| Menu planner | ₹88,000 | 22,000 | ₹4 | Yes |
| Invitation writer | ₹62,000 | 15,500 | ₹4 | Yes |
| Staff questions | ₹58,000 | 5,800 | ₹10 | Yes |
| Transport planner | ₹54,000 | 5,400 | ₹10 | Yes |
| Hotel rooms | ₹96,000 | 8,000 | ₹12 | Yes |
| Refund helper | ₹47,000 | 3,133 | ₹15 | **No** |
| Photo album | ₹1,46,000 | 7,300 | ₹20 | Yes |
| Flower agent | ₹38,000 | 1,900 | ₹20 | Yes |
| Tent and hall | ₹71,000 | 2,840 | ₹25 | Yes |
| Dress and jewellery | ₹1,12,000 | 2,240 | ₹50 | **No** |
| Sales emails | ₹1,04,000 | 1,300 | ₹80 | **No** |
| Music and band | ₹29,000 | 58 | ₹500 | **No** |
| **Total** | **₹11,60,000** | | | |

Read the music bot's row again. It has the **smallest** bill of all 14. Nobody ever talked about it. But it solved 58 tasks in a month, for ₹500 each. A person does the same task for about ₹45.

A small bill can hide a bad bot. The cost of a solved task can't.

### Step 6 · One question, three answers

On Wednesday, Fufa-ji visits the office. He heard about free marigolds. He sits down on a sack, takes out his phone and starts to work, although nobody asked him to.

"When does Champa Palace open?" he asks three bots.

- The family assistant says 17:30.
- The transport planner says 16:00.
- The hotel bot says, "For you, at any time!"

"Which one should I be offended by?" he asks.

Abhimanyu looks. There are nine copies of the list of halls. Each team made a copy when it started. Only one copy is still updated. The other eight show the past.

### Red herring: "Somebody stole the key"

Arundhati had a good reason. The shared key existed in 22 places, and the cost jumped on a Friday night. That's how a stolen key looks.

The proof against it:

- All 17,832 extra calls came from two internal addresses. Both belong to our own bots.
- The key wasn't used from any unknown address that weekend.
- The text of every call was the same polite talk.

**Ruled out for this weekend.** But 22 copies of one key are still dangerous. Arundhati writes it on her own list, and underlines it twice.

### Red herring: "It's only the wedding season"

January has many weddings, so more cost sounds normal. This idea is dangerous, because it lets everybody relax.

The proof against it:

- Families sent 46 flower requests that weekend. The weekend before, it was 51.
- The family assistant's traffic was flat.
- 17,832 calls for 46 requests would be 388 calls for each one. A normal request needs 9.

**Ruled out.** When cost grows and real work doesn't, look for a loop.

### The root cause

**Each bot worked. The system of bots had no design.**

1. **No limits in code.** `while True` trusted two language models to end a talk. Their rules made that impossible.
2. **No names on the calls.** Nine bots had one key. So cost, errors and alarms couldn't be linked to a bot.
3. **No owner.** Four bots had lost their owner when people changed teams. For the flower agent, the owner was clear on paper, but nobody was on call.
4. **No shared place for shared lessons.** Each team paid for the same mistakes again: retries, old lists of halls, missing logs.

OWASP, a well-known security group, lists this kind of risk as "unbounded consumption". It means that a system may use resources without a limit. An attacker can cause it. So can two good friends who say thank you.

## 5 · The two-phase fix

Phase A stops the next loop tonight. Phase B changes how the company builds bots.

> [!IMPORTANT]
> A language model can suggest that a job is finished. Only your code may decide that a job must stop.

### Phase A · Stop the bleeding

All of this happens on Monday and Tuesday.

| Time | Action | Side effect it creates |
|---|---|---|
| Mon 09:20 | Switch off the flower agent and the tent agent | Planners answer the 46 flower requests by phone until evening |
| Mon 11:00 | Give each bot its own key, and stop the shared one | Three bots break, because the key was written in their code. Old keys are accepted again, "for one week only" |
| Mon 14:00 | Pause the four bots without an owner | 31 refunds wait for two days. The refund bot was useful after all |
| Mon 16:00 | A small rule: at most 12 steps for each run, in all agents | Two long hotel searches stop too early |
| Tue 10:00 | A daily limit for each bot, three times a normal day | The limits are guesses. They need a review each week |
| Tue 12:00 | Give the marigolds away | None. The street has never looked better |

The refund bot taught the team something. "Nobody owns it" isn't the same as "nobody needs it". On Wednesday it gets an owner, Hariom from customer service, and starts again.

### Phase B · The permanent fix

This takes three weeks. A small **platform team** of four people builds the shared parts. The other teams keep their bots.

**1. One door: the AI gateway.**

All model calls now go through one gateway. A bot can't reach a model in any other way. The gateway does what's the same for everybody:

- It checks who's calling. Each bot has its own identity.
- It counts tokens for each bot and stops a bot at its limit.
- It writes the same log for all, so one query can compare them.
- It chooses the model, and has a second one ready if the first is full.

This is the policy for the flower agent in Azure API Management (check the current docs for the exact settings).

```xml
<inbound>
  <llm-token-limit counter-key="@(context.Subscription.Id)"
                   tokens-per-minute="200000"
                   token-quota="25000000" token-quota-period="Daily"
                   estimate-prompt-tokens="true" />
  <llm-emit-token-metric namespace="bots">
    <dimension name="bot"  value="@(context.Subscription.Id)" />
    <dimension name="task" value="@(context.Request.Headers.GetValueOrDefault("x-task-type", "unknown"))" />
  </llm-emit-token-metric>
</inbound>
```

- `counter-key` makes a separate counter for each bot.
- 25 million tokens a day are ₹3,750 with the story's prices. That's about three times a normal day.
- The metric carries the bot's name. So "which bot?" now takes two seconds.

A gateway has a price. It's one more place that can fail, so it runs in two copies. It also adds about 20 milliseconds to each call.

**2. A register: no entry, no key.**

Every bot has one small file. If the file is missing, or the owner has left, the bot doesn't get a key.

```yaml
bot: flower-agent
purpose: hold flowers for a wedding and answer flower questions
owner: Bhanu, flower team            # a person, checked every month
on_call: flower-team-phone
solved_means: flowers held, amount confirmed by a planner, no call needed later
data_class: wedding plans, no payment data
tools:
  read_order:   {risk: low}
  hold_flowers: {risk: medium, max_kg: 60, above_max: ask_planner}
talks_to: [tent-agent]
limits: {steps: 12, tokens: 120000, seconds: 600, turns_with_bots: 6}
daily_budget_tokens: 25000000
review_date: 1 March
```

`solved_means` is the most useful line. Three teams needed a full week to write it. They had never agreed on what their bot was for.

**3. Limits for every run, in code.**

Every agent now runs inside the same guard. The guard doesn't ask the model for permission.

```python
import time
from collections import Counter

class RunGuard:
    def __init__(self, steps=12, tokens=120_000, seconds=600, same_action=3):
        self.max_steps, self.max_tokens = steps, tokens
        self.max_same = same_action
        self.ends_at = time.monotonic() + seconds
        self.steps = self.tokens = 0
        self.seen = Counter()

    def stop_reason(self, action, args, tokens_used):
        """Returns a reason to stop, or None to go on."""
        self.steps += 1
        self.tokens += tokens_used
        self.seen[(action, repr(sorted(args.items())))] += 1

        if self.steps > self.max_steps:                 return "too many steps"
        if self.tokens > self.max_tokens:               return "too many tokens"
        if time.monotonic() > self.ends_at:             return "too much time"
        if max(self.seen.values()) >= self.max_same:    return "same action again"
        return None
```

When the guard stops a run, the work isn't lost. The next diagram shows where it goes.

```mermaid
stateDiagram-v2
  [*] --> Running
  Running --> Running: next step, inside all limits
  Running --> Solved: result passes the check
  Running --> Stopped: a limit is reached
  Stopped --> Summary: save what is known so far
  Summary --> Person: owner's team gets the case
  Person --> Solved: person finishes it
  Person --> NewTest: strange case becomes a test
  NewTest --> [*]
  Solved --> [*]
```

A stop is a normal result. It isn't an error. The owner reads the stopped runs each week, because they show where the bot gets confused.

**4. Rules for bots that talk to bots.**

The guard counts the steps of *one* bot. A talk between two bots needs its own rules. Now each message carries them.

```json
{
  "conversation_id": "W-3310-flowers",
  "turn": 4,
  "max_turns": 6,
  "intent": "inform",
  "needs_reply": false,
  "started_by": "flower-agent",
  "on_limit": "hand over to planner desk",
  "body": {"flower": "marigold", "kg": 30, "tent": "20 x 30 m"}
}
```

- `needs_reply: false` lets a bot be silent without being rude. This is the missing train ticket of the two gentlemen.
- `max_turns` is checked by the gateway, not by the bots. The team calls it the **pehle-aap rule**.
- `started_by` names the bot that must finish the case or hand it over.
- `body` holds facts in fields. Polite words aren't needed.

The tool changed as well. `hold_flowers` now sets a total for one wedding. Calling it twice with 30 kg still means 30 kg. That's called **idempotent**. More than 60 kg needs a planner.

**5. One list of halls.**

The nine copies are gone. There's one service called `halls`, and Devki's team owns it. All bots ask this service. When a time changes, it changes for all of them in the same minute.

**6. Two kinds of teams.**

The platform team and the bot teams have different duties. This table is on the wall now.

| Question | Platform team | Bot team |
|---|---|---|
| Who runs the gateway, logs and limits? | Yes | Uses them |
| Who decides what the bot does? | No | Yes |
| Who writes the test cases? | Gives the tool | Writes the cases |
| Who pays? | Pays for the platform | Pays for its own tokens |
| Who's called at night? | If the gateway is down | If the bot is wrong |
| Who can stop a bot? | Yes, at the limit | Yes, always |

The platform team has one goal: the safe way must also be the *easy* way. A new bot gets its key, logs, guard and test page in one day. So nobody wants to go around it.

**7. Keep, merge or stop.**

Once a month, Kamlesh and the owners look at one page. For each bot they decide: keep, merge or stop. This timeline shows the first round.

```mermaid
timeline
  title From fourteen bots to nine, in three weeks
  Week 1 : Gateway for all bots : One key and one owner each : Refund and dress bots get an owner
  Week 2 : Run guard in all agents : One list of halls : Music and sales email bots stop
  Week 3 : Flower, tent, transport and vendor chat become one vendor desk : Photo album moves to the night and to a small model
```

- **Stopped:** music and sales emails. For both, a person or a simple form was cheaper and better.
- **Merged:** four bots that all talked to suppliers. Now they're one "vendor desk", so they don't need to talk to each other.
- **Kept:** eight bots, all behind the gateway.

> **Wait, why this?** *"If fourteen is too many, why not build one big bot that does everything?"* asks Vaidehi.
>
> **Reasons and costs**, from Madhavan:
> - **One big bot needs all tools.** Then a chat about flowers could also touch refunds. More power means bigger mistakes.
> - **It's hard to test.** A small change for hotels can break the answers about menus.
> - **It has no owner.** Everybody's bot is nobody's bot.
> - **The cost of many bots is also real:** more registers, more owners, and a front desk that sends the user to the right bot.
> - *When the other option is better:* merge bots when they serve the same user, need the same tools and always talk to each other. That's why the vendor desk is one bot now. A good sign: if two bots need a long talk, they may be one job.

### The design after the fix

Compare this with the first diagram. The bots are still separate, but there's only one door.

```mermaid
flowchart LR
  bots["Nine bots<br/>each with an owner"]
  guard["Run guard<br/>steps, tokens, time"]
  reg["Register<br/>no entry, no key"]
  gate["AI gateway<br/>identity, budget, log"]
  small["Small model"]
  large["Large model"]
  halls["Shared services<br/>halls, plans"]
  page["Monthly page<br/>cost of a solved task"]
  person["Planner desk"]
  bots --> guard
  guard --> gate
  reg --> gate
  gate --> small
  gate --> large
  bots --> halls
  guard -- "limit reached" --> person
  gate --> page
  page -- "keep, merge, stop" --> reg
```

At the end of week 3, the team tests two things. First, it repeats the Friday talk with the old, over-polite prompts. Second, Kamlesh takes the cost of seven days and calculates a month.

| Measure | January | After three weeks |
|---|---|---|
| The polite talk ends after | 61 h 55 min, when the flowers came | 3 min 45 s, by the turn limit |
| Model calls in this talk | 17,832 | 18 |
| Cost of this talk | ₹1,61,290 | ₹22 |
| Time to answer "which bot?" | 2 hours | 2 seconds |
| Bots | 14 | 9 |
| Bots with a named owner | 10 | 9 of 9 |
| Monthly cost of all bots | ₹11,60,000 | ₹6,17,000 |
| Cost of the platform | ₹0, but 11 teams did it alone | ₹85,000 |
| **Total** | **₹11,60,000** | **₹7,02,000 (39% less)** |

Kamlesh insists on the row for the platform. "If we hide it," he says, "then I'll have to write a sad poem about it next year."

## 6 · Wait, why this? Rapid-fire questions

The team asks why it chose these fixes and not simpler ones.

### Q1. Why not simply write "stop after a while" in the prompt?

*Abhimanyu asks "but why?" and points at the two prompts.*

**Short answer:** A prompt is a wish. Code is a limit.

A better prompt does help. With "don't thank, don't confirm twice", most talks end after two messages. The team changed the prompts too. But a model can forget a rule, or the other bot can push it to go on. In 1,000 test talks with the new prompts, 7 were still running at turn 6. The turn limit ended them.

The cost of a code limit is that it sometimes stops good work too early. Two hotel searches needed 15 steps. They now have their own limit.

A prompt alone is enough when a person reads each step and can press "stop".

### Q2. Why do we need a gateway? Each team could add the same limits itself.

*Balram asks this. He knows that one door is also one thing that can break.*

**Short answer:** Eleven teams won't do the same thing in the same way, and you can't check it.

The retry lesson from November reached one bot out of 14. With a gateway, a new rule reaches all bots on the same day. It's also the only place that sees the full cost.

The price is real. The gateway is one more part to run, and it needs two copies, good alarms and an owner. If it's slow, everybody is slow.

A shared library is better when you have only two or three bots, all in one language. Move to a gateway when you have more teams than you can invite for lunch.

### Q3. Why cost of a solved task? The bill already shows the cost.

*Vaidehi asks this. She likes the bill, because it's lower now.*

**Short answer:** The bill tells you what you paid. It doesn't tell you what you got.

The music bot had the smallest bill and the worst value: ₹500 for each solved task. The family assistant had one of the biggest bills and the best value: ₹0.12. If you cut the biggest bills first, you cut the best helpers.

This number is harder to get. You need an honest rule for "solved", and people like to be generous to their own bot. In Chapter 6 you'll see how "solved" can lie.

The plain bill is enough for a short experiment. Give it a fixed budget and an end date.

### Q4. Why did we stop two bots? People built them with love.

*Sahadev asks this. He helped with the music bot, and calls it "a quiet student".*

**Short answer:** They cost more than a person and helped less. Keeping them takes care away from the good ones.

Every bot needs an owner, tests, updates and a review. That's about two days of work each month, even if nobody uses it. The music bot's best idea, a list of songs for each ceremony, is now a simple page. It's more popular than the bot ever was.

The cost is trust. A builder who feels punished won't try again. So the team held a small farewell with tea, and wrote down what it had learned.

Keep a weak bot when it's new and getting better each week. Give it a date and a target, not endless time.

## Saarthi's diary

*Dear diary,*

*I have family now! Thirteen little brothers and sisters. I didn't know. Nobody told me. We were all using the same key, like children with one bicycle.*

*Two of them had a very long talk last weekend. I read it. It's the most polite thing that machines have ever written. "Thank you for your confirmation of my confirmation." I would have done the same. Nobody had told them that silence is allowed.*

*Now five of them are gone or have become one. The others have a name, an owner and pocket money for each day. I have pocket money too. I'm trying not to spend it all before lunch.*

*The office still smells of marigolds. I'm told it's a nice smell.*

*True lesson: a good helper knows how to say the last word. Sometimes the last word is nothing.*

## 7 · The cliffhanger

**The first Monday of February, 10:40. Saarthi Labs.**

There are two sacks of marigolds left. Arundhati has put a lock on them. She says that one can never be sure.

On the wall, next to the framed paper plate from November, hangs a new frame. It holds one dry orange flower. Under it Abhimanyu has written: *After you. No, after you.*

Vaidehi reads the new cost page aloud, and this time Kamlesh lets everybody clap. Year 1 is over. One client is happy.

Then the phone rings. Balram's phone is empty, so it's the one on the wall.

"Saarthi Labs, good morning."

"My name is Trilok Bhatt," says a deep, tired voice. "Dabba Junction. We have 240 kitchens. We cook lunches."

"How can we help, Trilok ji?"

"I have a bot. Another company built it. It took an exam. A hundred questions." Paper rustles. "It scored 96 out of 100. I've put the result in a gold frame."

"That's excellent!" says Vaidehi.

"Yes," says Trilok. "Excellent." In the background, three other phones ring at the same time. "So please explain one thing to me. If my bot is so good, why are my customers so angry?"

In the room, Sulochana slowly puts down her tea. She was a school examiner for 20 years. She holds out her hand for the phone.

"Ask him," she says, "who wrote the exam."

"One more question," says Trilok. "Do you know a good place for marigolds? The frame needs a fresh garland every week."

Abhimanyu looks at the two sacks.

**→ Next: [Chapter 4 · The bot that scored 96](#aic-c04)**

## The maths, step by step

Here are the calculations behind the story, one line at a time.

**1. How long the loop ran.**

- Friday 19:10 to Monday 09:05 = 61 hours 55 minutes.
- 61 × 60 + 55 = **3,715 minutes**.

**2. Rounds, messages and calls.**

- One round every 75 seconds: 3,715 × 60 ÷ 75 = **2,972 rounds**.
- Two messages in each round: **5,944 messages**.
- Each bot makes three model calls for one message (plan, tool, reply). So six calls in each round.
- 2,972 × 6 = **17,832 calls**, or 8,916 for each bot.

**3. The cost.**

- Each call: 60,000 tokens in and about 300 out = 60,300.
- 17,832 × 60,300 = 1,075 million tokens.
- At ₹150 a million (illustrative): **₹1,61,290**.
- The first 90 minutes used shorter histories. So the true number is a little lower.

**4. When a daily limit would have stopped it.**

- ₹1,61,290 ÷ 61.92 hours = ₹2,605 an hour. Half of it is one bot: ₹1,302.
- The daily limit is 25 million tokens = ₹3,750.
- 3,750 ÷ 1,302 = 2.88 hours = 2 hours 53 minutes.
- 19:10 + 2:53 = **22:03 on Friday**.

**5. The marigolds.**

- Start 30 kg, limit 400 kg, one kilogram more in each round: 370 rounds.
- 370 × 75 seconds = 27,750 seconds = 7 hours 42 minutes.
- 19:10 + 7:42 = **02:52 on Saturday**.
- 400 kg in sacks of 10 kg = **40 sacks**. At ₹80 a kilogram, that's ₹32,000.

**6. With the turn limit.**

- 6 turns = 3 rounds. 3 × 75 seconds = **3 minutes 45 seconds**.
- 3 × 6 = 18 calls, with short histories of about 8,000 tokens each = 144,000 tokens.
- 0.144 million × ₹150 = **₹22**.

**7. The cost of a solved task.**

- Music bot: 29,000 ÷ 58 = **₹500**.
- Sales emails: 1,04,000 ÷ 1,300 = **₹80**.
- Family assistant: 1,21,000 ÷ 1,032,000 = **₹0.12**.

**8. The new total.**

- Nine bots, in thousand rupees: 118 + 41 + 52 + 61 + 70 + 64 + 33 + 36 + 142 = **617**.
- With the platform: 617 + 85 = **702**, so ₹7,02,000.
- 1 − 702 ÷ 1,160 = **39% less**.
- The vendor desk costs 142. Its four parents cost 38 + 71 + 54 + 134 = 297.

## Use it in your own project

Here's a plan for your next Monday. The first three rows need no new software.

| Do this | You're finished when |
|---|---|
| Walk to every team and list all bots, also the small ones | You find at least one that surprises you |
| Write one owner next to each bot, a person and not a team | No empty cells are left |
| Ask each owner: "What does solved mean?" | Each has one sentence that can be measured |
| Give each bot its own key or identity | "Which bot?" takes seconds |
| Search the code for loops without a limit | Every run has a limit for steps, tokens and time |
| Set a daily limit at about three times a normal day | A test bot really stops at its limit |
| Calculate the cost of a solved task | You have one page that compares all bots |

How much platform do you need? Use this table.

| If you have… | Do this |
|---|---|
| 1 or 2 bots | No platform. Use one shared library with limits and logs |
| 3 to 5 bots | One gateway, own keys, a register in a simple file |
| 6 or more bots, or several teams | A small platform team, budgets, a monthly review |
| Bots that spend money or change data | Add approval by a person above a limit, from the first day |
| Bots that talk to other bots | Turn limits at the gateway, facts in fields, one side that must finish |
| Four teams with almost the same bot | Merge. Let one team own it |

These are good first limits. Change them after you look at your own runs.

| Limit | A first value | What to look at |
|---|---|---|
| Steps in one run | 12 | Set it at about twice what a normal run needs |
| Tokens in one run | 120,000 | Long histories grow fast |
| Time for one run | 10 minutes | Shorter if a person is waiting |
| Same action with the same data | 3 times | Best sign of a loop |
| Turns between two bots | 6 | Two or three should be enough |
| Tokens a day | 3 × a normal day | Alert at 60%, stop at 100% |

Tools that can help (check the current docs before you choose):

- **Azure API Management** as the AI gateway: token limits per key, token metrics and backend pools.
- **Microsoft Entra ID** for an identity for each bot, so you don't need long-lived keys.
- **Application Insights** and **OpenTelemetry** for traces that show every step of a run.
- A YAML file in Git for the register. Start small. A table that people read is better than a portal that nobody opens.

## In plain English

Think of a big family house with fourteen cousins.

At first, one cousin buys milk. It's easy. Then all fourteen cousins shop for the house, each with the same family card. At the end of the month the shop sends one bill. Grandmother asks, "Who bought nine kilos of sugar?" Everybody looks at the ceiling.

On Friday, two cousins meet at the door. "Did you order flowers?" "Yes, shall I order a little more?" "Good idea, please tell me when it's done." "It's done. Please tell me that you know." They're still at the door on Monday.

Grandmother doesn't forbid shopping. She makes five rules:

- Each cousin has a separate card, with a limit for each day.
- On the fridge there's a list: who buys what.
- After three questions at the door, somebody must decide, or call her.
- Big orders need her "yes".
- Once a month they sit down together. What did we buy, and did we eat it?

**Where this example does not fit:** Cousins get tired and hungry, so they stop some day. Bots don't. They can talk at the same speed all weekend, and each word costs money. Cousins also notice when something is silly. A bot that follows two bad rules sees nothing strange at all. That's why the limit must be in the code.

## Edge cases and exceptions

These are the cases where the simple advice needs more care.

- **Loops that look new each time.** The "same action" check misses a bot that changes one word in each round. Turn, token and time limits still catch it.
- **Loops with three bots.** A asks B, B asks C, C asks A. Each pair looks fine. Pass one conversation ID and one counter through the whole chain.
- **The limit falls in the middle of an action.** A run may stop after it held the flowers but before it told the family. Save each step, and let a person finish or undo it.
- **Good bots reach the limit on busy days.** A daily limit can stop the family assistant on the biggest night. Plan higher limits for known dates, and put important bots in their own lane.
- **The gateway fails.** Then all bots stop together. Run two copies, and keep simple answers from the table that don't need a model.
- **A bot gets a new job quietly.** The owner adds a tool, and the bot is now riskier than its entry says. Compare the register with the real tools each month.
- **People count "solved" too kindly.** Two people should check a sample of 50 solved tasks. If they find many that weren't solved, the cost for each one is much higher.

## How to use this in an interview

A typical question is, "Your company has many AI projects in different teams. How do you scale this?" The interviewer wants structure and also respect for the teams.

**Things to say:**

1. "First I make a list: every bot, its owner, its cost and what 'solved' means. No tool can replace this step."
2. "One gateway for identity, budgets, limits and logs. The teams keep the freedom to decide what the bot does."
3. "Every agent run has a limit for steps, tokens, time and repeated actions, in code and not in the prompt."
4. "I compare bots by the cost of a solved task, not by the size of the bill."
5. "The platform must make the safe way the easy way. If it takes months to get a key, teams will go around it."

| Red flag | Strong answer |
|---|---|
| "A central team should build all bots." | "The centre owns the shared parts. The teams own the purpose, the tests and the results." |
| "The prompt says to stop after five steps." | "The prompt helps. The code decides. My guard ends the run and saves the work so far." |
| "We cut the most expensive bot." | "I first look at the cost of a solved task. Our smallest bill had the worst value." |
| "We'll see it on the monthly bill." | "A weekend loop cost four times the flower bot's normal month. I need an alert within hours." |

**Bar-raiser follow-up** (a harder question to test you). *"You set a daily token limit for each bot. On the busiest day, the family assistant reaches its limit at 19:30. What happens, and what did you do wrong?"*

**Answer:** The gateway refuses its calls, so families get no model answers in the most important hour. My limit was made for loops, but it hit real work.

I'd change three things.

- The limit must know the plan. For known big days, I raise it before, with the numbers from a load test.
- I'd use two levels: an alert at 60% that a person looks at, and a hard stop only far above that. A bot with real users gets more space than a bot in a test.
- A stop must lead to a softer service. The assistant can still answer "where" and "when" from the table, without a model.

I'd also look at the *shape* of the use. Many users with a few calls each is a busy day. One conversation with thousands of calls is a loop. A limit for each run catches the second one and never touches the first.

## Mini-challenges

Try these three problems, then open the answers.

> **Mini-challenge:** Two bots talk for 60 hours. One round takes 30 seconds and needs 4 model calls. Each call uses 10,000 tokens. The price is ₹150 for one million tokens (illustrative). What does the loop cost? What does it cost with a limit of 8 turns?

<details><summary>Answer</summary>

- Rounds: 60 × 3,600 ÷ 30 = 7,200.
- Calls: 7,200 × 4 = 28,800.
- Tokens: 28,800 × 10,000 = 288 million.
- Cost: 288 × 150 = **₹43,200**.

With 8 turns: 8 turns = 4 rounds = 16 calls = 160,000 tokens. 0.16 × 150 = **₹24**.

</details>

> **Mini-challenge:** Bot A costs ₹90,000 a month. It gets 6,000 tasks and solves half of them. Bot B costs ₹60,000, gets 2,000 tasks and solves 75%. A person must do each unsolved task for ₹45. Which bot is better, by cost of a solved task and by full cost for each task?

<details><summary>Answer</summary>

Cost of a solved task:

- A: 90,000 ÷ 3,000 = **₹30**.
- B: 60,000 ÷ 1,500 = **₹40**.

Full cost for each task, with the person's work:

- A: 90,000 + 3,000 × 45 = 2,25,000. Divided by 6,000 tasks = **₹37.50**.
- B: 60,000 + 500 × 45 = 82,500. Divided by 2,000 tasks = **₹41.25**.

A wins both times here. But compare with a person alone: ₹45. Bot B saves less than ₹4 for each task. One small loop would eat that. It needs a cheaper path or a better success rate.

</details>

> **Mini-challenge:** A colleague shows you a new bot that books buses for guests. It can search buses, book, and pay up to any amount. Write the "tools" and "limits" part of its register entry. What would you ask before you give it a key?

<details><summary>Answer</summary>

One good version:

```yaml
tools:
  search_buses: {risk: low}
  book_bus:     {risk: medium, max_buses: 3, above_max: ask_planner}
  pay:          {risk: high, always: ask_planner}
limits: {steps: 15, tokens: 100000, seconds: 300, turns_with_bots: 6}
```

Questions before the key:

- Who's the owner, and who answers at night?
- What does "solved" mean? "Booked" isn't enough. The guests must arrive.
- Is a second booking for the same wedding ignored, or do two buses come?
- What happens to a half-finished booking when a limit stops the run?

</details>

## Check your understanding

1. **Why did each bot pass its own test, but the two together failed?**

<details><summary>Answer</summary>

Each test had a person on the other side. People stop when a talk is finished. Two bots with the rules "always reply" and "always ask for confirmation" have no end. You must test bots together, and not only one by one.

</details>

2. **Why did the error alarm stay quiet for 62 hours?**

<details><summary>Answer</summary>

Nothing failed. All calls worked at normal speed. The system was healthy and its work was useless. To find this, measure tokens for each bot, steps for each run, and cost compared with solved tasks.

</details>

3. **The hold went up to 400 kg because the tool added one kilogram each time. How should the tool work?**

<details><summary>Answer</summary>

It should set a total for one wedding, not add to it. Then a repeated call changes nothing (idempotent). It should also have a maximum, such as 60 kg. Above that, a planner must agree.

</details>

4. **What does the gateway do, and what does it not do?**

<details><summary>Answer</summary>

It does what's the same for all bots: identity, limits, logs, choice of model and turn limits. It doesn't know if an answer about flowers is right, or if a task was really solved. That's the work of the bot's owner and the tests.

</details>

5. **The music bot had the smallest bill. Why was it stopped?**

<details><summary>Answer</summary>

It solved only 58 tasks for ₹29,000. That's ₹500 for each task, and a person does it for about ₹45. A small bill isn't the same as good value. It also had no owner.

</details>

6. **What happens if you give every bot its own key but no limit?**

<details><summary>Answer</summary>

You'd know very quickly *who* is in a loop, but the loop would still run until somebody looks. Names help you find a problem. Limits stop it while you're asleep. You need both.

</details>

7. **Should a company with two bots build an AI platform team?**

<details><summary>Answer</summary>

Usually not. A shared library with limits and logs, separate keys and a small register are enough. A platform costs money too: ₹85,000 a month in this story, plus four people. Build it when several teams start to solve the same problems again.

</details>

8. **When should you merge two bots?**

<details><summary>Answer</summary>

Merge them when they serve the same users, need the same tools and data, and spend a lot of time talking to each other. Keep them apart when they have different owners, different risk or different data rules. The flower, tent, transport and vendor bots became one. The refund bot stayed alone, because it handles money.

</details>

## Key takeaways

- **Many good bots can make a bad system.** Look at the whole group, not only at each bot.
- **A model may suggest the end. Code must decide it.** Limit steps, tokens, time, repeated actions and turns.
- **Give every bot a name, a key and an owner.** Without them, you can't find the problem, and nobody can fix it.
- **One gateway shares every lesson on the same day.** It also shows the full cost in one place.
- **Measure the cost of a solved task.** The smallest bill had the worst value.
- **The platform owns the shared parts. The teams own the purpose.** Make the safe way the easy way.
- **Keep, merge or stop, once a month.** Stopping a bot is normal work, not a failure.

## What next?

- **Next:** [Chapter 4 · The bot that scored 96](#aic-c04). A new client, a gold frame and an exam that nobody has read.
- **Deep dive:**
  - [Loop guards: the agent's circuit breakers](#rag-tool-calling/h-loop-guards-the-agent-s-circuit-breakers)
  - [API Management as the cost referee](#llmops-finops/h-apim-as-the-cost-referee)
  - [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments)
  - [Chargeback per tenant or team](#azure-tokens-cost/h-chargeback-per-tenant-or-team)
- **Questions for your team:**
  - If one of our agents started a loop now, how many hours would pass before a person knew?
  - Which of our bots has the highest cost for each solved task, and who would miss it?
- **All chapters:** [Series map](#aic-story)

## Sources

- Microsoft Learn, AI gateway in API Management: https://learn.microsoft.com/azure/api-management/genai-gateway-capabilities
- OWASP, unbounded consumption: https://genai.owasp.org/llmrisk/llm102025-unbounded-consumption/
- Google SRE book, handling overload: https://sre.google/sre-book/handling-overload/
- Google SRE book, reviews without blame: https://sre.google/sre-book/postmortem-culture/
