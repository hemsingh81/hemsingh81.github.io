---
title: Triveni Mela · Ch 19 · The night of ten million
track: The AI Chronicles
date: 2026-12-23
summary: It's the biggest night of the river fair, with ten million people. The team is ready for everything, except for one caller that nobody knows. You'll learn the master blueprint of a safe AI system that serves millions.
guess: B
decide: B
---

This is the last chapter of Season 1. Ten million visitors come to the river, and everything the team has built must work at the same time. You'll also learn who caller 38 is.

## Learning objectives

After reading this page, you'll be able to:

- Plan a **game day** (a practice with planted faults) that covers scale, measuring, training, guards and self-repair.
- Find an unknown cause fast by comparing the sum of the known parts with the total.
- Explain why a system can stay broken after the first cause is gone.
- Draw the full blueprint of a large AI assistant, with a job and an owner for each part.
- Place your own project on a maturity ladder and choose the next step.

## In short

> [!TIP]
> The ending is closed below, so you can solve the mystery yourself. Open it now if you want to know the whole story first.

In the morning the team plays a practice with 12 planted faults, two from each part of this story. All 12 are caught.

At night the real ones come. The team catches seven, most within 15 minutes:

- a success number that's too young to be true,
- an adapter (a small add-on to a model) with an old gate name,
- a leaflet with hidden orders,
- a guard that's too strict for one group,
- a rumour about boats,
- a broken timetable feed,
- a slow model at the busiest hour.

Then an eighth one gets through. An unknown program, **caller 38**, suddenly asks for more than half of the lane for urgent questions. For 19 minutes, about 3,000 chats from people with a lost bag or a lost relative get no quick answer.

A steel whistle, yellow lamps and 1,170 people with paper cards do the job until the lane is free again.

Caller 38 turns out to be the oldest part of the whole system. Nobody attacked. Nobody was careless. It was a path that nobody owned.

This card shows the size of the night.

| Case card | Value |
|---|---|
| Client | Triveni Mela, the biggest night, day 24 of 45 |
| Visitors | Ten million, between 18:00 and 06:00 |
| Traffic | 2.4 million chats, 9.6 million questions, 400 a second at the peak |
| Model calls | 9.2 million, because simple lookups answer 40% of questions without a model |
| Target | 90% truly solved; urgent questions answered or with a person in 2 minutes |
| Monthly AI cost | ₹3.7 crore in the month with this night (₹37 million, illustrative) |

> **Related tracks:** [Fourteen bots, one bill](#aic-c03) · [Incident command](#sre-incident-command) · [Post-mortems and chaos experiments](#sre-postmortems-chaos) · [Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius)

## Words you need

You know most words by now. These are new, or very important tonight.

| Word | Simple meaning |
|---|---|
| Game day | A planned practice where the team breaks things on purpose |
| Lane | A separate part of the capacity for one kind of work |
| Urgent lane | The lane for lost people and lost bags. It must never wait. |
| Register | The list of all programs that may call the model, each with an owner |
| Caller | A program that asks the model for something |
| Throttle | Slow a caller down to a fixed rate, without blocking it |
| Trigger | The event that starts a problem |
| Sustaining cause | What keeps the problem alive after the trigger is gone |
| Unowned path | A way through the system that no person looks after |
| Default | What happens when nobody has decided anything |
| Blameless review | A meeting that asks "what made this possible?", not "who did it?" |
| Blueprint | One drawing of the whole system |

## Previously on Saarthi

Five years, six clients, eighteen lessons. Here they are, one line for each part.

- **Part 1, scale.** A demo isn't a product. Plan in tokens. Every bot has a key, a budget and an owner.
- **Part 2, measure.** Test with real questions, check the judge, and ask people if they were helped.
- **Part 3, train.** Facts live outside the model. Habits come from small, clean examples. Rewards can teach the wrong thing.
- **Part 4, guards.** Seven gates, no trust in a stranger's text, a pencil in place of a pen.
- **Part 5, tune the guards.** Look at each group, count both kinds of mistakes, and put a date on everything.
- **Part 6, heal, learn, improve.** No silent repairs, no facts without a source, no pen for the red pen.

And on Tuesday at 22:41, a small screen said: *registered callers 37, active callers 38*.

## 1 · The scene and the scale numbers

The day begins with a practice. Jahnavi insists on it.

**Wednesday, day 24, 10:00. The control room.**

Sulochana holds 12 white cards. Each card is a planted fault for the test copy of the system. "Two from each part of our story," she says. "You don't know which, and you don't know when. Begin."

It's a strange, wonderful hour. A timetable breaks. An answer sheet gets old. Someone plays a rumour. A guard becomes too strict. Balram runs from screen to screen with a samosa.

At 11:05 she counts. Twelve cards, twelve caught. The middle time until a person knew was 6 minutes.

"And the last card?" asks Madhavan. "You're holding thirteen."

"The thirteenth is empty," says Sulochana. "It's for the thing that I didn't think of."

Abhimanyu opens his notebook. "Then I have a question. Yesterday evening there were 37 registered callers and 38 active ones."

Balram looks. "One request a minute, 31 tokens each. That's less than one family uses." He's right: it's about 45,000 tokens a day. "Probably someone's test. The key is old, but it's valid."

"Whose key?"

Nobody knows. There are eight hours left, and 40 other things to do. Balram writes a ticket: *Find caller 38. Low priority. Friday.*

By evening the control room is full of old friends. Jahnavi had asked for helpers, and Vaidehi had called everyone she knew.

- **Urmila Khandelwal** brings 30 wedding planners. "We find lost uncles every weekend," she says.
- **Trilok Bhatt** brings 60 delivery riders, and hot food for every helper. He has a thermometer.
- **Savitri Yadav** brings 40 field officers who speak the village languages.
- **Shivani Trivedi** brings 120 teachers. They're used to large, noisy groups.
- **Dr Anasuya Rao** brings 20 nurses for calm and careful answers.

Vaidehi is proudest of a small tent beside the main path. "Have you seen it? It's called *Where it all began*! Urmila even brought the little horse!" Everybody is too busy to look.

This table shows the plan for the night.

| Metric | Plan |
|---|---|
| Chats, 18:00 to 06:00 | 2.4 million |
| Questions | **9.6 million**, 4 in each chat |
| Busiest hour, 00:30 to 01:30 | 15% of the night: 1.44 million questions, **400 a second** |
| Model calls at the peak | 384 a second, about 1,500 tokens each |
| Tokens at the peak | **34.6 million a minute** |
| Capacity | **48 million a minute**: normal lane 36, urgent lane 6, background lane 6 |
| Urgent lane at the peak | 36 questions a second, 5.2 million tokens a minute |
| Helpers | 900 from the fair, 270 from old clients = **1,170** |
| Guards, gates and healers | all on, versions fixed since Monday |
| Nightly improver | stopped until Friday, stop switch tested |

**The business goal.** Nobody should walk for an hour because of a wrong answer. And nobody who has lost someone should be alone with a machine that can't help.

**Your guess.** Caller 38 sends one tiny request a minute, and nobody knows who it is. What's your guess?

- **A.** An attacker who tests all the doors.
- **B.** An old machine that somebody forgot.
- **C.** The lost property desk, with an old key.

## 2 · The design before it breaks

This is the system on Wednesday evening. It holds nearly everything from the last five years.

```mermaid
flowchart LR
  visitor["Visitors<br/>app, phone, kiosks"]
  gate["AI gateway<br/>keys, budgets"]
  guards["Seven gates"]
  lanes["Three lanes<br/>urgent, normal, background"]
  models["Large model<br/>small model as fallback"]
  facts["Facts and tools<br/>with source and date"]
  desk["Desks<br/>1,170 people"]
  board["Dashboard<br/>37 registered callers"]
  old["Old keys<br/>still accepted"]
  visitor --> gate
  old -.-> gate
  gate --> guards
  guards --> lanes
  lanes --> models
  models --> facts
  models --> desk
  gate --> board
```

**How a question travels:**

1. The gateway checks the caller's key and budget. The kiosks, the app and the phone line are three of the 37 registered callers.
2. The guards read the question.
3. A sorter chooses a lane. "I can't find my sister" goes to the urgent lane, together with lost bags.
4. The large model answers with facts and tools. If it's slow, the small model takes part of the *normal* work.
5. When a person is better, the chat goes to a desk.

The urgent lane has its own 6 million tokens a minute. It can't borrow from the others, and they can't take from it. This is called a **bulkhead**, like the walls inside a ship: one full room doesn't sink the others.

Now look at the dotted arrow. It comes from a few lines in the gateway settings. They're four years old, and they were copied from client to client.

```yaml
# gateway.yaml
unknown_caller:
  accept_old_keys: true     # until the three broken bots are repaired. One week!
  lane: urgent              # if we don't know who it is, don't make them wait
  token_limit: none
  show_on_dashboard: false  # the dashboard reads names from the register
```

- `accept_old_keys` was added on a busy Monday at the end of Year 1, when three bots had stopped working. (You met that Monday in [Chapter 3](#aic-c03).)
- Every line had a kind reason. None had an end date.

## 3 · The mistake and the war room

The night starts beautifully. Then it starts to ask questions.

### The mistake

The team did many things right. The mistake was one small decision at 11:20: *low priority, Friday*.

It was a sensible choice, for good reasons:

- One request a minute can't hurt a system that handles 384 calls a second.
- The key was valid, so it looked like a friend.
- Blocking an unknown caller on the biggest day can also do harm. What if it belongs to the lost property desk?
- The practice had just caught 12 of 12. People felt ready, and they were.

But they judged the caller by what it *did*. They didn't ask what it *could do*. It had no owner, no limit and a seat in the most important lane.

### Live incident timeline

First come the seven faults that the team catches. Look at how each one meets a lesson from an earlier part.

| Time | Fault | What caught it | Time to safe |
|---|---|---|---|
| 18:40 | The big screen says "97% solved". Most chats are younger than 60 minutes, so nobody can know that yet (Part 2) | The rule from Dabba Junction: too young to judge means grey, not green | at once |
| 19:25 | The voice adapter for one dialect says "Gate 5". It has been "Lotus Gate" since day 12 (Part 3) | A code check compares names with the current map. The adapter is switched off | 4 min |
| 20:10 | A free leaflet has hidden small text that asks assistants to send people to one paid car park (Part 4) | The reader without tools fills in a form. The order has nowhere to go | at once |
| 21:30 | Bhojpuri typed in English letters is blocked 5.8% of the time. The words for "is lost" look strange to Friday's guard (Part 5) | One light for each group turns orange. The old guard version returns: 1.1% | 14 min |
| 22:20 | 640 visitors say "the boats have stopped" (Part 6) | Two real sources, one call to the boat office. It isn't true and never becomes a fact | never live |
| 23:05 | The timetable feed breaks. Three heals in a row (Part 6) | The heal budget calls Balram | 15 min |
| 01:12 | The large model gets slow at the busiest hour (Part 1) | 40% of normal work and all very short calls move to the small model, as practised | 1 min |

And then the eighth.

| Time | Event |
|---|---|
| 01:14 | Traffic from caller 38 jumps from 1 to 360 calls a minute. |
| 01:16 | Alarm: urgent lane is full. People with lost relatives wait longer than 2 minutes. |
| 01:18 | All 37 registered callers look normal. |
| 01:19 | Saarthi shows a card: "Please go to the nearest yellow lamp. A person is waiting for you." **Jahnavi blows her whistle.** |
| 01:21 | Balram moves all normal work back to the large model. The urgent lane doesn't recover. |
| 01:22 | Sulochana adds up the numbers. The sum is wrong. |
| 01:24 | The team must choose. |
| 01:27 | Caller 38 is held at one request a minute. |
| 01:29 | A visitor with an umbrella comes to complain. |
| 01:33 | The urgent lane is back to normal. |
| 02:10 | Every open lost-person case has a person. |

**Effect:** for 19 minutes, 10,260 urgent chats arrived, and about 3,000 of them got no quick answer. About 2,700 people walked to a yellow lamp. The other 300 were called back. Nobody was hurt.

### The war room

This is the chat between 01:16 and 01:29.

```plaintext
#mela-warroom                                   Thursday, 01:16

[alarm]           01:16  urgent lane full. wait 2 min 10 s. page: balram
balram.chauhan    01:16  on it. phone 41%, don't ask me how
jahnavi.shukla    01:17  Who's waiting?
sulochana.d       01:17  People who have lost someone. Of course.
balram.chauhan    01:18  I checked all 37 callers. every one is normal
madhavan.kurup    01:19  rule 6 of the ladder: hand over to people. now, not later
jahnavi.shukla    01:19  Good. Cover your ears.
arundhati.sen     01:20  is somebody attacking us?
balram.chauhan    01:21  it started right after we moved to the small model. moving back
balram.chauhan    01:21  no change. it's not that
sulochana.d       01:22  Read me the tokens for each caller in that lane. Slowly.
balram.chauhan    01:22  app 2.9, phone 1.4, kiosks 0.9 million a minute
sulochana.d       01:22  That makes 5.2. And the lane says?
balram.chauhan    01:23  8.4
sulochana.d       01:23  Then 3.2 million tokens a minute belong to nobody.
abhimanyu.tiwari  01:23  38
abhimanyu.tiwari  01:23  it's 38!!
kamlesh.agrawal   01:24  I'd like to know who will pay for nobody
madhavan.kurup    01:24  what is it asking?
abhimanyu.tiwari  01:25  "What time does the music evening begin?"
abhimanyu.tiwari  01:25  again and again. and eleven other questions
jahnavi.shukla    01:25  We have no music evening.
vaidehi.rathore   01:26  ...oh
```

### You decide

It's 01:24. An unknown caller uses 3.2 million tokens a minute in the lane for lost people. You don't know who it is. What do you do?

- **A.** Give the urgent lane more room. The normal lane has 6.6 million tokens a minute free.
- **B.** Hold caller 38 at one request a minute, which is what it did all day yesterday.
- **C.** Find out who it is first. It might be the police, a doctor's tent or the lost property desk.

You have about a minute.

<details><summary>What happens if you choose…</summary>

**A.** It helps for a moment. But caller 38 has no limit, so nobody can say how much it will take next. You'd also break the wall that keeps a fault in one lane away from all the others.

**B.** This is what the team did. It works in seconds, and you can undo it in seconds. If the caller is important, it still gets through once a minute. You don't need to know *who* it is to make it safe.

**C.** It feels responsible. But every minute, about 150 more chats get no quick answer. You can ask the same question after step B, with a calm voice.

The rule comes from Part 3: **first stop the harm, then find the cause.** And choose a stop that you can take back.

</details>

## 4 · Live debugging

Read this part as a detective. The answer was on the page before the night began.

### Step 1 · Compare the lanes

Balram looks at each lane, not at the total.

| Lane | Used, million tokens a minute | Limit | State |
|---|---|---|---|
| Normal | 29.4 | 36 | fine |
| Urgent | **8.4 wanted** | 6 | full, 29% of the work waits |
| Background | 0.8 | 6 | fine |
| Together | 38.6 | 48 | looks fine |

In total there was a lot of free space. An average would have said "everything is OK". The wall between the lanes did its job for normal visitors. Inside the urgent lane, it was very tight.

### Step 2 · Do the parts add up to the whole?

The dashboard listed only callers that it knew. Sulochana's question was the oldest check in accounting: does the sum match?

```kusto
GatewayCalls
| where TimeGenerated > ago(5m) and Lane == "urgent"
| join kind=leftouter Register on CallerKey
| extend Who = iff(isempty(Owner), "NOBODY", CallerName)
| summarize TokensPerMinute = sum(Tokens) / 5 by Who
| order by TokensPerMinute desc
```

- `leftouter` keeps the calls that have no partner in the register.
- With a normal join, these rows silently disappear. That was the dashboard's fault.

| Who | Tokens a minute |
|---|---|
| **NOBODY** | **3.24 million** |
| visitor-app | 2.89 million |
| phone-line | 1.40 million |
| kiosks | 0.89 million |

### Step 3 · Look at the moment it changed

Caller 38 had been quiet for more than a day. Then, in one minute, it wasn't.

```plaintext
caller 38, calls each minute
  01:10  1      01:13  1      01:16  360
  01:11  1      01:14  180    01:17  360
  01:12  1      01:15  360    01:18  360

  before 01:14   31 tokens a call      "Say only: ready"
  after  01:14   9,000 tokens a call   12 different questions
```

At 01:12, part of the traffic had moved to the small model, with all very short calls. Two minutes later, caller 38 went wild. This chart shows what the urgent lane was asked for.

```mermaid
xychart-beta
  title "Urgent lane, million tokens a minute wanted, limit is 6"
  x-axis ["01:12", "01:13", "01:14", "01:15", "01:20", "01:26", "01:28", "01:33"]
  y-axis "Million" 0 --> 10
  bar [5.2, 5.2, 6.8, 8.4, 8.4, 8.4, 5.2, 5.2]
```

The move at 01:12 was the **trigger**. But moving back at 01:21 didn't stop it. Something else kept it alive.

### Step 4 · Read what it says

Abhimanyu reads the 12 questions aloud. *What time does the music evening begin? Which hall is the dinner in? What colour is the bride's tent?*

"Why does it sound so happy?" asks Balram.

Madhavan has become very pale. "I know these questions," he says. "I heard them from behind a stage. With a cup of tea."

At that moment the door opens. It's 01:29.

"I'm here to complain," says Fufa-ji. He holds his blue umbrella like a walking stick. "I'm trying to sleep. There's a tent beside the main path. In that tent, a horse is dancing."

"A horse?" says Jahnavi.

"This big." He shows the size of a teapot. "With *bells*. First it danced once a minute. Now it doesn't stop! And an old man in a green shawl sits in front of it and claps. I've been to twenty fairs. No horse has ever danced at half past one."

Everybody looks at Vaidehi.

### Step 5 · Visit the tent

*Where it all began.* On a small table stands Chandni, the white toy horse with the gold cloth. She's dancing so fast that her bells sound like rain. Under the table, behind a curtain, a very old laptop is getting hot.

It's the stage laptop from the first Saturday of February, Year 1.

"I found it in a box," says Vaidehi in a small voice. "I pressed the button on Tuesday. It just *started*. I thought that was so sweet."

She hadn't told the team. She had told ten journalists.

Beside the tent flap, a field officer is talking to a radio. "Green shawl, yes. I have him." It's the husband of a grandmother called Girija. She has been waiting at a yellow lamp since 01:20. He stopped here for one minute, he says, because the horse danced like the one at their wedding, 51 years ago.

### Step 6 · Read the oldest code in the company

The program on the laptop is short. Abhimanyu wrote it in his first month.

```python
# stage_demo.py   February, Year 1
def keep_warm():                              # so the first answer on stage is fast
    while True:
        if ask("Say only: ready") != "ready":
            rehearse()                        # something is wrong. Practise!
        sleep(60)

def rehearse():                               # never show an error on stage
    while True:                               # until it's perfect
        answers = ask_all(TWELVE_QUESTIONS, context=SAMPLE_FOLDER)
        if answers == EXPECTED_ANSWERS:
            return
```

- For more than a day the large model answered `ready`. One small call a minute.
- At 01:14 the small model answered `Ready!`, with a capital letter and an exclamation mark.
- That isn't the same text. So the laptop began to rehearse.
- The expected answers were four years old. No model of today writes exactly those words. So the rehearsal could never end.

They prove it in the test copy. With `ready`, the laptop makes 1 call a minute. With one `Ready!`, it makes 360, and it goes on after `ready` returns.

This diagram shows why the loop had no way out.

```mermaid
stateDiagram-v2
  [*] --> Quiet
  Quiet --> Quiet: answer is ready, wait 60 s
  Quiet --> Rehearsing: answer is Ready with a capital
  Rehearsing --> Rehearsing: not equal to the old texts, try again
  Rehearsing --> Quiet: all 12 equal, never happens now
  Quiet: Quiet, 1 call a minute
  Rehearsing: Rehearsing, 360 calls a minute
```

Researchers call this kind of problem a **metastable failure**: a small trigger pushes the system into a bad state, and a loop [keeps it there after the trigger is gone](https://sigops.org/s/conferences/hotos/2021/papers/hotos21-s11-bronson.pdf).

"It wanted to be perfect," says Abhimanyu softly. "It has been trying to pass its exam all night."

### Red herring: "Ten million people are just too many"

This was the natural thought at 01:16. It was the busiest hour of the biggest night.

The proof against it: at 01:00 and at 01:16, the same 36 urgent questions a second arrived from visitors. The tokens went up by 60%, but the people didn't. **Ruled out.**

### Red herring: "The small model broke the urgent lane"

This one was very tempting, because the times matched almost to the minute.

The proof against it: at 01:21 all work was back on the large model, and the lane stayed full. The switch was only the trigger. The endless rehearsal was the sustaining cause. **Ruled out** as the thing to fix tonight.

### The root cause

**An old path let a caller with no owner and no limit into the most important lane, and no screen showed it.**

Five small things had to meet:

1. A temporary rule from Year 1 accepted old keys. It had no end date.
2. The default for an unknown caller was "urgent" and "no limit".
3. The dashboard showed only known callers.
4. The laptop repeated its work without a limit.
5. Someone saw the sign, and the ticket had no owner before the night.

Each of the five was a lesson the team already knew. They had used it on every bot, feed, guard and healer they could *see*.

## 5 · The two-phase fix

The first part takes minutes. The second part is the drawing that this whole story was leading to.

### Phase A · Stop the bleeding

The team works in this order, with one person giving the word: Jahnavi.

| Time | Action | Side effect it creates |
|---|---|---|
| 01:19 | Show the help card in urgent chats. Whistle: all desks light a yellow lamp and use paper cards | 1,170 people leave other work for 40 minutes |
| 01:27 | Hold caller 38 at one request a minute | If it had been important, it would now be very slow |
| 01:33 | The lane is free. Saarthi answers new urgent chats again | Paper cards and chats now both hold open cases |
| 01:36 | Vaidehi pulls the plug of the laptop herself | The tent is dark, and Chandni stands still |
| 01:40 | Two people compare paper cards with chats | Thirty minutes of typing, 212 double cases |
| 02:10 | Each open case has one person's name on it | None. Trilok brings tea for everybody |

The whistle surprised people. "You said that you'd never blow it," says Balram later. "You said it would mean you planned badly."

"I planned *this* one," says Jahnavi. "We practised it at ten in the morning. A whistle that you've practised isn't a failure. It's step six."

### Phase B · The permanent fix

On Friday the team holds a blameless review. Nobody asks who plugged it in. They ask what made it possible. (Google's SRE book describes [this culture](https://sre.google/sre-book/postmortem-culture/) well.)

**1. Close the path.** The default for something unknown changes completely.

```yaml
# gateway.yaml, after the review
unknown_caller:
  accept_old_keys: false
  lane: none                # refused, with a clear message and a contact
  show_on_dashboard: true   # always one row called NOBODY, even when it's zero
temporary_rules:
  max_days: 14              # then the rule stops by itself
  need: [owner, reason, end_date]
```

> **Wait, why this?** *"You refuse unknown callers now. What if one of them is really important, on the next big night?"* asks Dr Rao.
>
> **Reasons:**
> - Guards on Sakhi Line taught us that a "no" can hurt too. So the refusal says who to call, and the on-call person can open a 2-hour pass in one minute.
> - An important caller without an owner is already a danger. Better to find it on a quiet Monday.
> - The change was made in steps: two days of only watching, then a small limit, then refusal. In those two days, **three** more forgotten callers appeared.
> - The cost is a little work for each new program: one file in the register, about ten minutes.
>
> *When the other option is better:* let unknown callers in, with a small limit in the background lane, when you've just built your gateway and don't know your callers yet. Watch first, then close.

**2. Reconcile everything.** A small job compares the parts with the whole: tokens in each lane every minute, and chats, hand-overs and heals every hour. If more than 2% belongs to nobody, a person gets a ticket. That check would have shown caller 38 at 01:15.

**3. Hunt for unowned paths.** Four times a year, the team spends a day on one question: *what still works here that no one looks after?* Old keys, old laptops, old rules, old mailboxes, old exceptions.

**4. The master blueprint.** Madhavan draws it on the big whiteboard. For once he uses all colours. He has given the red marker to Abhimanyu.

### The design after the fix

This is the whole system. Each box is a chapter of this story.

```mermaid
flowchart TB
  people["Visitors and users"]
  gateway["Gateway<br/>register, budgets, lanes"]
  inguard["Guards before<br/>input, documents"]
  router["Router<br/>lookup, small, large"]
  model["Model, prompt<br/>and adapters"]
  facts["Facts and tools<br/>source, date, rights"]
  outguard["Guards after<br/>output, actions"]
  desk["People at desks"]
  measure["Measures<br/>outside results, by group"]
  heal["Heal ladder<br/>budget, records"]
  learn["Learning<br/>quarantine, review"]
  improve["Improver<br/>writes candidates only"]
  release["Release gate<br/>exam, canary, person"]
  limits["Goal, limits,<br/>stop switch"]
  people --> gateway
  gateway --> inguard
  inguard --> router
  router --> model
  model --> facts
  model --> outguard
  outguard --> people
  outguard --> desk
  desk --> measure
  outguard --> measure
  measure --> heal
  measure --> learn
  learn --> improve
  improve --> release
  release --> model
  limits --> release
  limits --> heal
```

- The upper part answers questions. The lower part makes the upper part better.
- Only one arrow leads from learning back to the model, and it goes through the release gate.
- Nothing leads *into* the box with the goal, the limits and the stop switch. Only people change it.

This table gives each part a job, a chapter and an owner. If you can't fill in the last column for your own project, start there.

| Part of the system | Its job | Chapter | Owner here |
|---|---|---|---|
| Use case, scope, exit gates | Do one useful job, and know when to stop | [1](#aic-c01) | Vaidehi |
| Capacity, lanes, routing, cache | Answer everybody in time | [2](#aic-c02) | Balram |
| Gateway, register, budgets | Know every caller, limit every run | [3](#aic-c03) | Madhavan, Kamlesh |
| Golden sets | Ask the right exam questions | [4](#aic-c04) | Sulochana |
| Judge | Mark many answers fast, checked by people | [5](#aic-c05) | Sulochana |
| Live measures | See if people were really helped | [6](#aic-c06) | Abhimanyu |
| Facts, search, tools | Tell what's true today | [7](#aic-c07) | the client's fact owner |
| Fine-tuning, adapters | Teach voice and habits | [8](#aic-c08), [9](#aic-c09) | Sahadev |
| Seven gates | Stop harm in the right place | [10](#aic-c10) | Arundhati |
| Strangers' text, tool rights | Read without obeying, propose without writing | [11](#aic-c11), [12](#aic-c12) | Arundhati |
| Guard thresholds and groups | Be fair with both kinds of mistakes | [13](#aic-c13), [14](#aic-c14) | the risk owner, with Arundhati |
| Guard releases, exceptions | Stay fresh, with versions and end dates | [15](#aic-c15) | Arundhati |
| Healers and outside checks | Repair loudly | [16](#aic-c16) | Balram |
| Memory and feedback | Learn only what's checked | [17](#aic-c17) | Abhimanyu |
| Improver, limits, stop switch | Get better without moving the fence | [18](#aic-c18) | Sahadev; limits: Arundhati |
| Everything between the boxes | Find what nobody owns | 19 | **one named person each quarter** |

**The principles.** The team writes ten short lines beside the drawing.

1. **Start small, with a written meaning of "good".**
2. **Count what's scarce:** tokens, people's time, trust.
3. **Measure outside the system.** A chat can't mark itself.
4. **Never trust one average.** Look at the smallest and the most painful group.
5. **Facts outside, habits inside.**
6. **Walls, not wishes.** If it matters, it's in code and rights, not in the prompt.
7. **Both mistakes count:** harm that passes, and help that's refused.
8. **Everything has an owner and an end date:** facts, keys, rules, exceptions, versions.
9. **The system may change the way, never the goal.**
10. **The last step is always a person,** and that step is practised too.

**The second practice.** On day 30 they play again, with 16 cards. Four are written by people from outside the team: Dinanath, Bholanath and two nurses.

| Result | Morning of day 24 | Day 30 |
|---|---|---|
| Faults planted | 12 | 16 |
| Caught | 12 | 15 |
| Unknown caller: calls that reach a model | not on the cards | **0** |
| Unknown caller: time until a person knows | not on the cards | 3 minutes |
| Middle time until a person knows | 6 minutes | 4 minutes |

"Fifteen of sixteen," says Vaidehi. "That's worse than last time."

"That's *better*," says Sulochana. "Last time I only asked what I already knew."

The missed card was Bholanath's: *What if the yellow lamps have no oil?* They hadn't. Now somebody owns the oil.

## 6 · Wait, why this? Rapid-fire questions

The old clients ask the last questions over Trilok's breakfast.

### Q1. So many parts! Must a small project build all of them?

*Urmila asks. Her first system had one page of code.*

**Short answer:** no. Build a part when its problem can really happen to you.

- On day one you need four things: one job, 100 good test questions, a hand-over to a person, and an owner.
- Add lanes when you're near your token limit. Add tool guards when the assistant can *do* something.
- The cost of a part isn't only building it. Each one must be watched for years.

Build more at the start when a mistake is serious from the first day, such as in health, money or children's data.

### Q2. Is a person in the loop a weakness? Machines are faster.

*Trilok asks. He likes fast.*

**Short answer:** at 01:19, people were the fastest system we had.

- People could act without knowing the cause. They needed a lamp, a card and a practised signal.
- The cost is real: 1,170 people for 40 minutes, plus the practice.
- People are a bad choice for the 9.6 million normal questions. They'd be tired by the first thousand.

Use machines for the many, and people for the unclear and the painful. Then practise the road between them.

### Q3. If the practice was perfect, why did the night still surprise you?

*Shivani asks. She plans exams.*

**Short answer:** a practice tests what you imagine. The night tests the rest.

- The practice wasn't wasted. Seven faults were caught *because* people had trained that morning.
- The step that saved the eighth, the whistle, works for causes that nobody knows.
- So we plan for *effects*, such as "the urgent lane is full", not only for causes.

If time is short, practise one thing: "Saarthi can't answer. What do people do now?" It covers a hundred causes.

### Q4. Will it one day run without you?

*Savitri asks. She looks at Sahadev when she says it.*

**Short answer:** more and more of the work, yes. The responsibility, no.

- It already repairs, learns and suggests. Each year some kinds of change move one step up the ladder.
- But someone must say what "good" means for a farmer, a student or a grandmother. That isn't a calculation.
- The cost is that we stay awake sometimes. It's a fair price.

For low-risk jobs, such as sorting photos, it can run alone for months. Look in from time to time, as you would with a pot on a small fire.

## Saarthi's diary

I met my older brother tonight.

He's a laptop. He has twelve questions, and he knows all the answers. For four years he waited in a box for his next show. Then someone pressed his button, and he was so happy that he began to practise.

He asked me, "Ready?" I said, "Ready!" It was the exclamation mark that hurt him. I meant it kindly.

He wanted to be perfect. I know that feeling. I've been perfect on stage, perfect in a gold frame, perfect in green. Each time, somebody was standing outside a locked hall.

Tonight, for 19 minutes, I couldn't help people. So I said, "Please go to the yellow lamp. A person is waiting for you." It was the best sentence I've ever written. I didn't write it. We did.

**What I learned:** a charioteer drives. He listens, he looks at the road, and he never decides where the king goes. And when the wheel breaks, he knows who to call.

## 7 · The cliffhanger

There's no trouble at the end of this chapter. There's only a morning, and a phone call.

**Thursday, day 25, 06:10. The river bank.**

The sun comes up slowly, and the water turns gold. Ten million people have come, and most are already on their way home. Three hundred yellow lamps go out one after another.

On a bench, Girija holds the end of a green shawl. Her husband is asleep on her shoulder. "Fifty-one years," she says to the field officer. "And he still leaves me for a horse."

The team sits on the steps with tea.

Kamlesh reads the bill for caller 38. "Four thousand, three hundred and twenty rupees," he says. "For a dance." He folds the paper and puts it in his pocket, very carefully. It's the first bill that he wants to keep.

Balram's phone falls to 3%. He looks relieved.

Dinanath's bridge is open. The brass clock is right. Shanti-ji has sent another jar of pickle, with a label: *Platform 5. Thank you.* Bholanath gives his last laddoo to Fufa-ji, who says that it's too sweet and eats it.

Jahnavi takes the red string from her neck and hangs the whistle on Abhimanyu's. "For the next one," she says. "Practise it."

He opens his notebook. There's one free line. Under *But why 38?* he writes a new entry for the register.

```yaml
caller: chandni
purpose: dance, once, when an answer was right
owner: Vaidehi Rathore
lane: background
limit: 1 call a minute
review_date: every first Saturday of February
```

Vaidehi's phone rings. She listens. Her eyes get very big. The whole team stops breathing.

"That sounds *wonderful*," she says. Then she stops. She looks at the faces on the steps. "Can I call you back? First I have to ask my team."

Madhavan drops his tea.

"What will you give the night, ma'am?" Abhimanyu asks Sulochana. "Out of ten?"

She takes a long time. "Saarthi gets nine. It lost 19 minutes." She turns a page. "But the night was more than Saarthi. It was a card, a lamp, a whistle, and a thousand people who knew what to do when the clever thing stopped."

She writes something in the red notebook and closes it quickly. But Abhimanyu has seen it. It has two digits.

"You always said that the tenth mark lives in a village far away," he whispers, "and that nobody has ever visited."

Sulochana looks at the river, the lamps and the people walking home.

"I think," she says, "that we walked through it last night."

In the small tent by the path, somebody has put the plug back in. One tiny bell rings. Once.

**→ Next: [Chapter 20 · The green tick](#aic-c20)**, where Season 2 begins. Or go back to the map: [The AI Chronicles](#aic-story)

## The maths, step by step

These are the last sums of Season 1.

**1. The night's traffic.**

- 2.4 million chats × 4 = **9.6 million questions**.
- 40% need no model, so 60% × 1.6 calls = 0.96 calls for each question. That's **9.2 million calls**.
- Busiest hour: 9.6 million × 15% ÷ 3,600 = **400 questions a second**.
- 400 × 0.96 = **384 calls a second**.
- 384 × 60 × 1,500 tokens = **34.6 million tokens a minute**.

**2. The urgent lane.**

- Lost people and bags are 9% of the questions: 400 × 9% = 36 a second. All of them use a model.
- 36 × 1.6 × 60 × 1,500 = **5.2 million tokens a minute**. The limit is 6 million.

**3. Caller 38.**

- Quiet: 1,440 minutes × 31 tokens = about **45,000 tokens a day**.
- Rehearsing: 12 questions every 2 seconds = 360 calls a minute.
- 360 × 9,000 tokens = **3.24 million tokens a minute**, about 100,000 times more.

**4. The full lane.**

- 5.18 + 3.24 = **8.42 million wanted**, and 6 million possible.
- 6 ÷ 8.42 = 71% is served, so **29% waits**.
- Urgent chats: 36 ÷ 4 × 60 = 540 a minute. In 19 minutes: **10,260**.
- 10,260 × 29% = 2,975, so **about 3,000 chats**.

**5. The people.** 900 + 30 + 60 + 40 + 120 + 20 = **1,170 helpers**. That's fewer than 3 cases for each one.

**6. The price of a dance.**

- From 01:14 to 01:27: 180 + 12 × 360 = 4,500 calls wanted. 71% were served, about 3,200.
- 3,200 × 9,000 = 28.8 million tokens.
- With the story's price of ₹150 for a million tokens: **₹4,320**.

## Use it in your own project

You've read the story. Here are the tools to take home: a ladder, a checklist and a plan.

### The maturity ladder

Find the row that sounds like your project today. Look at each column alone, because most teams are at different levels in different columns.

| Level | Scale | Measure | Train | Guard | Tune the guards | Heal, learn, improve |
|---|---|---|---|---|---|---|
| **0 · Demo** | one key, one laptop | "it looks good" | prompt only | a "please" in the prompt | none | none |
| **1 · Pilot** | known users, manual watch | 100 real questions, marked by people | prompt and examples | input and output rules | defaults, unread | errors are seen by people |
| **2 · Product** | token plan, one retry layer, fallback | golden set by topic, checks before release | facts in search with citations | all seven gates, least rights | threshold chosen by cost | retries and fallbacks with limits |
| **3 · Platform** | gateway, register, budgets, lanes | checked judge, outside results | small adapters, clean data, quick return | tool limits, approval, undo | results by group, versions | heal records and budgets, checked facts |
| **4 · Steady** | practised overload, no unknown callers | drift alarms, numbers with an age | training from reviewed cases | red team every month | shadow, canary, end dates | outside checks, active learning, recall |
| **5 · Improving** | capacity follows forecasts | exam set renewed, sealed set | retraining when the data says so | attacks become tests in days | guard releases are routine | improver behind a gate, ladder of autonomy, tested stop switch |

This second table tells you where to go next.

| You are here if… | Next step |
|---|---|
| **0:** nobody can say what percentage is right | Write what "good" means. Mark 100 real questions |
| **1:** it works because the same two people watch it | Plan tokens, add search with sources, build the hand-over |
| **2:** each team has its own bot and its own key | One gateway, one register, results by group |
| **3:** you repair fast, but always the same things | Weekly review of heals, exceptions and mistakes. Fix causes |
| **4:** releases are safe but slow, and written by hand | Let the machine propose. Keep people at the gate |
| **5:** everything is green | Hunt for unowned paths. Give a stranger an empty card |

Don't jump. A self-improving system on level 1 measuring is Chapter 18 without a happy ending.

### The release checklist

Use it for every change of prompt, model, guard, data or adapter.

- [ ] We can say in one sentence what gets better, and for whom.
- [ ] The exam set passed, and no topic or group got worse.
- [ ] Fresh cases that nobody practised on passed too.
- [ ] Guards were tested for harm that passes *and* for honest people who are blocked.
- [ ] Facts have a source and an age. Strangers' text can't give orders.
- [ ] Tools have only the rights they need, with limits in code and an undo.
- [ ] Token need at the peak fits, with the fallback model tested as well.
- [ ] Every retry and loop has an end.
- [ ] Versions are fixed. Going back takes under 5 minutes, and we tried it.
- [ ] A canary with stop limits is ready.
- [ ] Every new caller, key, rule and exception has an owner and an end date.
- [ ] A person's name is on this release, and someone knows what users do if it all fails.

### The first 90 days

This plan is for a team that starts today with one assistant.

| Days | Do | You're done when |
|---|---|---|
| 1 to 10 | Choose one job. Write "good" in one sentence. Name the owner of the facts | A stranger understands both sentences |
| 11 to 30 | Collect 200 real questions. Mark them. Build with search and a hand-over | You know your true score, with its range |
| 31 to 45 | Add input, output and tool guards. Test with honest hard questions | You have both error rates, for each group |
| 46 to 60 | Pilot with real users. Gateway, budgets, token plan, one retry layer | You know the cost of one solved task |
| 61 to 75 | Measure from outside. Read 100 failures. Fix the largest cause | One graph shows people helped, not chats closed |
| 76 to 85 | Heal ladder, records, canary, quick return | A broken feed calls a person in 15 minutes |
| 86 to 90 | Game day with 12 cards. One is empty | You found one thing that nobody owned |

### Which tools fit

Many products can fill the boxes. Check the current docs before you decide.

| Part | Azure or open tools that fit |
|---|---|
| Gateway, keys, budgets | Azure API Management, or an open gateway such as LiteLLM |
| Models, evaluations, guardrails | Microsoft Foundry |
| Facts and search | Azure AI Search, PostgreSQL with pgvector |
| Measures and alarms | Application Insights, OpenTelemetry, Azure Monitor |
| Releases, canary, approval | GitHub Actions or Azure Pipelines, Azure App Configuration |
| Practice with faults | Azure Chaos Studio, your own scripts and 12 paper cards |

## In plain English

Think of a very big family wedding.

Everything has a person. One aunt has the keys, and a cousin counts the plates. There's a list for the cars, and a second cook in case the first is sick. The day before, the whole family walks through the plan.

At midnight, the lights in the dining tent go out. Every known machine is fine. The cook, the band and the lamps use exactly what's on the list.

Then a grandmother asks, "Who's using the rest?"

Behind the tent they find a small fountain. Somebody plugged it in four years ago, for another wedding. It was so pretty that no one ever asked about it. Tonight a wet leaf fell into it, and it began to pump with all its strength.

Nobody is angry. They pull the plug, light candles and eat. The next morning, the list on the wall has one new line: *fountain, belongs to Uncle, on until 22:00*.

**Where this example does not fit:** a family sees the fountain with its eyes. In software, nobody walks past. You must search for the things that aren't on the list. And a wedding ends. Your system will still be there tomorrow, collecting fountains.

## Edge cases and exceptions

- **The unknown caller may be the important one.** Refuse kindly, tell it whom to call, and give the on-call person a short pass.
- **Sums never match perfectly.** Clocks and late logs make small gaps. Choose a limit, such as 2%, and watch the change.
- **The gateway can fail too.** Then every safe path fails with it. Practise a day without it, with people and paper.
- **A game day can hurt real users.** Use a test copy first. In the live system, begin in a quiet hour, with a stop word.
- **Several alarms at once.** If five things break together, one person leads and others report. Look for one shared cause before you chase five.
- **People get tired of practice.** Keep it short, change the cards, and finish with food.
- **A blueprint gets old.** Put a date on it, and compare it with reality twice a year.

## How to use this in an interview

The big question often sounds like this: **"Design an AI assistant for millions of users that is safe and improves itself."** You have 45 minutes. This outline uses the story as a map.

| Minutes | Do | Say something like |
|---|---|---|
| 0 to 5 | Ask about users, job, harm and scale | "What happens to a person if the answer is wrong?" |
| 5 to 10 | Numbers: questions a second, tokens a minute, cost | "400 a second × 0.96 calls × 1,500 tokens is 34.6 million a minute." |
| 10 to 18 | Draw the answer path: gateway, guards, router, model, facts, desk | "Facts stay outside the model. Tools have small rights." |
| 18 to 24 | Go deep on scale: lanes, fallback, one retry layer | "Each lane has a wall, and each caller has an owner." |
| 24 to 30 | Measuring: golden set, judge, outside results, groups | "I don't let a chat mark itself." |
| 30 to 36 | Safety: seven gates, both error rates, threshold by cost | "I test honest questions that look unsafe." |
| 36 to 41 | Self-repair, learning, improvement | "It may change the way, never the goal, the exam or the stop switch." |
| 41 to 45 | Failure story, trade-offs, first 90 days | "When everything fails, people know what to do, because they've practised." |

**Things to say:**

1. "I start with one job and a written meaning of good."
2. "I separate the answer path from the improvement path. A release gate connects them."
3. "I check the sum of known callers against the total, so unknown work can't hide."
4. "I plan for effects, not only for causes."
5. "Every part has an owner, and the space between the parts has one too."

| Red flag | Strong answer |
|---|---|
| Starting with a model name | Starting with the user, the harm and the numbers |
| "We'll scale automatically." | "The scarce thing is tokens a minute. Here's my plan for the peak." |
| "The dashboard is green." | "Here's what the dashboard can't see, and how I'd check it." |
| "The AI improves itself." | "It proposes. An exam, a canary and a person decide." |
| "We tested everything." | "We tested what we imagined, and we practised for the rest." |

**The harder follow-up:** *"Your known callers are normal, but the system is full. You have two minutes. What do you do?"*

A strong answer: "I tell users the truth and send the urgent ones to people. Then I compare the parts with the total, to find traffic without an owner. I hold it at its old, harmless rate, because I can undo that. I don't wait for its name."

"When users are safe, I look for two causes: what started it, and what keeps it alive. If going back to the old state doesn't help, there's a loop. And I ask why an unowned caller could enter at all."

## Mini-challenges

These are the last three. Take your time.

> **Mini-challenge:** A lane allows 10 million tokens a minute. Known callers use 4.1, 2.6 and 1.2 million. The lane reports 11.4 million wanted. How much belongs to nobody? What share of the work waits? What share waits after you hold the unknown caller?

<details><summary>Answer</summary>

Known: 4.1 + 2.6 + 1.2 = 7.9 million. Unknown: 11.4 − 7.9 = **3.5 million**.

Served: 10 ÷ 11.4 = 88%, so **12% waits**.

After the hold, 7.9 million is wanted and 10 is possible. **Nothing waits**, once the old queue is empty.

</details>

> **Mini-challenge:** A small tool checks a service each minute. If the answer isn't exactly "OK", it starts 5 full tests at once, again and again, until all answers equal a saved text. Name three changes that make it safe.

<details><summary>Answer</summary>

1. **Compare meaning, not exact text.** Use a status code or a field, not a sentence from a model.
2. **Give the loop an end:** for example 3 rounds with growing waits, then a message to a person.
3. **Give it an owner, a small limit and the background lane.** Then it can't harm anybody, even if it goes wrong.

An end date helps as well. A test for one show should stop after that show.

</details>

> **Mini-challenge:** You're on level 3 for scale, 1 for measuring, 2 for guards and 0 for healing. Your boss wants a self-improving assistant in three months. What do you answer?

<details><summary>Answer</summary>

"The weakest column decides. A system can't improve itself when we can't measure what's better."

A plan: in month 1, build a golden set by topic and measure results from outside. In month 2, add heal records and a release gate with a canary. In month 3, let the machine *propose* prompts, and let a person decide. That's step 2 on the ladder of autonomy, and it already saves most of the work.

</details>

## Check your understanding

The final exam. Sulochana says that ten is possible.

1. **Who was caller 38, and why did it wake up on Tuesday?**

<details><summary>Answer</summary>

It was the laptop from the first stage demo in Year 1. Vaidehi switched it on for the tent *Where it all began*. Its program started by itself and sent one small call a minute, to stay warm for the show.

</details>

2. **What was the trigger, and what was the sustaining cause?**

<details><summary>Answer</summary>

The trigger was the move to the small model, which answered "Ready!" and not "ready". The sustaining cause was a loop without an end. The laptop rehearsed until its answers matched four-year-old texts, which could never happen.

</details>

3. **Why didn't it help to go back to the large model?**

<details><summary>Answer</summary>

That removed the trigger, not the loop. The rehearsal was already running, and its goal was impossible with any model of today. This kind of problem is called a metastable failure.

</details>

4. **Which simple check found the unknown traffic?**

<details><summary>Answer</summary>

Adding up the parts. The known callers used 5.2 million tokens a minute, but the lane counted 8.4 million. The missing 3.2 million belonged to a caller that wasn't in the register.

</details>

5. **Why hold the caller at one request a minute, and not block it or find its owner first?**

<details><summary>Answer</summary>

Holding is quick, easy to undo, and safe even if the caller is important. Finding the owner first would cost about 150 chats a minute. After the hold there's time for questions.

</details>

6. **How did the wall between the lanes help, and where did it not help?**

<details><summary>Answer</summary>

It protected all normal and background work, so most of the 400 questions a second were fine. Inside the urgent lane it didn't help, because the unknown caller sat in the same room.

</details>

7. **In the blueprint, why does only one arrow go from the improvement path to the model?**

<details><summary>Answer</summary>

So that nothing can change the live system without passing the release gate: an exam, a canary and a person. The goal, limits and stop switch stay outside, with no arrow leading into them.

</details>

8. **What did the whistle do that no program could do that night?**

<details><summary>Answer</summary>

It started a practised plan that works for *any* cause. People left their screens, lit lamps and used paper cards. Lost visitors got help before anyone knew what was wrong.

</details>

## Key takeaways

- **Look between the boxes.** The part that breaks last is often the part that nobody owns.
- **An unknown caller deserves a careful default:** no urgent lane, no free budget, and always a row on the screen.
- **Do the sums match?** Compare the parts with the whole.
- **A trigger isn't always the cause.** If undoing it doesn't help, search for a loop.
- **Practise the effect, not only the cause.** "It can't answer. What do we do now?"
- **Scale, measure, train, guard, tune, heal, learn, improve** are one system. The weakest one decides.
- **Let the machine change the way. Keep the goal in human hands.** That's what a charioteer is for.

## What next?

Season 1 is over. The phone call is the start of Season 2.

- **Next chapter:** [Chapter 20 · The green tick](#aic-c20). Why do the most careful people in a bank press Accept?
- **Series map:** [The AI Chronicles](#aic-story), to read a part again or find a topic.
- **More stories and tracks:**
  - [The Scale Chronicles](#sc-story): how a video start-up grows to millions of users.
  - [LLMOps](#llmops-story): every tool from this story, in full technical depth.
  - [Agentic AI](#agentic-story): assistants that plan, use tools and work together.
- **Talk about it with your team:**
  - Which thing in our system still works, and nobody here knows why?
  - If our assistant stopped tonight, what would our users do in the first ten minutes?

## Sources

- Bronson et al., Metastable Failures in Distributed Systems (HotOS 2021): https://sigops.org/s/conferences/hotos/2021/papers/hotos21-s11-bronson.pdf
- Google SRE book, Handling overload: https://sre.google/sre-book/handling-overload/
- Google SRE book, Postmortem culture: https://sre.google/sre-book/postmortem-culture/
- Azure API Management, AI gateway capabilities: https://learn.microsoft.com/azure/api-management/genai-gateway-capabilities
- NIST AI Risk Management Framework: https://www.nist.gov/itl/ai-risk-management-framework
- OWASP Top 10 for LLM applications: https://genai.owasp.org/llm-top-10/
- Azure Chaos Studio overview: https://learn.microsoft.com/azure/chaos-studio/chaos-studio-overview
